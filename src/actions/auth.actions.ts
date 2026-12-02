"use server";

/**
 * AUTH SERVER ACTIONS — Routine RPG
 *
 * Registration atomically creates user + 8 attributes + 10 specializations
 * in a single WebSocket transaction (fix S6 from v0.7 review).
 *
 * Login uses constant-time comparison to prevent timing attacks.
 * Rate limiting placeholder — integrate Upstash in Phase 2 (fix S3).
 */

import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { dbWs } from "@/db/client";
import { db } from "@/db/client";
import { users, attributes, specializations } from "@/db/schema";
import { eq } from "drizzle-orm";
import { createSession, destroySession } from "@/lib/session";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  RegisterSchema,
  LoginSchema,
  type RegisterInput,
  type LoginInput,
} from "@/lib/validators";
import { STARTER_ATTRIBUTES, STARTER_SPECIALIZATIONS } from "@/db/starter-data";

type ActionResult = { success: true } | { success: false; error: string };

/** Register a new user with atomic seeding of all starter data */
export async function registerAction(input: RegisterInput): Promise<ActionResult> {
  const parsed = RegisterSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.errors[0].message };
  }
  const { email, password, timezone } = parsed.data;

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
      // Check for existing email (unique violation = account enumeration risk)
      const existing = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, email))
        .limit(1);

      if (existing.length > 0) {
        throw new Error("EMAIL_EXISTS");
      }

      // Insert user
      const [newUser] = await tx
        .insert(users)
        .values({ email, passwordHash, timezone })
        .returning({ id: users.id });

      // Insert 8 starter attributes
      const insertedAttrs = await tx
        .insert(attributes)
        .values(
          STARTER_ATTRIBUTES.map((attr) => ({
            userId: newUser.id,
            ...attr,
          }))
        )
        .returning({ id: attributes.id, systemKey: attributes.systemKey });

      // Build a map: systemKey → DB id
      const attrMap = new Map(insertedAttrs.map((a) => [a.systemKey, a.id]));

      // Insert starter specializations
      const specValues = Object.entries(STARTER_SPECIALIZATIONS).flatMap(
        ([attrSystemKey, specs]) =>
          specs.map((spec) => ({
            userId: newUser.id,
            attributeId: attrMap.get(attrSystemKey)!,
            ...spec,
          }))
      );

      if (specValues.length > 0) {
        await tx.insert(specializations).values(specValues);
      }

      return newUser.id;
    });

    // Create session after transaction commits so FK sees the committed user
    await createSession(newUserId);

    return { success: true };
  } catch (err: unknown) {
    if (err instanceof Error && err.message === "EMAIL_EXISTS") {
      // Generic error — don't enumerate accounts
      return { success: false, error: "Could not create account. Try a different email." };
    }
    console.error("[registerAction]", err);
    return { success: false, error: "Something went wrong. Please try again." };
  }
}

/** Login with constant-time password comparison */
export async function loginAction(input: LoginInput): Promise<ActionResult> {
  const parsed = LoginSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: "Invalid email or password." };
  }
  const { email, password } = parsed.data;

  try {
    // Rate limit login attempts by IP (20/15m) and email (10/15m)
    const ip = await getClientIp();
    const [ipLimit, emailLimit] = await Promise.all([
      checkRateLimit(`login:ip:${ip}`, 20, 900),
      checkRateLimit(`login:email:${email}`, 10, 900),
    ]);
    if (!ipLimit.allowed || !emailLimit.allowed) {
      const retrySec = Math.max(ipLimit.retryAfterSeconds, emailLimit.retryAfterSeconds);
      return {
        success: false,
        error: `Too many login attempts. Try again in ${Math.ceil(retrySec / 60)} min.`,
      };
    }

    const result = await db
      .select()
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    // Always run bcrypt compare to prevent timing attacks (even if user not found)
    const dummyHash =
      "$2b$12$KIXgp.g7c9qFrmFNcVxXUeR1KO.Yqz0aDkI3pNf4a3M9A0kSUBXya";
    const hashToCompare = result[0]?.passwordHash ?? dummyHash;
    const isValid = await bcrypt.compare(password, hashToCompare);

    if (!result[0] || !isValid) {
      return { success: false, error: "Invalid email or password." };
    }

    await createSession(result[0].id);
    return { success: true };
  } catch (err) {
    console.error("[loginAction]", err);
    return { success: false, error: "Something went wrong." };
  }
}

/** Logout */
export async function logoutAction(): Promise<void> {
  await destroySession();
  redirect("/login");
}
