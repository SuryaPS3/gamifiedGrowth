"use client";

import { useEffect, useState } from "react";
import {
  Award,
  ChevronLeft,
  ChevronRight,
  Crown,
  Flame,
  Pin,
  Sparkles,
  Zap,
} from "lucide-react";
import { clsx } from "clsx";
import { PlayerAvatar } from "@/components/ui/PlayerAvatar";
import type { LeaderboardData, LeaderboardEntry } from "@/lib/leaderboard.engine";

interface LeaderboardViewProps {
  initialData: LeaderboardData;
}

const PAGE_SIZE_OPTIONS = [10, 20, 50] as const;

function getRankBadgeClass(rank: number): string {
  if (rank === 1) {
    return "bg-rpg-gold/20 text-rpg-gold border-rpg-gold/50";
  }
  if (rank === 2) {
    return "bg-slate-300/15 text-slate-200 border-slate-300/40";
  }
  if (rank === 3) {
    return "bg-amber-600/20 text-amber-400 border-amber-500/40";
  }
  return "bg-rpg-surface text-rpg-muted border-rpg-border";
}

function getVisiblePages(currentPage: number, totalPages: number): number[] {
  if (totalPages <= 5) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }
  const start = Math.max(1, Math.min(currentPage - 2, totalPages - 4));
  return Array.from({ length: 5 }, (_, index) => start + index);
}

