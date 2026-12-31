# Project State

## Project Identity
- **Project name:** `kriti-food-coupons` (KRITI 2027 Hospitality Food Coupon & Attendance Desk)
- **Purpose:** Replace physical food coupons with server-verified, IST-midnight-resetting digital tokens and admin audit logging.
- **Current phase:** Implementation Verified — Opening PR
- **Location:** Local workspace (Remote target: `https://github.com/attendanceee/discount.git`, PR via `feat/kriti-food-coupons`)
- **Tech stack:** React 19, Vite 6, TypeScript 5.7, Tailwind CSS v4, Vercel Serverless Functions (`@vercel/node`), Supabase (PostgreSQL + Auth + RLS + RPCs), `html5-qrcode`, `exceljs`, `zod`, `vitest`.
- **Deployment environment:** Vercel (frontend + `/api/*`) + Supabase (GitHub Integration on `supabase/migrations/`).

## Project Goal
Provide a fast, secure, `kritikmc.com`-styled web app where hospitality volunteers scan delegate QR codes or enter 4-digit IDs to issue configurable daily food tokens synced strictly to IST, while admins manage staff accounts, roles, limits, imports, and audit logs.

## Current State
- Full application, Supabase migration, Vercel Serverless Admin API, local seed generator, docs, and unit tests are implemented and verified locally.
- Local gitignored seed files (`supabase/seed/delegates_minimal.sql`, `supabase/seed/delegates_minimal.csv`, `supabase/seed/bootstrap_admin.sql`) generated from `input/delegates.xlsx`.
- Tracked codebase scrubbed of personal emails and real delegate IDs/names (`attendanceee/discount` is a **public** GitHub repo).

## Architecture
- **Minimal-PII Database:** `delegates` holds ONLY `id`, `ref` (`KACT|KPAS|KPGD-<digits>`), `numeric_id` (unique 4-digit), `name`, `is_active`, timestamps. Zero phones/emails/colleges/events/food prefs stored in Supabase or Git.
- **Immutable Ledger & Zero-Cron IST Reset:** `token_claims` stores `(delegate_id, claim_date_ist, token_seq)` with `UNIQUE`, `BEFORE UPDATE OR DELETE` immutability trigger, `FOR UPDATE` row lock on `delegates`, and server-computed `(clock_timestamp() AT TIME ZONE 'Asia/Kolkata')::date`.
- **RBAC & Privacy:** `hospitality` has zero direct table `SELECT` on `delegates`/`token_claims`; interacts solely via `SECURITY DEFINER` RPCs (`lookup_delegate_for_claim`, `redeem_daily_token`, `get_server_ist_time`).
- **Admin Privileged Operations:** Vercel `/api/admin/users` and `/api/admin/import-delegates` verify Supabase JWT + active `admin` profile before using `SUPABASE_SERVICE_ROLE_KEY`.

## Core Decisions
| Decision | Reason | Status | Affected Area |
|---|---|---|---|
| Match `kritikmc.com` "Old Stone. New Blood." tokens | Exact brand cohesion with conference site | Active | `src/styles/tokens.css`, UI |
| Store `ref`, `numeric_id`, `name` only in Supabase | User privacy mandate / DPDP minimization | Active | `supabase/`, `scripts/`, `api/`, UI |
| Include all Confirmed (`KACT`, `KPAS`, `KPGD`), exclude `KUNC` | Verified 0 numeric collisions across 1,338 confirmed rows | Active | Import, DB, parser |
| Drop Passive/Active radio buttons; UPI-style scanner | Unique 4-digit IDs across all prefixes; camera opens on button click only | Active | `HospitalityPage`, `QrScannerModal` |
| Single-click claim (no Cancel/confirm modal) | Explicit user UX directive | Active | `HospitalityPage` |
| Configurable `daily_token_limit` (1–10, default 1) | Admin flexibility without migrations | Active | `app_settings`, `token_claims`, RPCs |
| Operational window `2026-12-31` to `2027-01-31` IST, no pass-day blocks | Explicit user directive | Active | `app_settings`, RPCs |
| Timestamped PII-free migration + manual SQL Editor load | Repo connected to Supabase GitHub Integration; zero CLI access for user | Active | `supabase/migrations/`, `docs/` |
| Synthetic `<username>@staff.kritikmc.internal` emails | Supports username+password auth in Supabase without public email enumeration | Active | `api/admin/users.ts`, `LoginPage` |
| Root MIT `LICENSE` + `© 2026 Deekshith Vodela` footer | Explicit user request | Active | `LICENSE`, `Footer.tsx` |

## Constraints
- Never commit `input/`, `supabase/seed/`, `implementation_plan.md`, `*.xlsx`, `*.xls`, `*.csv`, or `.env*` secrets.
- Never push `antigravity-dev` to remote; push PR via `feat/kriti-food-coupons`.
- Never put `SUPABASE_SERVICE_ROLE_KEY` in `VITE_*` variables or client bundles.
- Never expose delegate PII beyond `name` (eligible/completed) or `name + ref` (already claimed) to hospitality role.
- Never auto-open camera on login.

