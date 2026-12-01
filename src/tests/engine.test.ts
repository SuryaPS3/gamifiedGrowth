/**
 * UNIT TESTS — Leveling Engine & Auto-Categorizer
 *
 * These tests cover the most critical deterministic logic.
 * Run: npm test
 */

import { describe, it, expect } from "vitest";
import { calculateLevel, getNewlyUnlockedMilestoneLevels, simulateDays, thresholds } from "@/lib/leveling.engine";
import { classifyTask, normalizeText } from "@/lib/categorizer";

// ─── LEVELING ENGINE TESTS ────────────────────────────────────────────────────

describe("calculateLevel", () => {
  it("Level 1 at 0 XP", () => {
    expect(calculateLevel(0, "overall").level).toBe(1);
  });

  it("Level 1 with negative XP (debt)", () => {
    expect(calculateLevel(-500, "overall").level).toBe(1);
    expect(calculateLevel(-500, "overall").totalXp).toBe(-500);
    expect(calculateLevel(-500, "overall").displayXp).toBe(0);
  });

  it("Levels rise with more XP", () => {
    const l5 = calculateLevel(thresholds.overall[4], "overall");
    expect(l5.level).toBe(5);
  });

  it("Phase 2 starts at level 101", () => {
    const atL101 = thresholds.overall[100];
    expect(calculateLevel(atL101 - 1, "overall").level).toBe(100);
    expect(calculateLevel(atL101, "overall").level).toBe(101);
  });

  it("Max level caps at 200", () => {
    const huge = calculateLevel(999_999_999, "overall");
    expect(huge.level).toBe(200);
    expect(huge.isMaxLevel).toBe(true);
    expect(huge.progressPercent).toBe(100);
  });

  it("Progress percent is 0–100", () => {
    for (let xp = 0; xp <= 500; xp += 50) {
      const r = calculateLevel(xp, "overall");
      expect(r.progressPercent).toBeGreaterThanOrEqual(0);
      expect(r.progressPercent).toBeLessThanOrEqual(100);
    }
  });

  it("Attribute and specialization curves are smaller than overall", () => {
    const overall = thresholds.overall[9]; // threshold for level 10
    const attr = thresholds.attribute[9];
    const spec = thresholds.specialization[9];
    expect(attr).toBeLessThan(overall);
    expect(spec).toBeLessThan(attr);
  });
});

describe("getNewlyUnlockedMilestoneLevels", () => {
  it("Returns badge triggers when crossing multiples of 10", () => {
    expect(getNewlyUnlockedMilestoneLevels(9, 10)).toEqual([10]);
    expect(getNewlyUnlockedMilestoneLevels(10, 20)).toEqual([20]);
    expect(getNewlyUnlockedMilestoneLevels(18, 25)).toEqual([20]);
  });

  it("Returns empty when no milestone crossed", () => {
    expect(getNewlyUnlockedMilestoneLevels(10, 10)).toEqual([]);
    expect(getNewlyUnlockedMilestoneLevels(10, 15)).toEqual([]);
  });

  it("Returns multiple badges if crossing multiple thresholds at once", () => {
    expect(getNewlyUnlockedMilestoneLevels(5, 30)).toEqual([10, 20, 30]);
  });
});

// ─── CATEGORIZER TESTS ────────────────────────────────────────────────────────

describe("normalizeText", () => {
  it("Strips durations", () => {
    expect(normalizeText("30m guitar scales")).toBe("guitar scales");
    expect(normalizeText("45 min DSA revision")).toBe("dsa revision");
    expect(normalizeText("1hr running")).toBe("running");
  });

  it("Lowercases and strips punctuation", () => {
    expect(normalizeText("Push-day!")).toBe("push day");
    expect(normalizeText("DSA REVISION")).toBe("dsa revision");
  });
});

describe("classifyTask — lexicon matching", () => {
  it("Classifies guitar as Creativity/Guitar", () => {
    const r = classifyTask("30m guitar scales");
    expect(r.systemAttrKey).toBe("creativity");
    expect(r.systemSpecKey).toBe("guitar");
    expect(r.isDebuff).toBe(false);
    expect(r.confidence).toMatch(/high|exact/);
  });

  it("Classifies DSA as Career/Programming", () => {
    const r = classifyTask("DSA revision");
    expect(r.systemAttrKey).toBe("career");
    expect(r.systemSpecKey).toBe("programming");
  });

  it("Classifies push day as Strength/Gym", () => {
    const r = classifyTask("Push day");
    expect(r.systemAttrKey).toBe("strength");
    expect(r.systemSpecKey).toBe("gym");
  });

  it("Detects debuff: doomscrolling", () => {
    const r = classifyTask("doomscrolling 1 hour");
    expect(r.isDebuff).toBe(true);
    expect(r.systemAttrKey).toBe("discipline");
  });

  it("K4: negation flips debuff to positive", () => {
    const r = classifyTask("no junk food today");
    expect(r.isDebuff).toBe(false);
    expect(r.systemAttrKey).toBe("discipline");
  });

  it("K4: 'zero doomscrolling' is positive discipline", () => {
    const r = classifyTask("zero doomscrolling");
    expect(r.isDebuff).toBe(false);
  });

  it("Returns ambiguous for genuinely unclear input", () => {
    const r = classifyTask("practice");
    expect(["ambiguous", "none"]).toContain(r.confidence);
  });

  it("Returns none confidence for gibberish", () => {
    const r = classifyTask("xyzzy qwerty");
    expect(r.systemAttrKey).toBeNull();
    expect(r.confidence).toBe("none");
  });

  it("Hinglish: kasrat maps to Strength", () => {
    const r = classifyTask("kasrat ki");
    expect(r.systemAttrKey).toBe("strength");
  });

  it("Hinglish: padhai maps to Knowledge", () => {
    const r = classifyTask("padhai ki");
    expect(r.systemAttrKey).toBe("knowledge");
  });
});

describe("classifyTask — personal rules (Layer 1)", () => {
  const fakeRules = [
    {
      id: "1", userId: "u1",
      keyword: "dsa", attributeId: "career-id", specializationId: null,
      isDebuff: false, source: "learned" as const,
      updatedAt: new Date(), createdAt: new Date(),
    },
  ];

  it("Personal rule takes priority over lexicon", () => {
    const r = classifyTask("30m DSA", fakeRules);
    expect(r.confidence).toBe("exact");
    expect(r.systemAttrKey).toBe("career-id"); // returns attributeId for server-side resolution
  });
});

describe("simulateDays", () => {
  it("Level 50 overall at 150 XP/day matches curve v1.0 (29,400 XP = 196 days)", () => {
    const days = simulateDays(150, 50, "overall");
    expect(days).toBe(196);
  });

  it("Level 100 overall at 150 XP/day matches curve v1.0 (108,900 XP ≈ 2 years = 726 days)", () => {
    const days = simulateDays(150, 100, "overall");
    expect(days).toBe(726);
  });
});
