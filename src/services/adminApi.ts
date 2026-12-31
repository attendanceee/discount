import { isSupabaseConfigured, supabase } from './supabaseClient';
import type {
  AllowlistEntry,
  AppSettings,
  ClaimLogRow,
  DashboardStats,
  DelegateMinimalRecord,
  ImportResult,
  MinimalImportRow,
  StaffProfile,
} from '../types/domain';

async function getAccessToken(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Not authenticated.');
  return token;
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const token = await getAccessToken();
  const res = await fetch(path, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(init?.headers ?? {}),
    },
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = (payload as { error?: string }).error || `Request failed (${res.status})`;
    throw new Error(message);
  }
  return payload as T;
}

export async function fetchDashboardStats(dateIst?: string): Promise<DashboardStats> {
  if (import.meta.env.DEV && !isSupabaseConfigured) {
    const mod = await import('../dev/sandboxPreview');
    return mod.sandboxDashboardStats(dateIst);
  }
  const { data, error } = await supabase.rpc('admin_dashboard_stats', {
    p_date: dateIst ?? null,
  });
  if (error || !data) {
    throw new Error(error?.message || 'Failed to load dashboard stats.');
  }
  return data as DashboardStats;
}

export async function fetchClaimLogs(options: {
  dateIst?: string;
  search?: string;
  limit?: number;
  offset?: number;
}): Promise<{ rows: ClaimLogRow[]; total: number }> {
  if (import.meta.env.DEV && !isSupabaseConfigured) {
    const mod = await import('../dev/sandboxPreview');
    return mod.sandboxFetchClaimLogs(options);
  }
  const limit = options.limit ?? 50;
  const offset = options.offset ?? 0;

  let query = supabase
    .from('token_claims')
    .select(
      `
      id,
      claim_date_ist,
      token_seq,
      claimed_at,
      entry_method,
      raw_input_kind,
      delegates!inner ( ref, numeric_id, name ),
      profiles!inner ( display_name, username, email, role )
    `,
      { count: 'exact' },
    )
    .order('claimed_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (options.dateIst) {
    query = query.eq('claim_date_ist', options.dateIst);
  }

  const trimmedSearch = options.search?.trim();
  if (trimmedSearch) {
    const safe = trimmedSearch.replace(/[%_,()]/g, '');
    if (safe) {
      query = query.or(
        `ref.ilike.%${safe}%,numeric_id.ilike.%${safe}%,name.ilike.%${safe}%`,
        { referencedTable: 'delegates' },
      );
    }
  }

  const { data, error, count } = await query;
  if (error) {
    throw new Error(error.message);
  }

  type JoinedRow = {
    id: number;
    claim_date_ist: string;
    token_seq: number;
    claimed_at: string;
    entry_method: 'qr_scan' | 'manual_entry';
    raw_input_kind: 'prefixed_ref' | 'numeric_only';
    delegates: { ref: string; numeric_id: string; name: string } | Array<{ ref: string; numeric_id: string; name: string }>;
    profiles:
      | { display_name: string; username: string | null; email: string; role: 'admin' | 'hospitality' | 'pending' }
      | Array<{ display_name: string; username: string | null; email: string; role: 'admin' | 'hospitality' | 'pending' }>;
  };

  const rows: ClaimLogRow[] = ((data ?? []) as JoinedRow[]).map((row) => {
    const del = Array.isArray(row.delegates) ? row.delegates[0] : row.delegates;
    const prof = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
    return {
      id: row.id,
      claim_date_ist: row.claim_date_ist,
      token_seq: row.token_seq,
      claimed_at: row.claimed_at,
      entry_method: row.entry_method,
      raw_input_kind: row.raw_input_kind,
      delegate_ref: del?.ref ?? '',
      delegate_numeric_id: del?.numeric_id ?? '',
      delegate_name: del?.name ?? '',
      staff_display_name: prof?.display_name ?? '',
      staff_username: prof?.username ?? null,
      staff_email: prof?.email ?? '',
      staff_role: prof?.role ?? 'hospitality',
    };
  });

  return { rows, total: count ?? rows.length };
}

export async function fetchAllClaimsForExport(dateIst?: string): Promise<ClaimLogRow[]> {
  const collected: ClaimLogRow[] = [];
  const pageSize = 500;
  let offset = 0;
  while (true) {
    const { rows, total } = await fetchClaimLogs({ dateIst, limit: pageSize, offset });
    collected.push(...rows);
    offset += rows.length;
    if (rows.length < pageSize || collected.length >= total || offset >= 20000) break;
  }
  return collected;
}

