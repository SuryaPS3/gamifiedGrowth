"use client";

/**
 * QUICK ADD BAR — Routine RPG
 *
 * Live 4-layer auto-categorization + Dynamic Auto-XP as the user types:
 * - Parses duration from title ("30m", "1.5hr") or lets user adjust Duration slider/chips
 * - Longer duration increases XP; shorter duration decreases XP
 * - Discipline tasks automatically receive +35% higher XP value
 * - Allows manual XP override + Reset to Auto
 */

import { useState, useTransition, useCallback, useRef, useMemo, useEffect } from "react";
import { toast } from "sonner";
import { classifyTask } from "@/lib/categorizer";
import {
  extractDurationMinutes,
  getAllowedXpBounds,
  clampManualXp,
} from "@/lib/xp.engine";
import { createTaskAction } from "@/actions/tasks.actions";
import type { AttributeWithLevel } from "@/lib/dashboard.data";
import type { UserCategorizationRule } from "@/db/schema";
import { Plus, X, Zap, AlertTriangle, Clock, Shield, Sparkles } from "lucide-react";
import { clsx } from "clsx";
import { useRouter } from "next/navigation";

interface QuickAddBarProps {
  attributes: AttributeWithLevel[];
  categorizationRules: UserCategorizationRule[];
  rulesVersion: string;
  openSignal?: number;
}

const ATTR_ICONS: Record<string, string> = {
  mind: "🧠", knowledge: "📚", strength: "💪", endurance: "🏃",
  creativity: "🎸", social: "🤝", career: "💼", discipline: "🛡️",
};

const DURATION_PRESETS = [10, 15, 30, 45, 60, 90];

const QUEST_TEMPLATES = [
  "30m Deep Work",
  "45m Gym Workout",
  "15m Meditation",
  "Zero Doomscrolling",
];

