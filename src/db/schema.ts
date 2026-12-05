/**
 * DATABASE SCHEMA — Routine RPG v0.7
 *
 * Design decisions encoded here:
 * - ON DELETE RESTRICT on task_logs (zero data loss — never cascade-wipe XP history)
 * - voided_at soft-delete pattern (append-only event log)
 * - period_key for idempotent daily/weekly/one_off uniqueness
 * - system_key on attributes/specializations so the categorizer lexicon is stable
 *   even when users rename their attributes
 * - Levels are NEVER stored — always derived at read time from SUM(xp_awarded)
 */

import {
  pgTable,
  uuid,
  varchar,
  text,
  integer,
  boolean,
  date,
  timestamp,
  jsonb,
  uniqueIndex,
  index,
  check,
  unique,
  foreignKey,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

// ─── USERS ───────────────────────────────────────────────────────────────────
export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: varchar("email", { length: 255 }).unique().notNull(),
  passwordHash: text("password_hash").notNull(),
  timezone: varchar("timezone", { length: 64 }).notNull().default("Asia/Kolkata"),
  restShieldsPerWeek: integer("rest_shields_per_week").notNull().default(1),
  emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// ─── SESSIONS ────────────────────────────────────────────────────────────────
export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").unique().notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("idx_sessions_user").on(table.userId)]
);

// ─── ATTRIBUTES (Core Stats — e.g. Mind, Strength, Knowledge) ────────────────
export const attributes = pgTable(
  "attributes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    // system_key is stable — the lexicon maps to this, not the display name.
    // Users can rename "Strength" to "Power" without breaking categorization.
    systemKey: varchar("system_key", { length: 32 }).notNull(),
    name: varchar("name", { length: 50 }).notNull(),
    color: varchar("color", { length: 7 }).default("#7c3aed").notNull(),
    icon: varchar("icon", { length: 32 }).default("zap").notNull(),
    dailyXpCap: integer("daily_xp_cap").default(100).notNull(),
    sortOrder: integer("sort_order").default(0).notNull(),
    isArchived: boolean("is_archived").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    unique("uq_attributes_id_user").on(table.id, table.userId),
    uniqueIndex("uq_attributes_user_name_active")
      .on(table.userId, table.name)
      .where(sql`${table.isArchived} = FALSE`),
  ]
);

// ─── SPECIALIZATIONS (Sub-skills — e.g. Gym under Strength) ──────────────────
export const specializations = pgTable(
  "specializations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    attributeId: uuid("attribute_id")
      .notNull()
      .references(() => attributes.id, { onDelete: "restrict" }),
    systemKey: varchar("system_key", { length: 32 }).notNull(),
    name: varchar("name", { length: 50 }).notNull(),
    icon: varchar("icon", { length: 32 }).default("star"),
    isPinned: boolean("is_pinned").default(false).notNull(),
    isArchived: boolean("is_archived").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    unique("uq_specializations_id_attr").on(table.id, table.attributeId),
    uniqueIndex("uq_specializations_user_name_active")
      .on(table.userId, table.name)
      .where(sql`${table.isArchived} = FALSE`),
  ]
);

// ─── TASKS (Reusable habit definitions) ──────────────────────────────────────
export const tasks = pgTable(
  "tasks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    attributeId: uuid("attribute_id")
      .notNull()
      .references(() => attributes.id, { onDelete: "restrict" }),
    specializationId: uuid("specialization_id").references(
      () => specializations.id,
      { onDelete: "set null" }
    ),
    title: varchar("title", { length: 120 }).notNull(),
    // xp_value: positive for habits (1–100), negative for debuffs (-100 to -1)
    xpValue: integer("xp_value").notNull(),
    durationMin: integer("duration_min"), // optional time target in minutes
    isDebuff: boolean("is_debuff").notNull().default(false),
    // frequency: daily | weekly | one_off
    frequency: varchar("frequency", { length: 20 }).notNull().default("daily"),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    foreignKey({
      columns: [table.attributeId, table.userId],
      foreignColumns: [attributes.id, attributes.userId],
      name: "fk_tasks_attr_user",
    }),
    foreignKey({
      columns: [table.specializationId, table.attributeId],
      foreignColumns: [specializations.id, specializations.attributeId],
      name: "fk_tasks_spec_attr",
    }),
    check(
      "chk_task_sign",
      sql`(${table.isDebuff} AND ${table.xpValue} < 0) OR (NOT ${table.isDebuff} AND ${table.xpValue} BETWEEN 1 AND 100)`
    ),
    check(
      "chk_task_freq",
      sql`${table.frequency} IN ('daily', 'weekly', 'one_off')`
    ),
    index("idx_tasks_user_active").on(table.userId, table.archivedAt),
  ]
);

