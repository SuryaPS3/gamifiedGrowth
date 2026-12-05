# AI Guardrails — Routine RPG

> **Read this before making any change to this codebase.**
> This document exists so any AI assistant (or human developer) working on this project
> doesn't accidentally break core invariants that the whole system depends on.

---

## ⚠️ NON-NEGOTIABLE RULES (Never Break These)

### 1. NEVER store levels in the database

Levels are **always** derived at read time from `SUM(xp_awarded)` in `task_logs`.

**Wrong ❌**
```sql
ALTER TABLE users ADD COLUMN overall_level INT;
-- then UPDATE users SET overall_level = calculateLevel(...)
```

**Right ✅**
```ts
// At read time:
const xp = await db.select({ total: sum(taskLogs.xpAwarded) })...
const level = calculateLevel(xp, 'overall'); // derived, not stored
```

**Why:** If the level cap changes from 200 → 300, every user's levels recalculate automatically with zero DB migration. Stored levels would be stale forever.

---

### 2. NEVER hard-delete tasks, attributes, or specializations that have logs

The `task_logs` table has `ON DELETE RESTRICT` on `task_id` and `attribute_id`.
Any attempt to `DELETE FROM tasks WHERE ...` will fail (correctly) if logs exist.

**Wrong ❌**
```ts
await db.delete(tasks).where(eq(tasks.id, taskId)); // will error if logs exist
```

**Right ✅**
```ts
await db.update(tasks).set({ archivedAt: new Date() }).where(eq(tasks.id, taskId));
```

**Why:** XP history is immutable. Deleting a task would corrupt the user's lifetime XP total.

---

### 3. NEVER hard-delete task_logs

The event log is append-only. Undo = soft-void with `voided_at`.

**Wrong ❌**
```ts
await db.delete(taskLogs).where(eq(taskLogs.id, logId)); // destroys XP history
```

**Right ✅**
```ts
await db.update(taskLogs).set({ voidedAt: new Date() }).where(...);
// All XP sums must filter: WHERE voided_at IS NULL
```

---

### 4. NEVER get user_id from request body / client input

Always extract `user_id` from the verified server session.

**Wrong ❌**
```ts
// In a Server Action:
const { userId } = await request.json(); // NEVER trust this
```

**Right ✅**
```ts
const user = await requireUser(); // throws if not authenticated
// user.id is from the verified session cookie, not client
```

---

### 5. NEVER change leveling math without updating `curveVersion`

All XP curve parameters live in `src/lib/leveling.config.ts`.
If you change `baseXp`, `linearStep`, `exponentialGrowthRate`, or `maxLevel`:
1. Bump `curveVersion` (e.g., `"1.0"` → `"1.1"`)
2. Run the simulation script to validate the new curve
3. Document the change in `plan.md`

**Wrong ❌**
```ts
// Silently changing math in leveling.engine.ts without updating config
function xpPerLevel(curve, L) { return L * 100; } // random change
```

---

### 6. NEVER use `ON DELETE CASCADE` on task_logs foreign keys

`task_logs.task_id` → `tasks.id` must be `ON DELETE RESTRICT` (not CASCADE).
Same for `task_logs.attribute_id` → `attributes.id`.

If you're writing a Drizzle migration, verify:
```sql
-- This is correct:
CONSTRAINT task_logs_task_id_fkey FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE RESTRICT
-- NOT: ON DELETE CASCADE (would wipe XP on task delete)
```

---

### 7. NEVER compute log_date from the server's UTC clock

Always derive `log_date` from the user's timezone.

**Wrong ❌**
```ts
const logDate = new Date().toISOString().split('T')[0]; // UTC — wrong for India!
```

**Right ✅**
```ts
import { getTodayInTimezone } from "@/lib/dates";
const logDate = getTodayInTimezone(user.timezone); // Asia/Kolkata → "2026-11-30"
```

---

### 8. NEVER run `drizzle-kit migrate` on every Vercel build

Only run migrations when `VERCEL_ENV === 'production'`.
Preview builds use a Neon branch database.

**Wrong ❌**
```json
// package.json — runs on previews too!
{ "build": "drizzle-kit migrate && next build" }
```

**Right ✅**
```bash
# In Vercel build command:
if [ "$VERCEL_ENV" = "production" ]; then npm run db:migrate; fi && next build
```

---

## ⚡ IMPORTANT RULES (Be Very Careful)

### 9. Daily XP cap counts positive XP only

When computing `earnedToday` for the cap enforcement:
```ts
// CORRECT: only count positive XP logs
WHERE voided_at IS NULL AND xp_base > 0
// WRONG: counting all logs — debuffs would create cap room (exploit)
WHERE voided_at IS NULL
```

### 10. The categorizer lexicon maps to system_key, not display names

