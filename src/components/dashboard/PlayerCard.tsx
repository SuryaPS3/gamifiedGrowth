"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import {
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  Radar,
  ResponsiveContainer,
} from "recharts";
import type { AttributeWithLevel } from "@/lib/dashboard.data";
import type { LevelResult } from "@/lib/leveling.engine";
import { getCharacterRank } from "@/lib/game-ranks";
import { activateRestShieldAction } from "@/actions/rest.actions";
import { PlayerAvatar } from "@/components/ui/PlayerAvatar";
import { AvatarUploadControl } from "@/components/settings/AvatarUploadControl";
import {
  Shield,
  Flame,
  Award,
  X,
  Zap,
  Sparkles,
  BarChart3,
  Compass,
  Camera,
} from "lucide-react";
import { clsx } from "clsx";

interface NextMilestoneBadge {
  name: string;
  icon: string;
  triggerLevel: number | null;
}

interface PlayerCardProps {
  overallLevel: LevelResult;
  overallXp: number;
  todayXp: number;
  disciplinedTaskCount: number;
  attributes: AttributeWithLevel[];
  recentBadges: Array<{
    badge: { name: string; icon: string; slug: string };
    awardedAt: Date;
  }>;
  nextMilestoneBadge?: NextMilestoneBadge | null;
  totalUnlockedBadges: number;
  consistency7Day: number;
  restShieldsUsed: number;
  restShieldsMax: number;
  isRestDayToday: boolean;
  today: string;
  userName: string;
  avatarUrl: string | null;
}

const ATTRIBUTE_ICONS: Record<string, string> = {
  mind: "🧠",
  knowledge: "📚",
  strength: "💪",
  endurance: "🏃",
  creativity: "🎸",
  social: "🤝",
  career: "💼",
};

