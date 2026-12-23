import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import { db } from "@/db/client";
import {
  attributes,
  specializations,
  tasks,
  userCategorizationRules,
} from "@/db/schema";
import { and, desc, eq, isNull } from "drizzle-orm";
import { BottomNav } from "@/components/ui/BottomNav";
import { SettingsView } from "@/components/settings/SettingsView";

export default async function SettingsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const [allAttrs, allSpecs, activeTasks, rules] = await Promise.all([
    db
      .select()
      .from(attributes)
      .where(and(eq(attributes.userId, user.id), eq(attributes.isArchived, false)))
      .orderBy(attributes.sortOrder),
    db
      .select()
      .from(specializations)
      .where(
        and(eq(specializations.userId, user.id), eq(specializations.isArchived, false))
      ),
    db
      .select()
      .from(tasks)
      .where(and(eq(tasks.userId, user.id), isNull(tasks.archivedAt)))
      .orderBy(desc(tasks.createdAt)),
    db
      .select()
      .from(userCategorizationRules)
      .where(eq(userCategorizationRules.userId, user.id))
      .orderBy(desc(userCategorizationRules.updatedAt)),
  ]);

  const filteredAttrs = allAttrs.filter((a) => a.systemKey !== "discipline");

  return (
    <main className="min-h-dvh bg-rpg-bg pb-24 max-w-lg mx-auto">
      <div className="px-4 pt-6 space-y-4">
        <SettingsView
          email={user.email}
          username={user.username ?? null}
          avatarUrl={user.avatarUrl ?? null}
          timezone={user.timezone}
          restShieldsPerWeek={user.restShieldsPerWeek}
          attributes={filteredAttrs}
          specializations={allSpecs}
          tasks={activeTasks}
          rules={rules}
        />
      </div>
      <BottomNav />
    </main>
  );
}
