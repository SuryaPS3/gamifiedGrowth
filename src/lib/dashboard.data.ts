/**
 * DASHBOARD DATA FETCHER — Routine RPG
 *
 * Server-side data access for the dashboard page (React Server Component).
 * Runs parallel DB queries using Promise.all for speed.
 *
 * Returns a fully computed PlayerCard payload:
 * - Overall level + all 8 attribute levels + specialization levels
 * - Today's tasks (daily, weekly, one_off) + current-period completion status
 * - Today's debuff slip-up counts
 * - 7-day consistency data (excluding rest days)
 * - Unlocked badges
 * - User's personal categorization rules (for client-side categorizer)
 */

import { db } from "@/db/client";
import {
  tasks, taskLogs, attributes, specializations, userBadges, badges,
  userCategorizationRules, restDays
} from "@/db/schema";
import { calculateLevel } from "@/lib/leveling.engine";
import {
  calculateEffectiveCompletionXp,
  computeTaskDailyStreak,
  isDisciplineStreakActive,
} from "@/lib/xp.engine";
import {
  getTodayInTimezone,
  getLastNDays,
  getISOWeekKey,
  getISOWeekBounds,
} from "@/lib/dates";
import { eq, and, sum, count, isNull, inArray, gte, lte, gt, sql } from "drizzle-orm";
import type { User, Attribute, Specialization, Task, TaskLog } from "@/db/schema";

export interface AttributeWithLevel extends Attribute {
  totalXp: number;
  levelResult: ReturnType<typeof calculateLevel>;
  specializations: Array<
    Specialization & { totalXp: number; levelResult: ReturnType<typeof calculateLevel> }
  >;
}

export interface DashboardTask extends Task {
  isCompletedToday: boolean;
  todayLog?: TaskLog;
  todayCount: number; // used for repeatable debuffs
  completionCount: number; // total non-voided completions (repetition momentum)
  taskStreak: number; // unbroken daily streak for this specific task
  hasDiscipline: boolean; // allotted while this task's daily streak is active
  willUnlockDisciplineToday: boolean;
  effectiveXp: number; // XP including repetition + discipline bonus
  repetitionMultiplier: number;
}

export interface DashboardData {
  user: User;
  today: string;
  currentWeekKey: string;
  isRestDayToday: boolean;
  overallLevel: ReturnType<typeof calculateLevel>;
  overallXp: number;
  todayXp: number;
  disciplinedTaskCount: number;
  attributes: AttributeWithLevel[];
  todaysTasks: DashboardTask[];
  recentBadges: Array<{ badge: typeof badges.$inferSelect; awardedAt: Date }>;
  allBadges: Array<typeof badges.$inferSelect & { isUnlocked: boolean; awardedAt?: Date }>;
  consistency7Day: number;
  categorizationRules: typeof userCategorizationRules.$inferSelect[];
  rulesVersion: string;
  restShieldsUsedThisWeek: number;
  restShieldsMax: number;
}

