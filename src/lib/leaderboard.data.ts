import { db } from "@/db/client";
import { restDays, taskLogs, users, type User } from "@/db/schema";
import { getTodayInTimezone } from "@/lib/dates";
import {
  buildLeaderboardEntry,
  computeUserStreaks,
  normalizeLeaderboardPagination,
  type LeaderboardData,
  type LeaderboardEntry,
} from "@/lib/leaderboard.engine";
import {
  and,
  asc,
  count,
  eq,
  gt,
  inArray,
  isNull,
  sql,
} from "drizzle-orm";

export interface LeaderboardQueryOptions {
  page?: string | number | null;
  pageSize?: string | number | null;
}

export async function getLeaderboardData(
  currentUser: User,
  options: LeaderboardQueryOptions = {}
): Promise<LeaderboardData> {
  const { page, pageSize } = normalizeLeaderboardPagination(options);

  const [totalRow] = await db.select({ totalUsers: count() }).from(users);
  const totalUsers = Number(totalRow?.totalUsers ?? 0);
  const totalPages = Math.max(1, Math.ceil(totalUsers / pageSize));
  const safePage = Math.min(page, totalPages);
  const offset = (safePage - 1) * pageSize;

  const totalXpExpr = sql<number>`COALESCE(SUM(${taskLogs.xpAwarded}), 0)`.mapWith(Number);

  const rankedUsers = db.$with("ranked_users").as(
    db
      .select({
        id: users.id,
        username: users.username,
        email: users.email,
        avatarUrl: users.avatarUrl,
        timezone: users.timezone,
        totalXp: totalXpExpr.as("total_xp"),
        rank: sql<number>`ROW_NUMBER() OVER (ORDER BY COALESCE(SUM(${taskLogs.xpAwarded}), 0) DESC, ${users.createdAt} ASC, ${users.id} ASC)`
          .mapWith(Number)
          .as("rank"),
      })
      .from(users)
      .leftJoin(
        taskLogs,
        and(eq(taskLogs.userId, users.id), isNull(taskLogs.voidedAt))
      )
      .groupBy(
        users.id,
        users.username,
        users.email,
        users.avatarUrl,
        users.timezone,
        users.createdAt
      )
  );

  const [pagedRows, currentUserRows] = await Promise.all([
    db
      .with(rankedUsers)
      .select()
      .from(rankedUsers)
      .orderBy(asc(rankedUsers.rank))
      .limit(pageSize)
      .offset(offset),
    db
      .with(rankedUsers)
      .select()
      .from(rankedUsers)
      .where(eq(rankedUsers.id, currentUser.id))
      .limit(1),
  ]);

  const targetUserIds = Array.from(
    new Set([
      ...pagedRows.map((row) => row.id),
      ...(currentUserRows[0] ? [currentUserRows[0].id] : [currentUser.id]),
    ])
  );

  const [activeLogDatesRows, restDateRows] =
    targetUserIds.length > 0
      ? await Promise.all([
          db
            .selectDistinct({
              userId: taskLogs.userId,
              logDate: taskLogs.logDate,
            })
            .from(taskLogs)
            .where(
              and(
                inArray(taskLogs.userId, targetUserIds),
                isNull(taskLogs.voidedAt),
                gt(taskLogs.xpBase, 0)
              )
            ),
          db
            .select({
              userId: restDays.userId,
              restDate: restDays.restDate,
            })
            .from(restDays)
            .where(inArray(restDays.userId, targetUserIds)),
        ])
      : [[], []];

  const activeByUser = new Map<string, string[]>();
  for (const row of activeLogDatesRows) {
    const existing = activeByUser.get(row.userId);
    if (existing) {
      existing.push(row.logDate);
    } else {
      activeByUser.set(row.userId, [row.logDate]);
    }
  }

  const restByUser = new Map<string, string[]>();
  for (const row of restDateRows) {
    const existing = restByUser.get(row.userId);
    if (existing) {
      existing.push(row.restDate);
    } else {
      restByUser.set(row.userId, [row.restDate]);
    }
  }

  const toEntry = (row: {
    id: string;
    username: string | null;
    email: string;
    avatarUrl: string | null;
    timezone: string;
    totalXp: number;
    rank: number;
  }): LeaderboardEntry => {
    const today = getTodayInTimezone(row.timezone);
    const streaks = computeUserStreaks(
      activeByUser.get(row.id) ?? [],
      restByUser.get(row.id) ?? [],
      today
    );
    return buildLeaderboardEntry({
      rank: Number(row.rank),
      userId: row.id,
      username: row.username,
      email: row.email,
      avatarUrl: row.avatarUrl,
      totalXP: Number(row.totalXp ?? 0),
      streaks,
      currentUserId: currentUser.id,
    });
  };

  const entries = pagedRows.map(toEntry);
  const currentUserEntry =
    entries.find((entry) => entry.isCurrentUser) ??
    (currentUserRows[0]
      ? toEntry(currentUserRows[0])
      : toEntry({
          id: currentUser.id,
          username: currentUser.username,
          email: currentUser.email,
          avatarUrl: currentUser.avatarUrl ?? null,
          timezone: currentUser.timezone,
          totalXp: 0,
          rank: totalUsers + 1,
        }));

  return {
    entries,
    currentUser: currentUserEntry,
    pagination: {
      page: safePage,
      pageSize,
      totalUsers,
      totalPages,
      hasPreviousPage: safePage > 1,
      hasNextPage: safePage < totalPages,
    },
  };
}
