/**
 * DYNAMIC XP ENGINE — Routine RPG
 *
 * Pure deterministic helpers for:
 * 1. Extracting duration (in minutes) from natural task titles ("1h 30m", "45 min", "10m")
 * 2. Computing recommended base XP from time spent + Discipline value boost
 * 3. Computing the Repetition Multiplier as a user repeats the same habit over time
 *
 * All outputs stay within the DB schema's 1–100 XP range (or 5–100) and
 * daily_xp_cap clamping still runs inside completeTaskAction.
 */

import { addDaysToIsoDate, isValidIsoDate } from "@/lib/dates";

export const DISCIPLINE_XP_MULTIPLIER = 1.35;
export const DISCIPLINE_STREAK_MIN_DAYS = 2;
export const MANUAL_XP_MAX_MULTIPLIER = 1.1;
export const MIN_MANUAL_XP = 5;

/**
 * Parse duration in minutes from a task title.
 * Supports: "30m", "45 min", "1.5hr", "2 hours", "1h 30m".
 * Returns null if no duration is found.
 */
export function extractDurationMinutes(title: string): number | null {
  const lower = title.toLowerCase();

  // Compound format e.g. "1h 30m", "1 hr 15 mins"
  const compound = /(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hours?)\s+(\d+)\s*(?:m|min|mins|minutes?)\b/i.exec(
    lower
  );
  if (compound) {
    const mins = Math.round(Number(compound[1]) * 60 + Number(compound[2]));
    return mins >= 1 && mins <= 480 ? mins : null;
  }

  let totalMinutes = 0;
  let found = false;

  const hourRegex = /(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hours?)\b/gi;
  let m: RegExpExecArray | null;
  while ((m = hourRegex.exec(lower)) !== null) {
    totalMinutes += Number(m[1]) * 60;
    found = true;
  }

  const minRegex = /(\d+(?:\.\d+)?)\s*(?:m|min|mins|minutes?)\b/gi;
  while ((m = minRegex.exec(lower)) !== null) {
    totalMinutes += Number(m[1]);
    found = true;
  }

  if (!found) return null;
  const rounded = Math.round(totalMinutes);
  return rounded >= 1 && rounded <= 480 ? rounded : null;
}

export interface XpRecommendationInput {
  durationMin: number | null;
  systemAttrKey: string | null;
  isDebuff: boolean;
}

export interface XpRecommendation {
  xp: number; // positive magnitude 5..100 (negated on server for debuffs)
  durationMin: number | null;
  hasDisciplineBonus: boolean;
}

/**
 * Recommend XP automatically from duration + Discipline priority.
 * - Longer duration increases XP; shorter duration decreases XP.
 * - Discipline tasks earn +35% more XP (and +25% penalty severity on debuffs).
 */
export function calculateRecommendedXp(
  input: XpRecommendationInput
): XpRecommendation {
  const { durationMin } = input;

  // Duration scaling: 5m -> 11 XP, 15m -> 17 XP, 30m -> 26 XP, 60m -> 44 XP, 90m -> 62 XP, 120m -> 80 XP
  // Baseline without explicit duration = 20 XP
  const base =
    durationMin !== null ? 8 + Math.round(durationMin * 0.6) : 20;

  const xp = Math.max(5, Math.min(100, base));

  return {
    xp,
    durationMin,
    hasDisciplineBonus: false,
  };
}

export interface AllowedXpBounds {
  recommendedXp: number;
  minXp: number;
  maxXp: number;
}

/**
 * Compute allowed manual XP slider/submission bounds from Auto-XP.
 * Users can reduce XP down to MIN_MANUAL_XP (5) or boost up to 1.1x Auto-XP
 * (capped at 100) to prevent leaderboard level jumping.
 */
export function getAllowedXpBounds(
  input: XpRecommendationInput
): AllowedXpBounds {
  const { xp: recommendedXp } = calculateRecommendedXp(input);
  const minXp = Math.min(MIN_MANUAL_XP, recommendedXp);
  const maxXp = Math.min(
    100,
    Math.max(recommendedXp, Math.round(recommendedXp * MANUAL_XP_MAX_MULTIPLIER))
  );

  return {
    recommendedXp,
    minXp,
    maxXp,
  };
}

/** Clamp a requested XP value strictly inside [minXp, maxXp] */
export function clampManualXp(
  requestedXp: number,
  input: XpRecommendationInput
): number {
  const { minXp, maxXp } = getAllowedXpBounds(input);
  const rounded = Math.round(requestedXp);
  if (!Number.isFinite(rounded)) return minXp;
  return Math.max(minXp, Math.min(maxXp, rounded));
}

/**
 * Repetition Bonus Multiplier — repeated completions of the same habit
 * increase earned XP (rewarding consistency on recurring habits).
 *
 * @param priorCompletions Number of non-voided completions BEFORE this one
 */
export function getRepetitionMultiplier(priorCompletions: number): number {
  if (priorCompletions >= 30) return 1.5;
  if (priorCompletions >= 14) return 1.35;
  if (priorCompletions >= 7) return 1.25;
  if (priorCompletions >= 3) return 1.15;
  if (priorCompletions >= 1) return 1.05;
  return 1.0;
}

/**
 * Compute consecutive unbroken daily streak for a specific task up to `today`.
 * Rest Shield dates preserve streak continuity without incrementing count.
 * Includes yesterday grace if `today` is not yet logged.
 */
export function computeTaskDailyStreak(
  logDatesInput: Iterable<string>,
  restDatesInput: Iterable<string>,
  today: string
): number {
  if (!isValidIsoDate(today)) return 0;

  const logSet = new Set<string>();
  for (const d of logDatesInput) {
    if (isValidIsoDate(d) && d <= today) {
      logSet.add(d);
    }
  }
  if (logSet.size === 0) return 0;

  const restSet = new Set<string>();
  for (const d of restDatesInput) {
    if (isValidIsoDate(d) && d <= today) {
      restSet.add(d);
    }
  }

  let cursor = today;
  if (!logSet.has(cursor) && !restSet.has(cursor)) {
    cursor = addDaysToIsoDate(today, -1);
  }

  let streak = 0;
  while (logSet.has(cursor) || restSet.has(cursor)) {
    if (logSet.has(cursor)) {
      streak += 1;
    }
    cursor = addDaysToIsoDate(cursor, -1);
  }

  return streak;
}

/** A task earns the Discipline feature once repeated >= 2 consecutive days without breaking streak */
export function isDisciplineStreakActive(taskStreak: number): boolean {
  return taskStreak >= DISCIPLINE_STREAK_MIN_DAYS;
}

/** Compute effective XP for a habit completion given base XP, prior completions, and Discipline streak */
export function calculateEffectiveCompletionXp(
  baseXp: number,
  priorCompletions: number,
  hasDisciplineStreak = false
): {
  effectiveXp: number;
  multiplier: number;
  repetitionMultiplier: number;
  disciplineMultiplier: number;
  hasDiscipline: boolean;
} {
  const repetitionMultiplier = getRepetitionMultiplier(priorCompletions);
  const disciplineMultiplier = hasDisciplineStreak ? DISCIPLINE_XP_MULTIPLIER : 1;
  const multiplier = Number((repetitionMultiplier * disciplineMultiplier).toFixed(2));
  const effectiveXp = Math.max(
    1,
    Math.min(100, Math.round(baseXp * repetitionMultiplier * disciplineMultiplier))
  );
  return {
    effectiveXp,
    multiplier,
    repetitionMultiplier,
    disciplineMultiplier,
    hasDiscipline: hasDisciplineStreak,
  };
}
