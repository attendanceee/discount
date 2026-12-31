-- KRITI 2027 — Explicit Table, Sequence, and Function Grants (Least Privilege)
-- Ensures both `authenticated` (gated by RLS) and `service_role` (/api/admin/*)
-- work reliably on Supabase projects without default schema-level grants.
-- `anon` remains completely revoked. `token_claims` remains append-only / immutable.
-- 100% PII-free schema migration.

begin;

-- 1. Lock out logged-out `anon` role explicitly
revoke all on table
  public.profiles,
  public.staff_allowlist,
  public.delegates,
  public.app_settings,
  public.token_claims,
  public.lookup_audit_logs
from anon;

-- 2. Minimal required table/sequence grants for `authenticated` (RLS enforces row-level access)
grant select, update on table public.profiles to authenticated;
grant select, insert, update, delete on table public.staff_allowlist to authenticated;
grant select, insert, update on table public.delegates to authenticated;
grant usage, select on sequence public.delegates_id_seq to authenticated;
grant select, update on table public.app_settings to authenticated;
revoke insert, update, delete on table public.token_claims from authenticated;
grant select on table public.token_claims to authenticated;
revoke insert, update, delete on table public.lookup_audit_logs from authenticated;
grant select on table public.lookup_audit_logs to authenticated;

-- 3. Explicit grants for `service_role` (used exclusively server-side in /api/admin/*)
grant all on table
  public.profiles,
  public.staff_allowlist,
  public.delegates,
  public.app_settings,
  public.token_claims,
  public.lookup_audit_logs
to service_role;

grant usage, select on sequence
  public.delegates_id_seq,
  public.token_claims_id_seq,
  public.lookup_audit_logs_id_seq
to service_role;

-- 4. Re-assert RPC execute grants (revoke public/anon, grant authenticated + service_role)
revoke all on function public.is_active_admin() from public, anon;
revoke all on function public.is_active_staff() from public, anon;
revoke all on function public.parse_delegate_input(text) from public, anon;
revoke all on function public.get_server_ist_time() from public, anon;
revoke all on function public.lookup_delegate_for_claim(text, text) from public, anon;
revoke all on function public.redeem_daily_token(text, text, uuid) from public, anon;
revoke all on function public.admin_dashboard_stats(date) from public, anon;

grant execute on function public.is_active_admin() to authenticated, service_role;
grant execute on function public.is_active_staff() to authenticated, service_role;
grant execute on function public.get_server_ist_time() to authenticated, service_role;
grant execute on function public.lookup_delegate_for_claim(text, text) to authenticated, service_role;
grant execute on function public.redeem_daily_token(text, text, uuid) to authenticated, service_role;
grant execute on function public.admin_dashboard_stats(date) to authenticated, service_role;

commit;
