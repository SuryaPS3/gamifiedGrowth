"use server";

/**
 * HABIT LOG SERVER ACTION — Routine RPG
 *
 * The most critical server action: completeTask handles the XP cascade,
 * daily cap clamping, level-up detection, and badge unlock in one transaction.
 *
 * Key design decisions (from v0.7 review):
 * - C1: Uses WebSocket pool driver with FOR UPDATE lock to prevent race conditions
 * - C2: Idempotent via client_op_id + period_key unique index
 * - C3: Returns wasClamped so client can reconcile optimistic XP shown
 * - C5: Returns levelUps[] (before/after per bucket) — the main dopamine hit
 * - M4: Cap counts POSITIVE XP only — debuffs don't create cap room
 * - D3: Soft-void with voided_at for undo (not DELETE)
 */

import { revalidatePath } from "next/cache";
import { dbWs, db } from "@/db/client";
import { taskLogs, tasks, attributes, badges, userBadges, restDays } from "@/db/schema";
import { requireUser } from "@/lib/session";
import { calculateLevel, getNewlyUnlockedMilestoneLevels } from "@/lib/leveling.engine";
import {
  calculateEffectiveCompletionXp,
  computeTaskDailyStreak,
  extractDurationMinutes,
  isDisciplineStreakActive,
} from "@/lib/xp.engine";
import {
  getPeriodKeyForDate,
  getTodayInTimezone,
  isValidBackfillDate,
} from "@/lib/dates";
import { CompleteTaskSchema, LogDebuffSchema } from "@/lib/validators";
import { eq, and, sum, count, isNull, gt, lte } from "drizzle-orm";
import { z } from "zod";

export interface CompleteTaskResult {
  success: boolean;
  error?: string;
  alreadyCompleted?: boolean;
  xpAwarded?: number;
  repetitionMultiplier?: number;
  hasDiscipline?: boolean;
  taskStreak?: number;
  newlyDisciplined?: boolean;
  wasClamped?: boolean;
  levels?: {
    overall: { before: number; after: number };
    attribute: { before: number; after: number };
    specialization?: { before: number; after: number };
  };
  levelUps?: Array<{ bucket: string; from: number; to: number }>;
  levelDowns?: Array<{ bucket: string; from: number; to: number }>;
  rawDebt?: number;
  newBadges?: Array<{ slug: string; name: string; icon: string }>;
}

