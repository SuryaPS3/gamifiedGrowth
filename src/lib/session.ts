/**
 * SESSION MANAGEMENT — Routine RPG
 *
 * DB-backed sessions (fix S1 from v0.7 review — JWTs can't be revoked).
 * Token is a random 32-byte hex string, stored as a SHA-256 hash in the DB.
 *
 * Security model:
 * - Middleware does OPTIMISTIC cookie check only (is cookie present?)
 * - Every Server Action calls getCurrentUser() which does the REAL DB verification
 * - Never trust user_id from client request body (NFR-2)
 */

import { cookies } from "next/headers";
import { db } from "@/db/client";
import { sessions, users } from "@/db/schema";
import { eq, and, gt } from "drizzle-orm";
import { createHash, randomBytes } from "crypto";

const SESSION_COOKIE = "rpg_session";
const SESSION_DURATION_DAYS = 30;

/** Generate a secure random token and return both raw and hashed versions */
export function generateToken(): { raw: string; hashed: string } {
  const raw = randomBytes(32).toString("hex");
  const hashed = createHash("sha256").update(raw).digest("hex");
  return { raw, hashed };
}

/** Create a new session in DB and set the HTTP-only cookie */
export async function createSession(
  userId: string,
  userAgent?: string
): Promise<void> {
  const { raw, hashed } = generateToken();
  const expiresAt = new Date(
    Date.now() + SESSION_DURATION_DAYS * 24 * 60 * 60 * 1000
  );

  await db.insert(sessions).values({
    userId,
    tokenHash: hashed,
    expiresAt,
    userAgent,
  });

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, raw, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    expires: expiresAt,
    path: "/",
  });
}

/** Verify session from cookie and return the full user object, or null */
export async function getCurrentUser() {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE)?.value;
  if (!rawToken) return null;

  const hashed = createHash("sha256").update(rawToken).digest("hex");

  const result = await db
    .select({
      session: sessions,
      user: users,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(
      and(
        eq(sessions.tokenHash, hashed),
        gt(sessions.expiresAt, new Date())
      )
    )
    .limit(1);

  if (!result[0]) return null;
  return result[0].user;
}

/** Alias that throws if not authenticated — for use in protected Server Actions */
export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) {
    throw new Error("UNAUTHORIZED");
  }
  return user;
}

/** Destroy the current session (logout) */
export async function destroySession(): Promise<void> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE)?.value;
  if (rawToken) {
    const hashed = createHash("sha256").update(rawToken).digest("hex");
    await db.delete(sessions).where(eq(sessions.tokenHash, hashed));
  }
  cookieStore.delete(SESSION_COOKIE);
}
