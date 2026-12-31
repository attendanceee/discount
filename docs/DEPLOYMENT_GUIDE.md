# KRITI 2027 — Deployment & Setup Guide (Zero-Terminal Edition)

Every step below uses the **GitHub**, **Supabase Dashboard**, **Google Cloud Console**, and **Vercel Dashboard** web interfaces — no local CLI commands are required.

> **Privacy Rule:** Delegate Excel files (`.xlsx`), `.csv` files, and `supabase/seed/*` are intentionally **gitignored** and **never** pushed to GitHub. The Supabase database only stores `ref`, `numeric_id`, and `name` (plus attendance timestamps and staff approvals). Phone numbers, emails, colleges, categories, and event lists never leave the organizer's computer.

---

## Architecture Overview

- **Frontend:** React 19 + Vite + TypeScript + Tailwind CSS v4 (deployed on **Vercel**)
- **Serverless Admin API:** `/api/admin/users` and `/api/admin/import-delegates` (Vercel Functions holding `SUPABASE_SERVICE_ROLE_KEY` server-side only)
- **Backend / Database / Auth:** **Supabase** (PostgreSQL + RLS + atomic RPCs + Auth)
- **Schema Sync:** Supabase GitHub Integration auto-runs migrations from `supabase/migrations/` when merged to `main`

---

## Step 1: Merge the Pull Request on GitHub

1. Open the Pull Request created in `attendanceee/discount`.
2. Review the changed files (verify no `.xlsx`, `.csv`, `.env`, or `supabase/seed/` files are included).
3. Click **Merge pull request** → **Confirm merge** into `main`.

---

## Step 2: Confirm Supabase GitHub Integration Applied the Migration

Because your repo is connected to Supabase:

1. Open your **Supabase Dashboard** → select your project.
2. Go to **Database** → **Migrations** (or **Integrations** → **GitHub**).
3. Confirm all 3 migrations (`20261231170000_initial_schema.sql`, `20261231181000_add_korg_prefix.sql`, and `20261231191000_explicit_grants.sql`) show as **Applied**.
4. Open **Table Editor** and confirm these tables exist:
   - `profiles`
   - `staff_allowlist`
   - `delegates`
   - `app_settings` (should have 1 row with `daily_token_limit = 1`, `active_from_date = 2026-12-31`, `active_until_date = 2027-01-31`)
   - `token_claims`
   - `lookup_audit_logs`

> If Supabase GitHub Integration has not run automatically yet, open **SQL Editor** → **New query**, paste the contents of `supabase/migrations/20261231170000_initial_schema.sql`, and click **Run**.

---

## Step 3: Load Admin Allowlist & Minimal Delegate Data (Manual SQL Editor)

Two private, gitignored seed files were generated locally on the organizer machine inside `supabase/seed/`:

1. **`supabase/seed/bootstrap_admin.sql`** — pre-approves the initial Admin Google email.
2. **`supabase/seed/delegates_minimal.sql`** — inserts all confirmed `KACT-`, `KPAS-`, and `KPGD-` delegates (`ref`, `numeric_id`, and `name` only).
3. **`supabase/seed/organisers_minimal.sql`** — inserts organisers (`KORG-9999` downward, `ref`, `numeric_id`, and `name` only).
4. *(Alternative)* **`supabase/seed/delegates_minimal.csv`** and **`supabase/seed/organisers_minimal.csv`** — same minimal rows for Table Editor CSV upload.

### 3A. Bootstrap the First Admin Email
1. Open **Supabase Dashboard** → **SQL Editor** → **New query**.
2. Open your local file `supabase/seed/bootstrap_admin.sql`, copy the entire text, paste it into the SQL Editor, and click **Run**.
   *(Generic format if you ever need to add another admin manually:)*
   ```sql
   insert into public.staff_allowlist (email, display_name, role)
   values ('<YOUR_ADMIN_EMAIL>', 'Chief Admin', 'admin')
   on conflict (email) do update
     set display_name = excluded.display_name,
         role = excluded.role;
   ```
3. You should see `Success. No rows returned`.

