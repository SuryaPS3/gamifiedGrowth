import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import { getDashboardData } from "@/lib/dashboard.data";
import { DashboardHudClient } from "@/components/dashboard/DashboardHudClient";
import { BottomNav } from "@/components/ui/BottomNav";

interface DashboardPageProps {
  searchParams: Promise<{ tutorial?: string }>;
}

export default async function DashboardPage({ searchParams }: DashboardPageProps) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const params = await searchParams;
  const data = await getDashboardData(user);
  const totalUnlockedBadges = data.allBadges.filter((b) => b.isUnlocked).length;
  const nextMilestone = data.allBadges.find((b) => !b.isUnlocked) ?? null;

  return (
    <main className="min-h-dvh bg-rpg-bg pb-24 max-w-lg mx-auto">
      <DashboardHudClient
        overallLevel={data.overallLevel}
        overallXp={data.overallXp}
        todayXp={data.todayXp}
        disciplinedTaskCount={data.disciplinedTaskCount}
        attributes={data.attributes}
        todaysTasks={data.todaysTasks}
        recentBadges={data.recentBadges}
        nextMilestoneBadge={
          nextMilestone
            ? {
                name: nextMilestone.name,
                icon: nextMilestone.icon,
                triggerLevel: nextMilestone.triggerLevel,
              }
            : null
        }
        totalUnlockedBadges={totalUnlockedBadges}
        consistency7Day={data.consistency7Day}
        restShieldsUsed={data.restShieldsUsedThisWeek}
        restShieldsMax={data.restShieldsMax}
        isRestDayToday={data.isRestDayToday}
        today={data.today}
        userName={data.user.username ?? data.user.email.split("@")[0]}
        avatarUrl={data.user.avatarUrl ?? null}
        categorizationRules={data.categorizationRules}
        rulesVersion={data.rulesVersion}
        forceOpenTutorial={params.tutorial === "1"}
      />
      <BottomNav />
    </main>
  );
}
