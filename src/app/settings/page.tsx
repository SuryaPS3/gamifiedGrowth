import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import { db } from "@/db/client";
import {
  attributes,
  notificationPreferences,
  pushSubscriptions,
  specializations,
  tasks,
  userCategorizationRules,
} from "@/db/schema";
import { and, count, desc, eq, isNull } from "drizzle-orm";
import { isEmailConfigured } from "@/lib/notifications";
import { BottomNav } from "@/components/ui/BottomNav";
import { SettingsView } from "@/components/settings/SettingsView";

export default async function SettingsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const [allAttrs, allSpecs, activeTasks, rules, [notifPref], [subCount]] =
    await Promise.all([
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
      db
        .select()
        .from(notificationPreferences)
        .where(eq(notificationPreferences.userId, user.id))
        .limit(1),
      db
        .select({ total: count() })
        .from(pushSubscriptions)
        .where(eq(pushSubscriptions.userId, user.id)),
    ]);

  return (
    <main className="min-h-dvh bg-rpg-bg pb-24 max-w-lg mx-auto">
      <div className="px-4 pt-6 space-y-4">
        <SettingsView
          email={user.email}
          timezone={user.timezone}
          restShieldsPerWeek={user.restShieldsPerWeek}
          attributes={allAttrs}
          specializations={allSpecs}
          tasks={activeTasks}
          rules={rules}
          notificationPref={{
            pushEnabled: notifPref?.pushEnabled ?? false,
            emailEnabled: notifPref?.emailEnabled ?? false,
            reminderHour: notifPref?.reminderHour ?? 20,
            deviceCount: Number(subCount?.total ?? 0),
          }}
          vapidPublicKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ""}
          emailConfigured={isEmailConfigured()}
        />
      </div>
      <BottomNav />
    </main>
  );
}
