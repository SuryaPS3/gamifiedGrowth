/**
 * NOTIFICATION DELIVERY SERVICE — Routine RPG
 *
 * Handles:
 * 1. Phone / Desktop Web Push via VAPID (`web-push`) + auto-pruning stale 404/410 devices
 * 2. Email reminders via Resend REST API (zero extra package)
 */

import { setVapidDetails, sendNotification } from "web-push";
import { db } from "@/db/client";
import { pushSubscriptions } from "@/db/schema";
import { and, eq } from "drizzle-orm";

export {
  isVapidConfigured,
  isEmailConfigured,
  buildReminderCopy,
} from "./notification-copy";

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}

function configureVapid() {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT || "mailto:notifications@routinerpg.app";

  if (!publicKey || !privateKey) {
    throw new Error(
      "VAPID keys are not configured. Run `npm run generate:vapid` and set NEXT_PUBLIC_VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY."
    );
  }
  setVapidDetails(subject, publicKey, privateKey);
}

/**
 * Send a Web Push notification to all registered devices for a user.
 * Automatically deletes expired/unsubscribed endpoints (HTTP 404 or 410).
 */
export async function sendPushToUser(
  userId: string,
  payload: PushPayload
): Promise<{ sent: number; failed: number; removed: number }> {
  configureVapid();

  const subs = await db
    .select()
    .from(pushSubscriptions)
    .where(eq(pushSubscriptions.userId, userId));

  let sent = 0;
  let failed = 0;
  let removed = 0;

  for (const sub of subs) {
    try {
      await sendNotification(
        {
          endpoint: sub.endpoint,
          keys: { p256dh: sub.p256dh, auth: sub.auth },
        },
        JSON.stringify({
          url: "/dashboard",
          tag: "routine-rpg-reminder",
          ...payload,
        })
      );
      sent++;
    } catch (err: unknown) {
      const statusCode =
        typeof err === "object" && err !== null && "statusCode" in err
          ? Number((err as { statusCode: unknown }).statusCode)
          : 0;

      if (statusCode === 404 || statusCode === 410) {
        await db
          .delete(pushSubscriptions)
          .where(
            and(
              eq(pushSubscriptions.id, sub.id),
              eq(pushSubscriptions.userId, userId)
            )
          );
        removed++;
      } else {
        failed++;
        console.error("[sendPushToUser]", err);
      }
    }
  }

  return { sent, failed, removed };
}

/** Send a reminder or test email using Resend's HTTP API */
export async function sendEmailNotification(params: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<{ ok: boolean; error?: string }> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    return {
      ok: false,
      error: "RESEND_API_KEY is not configured in environment variables.",
    };
  }

  const from = process.env.RESEND_FROM_EMAIL || "Routine RPG <onboarding@resend.dev>";

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [params.to],
      subject: params.subject,
      html: params.html,
      text: params.text,
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    console.error("[sendEmailNotification]", res.status, body);
    return {
      ok: false,
      error: `Email provider error (${res.status}). Check RESEND_API_KEY and sender domain.`,
    };
  }

  return { ok: true };
}
