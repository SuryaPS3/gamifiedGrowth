"use server";

/**
 * AUTH SERVER ACTIONS — Routine RPG
 *
 * Registration atomically creates user (email + custom username) + 8 attributes + 10 specializations
 * in a single WebSocket transaction (fix S6 from v0.7 review).
 *
 * Login accepts EITHER email or custom username (case-insensitive) and uses
 * constant-time comparison to prevent timing attacks.
 */

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { dbWs, db } from "@/db/client";
import { users } from "@/db/schema";
import { and, eq, ne, sql } from "drizzle-orm";
import { createSession, destroySession, requireUser } from "@/lib/session";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { seedStarterDataForUser } from "@/lib/starter-seed";
import {
  RegisterSchema,
  LoginSchema,
  UpdateUsernameSchema,
  UpdateAvatarSchema,
  type RegisterInput,
  type LoginInput,
} from "@/lib/validators";

type ActionResult = { success: true } | { success: false; error: string };

function isPgUniqueViolation(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: string }).code === "23505"
  );
}

/** Register a new user with atomic seeding of all starter data */
export async function registerAction(input: RegisterInput): Promise<ActionResult> {
  const parsed = RegisterSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.errors[0].message };
  }
  const { email, username, password, timezone } = parsed.data;

  try {
    // Rate limit registrations per IP (10 per 15 minutes)
    const ip = await getClientIp();
    const ipLimit = await checkRateLimit(`register:ip:${ip}`, 10, 900);
    if (!ipLimit.allowed) {
      return {
        success: false,
        error: `Too many attempts. Try again in ${Math.ceil(ipLimit.retryAfterSeconds / 60)} min.`,
      };
    }

    // Hash password with bcryptjs (12 rounds — balanced security/speed on Node)
    const passwordHash = await bcrypt.hash(password, 12);

    // Atomic transaction: user + attributes + specializations
    const newUserId = await dbWs.transaction(async (tx) => {
      // Check for existing username (case-insensitive)
      const existingUsername = await tx
        .select({ id: users.id })
        .from(users)
        .where(sql`LOWER(${users.username}) = LOWER(${username})`)
        .limit(1);

      if (existingUsername.length > 0) {
        throw new Error("USERNAME_TAKEN");
      }

      // Check for existing email (unique violation = account enumeration risk)
      const existingEmail = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, email))
        .limit(1);

      if (existingEmail.length > 0) {
        throw new Error("EMAIL_EXISTS");
      }

      // Insert user
      const [newUser] = await tx
        .insert(users)
        .values({ email, username, passwordHash, timezone })
        .returning({ id: users.id });

      await seedStarterDataForUser(tx, newUser.id);

      return newUser.id;
    });

    // Create session after transaction commits so FK sees the committed user
    await createSession(newUserId);

    return { success: true };
  } catch (err: unknown) {
    if (err instanceof Error && err.message === "USERNAME_TAKEN") {
      return {
        success: false,
        error: "That username is already taken. Please choose another.",
      };
    }
    if (err instanceof Error && err.message === "EMAIL_EXISTS") {
      return {
        success: false,
        error: "Could not create account. Try a different email.",
      };
    }
    if (isPgUniqueViolation(err)) {
      return {
        success: false,
        error: "Email or username is already in use.",
      };
    }
    console.error("[registerAction]", err);
    return { success: false, error: "Something went wrong. Please try again." };
  }
}

/** Login with EITHER email or custom username (case-insensitive) */
export async function loginAction(input: LoginInput): Promise<ActionResult> {
  const parsed = LoginSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: "Invalid credentials." };
  }
  const { identifier, password } = parsed.data;
  const normalizedIdentifier = identifier.toLowerCase();

  try {
    // Rate limit login attempts by IP (20/15m) and identifier (10/15m)
    const ip = await getClientIp();
    const [ipLimit, idLimit] = await Promise.all([
      checkRateLimit(`login:ip:${ip}`, 20, 900),
      checkRateLimit(`login:id:${normalizedIdentifier}`, 10, 900),
    ]);
    if (!ipLimit.allowed || !idLimit.allowed) {
      const retrySec = Math.max(
        ipLimit.retryAfterSeconds,
        idLimit.retryAfterSeconds
      );
      return {
        success: false,
        error: `Too many login attempts. Try again in ${Math.ceil(retrySec / 60)} min.`,
      };
    }

    const isEmail = identifier.includes("@");
    const result = await db
      .select()
      .from(users)
      .where(
        isEmail
          ? eq(users.email, normalizedIdentifier)
          : sql`LOWER(${users.username}) = LOWER(${identifier})`
      )
      .limit(1);

    // Always run bcrypt compare to prevent timing attacks (even if user not found)
    const dummyHash =
      "$2b$12$KIXgp.g7c9qFrmFNcVxXUeR1KO.Yqz0aDkI3pNf4a3M9A0kSUBXya";
    const hashToCompare = result[0]?.passwordHash ?? dummyHash;
    const isValid = await bcrypt.compare(password, hashToCompare);

    if (result[0] && !result[0].passwordHash) {
      return {
        success: false,
        error: "This account uses Google Sign-In. Click 'Continue with Google' below.",
      };
    }

    if (!result[0] || !isValid) {
      return { success: false, error: "Invalid email/username or password." };
    }

    await createSession(result[0].id);
    return { success: true };
  } catch (err) {
    console.error("[loginAction]", err);
    return { success: false, error: "Something went wrong." };
  }
}

/** Claim or update custom username for an existing logged-in user */
export async function updateUsernameAction(input: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = UpdateUsernameSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.errors[0].message };
  }
  const { username } = parsed.data;

  try {
    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(
        and(
          sql`LOWER(${users.username}) = LOWER(${username})`,
          ne(users.id, user.id)
        )
      )
      .limit(1);

    if (existing.length > 0) {
      return {
        success: false,
        error: "That username is already taken. Please choose another.",
      };
    }

    await db
      .update(users)
      .set({ username })
      .where(eq(users.id, user.id));

    revalidatePath("/dashboard");
    revalidatePath("/settings");
    revalidatePath("/leaderboard");
    return { success: true };
  } catch (err) {
    if (isPgUniqueViolation(err)) {
      return {
        success: false,
        error: "That username is already taken. Please choose another.",
      };
    }
    console.error("[updateUsernameAction]", err);
    return { success: false, error: "Failed to update username." };
  }
}

export async function updateAvatarAction(input: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = UpdateAvatarSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.errors[0].message };
  }

  try {
    await db
      .update(users)
      .set({ avatarUrl: parsed.data.avatarUrl })
      .where(eq(users.id, user.id));

    revalidatePath("/dashboard");
    revalidatePath("/settings");
    revalidatePath("/leaderboard");
    return { success: true };
  } catch (err) {
    console.error("[updateAvatarAction]", err);
    return { success: false, error: "Failed to update profile photo." };
  }
}

/** Logout */
export async function logoutAction(): Promise<void> {
  await destroySession();
  redirect("/login");
}
