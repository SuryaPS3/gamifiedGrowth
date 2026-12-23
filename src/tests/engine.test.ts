/**
 * UNIT TESTS — Leveling Engine & Auto-Categorizer
 *
 * These tests cover the most critical deterministic logic.
 * Run: npm test
 */

import { describe, it, expect } from "vitest";
import { calculateLevel, getNewlyUnlockedMilestoneLevels, simulateDays, thresholds } from "@/lib/leveling.engine";
import { classifyTask, normalizeText, extractKeyword } from "@/lib/categorizer";
import {
  getTodayInTimezone,
  getISOWeekKey,
  getISOWeekBounds,
  getPeriodKey,
  getPeriodKeyForDate,
  isValidBackfillDate,
  isValidIsoDate,
  getDateRangeArray,
  resolveHistoryRange,
} from "@/lib/dates";
import {
  extractDurationMinutes,
  calculateRecommendedXp,
  getRepetitionMultiplier,
  calculateEffectiveCompletionXp,
  getAllowedXpBounds,
  clampManualXp,
  computeTaskDailyStreak,
  isDisciplineStreakActive,
} from "@/lib/xp.engine";
import {
  UsernameSchema,
  RegisterSchema,
  LoginSchema,
  UpdateAvatarSchema,
} from "@/lib/validators";
import {
  buildLeaderboardEntry,
  computeUserStreaks,
  normalizeLeaderboardPagination,
  resolveLeaderboardDisplayName,
} from "@/lib/leaderboard.engine";
import {
  buildUsernameCandidate,
  constantTimeEquals,
  generatePkcePair,
  sanitizeNextPath,
  sanitizeTimezone,
  signOAuthCookiePayload,
  verifyOAuthCookiePayload,
} from "@/lib/google-oauth.utils";
import { getCharacterRank } from "@/lib/game-ranks";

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
    expect(r.systemAttrKey).toBe("mind");
  });

  it("K4: negation flips debuff to positive", () => {
    const r = classifyTask("no junk food today");
    expect(r.isDebuff).toBe(false);
    expect(r.systemAttrKey).toBe("endurance");
  });

  it("K4: 'zero doomscrolling' is positive habit under mind", () => {
    const r = classifyTask("zero doomscrolling");
    expect(r.isDebuff).toBe(false);
    expect(r.systemAttrKey).toBe("mind");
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

// ─── PHASE 2: CATEGORIZER EDGE CASES ──────────────────────────────────────────

describe("categorizer — longest match, fuzzy typos, keyword extraction", () => {
  it("extractKeyword strips durations and stopwords", () => {
    expect(extractKeyword("30m of guitar practice today")).toBe("guitar");
    expect(extractKeyword("45 min Push day session")).toBe("push day");
  });

  it("Longest n-gram match wins over single keyword", () => {
    const r = classifyTask("no junk food tonight");
    expect(r.systemAttrKey).toBe("endurance");
    expect(r.isDebuff).toBe(false);
  });

  it("Layer 3 fuzzy match recovers common typos", () => {
    const guitar = classifyTask("gutar");
    expect(guitar.systemAttrKey).toBe("creativity");
    expect(guitar.systemSpecKey).toBe("guitar");

    const running = classifyTask("runing");
    expect(running.systemAttrKey).toBe("endurance");
    expect(running.systemSpecKey).toBe("running");
  });
});

// ─── PHASE 2: TIMEZONE & PERIOD KEY TESTS ─────────────────────────────────────

describe("dates — timezone & ISO week period keys", () => {
  it("getTodayInTimezone respects user timezone vs UTC", () => {
    // 2026-12-01 20:00 UTC is already 2026-12-02 01:30 in Asia/Kolkata (+05:30)
    const instant = new Date("2026-12-01T20:00:00Z");
    expect(getTodayInTimezone("UTC", instant)).toBe("2026-12-01");
    expect(getTodayInTimezone("Asia/Kolkata", instant)).toBe("2026-12-02");
  });

  it("getISOWeekKey and getPeriodKey handle daily, weekly, one_off", () => {
    const instant = new Date("2026-12-01T10:00:00Z"); // Tuesday, ISO week 49 of 2026
    expect(getISOWeekKey("Asia/Kolkata", instant)).toBe("2026-W49");
    expect(getPeriodKey("daily", "Asia/Kolkata", instant)).toBe("2026-12-01");
    expect(getPeriodKey("weekly", "Asia/Kolkata", instant)).toBe("2026-W49");
    expect(getPeriodKey("one_off", "Asia/Kolkata", instant)).toBe("once");
  });

  it("getISOWeekBounds returns Monday–Sunday bounds in user timezone", () => {
    const instant = new Date("2026-12-01T10:00:00Z"); // Tuesday Dec 1, 2026
    expect(getISOWeekBounds("Asia/Kolkata", instant)).toEqual({
      weekStart: "2026-11-30",
      weekEnd: "2026-12-06",
    });
  });

  it("isValidBackfillDate enforces 2-day backfill window", () => {
    const now = new Date("2026-12-03T10:00:00Z");
    expect(isValidBackfillDate("2026-12-03", "Asia/Kolkata", 2, now)).toBe(true);
    expect(isValidBackfillDate("2026-12-01", "Asia/Kolkata", 2, now)).toBe(true);
    expect(isValidBackfillDate("2026-11-30", "Asia/Kolkata", 2, now)).toBe(false);
    expect(isValidBackfillDate("2026-12-04", "Asia/Kolkata", 2, now)).toBe(false);
  });
});

// ─── PHASE 3: DYNAMIC XP ENGINE TESTS ─────────────────────────────────────────

describe("xp.engine — duration scaling, discipline boost & repetition bonus", () => {
  it("extractDurationMinutes parses minutes, hours, and compound formats", () => {
    expect(extractDurationMinutes("30m guitar scales")).toBe(30);
    expect(extractDurationMinutes("45 min DSA revision")).toBe(45);
    expect(extractDurationMinutes("1.5hr running")).toBe(90);
    expect(extractDurationMinutes("1h 30m deep work")).toBe(90);
    expect(extractDurationMinutes("Push day")).toBeNull();
  });

  it("More time spent increases recommended XP; less time decreases XP", () => {
    const shortTask = calculateRecommendedXp({
      durationMin: 10,
      systemAttrKey: "creativity",
      isDebuff: false,
    });
    const mediumTask = calculateRecommendedXp({
      durationMin: 30,
      systemAttrKey: "creativity",
      isDebuff: false,
    });
    const longTask = calculateRecommendedXp({
      durationMin: 90,
      systemAttrKey: "creativity",
      isDebuff: false,
    });

    expect(shortTask.xp).toBeLessThan(mediumTask.xp);
    expect(mediumTask.xp).toBeLessThan(longTask.xp);
    expect(longTask.xp).toBeLessThanOrEqual(100);
  });

  it("Repeating a task everyday without breaking streak allots Discipline (+35% XP) until streak breaks", () => {
    const streakDay1 = computeTaskDailyStreak(["2026-12-23"], [], "2026-12-23");
    expect(streakDay1).toBe(1);
    expect(isDisciplineStreakActive(streakDay1)).toBe(false);

    const streakDay2 = computeTaskDailyStreak(["2026-12-22", "2026-12-23"], [], "2026-12-23");
    expect(streakDay2).toBe(2);
    expect(isDisciplineStreakActive(streakDay2)).toBe(true);

    const streakWithRest = computeTaskDailyStreak(["2026-12-21", "2026-12-23"], ["2026-12-22"], "2026-12-23");
    expect(streakWithRest).toBe(2);
    expect(isDisciplineStreakActive(streakWithRest)).toBe(true);

    const brokenStreak = computeTaskDailyStreak(["2026-12-20", "2026-12-23"], [], "2026-12-23");
    expect(brokenStreak).toBe(1);
    expect(isDisciplineStreakActive(brokenStreak)).toBe(false);

    const withoutDiscipline = calculateEffectiveCompletionXp(20, 1, false);
    const withDiscipline = calculateEffectiveCompletionXp(20, 1, true);
    expect(withDiscipline.hasDiscipline).toBe(true);
    expect(withDiscipline.effectiveXp).toBeGreaterThan(withoutDiscipline.effectiveXp);
    expect(withDiscipline.effectiveXp).toBe(Math.round(20 * 1.05 * 1.35));
  });

  it("Manual XP override is capped at 1.1x of Auto-XP (max 100) to prevent level jumping", () => {
    const baseline = getAllowedXpBounds({
      durationMin: null,
      systemAttrKey: "mind",
      isDebuff: false,
    });
    expect(baseline).toEqual({
      recommendedXp: 20,
      minXp: 5,
      maxXp: 22,
    });
    expect(
      clampManualXp(100, { durationMin: null, systemAttrKey: "mind", isDebuff: false })
    ).toBe(22);
    expect(
      clampManualXp(1, { durationMin: null, systemAttrKey: "mind", isDebuff: false })
    ).toBe(5);
    expect(
      clampManualXp(18, { durationMin: null, systemAttrKey: "mind", isDebuff: false })
    ).toBe(18);
  });

  it("Repeated tasks earn increasing XP up to 1.5x cap", () => {
    expect(getRepetitionMultiplier(0)).toBe(1.0);
    expect(getRepetitionMultiplier(1)).toBe(1.05);
    expect(getRepetitionMultiplier(3)).toBe(1.15);
    expect(getRepetitionMultiplier(7)).toBe(1.25);
    expect(getRepetitionMultiplier(14)).toBe(1.35);
    expect(getRepetitionMultiplier(30)).toBe(1.5);

    const first = calculateEffectiveCompletionXp(20, 0);
    const fifth = calculateEffectiveCompletionXp(20, 4);
    const thirtieth = calculateEffectiveCompletionXp(20, 30);
    expect(fifth.effectiveXp).toBeGreaterThan(first.effectiveXp);
    expect(thirtieth.effectiveXp).toBe(30);
  });
});

// ─── CUSTOM USERNAME & AUTH VALIDATION TESTS ──────────────────────────────────

describe("validators — custom username & email/username login", () => {
  it("UsernameSchema accepts valid usernames and preserves casing", () => {
    const parsed = UsernameSchema.parse("  Surya_RPG99 ");
    expect(parsed).toBe("Surya_RPG99");
  });

  it("UsernameSchema rejects short, symbol, @, and reserved usernames", () => {
    expect(UsernameSchema.safeParse("ab").success).toBe(false);
    expect(UsernameSchema.safeParse("surya@gmail.com").success).toBe(false);
    expect(UsernameSchema.safeParse("surya rpg").success).toBe(false);
    expect(UsernameSchema.safeParse("Admin").success).toBe(false);
  });

  it("RegisterSchema validates email + custom username + password", () => {
    const res = RegisterSchema.safeParse({
      email: "Test@Gmail.com",
      username: "Hero_01",
      password: "password123",
    });
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.email).toBe("test@gmail.com");
      expect(res.data.username).toBe("Hero_01");
    }
  });

  it("LoginSchema accepts either email or custom username", () => {
    expect(
      LoginSchema.safeParse({ identifier: "you@gmail.com", password: "secret" }).success
    ).toBe(true);
    expect(
      LoginSchema.safeParse({ identifier: "Hero_01", password: "secret" }).success
    ).toBe(true);
    expect(
      LoginSchema.safeParse({ identifier: "   ", password: "secret" }).success
    ).toBe(false);
  });
});

