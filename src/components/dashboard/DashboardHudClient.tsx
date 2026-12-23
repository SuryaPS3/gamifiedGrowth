"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { AttributeWithLevel, DashboardTask } from "@/lib/dashboard.data";
import type { LevelResult } from "@/lib/leveling.engine";
import type { UserCategorizationRule } from "@/db/schema";
import { getCharacterRank } from "@/lib/game-ranks";
import { PlayerCard } from "@/components/dashboard/PlayerCard";
import { QuickAddBar } from "@/components/dashboard/QuickAddBar";
import { DailyChecklist } from "@/components/dashboard/DailyChecklist";
import {
  GameTutorial,
  TUTORIAL_STORAGE_KEY,
} from "@/components/tutorial/GameTutorial";
import { Crown, HelpCircle, Swords } from "lucide-react";

interface DashboardHudClientProps {
  overallLevel: LevelResult;
  overallXp: number;
  todayXp: number;
  disciplinedTaskCount: number;
  attributes: AttributeWithLevel[];
  todaysTasks: DashboardTask[];
  recentBadges: Array<{
    badge: { name: string; icon: string; slug: string };
    awardedAt: Date;
  }>;
  nextMilestoneBadge: {
    name: string;
    icon: string;
    triggerLevel: number | null;
  } | null;
  totalUnlockedBadges: number;
  consistency7Day: number;
  restShieldsUsed: number;
  restShieldsMax: number;
  isRestDayToday: boolean;
  today: string;
  userName: string;
  avatarUrl: string | null;
  categorizationRules: UserCategorizationRule[];
  rulesVersion: string;
  forceOpenTutorial?: boolean;
}

export function DashboardHudClient({
  overallLevel,
  overallXp,
  todayXp,
  disciplinedTaskCount,
  attributes,
  todaysTasks,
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
  categorizationRules,
  rulesVersion,
  forceOpenTutorial = false,
}: DashboardHudClientProps) {
  const [tutorialOpen, setTutorialOpen] = useState(forceOpenTutorial);
  const [quickAddSignal, setQuickAddSignal] = useState(0);

  const rankInfo = getCharacterRank(overallLevel.level, attributes);
  const isNewAdventurer = todaysTasks.length === 0 && overallXp === 0;

  useEffect(() => {
    if (forceOpenTutorial) {
      setTutorialOpen(true);
      return;
    }
    try {
      const seen = window.localStorage.getItem(TUTORIAL_STORAGE_KEY);
      if (!seen && isNewAdventurer) {
        setTutorialOpen(true);
      }
    } catch {
      // ignore storage errors
    }
  }, [forceOpenTutorial, isNewAdventurer]);

  function handleCloseTutorial() {
    setTutorialOpen(false);
    try {
      window.localStorage.setItem(TUTORIAL_STORAGE_KEY, "1");
    } catch {
      // ignore storage errors
    }
  }

  function handleOpenForge() {
    setQuickAddSignal((n) => n + 1);
  }

  return (
    <>
      <header className="px-4 pt-5 pb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-rpg-accent/20 border border-rpg-accent/40 flex items-center justify-center">
            <Swords className="w-4 h-4 text-rpg-accent" />
          </div>
          <div>
            <p className="text-xs font-bold tracking-wide uppercase text-rpg-text">
              Routine RPG
            </p>
            <p className="text-[11px] text-rpg-muted font-mono">{today}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/leaderboard"
            className="rpg-btn-ghost px-2.5 py-1.5 text-xs flex items-center gap-1"
          >
            <Crown className="w-3.5 h-3.5 text-rpg-gold" />
            <span>Ranks</span>
          </Link>
          <button
            type="button"
            onClick={() => setTutorialOpen(true)}
            className="rpg-btn-ghost px-2.5 py-1.5 text-xs flex items-center gap-1 border-rpg-sky/30 text-rpg-sky hover:text-sky-300"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            <span>Guide</span>
          </button>
        </div>
      </header>

      <section className="px-4 pt-2 pb-3">
        <PlayerCard
          overallLevel={overallLevel}
          overallXp={overallXp}
          todayXp={todayXp}
          disciplinedTaskCount={disciplinedTaskCount}
          attributes={attributes}
          recentBadges={recentBadges}
          nextMilestoneBadge={nextMilestoneBadge}
          totalUnlockedBadges={totalUnlockedBadges}
          consistency7Day={consistency7Day}
          restShieldsUsed={restShieldsUsed}
          restShieldsMax={restShieldsMax}
          isRestDayToday={isRestDayToday}
          today={today}
          userName={userName}
          avatarUrl={avatarUrl}
        />
      </section>

      <section className="px-4 py-1.5">
        <QuickAddBar
          attributes={attributes}
          categorizationRules={categorizationRules}
          rulesVersion={rulesVersion}
          openSignal={quickAddSignal}
        />
      </section>

      <section className="px-4 py-2">
        <DailyChecklist
          tasks={todaysTasks}
          attributes={attributes}
          today={today}
          onForgeQuest={handleOpenForge}
          onOpenTutorial={() => setTutorialOpen(true)}
        />
      </section>

      <GameTutorial
        isOpen={tutorialOpen}
        userName={userName}
        characterTitle={rankInfo.fullTitle}
        onClose={handleCloseTutorial}
        onStartQuest={handleOpenForge}
      />
    </>
  );
}
