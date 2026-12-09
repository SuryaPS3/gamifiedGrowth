# Routine RPG — Project Plan `v0.7`

> **Living document.** Update this after every phase is complete.

---

## Vision

A mobile-first RPG habit tracker that turns your real-life daily routine into XP, levels, and badges. Built for personal use first, architected for public scale from day one.

**Core USP:** Deterministic 4-layer auto-categorization — zero AI, zero API calls, < 5ms per keystroke, 100% memory of every personal override.

---

## Current Status

| Phase | Status | Target |
|-------|--------|--------|
| Phase 1 — Setup & Schema | ✅ **Done** | Nov 2026 |
| Phase 2 — Core Loop + Leveling + Categorizer | ✅ **Done** | Dec 2026 |
| Phase 3 — Deploy Config, PWA & Dynamic XP | 🔨 **Ready to Deploy** | Jan 2027 |
| Phase 4 — Gamification Polish | ⏳ Pending | Feb 2027 |
| Phase 5 — Public Launch | ⏳ Pending | Q2 2027 |

---

## Phase 1 — Foundation ✅

> **Goal:** Working Next.js project with schema, migrations, and config.

### Completed

- [x] Next.js 15 (App Router + TypeScript + Tailwind CSS) initialized
- [x] Drizzle ORM schema (`src/db/schema.ts`) — v0.7 compliant with:
  - `ON DELETE RESTRICT` on `task_logs` (zero data loss)
  - `voided_at` soft-delete pattern (append-only event log)
  - `period_key` for idempotent daily/weekly/one_off uniqueness
  - `system_key` on attributes/specializations (stable for categorizer lexicon)
  - `sessions` table (DB-backed sessions — no JWT)
  - `rest_days` table
- [x] Drizzle Kit config + `.env.example` + `src/db/load-env.ts` + initial SQL migration (`src/db/migrations/0000_dapper_crystal.sql`)
- [x] Seed script (`src/db/seed.ts`) + pure starter constants (`src/db/starter-data.ts`): 20 milestone badges (Lv10–Lv200) + 8 attrs / 10 specs
- [x] Config-driven leveling config (`src/lib/leveling.config.ts`)
- [x] Leveling engine with precomputed thresholds + binary search (`src/lib/leveling.engine.ts`)
- [x] 4-Layer Categorizer with Hinglish + negation support (`src/lib/categorizer.ts`)
- [x] Categorizer lexicon (`src/lib/categorizer.lexicon.ts`)
- [x] Zod validators (`src/lib/validators.ts`)
- [x] Session management (`src/lib/session.ts`)
- [x] Date/timezone utilities (`src/lib/dates.ts`)
- [x] Server Actions: auth, task CRUD, habit logging, debuff logging
- [x] Dashboard data fetcher (parallel queries)
- [x] UI: Register, Login, Dashboard, PlayerCard, DailyChecklist, QuickAddBar
- [x] Middleware (optimistic cookie check)
- [x] PWA manifest
- [x] Unit tests (leveling engine + categorizer)

### Next steps for Phase 1 completion

- [x] Provision Neon PostgreSQL database & add `DATABASE_URL` to `.env.local`
- [ ] Replace `SESSION_SECRET` in `.env.local` with a secure random key (`openssl rand -base64 32`)
- [x] Run `npm run db:migrate` → `npm run db:seed`
- [x] Run `npm run dev` and verify dashboard loads

---

## Phase 2 — Core Loop Hardening ✅

> **Goal:** Everything works reliably. Tests pass. Mobile feels snappy.

- [x] Use native `crypto.randomUUID()` for `clientOpId` generation (zero extra dependency)
- [x] Rate limiting on auth actions (`registerAction` + `loginAction` via Postgres `rate_limits` table)
- [x] XP curve simulation script (`scripts/simulate-xp.ts` / `npm run simulate:xp`) to validate phase-2 math (review M2)
- [x] `GET /api/badges` route + `/badges` Badge Trophy Case page
- [x] Rest Shield action (`activateRestShieldAction`) + drawer UI on Player Card
- [x] Weekly & one-off tasks support (`period_key = ISO week / once`, frequency picker + badges)
- [x] Debuff logging drawer (from `DailyChecklist` debuff tap + `logDebuffAction`)
- [x] Categorization rules Settings page (`/settings` — "My Smart Keywords", quest archive, timezone, logout)

