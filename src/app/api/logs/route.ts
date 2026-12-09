import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/session";
import { db } from "@/db/client";
import { attributes, specializations, taskLogs, tasks } from "@/db/schema";
import { getLastNDays, getTodayInTimezone } from "@/lib/dates";
import { and, desc, eq, gte, isNull, lte } from "drizzle-orm";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const today = getTodayInTimezone(user.timezone);
  const defaultFrom = getLastNDays(30, user.timezone)[0];

  const rawFrom = request.nextUrl.searchParams.get("from");
  const rawTo = request.nextUrl.searchParams.get("to");
  const attributeId = request.nextUrl.searchParams.get("attributeId");

  const from = rawFrom && DATE_RE.test(rawFrom) ? rawFrom : defaultFrom;
  const to = rawTo && DATE_RE.test(rawTo) ? rawTo : today;

  const conditions = [
    eq(taskLogs.userId, user.id),
    isNull(taskLogs.voidedAt),
    gte(taskLogs.logDate, from),
    lte(taskLogs.logDate, to),
  ];

  if (attributeId) {
    conditions.push(eq(taskLogs.attributeId, attributeId));
  }

  const [logsRaw, userTasks, userAttrs, userSpecs] = await Promise.all([
    db
      .select()
      .from(taskLogs)
      .where(and(...conditions))
      .orderBy(desc(taskLogs.logDate), desc(taskLogs.loggedAt)),
    db.select().from(tasks).where(eq(tasks.userId, user.id)),
    db.select().from(attributes).where(eq(attributes.userId, user.id)),
    db.select().from(specializations).where(eq(specializations.userId, user.id)),
  ]);

  const taskMap = new Map(userTasks.map((t) => [t.id, t]));
  const attrMap = new Map(userAttrs.map((a) => [a.id, a]));
  const specMap = new Map(userSpecs.map((s) => [s.id, s]));

  const logs = logsRaw.map((log) => ({
    id: log.id,
    taskId: log.taskId,
    taskTitle: taskMap.get(log.taskId)?.title ?? "Archived Quest",
    attributeId: log.attributeId,
    attributeName: attrMap.get(log.attributeId)?.name ?? "Unknown",
    specializationName: log.specializationId
      ? specMap.get(log.specializationId)?.name ?? null
      : null,
    isDebuff: log.xpBase < 0,
    xpBase: log.xpBase,
    xpAwarded: log.xpAwarded,
    durationMin: log.durationMin,
    logDate: log.logDate,
    periodKey: log.periodKey,
    loggedAt: log.loggedAt,
  }));

  return NextResponse.json({
    from,
    to,
    count: logs.length,
    logs,
  });
}
