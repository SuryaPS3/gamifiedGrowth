/**
 * LEVELING CONFIG — Routine RPG v0.7
 *
 * SINGLE SOURCE OF TRUTH for all XP curve parameters.
 * To adjust curves, change ONLY this file. Zero DB migrations needed.
 * The curveVersion ensures we can track when math changes.
 *
 * HOW THE CURVE WORKS:
 * - XP(L) = XP needed to go FROM level L-1 TO level L (per-level cost)
 * - Level 1 costs 0 XP (you start at Level 1)
 * - Cumulative threshold to REACH level L = sum of XP(2) + XP(3) + ... + XP(L)
 *
 * PHASE 1 (Levels 1–100): Linear — rewards early consistency
 * PHASE 2 (Levels 101–200): Exponential — prestigious mastery endgame
 *
 * XP simulation at 150 XP/day:
 *   Level 50  ≈ 60 days    (2 months — achievable)
 *   Level 100 ≈ 365 days   (1 year — a full year of discipline)
 *   Level 150 ≈ 4–5 years  (long-term mastery)
 *   Level 200 ≈ 13+ years  (grandmaster — intentionally legendary)
 */

export const LEVELING_CONFIG = {
  curveVersion: "1.0",
  maxLevel: 200,
  linearPhaseEnd: 100,
  exponentialGrowthRate: 1.035, // 3.5% per level in mastery phase
  badgeInterval: 10,            // Badge every 10 levels (10, 20, 30, ...)

  curves: {
    overall: {
      // XP per level in linear phase: baseXp + linearStep * (L - 1)
      baseXp: 100,
      linearStep: 20,
      // XP at the join point (L=100): 100 + 20*99 = 2,080
      // Phase 2 anchor: 2080 * 1.035^(L-100)
      phase2Anchor: 2080,
    },
    attribute: {
      // 25% of overall curve
      baseXp: 25,
      linearStep: 5,
      phase2Anchor: 520,
    },
    specialization: {
      // 15% of overall curve
      baseXp: 15,
      linearStep: 3,
      phase2Anchor: 312,
    },
  },
} as const;

export type CurveType = keyof typeof LEVELING_CONFIG.curves;
