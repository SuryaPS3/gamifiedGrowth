/**
 * HISTORY DATA FETCHER — Routine RPG
 *
 * Server-side data access for `/history`.
 * Queries non-voided task_logs within the selected window (7/14/30/90 days),
 * joins all attributes/specializations/tasks (including archived ones so past
 * XP history always displays real labels), and builds daily XP chart data +
 * 2-day backfill options.
 */

import { db } from "@/db/client";
import {
  attributes,
  restDays,
  specializations,
  taskLogs,
  tasks,
  type User,
} from "@/db/schema";
import {
  formatTimeInTimezone,
  getLastNDays,
  getTodayInTimezone,
} from "@/lib/dates";
import { and, desc, eq, gte, isNull, lte } from "drizzle-orm";

export interface HistoryLogItem {
  id: string;
  taskId: string;
  taskTitle: string;
  attributeId: string;
  attributeName: string;
  attributeColor: string;
  attributeSystemKey: string;
  specializationName: string | null;
  frequency: string;
  isDebuff: boolean;
  xpBase: number;
  xpAwarded: number;
  durationMin: number | null;
  logDate: string;
  periodKey: string;
  loggedTimeLocal: string;
}

export interface DailyChartPoint {
  date: string;
  label: string;
  positiveXp: number;
  debuffXp: number; // positive magnitude for stacked/separate display
  netXp: number;
  isRestDay: boolean;
}

export interface BackfillTaskOption {
  id: string;
  title: string;
  xpValue: number;
  attributeId: string;
  attributeName: string;
  attributeSystemKey: string;
}

export interface HistoryData {
  today: string;
  daysBack: number;
  timezone: string;
  logs: HistoryLogItem[];
  dailyChart: DailyChartPoint[];
  restDays: Array<{ restDate: string; reason: string | null }>;
  attributes: Array<{ id: string; name: string; color: string; systemKey: string }>;
  backfillDates: string[]; // [yesterday, 2-days-ago]
  backfillTasks: BackfillTaskOption[];
  completedTaskIdsByDate: Record<string, string[]>;
  summary: {
    questsCompleted: number;
    slipUpsLogged: number;
    netXp: number;
    activeDays: number;
  };
}

