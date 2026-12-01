/**
 * DASHBOARD DATA FETCHER — Routine RPG
 *
 * Server-side data access for the dashboard page (React Server Component).
 * Runs parallel DB queries using Promise.all for speed.
 *
 * Returns a fully computed PlayerCard payload:
 * - Overall level + all 8 attribute levels + specialization levels
 * - Today's tasks + their completion status
 * - 7-day consistency data
 * - Unlocked badges
 * - User's personal categorization rules (for client-side categorizer)
 */

import { db } from "@/db/client";
import {
  tasks, taskLogs, attributes, specializations, userBadges, badges,
  userCategorizationRules, restDays
} from "@/db/schema";
import { calculateLevel } from "@/lib/leveling.engine";
import { getTodayInTimezone, getLastNDays } from "@/lib/dates";
import { eq, and, sum, isNull, gte, lte, sql } from "drizzle-orm";
import type { User, Attribute, Specialization, Task, TaskLog } from "@/db/schema";

export interface AttributeWithLevel extends Attribute {
  totalXp: number;
  levelResult: ReturnType<typeof calculateLevel>;
  specializations: Array<
    Specialization & { totalXp: number; levelResult: ReturnType<typeof calculateLevel> }
  >;
}

export interface DashboardData {
  user: User;
  today: string;
  overallLevel: ReturnType<typeof calculateLevel>;
  overallXp: number;
  attributes: AttributeWithLevel[];
  todaysTasks: Array<Task & { isCompletedToday: boolean; todayLog?: TaskLog }>;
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
  const last7Days = getLastNDays(7, user.timezone);
  const weekStart = last7Days[0];

  // ── Parallel DB queries ──────────────────────────────────────────────────
  const [
    allAttributes,
    allSpecializations,
    xpByAttribute,
    xpBySpecialization,
    overallXpResult,
    todayLogs,
    activeTasks,
    unlockedBadgesRaw,
    allBadgesRaw,
    recentLogs7Day,
    rules,
    rulesVersionResult,
    restDaysThisWeek,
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

    // Today's logs
    db.select().from(taskLogs)
      .where(and(eq(taskLogs.userId, user.id), eq(taskLogs.logDate, today), isNull(taskLogs.voidedAt))),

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
      .where(and(
        eq(taskLogs.userId, user.id),
        isNull(taskLogs.voidedAt),
        gte(taskLogs.logDate, weekStart),
        lte(taskLogs.logDate, today)
      )),

    // User's personal categorization rules
    db.select().from(userCategorizationRules)
      .where(eq(userCategorizationRules.userId, user.id))
      .orderBy(userCategorizationRules.updatedAt),

    // Rules version (max updated_at for cache busting)
    db.select({ maxUpdated: sql<string>`MAX(updated_at)` })
      .from(userCategorizationRules)
      .where(eq(userCategorizationRules.userId, user.id)),

    // Rest days this week
    db.select().from(restDays)
      .where(and(eq(restDays.userId, user.id), gte(restDays.restDate, weekStart), lte(restDays.restDate, today))),
  ]);

  // ── Compute overall XP & level ───────────────────────────────────────────
  const overallXp = Number(overallXpResult[0]?.total ?? 0);
  const overallLevel = calculateLevel(overallXp, "overall");

  // ── Map XP to attributes and derive levels ───────────────────────────────
  const xpByAttrMap = new Map(xpByAttribute.map((r) => [r.attributeId, Number(r.total ?? 0)]));
  const xpBySpecMap = new Map(xpBySpecialization.map((r) => [r.specializationId, Number(r.total ?? 0)]));

  const attributesWithLevels: AttributeWithLevel[] = allAttributes.map((attr) => {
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

  // ── Build today's task list with completion status ────────────────────────
  const completedTaskIds = new Set(todayLogs.map((l) => l.taskId));
  const todayTaskLogMap = new Map(todayLogs.map((l) => [l.taskId, l]));

  const todaysTasks = activeTasks
    .filter((t) => t.frequency === "daily" || t.frequency === "one_off")
    .map((t) => ({
      ...t,
      isCompletedToday: completedTaskIds.has(t.id),
      todayLog: todayTaskLogMap.get(t.id),
    }));

  // ── 7-Day Consistency % ──────────────────────────────────────────────────
  // Scheduled tasks per day = active daily tasks
  const dailyTaskCount = activeTasks.filter((t) => t.frequency === "daily").length;
  const restDateSet = new Set(restDaysThisWeek.map((r) => r.restDate));
  let totalExpected = 0;
  let totalCompleted = 0;
  for (const day of last7Days) {
    if (restDateSet.has(day)) continue; // rest days excluded from consistency
    totalExpected += dailyTaskCount;
    const completedOnDay = new Set(recentLogs7Day.filter((l) => l.logDate === day).map((l) => l.taskId)).size;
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
    overallLevel,
    overallXp,
    attributes: attributesWithLevels,
    todaysTasks,
    recentBadges,
    allBadges,
    consistency7Day,
    categorizationRules: rules,
    rulesVersion: rulesVersionResult[0]?.maxUpdated ?? "0",
    restShieldsUsedThisWeek: restDaysThisWeek.length,
    restShieldsMax: user.restShieldsPerWeek,
  };
}
