-- ============================================================================
-- KRITI 2027 Food Coupon & Daily Attendance Desk — Initial Schema
-- Timestamped for Supabase GitHub Integration compatibility.
-- STRICTLY ZERO PII / ZERO DELEGATE ROWS / ZERO EMAILS IN THIS MIGRATION.
-- Delegate IDs + names and bootstrap admin allowlist are loaded manually via
-- Supabase SQL Editor (see docs/DEPLOYMENT_GUIDE.md).
-- ============================================================================

-- 1. Role enum
do $$
begin
  create type public.app_role as enum ('admin', 'hospitality', 'pending');
exception
  when duplicate_object then null;
end
$$;

-- 2. Staff profiles (1:1 with auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique check (username is null or username ~ '^[a-z0-9._-]{3,32}$'),
  display_name text not null check (length(btrim(display_name)) > 0),
  email text not null unique,
  auth_provider text not null default 'password' check (auth_provider in ('password', 'google')),
  role public.app_role not null default 'pending',
  is_active boolean not null default false,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Pre-approved Google OAuth emails (populated manually or via Admin Dashboard)
create table if not exists public.staff_allowlist (
  email text primary key check (email = lower(btrim(email)) and position('@' in email) > 1),
  display_name text not null check (length(btrim(display_name)) > 0),
  role public.app_role not null check (role in ('admin', 'hospitality')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 4. Minimal-PII delegates table (IDs and Name ONLY — zero phones/emails/colleges/events)
create table if not exists public.delegates (
  id bigserial primary key,
  ref text not null unique check (ref = upper(btrim(ref)) and ref ~ '^(KACT|KPAS|KPGD)-[0-9]+$'),
  numeric_id text not null unique check (numeric_id ~ '^[0-9]+$'),
  name text not null check (length(btrim(name)) > 0),
  is_active boolean not null default true,
  imported_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_delegates_name_lower on public.delegates (lower(name));
create index if not exists idx_delegates_active on public.delegates (is_active);

-- 5. Global operational settings (singleton row id = 1)
create table if not exists public.app_settings (
  id int primary key default 1 check (id = 1),
  scanning_enabled boolean not null default true,
  daily_token_limit int not null default 1 check (daily_token_limit between 1 and 10),
  enforce_active_window boolean not null default true,
  active_from_date date not null default date '2026-12-31',
  active_until_date date not null default date '2027-01-31',
  updated_at timestamptz not null default now(),
  constraint valid_active_window check (active_until_date >= active_from_date)
);

insert into public.app_settings (
  id,
  scanning_enabled,
  daily_token_limit,
  enforce_active_window,
  active_from_date,
  active_until_date
)
values (
  1,
  true,
  1,
  true,
  date '2026-12-31',
  date '2027-01-31'
)
on conflict (id) do nothing;

-- 6. Immutable append-only daily token claim ledger (zero cron needed for IST reset)
create table if not exists public.token_claims (
  id bigserial primary key,
  delegate_id bigint not null references public.delegates(id) on delete restrict,
  claim_date_ist date not null,
  token_seq int not null check (token_seq >= 1),
  claimed_at timestamptz not null default clock_timestamp(),
  approved_by uuid not null references public.profiles(id) on delete restrict,
  entry_method text not null check (entry_method in ('qr_scan', 'manual_entry')),
  raw_input_kind text not null check (raw_input_kind in ('prefixed_ref', 'numeric_only')),
  client_request_id uuid unique,
  constraint unique_delegate_day_seq unique (delegate_id, claim_date_ist, token_seq)
);

create index if not exists idx_token_claims_date on public.token_claims (claim_date_ist desc, claimed_at desc);
create index if not exists idx_token_claims_actor_date on public.token_claims (approved_by, claim_date_ist);
create index if not exists idx_token_claims_delegate_date on public.token_claims (delegate_id, claim_date_ist);

-- 7. Lookup & security audit log (rate limiting + anomaly visibility for admins)
create table if not exists public.lookup_audit_logs (
  id bigserial primary key,
  actor_id uuid not null references public.profiles(id) on delete restrict,
  raw_input text not null,
  normalized_input text,
  outcome text not null check (outcome in ('eligible', 'already_claimed', 'not_found', 'ineligible')),
  entry_method text not null check (entry_method in ('qr_scan', 'manual_entry')),
  created_at timestamptz not null default clock_timestamp()
);

create index if not exists idx_lookup_audit_actor_time on public.lookup_audit_logs (actor_id, created_at desc);

-- 8. Triggers: updated_at + strict immutability on token_claims
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_delegates_updated_at on public.delegates;
create trigger trg_delegates_updated_at
  before update on public.delegates
  for each row execute function public.set_updated_at();

drop trigger if exists trg_app_settings_updated_at on public.app_settings;
create trigger trg_app_settings_updated_at
  before update on public.app_settings
  for each row execute function public.set_updated_at();

create or replace function public.prevent_token_claim_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'token_claims records are immutable and cannot be modified or deleted';
end;
$$;

drop trigger if exists trg_token_claims_immutable on public.token_claims;
create trigger trg_token_claims_immutable
  before update or delete on public.token_claims
  for each row execute function public.prevent_token_claim_mutation();

-- 9. Auth user provisioning trigger
--    Security: Google OAuth accounts are matched against staff_allowlist ONLY when
--    the provider is 'google' and email_confirmed_at IS NOT NULL. All other signups
--    default to role='pending', is_active=false (zero access).
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(btrim(coalesce(new.email, '')));
  v_is_google boolean := false;
  v_provider text := 'password';
  v_allow record;
  v_display_name text;
begin
  if (new.raw_app_meta_data->>'provider') = 'google' then
    v_is_google := true;
    v_provider := 'google';
  elsif jsonb_typeof(new.raw_app_meta_data->'providers') = 'array'
        and (new.raw_app_meta_data->'providers') ? 'google' then
    v_is_google := true;
    v_provider := 'google';
  end if;

  v_display_name := nullif(
    btrim(
      coalesce(
        new.raw_user_meta_data->>'full_name',
        new.raw_user_meta_data->>'name',
        split_part(v_email, '@', 1)
      )
    ),
    ''
  );

  if v_is_google and new.email_confirmed_at is not null then
    select email, display_name, role
      into v_allow
      from public.staff_allowlist
     where email = v_email;

    if found then
      insert into public.profiles (id, email, display_name, auth_provider, role, is_active)
      values (new.id, v_email, coalesce(nullif(v_allow.display_name, ''), v_display_name, 'Staff'), 'google', v_allow.role, true)
      on conflict (id) do update
        set email = excluded.email,
            auth_provider = 'google',
            role = excluded.role,
            is_active = true,
            updated_at = now();
      return new;
    end if;
  end if;

  insert into public.profiles (id, email, display_name, auth_provider, role, is_active)
  values (new.id, v_email, coalesce(v_display_name, 'Pending Staff'), v_provider, 'pending', false)
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- 10. RBAC helper functions (SECURITY DEFINER with locked search_path)
create or replace function public.is_active_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.profiles
     where id = auth.uid()
       and role = 'admin'
       and is_active = true
  );
$$;

create or replace function public.is_active_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.profiles
     where id = auth.uid()
       and role in ('admin', 'hospitality')
       and is_active = true
  );
$$;

-- 11. Delegate input parser (hyphenated KACT/KPAS/KPGD-XXXX or bare digits)
create or replace function public.parse_delegate_input(p_input text)
returns table (canonical_ref text, numeric_id text, input_kind text)
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_clean text := upper(btrim(coalesce(p_input, '')));
  v_digits text;
begin
  if v_clean = '' then
    return;
  end if;

  if v_clean ~ '^(KACT|KPAS|KPGD)-[0-9]{1,6}$' then
    v_digits := split_part(v_clean, '-', 2);
    if length(v_digits) < 4 then
      v_digits := lpad(v_digits, 4, '0');
    end if;
    canonical_ref := split_part(v_clean, '-', 1) || '-' || v_digits;
    numeric_id := v_digits;
    input_kind := 'prefixed_ref';
    return next;
    return;
  end if;

  if v_clean ~ '^[0-9]{1,6}$' then
    v_digits := case when length(v_clean) < 4 then lpad(v_clean, 4, '0') else v_clean end;
    canonical_ref := null;
    numeric_id := v_digits;
    input_kind := 'numeric_only';
    return next;
    return;
  end if;

  return;
end;
$$;

-- 12. Server IST clock + operational status RPC
create or replace function public.get_server_ist_time()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_ist_ts timestamp := v_now at time zone 'Asia/Kolkata';
  v_ist_date date := v_ist_ts::date;
  v_next_midnight timestamptz := ((v_ist_date + 1)::timestamp at time zone 'Asia/Kolkata');
  v_settings public.app_settings%rowtype;
begin
  if not public.is_active_staff() then
    raise exception 'Unauthorized' using errcode = '42501';
  end if;

  select * into v_settings from public.app_settings where id = 1;

  return jsonb_build_object(
    'ist_now_iso', to_char(v_ist_ts, 'YYYY-MM-DD"T"HH24:MI:SS"+05:30"'),
    'ist_date', v_ist_date::text,
    'next_midnight_ist_iso', to_char(v_next_midnight at time zone 'Asia/Kolkata', 'YYYY-MM-DD"T"HH24:MI:SS"+05:30"'),
    'epoch_ms', (extract(epoch from v_now) * 1000)::bigint,
    'scanning_enabled', coalesce(v_settings.scanning_enabled, true),
    'daily_token_limit', coalesce(v_settings.daily_token_limit, 1),
    'enforce_active_window', coalesce(v_settings.enforce_active_window, true),
    'active_from_date', v_settings.active_from_date::text,
    'active_until_date', v_settings.active_until_date::text,
    'within_active_window', (
      not coalesce(v_settings.enforce_active_window, true)
      or (v_ist_date >= v_settings.active_from_date and v_ist_date <= v_settings.active_until_date)
    )
  );
end;
$$;

-- 13. Privacy-enforced lookup RPC (zero direct SELECT on delegates for hospitality)
--     ELIGIBLE:        returns { status, delegate_name } ONLY
--     ALREADY_CLAIMED: returns { status, delegate_name, delegate_ref } ONLY
--     NOT_FOUND/INELIGIBLE: neutral response, null name & null ref
create or replace function public.lookup_delegate_for_claim(
  p_input text,
  p_entry_method text default 'manual_entry'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  v_ist_date date := (v_now at time zone 'Asia/Kolkata')::date;
  v_settings public.app_settings%rowtype;
  v_parsed record;
  v_delegate public.delegates%rowtype;
  v_used int := 0;
  v_recent_lookups int := 0;
  v_method text := case when p_entry_method = 'qr_scan' then 'qr_scan' else 'manual_entry' end;
begin
  if not public.is_active_staff() then
    raise exception 'Unauthorized' using errcode = '42501';
  end if;

  select * into v_settings from public.app_settings where id = 1;

  if not coalesce(v_settings.scanning_enabled, true) then
    return jsonb_build_object('status', 'SCANNING_PAUSED', 'delegate_name', null, 'delegate_ref', null);
  end if;

  if coalesce(v_settings.enforce_active_window, true)
     and (v_ist_date < v_settings.active_from_date or v_ist_date > v_settings.active_until_date) then
    return jsonb_build_object('status', 'WINDOW_CLOSED', 'delegate_name', null, 'delegate_ref', null);
  end if;

  -- Generous anti-scraping rate limit (60 lookups / minute per volunteer account)
  select count(*) into v_recent_lookups
    from public.lookup_audit_logs
   where actor_id = v_actor
     and created_at >= (v_now - interval '60 seconds');

  if v_recent_lookups >= 60 then
    return jsonb_build_object('status', 'RATE_LIMITED', 'delegate_name', null, 'delegate_ref', null);
  end if;

  select * into v_parsed from public.parse_delegate_input(p_input);

  if not found then
    insert into public.lookup_audit_logs (actor_id, raw_input, normalized_input, outcome, entry_method)
    values (v_actor, left(coalesce(p_input, ''), 120), null, 'ineligible', v_method);

    return jsonb_build_object('status', 'INELIGIBLE', 'delegate_name', null, 'delegate_ref', null);
  end if;

  if v_parsed.canonical_ref is not null then
    select * into v_delegate from public.delegates where ref = v_parsed.canonical_ref;
  else
    select * into v_delegate from public.delegates where numeric_id = v_parsed.numeric_id;
  end if;

  if not found then
    insert into public.lookup_audit_logs (actor_id, raw_input, normalized_input, outcome, entry_method)
    values (v_actor, left(coalesce(p_input, ''), 120), coalesce(v_parsed.canonical_ref, v_parsed.numeric_id), 'not_found', v_method);

    return jsonb_build_object('status', 'NOT_FOUND', 'delegate_name', null, 'delegate_ref', null);
  end if;

  if not v_delegate.is_active then
    insert into public.lookup_audit_logs (actor_id, raw_input, normalized_input, outcome, entry_method)
    values (v_actor, left(coalesce(p_input, ''), 120), v_delegate.ref, 'ineligible', v_method);

    return jsonb_build_object('status', 'INELIGIBLE', 'delegate_name', null, 'delegate_ref', null);
  end if;

  select count(*) into v_used
    from public.token_claims
   where delegate_id = v_delegate.id
     and claim_date_ist = v_ist_date;

  if v_used >= coalesce(v_settings.daily_token_limit, 1) then
    insert into public.lookup_audit_logs (actor_id, raw_input, normalized_input, outcome, entry_method)
    values (v_actor, left(coalesce(p_input, ''), 120), v_delegate.ref, 'already_claimed', v_method);

    return jsonb_build_object(
      'status', 'ALREADY_CLAIMED',
      'delegate_name', v_delegate.name,
      'delegate_ref', v_delegate.ref
    );
  end if;

  insert into public.lookup_audit_logs (actor_id, raw_input, normalized_input, outcome, entry_method)
  values (v_actor, left(coalesce(p_input, ''), 120), v_delegate.ref, 'eligible', v_method);

  return jsonb_build_object(
    'status', 'ELIGIBLE',
    'delegate_name', v_delegate.name,
    'delegate_ref', null
  );
end;
$$;

-- 14. Atomic, row-locked, idempotent token redemption RPC
--     Serializes concurrent scans on the delegate row via FOR UPDATE.
--     Supports live-editable daily_token_limit (1..10) with token_seq uniqueness.
create or replace function public.redeem_daily_token(
  p_input text,
  p_entry_method text default 'manual_entry',
  p_client_request_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  v_ist_date date := (v_now at time zone 'Asia/Kolkata')::date;
  v_settings public.app_settings%rowtype;
  v_parsed record;
  v_delegate public.delegates%rowtype;
  v_existing_claim record;
  v_used int := 0;
  v_limit int := 1;
  v_method text := case when p_entry_method = 'qr_scan' then 'qr_scan' else 'manual_entry' end;
begin
  if not public.is_active_staff() then
    raise exception 'Unauthorized' using errcode = '42501';
  end if;

  -- Idempotency retry check (handles flaky Wi-Fi timeouts cleanly)
  if p_client_request_id is not null then
    select tc.delegate_id, d.name as delegate_name
      into v_existing_claim
      from public.token_claims tc
      join public.delegates d on d.id = tc.delegate_id
     where tc.client_request_id = p_client_request_id
       and tc.approved_by = v_actor;

    if found then
      return jsonb_build_object(
        'status', 'COMPLETED',
        'delegate_name', v_existing_claim.delegate_name,
        'delegate_ref', null
      );
    end if;
  end if;

  select * into v_settings from public.app_settings where id = 1;
  v_limit := greatest(1, coalesce(v_settings.daily_token_limit, 1));

  if not coalesce(v_settings.scanning_enabled, true) then
    return jsonb_build_object('status', 'SCANNING_PAUSED', 'delegate_name', null, 'delegate_ref', null);
  end if;

  if coalesce(v_settings.enforce_active_window, true)
     and (v_ist_date < v_settings.active_from_date or v_ist_date > v_settings.active_until_date) then
    return jsonb_build_object('status', 'WINDOW_CLOSED', 'delegate_name', null, 'delegate_ref', null);
  end if;

  select * into v_parsed from public.parse_delegate_input(p_input);

  if not found then
    return jsonb_build_object('status', 'INELIGIBLE', 'delegate_name', null, 'delegate_ref', null);
  end if;

  -- Row-level lock prevents simultaneous multi-counter race past daily_token_limit
  if v_parsed.canonical_ref is not null then
    select * into v_delegate from public.delegates where ref = v_parsed.canonical_ref for update;
  else
    select * into v_delegate from public.delegates where numeric_id = v_parsed.numeric_id for update;
  end if;

  if not found then
    return jsonb_build_object('status', 'NOT_FOUND', 'delegate_name', null, 'delegate_ref', null);
  end if;

  if not v_delegate.is_active then
    return jsonb_build_object('status', 'INELIGIBLE', 'delegate_name', null, 'delegate_ref', null);
  end if;

  select count(*) into v_used
    from public.token_claims
   where delegate_id = v_delegate.id
     and claim_date_ist = v_ist_date;

  if v_used >= v_limit then
    return jsonb_build_object(
      'status', 'ALREADY_CLAIMED',
      'delegate_name', v_delegate.name,
      'delegate_ref', v_delegate.ref
    );
  end if;

  insert into public.token_claims (
    delegate_id,
    claim_date_ist,
    token_seq,
    claimed_at,
    approved_by,
    entry_method,
    raw_input_kind,
    client_request_id
  )
  values (
    v_delegate.id,
    v_ist_date,
    v_used + 1,
    v_now,
    v_actor,
    v_method,
    v_parsed.input_kind,
    p_client_request_id
  );

  return jsonb_build_object(
    'status', 'COMPLETED',
    'delegate_name', v_delegate.name,
    'delegate_ref', null
  );
end;
$$;

-- 15. Admin-only dashboard stats RPC
create or replace function public.admin_dashboard_stats(p_date date default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_date date := coalesce(p_date, (clock_timestamp() at time zone 'Asia/Kolkata')::date);
  v_settings public.app_settings%rowtype;
  v_total_delegates int := 0;
  v_active_delegates int := 0;
  v_kact_count int := 0;
  v_kpas_count int := 0;
  v_kpgd_count int := 0;
  v_claims_today int := 0;
  v_unique_served int := 0;
  v_qr_claims int := 0;
  v_manual_claims int := 0;
  v_hourly jsonb;
  v_by_staff jsonb;
begin
  if not public.is_active_admin() then
    raise exception 'Forbidden' using errcode = '42501';
  end if;

  select * into v_settings from public.app_settings where id = 1;

  select
    count(*),
    count(*) filter (where is_active),
    count(*) filter (where is_active and ref like 'KACT-%'),
    count(*) filter (where is_active and ref like 'KPAS-%'),
    count(*) filter (where is_active and ref like 'KPGD-%')
  into v_total_delegates, v_active_delegates, v_kact_count, v_kpas_count, v_kpgd_count
  from public.delegates;

  select
    count(*),
    count(distinct delegate_id),
    count(*) filter (where entry_method = 'qr_scan'),
    count(*) filter (where entry_method = 'manual_entry')
  into v_claims_today, v_unique_served, v_qr_claims, v_manual_claims
  from public.token_claims
  where claim_date_ist = v_date;

  select coalesce(jsonb_agg(jsonb_build_object('hour', h.hour, 'count', coalesce(c.cnt, 0)) order by h.hour), '[]'::jsonb)
    into v_hourly
    from generate_series(0, 23) as h(hour)
    left join (
      select extract(hour from (claimed_at at time zone 'Asia/Kolkata'))::int as hr,
             count(*)::int as cnt
        from public.token_claims
       where claim_date_ist = v_date
       group by hr
    ) c on c.hr = h.hour;

  select coalesce(jsonb_agg(row_to_json(t) order by t.total_claims desc), '[]'::jsonb)
    into v_by_staff
    from (
      select
        p.id as staff_id,
        p.display_name,
        p.username,
        p.role,
        count(*)::int as total_claims,
        count(*) filter (where tc.entry_method = 'qr_scan')::int as qr_claims,
        count(*) filter (where tc.entry_method = 'manual_entry')::int as manual_claims
      from public.token_claims tc
      join public.profiles p on p.id = tc.approved_by
      where tc.claim_date_ist = v_date
      group by p.id, p.display_name, p.username, p.role
    ) t;

  return jsonb_build_object(
    'date_ist', v_date::text,
    'daily_token_limit', coalesce(v_settings.daily_token_limit, 1),
    'total_delegates', v_total_delegates,
    'active_delegates', v_active_delegates,
    'prefix_counts', jsonb_build_object('KACT', v_kact_count, 'KPAS', v_kpas_count, 'KPGD', v_kpgd_count),
    'claims_on_date', v_claims_today,
    'unique_served_on_date', v_unique_served,
    'total_capacity_on_date', v_active_delegates * coalesce(v_settings.daily_token_limit, 1),
    'remaining_on_date', greatest(0, (v_active_delegates * coalesce(v_settings.daily_token_limit, 1)) - v_claims_today),
    'qr_claims', v_qr_claims,
    'manual_claims', v_manual_claims,
    'hourly', v_hourly,
    'by_staff', v_by_staff
  );
end;
$$;

-- 16. Row-Level Security (ENABLED ON EVERY TABLE)
alter table public.profiles enable row level security;
alter table public.staff_allowlist enable row level security;
alter table public.delegates enable row level security;
alter table public.app_settings enable row level security;
alter table public.token_claims enable row level security;
alter table public.lookup_audit_logs enable row level security;

-- profiles: users can read their OWN row; active admins can read/update all
drop policy if exists profiles_select_own_or_admin on public.profiles;
create policy profiles_select_own_or_admin
  on public.profiles for select
  to authenticated
  using (id = auth.uid() or public.is_active_admin());

drop policy if exists profiles_admin_update on public.profiles;
create policy profiles_admin_update
  on public.profiles for update
  to authenticated
  using (public.is_active_admin())
  with check (public.is_active_admin());

-- staff_allowlist: admin only
drop policy if exists allowlist_admin_all on public.staff_allowlist;
create policy allowlist_admin_all
  on public.staff_allowlist for all
  to authenticated
  using (public.is_active_admin())
  with check (public.is_active_admin());

-- delegates: admin only (hospitality has ZERO direct table access!)
drop policy if exists delegates_admin_select on public.delegates;
create policy delegates_admin_select
  on public.delegates for select
  to authenticated
  using (public.is_active_admin());

drop policy if exists delegates_admin_insert on public.delegates;
create policy delegates_admin_insert
  on public.delegates for insert
  to authenticated
  with check (public.is_active_admin());

drop policy if exists delegates_admin_update on public.delegates;
create policy delegates_admin_update
  on public.delegates for update
  to authenticated
  using (public.is_active_admin())
  with check (public.is_active_admin());

-- app_settings: admin only (hospitality reads non-PII status via get_server_ist_time)
drop policy if exists settings_admin_select on public.app_settings;
create policy settings_admin_select
  on public.app_settings for select
  to authenticated
  using (public.is_active_admin());

drop policy if exists settings_admin_update on public.app_settings;
create policy settings_admin_update
  on public.app_settings for update
  to authenticated
  using (public.is_active_admin())
  with check (public.is_active_admin());

-- token_claims: admin read-only; inserts happen strictly via SECURITY DEFINER RPC; NO update/delete
drop policy if exists claims_admin_select on public.token_claims;
create policy claims_admin_select
  on public.token_claims for select
  to authenticated
  using (public.is_active_admin());

-- lookup_audit_logs: admin read-only; inserts happen strictly via SECURITY DEFINER RPC
drop policy if exists audit_admin_select on public.lookup_audit_logs;
create policy audit_admin_select
  on public.lookup_audit_logs for select
  to authenticated
  using (public.is_active_admin());

-- 17. Explicit Grants & Revocations (Least Privilege)
revoke all on table public.profiles, public.staff_allowlist, public.delegates,
  public.app_settings, public.token_claims, public.lookup_audit_logs from anon;
revoke all on table public.token_claims from authenticated;
grant select on table public.token_claims to authenticated;
revoke all on table public.lookup_audit_logs from authenticated;
grant select on table public.lookup_audit_logs to authenticated;

revoke all on function public.is_active_admin() from public, anon;
revoke all on function public.is_active_staff() from public, anon;
revoke all on function public.parse_delegate_input(text) from public, anon;
revoke all on function public.get_server_ist_time() from public, anon;
revoke all on function public.lookup_delegate_for_claim(text, text) from public, anon;
revoke all on function public.redeem_daily_token(text, text, uuid) from public, anon;
revoke all on function public.admin_dashboard_stats(date) from public, anon;

grant execute on function public.is_active_admin() to authenticated;
grant execute on function public.is_active_staff() to authenticated;
grant execute on function public.get_server_ist_time() to authenticated;
grant execute on function public.lookup_delegate_for_claim(text, text) to authenticated;
grant execute on function public.redeem_daily_token(text, text, uuid) to authenticated;
grant execute on function public.admin_dashboard_stats(date) to authenticated;

-- 18. Post-install verification note:
--     After Supabase applies this migration via GitHub Integration, paste your
--     gitignored supabase/seed/bootstrap_admin.sql and supabase/seed/delegates_minimal.sql
--     into Supabase Dashboard -> SQL Editor -> Run.