### 3B. Load the Confirmed Delegates (Option 1 — SQL Editor, Recommended)
1. Open **SQL Editor** → **New query**.
2. Open your local file `supabase/seed/delegates_minimal.sql`, copy all contents (~68 KB), paste into the editor, and click **Run**.
3. The final query prints a verification count (`total_delegates`, `active_delegates`, and prefix counts). Confirm the counts match your local generation summary.
4. *(Organisers)* Open a new SQL Editor query, paste `supabase/seed/organisers_minimal.sql`, click **Run**, and confirm `korg_total` / `korg_active` matches your local count.

### 3C. Load the Confirmed Delegates (Option 2 — Table Editor CSV Upload)
If you prefer uploading a file instead of pasting SQL:
1. Open **Table Editor** → `delegates`.
2. Click **Insert** → **Import data from CSV**.
3. Select your local `supabase/seed/delegates_minimal.csv`.
4. Confirm columns map cleanly to `ref`, `numeric_id`, and `name` (`is_active` defaults to `true`) → click **Import data**.

### 3D. Spot-Add Template (Future Late Confirmations)
To add 1–2 delegates manually later (or use the **Import** tab inside the Admin Dashboard):
```sql
insert into public.delegates (ref, numeric_id, name, is_active)
values
  ('KACT-9001', '9001', 'Example Delegate One', true),
  ('KPAS-9002', '9002', 'Example Delegate Two', true)
on conflict (ref) do update
  set numeric_id = excluded.numeric_id,
      name = excluded.name,
      is_active = excluded.is_active,
      updated_at = clock_timestamp();
```

---

## Step 4: Configure Google Cloud OAuth Client