// ─── BACKFILL PERIOD KEY TESTS ────────────────────────────────────────────────

describe("dates — backfill period key calculation", () => {
  it("getPeriodKeyForDate resolves daily, weekly ISO week, and once keys accurately", () => {
    expect(getPeriodKeyForDate("daily", "2026-12-08")).toBe("2026-12-08");
    expect(getPeriodKeyForDate("weekly", "2026-12-08")).toBe("2026-W50");
    expect(getPeriodKeyForDate("one_off", "2026-12-08")).toBe("once");
  });
});

// ─── HISTORY DATE RANGE FILTER TESTS ──────────────────────────────────────────

describe("dates — history range presets & custom from/to filter", () => {
  it("defaults to last 4 days for fast queries when no params are supplied", () => {
    const resolved = resolveHistoryRange({ today: "2026-12-09" });
    expect(resolved).toEqual({
      fromDate: "2026-12-06",
      toDate: "2026-12-09",
      daysBack: 4,
      isCustomRange: false,
    });
    expect(getDateRangeArray(resolved.fromDate, resolved.toDate)).toEqual([
      "2026-12-06",
      "2026-12-07",
      "2026-12-08",
      "2026-12-09",
    ]);
  });

  it("supports preset windows (4, 7, 14, 30, 90) and rejects unsupported values", () => {
    expect(resolveHistoryRange({ days: "14", today: "2026-12-09" })).toEqual({
      fromDate: "2026-11-26",
      toDate: "2026-12-09",
      daysBack: 14,
      isCustomRange: false,
    });
    expect(resolveHistoryRange({ days: "999", today: "2026-12-09" }).daysBack).toBe(4);
  });

  it("resolves custom from/to dates, clamps future dates, and caps max span", () => {
    expect(
      resolveHistoryRange({
        from: "2026-12-01",
        to: "2026-12-05",
        today: "2026-12-09",
      })
    ).toEqual({
      fromDate: "2026-12-01",
      toDate: "2026-12-05",
      daysBack: 5,
      isCustomRange: true,
    });

    // Future `to` clamped to today, invalid calendar date rejected
    expect(isValidIsoDate("2026-02-31")).toBe(false);
    expect(isValidIsoDate("2026-12-09")).toBe(true);
    expect(
      resolveHistoryRange({
        from: "2026-01-01",
        to: "2026-12-25",
        today: "2026-12-09",
      })
    ).toEqual({
      fromDate: "2026-06-13",
      toDate: "2026-12-09",
      daysBack: 180,
      isCustomRange: true,
    });
  });
});