function formatShortDate(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  return utc.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export async function getHistoryData(
  user: User,
  daysBack = 30
): Promise<HistoryData> {
  const safeDays = [7, 14, 30, 90].includes(daysBack) ? daysBack : 30;
  const today = getTodayInTimezone(user.timezone);
  const windowDays = getLastNDays(safeDays, user.timezone);
  const fromDate = windowDays[0];
  const last3Days = getLastNDays(3, user.timezone);
  const backfillDates = [last3Days[1], last3Days[0]]; // yesterday, 2 days ago

  const [allAttrs, allSpecs, allTasks, logsRaw, restRows] = await Promise.all([
    db
      .select()
      .from(attributes)
      .where(eq(attributes.userId, user.id))
      .orderBy(attributes.sortOrder),
    db
      .select()
      .from(specializations)
      .where(eq(specializations.userId, user.id)),
    db.select().from(tasks).where(eq(tasks.userId, user.id)),
    db
      .select()
      .from(taskLogs)
      .where(
        and(
          eq(taskLogs.userId, user.id),
          isNull(taskLogs.voidedAt),
          gte(taskLogs.logDate, fromDate),
          lte(taskLogs.logDate, today)
        )
      )
      .orderBy(desc(taskLogs.logDate), desc(taskLogs.loggedAt)),
    db
      .select()
      .from(restDays)
      .where(
        and(
          eq(restDays.userId, user.id),
          gte(restDays.restDate, fromDate),
          lte(restDays.restDate, today)
        )
      ),
  ]);

  const attrMap = new Map(allAttrs.map((a) => [a.id, a]));
  const specMap = new Map(allSpecs.map((s) => [s.id, s]));
  const taskMap = new Map(allTasks.map((t) => [t.id, t]));
  const restDateSet = new Set(restRows.map((r) => r.restDate));

  const logs: HistoryLogItem[] = logsRaw.map((log) => {
    const task = taskMap.get(log.taskId);
    const attr = attrMap.get(log.attributeId);
    const spec = log.specializationId ? specMap.get(log.specializationId) : undefined;
    return {
      id: log.id,
      taskId: log.taskId,
      taskTitle: task?.title ?? "Archived Quest",
      attributeId: log.attributeId,
      attributeName: attr?.name ?? "Unknown",
      attributeColor: attr?.color ?? "#7c3aed",
      attributeSystemKey: attr?.systemKey ?? "",
      specializationName: spec?.name ?? null,
      frequency: task?.frequency ?? "daily",
      isDebuff: log.xpBase < 0,
      xpBase: log.xpBase,
      xpAwarded: log.xpAwarded,
      durationMin: log.durationMin,
      logDate: log.logDate,
      periodKey: log.periodKey,
      loggedTimeLocal: formatTimeInTimezone(log.loggedAt, user.timezone),
    };
  });

  // Daily chart over last 14 days (or window if 7d)
  const chartDays = getLastNDays(Math.min(safeDays, 14), user.timezone);
  const byDayTotals = new Map<
    string,
    { positiveXp: number; debuffXp: number; netXp: number }
  >();

  for (const log of logs) {
    const bucket = byDayTotals.get(log.logDate) ?? {
      positiveXp: 0,
      debuffXp: 0,
      netXp: 0,
    };
    if (log.xpAwarded >= 0) bucket.positiveXp += log.xpAwarded;
    else bucket.debuffXp += Math.abs(log.xpAwarded);
    bucket.netXp += log.xpAwarded;
    byDayTotals.set(log.logDate, bucket);
  }

  const dailyChart: DailyChartPoint[] = chartDays.map((d) => {
    const totals = byDayTotals.get(d) ?? { positiveXp: 0, debuffXp: 0, netXp: 0 };
    return {
      date: d,
      label: formatShortDate(d),
      positiveXp: totals.positiveXp,
      debuffXp: totals.debuffXp,
      netXp: totals.netXp,
      isRestDay: restDateSet.has(d),
    };
  });

  // Track which daily tasks are already completed on backfill dates
  const completedTaskIdsByDate: Record<string, string[]> = {};
  for (const d of backfillDates) {
    completedTaskIdsByDate[d] = logs
      .filter((l) => l.logDate === d && !l.isDebuff)
      .map((l) => l.taskId);
  }

  const backfillTasks: BackfillTaskOption[] = allTasks
    .filter((t) => !t.archivedAt && !t.isDebuff && t.frequency === "daily")
    .map((t) => {
      const attr = attrMap.get(t.attributeId);
      return {
        id: t.id,
        title: t.title,
        xpValue: t.xpValue,
        attributeId: t.attributeId,
        attributeName: attr?.name ?? "Unknown",
        attributeSystemKey: attr?.systemKey ?? "",
      };
    });

  // Summary metrics
  let questsCompleted = 0;
  let slipUpsLogged = 0;
  let netXp = 0;
  const activeDaySet = new Set<string>();

  for (const log of logs) {
    netXp += log.xpAwarded;
    if (log.isDebuff) {
      slipUpsLogged++;
    } else {
      questsCompleted++;
      activeDaySet.add(log.logDate);
    }
  }

  return {
    today,
    daysBack: safeDays,
    timezone: user.timezone,
    logs,
    dailyChart,
    restDays: restRows.map((r) => ({ restDate: r.restDate, reason: r.reason })),
    attributes: allAttrs
      .filter((a) => !a.isArchived)
      .map((a) => ({
        id: a.id,
        name: a.name,
        color: a.color,
        systemKey: a.systemKey,
      })),
    backfillDates,
    backfillTasks,
    completedTaskIdsByDate,
    summary: {
      questsCompleted,
      slipUpsLogged,
      netXp,
      activeDays: activeDaySet.size,
    },
  };
}