1. Open [Google Cloud Console](https://console.cloud.google.com/) → **APIs & Services** → **Credentials**.
2. Click **Create Credentials** → **OAuth client ID** → **Web application**.
3. Under **Authorized JavaScript origins**, add:
   - `https://<YOUR_VERCEL_APP>.vercel.app`
   - `http://localhost:5173` *(optional, for local testing)*
4. Under **Authorized redirect URIs**, add your Supabase callback URL (found in Supabase Dashboard → Authentication → Sign In / Providers → Google):
   - `https://<YOUR_PROJECT_REF>.supabase.co/auth/v1/callback`
5. Click **Create** and copy the **Client ID** and **Client Secret**.

---

## Step 5: Configure Supabase Authentication

1. Open **Supabase Dashboard** → **Authentication** → **Sign In / Providers**:
   - **Email:** Keep **Enable Email provider** ON (required for Admin-created hospitality username/password accounts), **AND** turn **Confirm email** OFF or keep it irrelevant (Admin API sets `email_confirm: true` automatically).
   - **Google:** Turn **Enable Google** ON, paste the **Client ID** and **Client Secret** from Step 4, and click **Save**.
2. Open **Authentication** → **Settings** (or **User Signups**):
   - Turn **Allow new users to sign up** **OFF** *(critical! Prevents arbitrary public signups; Google OAuth users still sign in and land in `pending` until approved by an Admin, and staff username/password accounts are created server-side by the Admin API).*
3. Open **Authentication** → **URL Configuration**:
   - **Site URL:** `https://<YOUR_VERCEL_APP>.vercel.app`
   - **Redirect URLs:** Add:
     - `https://<YOUR_VERCEL_APP>.vercel.app/**`
     - `http://localhost:5173/**` *(optional)*

---

## Step 6: Deploy to Vercel & Set Environment Variables

1. Open [Vercel Dashboard](https://vercel.com/dashboard) → **Add New…** → **Project**.
2. Import `attendanceee/discount` (branch `main`).
3. Verify build settings (auto-detected from `vite.config.ts`):
   - **Framework Preset:** Vite
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
4. Open **Settings** → **General** → **Node.js Version** and select **22.x** (recommended).
5. Open **Settings** → **Environment Variables** and add **all 6 variables** for Production (and Preview if desired):

| Variable | Visibility | Value |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Public (Browser) | `https://<YOUR_PROJECT_REF>.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | Public (Browser) | Supabase **Project Settings → API → anon public** key |
| `VITE_STAFF_EMAIL_DOMAIN` | Public (Browser) | `staff.kritikmc.internal` |
| `SUPABASE_URL` | Server-only | Same URL as above |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server-only (SECRET)** | Supabase **Project Settings → API → service_role** key |
| `STAFF_EMAIL_DOMAIN` | Server-only | `staff.kritikmc.internal` |

> **Never** prefix `SUPABASE_SERVICE_ROLE_KEY` with `VITE_`. Only Vercel Serverless Functions (`/api/admin/*`) read it.

6. Click **Deploy** (or **Redeploy** if you added env vars after the first build).
7. Copy your final `https://<YOUR_VERCEL_APP>.vercel.app` URL and confirm it matches **Site URL** and **Redirect URLs** in Step 5 and **Authorized JavaScript origins** in Step 4.

---

## Step 7: First Login & Staff Setup

1. Open your deployed Vercel URL.
2. Click **Continue with Google** and sign in with the bootstrap Admin Google email you loaded in Step 3A.
3. Because it matches `staff_allowlist` with a verified Google login, you land directly on the **Admin Dashboard**.
4. Open the **Staff & Roles** tab:
   - Create **Username / Password** logins for each hospitality desk (e.g., `desk_north`, `desk_main`). Volunteers sign in using just the username and password — no personal Gmail required.
   - Or add volunteer Google emails to the **Google OAuth Allowlist**.
5. Open the **Settings** tab to confirm:
   - **Daily Token Limit:** `1` (editable `1–10` live at any time).
   - **Scanning Active:** ON.
   - **Active Window (IST):** `2026-12-31` to `2027-01-31`.
6. Click **Scanner Mode** in the top bar to test a scan or manual lookup before the event.

---

## Step 8: Pre-Event Checklist & Daily Operations

### 7 Jan 2027 (Day Before Event)
- Open the **Supabase Dashboard** and run a quick test lookup from **Scanner Mode** to make sure the Supabase Free Tier project is awake (Free Tier projects pause after 7 days of inactivity).
- Verify all hospitality phones have rear camera access over HTTPS (`https://...vercel.app`).
- Verify `Settings → Scanning Active` is ON and `Daily Token Limit` is set to your intended value (`1` by default).

### Event Days (8–10 Jan 2027 & through 31 Jan 2027)
- Tokens reset automatically at **12:00 AM IST** (`Asia/Kolkata`) via PostgreSQL server clock — no manual reset or cron job needed.
- At the end of each day, open **Claims Log** → click **Export CSV** for an offline formula-safe backup.
- Check **Overview → Approving Staff Activity** periodically for unusually high manual-entry counts.
- To update late confirmed delegates without touching SQL, use **Admin Dashboard → Import** and upload the updated `.xlsx` (extra columns are stripped in your browser before anything is uploaded) or minimal `.csv`.

---

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| Google login returns **Access Pending Approval** | Email is not in `staff_allowlist` or was typed with a typo. Approve the user from an Admin account under **Staff & Roles**, or verify the row in `staff_allowlist`. |
| Google OAuth redirects to `localhost` or fails with `redirect_uri_mismatch` | Check **Supabase Auth → URL Configuration** (`Site URL` + `Redirect URLs`) and Google Cloud Console **Authorized redirect URIs**. |
| Camera shows black screen or permission denied | Ensure you opened the **HTTPS** Vercel URL (cameras are blocked on plain `http://`), close other apps using the camera, or use the docked **Enter ID** box inside the scanner modal. On iOS Safari, open Settings → Safari → Camera → Allow. |
| Admin tab shows `401` or `403` when creating users / importing | Verify `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are set in Vercel **without** the `VITE_` prefix, redeploy, and confirm your profile has `role = 'admin'` and `is_active = true`. |
| **Window Closed** banner appears | Check **Settings → Active Operational Window (IST)** dates (`2026-12-31` to `2027-01-31` by default) or toggle **Enforce window** off if running outside those dates. |
| `html5-qrcode` struggles in dim lighting | Tap the **Torch** button (if supported by the phone's rear camera) or type the 4-digit ID or full `KACT-`/`KPAS-`/`KPGD-` ref directly in the input bar. |
