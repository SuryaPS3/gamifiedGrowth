"use server";

/**
 * TASK SERVER ACTIONS — Routine RPG
 *
 * Create, update, archive tasks and manage categorization rules.
 * Server always re-normalizes the learned keyword (fix K3).
 * Server verifies attribute/specialization ownership (fix K5).
 */

import { revalidatePath } from "next/cache";
import { db } from "@/db/client";
import { tasks, taskLogs, attributes, specializations, userCategorizationRules } from "@/db/schema";
import { requireUser } from "@/lib/session";
import { CreateTaskSchema, UpsertCategorizationRuleSchema } from "@/lib/validators";
import { normalizeText } from "@/lib/categorizer";
import { clampManualXp, extractDurationMinutes } from "@/lib/xp.engine";
import { and, count, eq } from "drizzle-orm";
import { z } from "zod";

type ActionResult<T = void> =
  | { success: true; data: T }
  | { success: false; error: string };

/** Create a new habit or debuff task */
export async function createTaskAction(input: unknown): Promise<ActionResult<{ taskId: string }>> {
  const user = await requireUser();

  const parsed = CreateTaskSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.errors[0].message };
  }
  const {
    title,
    attributeId,
    specializationId,
    xpValue,
    durationMin,
    isDebuff,
    frequency,
    learnedKeyword,
    wasOverridden,
  } = parsed.data;

  // Verify attribute is owned by this user and not archived
  const [attr] = await db
    .select({ id: attributes.id, systemKey: attributes.systemKey })
    .from(attributes)
    .where(and(eq(attributes.id, attributeId), eq(attributes.userId, user.id), eq(attributes.isArchived, false)))
    .limit(1);

  if (!attr) {
    return { success: false, error: "Attribute not found or archived." };
  }

  // Verify specialization ownership if provided
  if (specializationId) {
    const [spec] = await db
      .select({ id: specializations.id })
      .from(specializations)
      .where(
        and(
          eq(specializations.id, specializationId),
          eq(specializations.userId, user.id),
          eq(specializations.attributeId, attributeId), // must belong to parent attr
          eq(specializations.isArchived, false)
        )
      )
      .limit(1);

    if (!spec) {
      return { success: false, error: "Specialization not found or archived." };
    }
  }

  // Enforce 1.1x Auto-XP cap on server (prevents tampering), and negate for debuffs
  const resolvedDuration = durationMin ?? extractDurationMinutes(title);
  const boundedXp = clampManualXp(xpValue, {
    durationMin: resolvedDuration,
    systemAttrKey: attr.systemKey,
    isDebuff,
  });
  const finalXpValue = isDebuff ? -boundedXp : boundedXp;

  const [newTask] = await db
    .insert(tasks)
    .values({
      userId: user.id,
      attributeId,
      specializationId: specializationId ?? null,
      title,
      xpValue: finalXpValue,
      durationMin: resolvedDuration,
      isDebuff,
      frequency,
    })
    .returning({ id: tasks.id });

  // Save personal rule if user overrode or manually tagged (fix K3)
  if (wasOverridden && learnedKeyword) {
    const normalizedKeyword = normalizeText(learnedKeyword).slice(0, 80);
    if (normalizedKeyword.length > 0) {
      await db
        .insert(userCategorizationRules)
        .values({
          userId: user.id,
          keyword: normalizedKeyword,
          attributeId,
          specializationId: specializationId ?? null,
          isDebuff,
          source: "learned",
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: [userCategorizationRules.userId, userCategorizationRules.keyword],
          set: {
            attributeId,
            specializationId: specializationId ?? null,
            isDebuff,
            updatedAt: new Date(),
          },
        });
    }
  }

  revalidatePath("/dashboard");
  revalidatePath("/settings");
  return { success: true, data: { taskId: newTask.id } };
}

/**
 * Delete a task without allowing modification:
 * - Hard-deletes the row when it has 0 task_logs
 * - Soft-archives when historical logs exist (ON DELETE RESTRICT preserves XP & history)
 */
export async function deleteTaskAction(
  taskId: string
): Promise<ActionResult<{ preservedHistory: boolean }>> {
  const user = await requireUser();

  const parsedId = z.string().uuid().safeParse(taskId);
  if (!parsedId.success) {
    return { success: false, error: "Invalid task ID." };
  }

  const [existingTask] = await db
    .select({ id: tasks.id })
    .from(tasks)
    .where(and(eq(tasks.id, parsedId.data), eq(tasks.userId, user.id)))
    .limit(1);

  if (!existingTask) {
    return { success: false, error: "Task not found." };
  }

  const [logCountRow] = await db
    .select({ total: count() })
    .from(taskLogs)
    .where(and(eq(taskLogs.taskId, parsedId.data), eq(taskLogs.userId, user.id)));

  const hasHistory = Number(logCountRow?.total ?? 0) > 0;

  if (hasHistory) {
    await db
      .update(tasks)
      .set({ archivedAt: new Date() })
      .where(and(eq(tasks.id, parsedId.data), eq(tasks.userId, user.id)));
  } else {
    await db
      .delete(tasks)
      .where(and(eq(tasks.id, parsedId.data), eq(tasks.userId, user.id)));
  }

  revalidatePath("/dashboard");
  revalidatePath("/settings");
  revalidatePath("/history");
  return { success: true, data: { preservedHistory: hasHistory } };
}

/** Archive helper preserved for backward compatibility */
export async function archiveTaskAction(taskId: string): Promise<ActionResult> {
  const res = await deleteTaskAction(taskId);
  if (!res.success) return res;
  return { success: true, data: undefined };
}

/** Manually upsert a categorization rule from Settings */
export async function upsertCategorizationRuleAction(
  input: unknown
): Promise<ActionResult> {
  const user = await requireUser();

  const parsed = UpsertCategorizationRuleSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.errors[0].message };
  }
  const { keyword, attributeId, specializationId, isDebuff, source } = parsed.data;
  const normalizedKeyword = normalizeText(keyword).slice(0, 80);
  if (!normalizedKeyword) {
    return { success: false, error: "Keyword must contain valid letters or words." };
  }

  // Verify attribute ownership
  const [attr] = await db
    .select({ id: attributes.id })
    .from(attributes)
    .where(and(eq(attributes.id, attributeId), eq(attributes.userId, user.id)))
    .limit(1);

  if (!attr) return { success: false, error: "Attribute not found." };

  await db
    .insert(userCategorizationRules)
    .values({
      userId: user.id,
      keyword: normalizedKeyword,
      attributeId,
      specializationId: specializationId ?? null,
      isDebuff,
      source,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: [userCategorizationRules.userId, userCategorizationRules.keyword],
      set: { attributeId, specializationId: specializationId ?? null, isDebuff, source, updatedAt: new Date() },
    });

  revalidatePath("/dashboard");
  revalidatePath("/settings");
  return { success: true, data: undefined };
}

/** Delete a personal rule by ID */
export async function deleteCategorizationRuleAction(ruleId: string): Promise<ActionResult> {
  const user = await requireUser();

  await db
    .delete(userCategorizationRules)
    .where(and(eq(userCategorizationRules.id, ruleId), eq(userCategorizationRules.userId, user.id)));

  revalidatePath("/dashboard");
  revalidatePath("/settings");
  return { success: true, data: undefined };
}
