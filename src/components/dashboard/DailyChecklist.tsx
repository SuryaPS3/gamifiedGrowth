"use client";

/**
 * DAILY CHECKLIST — Routine RPG
 *
 * Shows active habits (daily, weekly, one_off) with optimistic toggle,
 * plus repeatable slip-up debuffs with a confirmation logging drawer.
 */

import { useState, useTransition, useEffect } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { completeTaskAction, logDebuffAction } from "@/actions/logs.actions";
import type { AttributeWithLevel, DashboardTask } from "@/lib/dashboard.data";
import { Check, Minus, AlertTriangle, X } from "lucide-react";
import { clsx } from "clsx";

interface DailyChecklistProps {
  tasks: DashboardTask[];
  attributes: AttributeWithLevel[];
  today: string;
}

const ATTR_ICONS: Record<string, string> = {
  mind: "🧠", knowledge: "📚", strength: "💪", endurance: "🏃",
  creativity: "🎸", social: "🤝", career: "💼", discipline: "🛡️",
};

export function DailyChecklist({ tasks, attributes }: DailyChecklistProps) {
  const router = useRouter();
  const [completedIds, setCompletedIds] = useState<Set<string>>(
    () => new Set(tasks.filter((t) => !t.isDebuff && t.isCompletedToday).map((t) => t.id))
  );
  const [debuffCounts, setDebuffCounts] = useState<Record<string, number>>(() => {
    const map: Record<string, number> = {};
    for (const t of tasks) {
      if (t.isDebuff) map[t.id] = t.todayCount;
    }
    return map;
  });
  const [activeDebuff, setActiveDebuff] = useState<DashboardTask | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    setCompletedIds(
      new Set(tasks.filter((t) => !t.isDebuff && t.isCompletedToday).map((t) => t.id))
    );
    const nextCounts: Record<string, number> = {};
    for (const t of tasks) {
      if (t.isDebuff) nextCounts[t.id] = t.todayCount;
    }
    setDebuffCounts(nextCounts);
  }, [tasks]);

  const attrMap = new Map(attributes.map((a) => [a.id, a]));
  const specMap = new Map(
    attributes.flatMap((a) => a.specializations.map((s) => [s.id, s]))
  );

  function handleToggle(task: DashboardTask) {
    if (task.isDebuff) return;
    const willComplete = !completedIds.has(task.id);

    // Optimistic update
    setCompletedIds((prev) => {
      const next = new Set(prev);
      if (willComplete) next.add(task.id);
      else next.delete(task.id);
      return next;
    });

    startTransition(async () => {
      const result = await completeTaskAction({
        taskId: task.id,
        completed: willComplete,
        clientOpId: crypto.randomUUID(),
      });

      if (!result.success) {
        setCompletedIds((prev) => {
          const next = new Set(prev);
          if (willComplete) next.delete(task.id);
          else next.add(task.id);
          return next;
        });
        toast.error(result.error ?? "Failed to log habit");
        return;
      }

      if (result.alreadyCompleted) return;

      if (willComplete) {
        const xp = result.xpAwarded ?? 0;
        const multText =
          result.repetitionMultiplier && result.repetitionMultiplier > 1
            ? ` · ${result.repetitionMultiplier}× repeat bonus!`
            : "";
        if (result.wasClamped) {
          toast(`+${xp} XP (daily cap reached${multText})`, {
            icon: "⚠️",
          });
        } else {
          toast.success(`+${xp} XP${multText}`);
        }

        result.levelUps?.forEach((lu) => {
          toast(`🎉 Level Up! ${lu.bucket} ${lu.from} → ${lu.to}`, {
            duration: 5000,
            style: { background: "#1a1d26", border: "1px solid #7c3aed" },
          });
        });

        result.newBadges?.forEach((badge) => {
          toast(`${badge.icon} Badge Unlocked: ${badge.name}!`, {
            duration: 6000,
            style: { background: "#1a1d26", border: "1px solid #f59e0b", color: "#f59e0b" },
          });
        });
      }

      router.refresh();
    });
  }

  function handleLogDebuff(task: DashboardTask) {
    startTransition(async () => {
      const result = await logDebuffAction({
        taskId: task.id,
        clientOpId: crypto.randomUUID(),
      });

      if (!result.success) {
        toast.error(result.error ?? "Failed to log slip-up");
        return;
      }

      setDebuffCounts((prev) => ({
        ...prev,
        [task.id]: (prev[task.id] ?? 0) + 1,
      }));
      setActiveDebuff(null);

      toast(`${result.xpAwarded} XP (${task.title})`, {
        icon: "⚠️",
        style: { background: "#1a1d26", border: "1px solid #f43f5e", color: "#fda4af" },
      });

      result.levelDowns?.forEach((ld) => {
        toast(`Level dropped: ${ld.bucket} ${ld.from} → ${ld.to}`, {
          duration: 4500,
          style: { background: "#1a1d26", border: "1px solid #f43f5e" },
        });
      });

      router.refresh();
    });
  }

  const habitTasks = tasks.filter((t) => !t.isDebuff);
  const debuffTasks = tasks.filter((t) => t.isDebuff);

  if (habitTasks.length === 0 && debuffTasks.length === 0) {
    return (
      <div className="rpg-card p-6 text-center">
        <p className="text-rpg-muted text-sm">No quests yet.</p>
        <p className="text-rpg-muted text-xs mt-1">
          Use the bar above to add your first habit or debuff!
        </p>
      </div>
    );
  }

  return (
    <div className="rpg-card overflow-hidden">
      <div className="px-5 py-4 border-b border-rpg-border">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold">Today&apos;s Quests</h3>
          <span className="text-xs text-rpg-muted">
            {completedIds.size}/{habitTasks.length} done
          </span>
        </div>
      </div>

      {habitTasks.length === 0 ? (
        <div className="px-5 py-6 text-center text-xs text-rpg-muted">
          No active quests yet. Add one above!
        </div>
      ) : (
        <div className="divide-y divide-rpg-border">
          {habitTasks.map((task) => {
            const isCompleted = completedIds.has(task.id);
            const attr = attrMap.get(task.attributeId);
            const spec = task.specializationId ? specMap.get(task.specializationId) : undefined;

            return (
              <button
                key={task.id}
                onClick={() => handleToggle(task)}
                disabled={isPending}
                className={clsx(
                  "w-full flex items-center gap-3 px-5 py-4 text-left transition-all duration-200",
                  "active:bg-rpg-surface/50",
                  isCompleted ? "opacity-60" : "hover:bg-rpg-surface/30"
                )}
              >
                <div
                  className={clsx(
                    "w-6 h-6 rounded-lg border-2 flex-shrink-0 flex items-center justify-center transition-all",
                    isCompleted
                      ? "border-rpg-emerald bg-rpg-emerald"
                      : "border-rpg-border"
                  )}
                >
                  {isCompleted && <Check className="w-3.5 h-3.5 text-white" strokeWidth={3} />}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p
                      className={clsx(
                        "font-medium text-sm truncate",
                        isCompleted && "line-through text-rpg-muted"
                      )}
                    >
                      {task.title}
                    </p>
                    {task.frequency !== "daily" && (
                      <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-rpg-surface border border-rpg-border text-rpg-muted flex-shrink-0">
                        {task.frequency === "weekly" ? "Weekly" : "Once"}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-rpg-muted mt-0.5 truncate">
                    {ATTR_ICONS[attr?.systemKey ?? ""] ?? "⚡"} {attr?.name ?? "?"}
                    {spec ? ` · ${spec.name}` : ""}
                    {task.durationMin ? ` · ${task.durationMin}m` : ""}
                    {task.completionCount > 0 ? ` · 🔥×${task.completionCount}` : ""}
                  </p>
                </div>

                <div
                  className={clsx(
                    "text-xs font-bold px-2 py-1 rounded-lg flex-shrink-0 text-right",
                    isCompleted
                      ? "bg-rpg-emerald/10 text-rpg-emerald"
                      : "bg-rpg-accent/10 text-rpg-accent"
                  )}
                >
                  <span>+{task.effectiveXp} XP</span>
                  {task.repetitionMultiplier > 1 && (
                    <span className="block text-[10px] font-medium opacity-80">
                      {task.repetitionMultiplier}× repeat
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Debuff section + confirmation drawer */}
      {debuffTasks.length > 0 && (
        <>
          <div className="px-5 py-3 border-t border-rpg-border bg-rose-950/10">
            <p className="text-xs text-rpg-muted uppercase tracking-widest">
              ⚠️ Slip-ups (tap to log)
            </p>
          </div>
          <div className="divide-y divide-rpg-border">
            {debuffTasks.map((task) => {
              const attr = attrMap.get(task.attributeId);
              const countToday = debuffCounts[task.id] ?? 0;
              return (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => setActiveDebuff(task)}
                  disabled={isPending}
                  className="w-full flex items-center gap-3 px-5 py-4 text-left
                             hover:bg-rose-950/10 transition-colors"
                >
                  <div className="w-6 h-6 rounded-lg border-2 border-rpg-rose flex-shrink-0 flex items-center justify-center">
                    <Minus className="w-3.5 h-3.5 text-rpg-rose" strokeWidth={3} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-sm text-rpg-rose truncate">{task.title}</p>
                    <p className="text-xs text-rpg-muted mt-0.5">
                      {ATTR_ICONS[attr?.systemKey ?? ""] ?? "⚡"} {attr?.name ?? "?"}
                      {countToday > 0 && ` · ×${countToday} today`}
                    </p>
                  </div>
                  <div className="text-xs font-bold px-2 py-1 rounded-lg bg-rose-950/30 text-rpg-rose flex-shrink-0">
                    {task.xpValue} XP
                  </div>
                </button>
              );
            })}
          </div>
        </>
      )}

      {/* Debuff Confirmation Drawer */}
      {activeDebuff && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center p-4">
          <div className="w-full max-w-md rpg-card p-5 space-y-4 border-rpg-rose/40">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-rpg-rose">
                <AlertTriangle className="w-5 h-5" />
                <h4 className="font-semibold">Log Slip-up?</h4>
              </div>
              <button
                type="button"
                onClick={() => setActiveDebuff(null)}
                className="text-rpg-muted hover:text-rpg-text"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-rpg-surface rounded-xl p-4 space-y-1">
              <p className="font-medium text-sm">{activeDebuff.title}</p>
              <p className="text-xs text-rpg-rose font-semibold">
                Penalty: {activeDebuff.xpValue} XP
              </p>
              {(debuffCounts[activeDebuff.id] ?? 0) > 0 && (
                <p className="text-xs text-rpg-muted">
                  Already logged {debuffCounts[activeDebuff.id]} time(s) today.
                </p>
              )}
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setActiveDebuff(null)}
                className="rpg-btn-ghost flex-1"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={() => handleLogDebuff(activeDebuff)}
                className="flex-1 bg-rpg-rose hover:bg-rose-500 text-white font-semibold
                           rounded-xl py-2.5 text-sm transition-colors disabled:opacity-50"
              >
                {isPending ? "Logging..." : `Log ${activeDebuff.xpValue} XP`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
