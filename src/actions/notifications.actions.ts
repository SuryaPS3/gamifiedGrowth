"use server";

/**
 * NOTIFICATION SERVER ACTIONS — Routine RPG
 *
 * Manages per-user push/email preferences, device push subscriptions,
 * and instant test notifications from /settings.
 */

import { revalidatePath } from "next/cache";
import { db } from "@/db/client";
import { notificationPreferences, pushSubscriptions } from "@/db/schema";
import { requireUser } from "@/lib/session";
import {
  NotificationPreferencesSchema,
  PushSubscriptionSchema,
} from "@/lib/validators";
import {
  isEmailConfigured,
  isVapidConfigured,
  sendEmailNotification,
  sendPushToUser,
} from "@/lib/notifications";
import { and, eq } from "drizzle-orm";

type ActionResult<T = void> =
  | { success: true; data?: T }
  | { success: false; error: string };

export async function saveNotificationPreferencesAction(
  input: unknown
): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = NotificationPreferencesSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.errors[0].message };
  }

  const { pushEnabled, emailEnabled, reminderHour } = parsed.data;

  await db
    .insert(notificationPreferences)
    .values({
      userId: user.id,
      pushEnabled,
      emailEnabled,
      reminderHour,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: notificationPreferences.userId,
      set: {
        pushEnabled,
        emailEnabled,
        reminderHour,
        updatedAt: new Date(),
      },
    });

  revalidatePath("/settings");
  return { success: true };
}

export async function savePushSubscriptionAction(
  input: unknown
): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = PushSubscriptionSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.errors[0].message };
  }

  const { endpoint, keys, userAgent } = parsed.data;

  await db
    .insert(pushSubscriptions)
    .values({
      userId: user.id,
      endpoint,
      p256dh: keys.p256dh,
      auth: keys.auth,
      userAgent: userAgent ?? null,
    })
    .onConflictDoUpdate({
      target: [pushSubscriptions.userId, pushSubscriptions.endpoint],
      set: {
        p256dh: keys.p256dh,
        auth: keys.auth,
        userAgent: userAgent ?? null,
      },
    });

  // Automatically enable push preference when user subscribes a device
  await db
    .insert(notificationPreferences)
    .values({
      userId: user.id,
      pushEnabled: true,
      emailEnabled: false,
      reminderHour: 20,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: notificationPreferences.userId,
      set: {
        pushEnabled: true,
        updatedAt: new Date(),
      },
    });

  revalidatePath("/settings");
  return { success: true };
}

export async function removePushSubscriptionAction(
  endpoint: string
): Promise<ActionResult> {
  const user = await requireUser();
  if (!endpoint) return { success: false, error: "Endpoint required." };

  await db
    .delete(pushSubscriptions)
    .where(
      and(
        eq(pushSubscriptions.userId, user.id),
        eq(pushSubscriptions.endpoint, endpoint)
      )
    );

  revalidatePath("/settings");
  return { success: true };
}

export async function sendTestNotificationAction(
  channel: "push" | "email"
): Promise<ActionResult<{ message: string }>> {
  const user = await requireUser();

  if (channel === "push") {
    if (!isVapidConfigured()) {
      return {
        success: false,
        error:
          "VAPID keys are missing. Run `npm run generate:vapid` and add them to env.",
      };
    }

    const res = await sendPushToUser(user.id, {
      title: "⚡ Routine RPG — Push Active!",
      body: "Your phone notifications are wired up and ready for daily quests.",
      url: "/dashboard",
      tag: "routine-rpg-test",
    });

    if (res.sent === 0) {
      return {
        success: false,
        error:
          res.removed > 0
            ? "Saved subscription expired and was removed. Re-enable push on this device."
            : "No active push devices found. Tap 'Enable on This Device' first.",
      };
    }

    revalidatePath("/settings");
    return {
      success: true,
      data: { message: `Test push sent to ${res.sent} device(s)!` },
    };
  }

  // Email test
  if (!isEmailConfigured()) {
    return {
      success: false,
      error: "RESEND_API_KEY is not configured in environment variables.",
    };
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const emailRes = await sendEmailNotification({
    to: user.email,
    subject: "⚡ Routine RPG — Email Reminders Connected",
    html: `<div style="font-family:Inter,system-ui,sans-serif;background:#0a0b0f;color:#e2e8f0;padding:24px;border-radius:12px;max-width:480px;">
      <h2 style="margin:0 0 8px;color:#f59e0b;">⚡ Email Reminders Connected</h2>
      <p style="margin:0 0 16px;color:#94a3b8;font-size:14px;">Your Routine RPG email reminders are active for <strong>${user.email}</strong>.</p>
      <a href="${appUrl}/dashboard" style="display:inline-block;background:#7c3aed;color:#fff;text-decoration:none;padding:10px 18px;border-radius:10px;font-weight:600;font-size:14px;">Open Dashboard →</a>
    </div>`,
    text: `Routine RPG email reminders are active for ${user.email}. Open ${appUrl}/dashboard`,
  });

  if (!emailRes.ok) {
    return {
      success: false,
      error: emailRes.error ?? "Failed to send test email.",
    };
  }

  return {
    success: true,
    data: { message: `Test email sent to ${user.email}!` },
  };
}
