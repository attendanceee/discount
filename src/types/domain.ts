export type AppRole = 'admin' | 'hospitality' | 'pending';
export type AuthProviderKind = 'password' | 'google';
export type EntryMethod = 'qr_scan' | 'manual_entry';

export interface StaffProfile {
  id: string;
  username: string | null;
  display_name: string;
  email: string;
  auth_provider: AuthProviderKind;
  role: AppRole;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface AllowlistEntry {
  email: string;
  display_name: string;
  role: 'admin' | 'hospitality';
  created_at: string;
}

export interface ServerIstStatus {
  ist_now_iso: string;
  ist_date: string;
  next_midnight_ist_iso: string;
  epoch_ms: number;
  scanning_enabled: boolean;
  daily_token_limit: number;
  enforce_active_window: boolean;
  active_from_date: string;
  active_until_date: string;
  within_active_window: boolean;
}

export type ClaimRpcStatus =
  | 'ELIGIBLE'
  | 'COMPLETED'
  | 'ALREADY_CLAIMED'
  | 'NOT_FOUND'
  | 'INELIGIBLE'
  | 'SCANNING_PAUSED'
  | 'WINDOW_CLOSED'
  | 'RATE_LIMITED';

export interface ClaimRpcResponse {
  status: ClaimRpcStatus;
  delegate_name: string | null;
  delegate_ref: string | null;
}

export interface DelegateMinimalRecord {
  id: number;
  ref: string;
  numeric_id: string;
  name: string;
  is_active: boolean;
  imported_at: string;
  updated_at: string;
}

export interface ClaimLogRow {
  id: number;
  claim_date_ist: string;
  token_seq: number;
  claimed_at: string;
  entry_method: EntryMethod;
  raw_input_kind: 'prefixed_ref' | 'numeric_only';
  delegate_ref: string;
  delegate_numeric_id: string;
  delegate_name: string;
  staff_display_name: string;
  staff_username: string | null;
  staff_email: string;
  staff_role: AppRole;
}

export interface DashboardStats {
  date_ist: string;
  daily_token_limit: number;
  total_delegates: number;
  active_delegates: number;
  prefix_counts: {
    KACT: number;
    KPAS: number;
    KPGD: number;
    KORG: number;
  };
  claims_on_date: number;
  unique_served_on_date: number;
  total_capacity_on_date: number;
  remaining_on_date: number;
  qr_claims: number;
  manual_claims: number;
  hourly: Array<{ hour: number; count: number }>;
  by_staff: Array<{
    staff_id: string;
    display_name: string;
    username: string | null;
    role: AppRole;
    total_claims: number;
    qr_claims: number;
    manual_claims: number;
  }>;
}

export interface AppSettings {
  id: number;
  scanning_enabled: boolean;
  daily_token_limit: number;
  enforce_active_window: boolean;
  active_from_date: string;
  active_until_date: string;
  updated_at: string;
}

export interface MinimalImportRow {
  ref: string;
  numeric_id: string;
  name: string;
}

export interface ImportResult {
  mode: 'dry_run' | 'commit';
  total_incoming: number;
  new_count: number;
  updated_count: number;
  unchanged_count: number;
  collisions: Array<{ ref: string; numeric_id: string; reason: string }>;
}
