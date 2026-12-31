/**
 * Strictly DEV-only in-memory role preview sandbox.
 * Activated ONLY when `import.meta.env.DEV && !isSupabaseConfigured`.
 * Contains zero real delegate data and zero login credentials.
 * Completely tree-shaken out of production `vite build` output.
 */
import type { Session } from '@supabase/supabase-js';
import type {
  AllowlistEntry,
  AppSettings,
  ClaimLogRow,
  ClaimRpcResponse,
  DashboardStats,
  DelegateMinimalRecord,
  EntryMethod,
  ImportResult,
  MinimalImportRow,
  ServerIstStatus,
  StaffProfile,
} from '../types/domain';
import { getIstDateKey } from '../utils/istTime';
import { parseDelegateInput } from '../utils/refParser';

type SandboxRole = 'admin' | 'hospitality' | 'pending' | null;
type Listener = (role: SandboxRole) => void;

const listeners = new Set<Listener>();
let activeRole: SandboxRole = null;

function todayIst(): string {
  return getIstDateKey(Date.now());
}

const nowIso = () => new Date().toISOString();

const profiles: StaffProfile[] = [
  {
    id: 'sandbox-admin',
    username: null,
    display_name: 'Preview Admin',
    email: 'preview-admin@example.invalid',
    auth_provider: 'google',
    role: 'admin',
    is_active: true,
    created_at: nowIso(),
    updated_at: nowIso(),
  },
  {
    id: 'sandbox-hospitality',
    username: 'desk_preview',
    display_name: 'Preview Hospitality Desk',
    email: 'preview-desk@example.invalid',
    auth_provider: 'password',
    role: 'hospitality',
    is_active: true,
    created_at: nowIso(),
    updated_at: nowIso(),
  },
  {
    id: 'sandbox-pending',
    username: null,
    display_name: 'Preview Pending User',
    email: 'preview-pending@example.invalid',
    auth_provider: 'google',
    role: 'pending',
    is_active: false,
    created_at: nowIso(),
    updated_at: nowIso(),
  },
];

let allowlist: AllowlistEntry[] = [
  {
    email: 'preview-admin@example.invalid',
    display_name: 'Preview Admin',
    role: 'admin',
    created_at: nowIso(),
  },
];

let nextDelegateId = 8;
let delegates: DelegateMinimalRecord[] = [
  { id: 1, ref: 'KACT-9001', numeric_id: '9001', name: 'Alex Rivera', is_active: true, imported_at: nowIso(), updated_at: nowIso() },
  { id: 2, ref: 'KACT-9002', numeric_id: '9002', name: 'Priya Nair', is_active: true, imported_at: nowIso(), updated_at: nowIso() },
  { id: 3, ref: 'KACT-9003', numeric_id: '9003', name: 'Sam Patel', is_active: true, imported_at: nowIso(), updated_at: nowIso() },
  { id: 4, ref: 'KPAS-9004', numeric_id: '9004', name: 'Jordan Rao', is_active: true, imported_at: nowIso(), updated_at: nowIso() },
  { id: 5, ref: 'KPGD-9005', numeric_id: '9005', name: 'Dr. Maya Iyer', is_active: true, imported_at: nowIso(), updated_at: nowIso() },
  { id: 6, ref: 'KACT-9006', numeric_id: '9006', name: 'Disabled Demo', is_active: false, imported_at: nowIso(), updated_at: nowIso() },
  { id: 7, ref: 'KORG-9999', numeric_id: '9999', name: 'Demo Organiser', is_active: true, imported_at: nowIso(), updated_at: nowIso() },
];

let nextClaimId = 2;
const claims: Array<{
  id: number;
  delegate_id: number;
  staff_id: string;
  claim_date_ist: string;
  token_seq: number;
  claimed_at: string;
  entry_method: EntryMethod;
  raw_input_kind: 'prefixed_ref' | 'numeric_only';
  client_request_id: string;
}> = [
  {
    id: 1,
    delegate_id: 2,
    staff_id: 'sandbox-hospitality',
    claim_date_ist: todayIst(),
    token_seq: 1,
    claimed_at: new Date(Date.now() - 25 * 60 * 1000).toISOString(),
    entry_method: 'qr_scan',
    raw_input_kind: 'prefixed_ref',
    client_request_id: 'sandbox-seed-claim-1',
  },
];

let settings: AppSettings = {
  id: 1,
  scanning_enabled: true,
  daily_token_limit: 1,
  enforce_active_window: true,
  active_from_date: '2026-12-31',
  active_until_date: '2027-01-31',
  updated_at: nowIso(),
};