If you add entries to `categorizer.lexicon.ts`, map to `systemAttrKey` / `systemSpecKey`
(the stable `system_key` values), **not** to attribute names like "Strength" or "Gym".

**Wrong ❌**
```ts
"bench press": { systemAttrKey: "Strength", systemSpecKey: "Gym", weight: 3 }
```

**Right ✅**
```ts
"bench press": { systemAttrKey: "strength", systemSpecKey: "gym", weight: 3 }
```

Users can rename "Strength" → "Power" without breaking categorization.

### 11. Session verification happens at EVERY Server Action, not just middleware

Middleware does optimistic cookie presence check only.
Every Server Action that touches user data **must** call `requireUser()`:

```ts
// At the top of every protected server action:
const user = await requireUser(); // throws "UNAUTHORIZED" if invalid
```

### 12. xp_value in DB is SIGNED: negative for debuffs, positive for habits

When inserting a task:
```ts
const finalXpValue = isDebuff ? -Math.abs(xpValue) : Math.abs(xpValue);
```

The Zod schema accepts 1–100 and the server negates for debuffs.
Never store `xp_value = 25` for a debuff — it must be `-25`.

### 13. Badge checks only on POSITIVE XP events

Debuff logs must NOT trigger badge checks.
Only `completeTaskAction` checks for milestone badges — not `logDebuffAction`.

### 14. `period_key` determines uniqueness — never hardcode it

