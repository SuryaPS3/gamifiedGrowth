"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { completeTaskAction, voidLogByIdAction } from "@/actions/logs.actions";
import type { HistoryData, HistoryLogItem } from "@/lib/history.data";
import {
  History,
  Search,
  RotateCcw,
  Calendar,
  CalendarPlus,
  Shield,
  Check,
  X,
  Flame,
  Zap,
} from "lucide-react";
import { clsx } from "clsx";

interface HistoryViewProps {
  data: HistoryData;
}

const ATTR_ICONS: Record<string, string> = {
  mind: "🧠",
  knowledge: "📚",
  strength: "💪",
  endurance: "🏃",
  creativity: "🎸",
  social: "🤝",
  career: "💼",
  discipline: "🛡️",
};

function formatDayHeading(
  dateStr: string,
  today: string,
  yesterday: string
): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const formatted = new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
  if (dateStr === today) return `Today · ${formatted}`;
  if (dateStr === yesterday) return `Yesterday · ${formatted}`;
  return formatted;
}

export function HistoryView({ data }: HistoryViewProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "quests" | "debuffs">("all");
  const [selectedAttrId, setSelectedAttrId] = useState<string>("all");

  // Backfill drawer state
  const [showBackfill, setShowBackfill] = useState(false);
  const [backfillDate, setBackfillDate] = useState(data.backfillDates[0] ?? "");

  // Custom date range state
  const [showCustomRange, setShowCustomRange] = useState(data.isCustomRange);
  const [customFrom, setCustomFrom] = useState(data.fromDate);
  const [customTo, setCustomTo] = useState(data.toDate);

  const restMap = useMemo(
    () => new Map(data.restDays.map((r) => [r.restDate, r.reason])),
    [data.restDays]
  );

  const filteredLogs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.logs.filter((log) => {
      if (typeFilter === "quests" && log.isDebuff) return false;
      if (typeFilter === "debuffs" && !log.isDebuff) return false;
      if (selectedAttrId !== "all" && log.attributeId !== selectedAttrId) {
        return false;
      }
      if (q) {
        const hay =
          `${log.taskTitle} ${log.attributeName} ${log.specializationName ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data.logs, query, typeFilter, selectedAttrId]);

  const groupedDays = useMemo(() => {
    const groups = new Map<string, HistoryLogItem[]>();
    for (const log of filteredLogs) {
      const list = groups.get(log.logDate) ?? [];
      list.push(log);
      groups.set(log.logDate, list);
    }
    return Array.from(groups.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [filteredLogs]);

  const completedOnBackfillDate = useMemo(
    () => new Set(data.completedTaskIdsByDate[backfillDate] ?? []),
    [data.completedTaskIdsByDate, backfillDate]
  );

  function handleUndoLog(log: HistoryLogItem) {
    startTransition(async () => {
      const res = await voidLogByIdAction(log.id);
      if (res.success) {
        toast.success(`Undid "${log.taskTitle}" (${res.xpRemoved ?? log.xpAwarded} XP)`);
        router.refresh();
      } else {
        toast.error(res.error ?? "Failed to undo log.");
      }
    });
  }

  function handleBackfillComplete(taskId: string, title: string) {
    if (!backfillDate) return;
    startTransition(async () => {
      const res = await completeTaskAction({
        taskId,
        completed: true,
        logDate: backfillDate,
        clientOpId: crypto.randomUUID(),
      });
      if (res.success) {
        toast.success(
          res.alreadyCompleted
            ? `"${title}" already logged for ${backfillDate}`
            : `Backfilled "${title}" (+${res.xpAwarded ?? 0} XP)`
        );
        router.refresh();
      } else {
        toast.error(res.error ?? "Could not backfill quest.");
      }
    });
  }

  return (
    <div className="space-y-4">
      {/* Header + Window Selector */}
      <div className="rpg-card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-rpg-accent/15 border border-rpg-accent/30 flex items-center justify-center">
              <History className="w-5 h-5 text-rpg-accent" />
            </div>
            <div>
              <h1 className="text-lg font-bold">Quest History</h1>
              <p className="text-xs text-rpg-muted">
                {data.isCustomRange
                  ? `${data.fromDate} → ${data.toDate} (${data.daysBack}d · ${data.timezone})`
                  : `Last ${data.daysBack} days (${data.timezone})`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowBackfill((v) => !v)}
            className="rpg-btn-ghost flex items-center gap-1.5 px-3 py-1.5 text-xs"
          >
            <CalendarPlus className="w-3.5 h-3.5 text-rpg-sky" />
            <span>Backfill</span>
          </button>
        </div>

        {/* Summary strip */}
        <div className="grid grid-cols-3 gap-2.5">
          <div className="bg-rpg-surface rounded-xl p-3">
            <p className="text-[11px] text-rpg-muted">Completed</p>
            <p className="text-lg font-bold text-rpg-emerald">
              {data.summary.questsCompleted}
            </p>
          </div>
          <div className="bg-rpg-surface rounded-xl p-3">
            <p className="text-[11px] text-rpg-muted">Net XP</p>
            <p
              className={clsx(
                "text-lg font-bold",
                data.summary.netXp >= 0 ? "text-rpg-gold" : "text-rpg-rose"
              )}
            >
              {data.summary.netXp >= 0 ? `+${data.summary.netXp}` : data.summary.netXp}
            </p>
          </div>
          <div className="bg-rpg-surface rounded-xl p-3">
            <p className="text-[11px] text-rpg-muted">Active Days</p>
            <p className="text-lg font-bold flex items-center gap-1">
              <Flame className="w-4 h-4 text-rpg-gold" />
              {data.summary.activeDays}
            </p>
          </div>
        </div>

        {/* Time Range Pills + Custom Date Toggle */}
        <div className="space-y-2.5">
          <div className="flex gap-1.5">
            {[4, 7, 14, 30, 90].map((d) => (
              <Link
                key={d}
                href={`/history?days=${d}`}
                onClick={() => setShowCustomRange(false)}
                className={clsx(
                  "flex-1 text-center py-1.5 rounded-lg text-xs font-medium border transition-colors",
                  !data.isCustomRange && data.daysBack === d
                    ? "border-rpg-accent bg-rpg-accent/15 text-rpg-accent"
                    : "border-rpg-border text-rpg-muted hover:text-rpg-text"
                )}
              >
                {d}d
              </Link>
            ))}
            <button
              type="button"
              onClick={() => {
                setCustomFrom(data.fromDate);
                setCustomTo(data.toDate);
                setShowCustomRange((v) => !v);
              }}
              className={clsx(
                "px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors flex items-center gap-1",
                data.isCustomRange || showCustomRange
                  ? "border-rpg-accent bg-rpg-accent/15 text-rpg-accent"
                  : "border-rpg-border text-rpg-muted hover:text-rpg-text"
              )}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Custom</span>
            </button>
          </div>

          {showCustomRange && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!customFrom || !customTo) return;
                const [from, to] =
                  customFrom <= customTo
                    ? [customFrom, customTo]
                    : [customTo, customFrom];
                router.push(`/history?from=${from}&to=${to}`);
              }}
              className="bg-rpg-surface border border-rpg-border rounded-xl p-3 space-y-2.5"
            >
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="block text-[10px] uppercase tracking-wider text-rpg-muted">
                    From date
                  </span>
                  <input
                    type="date"
                    value={customFrom}
                    max={customTo || data.today}
                    onChange={(e) => setCustomFrom(e.target.value)}
                    required
                    className="w-full bg-rpg-bg border border-rpg-border rounded-lg px-2.5 py-1.5 text-xs text-rpg-text focus:outline-none focus:border-rpg-accent"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block text-[10px] uppercase tracking-wider text-rpg-muted">
                    To date
                  </span>
                  <input
                    type="date"
                    value={customTo}
                    min={customFrom || undefined}
                    max={data.today}
                    onChange={(e) => setCustomTo(e.target.value)}
                    required
                    className="w-full bg-rpg-bg border border-rpg-border rounded-lg px-2.5 py-1.5 text-xs text-rpg-text focus:outline-none focus:border-rpg-accent"
                  />
                </label>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-rpg-muted">
                  Bounded query (max 180d)
                </span>
                <div className="flex items-center gap-2">
                  {data.isCustomRange && (
                    <Link
                      href="/history"
                      onClick={() => setShowCustomRange(false)}
                      className="text-xs text-rpg-muted hover:text-rpg-text px-2 py-1"
                    >
                      Reset 4d
                    </Link>
                  )}
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-rpg-accent text-white hover:opacity-90 transition-opacity"
                  >
                    Apply Range
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* 2-Day Backfill Drawer */}
      {showBackfill && (
        <div className="rpg-card p-5 space-y-3 border-rpg-sky/40">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CalendarPlus className="w-4 h-4 text-rpg-sky" />
              <h2 className="font-semibold text-sm">Log Forgotten Quest (2-Day Window)</h2>
            </div>
            <button
              type="button"
              onClick={() => setShowBackfill(false)}
              className="text-rpg-muted hover:text-rpg-text"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex gap-2">
            {data.backfillDates.map((d, idx) => (
              <button
                key={d}
                type="button"
                onClick={() => setBackfillDate(d)}
                className={clsx(
                  "flex-1 py-2 px-3 rounded-xl text-xs border transition-colors",
                  backfillDate === d
                    ? "border-rpg-sky bg-rpg-sky/15 text-rpg-sky font-semibold"
                    : "border-rpg-border text-rpg-muted"
                )}
              >
                {idx === 0 ? `Yesterday (${d})` : `2 days ago (${d})`}
              </button>
            ))}
          </div>

          {data.backfillTasks.length === 0 ? (
            <p className="text-xs text-rpg-muted">No active daily quests to backfill.</p>
          ) : (
            <div className="divide-y divide-rpg-border max-h-60 overflow-y-auto">
              {data.backfillTasks.map((t) => {
                const alreadyDone = completedOnBackfillDate.has(t.id);
                return (
                  <div
                    key={t.id}
                    className="py-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium truncate">{t.title}</p>
                      <p className="text-[11px] text-rpg-muted">
                        {ATTR_ICONS[t.attributeSystemKey] ?? "⚡"} {t.attributeName} · +{t.xpValue} XP
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={isPending || alreadyDone}
                      onClick={() => handleBackfillComplete(t.id, t.title)}
                      className={clsx(
                        "px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors",
                        alreadyDone
                          ? "bg-rpg-emerald/15 text-rpg-emerald border border-rpg-emerald/30"
                          : "bg-rpg-sky hover:bg-sky-400 text-slate-950 disabled:opacity-50"
                      )}
                    >
                      {alreadyDone ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Done</span>
                        </>
                      ) : (
                        <span>Log</span>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Daily XP Bar Chart */}
      <div className="rpg-card p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-sm flex items-center gap-1.5">
            <Zap className="w-4 h-4 text-rpg-gold" />
            <span>Daily XP ({data.dailyChart.length}d)</span>
          </h2>
          <span className="text-[11px] text-rpg-muted">Net XP per day</span>
        </div>

        <div className="h-40">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.dailyChart}>
              <XAxis
                dataKey="label"
                tick={{ fill: "#64748b", fontSize: 10 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fill: "#64748b", fontSize: 10 }}
                axisLine={false}
                tickLine={false}
                width={32}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#1a1d26",
                  border: "1px solid #2a2d3a",
                  borderRadius: "0.75rem",
                  fontSize: "12px",
                  color: "#e2e8f0",
                }}
              />
              <Bar dataKey="positiveXp" name="Earned XP" fill="#7c3aed" radius={[4, 4, 0, 0]} />
              <Bar dataKey="debuffXp" name="Debuff Penalty" fill="#f43f5e" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Filters */}
      <div className="rpg-card p-4 space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-rpg-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter completed quests..."
            className="w-full bg-rpg-surface border border-rpg-border rounded-xl pl-9 pr-3 py-2
                       text-xs text-rpg-text placeholder:text-rpg-muted focus:outline-none focus:border-rpg-accent"
          />
        </div>

        <div className="flex gap-1.5">
          {(
            [
              { id: "all", label: "All" },
              { id: "quests", label: "Quests (+XP)" },
              { id: "debuffs", label: "Debuffs (-XP)" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTypeFilter(t.id)}
              className={clsx(
                "px-3 py-1 rounded-lg text-xs border transition-colors",
                typeFilter === t.id
                  ? "border-rpg-accent bg-rpg-accent/15 text-rpg-accent font-medium"
                  : "border-rpg-border text-rpg-muted"
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => setSelectedAttrId("all")}
            className={clsx(
              "px-2.5 py-1 rounded-lg text-xs border transition-colors",
              selectedAttrId === "all"
                ? "border-rpg-accent bg-rpg-accent/15 text-rpg-accent"
                : "border-rpg-border text-rpg-muted"
            )}
          >
            All Stats
          </button>
          {data.attributes.map((attr) => (
            <button
              key={attr.id}
              type="button"
              onClick={() => setSelectedAttrId(attr.id)}
              className={clsx(
                "px-2.5 py-1 rounded-lg text-xs border transition-colors",
                selectedAttrId === attr.id
                  ? "border-rpg-accent bg-rpg-accent/15 text-rpg-accent"
                  : "border-rpg-border text-rpg-muted"
              )}
            >
              {ATTR_ICONS[attr.systemKey] ?? "⚡"} {attr.name}
            </button>
          ))}
        </div>
      </div>

      {/* Grouped Timeline */}
      {groupedDays.length === 0 ? (
        <div className="rpg-card p-6 text-center space-y-1">
          <p className="text-sm text-rpg-muted">No completed quests match your filter.</p>
          <p className="text-xs text-rpg-muted">
            Check off quests on Home or use Backfill above to log a missed day.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {groupedDays.map(([dateStr, items]) => {
            const dayNetXp = items.reduce((s, i) => s + i.xpAwarded, 0);
            const restReason = restMap.get(dateStr);

            return (
              <div key={dateStr} className="rpg-card overflow-hidden">
                <div className="px-4 py-3 border-b border-rpg-border bg-rpg-surface/50 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h3 className="text-xs font-semibold">
                      {formatDayHeading(dateStr, data.today, data.backfillDates[0] ?? "")}
                    </h3>
                    {restReason !== undefined && (
                      <span className="flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-rpg-sky/15 text-rpg-sky border border-rpg-sky/30">
                        <Shield className="w-3 h-3" />
                        Rest ({restReason ?? "day"})
                      </span>
                    )}
                  </div>
                  <span
                    className={clsx(
                      "text-xs font-bold",
                      dayNetXp >= 0 ? "text-rpg-emerald" : "text-rpg-rose"
                    )}
                  >
                    {dayNetXp >= 0 ? `+${dayNetXp}` : dayNetXp} XP
                  </span>
                </div>

                <div className="divide-y divide-rpg-border">
                  {items.map((log) => {
                    const wasClamped = !log.isDebuff && log.xpAwarded < log.xpBase;
                    const hadBonus = !log.isDebuff && log.xpAwarded > log.xpBase;

                    return (
                      <div
                        key={log.id}
                        className="px-4 py-3 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <p
                              className={clsx(
                                "text-sm font-medium truncate",
                                log.isDebuff ? "text-rpg-rose" : "text-rpg-text"
                              )}
                            >
                              {log.taskTitle}
                            </p>
                            {log.frequency !== "daily" && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-rpg-surface border border-rpg-border text-rpg-muted">
                                {log.frequency === "weekly" ? "Weekly" : "Once"}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-rpg-muted mt-0.5 truncate">
                            {ATTR_ICONS[log.attributeSystemKey] ?? "⚡"} {log.attributeName}
                            {log.specializationName ? ` · ${log.specializationName}` : ""}
                            {log.durationMin ? ` · ${log.durationMin}m` : ""}
                            {` · ${log.loggedTimeLocal}`}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 flex-shrink-0">
                          <div className="text-right">
                            <span
                              className={clsx(
                                "text-xs font-bold px-2 py-1 rounded-lg inline-block",
                                log.isDebuff
                                  ? "bg-rose-950/30 text-rpg-rose"
                                  : "bg-rpg-emerald/10 text-rpg-emerald"
                              )}
                            >
                              {log.xpAwarded >= 0 ? `+${log.xpAwarded}` : log.xpAwarded} XP
                            </span>
                            {wasClamped && (
                              <span className="block text-[10px] text-rpg-gold mt-0.5">
                                capped (base +{log.xpBase})
                              </span>
                            )}
                            {hadBonus && (
                              <span className="block text-[10px] text-rpg-accent mt-0.5">
                                repeat boost
                              </span>
                            )}
                          </div>

                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handleUndoLog(log)}
                            className="p-1.5 rounded-lg text-rpg-muted hover:text-rpg-rose hover:bg-rpg-surface transition-colors"
                            title="Undo (soft-void)"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
