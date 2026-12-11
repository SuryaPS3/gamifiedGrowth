import { randomBytes } from "crypto";
import { eq, sql } from "drizzle-orm";
import { db, dbWs } from "@/db/client";
import { users } from "@/db/schema";
import { seedStarterDataForUser } from "@/lib/starter-seed";
import { UsernameSchema } from "@/lib/validators";
import {
  buildUsernameCandidate,
  sanitizeTimezone,
} from "@/lib/google-oauth.utils";

export {
  GOOGLE_OAUTH_COOKIE,
  buildGoogleAuthorizationUrl,
  buildUsernameCandidate,
  constantTimeEquals,
  generatePkcePair,
  isGoogleOAuthConfigured,
  resolveGoogleRedirectUri,
  sanitizeNextPath,
  sanitizeTimezone,
  signOAuthCookiePayload,
  verifyOAuthCookiePayload,
  type GoogleOAuthCookiePayload,
} from "@/lib/google-oauth.utils";

export interface GoogleUserProfile {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string | null;
}

export async function exchangeGoogleCodeForProfile(params: {
  code: string;
  codeVerifier: string;
  redirectUri: string;
}): Promise<GoogleUserProfile> {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    throw new Error("OAUTH_UNCONFIGURED");
  }

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: params.code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: params.redirectUri,
      grant_type: "authorization_code",
      code_verifier: params.codeVerifier,
    }).toString(),
    cache: "no-store",
  });

  if (!tokenRes.ok) {
    throw new Error("OAUTH_TOKEN_FAILED");
  }

  const tokenData = (await tokenRes.json()) as { access_token?: string };
  if (!tokenData.access_token) {
    throw new Error("OAUTH_TOKEN_FAILED");
  }

  const profileRes = await fetch(
    "https://openidconnect.googleapis.com/v1/userinfo",
    {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
      cache: "no-store",
    }
  );

  if (!profileRes.ok) {
    throw new Error("OAUTH_USERINFO_FAILED");
  }

  const profile = (await profileRes.json()) as {
    sub?: string;
    email?: string;
    email_verified?: boolean;
    name?: string;
  };

  if (!profile.sub || !profile.email) {
    throw new Error("OAUTH_PROFILE_INCOMPLETE");
  }
  if (!profile.email_verified) {
    throw new Error("OAUTH_EMAIL_UNVERIFIED");
  }

  return {
    sub: profile.sub,
    email: profile.email.trim().toLowerCase(),
    emailVerified: true,
    name: profile.name?.trim() || null,
  };
}

async function pickAvailableUsername(
  tx: Parameters<Parameters<typeof dbWs.transaction>[0]>[0],
  baseCandidate: string
): Promise<string | null> {
  const attempts = [baseCandidate];
  for (let i = 0; i < 5; i++) {
    const suffix = randomBytes(2).toString("hex");
    attempts.push(`${baseCandidate.slice(0, 19)}_${suffix}`);
  }

  for (const candidate of attempts) {
    const parsed = UsernameSchema.safeParse(candidate);
    if (!parsed.success) continue;

    const existing = await tx
      .select({ id: users.id })
      .from(users)
      .where(sql`LOWER(${users.username}) = LOWER(${parsed.data})`)
      .limit(1);

    if (existing.length === 0) {
      return parsed.data;
    }
  }

  return null;
}

export async function findOrCreateGoogleUser(params: {
  profile: GoogleUserProfile;
  timezone: string;
}): Promise<{ userId: string; isNewUser: boolean }> {
  const { profile, timezone } = params;
  const normalizedEmail = profile.email.trim().toLowerCase();

  const [byGoogle] = await db
    .select({ id: users.id, emailVerifiedAt: users.emailVerifiedAt })
    .from(users)
    .where(eq(users.googleId, profile.sub))
    .limit(1);

  if (byGoogle) {
    if (!byGoogle.emailVerifiedAt) {
      await db
        .update(users)
        .set({ emailVerifiedAt: new Date() })
        .where(eq(users.id, byGoogle.id));
    }
    return { userId: byGoogle.id, isNewUser: false };
  }

  const [byEmail] = await db
    .select({
      id: users.id,
      googleId: users.googleId,
      emailVerifiedAt: users.emailVerifiedAt,
    })
    .from(users)
    .where(eq(users.email, normalizedEmail))
    .limit(1);

  if (byEmail) {
    if (byEmail.googleId && byEmail.googleId !== profile.sub) {
      throw new Error("OAUTH_ACCOUNT_CONFLICT");
    }
    await db
      .update(users)
      .set({
        googleId: profile.sub,
        emailVerifiedAt: byEmail.emailVerifiedAt ?? new Date(),
      })
      .where(eq(users.id, byEmail.id));
    return { userId: byEmail.id, isNewUser: false };
  }

  const safeTimezone = sanitizeTimezone(timezone);
  const candidate = buildUsernameCandidate(profile.name, normalizedEmail);

  const newUserId = await dbWs.transaction(async (tx) => {
    const [existingInTx] = await tx
      .select({ id: users.id, googleId: users.googleId })
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);

    if (existingInTx) {
      if (existingInTx.googleId && existingInTx.googleId !== profile.sub) {
        throw new Error("OAUTH_ACCOUNT_CONFLICT");
      }
      await tx
        .update(users)
        .set({ googleId: profile.sub, emailVerifiedAt: new Date() })
        .where(eq(users.id, existingInTx.id));
      return existingInTx.id;
    }

    const username = await pickAvailableUsername(tx, candidate);

    const [created] = await tx
      .insert(users)
      .values({
        email: normalizedEmail,
        username,
        passwordHash: null,
        googleId: profile.sub,
        timezone: safeTimezone,
        emailVerifiedAt: new Date(),
      })
      .returning({ id: users.id });

    await seedStarterDataForUser(tx, created.id);
    return created.id;
  });

  return { userId: newUserId, isNewUser: true };
}
