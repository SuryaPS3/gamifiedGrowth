import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/session";
import { db } from "@/db/client";
import { badges, userBadges, taskLogs } from "@/db/schema";
import { calculateLevel } from "@/lib/leveling.engine";
import { and, eq, isNull, sum } from "drizzle-orm";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [allBadgesRaw, unlockedRaw, overallXpResult] = await Promise.all([
    db
      .select()
      .from(badges)
      .where(eq(badges.isActive, true))
      .orderBy(badges.triggerLevel),
    db
      .select()
      .from(userBadges)
      .where(eq(userBadges.userId, user.id)),
    db
      .select({ total: sum(taskLogs.xpAwarded) })
      .from(taskLogs)
      .where(and(eq(taskLogs.userId, user.id), isNull(taskLogs.voidedAt))),
  ]);

  const unlockedMap = new Map(unlockedRaw.map((ub) => [ub.badgeId, ub]));
  const overallXp = Number(overallXpResult[0]?.total ?? 0);
  const overallLevel = calculateLevel(overallXp, "overall");

  const result = allBadgesRaw.map((badge) => {
    const unlock = unlockedMap.get(badge.id);
    return {
      ...badge,
      isUnlocked: Boolean(unlock),
      status: unlock?.status ?? null,
      awardedAt: unlock?.awardedAt ?? null,
      metadata: unlock?.metadata ?? null,
    };
  });

  return NextResponse.json({
    overallLevel: overallLevel.level,
    maxLevel: overallLevel.maxLevel,
    unlockedCount: unlockedRaw.length,
    totalCount: result.length,
    badges: result,
  });
}
