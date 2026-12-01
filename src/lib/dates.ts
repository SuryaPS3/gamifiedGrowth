/**
 * TIMEZONE & DATE UTILITIES — Routine RPG
 *
 * All log_date values must be computed from the user's local timezone (NFR-3).
 * Never use `new Date().toISOString().split("T")[0]` — that's UTC, not local.
 */

import { formatInTimeZone } from "date-fns-tz";
import { subDays } from "date-fns";

/** Get today's date string in the user's timezone: 'YYYY-MM-DD' */
export function getTodayInTimezone(timezone: string): string {
  return formatInTimeZone(new Date(), timezone, "yyyy-MM-dd");
}

/** Get current ISO week key: '2026-W48' */
export function getISOWeekKey(timezone: string): string {
  const dateStr = formatInTimeZone(new Date(), timezone, "yyyy-MM-dd");
  const date = new Date(dateStr);
  return formatInTimeZone(date, timezone, "yyyy-'W'ww");
}

/** Get period_key for a given frequency */
export function getPeriodKey(
  frequency: "daily" | "weekly" | "one_off",
  timezone: string
): string {
  if (frequency === "daily") return getTodayInTimezone(timezone);
  if (frequency === "weekly") return getISOWeekKey(timezone);
  return "once";
}

/** Get the last N days as 'YYYY-MM-DD' strings (for consistency chart) */
export function getLastNDays(n: number, timezone: string): string[] {
  const today = new Date();
  const days: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    days.push(formatInTimeZone(subDays(today, i), timezone, "yyyy-MM-dd"));
  }
  return days;
}

/** Check if a backfill date is within the allowed window (2 days back) */
export function isValidBackfillDate(
  logDate: string,
  timezone: string,
  maxDaysBack = 2
): boolean {
  const today = getTodayInTimezone(timezone);
  const todayDate = new Date(today);
  const targetDate = new Date(logDate);
  const diffDays = Math.round(
    (todayDate.getTime() - targetDate.getTime()) / (1000 * 60 * 60 * 24)
  );
  return diffDays >= 0 && diffDays <= maxDaysBack;
}
