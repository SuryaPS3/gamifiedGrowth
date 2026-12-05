import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "crypto";
import { db } from "@/db/client";
import {
  notificationPreferences,
  restDays,
  taskLogs,
  tasks,
  users,
} from "@/db/schema";
import { getHourInTimezone, getTodayInTimezone } from "@/lib/dates";
import {
  buildReminderCopy,
  isEmailConfigured,
  isVapidConfigured,
  sendEmailNotification,
  sendPushToUser,
} from "@/lib/notifications";
import { and, eq, isNull, or } from "drizzle-orm";

function isAuthorizedCron(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const header = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  if (header.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(header), Buffer.from(expected));
}

async function handleCron(request: NextRequest) {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const hourlyMode = request.nextUrl.searchParams.get("mode") === "hourly";
  const now = new Date();

  const subscribers = await db
    .select({
      user: users,
      pref: notificationPreferences,
    })
    .from(notificationPreferences)
    .innerJoin(users, eq(notificationPreferences.userId, users.id))
    .where(
      or(
        eq(notificationPreferences.pushEnabled, true),
        eq(notificationPreferences.emailEnabled, true)
      )
    );

  const summary = {
    checked: subscribers.length,
    pushSent: 0,
    emailSent: 0,
    skippedCompletedOrRest: 0,
    skippedAlreadyRemindedOrWindow: 0,
  };

  for (const { user, pref } of subscribers) {
    const today = getTodayInTimezone(user.timezone, now);
    const localHour = getHourInTimezone(user.timezone, now);

    // Prevent duplicate reminders on the same local day
    if (pref.lastRemindedDate === today) {
      summary.skippedAlreadyRemindedOrWindow++;
      continue;
    }

    // In hourly mode (Vercel Pro or external hourly cron), wait until user's local reminderHour
    if (hourlyMode && localHour < pref.reminderHour) {
      summary.skippedAlreadyRemindedOrWindow++;
      continue;
    }

    // Skip if user used a Rest Shield today
    const [restToday] = await db
      .select({ id: restDays.id })
      .from(restDays)
      .where(and(eq(restDays.userId, user.id), eq(restDays.restDate, today)))
      .limit(1);

    if (restToday) {
      await db
        .update(notificationPreferences)
        .set({ lastRemindedDate: today, updatedAt: new Date() })
        .where(eq(notificationPreferences.userId, user.id));
      summary.skippedCompletedOrRest++;
      continue;
    }

    // Check uncompleted positive daily quests for today
    const [dailyTasks, todayLogs] = await Promise.all([
      db
        .select()
        .from(tasks)
        .where(
          and(
            eq(tasks.userId, user.id),
            eq(tasks.isDebuff, false),
            eq(tasks.frequency, "daily"),
            isNull(tasks.archivedAt)
          )
        ),
      db
        .select({ taskId: taskLogs.taskId })
        .from(taskLogs)
        .where(
          and(
            eq(taskLogs.userId, user.id),
            eq(taskLogs.periodKey, today),
            isNull(taskLogs.voidedAt)
          )
        ),
    ]);

    const completedSet = new Set(todayLogs.map((l) => l.taskId));
    const pendingTasks = dailyTasks.filter((t) => !completedSet.has(t.id));

    if (pendingTasks.length === 0) {
      await db
        .update(notificationPreferences)
        .set({ lastRemindedDate: today, updatedAt: new Date() })
        .where(eq(notificationPreferences.userId, user.id));
      summary.skippedCompletedOrRest++;
      continue;
    }

    const copy = buildReminderCopy(pendingTasks);
    let deliveredAny = false;

    if (pref.pushEnabled && isVapidConfigured()) {
      const pushRes = await sendPushToUser(user.id, {
        title: copy.title,
        body: copy.body,
        url: "/dashboard",
        tag: `daily-reminder-${today}`,
      });
      if (pushRes.sent > 0) {
        summary.pushSent += pushRes.sent;
        deliveredAny = true;
      }
    }

    if (pref.emailEnabled && isEmailConfigured()) {
      const emailRes = await sendEmailNotification({
        to: user.email,
        subject: copy.title,
        html: copy.html,
        text: copy.text,
      });
      if (emailRes.ok) {
        summary.emailSent++;
        deliveredAny = true;
      }
    }

    if (deliveredAny) {
      await db
        .update(notificationPreferences)
        .set({ lastRemindedDate: today, updatedAt: new Date() })
        .where(eq(notificationPreferences.userId, user.id));
    }
  }

  return NextResponse.json({ ok: true, ...summary });
}

export async function GET(request: NextRequest) {
  return handleCron(request);
}

export async function POST(request: NextRequest) {
  return handleCron(request);
}
