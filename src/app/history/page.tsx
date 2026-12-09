import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import { getHistoryData } from "@/lib/history.data";
import { HistoryView } from "@/components/history/HistoryView";
import { BottomNav } from "@/components/ui/BottomNav";

interface HistoryPageProps {
  searchParams: Promise<{ days?: string; from?: string; to?: string }>;
}

export default async function HistoryPage({ searchParams }: HistoryPageProps) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const params = await searchParams;
  const data = await getHistoryData(user, {
    days: params.days,
    from: params.from,
    to: params.to,
  });

  return (
    <main className="min-h-dvh bg-rpg-bg pb-24 max-w-lg mx-auto">
      <div className="px-4 pt-6 space-y-4">
        <HistoryView data={data} />
      </div>
      <BottomNav />
    </main>
  );
}
