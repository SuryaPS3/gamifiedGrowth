"use client";

/**
 * QUICK ADD BAR — Routine RPG
 *
 * Live auto-categorization as the user types.
 * Shows attribute/specialization chip suggestion instantly.
 * User can override and the mapping is saved as a personal rule.
 */

import { useState, useTransition, useCallback, useRef, useMemo } from "react";
import { toast } from "sonner";
import { classifyTask } from "@/lib/categorizer";
import { createTaskAction } from "@/actions/tasks.actions";
import type { AttributeWithLevel } from "@/lib/dashboard.data";
import type { UserCategorizationRule } from "@/db/schema";
import { Plus, X, Zap } from "lucide-react";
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
  const [isPending, startTransition] = useTransition();
  const [classification, setClassification] = useState<ReturnType<typeof classifyTask> | null>(null);
  const [selectedAttrId, setSelectedAttrId] = useState<string | null>(null);
  const [wasOverridden, setWasOverridden] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Build system_key → attribute map for the categorizer result
  const attrBySystemKey = useMemo(
    () => new Map(attributes.map((a) => [a.systemKey, a])),
    [attributes]
  );
  const attrById = useMemo(
    () => new Map(attributes.map((a) => [a.id, a])),
    [attributes]
  );

  const handleTitleChange = useCallback(
    (value: string) => {
      setTitle(value);
      if (debounceRef.current) clearTimeout(debounceRef.current);

      if (!value.trim()) {
        setClassification(null);
        return;
      }

      debounceRef.current = setTimeout(() => {
        const result = classifyTask(value, categorizationRules);
        setClassification(result);

        // Auto-select if high confidence or exact
        if (result.confidence === "exact" || result.confidence === "high") {
          const attr = result.systemAttrKey
            ? result.confidence === "exact"
              ? attrById.get(result.systemAttrKey)
              : attrBySystemKey.get(result.systemAttrKey)
            : null;
          if (attr) {
            setSelectedAttrId(attr.id);
            setWasOverridden(false);
          }
        }
      }, 150); // 150ms debounce for smooth UX
    },
    [categorizationRules, attrBySystemKey, attrById]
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
        xpValue,
        isDebuff: classification?.isDebuff ?? false,
        frequency: "daily",
        wasOverridden,
        learnedKeyword: classification?.suggestedKeyword,
      });

      if (result.success) {
        toast.success("Quest added! ⚡");
        setTitle("");
        setClassification(null);
        setSelectedAttrId(null);
        setIsOpen(false);
        router.refresh();
      } else {
        toast.error(result.error);
      }
    });
  }

  return (
    <div className="rpg-card overflow-hidden">
      {/* Collapsed state: tap to open */}
      {!isOpen ? (
        <button
          onClick={() => setIsOpen(true)}
          className="w-full flex items-center gap-3 px-5 py-4 text-rpg-muted
                     hover:text-rpg-text transition-colors"
        >
          <div className="w-6 h-6 rounded-lg bg-rpg-accent/20 flex items-center justify-center">
            <Plus className="w-4 h-4 text-rpg-accent" />
          </div>
          <span className="text-sm">Add new quest...</span>
        </button>
      ) : (
        /* Expanded form */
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

          {/* Title input */}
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
                {classification.confidence === "exact" && "✅ Personal rule matched"}
                {classification.confidence === "high" && "🎯 Auto-detected"}
                {classification.confidence === "ambiguous" && "🤔 Pick one:"}
                {classification.confidence === "none" && "❓ Select manually:"}
              </p>
              <div className="flex flex-wrap gap-2">
                {/* Top suggestion or candidates */}
                {(classification.confidence === "exact" || classification.confidence === "high"
                  ? [
                      {
                        systemAttrKey: classification.systemAttrKey!,
                        systemSpecKey: classification.systemSpecKey,
                        isDebuff: classification.isDebuff,
                        score: 999,
                        matchedOn: "",
                      },
                    ]
                  : classification.candidates
                ).map((candidate, idx) => {
                  const attr =
                    classification.confidence === "exact"
                      ? attrById.get(candidate.systemAttrKey)
                      : attrBySystemKey.get(candidate.systemAttrKey);
                  if (!attr) return null;
                  const isSelected = selectedAttrId === attr.id;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setSelectedAttrId(attr.id);
                        setWasOverridden(idx > 0 || classification.confidence === "ambiguous");
                      }}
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
                        {candidate.systemSpecKey && ` / ${candidate.systemSpecKey}`}
                      </span>
                      {candidate.isDebuff && (
                        <span className="text-rpg-rose">⚠️</span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Manual override: all attributes */}
              {classification.confidence === "none" && (
                <div className="flex flex-wrap gap-2 mt-2">
                  {attributes.map((attr) => (
                    <button
                      key={attr.id}
                      type="button"
                      onClick={() => { setSelectedAttrId(attr.id); setWasOverridden(true); }}
                      className={clsx(
                        "flex items-center gap-1 px-3 py-1 rounded-xl text-xs font-medium border transition-all",
                        selectedAttrId === attr.id
                          ? "border-rpg-accent text-rpg-accent bg-rpg-accent/10"
                          : "border-rpg-border text-rpg-muted"
                      )}
                    >
                      {ATTR_ICONS[attr.systemKey] ?? "⚡"} {attr.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* XP selector */}
          <div className="flex items-center gap-3">
            <Zap className="w-4 h-4 text-rpg-accent flex-shrink-0" />
            <div className="flex gap-2 flex-wrap">
              {[10, 25, 50, 75, 100].map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setXpValue(v)}
                  className={clsx(
                    "px-3 py-1 rounded-lg text-xs font-medium border transition-all",
                    xpValue === v
                      ? "border-rpg-accent text-rpg-accent bg-rpg-accent/10"
                      : "border-rpg-border text-rpg-muted"
                  )}
                >
                  {v} XP
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={isPending || !title.trim() || !selectedAttrId}
            className="rpg-btn-primary w-full disabled:opacity-50 text-sm"
          >
            {isPending ? "Adding..." : "Add Quest ⚡"}
          </button>
        </form>
      )}
    </div>
  );
}
