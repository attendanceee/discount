import { useCallback, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '../services/supabaseClient';
import type { StaffProfile } from '../types/domain';

interface AuthState {
  session: Session | null;
  profile: StaffProfile | null;
  loading: boolean;
  error: string | null;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

export function useAuth(): AuthState {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<StaffProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);
  const [error, setError] = useState<string | null>(null);

  const loadProfile = useCallback(async (userId: string) => {
    const { data, error: profErr } = await supabase
      .from('profiles')
      .select('id, username, display_name, email, auth_provider, role, is_active, created_at, updated_at')
      .eq('id', userId)
      .maybeSingle();

    if (profErr) {
      setError('Could not load account profile.');
      setProfile(null);
      return;
    }
    setError(null);
    setProfile((data as StaffProfile | null) ?? null);
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      if (import.meta.env.DEV) {
        let unsubscribe: (() => void) | undefined;
        let mounted = true;
        import('../dev/sandboxPreview').then((mod) => {
          if (!mounted) return;
          const sync = () => {
            const st = mod.getSandboxState();
            setSession(st.session);
            setProfile(st.profile);
            setError(null);
            setLoading(false);
          };
          sync();
          unsubscribe = mod.subscribeSandboxRole(sync);
        });
        return () => {
          mounted = false;
          unsubscribe?.();
        };
      }
      setLoading(false);
      return;
    }

    let mounted = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      if (data.session?.user) {
        await loadProfile(data.session.user.id);
      }
      if (mounted) setLoading(false);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (nextSession?.user) {
        setLoading(true);
        loadProfile(nextSession.user.id).finally(() => {
          if (mounted) setLoading(false);
        });
      } else {
        setProfile(null);
        setLoading(false);
      }
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [loadProfile]);

  const refreshProfile = useCallback(async () => {
    if (session?.user) {
      await loadProfile(session.user.id);
    }
  }, [session, loadProfile]);

  const signOut = useCallback(async () => {
    if (import.meta.env.DEV && !isSupabaseConfigured) {
      const mod = await import('../dev/sandboxPreview');
      mod.setSandboxRole(null);
      setProfile(null);
      setSession(null);
      return;
    }
    await supabase.auth.signOut();
    setProfile(null);
    setSession(null);
  }, []);

  return { session, profile, loading, error, refreshProfile, signOut };
}
