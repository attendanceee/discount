import { isSupabaseConfigured, supabase } from './supabaseClient';
import type { ClaimRpcResponse, EntryMethod, ServerIstStatus } from '../types/domain';

export async function fetchServerIstStatus(): Promise<ServerIstStatus> {
  if (import.meta.env.DEV && !isSupabaseConfigured) {
    const mod = await import('../dev/sandboxPreview');
    return mod.sandboxServerIstStatus();
  }
  const { data, error } = await supabase.rpc('get_server_ist_time');
  if (error || !data) {
    throw new Error(error?.message || 'Unable to sync server IST time.');
  }
  return data as ServerIstStatus;
}

export async function lookupDelegate(
  input: string,
  entryMethod: EntryMethod,
): Promise<ClaimRpcResponse> {
  if (import.meta.env.DEV && !isSupabaseConfigured) {
    const mod = await import('../dev/sandboxPreview');
    return mod.sandboxLookupDelegate(input);
  }
  const { data, error } = await supabase.rpc('lookup_delegate_for_claim', {
    p_input: input,
    p_entry_method: entryMethod,
  });
  if (error || !data) {
    throw new Error(error?.message || 'Lookup failed. Check connection.');
  }
  return data as ClaimRpcResponse;
}

export async function redeemToken(
  input: string,
  entryMethod: EntryMethod,
  clientRequestId: string,
): Promise<ClaimRpcResponse> {
  if (import.meta.env.DEV && !isSupabaseConfigured) {
    const mod = await import('../dev/sandboxPreview');
    return mod.sandboxRedeemToken(input, entryMethod, clientRequestId);
  }
  const { data, error } = await supabase.rpc('redeem_daily_token', {
    p_input: input,
    p_entry_method: entryMethod,
    p_client_request_id: clientRequestId,
  });
  if (error || !data) {
    throw new Error(error?.message || 'Could not complete claim. Please retry.');
  }
  return data as ClaimRpcResponse;
}
