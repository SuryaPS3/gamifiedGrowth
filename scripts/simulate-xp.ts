/**
 * XP CURVE SIMULATION SCRIPT — Routine RPG
 *
 * Validates Phase 1 & Phase 2 leveling math (review finding M2 / plan.md Q1).
 * Compares the active curveVersion 1.0 (1.035 growth) vs an optional 1.02 alternative.
 *
 * Run: npm run simulate:xp
 */

import { LEVELING_CONFIG } from "../src/lib/leveling.config";
import { thresholds, simulateDays } from "../src/lib/leveling.engine";

function simulateCumulativeWithRate(rate: number, targetLevel: number): number {
  const { linearPhaseEnd, curves } = LEVELING_CONFIG;
  const { baseXp, linearStep, phase2Anchor } = curves.overall;
  let total = 0;
  for (let L = 2; L <= targetLevel; L++) {
    if (L <= linearPhaseEnd) {
      total += baseXp + linearStep * (L - 1);
    } else {
      total += Math.round(phase2Anchor * Math.pow(rate, L - linearPhaseEnd));
    }
  }
  return total;
}

const checkpoints = [10, 20, 50, 100, 120, 150, 180, 200];

console.log(`\n=== Routine RPG XP Curve Simulation (v${LEVELING_CONFIG.curveVersion}) ===`);
console.log(`Linear end: Lv ${LEVELING_CONFIG.linearPhaseEnd} | Growth rate: ${LEVELING_CONFIG.exponentialGrowthRate} | Max: Lv ${LEVELING_CONFIG.maxLevel}\n`);

console.log(
  "Level | Overall XP | @150 XP/d | @250 XP/d | @400 XP/d | Alt(1.02) @150 XP/d"
);
console.log(
  "------+------------+-----------+-----------+-----------+--------------------"
);

for (const lvl of checkpoints) {
  const xp = thresholds.overall[lvl - 1];
  const d150 = simulateDays(150, lvl, "overall");
  const d250 = simulateDays(250, lvl, "overall");
  const d400 = simulateDays(400, lvl, "overall");
  const altXp = simulateCumulativeWithRate(1.02, lvl);
  const altDays150 = Math.ceil(altXp / 150);

  const fmtYears = (days: number) =>
    days >= 365 ? `${days}d (${(days / 365).toFixed(1)}y)` : `${days}d`;

  console.log(
    `${String(lvl).padStart(5)} | ${xp.toLocaleString().padStart(10)} | ${fmtYears(d150).padStart(9)} | ${fmtYears(d250).padStart(9)} | ${fmtYears(d400).padStart(9)} | ${fmtYears(altDays150).padStart(18)}`
  );
}
console.log("");
