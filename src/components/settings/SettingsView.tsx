"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  upsertCategorizationRuleAction,
  deleteCategorizationRuleAction,
  deleteTaskAction,
} from "@/actions/tasks.actions";
import { updateTimezoneAction } from "@/actions/rest.actions";
import { logoutAction, updateUsernameAction } from "@/actions/auth.actions";
import { UsernameInput, type UsernameStatus } from "@/components/ui/UsernameInput";
import { AvatarUploadControl } from "@/components/settings/AvatarUploadControl";
import type {
  Attribute,
  Specialization,
  Task,
  UserCategorizationRule,
} from "@/db/schema";
import {
  Sparkles,
  Trash2,
  LogOut,
  Plus,
  Globe,
  Shield,
  Download,
  UserCheck,
  HelpCircle,
  Camera,
} from "lucide-react";
import { clsx } from "clsx";

interface SettingsViewProps {
  email: string;
  username: string | null;
  avatarUrl: string | null;
  timezone: string;
  restShieldsPerWeek: number;
  attributes: Attribute[];
  specializations: Specialization[];
  tasks: Task[];
  rules: UserCategorizationRule[];
}

const COMMON_TIMEZONES = [
  "Asia/Kolkata",
  "UTC",
  "America/New_York",
  "America/Los_Angeles",
  "Europe/London",
  "Asia/Tokyo",
];

