import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export const STAFF_EMAIL_DOMAIN = (
  process.env.STAFF_EMAIL_DOMAIN ||
  process.env.VITE_STAFF_EMAIL_DOMAIN ||
  'staff.kritikmc.internal'
)
  .trim()
  .toLowerCase();

export interface VerifiedAdmin {
  id: string;
  email: string;
  display_name: string;
}

function detectAnonJwtRole(key: string): boolean {
  const parts = key.split('.');
  if (parts.length !== 3) return false;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as { role?: unknown };
    return payload.role === 'anon';
  } catch {
    return false;
  }
}

export function getAdminClient(): SupabaseClient {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey) {
    throw new Error('Server is missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.');
  }

  if (detectAnonJwtRole(serviceRoleKey)) {
    throw new Error(
      'Server misconfiguration: SUPABASE_SERVICE_ROLE_KEY is set to the public anon key instead of service_role.',
    );
  }

  return createClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

export function usernameToSyntheticEmail(username: string): string {
  const clean = username.trim().toLowerCase();
  return `${clean}@${STAFF_EMAIL_DOMAIN}`;
}

export async function requireAdmin(
  req: VercelRequest,
  res: VercelResponse,
): Promise<{ admin: SupabaseClient; caller: VerifiedAdmin } | null> {
  let admin: SupabaseClient;
  try {
    admin = getAdminClient();
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Server configuration error.' });
    return null;
  }

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing Authorization bearer token.' });
    return null;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Empty Authorization token.' });
    return null;
  }

  const { data: userData, error: userErr } = await admin.auth.getUser(token);
  if (userErr || !userData.user) {
    res.status(401).json({ error: 'Invalid or expired session.' });
    return null;
  }

  const { data: profile, error: profErr } = await admin
    .from('profiles')
    .select('id, email, display_name, role, is_active')
    .eq('id', userData.user.id)
    .maybeSingle();

  if (profErr) {
    res.status(500).json({
      error: `Database error reading admin profile (${profErr.code || 'unknown'}). Check Supabase grants and SUPABASE_SERVICE_ROLE_KEY.`,
    });
    return null;
  }

  if (!profile || !profile.is_active || profile.role !== 'admin') {
    res.status(403).json({ error: 'Admin access required.' });
    return null;
  }

  return {
    admin,
    caller: {
      id: profile.id as string,
      email: profile.email as string,
      display_name: profile.display_name as string,
    },
  };
}
