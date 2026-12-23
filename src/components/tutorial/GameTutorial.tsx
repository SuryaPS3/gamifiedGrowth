"use client";

import { useEffect, useState } from "react";
import { classifyTask } from "@/lib/categorizer";
import {
  calculateRecommendedXp,
  extractDurationMinutes,
} from "@/lib/xp.engine";
import {
  Award,
  ChevronLeft,
  ChevronRight,
  Crown,
  Flame,
  Shield,
  Sparkles,
  Swords,
  X,
  Zap,
} from "lucide-react";
import { clsx } from "clsx";

export const TUTORIAL_STORAGE_KEY = "routine_rpg_tutorial_seen_v1";

interface GameTutorialProps {
  isOpen: boolean;
  userName: string;
  characterTitle: string;
  onClose: () => void;
  onStartQuest: () => void;
}

const DEMO_QUESTS = [
  "45m Gym Workout",
  "20m Meditation",
  "30m Zero Doomscrolling",
  "60m DSA Coding",
];

const TOTAL_STEPS = 5;

export function GameTutorial({
  isOpen,
  userName,
  characterTitle,
  onClose,
  onStartQuest,
}: GameTutorialProps) {
  const [step, setStep] = useState(0);
  const [demoInput, setDemoInput] = useState(DEMO_QUESTS[0]);

  useEffect(() => {
    if (!isOpen) return;
    setStep(0);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const demoDuration = extractDurationMinutes(demoInput);
  const demoClass = classifyTask(demoInput, []);
  const demoXp = calculateRecommendedXp({
    durationMin: demoDuration,
    systemAttrKey: demoClass.systemAttrKey,
    isDebuff: demoClass.isDebuff,
  });

  function handleFinishAndForge() {
    onClose();
    onStartQuest();
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Routine RPG Tutorial"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
    >
      <div className="w-full max-w-md rpg-hud-panel rpg-hud-grid border-rpg-accent/50 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full bg-rpg-accent/20 text-rpg-accent border border-rpg-accent/40">
              Adventurer Guide · {step + 1}/{TOTAL_STEPS}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close tutorial"
            className="text-rpg-muted hover:text-rpg-text p-1 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex gap-1.5">
          {Array.from({ length: TOTAL_STEPS }, (_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setStep(idx)}
              aria-label={`Go to tutorial step ${idx + 1}`}
              className={clsx(
                "h-1.5 flex-1 rounded-full transition-all",
                idx <= step ? "bg-rpg-accent" : "bg-rpg-border"
              )}
            />
          ))}
        </div>

        {step === 0 && (
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-rpg-accent/20 border border-rpg-accent/40 flex items-center justify-center shrink-0">
                <Sparkles className="w-5 h-5 text-rpg-accent" />
              </div>
              <div>
                <h2 className="text-base font-bold">
                  Welcome, {userName}
                </h2>
                <p className="text-xs text-rpg-gold font-medium">
                  Class: {characterTitle}
                </p>
              </div>
            </div>

            <p className="text-xs text-rpg-text/90 leading-relaxed">
              Every real-life habit earns XP across{" "}
              <span className="text-rpg-accent font-semibold">7 Core Attributes</span>{" "}
              from <span className="font-semibold">Level 1 to 200</span>. Repeat any daily quest consecutively without breaking its streak to earn the <span className="text-orange-300 font-semibold">🛡️ Discipline</span> feature!
            </p>

            <div className="grid grid-cols-4 gap-1.5 text-center text-[11px]">
              {[
                ["🧠", "Mind"],
                ["📚", "Knowledge"],
                ["💪", "Strength"],
                ["🏃", "Endurance"],
                ["🎸", "Creativity"],
                ["🤝", "Social"],
                ["💼", "Career"],
              ].map(([icon, name]) => (
                <div
                  key={name}
                  className="bg-rpg-surface border border-rpg-border rounded-xl py-2 px-1"
                >
                  <span className="block text-base">{icon}</span>
                  <span className="text-rpg-muted text-[10px]">{name}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-rpg-gold/15 border border-rpg-gold/40 flex items-center justify-center shrink-0">
                <Zap className="w-5 h-5 text-rpg-gold" />
              </div>
              <div>
                <h2 className="text-base font-bold">Smart Auto-XP Forge</h2>
                <p className="text-xs text-rpg-muted">
                  Try tapping a quest below to see live XP calculation
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {DEMO_QUESTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setDemoInput(q)}
                  className={clsx(
                    "px-2.5 py-1 rounded-lg text-[11px] border transition-colors",
                    demoInput === q
                      ? "border-rpg-accent bg-rpg-accent/20 text-rpg-accent font-medium"
                      : "border-rpg-border bg-rpg-surface text-rpg-muted hover:text-rpg-text"
                  )}
                >
                  {q}
                </button>
              ))}
            </div>

            <div className="bg-rpg-surface border border-rpg-border rounded-xl p-3 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-rpg-text">{demoInput}</span>
                <span className="font-bold text-rpg-gold">
                  {demoClass.isDebuff ? `-${demoXp.xp}` : `+${demoXp.xp}`} XP
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-rpg-muted">
                <span className="px-2 py-0.5 rounded bg-rpg-bg border border-rpg-border capitalize">
                  Stat: {demoClass.systemAttrKey ?? "general"}
                </span>
                {demoDuration && (
                  <span className="px-2 py-0.5 rounded bg-rpg-bg border border-rpg-border">
                    Time: {demoDuration}m
                  </span>
                )}
              </div>
            </div>

            <p className="text-[11px] text-rpg-muted leading-relaxed">
              Longer sessions award higher XP automatically, and you can fine-tune up to <span className="text-rpg-text font-medium">1.1× Auto-XP</span> to keep ranks fair.
            </p>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-rpg-emerald/15 border border-rpg-emerald/40 flex items-center justify-center shrink-0">
                <Swords className="w-5 h-5 text-rpg-emerald" />
              </div>
              <div>
                <h2 className="text-base font-bold">Momentum &amp; Slip-Ups</h2>
                <p className="text-xs text-rpg-muted">
                  Build repeat streaks or stay honest with debuffs
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <div className="bg-rpg-surface border border-orange-500/30 rounded-xl p-3">
                <p className="text-xs font-semibold text-orange-300 flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5" />
                  Task Discipline Status (+35% XP)
                </p>
                <p className="text-[11px] text-rpg-muted mt-0.5">
                  Repeat any daily quest 2+ days in a row without breaking its streak to unlock 🛡️ Discipline on that quest until its streak breaks.
                </p>
              </div>

              <div className="bg-rpg-surface border border-rpg-emerald/30 rounded-xl p-3 flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold text-rpg-emerald flex items-center gap-1.5">
                    <Flame className="w-3.5 h-3.5" />
                    Repeat Momentum (up to 1.5× XP)
                  </p>
                  <p className="text-[11px] text-rpg-muted mt-0.5">
                    Total completions also stack a permanent repeat multiplier on top.
                  </p>
                </div>
              </div>

              <div className="bg-rpg-surface border border-rpg-rose/30 rounded-xl p-3">
                <p className="text-xs font-semibold text-rpg-rose">
                  ⚠️ Shadow Debuffs (-XP)
                </p>
                <p className="text-[11px] text-rpg-muted mt-0.5">
                  Track bad habits (like doomscrolling or skipping sleep). Logging a slip-up deducts XP transparently so progress stays real.
                </p>
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-rpg-sky/15 border border-rpg-sky/40 flex items-center justify-center shrink-0">
                <Shield className="w-5 h-5 text-rpg-sky" />
              </div>
              <div>
                <h2 className="text-base font-bold">Rest Shields &amp; History</h2>
                <p className="text-xs text-rpg-muted">
                  Protect streaks and fix forgotten logs
                </p>
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <div className="bg-rpg-surface border border-rpg-border rounded-xl p-3 space-y-1">
                <p className="font-semibold text-rpg-sky">🛡️ Rest Shields</p>
                <p className="text-[11px] text-rpg-muted">
                  Sick or traveling? Tap <strong>Shield</strong> on your Character HUD to protect today&apos;s streak without losing momentum.
                </p>
              </div>
              <div className="bg-rpg-surface border border-rpg-border rounded-xl p-3 space-y-1">
                <p className="font-semibold text-rpg-text">📜 History &amp; 2-Day Backfill</p>
                <p className="text-[11px] text-rpg-muted">
                  Use the <strong>History</strong> tab to review past XP charts, undo mistakes, filter by custom dates, or backfill yesterday&apos;s forgotten quests.
                </p>
              </div>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-rpg-gold/15 border border-rpg-gold/40 flex items-center justify-center shrink-0">
                <Crown className="w-5 h-5 text-rpg-gold" />
              </div>
              <div>
                <h2 className="text-base font-bold">Badges &amp; Global Ranks</h2>
                <p className="text-xs text-rpg-muted">
                  Unlock milestones and climb the leaderboard
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <div className="bg-rpg-surface border border-rpg-gold/30 rounded-xl p-3 flex items-start gap-2.5">
                <Award className="w-4 h-4 text-rpg-gold shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-semibold text-rpg-gold">
                    Trophy Case (Every 10 Levels)
                  </p>
                  <p className="text-[11px] text-rpg-muted">
                    Earn permanent milestone badges at Level 10, 20, 30... all the way to Grandmaster (Lv. 200).
                  </p>
                </div>
              </div>

              <div className="bg-rpg-surface border border-rpg-accent/30 rounded-xl p-3 flex items-start gap-2.5">
                <Crown className="w-4 h-4 text-rpg-accent shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-semibold text-rpg-text">
                    Global Leaderboard (/leaderboard)
                  </p>
                  <p className="text-[11px] text-rpg-muted">
                    Compare your rank, Level, Total XP, and Current/Longest Streaks against other players anytime.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-1">
          {step > 0 ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              className="rpg-btn-ghost px-3 py-2 text-xs flex items-center gap-1"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="text-xs text-rpg-muted hover:text-rpg-text px-2 py-2"
            >
              Skip guide
            </button>
          )}

          {step < TOTAL_STEPS - 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(TOTAL_STEPS - 1, s + 1))}
              className="rpg-btn-primary px-4 py-2 text-xs flex items-center gap-1"
            >
              <span>Next</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleFinishAndForge}
              className="rpg-btn-primary px-4 py-2 text-xs flex items-center gap-1.5"
            >
              <Swords className="w-3.5 h-3.5" />
              <span>Forge First Quest</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
