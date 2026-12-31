import React, { useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { identifierToAuthEmail, isSupabaseConfigured, supabase } from '../services/supabaseClient';
import { Footer } from '../components/layout/Footer';

export function LoginPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSupabaseConfigured) {
      setError('Supabase environment variables are not configured.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const email = identifierToAuthEmail(username);
      const { error: authErr } = await supabase.auth.signInWithPassword({ email, password });
      if (authErr) {
        setError('Invalid username or password.');
      }
    } catch {
      setError('Sign-in failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    if (!isSupabaseConfigured) {
      setError('Supabase environment variables are not configured.');
      return;
    }
    setError(null);
    setGoogleLoading(true);
    const { error: authErr } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/`,
      },
    });
    if (authErr) {
      setError('Google sign-in could not start.');
      setGoogleLoading(false);
    }
  };

  return (
    <div className="kriti-scan-grid flex min-h-[100dvh] flex-col bg-abyssal">
      <main className="flex flex-1 flex-col px-4 py-8 sm:py-12">
        <div className="my-auto mx-auto w-full max-w-md border border-charcoal bg-surface p-5 sm:p-8">
          <div className="mb-8 border-b border-charcoal pb-6">
            <div className="mb-2 flex items-baseline gap-1.5">
              <h1 className="font-display text-5xl leading-none font-bold tracking-tight text-paper">
                kriti
              </h1>
              <span className="inline-block h-2.5 w-2.5 bg-rust" aria-hidden="true" />
              <span className="ml-2 font-mono text-xs tracking-[0.16em] text-gold uppercase">
                2027
              </span>
            </div>
            <p className="font-mono text-xs tracking-[0.14em] text-dim uppercase">
              Hospitality Food Coupon Desk
            </p>
          </div>

          {!isSupabaseConfigured && import.meta.env.DEV && (
            <div className="mb-5 border border-gold/60 bg-gold/10 p-3.5" data-testid="sandbox-role-bar">
              <p className="font-mono text-[10px] tracking-[0.14em] text-gold uppercase">
                Local Sandbox — Bypass Login to Preview
              </p>
              <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-3">
                {(['admin', 'hospitality', 'pending'] as const).map((role) => (
                  <button
                    key={role}
                    type="button"
                    onClick={async () => {
                      const mod = await import('../dev/sandboxPreview');
                      mod.setSandboxRole(role);
                    }}
                    className="min-h-11 cursor-pointer border border-gold/70 bg-inset px-2 font-mono text-[11px] font-medium tracking-[0.08em] text-paper uppercase transition-colors hover:bg-gold hover:text-abyssal"
                    data-testid={`sandbox-view-${role}`}
                  >
                    {role === 'admin' ? 'Admin' : role === 'hospitality' ? 'Hospitality' : 'Pending'}
                  </button>
                ))}
              </div>
              <p className="mt-2 font-mono text-[10px] text-dim">
                Dev-only preview (stripped from production builds). Sample IDs: KACT-9001, KACT-9002 (claimed), KPAS-9004, KPGD-9005.
              </p>
            </div>
          )}

          {!isSupabaseConfigured && !import.meta.env.DEV && (
            <div className="mb-5 flex items-start gap-2.5 border border-warning/50 bg-warning/10 p-3 text-xs text-paper">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
              <span>
                Environment missing <code className="font-mono">VITE_SUPABASE_URL</code> or{' '}
                <code className="font-mono">VITE_SUPABASE_ANON_KEY</code>. See{' '}
                <code className="font-mono">docs/DEPLOYMENT_GUIDE.md</code>.
              </span>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mb-5 border border-rust/60 bg-rust/15 px-3.5 py-2.5 text-sm text-paper"
              data-testid="login-error"
            >
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={googleLoading || submitting}
            className="flex min-h-12 w-full cursor-pointer items-center justify-center gap-3 border border-edge bg-inset px-4 font-mono text-xs font-medium tracking-[0.12em] text-paper uppercase transition-colors hover:border-gold disabled:cursor-not-allowed disabled:opacity-50"
            data-testid="google-login-btn"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#faf6ec"
                d="M21.8 12.23c0-.71-.06-1.4-.18-2.06H12v3.9h5.5a4.7 4.7 0 0 1-2.04 3.09v2.56h3.3c1.93-1.78 3.04-4.4 3.04-7.49Z"
              />
              <path
                fill="#c9a04a"
                d="M12 22c2.75 0 5.06-.91 6.75-2.48l-3.3-2.56c-.91.61-2.08.98-3.45.98-2.65 0-4.9-1.79-5.7-4.2H2.89v2.64A10 10 0 0 0 12 22Z"
              />
              <path
                fill="#d4cdbc"
                d="M6.3 13.74A6 6 0 0 1 6 12c0-.6.11-1.19.3-1.74V7.62H2.89A10 10 0 0 0 2 12c0 1.61.39 3.14 1.09 4.38l3.21-2.64Z"
              />
              <path
                fill="#bd2826"
                d="M12 6.06c1.5 0 2.84.52 3.9 1.53l2.92-2.92C17.05 3.03 14.74 2 12 2A10 10 0 0 0 2.89 7.62l3.41 2.64c.8-2.41 3.05-4.2 5.7-4.2Z"
              />
            </svg>
            {googleLoading ? 'Connecting…' : 'Continue with Google'}
          </button>

          <div className="my-6 flex items-center gap-3">
            <span className="h-px flex-1 bg-charcoal" />
            <span className="font-mono text-[11px] tracking-[0.14em] text-ephemeral uppercase">
              Or Staff Login
            </span>
            <span className="h-px flex-1 bg-charcoal" />
          </div>

          <form onSubmit={handlePasswordLogin} className="space-y-4">
            <div>
              <label
                htmlFor="login-username"
                className="mb-1.5 block font-mono text-[11px] tracking-[0.12em] text-dim uppercase"
              >
                Username or Email
              </label>
              <input
                id="login-username"
                type="text"
                autoComplete="username"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. desk01"
                className="min-h-12 w-full border border-edge bg-inset px-3.5 font-mono text-base text-paper placeholder:text-ephemeral focus:border-gold focus:outline-none sm:text-sm"
                data-testid="login-username"
              />
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="mb-1.5 block font-mono text-[11px] tracking-[0.12em] text-dim uppercase"
              >
                Password
              </label>
              <input
                id="login-password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="min-h-12 w-full border border-edge bg-inset px-3.5 font-mono text-base text-paper placeholder:text-ephemeral focus:border-gold focus:outline-none sm:text-sm"
                data-testid="login-password"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || googleLoading}
              className="mt-2 min-h-12 w-full cursor-pointer bg-rust font-mono text-xs font-semibold tracking-[0.16em] text-paper uppercase transition-colors hover:bg-rust-press disabled:cursor-not-allowed disabled:opacity-50"
              data-testid="login-submit"
            >
              {submitting ? 'Signing In…' : 'Sign In'}
            </button>
          </form>

          <p className="mt-6 border-t border-charcoal pt-4 font-mono text-[11px] leading-relaxed text-ephemeral">
            Authorized KMC hospitality & admin accounts only. New Google sign-ins stay locked until
            approved by an admin.
          </p>
        </div>
      </main>
      <Footer />
    </div>
  );
}