/** Complete (or undo) a habit task */
export async function completeTaskAction(
  input: unknown
): Promise<CompleteTaskResult> {
  const user = await requireUser();

  const parsed = CompleteTaskSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.errors[0].message };
  }
  const { taskId, completed, clientOpId, logDate: backfillDate } = parsed.data;

  // Compute log_date server-side from user's timezone (NFR-3 / fix C4)
  const logDate = backfillDate ?? getTodayInTimezone(user.timezone);

  // Validate backfill window
  if (backfillDate && !isValidBackfillDate(backfillDate, user.timezone, 2)) {
    return { success: false, error: "Backfill date is outside the allowed 2-day window." };
  }

  try {
    if (!completed) {
      // ── UNDO (soft-void) ────────────────────────────────────────────────
      const task = await db
        .select({ frequency: tasks.frequency, attributeId: tasks.attributeId })
        .from(tasks)
        .where(and(eq(tasks.id, taskId), eq(tasks.userId, user.id)))
        .limit(1);

      if (!task[0]) return { success: false, error: "Task not found." };

      const periodKey = getPeriodKeyForDate(
        task[0].frequency as "daily" | "weekly" | "one_off",
        logDate
      );

      const [voided] = await db
        .update(taskLogs)
        .set({ voidedAt: new Date() })
        .where(
          and(
            eq(taskLogs.userId, user.id),
            eq(taskLogs.taskId, taskId),
            eq(taskLogs.periodKey, periodKey),
            isNull(taskLogs.voidedAt)
          )
        )
        .returning({ xpAwarded: taskLogs.xpAwarded, attributeId: taskLogs.attributeId });

      if (!voided) return { success: true, alreadyCompleted: false };

      // Recompute levels after undo
      const { overall, attr } = await getXpTotals(user.id, voided.attributeId, null);
      const levelAfter = {
        overall: calculateLevel(overall, "overall").level,
        attribute: calculateLevel(attr, "attribute").level,
      };

      revalidatePath("/dashboard");
      revalidatePath("/history");

      return {
        success: true,
        xpAwarded: -(voided.xpAwarded),
        levels: {
          overall: { before: levelAfter.overall, after: levelAfter.overall },
          attribute: { before: levelAfter.attribute, after: levelAfter.attribute },
        },
        levelUps: [],
        newBadges: [],
      };
    }

    // ── COMPLETE (insert with transaction + FOR UPDATE lock) ─────────────
    const result = await dbWs.transaction(async (tx) => {
      // Fetch task and verify ownership
      const [task] = await tx
        .select()
        .from(tasks)
        .where(and(eq(tasks.id, taskId), eq(tasks.userId, user.id)))
        .limit(1);

      if (!task) throw new Error("TASK_NOT_FOUND");
      if (task.isDebuff) throw new Error("USE_DEBUFF_ENDPOINT");

      const periodKey = getPeriodKeyForDate(
        task.frequency as "daily" | "weekly" | "one_off",
        logDate
      );

      // Lock the attribute row to serialize concurrent taps (fix C1)
      const [attr] = await tx
        .select()
        .from(attributes)
        .where(and(eq(attributes.id, task.attributeId), eq(attributes.userId, user.id)))
        .for("update")
        .limit(1);

      if (!attr) throw new Error("ATTR_NOT_FOUND");

      // Compute today's positive XP earned, prior completions, and unbroken task streak
      const [earnedTodayResult, priorCountResult, taskDatesRows, restDatesRows] =
        await Promise.all([
          tx
            .select({ total: sum(taskLogs.xpAwarded) })
            .from(taskLogs)
            .where(
              and(
                eq(taskLogs.userId, user.id),
                eq(taskLogs.attributeId, task.attributeId),
                eq(taskLogs.logDate, logDate),
                isNull(taskLogs.voidedAt),
                gt(taskLogs.xpBase, 0) // positive XP only
              )
            ),
          tx
            .select({ total: count() })
            .from(taskLogs)
            .where(
              and(
                eq(taskLogs.userId, user.id),
                eq(taskLogs.taskId, taskId),
                isNull(taskLogs.voidedAt),
                gt(taskLogs.xpBase, 0)
              )
            ),
          tx
            .selectDistinct({ logDate: taskLogs.logDate })
            .from(taskLogs)
            .where(
              and(
                eq(taskLogs.userId, user.id),
                eq(taskLogs.taskId, taskId),
                isNull(taskLogs.voidedAt),
                gt(taskLogs.xpBase, 0),
                lte(taskLogs.logDate, logDate)
              )
            ),
          tx
            .select({ restDate: restDays.restDate })
            .from(restDays)
            .where(
              and(
                eq(restDays.userId, user.id),
                lte(restDays.restDate, logDate)
              )
            ),
        ]);

      const existingDates = taskDatesRows.map((r) => r.logDate);
      const restDateList = restDatesRows.map((r) => r.restDate);
      const streakBefore = computeTaskDailyStreak(existingDates, restDateList, logDate);
      const streakAfter =
        task.frequency === "daily"
          ? computeTaskDailyStreak([...existingDates, logDate], restDateList, logDate)
          : 0;
      const hasDiscipline = isDisciplineStreakActive(streakAfter);
      const newlyDisciplined =
        !isDisciplineStreakActive(streakBefore) && hasDiscipline;

      const priorCompletions = Number(priorCountResult[0]?.total ?? 0);
      const { effectiveXp, multiplier } = calculateEffectiveCompletionXp(
        task.xpValue,
        priorCompletions,
        hasDiscipline
      );

      const earnedToday = Number(earnedTodayResult[0]?.total ?? 0);
      const remaining = Math.max(0, attr.dailyXpCap - earnedToday);
      const xpAwarded = Math.min(effectiveXp, remaining);
      const wasClamped = xpAwarded < effectiveXp;

      // Get overall XP BEFORE insert (for level-up diff)
      const beforeTotals = await getXpTotalsInTx(tx, user.id, task.attributeId, task.specializationId);

      const resolvedDuration = task.durationMin ?? extractDurationMinutes(task.title);

      // Insert log — ON CONFLICT DO NOTHING (idempotent via period_key + clientOpId)
      const inserted = await tx
        .insert(taskLogs)
        .values({
          userId: user.id,
          taskId,
          attributeId: task.attributeId,
          specializationId: task.specializationId,
          xpBase: task.xpValue,
          xpAwarded,
          logDate,
          periodKey,
          clientOpId,
          durationMin: resolvedDuration,
        })
        .onConflictDoNothing()
        .returning({ id: taskLogs.id });

      if (!inserted[0]) {
        // Already completed (idempotent no-op)
        return { alreadyCompleted: true };
      }

      // Get XP totals AFTER insert
      const afterTotals = await getXpTotalsInTx(tx, user.id, task.attributeId, task.specializationId);

      // Compute levels before and after
      const levelsBefore = {
        overall: calculateLevel(beforeTotals.overall, "overall").level,
        attribute: calculateLevel(beforeTotals.attr, "attribute").level,
        specialization: task.specializationId
          ? calculateLevel(beforeTotals.spec ?? 0, "specialization").level
          : undefined,
      };
      const levelsAfter = {
        overall: calculateLevel(afterTotals.overall, "overall").level,
        attribute: calculateLevel(afterTotals.attr, "attribute").level,
        specialization: task.specializationId
          ? calculateLevel(afterTotals.spec ?? 0, "specialization").level
          : undefined,
      };

      // Level-up events
      const levelUps: Array<{ bucket: string; from: number; to: number }> = [];
      if (levelsAfter.overall > levelsBefore.overall) {
        levelUps.push({ bucket: "overall", from: levelsBefore.overall, to: levelsAfter.overall });
      }
      if (levelsAfter.attribute > levelsBefore.attribute) {
        levelUps.push({ bucket: "attribute", from: levelsBefore.attribute, to: levelsAfter.attribute });
      }

      // Check milestone badges
      const newlyUnlockedLevels = getNewlyUnlockedMilestoneLevels(
        levelsBefore.overall,
        levelsAfter.overall
      );

      const newBadges: Array<{ slug: string; name: string; icon: string }> = [];
      if (newlyUnlockedLevels.length > 0) {
        const activeBadges = await tx
          .select()
          .from(badges)
          .where(
            and(
              eq(badges.badgeType, "milestone"),
              eq(badges.isActive, true),
              lte(badges.triggerLevel!, levelsAfter.overall)
            )
          );

        for (const badge of activeBadges) {
          const inserted = await tx
            .insert(userBadges)
            .values({ userId: user.id, badgeId: badge.id, status: "granted" })
            .onConflictDoNothing()
            .returning({ id: userBadges.id });

          if (inserted[0]) {
            newBadges.push({ slug: badge.slug, name: badge.name, icon: badge.icon });
          }
        }
      }

      return {
        alreadyCompleted: false,
        xpAwarded,
        repetitionMultiplier: multiplier,
        hasDiscipline,
        taskStreak: streakAfter,
        newlyDisciplined,
        wasClamped,
        levels: {
          overall: { before: levelsBefore.overall, after: levelsAfter.overall },
          attribute: { before: levelsBefore.attribute, after: levelsAfter.attribute },
          ...(task.specializationId && {
            specialization: {
              before: levelsBefore.specialization ?? 0,
              after: levelsAfter.specialization ?? 0,
            },
          }),
        },
        levelUps,
        newBadges,
      };
    });

    if ("alreadyCompleted" in result && result.alreadyCompleted) {
      return { success: true, alreadyCompleted: true };
    }

    revalidatePath("/dashboard");
    revalidatePath("/history");
    if (result.newBadges && result.newBadges.length > 0) {
      revalidatePath("/badges");
    }

    return { success: true, ...result };
  } catch (err: unknown) {
    if (err instanceof Error) {
      if (err.message === "TASK_NOT_FOUND") return { success: false, error: "Task not found." };
      if (err.message === "USE_DEBUFF_ENDPOINT") {
        return { success: false, error: "Use the debuff endpoint for negative tasks." };
      }
    }
    console.error("[completeTaskAction]", err);
    return { success: false, error: "Failed to log habit. Please try again." };
  }
}