describe("leaderboard.engine — streaks, pagination, and entries", () => {
  it("computes current and longest streaks with rest day bridging and yesterday grace", () => {
    expect(computeUserStreaks([], ["2026-12-09"], "2026-12-09")).toEqual({
      currentStreak: 0,
      longestStreak: 0,
    });

    expect(
      computeUserStreaks(
        ["2026-12-06", "2026-12-07", "2026-12-09"],
        ["2026-12-08"],
        "2026-12-09"
      )
    ).toEqual({
      currentStreak: 3,
      longestStreak: 3,
    });

    expect(
      computeUserStreaks(
        ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-07", "2026-12-08"],
        [],
        "2026-12-09"
      )
    ).toEqual({
      currentStreak: 2,
      longestStreak: 4,
    });

    expect(
      computeUserStreaks(["2026-12-07", "2026-12-08"], [], "2026-12-10")
    ).toEqual({
      currentStreak: 0,
      longestStreak: 2,
    });
  });

  it("normalizes pagination bounds cleanly", () => {
    expect(normalizeLeaderboardPagination({})).toEqual({ page: 1, pageSize: 20 });
    expect(normalizeLeaderboardPagination({ page: "0", pageSize: "500" })).toEqual({
      page: 1,
      pageSize: 50,
    });
    expect(normalizeLeaderboardPagination({ page: "3.9", pageSize: "10" })).toEqual({
      page: 3,
      pageSize: 10,
    });
  });

  it("resolves safe public usernames and builds ranked leaderboard entries", () => {
    expect(resolveLeaderboardDisplayName("  Hero_01 ", "hero@gmail.com")).toBe("Hero_01");
    expect(resolveLeaderboardDisplayName(null, "fallback_user@gmail.com")).toBe(
      "fallback_user"
    );

    const entry = buildLeaderboardEntry({
      rank: 2,
      userId: "u-2",
      username: "Surya_RPG",
      email: "surya@gmail.com",
      avatarUrl: "data:image/webp;base64,AAAA",
      totalXP: 450,
      streaks: { currentStreak: 3, longestStreak: 7 },
      currentUserId: "u-2",
    });

    expect(entry).toEqual({
      rank: 2,
      userId: "u-2",
      username: "Surya_RPG",
      avatarUrl: "data:image/webp;base64,AAAA",
      level: 4,
      totalXP: 450,
      currentStreak: 3,
      longestStreak: 7,
      isCurrentUser: true,
    });
  });
});