| Frequency | period_key |
|-----------|-----------|
| `daily` | `"2026-11-30"` (user's local date) |
| `weekly` | `"2026-W48"` (ISO week in user's TZ) |
| `one_off` | `"once"` |

The unique index `uq_log_once_per_period` enforces one log per `(user, task, period_key)`.

### 15. Backfill is limited to 2 days

```ts
isValidBackfillDate(date, user.timezone, maxDaysBack = 2)
```
Server-side validation only. Never trust client-supplied `logDate` without this check.

---

## 📁 WHAT EACH FILE DOES

```
/
├── plan.md                          # Project roadmap & decision log
├── AI_GUARDRAILS.md                 # This file — read before changing anything
├── drizzle.config.ts                # Points drizzle-kit to src/db/schema.ts
├── next.config.js                   # Next.js config (bcryptjs → Node runtime)
├── tailwind.config.ts               # RPG dark theme tokens
├── vitest.config.ts                 # Unit test config (path aliases)
│
├── src/
│   ├── middleware.ts                 # Route protection (optimistic only — NOT real auth)
│   │
│   ├── db/
│   │   ├── schema.ts                 # ⭐ ALL table definitions — the single source of truth
│   │   ├── client.ts                 # db (HTTP reads) + dbWs (WS writes/transactions)
│   │   ├── load-env.ts               # Loads .env.local for CLI tools (drizzle-kit, tsx)
│   │   ├── starter-data.ts           # Pure constants: 20 badges + 8 starter attrs + 10 specs
│   │   ├── seed.ts                   # CLI script: seeds global badges (never import in app code!)
│   │   └── migrations/               # Auto-generated by drizzle-kit — never edit manually
│   │
│   ├── lib/
│   │   ├── leveling.config.ts        # ⭐ XP curve numbers — ONLY place to tune math
│   │   ├── leveling.engine.ts        # ⭐ calculateLevel(), badge triggers — pure functions
│   │   ├── xp.engine.ts              # ⭐ Dynamic XP: duration scaling, Discipline +35%, repeat bonus
│   │   ├── categorizer.lexicon.ts    # ⭐ Keyword → system_key mappings + debuff triggers
│   │   ├── categorizer.ts            # ⭐ 4-layer classifyTask() — deterministic, testable
│   │   ├── session.ts                # DB session create/verify/destroy
│   │   ├── rate-limit.ts             # Postgres-backed sliding/fixed window auth rate limiter
│   │   ├── dates.ts                  # Timezone-aware date & ISO week helpers (always use these)
│   │   ├── validators.ts             # Zod schemas shared by server + client
│   │   ├── notifications.ts          # Server Web Push (VAPID) + Resend Email delivery
│   │   ├── push-client.ts            # Browser Service Worker & PushManager subscription helpers
│   │   └── dashboard.data.ts         # Server-side parallel DB fetcher for dashboard RSC
│   │
│   ├── actions/
│   │   ├── auth.actions.ts           # register, login (rate-limited), logout
│   │   ├── logs.actions.ts           # completeTask (XP cap + badge), logDebuff
│   │   ├── tasks.actions.ts          # createTask, archiveTask, categorization rules CRUD
│   │   ├── rest.actions.ts           # activateRestShieldAction, updateTimezoneAction
│   │   └── notifications.actions.ts  # Push subscription, reminder prefs, test Push/Email
│   │
│   ├── app/
│   │   ├── layout.tsx                # Root layout (Toaster, PWA meta)
│   │   ├── page.tsx                  # Root → redirect to /dashboard or /login
│   │   ├── manifest.ts               # PWA manifest (home-screen installability)
│   │   ├── globals.css               # Tailwind directives + RPG design tokens
│   │   ├── login/page.tsx            # Login form (client component)
│   │   ├── register/page.tsx         # Register form (client component)
│   │   ├── dashboard/page.tsx        # ⭐ Main app page (Server Component + parallel fetches)
│   │   ├── badges/page.tsx           # Badge Trophy Case page (earned + locked milestones)
│   │   ├── settings/page.tsx         # Smart Keywords, notifications, archive, timezone, logout
│   │   └── api/
│   │       ├── health/route.ts       # GET /api/health (public)
│   │       ├── badges/route.ts       # GET /api/badges (authenticated)
│   │       ├── export/route.ts       # GET /api/export?format=json|csv (authenticated backup)
│   │       └── cron/reminders/route.ts # GET/POST daily reminders (CRON_SECRET bearer auth)
│   │
│   ├── components/
│   │   ├── dashboard/
│   │   │   ├── PlayerCard.tsx        # Radar chart + XP bar + Rest Shield drawer + badges
│   │   │   ├── DailyChecklist.tsx    # Habit task list (daily/weekly/one_off) + debuff drawer
│   │   │   └── QuickAddBar.tsx       # Live-categorized task/debuff creation form
│   │   ├── badges/
│   │   │   └── BadgeTrophyCase.tsx   # Milestone badge showcase & next-milestone progress
│   │   ├── settings/
│   │   │   ├── SettingsView.tsx      # Smart Keywords CRUD, archive quests, timezone, logout
│   │   │   └── NotificationsCard.tsx # Phone Web Push & Email reminder controls + test sends
│   │   └── ui/
│   │       └── BottomNav.tsx         # Fixed bottom tab bar (Home / Badges / Settings)
│   │
│   └── tests/
│       └── engine.test.ts            # Unit tests: leveling, categorizer, dates, XP, reminders
│
├── public/
│   ├── sw.js                         # Service Worker for phone/desktop Web Push notifications
│   └── icons/                        # PWA 192x192 & 512x512 icons
│
├── scripts/
│   ├── simulate-xp.ts                # XP curve simulation (1.035 vs 1.02) — npm run simulate:xp
│   └── generate-vapid.ts             # Generates VAPID keys — npm run generate:vapid
```

---

## 🔧 COMMON PATTERNS TO FOLLOW

### Adding a new attribute keyword to the categorizer

Edit `src/lib/categorizer.lexicon.ts` only:
```ts
"new phrase": { systemAttrKey: "career", systemSpecKey: "programming", weight: 3 },
```
No DB change, no migration, no restart needed.

### Adding a new page

1. Create `src/app/[pagename]/page.tsx`
2. If it needs auth: add `const user = await getCurrentUser(); if (!user) redirect('/login');`
3. If it needs DB data: create or extend a fetcher in `src/lib/`
4. If it has mutations: create a Server Action in `src/actions/`

### Adding a new Server Action

```ts
"use server";
import { requireUser } from "@/lib/session"; // mandatory first line of every protected action

export async function myAction(input: unknown) {
  const user = await requireUser(); // must be first
  const parsed = MySchema.safeParse(input);
  if (!parsed.success) return { success: false, error: parsed.error.errors[0].message };
  // ... rest of logic
}
```

### Schema change

1. Edit `src/db/schema.ts`
2. Run `npm run db:generate` → creates a new migration file
3. Run `npm run db:migrate` → applies it to your dev DB
4. NEVER run `drizzle-kit push` in production

---

## 🧪 BEFORE COMMITTING

```bash
npm run lint          # Must pass
npm test              # Leveling engine + categorizer tests must pass
npm run build         # Must compile with no TypeScript errors
```

---

## 📌 DEPENDENCY NOTES

| Package | Purpose | Note |
|---------|---------|------|
| `@neondatabase/serverless` | DB driver | `neon()` for reads, `Pool` for writes |
| `drizzle-orm` | ORM | Use `db` (HTTP) vs `dbWs` (WebSocket pool) correctly |
| `bcryptjs` | Password hashing | Must run on Node runtime — NOT Edge |
| `fuse.js` | Fuzzy match in categorizer | Pin version. Layer 3 fallback only. |
| `date-fns-tz` | Timezone-safe dates | Always use `getTodayInTimezone()` |
| `sonner` | Toast notifications | Used in client components for XP/badge toasts |
| `recharts` | Radar chart | Used in PlayerCard for attribute visualization |
| `crypto.randomUUID()` | Client-side idempotency keys | Browser/Node 20+ native (no `uuid` package needed) |