export function QuickAddBar({
  attributes,
  categorizationRules,
  openSignal = 0,
}: QuickAddBarProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (openSignal > 0) {
      setIsOpen(true);
    }
  }, [openSignal]);
  const [title, setTitle] = useState("");
  const [durationMin, setDurationMin] = useState<number | null>(null);
  const [xpValue, setXpValue] = useState(20);
  const [isXpManual, setIsXpManual] = useState(false);
  const [frequency, setFrequency] = useState<"daily" | "weekly" | "one_off">("daily");
  const [isDebuff, setIsDebuff] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [classification, setClassification] = useState<ReturnType<typeof classifyTask> | null>(null);
  const [selectedAttrId, setSelectedAttrId] = useState<string | null>(null);
  const [selectedSpecId, setSelectedSpecId] = useState<string | null>(null);
  const [wasOverridden, setWasOverridden] = useState(false);
  const [learnedKeyword, setLearnedKeyword] = useState("");
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const attrBySystemKey = useMemo(
    () => new Map(attributes.map((a) => [a.systemKey, a])),
    [attributes]
  );
  const attrById = useMemo(
    () => new Map(attributes.map((a) => [a.id, a])),
    [attributes]
  );

  const selectedAttr = selectedAttrId ? attrById.get(selectedAttrId) ?? null : null;
  const isDisciplineSelected = selectedAttr?.systemKey === "discipline";

  const xpBounds = useMemo(
    () =>
      getAllowedXpBounds({
        durationMin,
        systemAttrKey: selectedAttr?.systemKey ?? null,
        isDebuff,
      }),
    [durationMin, selectedAttr, isDebuff]
  );

  const boundedXpValue = Math.max(
    xpBounds.minXp,
    Math.min(xpBounds.maxXp, xpValue)
  );

  const recomputeAutoXp = useCallback(
    (
      nextDuration: number | null,
      nextAttrSystemKey: string | null,
      nextDebuff: boolean,
      forceAuto = false
    ) => {
      const nextInput = {
        durationMin: nextDuration,
        systemAttrKey: nextAttrSystemKey,
        isDebuff: nextDebuff,
      };
      if (isXpManual && !forceAuto) {
        setXpValue((prev) => clampManualXp(prev, nextInput));
        return;
      }
      const nextBounds = getAllowedXpBounds(nextInput);
      setXpValue(nextBounds.recommendedXp);
      if (forceAuto) setIsXpManual(false);
    },
    [isXpManual]
  );

  const applySelection = useCallback(
    (
      attr: AttributeWithLevel,
      specKeyOrId: string | null,
      isExactRule: boolean,
      debuffFlag: boolean,
      overridden: boolean,
      nextDuration: number | null = durationMin
    ) => {
      setSelectedAttrId(attr.id);
      if (specKeyOrId) {
        const matchedSpec = attr.specializations.find((s) =>
          isExactRule ? s.id === specKeyOrId : s.systemKey === specKeyOrId
        );
        setSelectedSpecId(matchedSpec?.id ?? null);
      } else {
        setSelectedSpecId(null);
      }
      setIsDebuff(debuffFlag);
      setWasOverridden(overridden);
      recomputeAutoXp(nextDuration, attr.systemKey, debuffFlag);
    },
    [durationMin, recomputeAutoXp]
  );

  const handleTitleChange = useCallback(
    (value: string) => {
      setTitle(value);
      if (debounceRef.current) clearTimeout(debounceRef.current);

      if (!value.trim()) {
        setClassification(null);
        setSelectedSpecId(null);
        setDurationMin(null);
        setLearnedKeyword("");
        if (!isXpManual) setXpValue(20);
        return;
      }

      debounceRef.current = setTimeout(() => {
        const parsedDuration = extractDurationMinutes(value);
        setDurationMin(parsedDuration);

        const result = classifyTask(value, categorizationRules);
        setClassification(result);
        setLearnedKeyword(result.suggestedKeyword);

        if (result.confidence === "exact" || result.confidence === "high") {
          const isExact = result.confidence === "exact";
          const attr = result.systemAttrKey
            ? isExact
              ? attrById.get(result.systemAttrKey)
              : attrBySystemKey.get(result.systemAttrKey)
            : null;
          if (attr) {
            applySelection(
              attr,
              result.systemSpecKey,
              isExact,
              result.isDebuff,
              false,
              parsedDuration
            );
            return;
          }
        }

        // Still update XP dynamically from duration + currently selected attr
        recomputeAutoXp(
          parsedDuration,
          selectedAttr?.systemKey ?? result.systemAttrKey,
          result.isDebuff
        );
      }, 150);
    },
    [
      categorizationRules,
      attrBySystemKey,
      attrById,
      applySelection,
      recomputeAutoXp,
      selectedAttr,
      isXpManual,
    ]
  );

  function handleDurationChange(nextDuration: number | null) {
    setDurationMin(nextDuration);
    recomputeAutoXp(nextDuration, selectedAttr?.systemKey ?? null, isDebuff);
  }

  function handleToggleDebuff() {
    const next = !isDebuff;
    setIsDebuff(next);
    recomputeAutoXp(durationMin, selectedAttr?.systemKey ?? null, next);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !selectedAttrId) {
      toast.error("Please add a title and select an attribute.");
      return;
    }

    startTransition(async () => {
      const result = await createTaskAction({
        title: title.trim(),
        attributeId: selectedAttrId,
        specializationId: selectedSpecId,
        xpValue: boundedXpValue,
        durationMin,
        isDebuff,
        frequency,
        wasOverridden,
        learnedKeyword: learnedKeyword.trim() || classification?.suggestedKeyword,
      });

      if (result.success) {
        toast.success(isDebuff ? "Slip-up tracked!" : "Quest added!");
        setTitle("");
        setClassification(null);
        setSelectedAttrId(null);
        setSelectedSpecId(null);
        setDurationMin(null);
        setXpValue(20);
        setIsXpManual(false);
        setIsDebuff(false);
        setFrequency("daily");
        setWasOverridden(false);
        setLearnedKeyword("");
        setIsOpen(false);
        router.refresh();
      } else {
        toast.error(result.error);
      }
    });
  }

  return (
    <div className="rpg-card overflow-hidden">
      {!isOpen ? (
        <button
          onClick={() => setIsOpen(true)}
          className="w-full flex items-center justify-between gap-3 px-5 py-3.5 text-left
                     hover:bg-rpg-surface/50 transition-colors group"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-rpg-accent/20 border border-rpg-accent/40 flex items-center justify-center group-hover:scale-105 transition-transform">
              <Plus className="w-4 h-4 text-rpg-accent" />
            </div>
            <div>
              <span className="text-sm font-semibold text-rpg-text block">
                Forge New Quest
              </span>
              <span className="text-[11px] text-rpg-muted block">
                Add a habit or slip-up debuff
              </span>
            </div>
          </div>
          <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-1 rounded-lg bg-rpg-surface border border-rpg-border text-rpg-gold flex items-center gap-1 shrink-0">
            <Sparkles className="w-3 h-3" />
            Auto-XP
          </span>
        </button>
      ) : (
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-rpg-accent" />
              <h3 className="font-semibold text-sm">Quest Forge</h3>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="text-rpg-muted hover:text-rpg-text"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {!title && (
            <div className="space-y-1.5">
              <p className="text-[11px] text-rpg-muted">Quick-fill templates:</p>
              <div className="flex flex-wrap gap-1.5">
                {QUEST_TEMPLATES.map((template) => (
                  <button
                    key={template}
                    type="button"
                    onClick={() => handleTitleChange(template)}
                    className="text-[11px] px-2.5 py-1 rounded-lg bg-rpg-surface border border-rpg-border hover:border-rpg-accent text-rpg-text/90 transition-colors"
                  >
                    + {template}
                  </button>
                ))}
              </div>
            </div>
          )}

          <input
            autoFocus
            value={title}
            onChange={(e) => handleTitleChange(e.target.value)}
            placeholder='e.g. "45m guitar scales", "15m cold shower", "60m DSA"'
            className="w-full bg-rpg-surface border border-rpg-border rounded-xl px-4 py-3
                       text-rpg-text placeholder:text-rpg-muted text-sm focus:outline-none
                       focus:border-rpg-accent transition-colors"
          />

          {/* Live categorizer chips */}
          {classification && (
            <div className="space-y-2">
              <p className="text-xs text-rpg-muted">
                {classification.confidence === "exact" && "Personal rule matched"}
                {classification.confidence === "high" && "Auto-detected"}
                {classification.confidence === "ambiguous" && "Pick one:"}
                {classification.confidence === "none" && "Select an attribute:"}
              </p>

              {(classification.confidence === "exact" ||
                classification.confidence === "high" ||
                classification.confidence === "ambiguous") && (
                <div className="flex flex-wrap gap-2">
                  {(classification.confidence === "exact" || classification.confidence === "high"
                    ? [
                        {
                          systemAttrKey: classification.systemAttrKey!,
                          systemSpecKey: classification.systemSpecKey,
                          isDebuff: classification.isDebuff,
                        },
                      ]
                    : classification.candidates
                  ).map((candidate, idx) => {
                    const isExact = classification.confidence === "exact";
                    const attr = isExact
                      ? attrById.get(candidate.systemAttrKey)
                      : attrBySystemKey.get(candidate.systemAttrKey);
                    if (!attr) return null;
                    const isSelected = selectedAttrId === attr.id;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() =>
                          applySelection(
                            attr,
                            candidate.systemSpecKey,
                            isExact,
                            candidate.isDebuff,
                            idx > 0 || classification.confidence === "ambiguous"
                          )
                        }
                        className={clsx(
                          "flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium transition-all",
                          isSelected
                            ? "border-2 border-rpg-accent text-rpg-accent bg-rpg-accent/10"
                            : "border border-rpg-border text-rpg-muted hover:border-rpg-accent/50"
                        )}
                        style={{ borderColor: isSelected ? undefined : attr.color + "40" }}
                      >
                        <span>{ATTR_ICONS[attr.systemKey] ?? "⚡"}</span>
                        <span style={{ color: isSelected ? undefined : attr.color }}>
                          {attr.name}
                          {candidate.systemSpecKey && !isExact && ` / ${candidate.systemSpecKey}`}
                        </span>
                        {candidate.isDebuff && <span className="text-rpg-rose">⚠️</span>}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* All attributes grid (always accessible to override) */}
              <div className="flex flex-wrap gap-1.5 pt-1">
                {attributes.map((attr) => (
                  <button
                    key={attr.id}
                    type="button"
                    onClick={() => applySelection(attr, null, false, isDebuff, true)}
                    className={clsx(
                      "flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs border transition-all",
                      selectedAttrId === attr.id
                        ? "border-rpg-accent text-rpg-accent bg-rpg-accent/10"
                        : "border-rpg-border text-rpg-muted hover:text-rpg-text"
                    )}
                  >
                    <span>{ATTR_ICONS[attr.systemKey] ?? "⚡"}</span>
                    <span>{attr.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Optional Specialization chips */}
          {selectedAttr && selectedAttr.specializations.length > 0 && (
            <div className="space-y-1">
              <p className="text-xs text-rpg-muted">Specialization (optional)</p>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedSpecId(null)}
                  className={clsx(
                    "px-2.5 py-1 rounded-lg text-xs border transition-all",
                    selectedSpecId === null
                      ? "border-rpg-accent text-rpg-accent bg-rpg-accent/10"
                      : "border-rpg-border text-rpg-muted"
                  )}
                >
                  Direct
                </button>
                {selectedAttr.specializations.map((spec) => (
                  <button
                    key={spec.id}
                    type="button"
                    onClick={() => setSelectedSpecId(spec.id)}
                    className={clsx(
                      "px-2.5 py-1 rounded-lg text-xs border transition-all",
                      selectedSpecId === spec.id
                        ? "border-rpg-accent text-rpg-accent bg-rpg-accent/10"
                        : "border-rpg-border text-rpg-muted"
                    )}
                  >
                    {spec.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Editable learned keyword when overridden (K3) */}
          {wasOverridden && (
            <div className="bg-rpg-surface border border-rpg-border rounded-xl p-3 space-y-1.5">
              <label className="text-xs text-rpg-muted block">
                Remember keyword for future auto-categorization:
              </label>
              <input
                value={learnedKeyword}
                onChange={(e) => setLearnedKeyword(e.target.value)}
                placeholder="e.g. push day, dsa"
                className="w-full bg-rpg-bg border border-rpg-border rounded-lg px-3 py-1.5
                           text-xs text-rpg-text focus:outline-none focus:border-rpg-accent"
              />
            </div>
          )}

          {/* Time Spent (drives Auto-XP up or down) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-rpg-muted">
              <span className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-rpg-sky" />
                Time spent (scales XP)
              </span>
              {durationMin !== null && (
                <button
                  type="button"
                  onClick={() => handleDurationChange(null)}
                  className="text-[11px] text-rpg-muted hover:text-rpg-text underline"
                >
                  Clear ({durationMin}m)
                </button>
              )}
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              {DURATION_PRESETS.map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => handleDurationChange(mins)}
                  className={clsx(
                    "px-2.5 py-1 rounded-lg text-xs border transition-all",
                    durationMin === mins
                      ? "border-rpg-sky text-rpg-sky bg-rpg-sky/10 font-medium"
                      : "border-rpg-border text-rpg-muted"
                  )}
                >
                  {mins}m
                </button>
              ))}
              <input
                type="number"
                min={1}
                max={480}
                value={durationMin ?? ""}
                onChange={(e) => {
                  const val = e.target.value ? Number(e.target.value) : null;
                  handleDurationChange(
                    val && !Number.isNaN(val) ? Math.min(480, Math.max(1, val)) : null
                  );
                }}
                placeholder="min"
                className="w-16 bg-rpg-surface border border-rpg-border rounded-lg px-2 py-1
                           text-xs text-rpg-text placeholder:text-rpg-muted focus:outline-none focus:border-rpg-sky"
              />
            </div>
          </div>

          {/* Frequency + Debuff toggle */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1.5">
              {(
                [
                  { value: "daily", label: "Daily" },
                  { value: "weekly", label: "Weekly" },
                  { value: "one_off", label: "One-off" },
                ] as const
              ).map((f) => (
                <button
                  key={f.value}
                  type="button"
                  onClick={() => setFrequency(f.value)}
                  className={clsx(
                    "px-2.5 py-1 rounded-lg text-xs border transition-all",
                    frequency === f.value
                      ? "border-rpg-accent text-rpg-accent bg-rpg-accent/10 font-medium"
                      : "border-rpg-border text-rpg-muted"
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleToggleDebuff}
              className={clsx(
                "flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs border transition-all",
                isDebuff
                  ? "border-rpg-rose bg-rpg-rose/15 text-rpg-rose font-medium"
                  : "border-rpg-border text-rpg-muted"
              )}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>{isDebuff ? "Debuff (-XP)" : "Habit (+XP)"}</span>
            </button>
          </div>

          {/* Dynamic Auto-XP Readout + Manual Override */}
          <div className="bg-rpg-surface border border-rpg-border rounded-xl p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Zap
                  className={clsx(
                    "w-4 h-4 flex-shrink-0",
                    isDebuff ? "text-rpg-rose" : "text-rpg-gold"
                  )}
                />
                <span className="text-xs font-semibold">
                  {isXpManual ? "Custom XP:" : "Auto-XP:"}{" "}
                  <span className={isDebuff ? "text-rpg-rose" : "text-rpg-gold"}>
                    {isDebuff ? `-${boundedXpValue}` : `+${boundedXpValue}`} XP
                  </span>
                </span>
              </div>

              <div className="flex items-center gap-2">
                {isDisciplineSelected && (
                  <span className="flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-orange-500/15 text-orange-300 border border-orange-500/30">
                    <Shield className="w-3 h-3" />
                    Discipline {isDebuff ? "+25%" : "+35%"}
                  </span>
                )}
                {isXpManual && (
                  <button
                    type="button"
                    onClick={() =>
                      recomputeAutoXp(
                        durationMin,
                        selectedAttr?.systemKey ?? null,
                        isDebuff,
                        true
                      )
                    }
                    className="text-[11px] text-rpg-accent hover:underline"
                  >
                    Reset Auto
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="range"
                min={xpBounds.minXp}
                max={xpBounds.maxXp}
                step={1}
                value={boundedXpValue}
                onChange={(e) => {
                  setXpValue(
                    clampManualXp(Number(e.target.value), {
                      durationMin,
                      systemAttrKey: selectedAttr?.systemKey ?? null,
                      isDebuff,
                    })
                  );
                  setIsXpManual(true);
                }}
                className="flex-1 accent-violet-500"
              />
              <span className="text-xs font-mono w-12 text-right text-rpg-muted">
                {isDebuff ? `-${boundedXpValue}` : `+${boundedXpValue}`}
              </span>
            </div>

            <div className="flex items-center justify-between text-[11px] text-rpg-muted">
              <span>
                Allowed: {xpBounds.minXp}–{xpBounds.maxXp} XP
              </span>
              <span>Max 1.1× Auto-XP ({xpBounds.recommendedXp})</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={isPending || !title.trim() || !selectedAttrId}
            className={clsx(
              "w-full disabled:opacity-50 text-sm font-semibold rounded-xl px-6 py-3 transition-all active:scale-95",
              isDebuff
                ? "bg-rpg-rose hover:bg-rose-500 text-white"
                : "bg-rpg-accent hover:bg-violet-500 text-white"
            )}
          >
            {isPending ? "Saving..." : isDebuff ? "Add Debuff" : "Add Quest ⚡"}
          </button>
        </form>
      )}
    </div>
  );
}