export function LeaderboardView({ initialData }: LeaderboardViewProps) {
  const [data, setData] = useState<LeaderboardData>(initialData);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    setData(initialData);
  }, [initialData]);

  async function loadPage(targetPage: number, targetPageSize = data.pagination.pageSize) {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const params = new URLSearchParams({
        page: String(targetPage),
        pageSize: String(targetPageSize),
      });
      const response = await fetch(`/api/leaderboard?${params.toString()}`, {
        cache: "no-store",
      });
      if (!response.ok) {
        throw new Error("Could not load leaderboard page.");
      }
      const nextData = (await response.json()) as LeaderboardData;
      setData(nextData);
      window.history.replaceState(
        null,
        "",
        `/leaderboard?page=${nextData.pagination.page}&pageSize=${nextData.pagination.pageSize}`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to fetch leaderboard."
      );
    } finally {
      setIsLoading(false);
    }
  }

  const { entries, currentUser, pagination } = data;
  const currentUserPage = Math.max(
    1,
    Math.ceil(currentUser.rank / pagination.pageSize)
  );
  const startRank =
    pagination.totalUsers === 0
      ? 0
      : (pagination.page - 1) * pagination.pageSize + 1;
  const endRank = Math.min(
    pagination.page * pagination.pageSize,
    pagination.totalUsers
  );
  const visiblePages = getVisiblePages(pagination.page, pagination.totalPages);

  return (
    <div className="space-y-4">
      <div className="rpg-card p-5 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-rpg-gold/15 border border-rpg-gold/30 flex items-center justify-center">
              <Crown className="w-5 h-5 text-rpg-gold" />
            </div>
            <div>
              <h1 className="text-lg font-bold">Global Leaderboard</h1>
              <p className="text-xs text-rpg-muted">
                {pagination.totalUsers} adventurers ranked by Total XP
              </p>
            </div>
          </div>

          <label className="flex items-center gap-1.5 text-xs text-rpg-muted">
            <span>Rows</span>
            <select
              aria-label="Rows per page"
              value={pagination.pageSize}
              disabled={isLoading}
              onChange={(e) => loadPage(1, Number(e.target.value))}
              className="bg-rpg-surface border border-rpg-border rounded-lg px-2 py-1 text-xs text-rpg-text focus:outline-none focus:border-rpg-accent"
            >
              {PAGE_SIZE_OPTIONS.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <section
        aria-label="Pinned current user rank summary"
        className="sticky top-2 z-20 rpg-card p-4 border-rpg-accent/60 bg-rpg-card/95 backdrop-blur-md shadow-lg shadow-black/40 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-rpg-accent">
            <Pin className="w-3.5 h-3.5" />
            <span>Your Pinned Rank</span>
          </div>
          {currentUserPage !== pagination.page && (
            <button
              type="button"
              disabled={isLoading}
              onClick={() => loadPage(currentUserPage)}
              className="text-[11px] font-medium px-2.5 py-1 rounded-lg bg-rpg-accent/15 text-rpg-accent border border-rpg-accent/40 hover:bg-rpg-accent/25 transition-colors disabled:opacity-50"
            >
              Jump to Page {currentUserPage}
            </button>
          )}
        </div>

        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className={clsx(
                "px-2.5 py-1 rounded-lg text-xs font-bold border shrink-0",
                getRankBadgeClass(currentUser.rank)
              )}
            >
              #{currentUser.rank}
            </span>
            <PlayerAvatar
              avatarUrl={currentUser.avatarUrl}
              name={currentUser.username}
              size="sm"
              accentColor="#7c3aed"
            />
            <div className="min-w-0">
              <p className="text-sm font-bold truncate">{currentUser.username}</p>
              <p className="text-[11px] text-rpg-muted flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-rpg-accent" />
                <span>Level {currentUser.level}</span>
              </p>
            </div>
          </div>

          <div className="text-right shrink-0">
            <p className="text-sm font-bold text-rpg-gold">
              {currentUser.totalXP.toLocaleString()} XP
            </p>
            <p className="text-[11px] text-rpg-muted flex items-center justify-end gap-2">
              <span className="inline-flex items-center gap-0.5 text-rpg-emerald">
                <Flame className="w-3 h-3" />
                {currentUser.currentStreak}d
              </span>
              <span className="inline-flex items-center gap-0.5">
                <Award className="w-3 h-3 text-rpg-sky" />
                {currentUser.longestStreak}d best
              </span>
            </p>
          </div>
        </div>
      </section>

      {errorMessage && (
        <div className="rpg-card p-3 border-rpg-rose/40 text-xs text-rpg-rose">
          {errorMessage}
        </div>
      )}

      <div
        className={clsx(
          "rpg-card overflow-hidden transition-opacity",
          isLoading && "opacity-60 pointer-events-none"
        )}
      >
        <div className="px-4 py-2.5 border-b border-rpg-border bg-rpg-surface/60 grid grid-cols-[3rem_1fr_auto] gap-2 text-[10px] font-semibold uppercase tracking-wider text-rpg-muted">
          <span>Rank</span>
          <span>Player</span>
          <span className="text-right">XP &amp; Streaks</span>
        </div>

        {entries.length === 0 ? (
          <div className="p-6 text-center text-sm text-rpg-muted">
            No adventurers found yet.
          </div>
        ) : (
          <div className="divide-y divide-rpg-border">
            {entries.map((entry: LeaderboardEntry) => (
              <div
                key={entry.userId}
                className={clsx(
                  "px-4 py-3 grid grid-cols-[3rem_1fr_auto] items-center gap-2 transition-colors",
                  entry.isCurrentUser && "bg-rpg-accent/10"
                )}
              >
                <div>
                  <span
                    className={clsx(
                      "inline-flex items-center justify-center min-w-[2.4rem] px-2 py-1 rounded-lg text-xs font-bold border",
                      getRankBadgeClass(entry.rank)
                    )}
                  >
                    #{entry.rank}
                  </span>
                </div>

                <div className="flex items-center gap-2.5 min-w-0">
                  <PlayerAvatar
                    avatarUrl={entry.avatarUrl}
                    name={entry.username}
                    size="sm"
                    accentColor={entry.isCurrentUser ? "#7c3aed" : undefined}
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-semibold truncate">
                        {entry.username}
                      </span>
                      {entry.isCurrentUser && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-rpg-accent/20 text-rpg-accent border border-rpg-accent/40 shrink-0">
                          You
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-rpg-muted flex items-center gap-1.5 mt-0.5">
                      <span className="text-rpg-text/90 font-medium">
                        Lv. {entry.level}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0 space-y-0.5">
                  <p className="text-xs font-bold text-rpg-gold flex items-center justify-end gap-1">
                    <Zap className="w-3.5 h-3.5" />
                    <span>{entry.totalXP.toLocaleString()} XP</span>
                  </p>
                  <div className="flex items-center justify-end gap-2.5 text-[11px] text-rpg-muted">
                    <span
                      title="Current streak"
                      className="inline-flex items-center gap-0.5 text-rpg-emerald font-medium"
                    >
                      <Flame className="w-3 h-3" />
                      {entry.currentStreak}d
                    </span>
                    <span
                      title="Longest streak"
                      className="inline-flex items-center gap-0.5"
                    >
                      <Award className="w-3 h-3 text-rpg-sky" />
                      {entry.longestStreak}d
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="rpg-card p-3.5 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-rpg-muted text-center sm:text-left">
          Showing {startRank}–{endRank} of {pagination.totalUsers} · Page{" "}
          {pagination.page} of {pagination.totalPages}
        </p>

        <div className="flex items-center justify-center gap-1.5">
          <button
            type="button"
            disabled={!pagination.hasPreviousPage || isLoading}
            onClick={() => loadPage(pagination.page - 1)}
            aria-label="Previous page"
            className="rpg-btn-ghost px-2.5 py-1.5 text-xs flex items-center gap-1 disabled:opacity-40"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Prev</span>
          </button>

          {visiblePages.map((pageNum) => (
            <button
              key={pageNum}
              type="button"
              disabled={isLoading}
              onClick={() => loadPage(pageNum)}
              className={clsx(
                "min-w-[2rem] py-1.5 px-2 rounded-lg text-xs font-medium border transition-colors",
                pageNum === pagination.page
                  ? "border-rpg-accent bg-rpg-accent/15 text-rpg-accent"
                  : "border-rpg-border text-rpg-muted hover:text-rpg-text"
              )}
            >
              {pageNum}
            </button>
          ))}

          <button
            type="button"
            disabled={!pagination.hasNextPage || isLoading}
            onClick={() => loadPage(pagination.page + 1)}
            aria-label="Next page"
            className="rpg-btn-ghost px-2.5 py-1.5 text-xs flex items-center gap-1 disabled:opacity-40"
          >
            <span>Next</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