export function PlayerCard({
  overallLevel,
  overallXp,
  todayXp,
  disciplinedTaskCount,
  attributes,
  recentBadges,
  nextMilestoneBadge,
  totalUnlockedBadges,
  consistency7Day,
  restShieldsUsed,
  restShieldsMax,
  isRestDayToday,
  today,
  userName,
  avatarUrl,
}: PlayerCardProps) {
  const router = useRouter();
  const [showShieldModal, setShowShieldModal] = useState(false);
  const [showAvatarDrawer, setShowAvatarDrawer] = useState(false);
  const [reason, setReason] = useState<"sick" | "travel" | "other">("sick");
  const [statView, setStatView] = useState<"radar" | "bars">("radar");
  const [isPending, startTransition] = useTransition();

  const rankInfo = getCharacterRank(overallLevel.level, attributes);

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
    <div className="rpg-hud-panel rpg-hud-grid p-5 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setShowAvatarDrawer((v) => !v)}
            title="Upload or change profile photo"
            className="relative group shrink-0"
          >
            <PlayerAvatar
              avatarUrl={avatarUrl}
              name={userName}
              fallbackEmoji={rankInfo.crestEmoji}
              size="md"
              accentColor={rankInfo.accentColor}
              className="shadow-inner group-hover:brightness-110 transition-all"
            />
            <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-rpg-card border border-rpg-border text-rpg-muted group-hover:text-rpg-accent flex items-center justify-center">
              <Camera className="w-2.5 h-2.5" />
            </span>
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-bold truncate">{userName}</h2>
              {disciplinedTaskCount > 0 && (
                <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-orange-500/15 text-orange-300 border border-orange-500/30">
                  🛡️ {disciplinedTaskCount} Disciplined
                </span>
              )}
              {isRestDayToday && (
                <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-rpg-sky/15 text-rpg-sky border border-rpg-sky/30">
                  Shield Active
                </span>
              )}
            </div>
            <p className="text-xs font-medium text-rpg-muted flex items-center gap-1.5">
              <Sparkles className="w-3 h-3 text-rpg-gold" />
              <span>{rankInfo.fullTitle}</span>
            </p>
          </div>
        </div>

        <div className="shrink-0 bg-rpg-bg/90 border border-rpg-accent/40 rounded-2xl px-3.5 py-2 text-center shadow-inner">
          <p className="text-[10px] font-semibold uppercase tracking-widest text-rpg-muted">
            Level
          </p>
          <p className="text-2xl font-black text-rpg-accent leading-tight tabular-nums">
            {overallLevel.level}
          </p>
        </div>
      </div>

      {showAvatarDrawer && (
        <div className="bg-rpg-surface border border-rpg-accent/40 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Camera className="w-4 h-4 text-rpg-accent" />
              <p className="text-sm font-semibold">Profile Photo</p>
            </div>
            <button
              type="button"
              onClick={() => setShowAvatarDrawer(false)}
              className="text-rpg-muted hover:text-rpg-text"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <AvatarUploadControl
            currentAvatarUrl={avatarUrl}
            displayName={userName}
            fallbackEmoji={rankInfo.crestEmoji}
            onSaved={() => setShowAvatarDrawer(false)}
          />
        </div>
      )}

      <div className="bg-rpg-bg/60 border border-rpg-border/80 rounded-xl p-3 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span
            className={clsx(
              "font-medium tabular-nums",
              overallXp < 0 ? "text-rpg-rose" : "text-rpg-text"
            )}
          >
            {overallXp < 0
              ? `${overallXp} XP in debt`
              : `${overallLevel.currentXp.toLocaleString()} / ${overallLevel.nextLevelXp.toLocaleString()} XP`}
          </span>
          <span className="font-mono text-[11px] font-semibold text-rpg-accent">
            {overallLevel.isMaxLevel ? "MAX LEVEL" : `${overallLevel.progressPercent}%`}
          </span>
        </div>

        <div className="relative xp-bar">
          <div
            className="xp-bar-fill bg-gradient-to-r from-rpg-accent via-violet-400 to-rpg-gold"
            style={{ width: `${overallLevel.progressPercent}%` }}
          />
          <div className="pointer-events-none absolute inset-0 flex justify-evenly">
            <span className="w-px h-full bg-rpg-bg/60" />
            <span className="w-px h-full bg-rpg-bg/60" />
            <span className="w-px h-full bg-rpg-bg/60" />
          </div>
        </div>

        {nextMilestoneBadge && nextMilestoneBadge.triggerLevel && (
          <div className="flex items-center justify-between text-[11px] text-rpg-muted pt-0.5">
            <span>
              Next unlock: {nextMilestoneBadge.icon}{" "}
              <span className="text-rpg-gold font-medium">
                {nextMilestoneBadge.name}
              </span>
            </span>
            <span className="font-mono">
              Lv {nextMilestoneBadge.triggerLevel}
            </span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-4 gap-2">
        <div className="bg-rpg-surface/90 border border-rpg-border/70 rounded-xl p-2.5 text-center">
          <div className="flex items-center justify-center gap-1 text-[10px] text-rpg-muted uppercase tracking-wider">
            <Zap className="w-3 h-3 text-rpg-gold" />
            <span>Today</span>
          </div>
          <p
            className={clsx(
              "font-bold text-sm mt-0.5 tabular-nums",
              todayXp >= 0 ? "text-rpg-gold" : "text-rpg-rose"
            )}
          >
            {todayXp >= 0 ? `+${todayXp}` : todayXp}
          </p>
        </div>

        <div className="bg-rpg-surface/90 border border-rpg-border/70 rounded-xl p-2.5 text-center">
          <div className="flex items-center justify-center gap-1 text-[10px] text-rpg-muted uppercase tracking-wider">
            <Flame
              className={clsx(
                "w-3 h-3",
                consistency7Day >= 80 ? "text-rpg-emerald" : "text-rpg-muted"
              )}
            />
            <span>Sync</span>
          </div>
          <p className="font-bold text-sm mt-0.5 tabular-nums">
            {consistency7Day}%
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowShieldModal((v) => !v)}
          className={clsx(
            "bg-rpg-surface/90 border rounded-xl p-2.5 text-center transition-colors",
            showShieldModal
              ? "border-rpg-sky/60 bg-rpg-sky/10"
              : "border-rpg-border/70 hover:border-rpg-sky/40"
          )}
        >
          <div className="flex items-center justify-center gap-1 text-[10px] text-rpg-muted uppercase tracking-wider">
            <Shield
              className={clsx(
                "w-3 h-3",
                shieldsRemaining > 0 ? "text-rpg-sky" : "text-rpg-muted"
              )}
            />
            <span>Shield</span>
          </div>
          <p className="font-bold text-sm mt-0.5 tabular-nums">
            {shieldsRemaining}/{restShieldsMax}
          </p>
        </button>

        <Link
          href="/badges"
          className="bg-rpg-surface/90 border border-rpg-border/70 hover:border-rpg-gold/40 rounded-xl p-2.5 text-center transition-colors"
        >
          <div className="flex items-center justify-center gap-1 text-[10px] text-rpg-muted uppercase tracking-wider">
            <Award className="w-3 h-3 text-rpg-gold" />
            <span>Badges</span>
          </div>
          <p className="font-bold text-sm mt-0.5 tabular-nums">
            {totalUnlockedBadges}
          </p>
        </Link>
      </div>

      {showShieldModal && (
        <div className="bg-rpg-surface border border-rpg-sky/40 rounded-xl p-4 space-y-3">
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
            Protects your 7-day consistency &amp; streak on sick or travel days
            without losing momentum.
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
                {isPending
                  ? "Activating..."
                  : "Activate Rest Shield for Today"}
              </button>
            </>
          )}
        </div>
      )}

      {recentBadges.length > 0 && (
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[10px] font-semibold uppercase tracking-widest text-rpg-muted">
            Unlocked
          </span>
          {recentBadges.map(({ badge }) => (
            <div
              key={badge.slug}
              className="bg-rpg-surface/90 border border-rpg-gold/30 rounded-lg px-2.5 py-1 flex items-center gap-1.5 text-xs animate-badge-pop"
              title={badge.name}
            >
              <span>{badge.icon}</span>
              <span className="text-rpg-gold font-medium">{badge.name}</span>
            </div>
          ))}
        </div>
      )}

      <div className="pt-1 space-y-3">
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-rpg-muted">
            Attribute Build
          </p>
          <div className="inline-flex bg-rpg-surface border border-rpg-border rounded-lg p-0.5">
            <button
              type="button"
              onClick={() => setStatView("radar")}
              className={clsx(
                "flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors",
                statView === "radar"
                  ? "bg-rpg-accent/20 text-rpg-accent"
                  : "text-rpg-muted hover:text-rpg-text"
              )}
            >
              <Compass className="w-3 h-3" />
              <span>Radar</span>
            </button>
            <button
              type="button"
              onClick={() => setStatView("bars")}
              className={clsx(
                "flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors",
                statView === "bars"
                  ? "bg-rpg-accent/20 text-rpg-accent"
                  : "text-rpg-muted hover:text-rpg-text"
              )}
            >
              <BarChart3 className="w-3 h-3" />
              <span>Skills</span>
            </button>
          </div>
        </div>

        {statView === "radar" && radarData.length >= 3 ? (
          <div className="h-44">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={radarData}>
                <PolarGrid stroke="#2a2d3a" />
                <PolarAngleAxis
                  dataKey="attribute"
                  tick={{ fill: "#94a3b8", fontSize: 12 }}
                />
                <Radar
                  name="Level"
                  dataKey="level"
                  stroke="#7c3aed"
                  fill="#7c3aed"
                  fillOpacity={0.3}
                  strokeWidth={2}
                />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2">
            {attributes.slice(0, 7).map((attr) => (
              <div key={attr.id} className="flex items-center gap-2">
                <span className="text-sm w-5">
                  {ATTRIBUTE_ICONS[attr.systemKey] ?? "⚡"}
                </span>
                <span className="text-xs text-rpg-text/90 w-20 truncate">
                  {attr.name}
                </span>
                <div className="xp-bar flex-1">
                  <div
                    className="xp-bar-fill"
                    style={{
                      width: `${attr.levelResult.progressPercent}%`,
                      background: attr.color,
                    }}
                  />
                </div>
                <span className="text-xs font-mono text-rpg-muted w-9 text-right tabular-nums">
                  Lv{attr.levelResult.level}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
