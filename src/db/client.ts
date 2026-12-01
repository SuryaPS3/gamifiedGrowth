/**
 * DATABASE CLIENT — Routine RPG
 *
 * Two drivers are used:
 * 1. HTTP driver (@neondatabase/serverless) — for reads and simple queries.
 *    Stateless, works in Edge/Serverless, one round-trip per query.
 *
 * 2. WebSocket pool driver — for WRITE transactions that need FOR UPDATE locks.
 *    Required for the XP cap race-condition fix (C1 from review).
 *    Use `dbWs` for: habit toggle, debuff log, registration seeding.
 *    Use `db`    for: dashboard reads, attribute lists, badge lookups.
 */

import { neon, Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { drizzle as drizzleWs } from "drizzle-orm/neon-serverless";
import * as schema from "./schema";

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is not set. Add it to .env.local");
}

// HTTP driver — reads & stateless queries
const sql = neon(process.env.DATABASE_URL);
export const db = drizzle(sql, { schema });

// WebSocket pool driver — transactional writes (cap lock, registration)
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
export const dbWs = drizzleWs(pool, { schema });

export { schema };
