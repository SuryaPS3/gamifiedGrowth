import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import { db } from "@/db/client";
import { badges, userBadges, taskLogs } from "@/db/schema";
import { calculateLevel } from "@/lib/leveling.engine";
import { and, eq, isNull, sum } from "drizzle-orm";
import { BottomNav } from "@/components/ui/BottomNav";
import { BadgeTrophyCase } from "@/components/badges/BadgeTrophyCase";

export default async function BadgesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const [allBadgesRaw, unlockedRaw, overallXpResult] = await Promise.all([
    db
      .select()
      .from(badges)
      .where(and(eq(badges.badgeType, "milestone"), eq(badges.isActive, true)))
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

  const badgeItems = allBadgesRaw.map((b) => {
    const unlock = unlockedMap.get(b.id);
    return {
      id: b.id,
      slug: b.slug,
      name: b.name,
      description: b.description,
      icon: b.icon,
      triggerLevel: b.triggerLevel ?? 0,
      isUnlocked: Boolean(unlock),
      awardedAt: unlock?.awardedAt ? unlock.awardedAt.toISOString() : null,
    };
  });

  return (
    <main className="min-h-dvh bg-rpg-bg pb-24 max-w-lg mx-auto">
      <div className="px-4 pt-6 space-y-4">
        <BadgeTrophyCase
          badges={badgeItems}
          currentLevel={overallLevel.level}
          maxLevel={overallLevel.maxLevel}
        />
      </div>
      <BottomNav />
    </main>
  );
}
