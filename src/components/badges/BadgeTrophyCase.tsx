"use client";

import { Trophy, Lock, CheckCircle2 } from "lucide-react";
import { clsx } from "clsx";

interface BadgeItem {
  id: string;
  slug: string;
  name: string;
  description: string;
  icon: string;
  triggerLevel: number;
  isUnlocked: boolean;
  awardedAt: string | null;
}

interface BadgeTrophyCaseProps {
  badges: BadgeItem[];
  currentLevel: number;
  maxLevel: number;
}

export function BadgeTrophyCase({
  badges,
  currentLevel,
  maxLevel,
}: BadgeTrophyCaseProps) {
  const unlockedCount = badges.filter((b) => b.isUnlocked).length;
  const nextMilestone = badges.find((b) => !b.isUnlocked);

  return (
    <div className="space-y-4">
      {/* Header Summary */}
      <div className="rpg-card p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-rpg-gold/15 border border-rpg-gold/30 flex items-center justify-center">
              <Trophy className="w-5 h-5 text-rpg-gold" />
            </div>
            <div>
              <h1 className="text-lg font-bold">Badge Trophy Case</h1>
              <p className="text-xs text-rpg-muted">
                Unlocked permanently every 10 Overall Levels
              </p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-xl font-black text-rpg-gold">
              {unlockedCount}/{badges.length}
            </p>
            <p className="text-[11px] text-rpg-muted">Earned</p>
          </div>
        </div>

        {nextMilestone && (
          <div className="bg-rpg-surface rounded-xl p-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-lg">{nextMilestone.icon}</span>
              <div>
                <p className="text-xs font-medium">
                  Next: <span className="text-rpg-gold">{nextMilestone.name}</span>
                </p>
                <p className="text-[11px] text-rpg-muted">
                  Level {currentLevel} / {nextMilestone.triggerLevel}
                </p>
              </div>
            </div>
            <span className="text-xs font-semibold text-rpg-accent">
              {Math.max(0, nextMilestone.triggerLevel - currentLevel)} lvls left
            </span>
          </div>
        )}
      </div>

      {/* Milestone Grid */}
      <div className="grid grid-cols-1 gap-3">
        {badges.map((badge) => (
          <div
            key={badge.id}
            className={clsx(
              "rpg-card p-4 flex items-center gap-4 transition-all",
              badge.isUnlocked
                ? "border-rpg-gold/40 bg-rpg-card"
                : "opacity-60 bg-rpg-surface/50"
            )}
          >
            <div
              className={clsx(
                "w-12 h-12 rounded-2xl flex items-center justify-center text-2xl flex-shrink-0 border",
                badge.isUnlocked
                  ? "bg-rpg-gold/15 border-rpg-gold/40"
                  : "bg-rpg-bg border-rpg-border grayscale"
              )}
            >
              {badge.icon}
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <h3
                  className={clsx(
                    "font-semibold text-sm truncate",
                    badge.isUnlocked ? "text-rpg-gold" : "text-rpg-text"
                  )}
                >
                  {badge.name}
                </h3>
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-rpg-surface border border-rpg-border text-rpg-muted">
                  Lv {badge.triggerLevel}
                </span>
              </div>
              <p className="text-xs text-rpg-muted mt-1">{badge.description}</p>
              {badge.isUnlocked && badge.awardedAt && (
                <p className="text-[11px] text-rpg-emerald mt-1">
                  Unlocked {new Date(badge.awardedAt).toLocaleDateString()}
                </p>
              )}
            </div>

            <div className="flex-shrink-0">
              {badge.isUnlocked ? (
                <CheckCircle2 className="w-5 h-5 text-rpg-emerald" />
              ) : (
                <Lock className="w-4 h-4 text-rpg-muted" />
              )}
            </div>
          </div>
        ))}
      </div>

      <p className="text-center text-xs text-rpg-muted py-2">
        Level cap: {maxLevel} · Special / Exam-Cleared badges coming in Phase 5
      </p>
    </div>
  );
}
