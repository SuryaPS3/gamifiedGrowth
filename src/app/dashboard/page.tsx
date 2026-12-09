import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import { getDashboardData } from "@/lib/dashboard.data";
import { PlayerCard } from "@/components/dashboard/PlayerCard";
import { DailyChecklist } from "@/components/dashboard/DailyChecklist";
import { QuickAddBar } from "@/components/dashboard/QuickAddBar";
import { BottomNav } from "@/components/ui/BottomNav";

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const data = await getDashboardData(user);
  const totalUnlockedBadges = data.allBadges.filter((b) => b.isUnlocked).length;

  return (
    <main className="min-h-dvh bg-rpg-bg pb-24 max-w-lg mx-auto">
      {/* Top: Player Card */}
      <section className="px-4 pt-6 pb-4">
        <PlayerCard
          overallLevel={data.overallLevel}
          overallXp={data.overallXp}
          attributes={data.attributes}
          recentBadges={data.recentBadges}
          totalUnlockedBadges={totalUnlockedBadges}
          consistency7Day={data.consistency7Day}
          restShieldsUsed={data.restShieldsUsedThisWeek}
          restShieldsMax={data.restShieldsMax}
          isRestDayToday={data.isRestDayToday}
          today={data.today}
          userName={data.user.username ?? data.user.email.split("@")[0]}
        />
      </section>

      {/* Quick Add Bar */}
      <section className="px-4 py-2">
        <QuickAddBar
          attributes={data.attributes}
          categorizationRules={data.categorizationRules}
          rulesVersion={data.rulesVersion}
        />
      </section>

      {/* Today's Checklist */}
      <section className="px-4 py-2">
        <DailyChecklist
          tasks={data.todaysTasks}
          attributes={data.attributes}
          today={data.today}
        />
      </section>

      {/* Bottom navigation */}
      <BottomNav />
    </main>
  );
}