export async function fetchDelegates(options: {
  search?: string;
  prefix?: 'ALL' | 'KACT' | 'KPAS' | 'KPGD' | 'KORG';
  status?: 'ALL' | 'ACTIVE' | 'DISABLED';
  limit?: number;
  offset?: number;
}): Promise<{ rows: DelegateMinimalRecord[]; total: number }> {
  if (import.meta.env.DEV && !isSupabaseConfigured) {
    const mod = await import('../dev/sandboxPreview');
    return mod.sandboxFetchDelegates(options);
  }
  const limit = options.limit ?? 50;
  const offset = options.offset ?? 0;

  let query = supabase
    .from('delegates')
    .select('id, ref, numeric_id, name, is_active, imported_at, updated_at', { count: 'exact' })
    .order('numeric_id', { ascending: true })
    .range(offset, offset + limit - 1);

  if (options.prefix && options.prefix !== 'ALL') {
    query = query.like('ref', `${options.prefix}-%`);
  }
  if (options.status === 'ACTIVE') {
    query = query.eq('is_active', true);
  } else if (options.status === 'DISABLED') {
    query = query.eq('is_active', false);
  }
  const safe = options.search?.trim().replace(/[%_,()]/g, '');
  if (safe) {
    query = query.or(`ref.ilike.%${safe}%,numeric_id.ilike.%${safe}%,name.ilike.%${safe}%`);
  }

  const { data, error, count } = await query;
  if (error) throw new Error(error.message);
  return {
    rows: (data ?? []) as DelegateMinimalRecord[],
    total: count ?? 0,
  };
}

export async function toggleDelegateActive(id: number, isActive: boolean): Promise<void> {
  if (import.meta.env.DEV && !isSupabaseConfigured) {
    const mod = await import('../dev/sandboxPreview');
    return mod.sandboxToggleDelegateActive(id, isActive);
  }
  const { error } = await supabase.from('delegates').update({ is_active: isActive }).eq('id', id);
  if (error) throw new Error(error.message);
}

export async function fetchAppSettings(): Promise<AppSettings> {
  if (import.meta.env.DEV && !isSupabaseConfigured) {
    const mod = await import('../dev/sandboxPreview');
    return mod.sandboxFetchSettings();
  }
  const { data, error } = await supabase.from('app_settings').select('*').eq('id', 1).single();
  if (error || !data) throw new Error(error?.message || 'Failed to load settings.');
  return data as AppSettings;
}

export async function updateAppSettings(patch: Partial<Omit<AppSettings, 'id' | 'updated_at'>>): Promise<AppSettings> {
  if (import.meta.env.DEV && !isSupabaseConfigured) {
    const mod = await import('../dev/sandboxPreview');
    return mod.sandboxUpdateSettings(patch);
  }
  const { data, error } = await supabase
    .from('app_settings')
    .update(patch)
    .eq('id', 1)
    .select('*')
    .single();
  if (error || !data) throw new Error(error?.message || 'Failed to update settings.');
  return data as AppSettings;
}

export async function fetchStaffDirectory(): Promise<{
  profiles: StaffProfile[];
  allowlist: AllowlistEntry[];
}> {
  if (import.meta.env.DEV && !isSupabaseConfigured) {
    const mod = await import('../dev/sandboxPreview');
    return mod.sandboxFetchStaffDirectory();
  }
  return apiFetch('/api/admin/users', { method: 'GET' });
}

export async function createPasswordStaff(input: {
  username: string;
  displayName: string;
  password: string;
  role: 'admin' | 'hospitality';
}): Promise<void> {
  if (import.meta.env.DEV && !isSupabaseConfigured) {
    const mod = await import('../dev/sandboxPreview');
    return mod.sandboxCreateStaff(input);
  }
  await apiFetch('/api/admin/users', {
    method: 'POST',
    body: JSON.stringify({ mode: 'create_password_user', ...input }),
  });
}

export async function addGoogleAllowlist(input: {
  email: string;
  displayName: string;
  role: 'admin' | 'hospitality';
}): Promise<void> {
  if (import.meta.env.DEV && !isSupabaseConfigured) {
    const mod = await import('../dev/sandboxPreview');
    return mod.sandboxAddAllowlist(input);
  }
  await apiFetch('/api/admin/users', {
    method: 'POST',
    body: JSON.stringify({ mode: 'add_allowlist', ...input }),
  });
}

export async function updateStaffProfile(input: {
  id: string;
  role?: 'admin' | 'hospitality' | 'pending';
  isActive?: boolean;
  displayName?: string;
  newPassword?: string;
}): Promise<void> {
  if (import.meta.env.DEV && !isSupabaseConfigured) {
    const mod = await import('../dev/sandboxPreview');
    return mod.sandboxUpdateStaff(input);
  }
  await apiFetch('/api/admin/users', {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export async function removeGoogleAllowlist(email: string): Promise<void> {
  if (import.meta.env.DEV && !isSupabaseConfigured) {
    const mod = await import('../dev/sandboxPreview');
    return mod.sandboxRemoveAllowlist(email);
  }
  await apiFetch(`/api/admin/users?email=${encodeURIComponent(email)}`, { method: 'DELETE' });
}

export async function submitMinimalImport(
  mode: 'dry_run' | 'commit',
  delegates: MinimalImportRow[],
): Promise<ImportResult> {
  if (import.meta.env.DEV && !isSupabaseConfigured) {
    const mod = await import('../dev/sandboxPreview');
    return mod.sandboxImport(mode, delegates);
  }
  return apiFetch<ImportResult>('/api/admin/import-delegates', {
    method: 'POST',
    body: JSON.stringify({ mode, delegates }),
  });
}
