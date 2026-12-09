import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import { getLeaderboardData } from "@/lib/leaderboard.data";
import { LeaderboardView } from "@/components/leaderboard/LeaderboardView";
import { BottomNav } from "@/components/ui/BottomNav";

interface LeaderboardPageProps {
  searchParams: Promise<{ page?: string; pageSize?: string }>;
}

export default async function LeaderboardPage({
  searchParams,
}: LeaderboardPageProps) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const params = await searchParams;
  const data = await getLeaderboardData(user, {
    page: params.page,
    pageSize: params.pageSize,
  });

  return (
    <main className="min-h-dvh bg-rpg-bg pb-24 max-w-lg mx-auto">
      <div className="px-4 pt-6 space-y-4">
        <LeaderboardView initialData={data} />
      </div>
      <BottomNav />
    </main>
  );
}
