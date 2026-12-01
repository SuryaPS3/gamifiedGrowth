"use client";

/**
 * QUICK ADD BAR — Routine RPG
 *
 * Live 4-layer auto-categorization as the user types.
 * Supports:
 * - Pre-selecting Attribute, Specialization, and Debuff flag
 * - Overriding suggestions and editing the learned Layer 1 keyword
 * - Selecting frequency (daily, weekly, one_off) and XP value
 */

import { useState, useTransition, useCallback, useRef, useMemo } from "react";
import { toast } from "sonner";
import { classifyTask } from "@/lib/categorizer";
import { createTaskAction } from "@/actions/tasks.actions";
import type { AttributeWithLevel } from "@/lib/dashboard.data";
import type { UserCategorizationRule } from "@/db/schema";
import { Plus, X, Zap, AlertTriangle } from "lucide-react";
import { clsx } from "clsx";
import { useRouter } from "next/navigation";

interface QuickAddBarProps {
  attributes: AttributeWithLevel[];
  categorizationRules: UserCategorizationRule[];
  rulesVersion: string;
}

const ATTR_ICONS: Record<string, string> = {
  mind: "🧠", knowledge: "📚", strength: "💪", endurance: "🏃",
  creativity: "🎸", social: "🤝", career: "💼", discipline: "🛡️",
};

export function QuickAddBar({ attributes, categorizationRules }: QuickAddBarProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [xpValue, setXpValue] = useState(25);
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

  const applySelection = useCallback(
    (
      attr: AttributeWithLevel,
      specKeyOrId: string | null,
      isExactRule: boolean,
      debuffFlag: boolean,
      overridden: boolean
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
    },
    []
  );

  const handleTitleChange = useCallback(
    (value: string) => {
      setTitle(value);
      if (debounceRef.current) clearTimeout(debounceRef.current);

      if (!value.trim()) {
        setClassification(null);
        setSelectedSpecId(null);
        setLearnedKeyword("");
        return;
      }

      debounceRef.current = setTimeout(() => {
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
            applySelection(attr, result.systemSpecKey, isExact, result.isDebuff, false);
          }
        }
      }, 150);
    },
    [categorizationRules, attrBySystemKey, attrById, applySelection]
  );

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
        xpValue,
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
          className="w-full flex items-center gap-3 px-5 py-4 text-rpg-muted
                     hover:text-rpg-text transition-colors"
        >
          <div className="w-6 h-6 rounded-lg bg-rpg-accent/20 flex items-center justify-center">
            <Plus className="w-4 h-4 text-rpg-accent" />
          </div>
          <span className="text-sm">Add new quest or slip-up...</span>
        </button>
      ) : (
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-sm">New Quest</h3>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="text-rpg-muted hover:text-rpg-text"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <input
            autoFocus
            value={title}
            onChange={(e) => handleTitleChange(e.target.value)}
            placeholder='e.g. "30m guitar scales", "Push day", "DSA revision"'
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

          {/* Optional Specialization chips when selected attribute has specs */}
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
              onClick={() => setIsDebuff((v) => !v)}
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

          {/* XP selector */}
          <div className="flex items-center gap-3">
            <Zap className={clsx("w-4 h-4 flex-shrink-0", isDebuff ? "text-rpg-rose" : "text-rpg-accent")} />
            <div className="flex gap-2 flex-wrap">
              {[10, 25, 50, 75, 100].map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setXpValue(v)}
                  className={clsx(
                    "px-3 py-1 rounded-lg text-xs font-medium border transition-all",
                    xpValue === v
                      ? isDebuff
                        ? "border-rpg-rose text-rpg-rose bg-rpg-rose/10"
                        : "border-rpg-accent text-rpg-accent bg-rpg-accent/10"
                      : "border-rpg-border text-rpg-muted"
                  )}
                >
                  {isDebuff ? `-${v}` : `+${v}`} XP
                </button>
              ))}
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
