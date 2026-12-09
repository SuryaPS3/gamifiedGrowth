import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/session";
import { db } from "@/db/client";
import {
  attributes,
  specializations,
  tasks,
  taskLogs,
  restDays,
  userBadges,
  badges,
  userCategorizationRules,
} from "@/db/schema";
import { getTodayInTimezone } from "@/lib/dates";
import { desc, eq } from "drizzle-orm";

function escapeCsv(value: unknown): string {
  if (value === null || value === undefined) return "";
  const str = value instanceof Date ? value.toISOString() : String(value);
  // Protect CSV formula injection and properly quote commas/newlines
  const safe = /^[=+\-@]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const format = request.nextUrl.searchParams.get("format") === "csv" ? "csv" : "json";
  const today = getTodayInTimezone(user.timezone);

  const [
    userAttrs,
    userSpecs,
    userTasks,
    userLogs,
    userRestDays,
    unlockedBadges,
    userRules,
  ] = await Promise.all([
    db.select().from(attributes).where(eq(attributes.userId, user.id)),
    db.select().from(specializations).where(eq(specializations.userId, user.id)),
    db.select().from(tasks).where(eq(tasks.userId, user.id)),
    db
      .select()
      .from(taskLogs)
      .where(eq(taskLogs.userId, user.id))
      .orderBy(desc(taskLogs.loggedAt)),
    db.select().from(restDays).where(eq(restDays.userId, user.id)),
    db
      .select({
        slug: badges.slug,
        name: badges.name,
        badgeType: badges.badgeType,
        triggerLevel: badges.triggerLevel,
        status: userBadges.status,
        metadata: userBadges.metadata,
        awardedAt: userBadges.awardedAt,
      })
      .from(userBadges)
      .innerJoin(badges, eq(userBadges.badgeId, badges.id))
      .where(eq(userBadges.userId, user.id)),
    db
      .select()
      .from(userCategorizationRules)
      .where(eq(userCategorizationRules.userId, user.id)),
  ]);

  if (format === "csv") {
    const attrMap = new Map(userAttrs.map((a) => [a.id, a.name]));
    const specMap = new Map(userSpecs.map((s) => [s.id, s.name]));
    const taskMap = new Map(userTasks.map((t) => [t.id, t]));

    const header = [
      "log_id",
      "log_date",
      "period_key",
      "task_title",
      "attribute",
      "specialization",
      "is_debuff",
      "xp_base",
      "xp_awarded",
      "duration_min",
      "voided_at",
      "logged_at",
    ].join(",");

    const rows = userLogs.map((log) => {
      const task = taskMap.get(log.taskId);
      return [
        escapeCsv(log.id),
        escapeCsv(log.logDate),
        escapeCsv(log.periodKey),
        escapeCsv(task?.title ?? ""),
        escapeCsv(attrMap.get(log.attributeId) ?? ""),
        escapeCsv(log.specializationId ? specMap.get(log.specializationId) ?? "" : ""),
        escapeCsv(task?.isDebuff ?? log.xpBase < 0),
        escapeCsv(log.xpBase),
        escapeCsv(log.xpAwarded),
        escapeCsv(log.durationMin),
        escapeCsv(log.voidedAt),
        escapeCsv(log.loggedAt),
      ].join(",");
    });

    const csvBody = [header, ...rows].join("\n");
    return new NextResponse(csvBody, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="routine-rpg-logs-${today}.csv"`,
      },
    });
  }

  const payload = {
    exportedAt: new Date().toISOString(),
    schemaVersion: "0.7",
    profile: {
      id: user.id,
      email: user.email,
      username: user.username ?? null,
      timezone: user.timezone,
      restShieldsPerWeek: user.restShieldsPerWeek,
      createdAt: user.createdAt,
    },
    attributes: userAttrs,
    specializations: userSpecs,
    tasks: userTasks,
    taskLogs: userLogs,
    restDays: userRestDays,
    badges: unlockedBadges,
    categorizationRules: userRules,
  };

  return new NextResponse(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="routine-rpg-backup-${today}.json"`,
    },
  });
}
