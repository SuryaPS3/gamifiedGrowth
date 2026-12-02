/**
 * DATABASE-BACKED RATE LIMITER — Routine RPG
 *
 * Protects auth actions from brute-force across stateless serverless functions
 * without requiring an external Redis dependency.
 * Uses a single atomic PostgreSQL UPSERT on the `rate_limits` table.
 */

import { headers } from "next/headers";
import { db } from "@/db/client";
import { rateLimits } from "@/db/schema";
import { sql } from "drizzle-orm";

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

/** Extract best-effort client IP from Next.js request headers */
export async function getClientIp(): Promise<string> {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0].trim();
  }
  return h.get("x-real-ip")?.trim() ?? "unknown";
}

/**
 * Increment and check a fixed-window rate limit counter in Postgres.
 * @param key Unique bucket key (e.g. `login:ip:1.2.3.4` or `login:email:foo@bar.com`)
 * @param maxAttempts Max allowed attempts in the window
 * @param windowSeconds Window duration in seconds (default 15 minutes)
 */
export async function checkRateLimit(
  key: string,
  maxAttempts: number,
  windowSeconds = 900
): Promise<RateLimitResult> {
  const safeKey = key.slice(0, 160);
  const nextReset = new Date(Date.now() + windowSeconds * 1000);

  const [row] = await db
    .insert(rateLimits)
    .values({
      key: safeKey,
      count: 1,
      resetAt: nextReset,
    })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`CASE WHEN ${rateLimits.resetAt} <= NOW() THEN 1 ELSE ${rateLimits.count} + 1 END`,
        resetAt: sql`CASE WHEN ${rateLimits.resetAt} <= NOW() THEN ${nextReset} ELSE ${rateLimits.resetAt} END`,
      },
    })
    .returning({
      count: rateLimits.count,
      resetAt: rateLimits.resetAt,
    });

  const retryAfterSeconds = Math.max(
    1,
    Math.ceil((row.resetAt.getTime() - Date.now()) / 1000)
  );

  return {
    allowed: row.count <= maxAttempts,
    remaining: Math.max(0, maxAttempts - row.count),
    retryAfterSeconds,
  };
}
