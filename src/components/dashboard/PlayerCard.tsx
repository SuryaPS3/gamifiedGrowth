"use client";

/**
 * PLAYER CARD COMPONENT — Routine RPG
 *
 * The main character stats panel. Shows:
 * - Overall level + XP progress bar (with debt indicator if < 0)
 * - Character name + consistency %
 * - Rest Shields (interactive — tap to activate a rest day shield)
 * - 8-point Radar Chart + attribute mini-bars
 * - Recent unlocked badges showcase
 */

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { RadarChart, PolarGrid, PolarAngleAxis, Radar, ResponsiveContainer } from "recharts";
import type { AttributeWithLevel } from "@/lib/dashboard.data";
import type { LevelResult } from "@/lib/leveling.engine";
import { activateRestShieldAction } from "@/actions/rest.actions";
import { Shield, Flame, Award, X } from "lucide-react";
import { clsx } from "clsx";

interface PlayerCardProps {
  overallLevel: LevelResult;
  overallXp: number;
  attributes: AttributeWithLevel[];
  recentBadges: Array<{ badge: { name: string; icon: string; slug: string }; awardedAt: Date }>;
  totalUnlockedBadges: number;
  consistency7Day: number;
  restShieldsUsed: number;
  restShieldsMax: number;
  isRestDayToday: boolean;
  today: string;
  userName: string;
}

const ATTRIBUTE_ICONS: Record<string, string> = {
  mind: "🧠", knowledge: "📚", strength: "💪", endurance: "🏃",
  creativity: "🎸", social: "🤝", career: "💼", discipline: "🛡️",
};

