import { addDaysToIsoDate, isValidIsoDate } from "@/lib/dates";
import { calculateLevel } from "@/lib/leveling.engine";

export const DEFAULT_LEADERBOARD_PAGE_SIZE = 20;
export const MAX_LEADERBOARD_PAGE_SIZE = 50;

export interface StreakResult {
  currentStreak: number;
  longestStreak: number;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  avatarUrl: string | null;
  level: number;
  totalXP: number;
  currentStreak: number;
  longestStreak: number;
  isCurrentUser: boolean;
}

export interface LeaderboardPagination {
  page: number;
  pageSize: number;
  totalUsers: number;
  totalPages: number;
  hasPreviousPage: boolean;
  hasNextPage: boolean;
}

export interface LeaderboardData {
  entries: LeaderboardEntry[];
  currentUser: LeaderboardEntry;
  pagination: LeaderboardPagination;
}

export function resolveLeaderboardDisplayName(
  username: string | null | undefined,
  email: string
): string {
  const trimmed = username?.trim();
  if (trimmed) return trimmed;
  const localPart = email.split("@")[0]?.trim();
  return localPart || "Adventurer";
}

export function normalizeLeaderboardPagination(params: {
  page?: string | number | null;
  pageSize?: string | number | null;
}): { page: number; pageSize: number } {
  const rawPage = Number(params.page);
  const page =
    Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;

  const rawSize = Number(params.pageSize);
  const pageSize =
    Number.isFinite(rawSize) && rawSize >= 1
      ? Math.min(MAX_LEADERBOARD_PAGE_SIZE, Math.max(1, Math.floor(rawSize)))
      : DEFAULT_LEADERBOARD_PAGE_SIZE;

  return { page, pageSize };
}

export function computeUserStreaks(
  activeDatesInput: Iterable<string>,
  restDatesInput: Iterable<string>,
  today: string
): StreakResult {
  if (!isValidIsoDate(today)) {
    return { currentStreak: 0, longestStreak: 0 };
  }

  const activeSet = new Set<string>();
  for (const d of activeDatesInput) {
    if (isValidIsoDate(d) && d <= today) {
      activeSet.add(d);
    }
  }

  if (activeSet.size === 0) {
    return { currentStreak: 0, longestStreak: 0 };
  }

  const restSet = new Set<string>();
  for (const d of restDatesInput) {
    if (isValidIsoDate(d) && d <= today) {
      restSet.add(d);
    }
  }

  let cursor = today;
  if (!activeSet.has(cursor) && !restSet.has(cursor)) {
    cursor = addDaysToIsoDate(today, -1);
  }

  let currentStreak = 0;
  while (activeSet.has(cursor) || restSet.has(cursor)) {
    if (activeSet.has(cursor)) {
      currentStreak += 1;
    }
    cursor = addDaysToIsoDate(cursor, -1);
  }

  const allDates = Array.from(new Set([...activeSet, ...restSet])).sort();
  let run = 0;
  let longestStreak = 0;
  let prevDate: string | null = null;

  for (const dateStr of allDates) {
    if (prevDate !== null && addDaysToIsoDate(prevDate, 1) !== dateStr) {
      run = 0;
    }
    if (activeSet.has(dateStr)) {
      run += 1;
      if (run > longestStreak) {
        longestStreak = run;
      }
    }
    prevDate = dateStr;
  }

  return { currentStreak, longestStreak };
}

export function buildLeaderboardEntry(params: {
  rank: number;
  userId: string;
  username: string | null;
  email: string;
  avatarUrl?: string | null;
  totalXP: number;
  streaks: StreakResult;
  currentUserId: string;
}): LeaderboardEntry {
  const { level } = calculateLevel(params.totalXP, "overall");

  return {
    rank: params.rank,
    userId: params.userId,
    username: resolveLeaderboardDisplayName(params.username, params.email),
    avatarUrl: params.avatarUrl ?? null,
    level,
    totalXP: params.totalXP,
    currentStreak: params.streaks.currentStreak,
    longestStreak: params.streaks.longestStreak,
    isCurrentUser: params.userId === params.currentUserId,
  };
}