function findDelegate(raw: string): { delegate: DelegateMinimalRecord | null; rawKind: 'prefixed_ref' | 'numeric_only' } {
  const parsed = parseDelegateInput(raw);
  if (!parsed) return { delegate: null, rawKind: 'prefixed_ref' };
  const found =
    delegates.find((d) =>
      parsed.canonicalRef ? d.ref === parsed.canonicalRef : d.numeric_id === parsed.numericId,
    ) ?? null;
  return { delegate: found, rawKind: parsed.kind };
}

function isWithinWindow(dateIst: string): boolean {
  if (!settings.enforce_active_window) return true;
  return dateIst >= settings.active_from_date && dateIst <= settings.active_until_date;
}

export function getSandboxState(): { role: SandboxRole; session: Session | null; profile: StaffProfile | null } {
  if (!activeRole) return { role: null, session: null, profile: null };
  const prof = profiles.find((p) => p.role === activeRole) ?? profiles[0];
  const session = {
    access_token: 'sandbox-dev-token',
    user: { id: prof.id, email: prof.email },
  } as unknown as Session;
  return { role: activeRole, session, profile: prof };
}

export function setSandboxRole(role: SandboxRole): void {
  activeRole = role;
  listeners.forEach((cb) => cb(role));
}

export function subscribeSandboxRole(cb: Listener): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export async function sandboxServerIstStatus(): Promise<ServerIstStatus> {
  const now = Date.now();
  const date = getIstDateKey(now);
  return {
    ist_now_iso: new Date(now).toISOString(),
    ist_date: date,
    next_midnight_ist_iso: new Date(now + 3600_000).toISOString(),
    epoch_ms: now,
    scanning_enabled: settings.scanning_enabled,
    daily_token_limit: settings.daily_token_limit,
    enforce_active_window: settings.enforce_active_window,
    active_from_date: settings.active_from_date,
    active_until_date: settings.active_until_date,
    within_active_window: isWithinWindow(date),
  };
}

export async function sandboxLookupDelegate(raw: string): Promise<ClaimRpcResponse> {
  const date = todayIst();
  if (!settings.scanning_enabled) return { status: 'SCANNING_PAUSED', delegate_name: null, delegate_ref: null };
  if (!isWithinWindow(date)) return { status: 'WINDOW_CLOSED', delegate_name: null, delegate_ref: null };

  const { delegate } = findDelegate(raw);
  if (!delegate) return { status: 'NOT_FOUND', delegate_name: null, delegate_ref: null };
  if (!delegate.is_active) return { status: 'INELIGIBLE', delegate_name: null, delegate_ref: null };

  const used = claims.filter((c) => c.delegate_id === delegate.id && c.claim_date_ist === date).length;
  if (used >= settings.daily_token_limit) {
    return { status: 'ALREADY_CLAIMED', delegate_name: delegate.name, delegate_ref: delegate.ref };
  }
  return { status: 'ELIGIBLE', delegate_name: delegate.name, delegate_ref: null };
}

export async function sandboxRedeemToken(
  raw: string,
  entryMethod: EntryMethod,
  clientRequestId: string,
): Promise<ClaimRpcResponse> {
  const existingReq = claims.find((c) => c.client_request_id === clientRequestId);
  if (existingReq) {
    const d = delegates.find((x) => x.id === existingReq.delegate_id);
    return { status: 'COMPLETED', delegate_name: d?.name ?? null, delegate_ref: null };
  }

  const date = todayIst();
  if (!settings.scanning_enabled) return { status: 'SCANNING_PAUSED', delegate_name: null, delegate_ref: null };
  if (!isWithinWindow(date)) return { status: 'WINDOW_CLOSED', delegate_name: null, delegate_ref: null };

  const { delegate, rawKind } = findDelegate(raw);
  if (!delegate) return { status: 'NOT_FOUND', delegate_name: null, delegate_ref: null };
  if (!delegate.is_active) return { status: 'INELIGIBLE', delegate_name: null, delegate_ref: null };

  const used = claims.filter((c) => c.delegate_id === delegate.id && c.claim_date_ist === date).length;
  if (used >= settings.daily_token_limit) {
    return { status: 'ALREADY_CLAIMED', delegate_name: delegate.name, delegate_ref: delegate.ref };
  }

  const actor = profiles.find((p) => p.role === activeRole) ?? profiles[1];
  claims.push({
    id: nextClaimId++,
    delegate_id: delegate.id,
    staff_id: actor.id,
    claim_date_ist: date,
    token_seq: used + 1,
    claimed_at: nowIso(),
    entry_method: entryMethod,
    raw_input_kind: rawKind,
    client_request_id: clientRequestId,
  });

  return { status: 'COMPLETED', delegate_name: delegate.name, delegate_ref: null };
}