export function PlayerCard({
  overallLevel,
  overallXp,
  attributes,
  recentBadges,
  totalUnlockedBadges,
  consistency7Day,
  restShieldsUsed,
  restShieldsMax,
  isRestDayToday,
  today,
  userName,
}: PlayerCardProps) {
  const router = useRouter();
  const [showShieldModal, setShowShieldModal] = useState(false);
  const [reason, setReason] = useState<"sick" | "travel" | "other">("sick");
  const [isPending, startTransition] = useTransition();

  const radarData = attributes.slice(0, 8).map((attr) => ({
    attribute: ATTRIBUTE_ICONS[attr.systemKey] ?? attr.name.slice(0, 3),
    level: attr.levelResult.level,
    fullMark: 100,
  }));

  const shieldsRemaining = Math.max(0, restShieldsMax - restShieldsUsed);

  function handleActivateShield() {
    startTransition(async () => {
      const res = await activateRestShieldAction({ date: today, reason });
      if (res.success) {
        toast.success("Rest Shield activated! Consistency protected.");
        setShowShieldModal(false);
        router.refresh();
      } else {
        toast.error(res.error ?? "Could not activate rest shield.");
      }
    });
  }

  return (
    <div className="rpg-card p-5 space-y-4">
      {/* Header: name + level */}
      <div className="flex items-center justify-between">
        <div>
          <p className="text-rpg-muted text-xs uppercase tracking-widest">Player</p>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold capitalize">{userName}</h2>
            {isRestDayToday && (
              <span className="text-xs px-2 py-0.5 rounded-full bg-rpg-sky/15 text-rpg-sky border border-rpg-sky/30">
                Rested
              </span>
            )}
          </div>
        </div>
        <div className="text-right">
          <p className="text-rpg-muted text-xs uppercase tracking-widest">Level</p>
          <p className="text-4xl font-black text-rpg-accent">{overallLevel.level}</p>
        </div>
      </div>

      {/* Overall XP bar */}
      <div>
        <div className="flex justify-between text-xs text-rpg-muted mb-1">
          <span className={overallXp < 0 ? "text-rpg-rose font-medium" : undefined}>
            {overallXp < 0
              ? `${overallXp} XP in debt`
              : `${overallLevel.currentXp.toLocaleString()} / ${overallLevel.nextLevelXp.toLocaleString()} XP`}
          </span>
          <span>
            {overallLevel.isMaxLevel ? "MAX" : `${overallLevel.progressPercent}%`}
          </span>
        </div>
        <div className="xp-bar">
          <div
            className="xp-bar-fill bg-gradient-to-r from-rpg-accent to-violet-400"
            style={{ width: `${overallLevel.progressPercent}%` }}
          />
        </div>
      </div>

      {/* Stats row */}
      <div className="flex gap-3">
        {/* Consistency */}
        <div className="flex-1 bg-rpg-surface rounded-xl p-3 flex items-center gap-2">
          <Flame
            className={clsx("w-4 h-4", consistency7Day >= 80 ? "text-rpg-gold" : "text-rpg-muted")}
          />
          <div>
            <p className="text-rpg-muted text-xs">7-day</p>
            <p className="font-bold text-sm">{consistency7Day}%</p>
          </div>
        </div>

        {/* Rest Shields (interactive button) */}
        <button
          type="button"
          onClick={() => setShowShieldModal((v) => !v)}
          className="flex-1 bg-rpg-surface hover:border-rpg-sky/40 border border-transparent
                     rounded-xl p-3 flex items-center gap-2 text-left transition-colors"
        >
          <Shield className={clsx("w-4 h-4", shieldsRemaining > 0 ? "text-rpg-sky" : "text-rpg-muted")} />
          <div>
            <p className="text-rpg-muted text-xs">Shields</p>
            <p className="font-bold text-sm">
              {shieldsRemaining}/{restShieldsMax}
            </p>
          </div>
        </button>

        {/* Badges */}
        <Link
          href="/badges"
          className="flex-1 bg-rpg-surface hover:border-rpg-gold/40 border border-transparent
                     rounded-xl p-3 flex items-center gap-2 transition-colors"
        >
          <Award className="w-4 h-4 text-rpg-gold" />
          <div>
            <p className="text-rpg-muted text-xs">Badges</p>
            <p className="font-bold text-sm">{totalUnlockedBadges}</p>
          </div>
        </Link>
      </div>

      {/* Rest Shield Drawer */}
      {showShieldModal && (
        <div className="bg-rpg-surface border border-rpg-sky/30 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-rpg-sky" />
              <p className="text-sm font-semibold">Use Rest Shield ({today})</p>
            </div>
            <button
              type="button"
              onClick={() => setShowShieldModal(false)}
              className="text-rpg-muted hover:text-rpg-text"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <p className="text-xs text-rpg-muted">
            Excludes today from your 7-day consistency calculation so sick days or travel do not break momentum.
          </p>

          {isRestDayToday ? (
            <p className="text-xs text-rpg-sky font-medium">
              Today is already protected by a Rest Shield.
            </p>
          ) : shieldsRemaining <= 0 ? (
            <p className="text-xs text-rpg-rose font-medium">
              No Rest Shields remaining this ISO week.
            </p>
          ) : (
            <>
              <div className="flex gap-2">
                {(["sick", "travel", "other"] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setReason(r)}
                    className={clsx(
                      "px-3 py-1.5 rounded-lg text-xs capitalize border transition-colors",
                      reason === r
                        ? "border-rpg-sky bg-rpg-sky/15 text-rpg-sky font-medium"
                        : "border-rpg-border text-rpg-muted"
                    )}
                  >
                    {r}
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={isPending}
                onClick={handleActivateShield}
                className="w-full bg-rpg-sky hover:bg-sky-400 text-slate-950 font-semibold
                           rounded-xl py-2 text-xs transition-colors disabled:opacity-50"
              >
                {isPending ? "Activating..." : "Activate Rest Shield for Today"}
              </button>
            </>
          )}
        </div>
      )}

      {/* Radar Chart */}
      {radarData.length >= 3 && (
        <div className="h-48">
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart data={radarData}>
              <PolarGrid stroke="#2a2d3a" />
              <PolarAngleAxis
                dataKey="attribute"
                tick={{ fill: "#64748b", fontSize: 12 }}
              />
              <Radar
                name="Level"
                dataKey="level"
                stroke="#7c3aed"
                fill="#7c3aed"
                fillOpacity={0.25}
                strokeWidth={2}
              />
            </RadarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Recent Badges */}
      {recentBadges.length > 0 && (
        <div>
          <p className="text-rpg-muted text-xs uppercase tracking-widest mb-2">Recent Badges</p>
          <div className="flex gap-2 flex-wrap">
            {recentBadges.map(({ badge }) => (
              <div
                key={badge.slug}
                className="bg-rpg-surface border border-rpg-gold/30 rounded-xl px-3 py-1.5
                           flex items-center gap-1.5 text-sm animate-badge-pop"
                title={badge.name}
              >
                <span>{badge.icon}</span>
                <span className="text-rpg-gold font-medium text-xs">{badge.name}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Attribute mini-bars */}
      <div className="space-y-2">
        <p className="text-rpg-muted text-xs uppercase tracking-widest">Attributes</p>
        {attributes.slice(0, 8).map((attr) => (
          <div key={attr.id} className="flex items-center gap-2">
            <span className="text-sm w-5">{ATTRIBUTE_ICONS[attr.systemKey] ?? "⚡"}</span>
            <span className="text-xs text-rpg-muted w-20 truncate">{attr.name}</span>
            <div className="xp-bar flex-1">
              <div
                className="xp-bar-fill"
                style={{
                  width: `${attr.levelResult.progressPercent}%`,
                  background: attr.color,
                }}
              />
            </div>
            <span className="text-xs text-rpg-muted w-8 text-right">
              Lv{attr.levelResult.level}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