describe("google-oauth — PKCE, signed state cookie, and sanitizers", () => {
  it("generates distinct PKCE verifiers and deterministic S256 challenges", () => {
    const first = generatePkcePair();
    const second = generatePkcePair();
    expect(first.state).not.toBe(second.state);
    expect(first.codeVerifier).not.toBe(second.codeVerifier);
    expect(first.codeChallenge).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it("signs and verifies OAuth state cookies, rejecting tampered or expired tokens", () => {
    const now = 1_700_000_000_000;
    const signed = signOAuthCookiePayload(
      {
        state: "state-abc",
        codeVerifier: "verifier-xyz",
        timezone: "Asia/Kolkata",
        nextPath: "/leaderboard",
      },
      now
    );

    const verified = verifyOAuthCookiePayload(signed, now + 1000);
    expect(verified).toEqual({
      state: "state-abc",
      codeVerifier: "verifier-xyz",
      timezone: "Asia/Kolkata",
      nextPath: "/leaderboard",
      expiresAt: now + 10 * 60 * 1000,
    });

    const tampered = `${signed}x`;
    expect(verifyOAuthCookiePayload(tampered, now + 1000)).toBeNull();
    expect(verifyOAuthCookiePayload(signed, now + 11 * 60 * 1000)).toBeNull();
    expect(constantTimeEquals("state-abc", "state-abc")).toBe(true);
    expect(constantTimeEquals("state-abc", "state-def")).toBe(false);
  });

  it("sanitizes redirect paths, timezones, and Google username candidates", () => {
    expect(sanitizeNextPath("/dashboard")).toBe("/dashboard");
    expect(sanitizeNextPath("/leaderboard?page=2")).toBe("/leaderboard?page=2");
    expect(sanitizeNextPath("https://evil.com")).toBe("/dashboard");
    expect(sanitizeNextPath("//evil.com")).toBe("/dashboard");

    expect(sanitizeTimezone("America/New_York")).toBe("America/New_York");
    expect(sanitizeTimezone("Not/A_Zone")).toBe("Asia/Kolkata");

    expect(buildUsernameCandidate("Surya Pratap!", "surya@gmail.com")).toBe(
      "Surya_Pratap"
    );
    expect(buildUsernameCandidate("admin", "admin@gmail.com")).toMatch(
      /^player_[0-9a-f]{4}$/
    );
  });
});

describe("game-ranks — dynamic character title and class calculation", () => {
  it("defaults to Novice Initiate at level 1 with zero attribute XP", () => {
    const rank = getCharacterRank(1, [
      { systemKey: "strength", totalXp: 0, levelResult: { level: 1 } },
      { systemKey: "mind", totalXp: 0, levelResult: { level: 1 } },
    ]);
    expect(rank.fullTitle).toBe("Novice Initiate");
    expect(rank.crestEmoji).toBe("🌱");
  });

  it("derives tier and dominant class from overall level and top attribute XP", () => {
    const rank = getCharacterRank(26, [
      { systemKey: "strength", totalXp: 400, levelResult: { level: 4 } },
      { systemKey: "career", totalXp: 950, levelResult: { level: 7 } },
    ]);
    expect(rank.tierTitle).toBe("Steadfast");
    expect(rank.classTitle).toBe("Artificer");
    expect(rank.fullTitle).toBe("Steadfast Artificer");
    expect(rank.crestEmoji).toBe("🛡️");
  });
});

describe("validators — profile avatar upload", () => {
  it("accepts valid raster data URLs and null removal", () => {
    expect(
      UpdateAvatarSchema.safeParse({
        avatarUrl: "data:image/webp;base64,UklGRh4AAABXRUJQVlA4",
      }).success
    ).toBe(true);
    expect(
      UpdateAvatarSchema.safeParse({ avatarUrl: null }).success
    ).toBe(true);
  });

  it("rejects SVG payloads, remote URLs, and oversized strings", () => {
    expect(
      UpdateAvatarSchema.safeParse({
        avatarUrl: "data:image/svg+xml;base64,PHN2Zz4=",
      }).success
    ).toBe(false);
    expect(
      UpdateAvatarSchema.safeParse({
        avatarUrl: "https://example.com/pic.png",
      }).success
    ).toBe(false);
    expect(
      UpdateAvatarSchema.safeParse({
        avatarUrl: `data:image/png;base64,${"A".repeat(160_000)}`,
      }).success
    ).toBe(false);
  });
});
