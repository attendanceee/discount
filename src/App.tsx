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

  if (error || !profile || !profile.is_active || profile.role === 'pending') {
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
