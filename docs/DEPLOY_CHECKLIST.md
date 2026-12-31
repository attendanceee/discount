# KRITI 2027 — Quick Deployment Checklist (Easy Read)

Follow these **7 steps in order**. Everything runs in your web browser — **no terminal commands needed**.

---

## Step 1 — Get Code onto GitHub (`attendanceee/discount`)
- [ ] Make sure the repo has your code merged on **`main`**.
- [ ] Double-check GitHub does **not** contain `.xlsx`, `.csv`, `.env`, `input/delegates.xlsx`, `input/organisers.tsv`, `supabase/seed/`, or `output/`.

---

## Step 2 — Check Supabase Tables (Auto-Synced from GitHub)
1. Open **Supabase Dashboard** → select your project.
2. Go to **Database → Migrations** (or **Integrations → GitHub**).
3. Confirm **all 3** migrations show **Applied**:
   - [ ] `20261231170000_initial_schema.sql`
   - [ ] `20261231181000_add_korg_prefix.sql`
   - [ ] `20261231191000_explicit_grants.sql`
   *(If not auto-applied yet, paste each file in **SQL Editor → New query** in that exact order and click **Run**.)*
4. Check **Table Editor** has: `profiles`, `staff_allowlist`, `delegates`, `app_settings`, `token_claims`, `lookup_audit_logs`.

---

## Step 3 — Load Private Data (Local Files Only — Never Pushed to GitHub)
Open **Supabase Dashboard → SQL Editor → New query**, then paste and **Run** each local file from your computer one at a time:

1. [ ] `supabase/seed/bootstrap_admin.sql` *(adds your Admin Google email)*
2. [ ] `supabase/seed/delegates_minimal.sql` *(adds `1,338` confirmed `KACT`/`KPAS`/`KPGD` delegates — IDs & names only)*
3. [ ] `supabase/seed/organisers_minimal.sql` *(adds `58` `KORG-9999` → `KORG-9942` organisers — IDs & names only)*

> **Prefer CSV upload?** Go to **Table Editor → `delegates` → Insert → Import data from CSV** and upload `delegates_minimal.csv` then `organisers_minimal.csv`.

---

## Step 4 — Turn On Google Login (Google Cloud Console)
1. Go to [Google Cloud Console](https://console.cloud.google.com/) → **APIs & Services → Credentials**.
2. Click **Create Credentials → OAuth client ID → Web application**.
3. **Authorized JavaScript origins:**
   - `https://<YOUR_APP>.vercel.app`
4. **Authorized redirect URIs:**
   - `https://<YOUR_PROJECT_REF>.supabase.co/auth/v1/callback`
5. Save the **Client ID** and **Client Secret**.

---

## Step 5 — Lock Down Supabase Auth
1. **Authentication → Sign In / Providers:**
   - [ ] **Email:** ON *(needed for Admin-created hospitality username/password logins)*
   - [ ] **Google:** ON → paste **Client ID** & **Client Secret** → **Save**
2. **Authentication → Settings / User Signups:**
   - [ ] Turn **Allow new users to sign up** **OFF** *(blocks strangers; new Google logins stay locked in `pending`)*
3. **Authentication → URL Configuration:**
   - [ ] **Site URL:** `https://<YOUR_APP>.vercel.app`
   - [ ] **Redirect URLs:** `https://<YOUR_APP>.vercel.app/**`

---

## Step 6 — Deploy on Vercel
1. Open [Vercel Dashboard](https://vercel.com/dashboard) → **Add New… → Project** → import **`attendanceee/discount`** (`main`).
2. Leave build defaults (**Vite**, `npm run build`, `dist`).
3. Go to **Settings → General → Node.js Version** → choose **`22.x`**.
4. Go to **Settings → Environment Variables** and add all **6** variables:

| Name | Public or Secret? | What to Paste |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Public | `https://<YOUR_PROJECT_REF>.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | Public | Supabase **anon public** key |
| `VITE_STAFF_EMAIL_DOMAIN` | Public | `staff.kritikmc.internal` |
| `SUPABASE_URL` | Server-only | Same Supabase URL |
| `SUPABASE_SERVICE_ROLE_KEY` | **SECRET (never `VITE_`)** | Supabase **service_role** key |
| `STAFF_EMAIL_DOMAIN` | Server-only | `staff.kritikmc.internal` |

5. Click **Deploy** *(or **Redeploy** if you added variables after the first build)*.
6. If your final Vercel URL changed, update Steps 4 & 5 to match it exactly.

---

## Step 7 — First Login & Event Checks
1. [ ] Open your live Vercel URL → click **Continue with Google** → sign in with your Admin email.
2. [ ] Go to **Staff & Roles** → create **Username / Password** logins for hospitality desks.
3. [ ] Go to **Delegates** → check any row flagged `CHECK` in your local `output/organisers_id_sheet.csv` against matching delegate names; disable one if it's the same person.
4. [ ] Go to **Settings** → confirm:
   - Daily Token Limit: **`1`** *(editable `1–10` anytime)*
   - Scanning Active: **ON**
   - Active Window (IST): **`2026-12-31`** to **`2027-01-31`**
5. [ ] **7 Jan 2027:** run 1 test scan in **Scanner Mode** (wakes Supabase Free Tier) and test rear camera on a phone over HTTPS.
6. [ ] **Event days (8–31 Jan):** tokens reset automatically at **12:00 AM IST**. Click **Claims Log → Export CSV** every night as backup.

---

### Quick Fixes
- **"Access Pending Approval" on Google login** → Approve the user in **Staff & Roles** or verify `bootstrap_admin.sql` ran.
- **Black camera / denied** → Use the `https://` Vercel URL (not `http://`), allow camera permission, or type the 4-digit ID directly.
- **`401` / `403` in Admin tabs** → Check `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` exist in Vercel **without** `VITE_`, then **Redeploy**.

*(Full technical troubleshooting: [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md))*