/** Log a debuff (can repeat multiple times per day — no period uniqueness) */
export async function logDebuffAction(input: unknown): Promise<CompleteTaskResult> {
  const user = await requireUser();

  const parsed = LogDebuffSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.errors[0].message };
  }
  const { taskId, clientOpId } = parsed.data;

  try {
    const [task] = await db
      .select()
      .from(tasks)
      .where(and(eq(tasks.id, taskId), eq(tasks.userId, user.id)))
      .limit(1);

    if (!task || !task.isDebuff) {
      return { success: false, error: "Debuff task not found." };
    }

    const logDate = getTodayInTimezone(user.timezone);
    const xpAwarded = task.xpValue; // already negative in DB
    const beforeTotals = await getXpTotals(user.id, task.attributeId, task.specializationId);

    await db.insert(taskLogs).values({
      userId: user.id,
      taskId,
      attributeId: task.attributeId,
      specializationId: task.specializationId,
      xpBase: task.xpValue,
      xpAwarded,
      logDate,
      periodKey: logDate, // debuffs use date as period but no uniqueness constraint
      clientOpId,
      durationMin: task.durationMin ?? extractDurationMinutes(task.title),
    }).onConflictDoNothing(); // idempotency on client_op_id

    const afterTotals = await getXpTotals(user.id, task.attributeId, task.specializationId);
    const overallBefore = calculateLevel(beforeTotals.overall, "overall").level;
    const overallAfter = calculateLevel(afterTotals.overall, "overall").level;
    const attrBefore = calculateLevel(beforeTotals.attr, "attribute").level;
    const attrAfter = calculateLevel(afterTotals.attr, "attribute").level;

    const levelDowns: Array<{ bucket: string; from: number; to: number }> = [];
    if (overallAfter < overallBefore) {
      levelDowns.push({ bucket: "overall", from: overallBefore, to: overallAfter });
    }
    if (attrAfter < attrBefore) {
      levelDowns.push({ bucket: "attribute", from: attrBefore, to: attrAfter });
    }

    revalidatePath("/dashboard");
    revalidatePath("/history");

    return {
      success: true,
      xpAwarded,
      levels: {
        overall: { before: overallBefore, after: overallAfter },
        attribute: { before: attrBefore, after: attrAfter },
      },
      levelUps: [],
      levelDowns,
      rawDebt: afterTotals.overall < 0 ? afterTotals.overall : undefined,
      newBadges: [],
    };
  } catch (err) {
    console.error("[logDebuffAction]", err);
    return { success: false, error: "Failed to log debuff." };
  }
}

