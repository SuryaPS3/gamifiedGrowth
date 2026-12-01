"use client";

/**
 * DAILY CHECKLIST — Routine RPG
 *
 * Shows today's habit tasks with optimistic toggle.
 * On toggle, immediately marks as done (optimistic), then calls server action.
 * If server clamp differs from optimistic, shows "daily cap reached" hint.
 */

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { completeTaskAction } from "@/actions/logs.actions";
import type { Task, TaskLog } from "@/db/schema";
import type { AttributeWithLevel } from "@/lib/dashboard.data";
import { Check, Minus } from "lucide-react";
import { clsx } from "clsx";

interface ChecklistTask extends Task {
  isCompletedToday: boolean;
  todayLog?: TaskLog;
}

interface DailyChecklistProps {
  tasks: ChecklistTask[];
  attributes: AttributeWithLevel[];
  today: string;
}

const ATTR_ICONS: Record<string, string> = {
  mind: "🧠", knowledge: "📚", strength: "💪", endurance: "🏃",
  creativity: "🎸", social: "🤝", career: "💼", discipline: "🛡️",
};

export function DailyChecklist({ tasks, attributes }: DailyChecklistProps) {
  // Local optimistic state
  const [completedIds, setCompletedIds] = useState<Set<string>>(
    new Set(tasks.filter((t) => t.isCompletedToday).map((t) => t.id))
  );
  const [isPending, startTransition] = useTransition();

  const attrMap = new Map(attributes.map((a) => [a.id, a]));

  function handleToggle(task: ChecklistTask) {
    if (task.isDebuff) return; // Debuffs use separate UI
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
        // Revert optimistic update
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
        if (result.wasClamped) {
          toast(`+${xp} XP (daily cap reached for this attribute)`, {
            icon: "⚠️",
          });
        } else {
          toast.success(`+${xp} XP`);
        }

        // Level-up toasts
        result.levelUps?.forEach((lu) => {
          toast(`🎉 Level Up! ${lu.bucket} ${lu.from} → ${lu.to}`, {
            duration: 5000,
            style: { background: "#1a1d26", border: "1px solid #7c3aed" },
          });
        });

        // Badge toasts
        result.newBadges?.forEach((badge) => {
          toast(`${badge.icon} Badge Unlocked: ${badge.name}!`, {
            duration: 6000,
            style: { background: "#1a1d26", border: "1px solid #f59e0b", color: "#f59e0b" },
          });
        });
      }
    });
  }

  const habitTasks = tasks.filter((t) => !t.isDebuff);
  const debuffTasks = tasks.filter((t) => t.isDebuff);

  if (habitTasks.length === 0) {
    return (
      <div className="rpg-card p-6 text-center">
        <p className="text-rpg-muted text-sm">No habits yet.</p>
        <p className="text-rpg-muted text-xs mt-1">
          Use the bar above to add your first habit!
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

      <div className="divide-y divide-rpg-border">
        {habitTasks.map((task) => {
          const isCompleted = completedIds.has(task.id);
          const attr = attrMap.get(task.attributeId);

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
              {/* Checkbox */}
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

              {/* Task info */}
              <div className="flex-1 min-w-0">
                <p
                  className={clsx(
                    "font-medium text-sm truncate",
                    isCompleted && "line-through text-rpg-muted"
                  )}
                >
                  {task.title}
                </p>
                <p className="text-xs text-rpg-muted mt-0.5">
                  {ATTR_ICONS[attr?.systemKey ?? ""] ?? "⚡"} {attr?.name ?? "?"}
                </p>
              </div>

              {/* XP badge */}
              <div
                className={clsx(
                  "text-xs font-bold px-2 py-1 rounded-lg flex-shrink-0",
                  isCompleted
                    ? "bg-rpg-emerald/10 text-rpg-emerald"
                    : "bg-rpg-accent/10 text-rpg-accent"
                )}
              >
                +{task.xpValue} XP
              </div>
            </button>
          );
        })}
      </div>

      {/* Debuff section */}
      {debuffTasks.length > 0 && (
        <>
          <div className="px-5 py-3 border-t border-rpg-border bg-rose-950/10">
            <p className="text-xs text-rpg-muted uppercase tracking-widest">
              ⚠️ Slip-ups (tap to log)
            </p>
          </div>
          <div className="divide-y divide-rpg-border">
            {debuffTasks.map((task) => (
              <button
                key={task.id}
                className="w-full flex items-center gap-3 px-5 py-4 text-left
                           hover:bg-rose-950/10 transition-colors"
              >
                <div className="w-6 h-6 rounded-lg border-2 border-rpg-rose flex-shrink-0 flex items-center justify-center">
                  <Minus className="w-3.5 h-3.5 text-rpg-rose" strokeWidth={3} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-sm text-rpg-rose truncate">{task.title}</p>
                </div>
                <div className="text-xs font-bold px-2 py-1 rounded-lg bg-rose-950/30 text-rpg-rose flex-shrink-0">
                  {task.xpValue} XP
                </div>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