## Preserve / Do Not Touch
- `input/` stays strictly local and gitignored.
- `token_claims` must remain append-only / immutable.
- `implementation_plan.md` is append-only and gitignored.

## Completed
- Live `kritikmc.com` style extraction.
- Full deterministic workbook verification (1,637 rows: 1,338 Confirmed = 511 KACT + 658 KPAS [incl. 18 Active upgrades] + 169 KPGD [incl. 9 Day-3 & 2 Day-2/3]; 299 KUNC pending; 0 numeric collisions).
- Planning Phases 1–6 in `implementation_plan.md`.
- Complete schema migration `supabase/migrations/20261231170000_initial_schema.sql` (PII-free, email-free).
- Local minimal seed generator & gitignored `supabase/seed/*` files verified (`1,338` rows, `0` collisions).
- Vercel Serverless Admin API (`api/admin/users.ts`, `api/admin/import-delegates.ts`).
- Full React/Tailwind UI (Login, Pending Access, UPI-style Hospitality Scanner, 6-tab Admin Dashboard, MIT Footer).
- Zero-terminal `docs/DEPLOYMENT_GUIDE.md` & `docs/PROJECT_REFERENCE.md`.
- Unit tests (`tests/refParser.test.ts`, `tests/istTime.test.ts`, `tests/csvExport.test.ts`).

## In Progress
- Opening Pull Request `feat/kriti-food-coupons` → `main` on `attendanceee/discount`.

## Open Issues
- Live Supabase/Google OAuth/Vercel deployment verification must be completed by user after PR merge (credentials not provided to agent).
- `npm install` reported `EBADENGINE` (local Node `v20.11.0`, Supabase sub-packages declare `>=22.0.0`); Vercel Project Settings should use Node.js `22.x`.
- `npm audit --omit=dev --audit-level=high` reported transitive advisories (`exceljs -> unzipper <= 0.12.4`, `exceljs -> uuid < 11.1.1`, `zod < 4.6.6`); mitigated by in-memory/read-only parsing and Zod collection caps. Do not run `npm audit fix --force` (downgrades `exceljs`).

## Known Findings
- `attendanceee/discount` is a **public** GitHub repo and was initially empty (`defaultBranchRef.name == ""`). Base commit (`main`) created with non-sensitive scaffolding only, followed by feature branch PR `feat/kriti-food-coupons`.
- Local `gh` CLI is authenticated with `repo` scope.
- QA test record and 49 withdrawn-event confirmed passes are kept `is_active = true` per explicit user request.
- Local Playwright / `shot-scraper` / Chromium binaries are not installed in this environment, so headless browser screenshot verification is `NOT_RUN`.

## Important Files / Components
- `supabase/migrations/20261231170000_initial_schema.sql`
- `scripts/import-delegates.mjs`
- `scripts/generate-project-reference.cjs`
- `api/_lib/supabaseAdmin.ts`, `api/admin/users.ts`, `api/admin/import-delegates.ts`
- `src/utils/refParser.ts`, `src/utils/istTime.ts`, `src/utils/csvExport.ts`
- `docs/DEPLOYMENT_GUIDE.md`, `docs/PROJECT_REFERENCE.md`

## Dependencies / External Systems
- Supabase (PostgreSQL, Auth Google OAuth + Email/Password, GitHub Integration)
- Vercel (Hosting + Serverless Functions)
- GitHub (`https://github.com/attendanceee/discount.git`)
- Google Fonts (`Barlow Condensed`, `Barlow`, `IBM Plex Mono`)

## Verification Status
- Reference Index (`npm run build:reference`): PASS (32 TS, 2 CSS, 1 SQL)
- Typecheck (`npx tsc --noEmit`): PASS (0 errors)
- Unit Tests (`npm test`): PASS (3 files, 12 tests)
- Production Build (`npm run build`): PASS (Vite 6, lazy-loaded `qr` & `excel` chunks)
- Synthetic Importer Fixture: PASS (no PII, `KUNC-` filtered)
- Privacy / Secret Scan (tracked files): PASS (pending final pre-push check)
- Playwright Headless UI Audit: NOT_RUN (Playwright/Chromium unavailable locally)
- Live Supabase / Google OAuth / Vercel Deploy: NOT_RUN (user Dashboard setup after merge)
- Remote PR: IN PROGRESS

## Next Direction
Push base commit (`main`) + `feat/kriti-food-coupons` PR, then hand user Dashboard-only setup steps.

## Milestones
- 2026-12-31: Planning Phases 1–6 approved.
- 2026-12-31: Full app built, tested, built, privacy-scrubbed, and prepared for PR.
