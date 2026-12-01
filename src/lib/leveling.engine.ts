/**
 * LEVELING ENGINE — Routine RPG v0.7
 *
 * Pure functions — no DB calls, no side effects.
 * Used on both client (Player Card progress bars) and server (badge check).
 *
 * Key design decisions (from v0.7 review M1, M2):
 * - XP thresholds are precomputed once at module load (not on every call)
 * - Binary search for O(log n) level lookup
 * - Integer arithmetic only — no floating-point drift
 * - Total XP floored at 0 for display, raw negative balance preserved
 */

import { LEVELING_CONFIG, type CurveType } from "./leveling.config";

const { maxLevel, linearPhaseEnd, exponentialGrowthRate, badgeInterval, curves } =
  LEVELING_CONFIG;

/** XP required to go from level (L-1) → L (per-level cost, 1-indexed) */
function xpPerLevel(curve: CurveType, L: number): number {
  if (L <= 1) return 0; // Level 1 is free
  const c = curves[curve];
  if (L <= linearPhaseEnd) {
    return c.baseXp + c.linearStep * (L - 1);
  }
  // Phase 2: exponential. Rounded to integer to avoid drift.
  return Math.round(c.phase2Anchor * Math.pow(exponentialGrowthRate, L - linearPhaseEnd));
}

/**
 * Precomputed cumulative XP thresholds.
 * thresholds[curve][L] = total XP needed to REACH level L+1
 * (i.e., thresholds[curve][0] = 0 means you start at level 1 with 0 XP)
 */
const thresholds: Record<CurveType, number[]> = {
  overall: [],
  attribute: [],
  specialization: [],
};

(["overall", "attribute", "specialization"] as CurveType[]).forEach((curve) => {
  let cumulative = 0;
  thresholds[curve] = [0]; // index 0 = 0 XP needed for level 1
  for (let L = 2; L <= maxLevel + 1; L++) {
    cumulative += xpPerLevel(curve, L);
    thresholds[curve].push(cumulative);
  }
});

export interface LevelResult {
  level: number;
  currentXp: number;      // XP accumulated within this level
  nextLevelXp: number;    // XP needed to reach next level
  progressPercent: number; // 0–100
  totalXp: number;        // raw total (can be negative before GREATEST clamp)
  displayXp: number;      // max(0, totalXp) — for display/level calc
  maxLevel: number;
  isMaxLevel: boolean;
}

/**
 * Calculate level from raw XP total.
 * rawTotalXp can be negative (from debuffs). Floored at 0 for level calc,
 * but raw value is preserved in the result for the "XP debt" UI.
 */
export function calculateLevel(rawTotalXp: number, curve: CurveType): LevelResult {
  const displayXp = Math.max(0, rawTotalXp);
  const arr = thresholds[curve];

  // Binary search: find the highest level L where arr[L-1] <= displayXp
  let lo = 0;
  let hi = Math.min(arr.length - 1, maxLevel - 1);
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (arr[mid] <= displayXp) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }
  const level = lo + 1; // 1-indexed
  const isMaxLevel = level >= maxLevel;

  const levelStartXp = arr[lo];
  const nextLevelStartXp = isMaxLevel ? arr[lo] : arr[lo + 1] ?? arr[lo];
  const currentXp = displayXp - levelStartXp;
  const nextLevelXp = isMaxLevel ? 0 : nextLevelStartXp - levelStartXp;
  const progressPercent = isMaxLevel
    ? 100
    : nextLevelXp > 0
    ? Math.min(100, Math.round((currentXp / nextLevelXp) * 100))
    : 0;

  return {
    level,
    currentXp,
    nextLevelXp,
    progressPercent,
    totalXp: rawTotalXp,
    displayXp,
    maxLevel,
    isMaxLevel,
  };
}

/**
 * Check which milestone badges should be unlocked given the before/after level.
 * Returns an array of trigger_level values that just crossed a badge milestone.
 */
export function getNewlyUnlockedMilestoneLevels(
  levelBefore: number,
  levelAfter: number
): number[] {
  const unlocked: number[] = [];
  for (
    let milestone = badgeInterval;
    milestone <= Math.min(levelAfter, maxLevel);
    milestone += badgeInterval
  ) {
    if (milestone > levelBefore) {
      unlocked.push(milestone);
    }
  }
  return unlocked;
}

/** XP simulation helper — useful for the curve validation script */
export function simulateDays(
  dailyXp: number,
  targetLevel: number,
  curve: CurveType
): number {
  const targetXp = thresholds[curve][targetLevel - 1] ?? 0;
  return Math.ceil(targetXp / dailyXp);
}

/** Export thresholds for tests */
export { thresholds, xpPerLevel };