/** Soft-void a specific log entry by ID (used from History undo — never hard-delete) */
export async function voidLogByIdAction(
  logId: string
): Promise<{ success: boolean; error?: string; xpRemoved?: number }> {
  const user = await requireUser();

  const parsedId = z.string().uuid("Invalid log ID").safeParse(logId);
  if (!parsedId.success) {
    return { success: false, error: parsedId.error.errors[0].message };
  }

  try {
    const [voided] = await db
      .update(taskLogs)
      .set({ voidedAt: new Date() })
      .where(
        and(
          eq(taskLogs.id, parsedId.data),
          eq(taskLogs.userId, user.id),
          isNull(taskLogs.voidedAt)
        )
      )
      .returning({ xpAwarded: taskLogs.xpAwarded });

    if (!voided) {
      return { success: false, error: "Log entry not found or already undone." };
    }

    revalidatePath("/dashboard");
    revalidatePath("/history");

    return { success: true, xpRemoved: voided.xpAwarded };
  } catch (err) {
    console.error("[voidLogByIdAction]", err);
    return { success: false, error: "Failed to undo log entry." };
  }
}

// ─── HELPERS ─────────────────────────────────────────────────────────────────

type XpReader = Pick<typeof db, "select">;

async function getXpTotals(userId: string, attributeId: string, specializationId: string | null) {
  return getXpTotalsInTx(db, userId, attributeId, specializationId);
}

async function getXpTotalsInTx(
  tx: XpReader,
  userId: string,
  attributeId: string,
  specializationId: string | null
) {
  const [overall] = await tx
    .select({ total: sum(taskLogs.xpAwarded) })
    .from(taskLogs)
    .where(and(eq(taskLogs.userId, userId), isNull(taskLogs.voidedAt)));

  const [attr] = await tx
    .select({ total: sum(taskLogs.xpAwarded) })
    .from(taskLogs)
    .where(and(eq(taskLogs.userId, userId), eq(taskLogs.attributeId, attributeId), isNull(taskLogs.voidedAt)));

  let spec = null;
  if (specializationId) {
    const [s] = await tx
      .select({ total: sum(taskLogs.xpAwarded) })
      .from(taskLogs)
      .where(and(eq(taskLogs.userId, userId), eq(taskLogs.specializationId, specializationId), isNull(taskLogs.voidedAt)));
    spec = Number(s?.total ?? 0);
  }

  return {
    overall: Number(overall?.total ?? 0),
    attr: Number(attr?.total ?? 0),
    spec,
  };
}
