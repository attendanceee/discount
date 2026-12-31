-- KRITI 2027 — Extend eligible ID prefixes to include KORG- (Organisers, reverse IDs from 9999)
-- 100% PII-free schema migration (zero organiser or delegate rows stored in Git).

begin;

-- 1. Replace CHECK constraint on public.delegates(ref) dynamically regardless of auto-generated name
do $$
declare
  v_conname text;
begin
  select c.conname
    into v_conname
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
   where n.nspname = 'public'
     and t.relname = 'delegates'
     and c.contype = 'c'
     and pg_get_constraintdef(c.oid) like '%KACT|KPAS|KPGD%';

  if v_conname is not null then
    execute format('alter table public.delegates drop constraint %I', v_conname);
  end if;
end $$;

alter table public.delegates
  drop constraint if exists delegates_ref_format_check;

alter table public.delegates
  add constraint delegates_ref_format_check
  check (ref = upper(btrim(ref)) and ref ~ '^(KACT|KPAS|KPGD|KORG)-[0-9]+$');

-- 2. Extend parse_delegate_input() to accept KORG-XXXX (and bare digits like 9999)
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

  if v_clean ~ '^(KACT|KPAS|KPGD|KORG)-[0-9]{1,6}$' then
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

-- 3. Extend admin_dashboard_stats() to include KORG prefix count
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
  v_korg_count int := 0;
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
    count(*) filter (where is_active and ref like 'KPGD-%'),
    count(*) filter (where is_active and ref like 'KORG-%')
  into v_total_delegates, v_active_delegates, v_kact_count, v_kpas_count, v_kpgd_count, v_korg_count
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
    'prefix_counts', jsonb_build_object(
      'KACT', v_kact_count,
      'KPAS', v_kpas_count,
      'KPGD', v_kpgd_count,
      'KORG', v_korg_count
    ),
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

commit;