export async function sandboxDashboardStats(dateIst?: string): Promise<DashboardStats> {
  const targetDate = dateIst || todayIst();
  const activeDelegates = delegates.filter((d) => d.is_active);
  const dayClaims = claims.filter((c) => c.claim_date_ist === targetDate);
  const uniqueIds = new Set(dayClaims.map((c) => c.delegate_id));
  const totalCap = activeDelegates.length * settings.daily_token_limit;

  const hourlyMap = new Map<number, number>();
  const staffMap = new Map<string, { total: number; qr: number; manual: number }>();

  for (const c of dayClaims) {
    const istHour = Number(
      new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Kolkata',
        hour: '2-digit',
        hour12: false,
      }).format(new Date(c.claimed_at)),
    );
    hourlyMap.set(istHour, (hourlyMap.get(istHour) ?? 0) + 1);

    const prev = staffMap.get(c.staff_id) ?? { total: 0, qr: 0, manual: 0 };
    prev.total += 1;
    if (c.entry_method === 'qr_scan') prev.qr += 1;
    else prev.manual += 1;
    staffMap.set(c.staff_id, prev);
  }

  return {
    date_ist: targetDate,
    daily_token_limit: settings.daily_token_limit,
    total_delegates: delegates.length,
    active_delegates: activeDelegates.length,
    prefix_counts: {
      KACT: activeDelegates.filter((d) => d.ref.startsWith('KACT-')).length,
      KPAS: activeDelegates.filter((d) => d.ref.startsWith('KPAS-')).length,
      KPGD: activeDelegates.filter((d) => d.ref.startsWith('KPGD-')).length,
      KORG: activeDelegates.filter((d) => d.ref.startsWith('KORG-')).length,
    },
    claims_on_date: dayClaims.length,
    unique_served_on_date: uniqueIds.size,
    total_capacity_on_date: totalCap,
    remaining_on_date: Math.max(0, totalCap - dayClaims.length),
    qr_claims: dayClaims.filter((c) => c.entry_method === 'qr_scan').length,
    manual_claims: dayClaims.filter((c) => c.entry_method === 'manual_entry').length,
    hourly: [...hourlyMap.entries()].map(([hour, count]) => ({ hour, count })),
    by_staff: [...staffMap.entries()].map(([staffId, counts]) => {
      const p = profiles.find((x) => x.id === staffId);
      return {
        staff_id: staffId,
        display_name: p?.display_name ?? 'Preview Staff',
        username: p?.username ?? null,
        role: p?.role ?? 'hospitality',
        total_claims: counts.total,
        qr_claims: counts.qr,
        manual_claims: counts.manual,
      };
    }),
  };
}

export async function sandboxFetchClaimLogs(options: {
  dateIst?: string;
  search?: string;
  limit?: number;
  offset?: number;
}): Promise<{ rows: ClaimLogRow[]; total: number }> {
  const q = options.search?.trim().toLowerCase() ?? '';
  const joined: ClaimLogRow[] = claims
    .filter((c) => (!options.dateIst ? true : c.claim_date_ist === options.dateIst))
    .sort((a, b) => b.claimed_at.localeCompare(a.claimed_at))
    .map((c) => {
      const d = delegates.find((x) => x.id === c.delegate_id)!;
      const p = profiles.find((x) => x.id === c.staff_id) ?? profiles[1];
      return {
        id: c.id,
        claim_date_ist: c.claim_date_ist,
        token_seq: c.token_seq,
        claimed_at: c.claimed_at,
        entry_method: c.entry_method,
        raw_input_kind: c.raw_input_kind,
        delegate_ref: d.ref,
        delegate_numeric_id: d.numeric_id,
        delegate_name: d.name,
        staff_display_name: p.display_name,
        staff_username: p.username,
        staff_email: p.email,
        staff_role: p.role,
      };
    })
    .filter(
      (r) =>
        !q ||
        r.delegate_ref.toLowerCase().includes(q) ||
        r.delegate_numeric_id.toLowerCase().includes(q) ||
        r.delegate_name.toLowerCase().includes(q),
    );

  const offset = options.offset ?? 0;
  const limit = options.limit ?? 50;
  return { rows: joined.slice(offset, offset + limit), total: joined.length };
}

