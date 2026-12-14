/**
 * ZOD VALIDATION SCHEMAS — Routine RPG
 *
 * Single source of truth for all API input validation.
 * Shared between Server Actions and client-side form validation (NFR-6).
 *
 * Key constraints from v0.7 review:
 * - M6: xp_value clamped to 1-100 for habits, -100 to -1 for debuffs
 * - D5: is_debuff and sign of xp_value must match
 * - C2: client_op_id required for idempotent toggle
 */

import { z } from "zod";

// ─── AUTH ─────────────────────────────────────────────────────────────────────

const RESERVED_USERNAMES = new Set([
  "admin",
  "administrator",
  "root",
  "system",
  "support",
  "help",
  "api",
  "dashboard",
  "login",
  "register",
  "settings",
  "badges",
  "history",
  "leaderboard",
]);

export const UsernameSchema = z
  .string()
  .trim()
  .min(3, "Username must be at least 3 characters")
  .max(24, "Username must be at most 24 characters")
  .regex(
    /^[a-zA-Z0-9_]+$/,
    "Username can only use letters, numbers, and underscores"
  )
  .refine(
    (val) => !RESERVED_USERNAMES.has(val.toLowerCase()),
    "This username is reserved"
  );

export const RegisterSchema = z.object({
  email: z.string().email("Invalid email address").toLowerCase().trim(),
  username: UsernameSchema,
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(72, "Password too long"), // bcrypt max
  timezone: z.string().default("Asia/Kolkata"),
});

export const LoginSchema = z.object({
  identifier: z.string().trim().min(1, "Email or username required"),
  password: z.string().min(1, "Password required"),
});

export const UpdateUsernameSchema = z.object({
  username: UsernameSchema,
});

export const MAX_AVATAR_DATA_URL_LENGTH = 150_000;

export const AvatarDataUrlSchema = z
  .string()
  .max(MAX_AVATAR_DATA_URL_LENGTH, "Profile photo must be under 110 KB")
  .regex(
    /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i,
    "Invalid image format. Use PNG, JPEG, WebP, or GIF."
  );

export const UpdateAvatarSchema = z.object({
  avatarUrl: AvatarDataUrlSchema.nullable(),
});

// ─── ATTRIBUTES ───────────────────────────────────────────────────────────────

export const CreateAttributeSchema = z.object({
  name: z.string().min(1).max(50).trim(),
  color: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/, "Must be a hex color like #3B82F6")
    .default("#7c3aed"),
  icon: z.string().max(32).default("zap"),
  dailyXpCap: z.number().int().min(10).max(500).default(100),
  sortOrder: z.number().int().default(0),
});

export const UpdateAttributeSchema = CreateAttributeSchema.partial().extend({
  isArchived: z.boolean().optional(),
});

// ─── SPECIALIZATIONS ──────────────────────────────────────────────────────────

export const CreateSpecializationSchema = z.object({
  attributeId: z.string().uuid(),
  name: z.string().min(1).max(50).trim(),
  icon: z.string().max(32).default("star"),
  isPinned: z.boolean().default(false),
});

// ─── TASKS ───────────────────────────────────────────────────────────────────

export const TaskFrequency = z.enum(["daily", "weekly", "one_off"]);

export const CreateTaskSchema = z
  .object({
    title: z.string().min(1).max(120).trim(),
    attributeId: z.string().uuid("Invalid attribute"),
    specializationId: z.string().uuid().nullable().optional(),
    xpValue: z.number().int().min(1).max(100),
    durationMin: z.number().int().min(1).max(480).nullable().optional(),
    isDebuff: z.boolean().default(false),
    frequency: TaskFrequency.default("daily"),
    // Keyword to save as a personal rule (may differ from title)
    learnedKeyword: z.string().max(80).optional(),
    wasOverridden: z.boolean().default(false),
  })
  .refine(
    (data) => {
      // If is_debuff, xp_value should be positive (we negate it on the server)
      return data.xpValue >= 1 && data.xpValue <= 100;
    },
    { message: "XP value must be between 1 and 100", path: ["xpValue"] }
  );

// ─── TASK LOGS ────────────────────────────────────────────────────────────────

export const CompleteTaskSchema = z.object({
  taskId: z.string().uuid(),
  completed: z.boolean(),
  clientOpId: z.string().uuid("Must be a valid UUID for idempotency"),
  logDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), // backfill only
});

export const LogDebuffSchema = z.object({
  taskId: z.string().uuid(),
  clientOpId: z.string().uuid(),
});

// ─── CATEGORIZATION RULES ────────────────────────────────────────────────────

export const UpsertCategorizationRuleSchema = z.object({
  keyword: z.string().min(1).max(80).trim().toLowerCase(),
  attributeId: z.string().uuid(),
  specializationId: z.string().uuid().nullable().optional(),
  isDebuff: z.boolean().default(false),
  source: z.enum(["learned", "manual"]).default("learned"),
});

// ─── REST DAYS ────────────────────────────────────────────────────────────────

export const UseRestShieldSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Must be YYYY-MM-DD"),
  reason: z.enum(["sick", "travel", "other"]).optional(),
});

export const UpdateProfileSchema = z.object({
  timezone: z.string().min(1).max(64).refine((tz) => {
    try {
      Intl.DateTimeFormat(undefined, { timeZone: tz });
      return true;
    } catch {
      return false;
    }
  }, "Invalid IANA timezone"),
});

// Type exports
export type RegisterInput = z.infer<typeof RegisterSchema>;
export type LoginInput = z.infer<typeof LoginSchema>;
export type CreateTaskInput = z.infer<typeof CreateTaskSchema>;
export type CompleteTaskInput = z.infer<typeof CompleteTaskSchema>;
