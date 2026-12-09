/**
 * TIMEZONE & DATE UTILITIES — Routine RPG
 *
 * All log_date values must be computed from the user's local timezone (NFR-3).
 * Never use `new Date().toISOString().split("T")[0]` — that's UTC, not local.
 */

import { formatInTimeZone } from "date-fns-tz";
import { subDays } from "date-fns";

/** Parse a 'YYYY-MM-DD' date string strictly as UTC midnight (no local TZ drift) */
function parseDateUtc(dateStr: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return new Date(NaN);
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
}

/** Get today's date string in the user's timezone: 'YYYY-MM-DD' */
export function getTodayInTimezone(timezone: string, now: Date = new Date()): string {
  return formatInTimeZone(now, timezone, "yyyy-MM-dd");
}

/**
 * Get current ISO week key in the user's timezone: '2026-W49'
 * Uses ISO week-numbering year (RRRR) + ISO week (II) directly in the target TZ.
 */
export function getISOWeekKey(timezone: string, now: Date = new Date()): string {
  return formatInTimeZone(now, timezone, "RRRR-'W'II");
}

/**
 * Get the Monday–Sunday date bounds ('YYYY-MM-DD') of the current ISO week
 * in the user's timezone. Used for Rest Shield weekly allowance checks.
 */
export function getISOWeekBounds(
  timezone: string,
  now: Date = new Date()
): { weekStart: string; weekEnd: string } {
  const todayStr = getTodayInTimezone(timezone, now);
  // ISO day of week: 1 (Mon) .. 7 (Sun)
  const isoDay = Number(formatInTimeZone(now, timezone, "i"));
  const todayUtc = parseDateUtc(todayStr);
  const mondayMs = todayUtc.getTime() - (isoDay - 1) * 86_400_000;
  const sundayMs = mondayMs + 6 * 86_400_000;
  return {
    weekStart: new Date(mondayMs).toISOString().slice(0, 10),
    weekEnd: new Date(sundayMs).toISOString().slice(0, 10),
  };
}

/** Get period_key for a given frequency */
export function getPeriodKey(
  frequency: "daily" | "weekly" | "one_off",
  timezone: string,
  now: Date = new Date()
): string {
  if (frequency === "daily") return getTodayInTimezone(timezone, now);
  if (frequency === "weekly") return getISOWeekKey(timezone, now);
  return "once";
}

/**
 * Compute period_key for an explicit 'YYYY-MM-DD' calendar date (used for backfills).
 */
export function getPeriodKeyForDate(
  frequency: "daily" | "weekly" | "one_off",
  logDate: string
): string {
  if (frequency === "daily") return logDate;
  if (frequency === "weekly") {
    const utcDate = parseDateUtc(logDate);
    if (Number.isNaN(utcDate.getTime())) return logDate;
    return formatInTimeZone(utcDate, "UTC", "RRRR-'W'II");
  }
  return "once";
}

/** Format a timestamp into a readable local time like '7:42 PM' in the user's timezone */
export function formatTimeInTimezone(date: Date, timezone: string): string {
  return formatInTimeZone(date, timezone, "h:mm a");
}

/** Get the last N days as 'YYYY-MM-DD' strings (for consistency chart) */
export function getLastNDays(n: number, timezone: string, now: Date = new Date()): string[] {
  const days: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    days.push(formatInTimeZone(subDays(now, i), timezone, "yyyy-MM-dd"));
  }
  return days;
}

/** Check if a backfill date ('YYYY-MM-DD') is within the allowed window (default 2 days back) */
export function isValidBackfillDate(
  logDate: string,
  timezone: string,
  maxDaysBack = 2,
  now: Date = new Date()
): boolean {
  const todayStr = getTodayInTimezone(timezone, now);
  const todayDate = parseDateUtc(todayStr);
  const targetDate = parseDateUtc(logDate);
  if (Number.isNaN(targetDate.getTime())) return false;
  const diffDays = Math.round(
    (todayDate.getTime() - targetDate.getTime()) / (1000 * 60 * 60 * 24)
  );
  return diffDays >= 0 && diffDays <= maxDaysBack;
}
