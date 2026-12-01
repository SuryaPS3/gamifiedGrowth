"use client";

/**
 * PLAYER CARD COMPONENT — Routine RPG
 *
 * The main character stats panel. Shows:
 * - Overall level + XP progress bar
 * - Character name + consistency %
 * - 8 attribute mini-bars (radar data)
 * - Recent unlocked badges showcase
 * - Rest shields remaining
 */

import { RadarChart, PolarGrid, PolarAngleAxis, Radar, ResponsiveContainer } from "recharts";
import type { AttributeWithLevel } from "@/lib/dashboard.data";
import type { LevelResult } from "@/lib/leveling.engine";
import { Shield, Flame, Award } from "lucide-react";
import { clsx } from "clsx";

interface PlayerCardProps {
  overallLevel: LevelResult;
  overallXp: number;
  attributes: AttributeWithLevel[];
  recentBadges: Array<{ badge: { name: string; icon: string; slug: string }; awardedAt: Date }>;
  consistency7Day: number;
  restShieldsUsed: number;
  restShieldsMax: number;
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
  consistency7Day,
  restShieldsUsed,
  restShieldsMax,
  userName,
}: PlayerCardProps) {
  const radarData = attributes.slice(0, 8).map((attr) => ({
    attribute: ATTRIBUTE_ICONS[attr.systemKey] ?? attr.name.slice(0, 3),
    level: attr.levelResult.level,
    fullMark: 100,
  }));

  const shieldsRemaining = Math.max(0, restShieldsMax - restShieldsUsed);

  return (
    <div className="rpg-card p-5 space-y-4">
      {/* Header: name + level */}
      <div className="flex items-center justify-between">
        <div>
          <p className="text-rpg-muted text-xs uppercase tracking-widest">Player</p>
          <h2 className="text-xl font-bold capitalize">{userName}</h2>
        </div>
        <div className="text-right">
          <p className="text-rpg-muted text-xs uppercase tracking-widest">Level</p>
          <p className="text-4xl font-black text-rpg-accent">{overallLevel.level}</p>
        </div>
      </div>

      {/* Overall XP bar */}
      <div>
        <div className="flex justify-between text-xs text-rpg-muted mb-1">
          <span>
            {overallXp < 0
              ? `${overallXp} XP debt`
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

        {/* Rest Shields */}
        <div className="flex-1 bg-rpg-surface rounded-xl p-3 flex items-center gap-2">
          <Shield className={clsx("w-4 h-4", shieldsRemaining > 0 ? "text-rpg-sky" : "text-rpg-muted")} />
          <div>
            <p className="text-rpg-muted text-xs">Shields</p>
            <p className="font-bold text-sm">
              {shieldsRemaining}/{restShieldsMax}
            </p>
          </div>
        </div>

        {/* Badges */}
        <div className="flex-1 bg-rpg-surface rounded-xl p-3 flex items-center gap-2">
          <Award className="w-4 h-4 text-rpg-gold" />
          <div>
            <p className="text-rpg-muted text-xs">Badges</p>
            <p className="font-bold text-sm">{recentBadges.length}</p>
          </div>
        </div>
      </div>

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
