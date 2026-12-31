import { Link, Navigate, Route, Routes } from 'react-router-dom';
import { Shield } from 'lucide-react';
import { useAuth } from './hooks/useAuth';
import { LoginPage } from './pages/LoginPage';
import { PendingAccessPage } from './pages/PendingAccessPage';
import { HospitalityPage } from './pages/HospitalityPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';

export function App() {
  const { session, profile, loading, error, refreshProfile, signOut } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-abyssal px-4 text-center">
        <div className="mb-4 h-8 w-8 animate-spin border-2 border-charcoal border-t-gold" />
        <p className="font-mono text-xs tracking-[0.14em] text-dim uppercase">
          Loading Desk…
        </p>
      </div>
    );
  }

  if (!session) {
    return <LoginPage />;
  }

  if (error) {
    return (
      <div className="kriti-scan-grid flex min-h-[100dvh] flex-col items-center justify-center bg-abyssal px-4 py-10">
        <div className="w-full max-w-md border border-rust/70 bg-surface p-6 text-center sm:p-8">
          <p className="font-mono text-[11px] tracking-[0.14em] text-rust-text uppercase">
            Profile Load Error
          </p>
          <p className="mt-3 text-sm text-paper">{error}</p>
          <p className="mt-2 font-mono text-[11px] text-dim">
            Signed in as <span className="break-all text-chalk">{session.user.email ?? 'Unknown'}</span>
          </p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              onClick={() => void refreshProfile()}
              className="min-h-11 flex-1 cursor-pointer border border-edge bg-inset px-4 font-mono text-xs tracking-[0.1em] text-paper uppercase hover:border-gold"
            >
              Retry
            </button>
            <button
              type="button"
              onClick={() => void signOut()}
              className="min-h-11 flex-1 cursor-pointer bg-rust px-4 font-mono text-xs tracking-[0.1em] text-paper uppercase hover:bg-rust-press"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!profile || !profile.is_active || profile.role === 'pending') {
    return (
      <PendingAccessPage
        email={session.user.email ?? 'Unknown account'}
        isDisabled={Boolean(profile && !profile.is_active && profile.role !== 'pending')}
        onRefresh={() => void refreshProfile()}
        onSignOut={() => void signOut()}
      />
    );
  }

  const adminBackButton =
    profile.role === 'admin' ? (
      <Link
        to="/"
        aria-label="Admin Desk"
        className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 border border-gold bg-inset px-3 font-mono text-[11px] font-medium tracking-[0.1em] text-gold uppercase transition-colors hover:bg-gold hover:text-abyssal"
        data-testid="switch-to-admin-btn"
      >
        <Shield className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
        <span className="hidden sm:inline">Admin Desk</span>
      </Link>
    ) : undefined;

  if (profile.role === 'hospitality') {
    return (
      <Routes>
        <Route path="/" element={<HospitalityPage profile={profile} onSignOut={() => void signOut()} />} />
        <Route path="/scanner" element={<Navigate to="/" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route
        path="/"
        element={<AdminDashboardPage profile={profile} onSignOut={() => void signOut()} />}
      />
      <Route
        path="/scanner"
        element={
          <HospitalityPage
            profile={profile}
            onSignOut={() => void signOut()}
            adminSwitchSlot={adminBackButton}
          />
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;
