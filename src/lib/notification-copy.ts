/**
 * PURE NOTIFICATION HELPERS — Routine RPG
 *
 * Pure formatting and config checks with zero DB imports so they can be
 * unit-tested without DATABASE_URL and safely imported anywhere on the server.
 */

export function isVapidConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY
  );
}

export function isEmailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY);
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Build RPG-flavored reminder message from remaining daily quests */
export function buildReminderCopy(
  pendingTasks: Array<{ title: string; xpValue: number }>
): { title: string; body: string; html: string; text: string } {
  const count = pendingTasks.length;
  const totalXp = pendingTasks.reduce((sum, t) => sum + Math.max(0, t.xpValue), 0);
  const previewNames = pendingTasks
    .slice(0, 3)
    .map((t) => t.title)
    .join(", ");
  const extra = count > 3 ? ` + ${count - 3} more` : "";

  const title = `⚡ ${count} quest${count === 1 ? "" : "s"} left today (+${totalXp} XP)`;
  const body = `${previewNames}${extra}. Keep your streak alive!`;

  const listItems = pendingTasks
    .slice(0, 6)
    .map(
      (t) =>
        `<li style="margin:6px 0;"><strong>${escapeHtml(t.title)}</strong> <span style="color:#a78bfa;">(+${t.xpValue} XP)</span></li>`
    )
    .join("");

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

  const html = `
    <div style="font-family:Inter,system-ui,sans-serif;background:#0a0b0f;color:#e2e8f0;padding:24px;border-radius:12px;max-width:480px;">
      <h2 style="margin:0 0 8px;color:#f59e0b;">⚡ Routine RPG Daily Check-In</h2>
      <p style="margin:0 0 16px;color:#94a3b8;font-size:14px;">
        You still have <strong>${count}</strong> quest${count === 1 ? "" : "s"} remaining today worth <strong>+${totalXp} base XP</strong>:
      </p>
      <ul style="padding-left:18px;margin:0 0 20px;font-size:14px;">${listItems}</ul>
      <a href="${escapeHtml(appUrl)}/dashboard" style="display:inline-block;background:#7c3aed;color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:10px;font-weight:600;font-size:14px;">
        Open Today's Quests →
      </a>
    </div>
  `.trim();

  const text = `${title}\n\nRemaining quests: ${previewNames}${extra}\nOpen dashboard: ${appUrl}/dashboard`;

  return { title, body, html, text };
}