---

## Phase 3 — Deploy, PWA & Dynamic XP 🔨

> **Goal:** Live on Vercel, installable as a phone PWA, backed up, with dynamic time/repetition/discipline XP scaling.

- [x] Create `/public/icons/icon-192.png` and `/public/icons/icon-512.png`
- [x] Configure production-safe Vercel build (`vercel.json` + `vercel-build`: runs `drizzle-kit migrate` only when `VERCEL_ENV=production`)
- [x] Build `GET /api/export` (`?format=json` & `?format=csv`) + Export buttons in `/settings`
- [x] Build dynamic XP engine (`src/lib/xp.engine.ts`): auto-selects XP from duration, gives **Discipline** +35% value, and scales XP up on repeated task completions
- [x] Custom username support: unique case-insensitive `users.username` (`GET /api/auth/check-username`, `/register`, Settings claim/update, and email-or-username sign-in)
- [ ] Connect GitHub repo to Vercel & set env vars (`DATABASE_URL`, `SESSION_SECRET`, `NEXT_PUBLIC_APP_URL`)
- [ ] Install PWA on Android (Chrome → Add to Home Screen) or iOS (Safari → Share → Add to Home Screen)

---

## Phase 4 — Gamification Polish

- [x] RPG Radar Chart on Player Card (Recharts — already imported)
- [x] Badge Trophy Case page (`/badges`)
- [x] 7-day consistency XP bar chart (Daily XP bar chart on `/history`)
- [ ] Specialization skill drawer
- [ ] Debuff streak display ("3-day no doomscroll streak!")
- [x] XP debt UI ("−200 XP in debt" indicator — fix M5)
- [x] History / timeline view (`/history` + `GET /api/logs` + 2-day backfill + soft-void undo)
- [ ] Web Push reminders (Phase 4 priority per v0.7 review F1)

---

## Phase 5 — Public Launch

- [ ] Onboarding wizard for new users
- [ ] Special / Exam-Cleared Badges (`badge_type = 'special_exam'`)
- [ ] Email verification + password reset
- [ ] Rate limiting hardening (move to Upstash)
- [ ] Sentry error monitoring
- [ ] JSON/CSV export endpoint
- [ ] Upgrade Vercel to Pro (commercial terms)
- [ ] Account deletion + data export (GDPR compliance)

---

## Architecture Decisions Log

| Decision | Rationale |
|----------|-----------|
| **ON DELETE RESTRICT on task_logs** | Zero data loss. Archive, never delete. (D1) |
| **voided_at soft-delete** | Append-only event log for XP. No rewriting history. (D3) |
| **DB sessions, not JWT** | Sessions can be revoked. JWTs cannot. (S1) |
| **WebSocket pool for writes** | FOR UPDATE lock prevents XP cap race conditions. (C1) |
| **HTTP driver for reads** | Stateless, works in Edge, one round-trip. No pool overhead. |
| **system_key on attributes** | Lexicon maps to stable keys, not display names. Rename safely. (K1) |
| **period_key for idempotency** | Prevents double-logs from optimistic UI retries. (C2, D2) |
| **Levels derived at read time** | Never store levels in DB. Config change recalculates everything. (FR-5.1) |
| **Cap counts positive XP only** | Debuffs don't open up cap room (exploit prevention). (M4) |
| **Negation detection in categorizer** | "no junk food" = Discipline win, not a debuff. (K4) |
| **Longest n-gram match wins** | "push day" beats "push" alone for precise categorization. (K2) |

---

## Open Questions / Decisions Needed

| # | Question | Status |
|---|----------|--------|
| Q1 | Confirm XP curve: is Level 200 in 13 years intentional? Or adjust to 1.02 growth rate? | ⏳ Decide in Phase 2 |
| Q2 | Offline support: commit to Serwist service worker or restrict to "categorizer is local"? | ⏳ Phase 3 decision |
| Q3 | Streak definition: consecutive days with ≥ X% consistency? What is X? | ⏳ Phase 4 |
| Q4 | Add `overall_daily_xp_cap`? Or document 150 XP/day as a soft target only? | ⏳ Phase 2 |

---

## File Map

See `AI_GUARDRAILS.md` for the complete file → purpose reference.
