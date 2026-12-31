# kriti. — Food Coupon & Daily Attendance Desk

Digital food coupon verification system for **KRITI 2027 (Kakatiya Medical College, Warangal)**, replacing physical food coupons with server-verified, IST-midnight-resetting daily tokens.

Styled to match the **`kritikmc.com`** *"Old Stone. New Blood."* design language.

## Highlights

- **Minimal-PII by Design:** Supabase stores **delegate IDs (`ref`, `numeric_id`) and `name` only**. No phone numbers, emails, colleges, dietary preferences, or event rosters are stored in GitHub, Vercel, or Supabase.
- **Dual Auth:** Google OAuth (default-locked `pending` role until admin-approved or allowlisted) + Username/Password (created by admins via server-side `/api/admin/users`).
- **UPI-Inspired Hospitality Scanner:** Camera never auto-opens on login. Volunteers tap **Scan QR Code** to open a dark full-screen viewfinder with a docked bottom ID box (like UPI apps' *"Enter UPI ID"*), or type the ID directly from the main screen. Supports hyphenated QR codes (`KACT-9001`, `KPAS-9002`, `KPGD-9003`) and bare 4-digit numbers (`9001` / `42`).
- **Single-Click Irreversible Claim & Privacy:** Shows **delegate name only** on eligible/completed states with one irreversible **Mark Completed** button; **Name + ID only** on already-claimed states. Zero direct table `SELECT` access for hospitality staff.
- **IST Midnight Reset (Zero Cron):** Immutable append-only `token_claims` ledger keyed on `(delegate_id, claim_date_ist, token_seq)` using PostgreSQL `(clock_timestamp() AT TIME ZONE 'Asia/Kolkata')::date` and row-level locking (`FOR UPDATE`).
- **Admin Dashboard:** Live KPIs, claim audit logs (delegate ID/name + approving staff + IST timestamp + entry method + token number), formula-safe CSV export, delegate ID/name management + revoke toggle, staff account & role management, browser-stripped minimal Excel/CSV import, and editable **daily token limit (`1–10`)**, active date window (`2026-12-31` to `2027-01-31` IST), and pause kill-switch.

## Quick Start

1. Copy `.env.example` to `.env.local` and configure Supabase URL, anon key, and (for `/api/*`) service role key.
2. Install dependencies: `npm install`
3. Run tests and build: `npm test && npm run build`
4. Full setup, zero-terminal Supabase SQL Editor delegate loading, Google OAuth, and Vercel deployment instructions: **[docs/DEPLOYMENT_GUIDE.md](docs/DEPLOYMENT_GUIDE.md)**.

## Project Structure

- `supabase/migrations/` — Timestamped, PII-free schema, RLS, triggers, and RPCs (compatible with Supabase GitHub Integration).
- `api/` — Vercel Serverless Functions (`/api/admin/users`, `/api/admin/import-delegates`) holding `SUPABASE_SERVICE_ROLE_KEY` server-side only.
- `src/` — React 19 + TypeScript + Tailwind v4 SPA.
- `scripts/` — Local minimal seed generator (`import-delegates.mjs`) and living reference indexer (`generate-project-reference.cjs`).
- `input/` — Gitignored local folder for raw organizer Excel workbooks.
- `supabase/seed/` — Gitignored local folder for generated minimal SQL/CSV load files.
- `docs/` — Deployment guide and auto-generated `PROJECT_REFERENCE.md`.

## License

MIT — © 2026 Deekshith Vodela. See [LICENSE](LICENSE).
