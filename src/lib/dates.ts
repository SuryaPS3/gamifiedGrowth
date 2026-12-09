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

export const HISTORY_PRESET_DAYS = [4, 7, 14, 30, 90] as const;
export const DEFAULT_HISTORY_DAYS = 4;
export const MAX_CUSTOM_HISTORY_DAYS = 180;

/** Strict calendar validation for 'YYYY-MM-DD' strings (rejects e.g. 2026-02-31) */
export function isValidIsoDate(dateStr: string | null | undefined): dateStr is string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const d = parseDateUtc(dateStr);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === dateStr;
}

/** Add/subtract whole calendar days to a 'YYYY-MM-DD' string in pure UTC */
export function addDaysToIsoDate(dateStr: string, deltaDays: number): string {
  const d = parseDateUtc(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return new Date(d.getTime() + deltaDays * 86_400_000).toISOString().slice(0, 10);
}

/** Enumerate 'YYYY-MM-DD' dates inclusively from fromDate to toDate (capped at maxDays) */
export function getDateRangeArray(
  fromDate: string,
  toDate: string,
  maxDays = MAX_CUSTOM_HISTORY_DAYS
): string[] {
  if (!isValidIsoDate(fromDate) || !isValidIsoDate(toDate) || fromDate > toDate) {
    return [];
  }
  const startMs = parseDateUtc(fromDate).getTime();
  const endMs = parseDateUtc(toDate).getTime();
  const totalDays = Math.min(
    Math.floor((endMs - startMs) / 86_400_000) + 1,
    maxDays
  );
  const out: string[] = [];
  for (let i = 0; i < totalDays; i++) {
    out.push(new Date(startMs + i * 86_400_000).toISOString().slice(0, 10));
  }
  return out;
}

export interface ResolvedHistoryRange {
  fromDate: string;
  toDate: string;
  daysBack: number;
  isCustomRange: boolean;
}

/**
 * Resolve history query bounds:
 * - Defaults to the last 4 days for fast queries & light rendering
 * - Supports preset windows (4, 7, 14, 30, 90 days)
 * - Supports explicit custom [from, to] clamped <= today and max 180 days
 */
export function resolveHistoryRange(params: {
  days?: number | string | null;
  from?: string | null;
  to?: string | null;
  today: string;
  defaultDays?: number;
  maxCustomDays?: number;
}): ResolvedHistoryRange {
  const defaultDays = params.defaultDays ?? DEFAULT_HISTORY_DAYS;
  const maxCustomDays = params.maxCustomDays ?? MAX_CUSTOM_HISTORY_DAYS;
  const hasFrom = isValidIsoDate(params.from);
  const hasTo = isValidIsoDate(params.to);

  if (hasFrom || hasTo) {
    const rawTo = hasTo ? params.to! : params.today;
    const toDate = rawTo > params.today ? params.today : rawTo;
    const fallbackFrom = addDaysToIsoDate(toDate, -(defaultDays - 1));
    const rawFrom = hasFrom ? params.from! : fallbackFrom;
    let fromDate = rawFrom > toDate ? toDate : rawFrom;

    const spanDays =
      Math.floor(
        (parseDateUtc(toDate).getTime() - parseDateUtc(fromDate).getTime()) /
          86_400_000
      ) + 1;

    if (spanDays > maxCustomDays) {
      fromDate = addDaysToIsoDate(toDate, -(maxCustomDays - 1));
    }

    return {
      fromDate,
      toDate,
      daysBack: Math.min(spanDays, maxCustomDays),
      isCustomRange: true,
    };
  }

  const parsedDays = Number(params.days);
  const safeDays = (HISTORY_PRESET_DAYS as readonly number[]).includes(parsedDays)
    ? parsedDays
    : defaultDays;

  return {
    fromDate: addDaysToIsoDate(params.today, -(safeDays - 1)),
    toDate: params.today,
    daysBack: safeDays,
    isCustomRange: false,
  };
}