// ─── TASK_LOGS (Append-only XP event log) ────────────────────────────────────
// CRITICAL: ON DELETE RESTRICT on task_id and attribute_id.
// Never delete tasks or attributes — archive them. This preserves XP history.
export const taskLogs = pgTable(
  "task_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    // RESTRICT — deleting a task must be blocked while logs reference it
    taskId: uuid("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "restrict" }),
    // Snapshot — stored at log time so renaming/archiving doesn't corrupt history
    attributeId: uuid("attribute_id")
      .notNull()
      .references(() => attributes.id, { onDelete: "restrict" }),
    specializationId: uuid("specialization_id").references(
      () => specializations.id,
      { onDelete: "set null" }
    ),
    // xp_base: task's xp_value at the moment of logging (snapshot)
    xpBase: integer("xp_base").notNull(),
    // xp_awarded: after daily cap clamping. This is what gets summed for levels.
    xpAwarded: integer("xp_awarded").notNull(),
    logDate: date("log_date").notNull(), // user's local date (derived from timezone)
    // period_key: '2026-11-25' for daily, '2026-W48' for weekly, 'once' for one_off
    periodKey: varchar("period_key", { length: 16 }).notNull(),
    // client_op_id: idempotency key from client (UUID). Prevents double-submission.
    clientOpId: uuid("client_op_id"),
    durationMin: integer("duration_min"), // optional e.g. "30m guitar"
    // voided_at: soft-undo. All XP sums filter WHERE voided_at IS NULL.
    voidedAt: timestamp("voided_at", { withTimezone: true }),
    loggedAt: timestamp("logged_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("uq_log_once_per_period")
      .on(table.userId, table.taskId, table.periodKey)
      .where(sql`${table.voidedAt} IS NULL AND ${table.xpBase} > 0`),
    uniqueIndex("uq_log_op")
      .on(table.userId, table.clientOpId)
      .where(sql`${table.clientOpId} IS NOT NULL`),
    index("idx_logs_user_date").on(table.userId, table.logDate),
    index("idx_logs_user_attr").on(table.userId, table.attributeId),
    index("idx_logs_user_spec").on(table.userId, table.specializationId),
  ]
);

// ─── REST_DAYS ────────────────────────────────────────────────────────────────
export const restDays = pgTable(
  "rest_days",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    restDate: date("rest_date").notNull(),
    reason: varchar("reason", { length: 40 }), // sick | travel | other
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("uq_rest_days_user_date").on(table.userId, table.restDate)]
);

// ─── BADGES (Global catalog — not per-user, seeded once) ─────────────────────
export const badges = pgTable(
  "badges",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: varchar("slug", { length: 64 }).unique().notNull(), // 'milestone-lvl-10'
    name: varchar("name", { length: 80 }).notNull(),
    description: text("description").notNull(),
    icon: varchar("icon", { length: 64 }).notNull(),
    // badge_type: 'milestone' (auto-awarded) | 'special_exam' (manual, Phase 5)
    badgeType: varchar("badge_type", { length: 32 }).notNull().default("milestone"),
    triggerLevel: integer("trigger_level"), // 10, 20, 30... for milestones; NULL for exams
    isActive: boolean("is_active").default(true).notNull(),
  },
  (table) => [
    check(
      "chk_badge_type",
      sql`${table.badgeType} IN ('milestone', 'special_exam')`
    ),
  ]
);

