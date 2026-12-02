"use server";

/**
 * REST SHIELD & PROFILE ACTIONS — Routine RPG
 *
 * Rest Shields protect 7-day consistency & streaks on sick/travel days.
 * Remaining shields are derived from `rest_days` rows in the current ISO week
 * (user's timezone) — no cron reset needed (v0.7 review D7, seq 4.8).
 */

import { revalidatePath } from "next/cache";
import { db } from "@/db/client";
import { restDays, users } from "@/db/schema";
import { requireUser } from "@/lib/session";
import { getISOWeekBounds, isValidBackfillDate } from "@/lib/dates";
import { UseRestShieldSchema, UpdateProfileSchema } from "@/lib/validators";
import { and, count, eq, gte, lte } from "drizzle-orm";

export interface UseRestShieldResult {
  success: boolean;
  error?: string;
  shieldsRemaining?: number;
}

export async function activateRestShieldAction(
  input: unknown
): Promise<UseRestShieldResult> {
  const user = await requireUser();

  const parsed = UseRestShieldSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.errors[0].message };
  }
  const { date, reason } = parsed.data;

  // Validate date is today or within the 2-day backfill window
  if (!isValidBackfillDate(date, user.timezone, 2)) {
    return {
      success: false,
      error: "Rest shields can only be applied to today or up to 2 days back.",
    };
  }

  const { weekStart, weekEnd } = getISOWeekBounds(user.timezone);

  const [usedRow] = await db
    .select({ used: count() })
    .from(restDays)
    .where(
      and(
        eq(restDays.userId, user.id),
        gte(restDays.restDate, weekStart),
        lte(restDays.restDate, weekEnd)
      )
    );

  const usedThisWeek = Number(usedRow?.used ?? 0);

  // Check if already rested on this specific date (idempotent)
  const [existing] = await db
    .select({ id: restDays.id })
    .from(restDays)
    .where(and(eq(restDays.userId, user.id), eq(restDays.restDate, date)))
    .limit(1);

  if (existing) {
    return {
      success: true,
      shieldsRemaining: Math.max(0, user.restShieldsPerWeek - usedThisWeek),
    };
  }

  if (usedThisWeek >= user.restShieldsPerWeek) {
    return {
      success: false,
      error: "No rest shields left for this week.",
    };
  }

  await db
    .insert(restDays)
    .values({
      userId: user.id,
      restDate: date,
      reason: reason ?? "other",
    })
    .onConflictDoNothing();

  revalidatePath("/dashboard");

  return {
    success: true,
    shieldsRemaining: Math.max(0, user.restShieldsPerWeek - (usedThisWeek + 1)),
  };
}

export async function updateTimezoneAction(
  input: unknown
): Promise<{ success: boolean; error?: string }> {
  const user = await requireUser();
  const parsed = UpdateProfileSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.errors[0].message };
  }

  await db
    .update(users)
    .set({ timezone: parsed.data.timezone })
    .where(eq(users.id, user.id));

  revalidatePath("/dashboard");
  revalidatePath("/settings");
  return { success: true };
}