export async function getDashboardData(user: User): Promise<DashboardData> {
  const today = getTodayInTimezone(user.timezone);
  const currentWeekKey = getISOWeekKey(user.timezone);
  const { weekStart: isoWeekStart, weekEnd: isoWeekEnd } = getISOWeekBounds(user.timezone);
  const last7Days = getLastNDays(7, user.timezone);
  const window7Start = last7Days[0];

  // ── Parallel DB queries ──────────────────────────────────────────────────
  const [
    allAttributes,
    allSpecializations,
    xpByAttribute,
    xpBySpecialization,
    overallXpResult,
    currentPeriodLogs,
    activeTasks,
    unlockedBadgesRaw,
    allBadgesRaw,
    recentLogs7Day,
    rules,
    rulesVersionResult,
    restDaysThisIsoWeek,
    restDaysLast7,
    completionCountsRaw,
    taskLogDatesRaw,
    allRestDatesRaw,
  ] = await Promise.all([
    // All active attributes for this user
    db.select().from(attributes)
      .where(and(eq(attributes.userId, user.id), eq(attributes.isArchived, false)))
      .orderBy(attributes.sortOrder),

    // All active specializations for this user
    db.select().from(specializations)
      .where(and(eq(specializations.userId, user.id), eq(specializations.isArchived, false))),

    // XP totals by attribute
    db.select({ attributeId: taskLogs.attributeId, total: sum(taskLogs.xpAwarded) })
      .from(taskLogs)
      .where(and(eq(taskLogs.userId, user.id), isNull(taskLogs.voidedAt)))
      .groupBy(taskLogs.attributeId),

    // XP totals by specialization
    db.select({ specializationId: taskLogs.specializationId, total: sum(taskLogs.xpAwarded) })
      .from(taskLogs)
      .where(and(eq(taskLogs.userId, user.id), isNull(taskLogs.voidedAt)))
      .groupBy(taskLogs.specializationId),

    // Overall XP (all attributes)
    db.select({ total: sum(taskLogs.xpAwarded) })
      .from(taskLogs)
      .where(and(eq(taskLogs.userId, user.id), isNull(taskLogs.voidedAt))),

    // Active logs for current periods: today (daily/debuffs), current ISO week (weekly), once (one_off)
    db.select().from(taskLogs)
      .where(
        and(
          eq(taskLogs.userId, user.id),
          inArray(taskLogs.periodKey, [today, currentWeekKey, "once"]),
          isNull(taskLogs.voidedAt)
        )
      ),

    // Active tasks (not archived)
    db.select().from(tasks)
      .where(and(eq(tasks.userId, user.id), isNull(tasks.archivedAt))),

    // User's unlocked badges
    db.select({ ub: userBadges, b: badges })
      .from(userBadges)
      .innerJoin(badges, eq(userBadges.badgeId, badges.id))
      .where(eq(userBadges.userId, user.id))
      .orderBy(userBadges.awardedAt),

    // All milestone badges (global catalog)
    db.select().from(badges)
      .where(and(eq(badges.badgeType, "milestone"), eq(badges.isActive, true)))
      .orderBy(badges.triggerLevel!),

    // 7-day log summary for consistency
    db.select({ logDate: taskLogs.logDate, taskId: taskLogs.taskId })
      .from(taskLogs)
      .where(
        and(
          eq(taskLogs.userId, user.id),
          isNull(taskLogs.voidedAt),
          gte(taskLogs.logDate, window7Start),
          lte(taskLogs.logDate, today)
        )
      ),

    // User's personal categorization rules
    db.select().from(userCategorizationRules)
      .where(eq(userCategorizationRules.userId, user.id))
      .orderBy(userCategorizationRules.updatedAt),

    // Rules version (max updated_at for cache busting)
    db.select({ maxUpdated: sql<string>`MAX(updated_at)` })
      .from(userCategorizationRules)
      .where(eq(userCategorizationRules.userId, user.id)),

    // Rest days in current ISO week (for shield allowance)
    db.select().from(restDays)
      .where(
        and(
          eq(restDays.userId, user.id),
          gte(restDays.restDate, isoWeekStart),
          lte(restDays.restDate, isoWeekEnd)
        )
      ),

    // Rest days in last 7 days (for 7-day consistency exclusion)
    db.select().from(restDays)
      .where(
        and(
          eq(restDays.userId, user.id),
          gte(restDays.restDate, window7Start),
          lte(restDays.restDate, today)
        )
      ),

    // Prior non-voided completion count per positive task (repetition multiplier)
    db.select({ taskId: taskLogs.taskId, total: count() })
      .from(taskLogs)
      .where(
        and(
          eq(taskLogs.userId, user.id),
          isNull(taskLogs.voidedAt),
          gt(taskLogs.xpBase, 0)
        )
      )
      .groupBy(taskLogs.taskId),

    // Distinct completion dates per task (for consecutive-day Discipline streak)
    db.selectDistinct({ taskId: taskLogs.taskId, logDate: taskLogs.logDate })
      .from(taskLogs)
      .where(
        and(
          eq(taskLogs.userId, user.id),
          isNull(taskLogs.voidedAt),
          gt(taskLogs.xpBase, 0)
        )
      ),

    // All user Rest Shield dates (preserve task streak continuity)
    db.select({ restDate: restDays.restDate })
      .from(restDays)
      .where(eq(restDays.userId, user.id)),
  ]);

  // ── Compute overall XP & level ───────────────────────────────────────────
  const overallXp = Number(overallXpResult[0]?.total ?? 0);
  const overallLevel = calculateLevel(overallXp, "overall");

  // ── Map XP to attributes and derive levels ───────────────────────────────
  const xpByAttrMap = new Map(xpByAttribute.map((r) => [r.attributeId, Number(r.total ?? 0)]));
  const xpBySpecMap = new Map(xpBySpecialization.map((r) => [r.specializationId, Number(r.total ?? 0)]));

  const attributesWithLevels: AttributeWithLevel[] = allAttributes
    .filter((attr) => attr.systemKey !== "discipline")
    .map((attr) => {
      const totalXp = xpByAttrMap.get(attr.id) ?? 0;
      const levelResult = calculateLevel(totalXp, "attribute");
      const specs = allSpecializations
        .filter((s) => s.attributeId === attr.id)
        .map((spec) => {
          const specXp = xpBySpecMap.get(spec.id) ?? 0;
          return { ...spec, totalXp: specXp, levelResult: calculateLevel(specXp, "specialization") };
        });
      return { ...attr, totalXp, levelResult, specializations: specs };
    });

  // ── Build task list with current-period completion status ────────────────
  const logsByTaskAndPeriod = new Map<string, TaskLog>();
  const todayDebuffCounts = new Map<string, number>();
  const completionCountMap = new Map(
    completionCountsRaw.map((r) => [r.taskId, Number(r.total ?? 0)])
  );
  const taskDatesMap = new Map<string, string[]>();
  for (const row of taskLogDatesRaw) {
    const existing = taskDatesMap.get(row.taskId);
    if (existing) existing.push(row.logDate);
    else taskDatesMap.set(row.taskId, [row.logDate]);
  }
  const allRestDates = allRestDatesRaw.map((r) => r.restDate);

  let todayXp = 0;
  for (const log of currentPeriodLogs) {
    logsByTaskAndPeriod.set(`${log.taskId}:${log.periodKey}`, log);
    if (log.logDate === today) {
      todayXp += log.xpAwarded;
      if (log.xpBase < 0) {
        todayDebuffCounts.set(log.taskId, (todayDebuffCounts.get(log.taskId) ?? 0) + 1);
      }
    }
  }

  const todaysTasks: DashboardTask[] = activeTasks
    .filter((t) => {
      if (t.isDebuff) return true;
      if (t.frequency === "daily" || t.frequency === "weekly") return true;
      // one_off: show if uncompleted, OR completed today (allows undo today)
      const onceLog = logsByTaskAndPeriod.get(`${t.id}:once`);
      return !onceLog || onceLog.logDate === today;
    })
    .map((t) => {
      const targetPeriod =
        t.frequency === "weekly" ? currentWeekKey : t.frequency === "one_off" ? "once" : today;
      const periodLog = logsByTaskAndPeriod.get(`${t.id}:${targetPeriod}`);
      const isCompleted = !t.isDebuff && Boolean(periodLog);
      const totalCompletions = completionCountMap.get(t.id) ?? 0;
      const priorForNext = isCompleted
        ? Math.max(0, totalCompletions - 1)
        : totalCompletions;
      const taskDates = taskDatesMap.get(t.id) ?? [];
      const currentTaskStreak =
        !t.isDebuff && t.frequency === "daily"
          ? computeTaskDailyStreak(taskDates, allRestDates, today)
          : 0;
      const hasDiscipline =
        !t.isDebuff &&
        t.frequency === "daily" &&
        isDisciplineStreakActive(currentTaskStreak);
      const projectedTodayStreak =
        !t.isDebuff && t.frequency === "daily" && !isCompleted
          ? computeTaskDailyStreak([...taskDates, today], allRestDates, today)
          : currentTaskStreak;
      const projectedHasDiscipline =
        !t.isDebuff &&
        t.frequency === "daily" &&
        isDisciplineStreakActive(projectedTodayStreak);
      const willUnlockDisciplineToday =
        !isCompleted && !hasDiscipline && projectedHasDiscipline;

      const { effectiveXp, multiplier } = t.isDebuff
        ? { effectiveXp: t.xpValue, multiplier: 1 }
        : calculateEffectiveCompletionXp(
            t.xpValue,
            priorForNext,
            isCompleted ? hasDiscipline : projectedHasDiscipline
          );

      return {
        ...t,
        isCompletedToday: isCompleted,
        todayLog: periodLog,
        todayCount: todayDebuffCounts.get(t.id) ?? 0,
        completionCount: totalCompletions,
        taskStreak: currentTaskStreak,
        hasDiscipline,
        willUnlockDisciplineToday,
        effectiveXp: periodLog ? periodLog.xpAwarded : effectiveXp,
        repetitionMultiplier: multiplier,
      };
    });

  const disciplinedTaskCount = todaysTasks.filter((t) => t.hasDiscipline).length;

  // ── 7-Day Consistency % ──────────────────────────────────────────────────
  // Scheduled tasks per day = active daily positive habits
  const dailyTaskCount = activeTasks.filter((t) => t.frequency === "daily" && !t.isDebuff).length;
  const restDateSet = new Set(restDaysLast7.map((r) => r.restDate));
  let totalExpected = 0;
  let totalCompleted = 0;
  for (const day of last7Days) {
    if (restDateSet.has(day)) continue; // rest days excluded from consistency
    totalExpected += dailyTaskCount;
    const completedOnDay = new Set(
      recentLogs7Day.filter((l) => l.logDate === day).map((l) => l.taskId)
    ).size;
    totalCompleted += Math.min(completedOnDay, dailyTaskCount);
  }
  const consistency7Day = totalExpected > 0 ? Math.round((totalCompleted / totalExpected) * 100) : 0;

  // ── Badges ───────────────────────────────────────────────────────────────
  const unlockedBadgeIds = new Set(unlockedBadgesRaw.map((r) => r.ub.badgeId));
  const awardedAtMap = new Map(unlockedBadgesRaw.map((r) => [r.ub.badgeId, r.ub.awardedAt]));

  const allBadges = allBadgesRaw.map((b) => ({
    ...b,
    isUnlocked: unlockedBadgeIds.has(b.id),
    awardedAt: awardedAtMap.get(b.id) ?? undefined,
  }));

  const recentBadges = unlockedBadgesRaw
    .slice(-3) // last 3 earned badges for the Player Card showcase
    .map((r) => ({ badge: r.b, awardedAt: r.ub.awardedAt }));

  return {
    user,
    today,
    currentWeekKey,
    isRestDayToday: restDateSet.has(today),
    overallLevel,
    overallXp,
    todayXp,
    disciplinedTaskCount,
    attributes: attributesWithLevels,
    todaysTasks,
    recentBadges,
    allBadges,
    consistency7Day,
    categorizationRules: rules,
    rulesVersion: rulesVersionResult[0]?.maxUpdated ?? "0",
    restShieldsUsedThisWeek: restDaysThisIsoWeek.length,
    restShieldsMax: user.restShieldsPerWeek,
  };
}
