import { createHash, createHmac, randomBytes, timingSafeEqual } from "crypto";
import { UsernameSchema } from "@/lib/validators";

export const GOOGLE_OAUTH_COOKIE = "rpg_google_oauth";
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;

export interface GoogleOAuthCookiePayload {
  state: string;
  codeVerifier: string;
  timezone: string;
  nextPath: string;
  expiresAt: number;
}

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() &&
      process.env.GOOGLE_CLIENT_SECRET?.trim()
  );
}

function getOAuthSigningSecret(): string {
  return (
    process.env.SESSION_SECRET?.trim() ||
    process.env.GOOGLE_CLIENT_SECRET?.trim() ||
    "routine-rpg-oauth-dev-secret"
  );
}

export function sanitizeTimezone(timezone?: string | null): string {
  const candidate = timezone?.trim();
  if (!candidate) return "Asia/Kolkata";
  try {
    Intl.DateTimeFormat(undefined, { timeZone: candidate });
    return candidate;
  } catch {
    return "Asia/Kolkata";
  }
}

export function sanitizeNextPath(nextPath?: string | null): string {
  const candidate = nextPath?.trim();
  if (
    !candidate ||
    !candidate.startsWith("/") ||
    candidate.startsWith("//") ||
    candidate.startsWith("/\\")
  ) {
    return "/dashboard";
  }
  return candidate;
}

export function resolveGoogleRedirectUri(requestOrigin: string): string {
  const explicit = process.env.GOOGLE_REDIRECT_URI?.trim();
  if (explicit) return explicit;

  const configuredOrigin =
    process.env.NODE_ENV === "production"
      ? process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, "")
      : undefined;

  const baseOrigin = (configuredOrigin || requestOrigin).replace(/\/+$/, "");
  return `${baseOrigin}/api/auth/google/callback`;
}

export function generatePkcePair(): {
  state: string;
  codeVerifier: string;
  codeChallenge: string;
} {
  const state = randomBytes(32).toString("base64url");
  const codeVerifier = randomBytes(32).toString("base64url");
  const codeChallenge = createHash("sha256")
    .update(codeVerifier)
    .digest("base64url");

  return { state, codeVerifier, codeChallenge };
}

export function signOAuthCookiePayload(
  payload: Omit<GoogleOAuthCookiePayload, "expiresAt">,
  nowMs = Date.now()
): string {
  const fullPayload: GoogleOAuthCookiePayload = {
    ...payload,
    expiresAt: nowMs + OAUTH_STATE_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), "utf8").toString(
    "base64url"
  );
  const sig = createHmac("sha256", getOAuthSigningSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyOAuthCookiePayload(
  cookieValue: string | undefined,
  nowMs = Date.now()
): GoogleOAuthCookiePayload | null {
  if (!cookieValue) return null;
  const parts = cookieValue.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = createHmac("sha256", getOAuthSigningSecret())
    .update(encoded)
    .digest("base64url");

  const sigBuf = Buffer.from(sig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (
    sigBuf.length !== expectedBuf.length ||
    !timingSafeEqual(sigBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as GoogleOAuthCookiePayload;
    if (
      typeof parsed.state !== "string" ||
      typeof parsed.codeVerifier !== "string" ||
      typeof parsed.expiresAt !== "number" ||
      parsed.expiresAt <= nowMs
    ) {
      return null;
    }
    return {
      state: parsed.state,
      codeVerifier: parsed.codeVerifier,
      timezone: sanitizeTimezone(parsed.timezone),
      nextPath: sanitizeNextPath(parsed.nextPath),
      expiresAt: parsed.expiresAt,
    };
  } catch {
    return null;
  }
}

export function constantTimeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export function buildGoogleAuthorizationUrl(params: {
  redirectUri: string;
  state: string;
  codeChallenge: string;
}): string {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim() ?? "";
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", params.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", params.state);
  url.searchParams.set("code_challenge", params.codeChallenge);
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("prompt", "select_account");
  return url.toString();
}

export function buildUsernameCandidate(
  name?: string | null,
  email?: string | null
): string {
  const rawBase = (name || email?.split("@")[0] || "hero")
    .trim()
    .replace(/[^a-zA-Z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 18);

  const padded =
    rawBase.length >= 3 ? rawBase : `${rawBase || "hero"}_rpg`.slice(0, 18);
  const valid = UsernameSchema.safeParse(padded);
  if (valid.success) {
    return valid.data;
  }
  return `player_${randomBytes(2).toString("hex")}`;
}