// ─── USER_BADGES ──────────────────────────────────────────────────────────────
export const userBadges = pgTable(
  "user_badges",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    badgeId: uuid("badge_id")
      .notNull()
      .references(() => badges.id, { onDelete: "cascade" }),
    // status: 'granted' for milestone, 'pending'/'verified' for special_exam (Phase 5)
    status: varchar("status", { length: 16 }).notNull().default("granted"),
    metadata: jsonb("metadata"), // { exam_name, year, score } for special_exam
    awardedAt: timestamp("awarded_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("uq_user_badges_user_badge").on(table.userId, table.badgeId),
    index("idx_user_badges_user").on(table.userId),
  ]
);

// ─── USER_CATEGORIZATION_RULES ────────────────────────────────────────────────
export const userCategorizationRules = pgTable(
  "user_categorization_rules",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    // keyword: normalized lowercase (e.g. 'push day', 'dsa'). Layer 1 lookup key.
    keyword: varchar("keyword", { length: 80 }).notNull(),
    attributeId: uuid("attribute_id")
      .notNull()
      .references(() => attributes.id, { onDelete: "cascade" }),
    specializationId: uuid("specialization_id").references(
      () => specializations.id,
      { onDelete: "set null" }
    ),
    isDebuff: boolean("is_debuff").notNull().default(false),
    // source: 'learned' (auto from override) | 'manual' (user added in settings)
    source: varchar("source", { length: 16 }).notNull().default("learned"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("uq_cat_rules_user_keyword").on(table.userId, table.keyword),
    index("idx_cat_rules_user").on(table.userId),
  ]
);

// ─── RATE LIMITS (Auth brute-force protection across serverless instances) ────
export const rateLimits = pgTable("rate_limits", {
  key: varchar("key", { length: 160 }).primaryKey(),
  count: integer("count").notNull().default(1),
  resetAt: timestamp("reset_at", { withTimezone: true }).notNull(),
});

// ─── NOTIFICATION PREFERENCES (Push + Email reminders per user) ──────────────
export const notificationPreferences = pgTable(
  "notification_preferences",
  {
    userId: uuid("user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    pushEnabled: boolean("push_enabled").notNull().default(false),
    emailEnabled: boolean("email_enabled").notNull().default(false),
    // Local hour (0..23) in user's timezone to send daily reminder
    reminderHour: integer("reminder_hour").notNull().default(20),
    // User's local 'YYYY-MM-DD' date when last reminder was sent (prevents duplicates)
    lastRemindedDate: date("last_reminded_date"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check(
      "chk_reminder_hour",
      sql`${table.reminderHour} BETWEEN 0 AND 23`
    ),
  ]
);

// ─── PUSH SUBSCRIPTIONS (Multiple devices per user: phone + desktop) ──────────
export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    endpoint: text("endpoint").notNull(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("uq_push_sub_user_endpoint").on(table.userId, table.endpoint),
    index("idx_push_sub_user").on(table.userId),
  ]
);

// ─── TYPE EXPORTS (inferred from schema) ─────────────────────────────────────
export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Session = typeof sessions.$inferSelect;
export type Attribute = typeof attributes.$inferSelect;
export type NewAttribute = typeof attributes.$inferInsert;
export type Specialization = typeof specializations.$inferSelect;
export type Task = typeof tasks.$inferSelect;
export type NewTask = typeof tasks.$inferInsert;
export type TaskLog = typeof taskLogs.$inferSelect;
export type NewTaskLog = typeof taskLogs.$inferInsert;
export type RestDay = typeof restDays.$inferSelect;
export type Badge = typeof badges.$inferSelect;
export type UserBadge = typeof userBadges.$inferSelect;
export type UserCategorizationRule = typeof userCategorizationRules.$inferSelect;
export type NewUserCategorizationRule = typeof userCategorizationRules.$inferInsert;
export type NotificationPreference = typeof notificationPreferences.$inferSelect;
export type PushSubscriptionRow = typeof pushSubscriptions.$inferSelect;