export async function sandboxFetchDelegates(options: {
  search?: string;
  prefix?: 'ALL' | 'KACT' | 'KPAS' | 'KPGD' | 'KORG';
  status?: 'ALL' | 'ACTIVE' | 'DISABLED';
  limit?: number;
  offset?: number;
}): Promise<{ rows: DelegateMinimalRecord[]; total: number }> {
  const q = options.search?.trim().toLowerCase() ?? '';
  const filtered = delegates
    .filter((d) => (!options.prefix || options.prefix === 'ALL' ? true : d.ref.startsWith(`${options.prefix}-`)))
    .filter((d) =>
      options.status === 'ACTIVE' ? d.is_active : options.status === 'DISABLED' ? !d.is_active : true,
    )
    .filter(
      (d) =>
        !q ||
        d.ref.toLowerCase().includes(q) ||
        d.numeric_id.toLowerCase().includes(q) ||
        d.name.toLowerCase().includes(q),
    )
    .sort((a, b) => a.numeric_id.localeCompare(b.numeric_id));

  const offset = options.offset ?? 0;
  const limit = options.limit ?? 50;
  return { rows: filtered.slice(offset, offset + limit), total: filtered.length };
}

export async function sandboxToggleDelegateActive(id: number, isActive: boolean): Promise<void> {
  delegates = delegates.map((d) => (d.id === id ? { ...d, is_active: isActive, updated_at: nowIso() } : d));
}

export async function sandboxFetchSettings(): Promise<AppSettings> {
  return { ...settings };
}

export async function sandboxUpdateSettings(
  patch: Partial<Omit<AppSettings, 'id' | 'updated_at'>>,
): Promise<AppSettings> {
  settings = { ...settings, ...patch, updated_at: nowIso() };
  return { ...settings };
}

export async function sandboxFetchStaffDirectory(): Promise<{
  profiles: StaffProfile[];
  allowlist: AllowlistEntry[];
}> {
  return {
    profiles: profiles.map((p) => ({ ...p })),
    allowlist: allowlist.map((a) => ({ ...a })),
  };
}

export async function sandboxCreateStaff(input: {
  username: string;
  displayName: string;
  role: 'admin' | 'hospitality';
}): Promise<void> {
  profiles.push({
    id: `sandbox-staff-${Date.now()}`,
    username: input.username,
    display_name: input.displayName,
    email: `${input.username}@example.invalid`,
    auth_provider: 'password',
    role: input.role,
    is_active: true,
    created_at: nowIso(),
    updated_at: nowIso(),
  });
}

export async function sandboxAddAllowlist(input: {
  email: string;
  displayName: string;
  role: 'admin' | 'hospitality';
}): Promise<void> {
  allowlist = [
    ...allowlist.filter((a) => a.email !== input.email),
    { email: input.email, display_name: input.displayName, role: input.role, created_at: nowIso() },
  ];
}

export async function sandboxRemoveAllowlist(email: string): Promise<void> {
  allowlist = allowlist.filter((a) => a.email !== email);
}

export async function sandboxUpdateStaff(input: {
  id: string;
  role?: 'admin' | 'hospitality' | 'pending';
  isActive?: boolean;
  displayName?: string;
}): Promise<void> {
  const idx = profiles.findIndex((p) => p.id === input.id);
  if (idx === -1) return;
  profiles[idx] = {
    ...profiles[idx],
    ...(input.role ? { role: input.role } : {}),
    ...(input.isActive !== undefined ? { is_active: input.isActive } : {}),
    ...(input.displayName ? { display_name: input.displayName } : {}),
    updated_at: nowIso(),
  };
}

export async function sandboxImport(
  mode: 'dry_run' | 'commit',
  incoming: MinimalImportRow[],
): Promise<ImportResult> {
  let newCount = 0;
  let updatedCount = 0;
  let unchangedCount = 0;
  const collisions: ImportResult['collisions'] = [];

  for (const row of incoming) {
    const byRef = delegates.find((d) => d.ref === row.ref);
    const byNum = delegates.find((d) => d.numeric_id === row.numeric_id && d.ref !== row.ref);
    if (byNum) {
      collisions.push({ ref: row.ref, numeric_id: row.numeric_id, reason: `Collides with ${byNum.ref}` });
      continue;
    }
    if (!byRef) {
      newCount += 1;
      if (mode === 'commit') {
        delegates.push({
          id: nextDelegateId++,
          ref: row.ref,
          numeric_id: row.numeric_id,
          name: row.name,
          is_active: true,
          imported_at: nowIso(),
          updated_at: nowIso(),
        });
      }
    } else if (byRef.name !== row.name) {
      updatedCount += 1;
      if (mode === 'commit') {
        byRef.name = row.name;
        byRef.updated_at = nowIso();
      }
    } else {
      unchangedCount += 1;
    }
  }

  return {
    mode,
    total_incoming: incoming.length,
    new_count: newCount,
    updated_count: updatedCount,
    unchanged_count: unchangedCount,
    collisions,
  };
}