export function SettingsView({
  email,
  username,
  avatarUrl,
  timezone,
  restShieldsPerWeek,
  attributes,
  specializations,
  tasks,
  rules,
}: SettingsViewProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  // Smart Keyword form state
  const [keyword, setKeyword] = useState("");
  const [attrId, setAttrId] = useState(attributes[0]?.id ?? "");
  const [specId, setSpecId] = useState<string>("");
  const [isDebuff, setIsDebuff] = useState(false);

  // Timezone form state
  const [tz, setTz] = useState(timezone);

  // Custom username state
  const [confirmDeleteTaskId, setConfirmDeleteTaskId] = useState<string | null>(null);
  const [customUsername, setCustomUsername] = useState(username ?? "");
  const [usernameStatus, setUsernameStatus] = useState<UsernameStatus>("idle");

  const attrMap = new Map(attributes.map((a) => [a.id, a]));
  const specMap = new Map(specializations.map((s) => [s.id, s]));
  const filteredSpecs = specializations.filter((s) => s.attributeId === attrId);

  function handleAddRule(e: React.FormEvent) {
    e.preventDefault();
    if (!keyword.trim() || !attrId) return;

    startTransition(async () => {
      const res = await upsertCategorizationRuleAction({
        keyword: keyword.trim().toLowerCase(),
        attributeId: attrId,
        specializationId: specId || null,
        isDebuff,
        source: "manual",
      });

      if (res.success) {
        toast.success(`Saved keyword "${keyword.trim().toLowerCase()}"`);
        setKeyword("");
        setSpecId("");
        setIsDebuff(false);
        router.refresh();
      } else {
        toast.error(res.error ?? "Could not save rule.");
      }
    });
  }

  function handleDeleteRule(ruleId: string) {
    startTransition(async () => {
      const res = await deleteCategorizationRuleAction(ruleId);
      if (res.success) {
        toast.success("Keyword removed.");
        router.refresh();
      } else {
        toast.error(res.error ?? "Failed to delete keyword.");
      }
    });
  }

  function handleDeleteTask(task: Task) {
    startTransition(async () => {
      const res = await deleteTaskAction(task.id);
      if (res.success) {
        setConfirmDeleteTaskId(null);
        toast.success(
          res.data.preservedHistory
            ? `Deleted "${task.title}" (past XP & history kept)`
            : `Deleted "${task.title}"`
        );
        router.refresh();
      } else {
        toast.error(res.error ?? "Could not delete task.");
      }
    });
  }

  function handleSaveTimezone(newTz: string) {
    setTz(newTz);
    startTransition(async () => {
      const res = await updateTimezoneAction({ timezone: newTz });
      if (res.success) {
        toast.success(`Timezone set to ${newTz}`);
        router.refresh();
      } else {
        toast.error(res.error ?? "Invalid timezone.");
      }
    });
  }

  function handleSaveUsername(e: React.FormEvent) {
    e.preventDefault();
    if (!customUsername.trim()) return;
    if (usernameStatus === "taken" || usernameStatus === "invalid") {
      toast.error("Please choose an available, valid username.");
      return;
    }

    startTransition(async () => {
      const res = await updateUsernameAction({ username: customUsername.trim() });
      if (res.success) {
        toast.success(`Username updated to ${customUsername.trim()}!`);
        router.refresh();
      } else {
        toast.error(res.error ?? "Could not update username.");
      }
    });
  }

  const timezoneOptions = Array.from(new Set([timezone, ...COMMON_TIMEZONES]));

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="rpg-card p-5 flex items-center justify-between">
        <div>
          <h1 className="text-lg font-bold">Settings</h1>
          <p className="text-xs text-rpg-muted">
            {username ? `@${username} · ` : ""}
            {email}
          </p>
        </div>
        <form action={logoutAction}>
          <button
            type="submit"
            className="rpg-btn-ghost flex items-center gap-1.5 text-rpg-rose hover:border-rpg-rose"
          >
            <LogOut className="w-4 h-4" />
            <span>Log out</span>
          </button>
        </form>
      </div>

      {/* Interactive Tutorial / Game Guide */}
      <div className="rpg-card p-5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <HelpCircle className="w-4 h-4 text-rpg-sky shrink-0" />
          <div className="min-w-0">
            <h2 className="font-semibold text-sm">Adventurer Guide</h2>
            <p className="text-xs text-rpg-muted truncate">
              Replay the interactive walkthrough for XP, quests &amp; shields.
            </p>
          </div>
        </div>
        <Link
          href="/dashboard?tutorial=1"
          className="rpg-btn-ghost px-3 py-1.5 text-xs border-rpg-sky/40 text-rpg-sky hover:text-sky-300 shrink-0"
        >
          Open Guide
        </Link>
      </div>

      {/* Profile Photo (Desktop/Device Upload) */}
      <div id="profile-photo" className="rpg-card p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Camera className="w-4 h-4 text-rpg-accent" />
          <div>
            <h2 className="font-semibold text-sm">Profile Photo</h2>
            <p className="text-xs text-rpg-muted">
              Upload a photo from your computer or phone. Displayed across your Character HUD and Global Leaderboard.
            </p>
          </div>
        </div>
        <AvatarUploadControl
          currentAvatarUrl={avatarUrl}
          displayName={username ?? email.split("@")[0]}
        />
      </div>

      {/* Custom Username */}
      <div className="rpg-card p-5 space-y-3">
        <div className="flex items-center gap-2">
          <UserCheck className="w-4 h-4 text-rpg-accent" />
          <div>
            <h2 className="font-semibold text-sm">Custom Username</h2>
            <p className="text-xs text-rpg-muted">
              Used on your Player Card and as an alternative to email when signing in.
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveUsername} className="space-y-2.5">
          <UsernameInput
            value={customUsername}
            onChange={setCustomUsername}
            onStatusChange={setUsernameStatus}
            currentUsername={username}
            required
            placeholder="Choose a unique username (e.g. surya_rpg)"
          />
          <button
            type="submit"
            disabled={
              isPending ||
              !customUsername.trim() ||
              usernameStatus === "taken" ||
              usernameStatus === "invalid" ||
              (Boolean(username) &&
                customUsername.trim().toLowerCase() === username?.toLowerCase())
            }
            className="bg-rpg-accent hover:bg-violet-500 text-white text-xs font-semibold
                       px-4 py-2 rounded-xl disabled:opacity-50 transition-colors"
          >
            {username ? "Update Username" : "Claim Username"}
          </button>
        </form>
      </div>

      {/* Profile & Timezone */}
      <div className="rpg-card p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Globe className="w-4 h-4 text-rpg-sky" />
          <h2 className="font-semibold text-sm">Timezone &amp; Shields</h2>
        </div>

        <div className="space-y-2">
          <label className="text-xs text-rpg-muted block">
            Local reset timezone (midnight reset for daily quests)
          </label>
          <select
            value={tz}
            disabled={isPending}
            onChange={(e) => handleSaveTimezone(e.target.value)}
            className="w-full bg-rpg-surface border border-rpg-border rounded-xl px-3 py-2.5
                       text-sm text-rpg-text focus:outline-none focus:border-rpg-accent"
          >
            {timezoneOptions.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2 text-xs text-rpg-muted pt-1">
          <Shield className="w-3.5 h-3.5 text-rpg-sky" />
          <span>Weekly Rest Shields allowance: {restShieldsPerWeek} / week</span>
        </div>

        <div className="pt-2 border-t border-rpg-border flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-rpg-muted">Backup your RPG data:</span>
          <div className="flex gap-2">
            <a
              href="/api/export?format=json"
              className="rpg-btn-ghost flex items-center gap-1.5 px-3 py-1.5 text-xs"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export JSON</span>
            </a>
            <a
              href="/api/export?format=csv"
              className="rpg-btn-ghost flex items-center gap-1.5 px-3 py-1.5 text-xs"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </a>
          </div>
        </div>
      </div>

      {/* My Smart Keywords (Layer 1 Rules) */}
      <div className="rpg-card p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-rpg-accent" />
          <div>
            <h2 className="font-semibold text-sm">My Smart Keywords</h2>
            <p className="text-xs text-rpg-muted">
              Layer 1 personal rules — always take priority in auto-categorization.
            </p>
          </div>
        </div>

        <form onSubmit={handleAddRule} className="space-y-2.5 bg-rpg-surface p-3.5 rounded-xl border border-rpg-border">
          <input
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder='Keyword or phrase (e.g. "dsa", "push day")'
            className="w-full bg-rpg-bg border border-rpg-border rounded-lg px-3 py-2 text-xs
                       text-rpg-text placeholder:text-rpg-muted focus:outline-none focus:border-rpg-accent"
          />

          <div className="grid grid-cols-2 gap-2">
            <select
              value={attrId}
              onChange={(e) => {
                setAttrId(e.target.value);
                setSpecId("");
              }}
              className="bg-rpg-bg border border-rpg-border rounded-lg px-2.5 py-2 text-xs text-rpg-text"
            >
              {attributes.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>

            <select
              value={specId}
              onChange={(e) => setSpecId(e.target.value)}
              className="bg-rpg-bg border border-rpg-border rounded-lg px-2.5 py-2 text-xs text-rpg-text"
            >
              <option value="">Direct (no spec)</option>
              {filteredSpecs.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-between pt-1">
            <label className="flex items-center gap-2 text-xs text-rpg-muted cursor-pointer">
              <input
                type="checkbox"
                checked={isDebuff}
                onChange={(e) => setIsDebuff(e.target.checked)}
                className="rounded border-rpg-border"
              />
              <span>Mark as Debuff (-XP)</span>
            </label>

            <button
              type="submit"
              disabled={isPending || !keyword.trim()}
              className="bg-rpg-accent hover:bg-violet-500 text-white text-xs font-semibold
                         px-3 py-1.5 rounded-lg flex items-center gap-1 disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Save Rule</span>
            </button>
          </div>
        </form>

        {rules.length === 0 ? (
          <p className="text-xs text-rpg-muted text-center py-2">
            No custom keywords saved yet. Override a suggestion or add one above!
          </p>
        ) : (
          <div className="divide-y divide-rpg-border">
            {rules.map((rule) => {
              const attr = attrMap.get(rule.attributeId);
              const spec = rule.specializationId
                ? specMap.get(rule.specializationId)
                : undefined;
              return (
                <div
                  key={rule.id}
                  className="py-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <code className="text-xs font-mono text-rpg-text bg-rpg-surface px-2 py-0.5 rounded">
                        {rule.keyword}
                      </code>
                      <span className="text-[10px] uppercase text-rpg-muted">
                        {rule.source}
                      </span>
                      {rule.isDebuff && (
                        <span className="text-[10px] text-rpg-rose font-semibold">
                          DEBUFF
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-rpg-muted mt-1">
                      → {attr?.name ?? "Unknown"}
                      {spec ? ` / ${spec.name}` : ""}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => handleDeleteRule(rule.id)}
                    className="text-rpg-muted hover:text-rpg-rose p-1.5 rounded-lg transition-colors"
                    title="Delete rule"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Active Quests Manager (Delete only — tasks cannot be modified) */}
      <div className="rpg-card p-5 space-y-3">
        <div>
          <h2 className="font-semibold text-sm">Active Quests &amp; Debuffs</h2>
          <p className="text-xs text-rpg-muted">
            Quests cannot be modified once created to keep XP fair. You can delete tasks while preserving past earned XP.
          </p>
        </div>

        {tasks.length === 0 ? (
          <p className="text-xs text-rpg-muted text-center py-2">
            No active quests.
          </p>
        ) : (
          <div className="divide-y divide-rpg-border">
            {tasks.map((t) => {
              const attr = attrMap.get(t.attributeId);
              const isConfirming = confirmDeleteTaskId === t.id;
              return (
                <div
                  key={t.id}
                  className="py-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p
                      className={clsx(
                        "text-sm font-medium truncate",
                        t.isDebuff ? "text-rpg-rose" : "text-rpg-text"
                      )}
                    >
                      {t.title}
                    </p>
                    <p className="text-xs text-rpg-muted">
                      {attr?.name ?? "Quest"} · {t.frequency} ·{" "}
                      {t.xpValue > 0 ? `+${t.xpValue}` : t.xpValue} XP
                    </p>
                  </div>
                  {isConfirming ? (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => setConfirmDeleteTaskId(null)}
                        className="rpg-btn-ghost px-2 py-1 text-xs"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleDeleteTask(t)}
                        className="bg-rpg-rose hover:bg-rose-500 text-white font-semibold px-2.5 py-1 rounded-lg text-xs transition-colors disabled:opacity-50"
                      >
                        Confirm
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => setConfirmDeleteTaskId(t.id)}
                      className="rpg-btn-ghost flex items-center gap-1 px-2.5 py-1.5 text-xs hover:text-rpg-rose hover:border-rpg-rose"
                      title="Delete task"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
