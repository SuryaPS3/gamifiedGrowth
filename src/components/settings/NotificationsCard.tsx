"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  saveNotificationPreferencesAction,
  savePushSubscriptionAction,
  removePushSubscriptionAction,
  sendTestNotificationAction,
} from "@/actions/notifications.actions";
import {
  isPushSupported,
  isIosNonStandalone,
  subscribeBrowserToPush,
  getCurrentPushEndpoint,
  unsubscribeBrowserFromPush,
} from "@/lib/push-client";
import { Bell, Mail, Smartphone, Send } from "lucide-react";
import { clsx } from "clsx";

interface NotificationsCardProps {
  email: string;
  timezone: string;
  initialPushEnabled: boolean;
  initialEmailEnabled: boolean;
  initialReminderHour: number;
  deviceCount: number;
  vapidPublicKey: string;
  emailConfigured: boolean;
}

function formatHourLabel(hour: number): string {
  const period = hour >= 12 ? "PM" : "AM";
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}:00 ${period}`;
}

export function NotificationsCard({
  email,
  timezone,
  initialPushEnabled,
  initialEmailEnabled,
  initialReminderHour,
  deviceCount,
  vapidPublicKey,
  emailConfigured,
}: NotificationsCardProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [pushEnabled, setPushEnabled] = useState(initialPushEnabled);
  const [emailEnabled, setEmailEnabled] = useState(initialEmailEnabled);
  const [reminderHour, setReminderHour] = useState(initialReminderHour);
  const [thisDeviceSubscribed, setThisDeviceSubscribed] = useState(false);
  const [pushSupported, setPushSupported] = useState(false);
  const [iosNeedsInstall, setIosNeedsInstall] = useState(false);

  useEffect(() => {
    setPushSupported(isPushSupported());
    setIosNeedsInstall(isIosNonStandalone());
    getCurrentPushEndpoint()
      .then((ep) => setThisDeviceSubscribed(Boolean(ep)))
      .catch(() => setThisDeviceSubscribed(false));
  }, []);

  function persistPrefs(nextPush: boolean, nextEmail: boolean, nextHour: number) {
    startTransition(async () => {
      const res = await saveNotificationPreferencesAction({
        pushEnabled: nextPush,
        emailEnabled: nextEmail,
        reminderHour: nextHour,
      });
      if (res.success) {
        toast.success("Notification preferences saved.");
        router.refresh();
      } else {
        toast.error(res.error ?? "Could not save preferences.");
      }
    });
  }

  async function handleEnableDevicePush() {
    if (!vapidPublicKey) {
      toast.error(
        "VAPID keys missing. Run `npm run generate:vapid` and set NEXT_PUBLIC_VAPID_PUBLIC_KEY + VAPID_PRIVATE_KEY."
      );
      return;
    }

    startTransition(async () => {
      try {
        const sub = await subscribeBrowserToPush(vapidPublicKey);
        const res = await savePushSubscriptionAction(sub);
        if (res.success) {
          setThisDeviceSubscribed(true);
          setPushEnabled(true);
          toast.success("Phone/browser push notifications enabled!");
          router.refresh();
        } else {
          toast.error(res.error ?? "Failed to save push subscription.");
        }
      } catch (err: unknown) {
        toast.error(err instanceof Error ? err.message : "Could not enable push.");
      }
    });
  }

  async function handleDisableDevicePush() {
    startTransition(async () => {
      try {
        const endpoint = await unsubscribeBrowserFromPush();
        if (endpoint) {
          await removePushSubscriptionAction(endpoint);
        }
        setThisDeviceSubscribed(false);
        toast.success("Push disabled on this device.");
        router.refresh();
      } catch (err: unknown) {
        toast.error(err instanceof Error ? err.message : "Could not disable push.");
      }
    });
  }

  function handleSendTest(channel: "push" | "email") {
    startTransition(async () => {
      const res = await sendTestNotificationAction(channel);
      if (res.success) {
        toast.success(res.data?.message ?? "Test notification sent!");
      } else {
        toast.error(res.error ?? "Could not send test notification.");
      }
    });
  }

  return (
    <div className="rpg-card p-5 space-y-4">
      <div className="flex items-center gap-2">
        <Bell className="w-4 h-4 text-rpg-gold" />
        <div>
          <h2 className="font-semibold text-sm">Reminders (Phone &amp; Email)</h2>
          <p className="text-xs text-rpg-muted">
            Get nudged when you still have daily quests left ({timezone}).
          </p>
        </div>
      </div>

      {/* iOS Home Screen hint */}
      {iosNeedsInstall && (
        <div className="bg-amber-950/30 border border-amber-700/40 rounded-xl p-3 text-xs text-amber-200">
          On iPhone/iPad, install Routine RPG to your Home Screen first (Share → Add to Home Screen), then open it from the icon to enable phone push.
        </div>
      )}

      {/* Phone / Browser Web Push */}
      <div className="bg-rpg-surface border border-rpg-border rounded-xl p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-rpg-accent" />
            <div>
              <p className="text-xs font-semibold">Phone / Browser Push</p>
              <p className="text-[11px] text-rpg-muted">
                {deviceCount} device{deviceCount === 1 ? "" : "s"} registered
                {thisDeviceSubscribed ? " · This device active" : ""}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isPending}
            onClick={() => {
              const next = !pushEnabled;
              setPushEnabled(next);
              persistPrefs(next, emailEnabled, reminderHour);
            }}
            className={clsx(
              "px-3 py-1 rounded-full text-xs font-semibold border transition-colors",
              pushEnabled
                ? "border-rpg-emerald bg-rpg-emerald/15 text-rpg-emerald"
                : "border-rpg-border text-rpg-muted"
            )}
          >
            {pushEnabled ? "On" : "Off"}
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {!thisDeviceSubscribed ? (
            <button
              type="button"
              disabled={isPending || !pushSupported}
              onClick={handleEnableDevicePush}
              className="bg-rpg-accent hover:bg-violet-500 text-white text-xs font-semibold
                         px-3 py-1.5 rounded-lg disabled:opacity-50"
            >
              {pushSupported ? "Enable on This Device" : "Push Not Supported"}
            </button>
          ) : (
            <button
              type="button"
              disabled={isPending}
              onClick={handleDisableDevicePush}
              className="rpg-btn-ghost px-3 py-1.5 text-xs"
            >
              Disable This Device
            </button>
          )}

          <button
            type="button"
            disabled={isPending || deviceCount === 0}
            onClick={() => handleSendTest("push")}
            className="rpg-btn-ghost flex items-center gap-1 px-3 py-1.5 text-xs disabled:opacity-40"
          >
            <Send className="w-3 h-3" />
            <span>Test Push</span>
          </button>
        </div>
      </div>

      {/* Email Reminders */}
      <div className="bg-rpg-surface border border-rpg-border rounded-xl p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Mail className="w-4 h-4 text-rpg-sky flex-shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-semibold">Email Reminders</p>
              <p className="text-[11px] text-rpg-muted truncate">
                Sent to {email}
                {!emailConfigured ? " (requires RESEND_API_KEY)" : ""}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isPending}
            onClick={() => {
              const next = !emailEnabled;
              setEmailEnabled(next);
              persistPrefs(pushEnabled, next, reminderHour);
            }}
            className={clsx(
              "px-3 py-1 rounded-full text-xs font-semibold border transition-colors",
              emailEnabled
                ? "border-rpg-sky bg-rpg-sky/15 text-rpg-sky"
                : "border-rpg-border text-rpg-muted"
            )}
          >
            {emailEnabled ? "On" : "Off"}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={isPending}
            onClick={() => handleSendTest("email")}
            className="rpg-btn-ghost flex items-center gap-1 px-3 py-1.5 text-xs"
          >
            <Send className="w-3 h-3" />
            <span>Test Email</span>
          </button>
        </div>
      </div>

      {/* Reminder Time */}
      <div className="space-y-1.5">
        <label className="text-xs text-rpg-muted block">
          Preferred reminder hour ({timezone})
        </label>
        <select
          value={reminderHour}
          disabled={isPending}
          onChange={(e) => {
            const nextHour = Number(e.target.value);
            setReminderHour(nextHour);
            persistPrefs(pushEnabled, emailEnabled, nextHour);
          }}
          className="w-full bg-rpg-surface border border-rpg-border rounded-xl px-3 py-2
                     text-xs text-rpg-text focus:outline-none focus:border-rpg-accent"
        >
          {Array.from({ length: 17 }, (_, i) => i + 6).map((h) => (
            <option key={h} value={h}>
              {formatHourLabel(h)}
            </option>
          ))}
        </select>
        <p className="text-[11px] text-rpg-muted">
          Vercel Hobby runs the daily reminder cron at 8:00 PM IST (14:30 UTC). For custom hourly delivery, ping{" "}
          <code>/api/cron/reminders?mode=hourly</code> with <code>CRON_SECRET</code>.
        </p>
      </div>
    </div>
  );
}
