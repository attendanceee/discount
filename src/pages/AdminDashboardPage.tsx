import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3,
  ClipboardList,
  QrCode,
  Settings,
  Upload,
  Users,
  UserCog,
} from 'lucide-react';
import { TopBar } from '../components/layout/TopBar';
import { Footer } from '../components/layout/Footer';
import { OfflineBanner } from '../components/layout/OfflineBanner';
import { OverviewTab } from '../components/admin/OverviewTab';
import { ClaimsLogTab } from '../components/admin/ClaimsLogTab';
import { DelegatesTab } from '../components/admin/DelegatesTab';
import { StaffManagerTab } from '../components/admin/StaffManagerTab';
import { ImportTab } from '../components/admin/ImportTab';
import { SettingsTab } from '../components/admin/SettingsTab';
import { useIstClock } from '../hooks/useIstClock';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import type { StaffProfile } from '../types/domain';

type AdminTab = 'overview' | 'claims' | 'delegates' | 'staff' | 'import' | 'settings';

const TABS: Array<{ id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: 'Overview', icon: BarChart3 },
  { id: 'claims', label: 'Claims Log', icon: ClipboardList },
  { id: 'delegates', label: 'Delegates', icon: Users },
  { id: 'staff', label: 'Staff & Roles', icon: UserCog },
  { id: 'import', label: 'Import', icon: Upload },
  { id: 'settings', label: 'Settings', icon: Settings },
];

interface AdminDashboardPageProps {
  profile: StaffProfile;
  onSignOut: () => void;
}

export function AdminDashboardPage({ profile, onSignOut }: AdminDashboardPageProps) {
  const online = useOnlineStatus();
  const { istDate, clockLabel, countdownLabel } = useIstClock(true);
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');

  return (
    <div className="kriti-scan-grid flex min-h-[100dvh] flex-col bg-abyssal">
      <TopBar
        role={profile.role}
        displayName={profile.display_name}
        istClock={clockLabel}
        istDate={istDate}
        onSignOut={onSignOut}
        navSlot={
          <Link
            to="/scanner"
            aria-label="Scanner Mode"
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 border border-gold bg-inset px-3 font-mono text-[11px] font-medium tracking-[0.1em] text-gold uppercase transition-colors hover:bg-gold hover:text-abyssal"
            data-testid="switch-to-scanner-btn"
          >
            <QrCode className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
            <span className="hidden sm:inline">Scanner Mode</span>
          </Link>
        }
      />
      {!online && <OfflineBanner />}

      <main className="mx-auto w-full max-w-6xl flex-1 py-5 pr-[max(1rem,env(safe-area-inset-right))] pl-[max(1rem,env(safe-area-inset-left))] sm:py-6">
        <div className="mb-4 flex items-center justify-between border border-charcoal bg-inset px-3.5 py-2 font-mono text-[11px] tracking-[0.08em] text-dim uppercase md:hidden">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-success-bright" aria-hidden="true" />
            {istDate}
          </span>
          <span className="text-gold">{clockLabel} IST</span>
        </div>

        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="font-mono text-[11px] tracking-[0.14em] text-gold uppercase">
              KRITI 2027 Control Desk
            </p>
            <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-paper uppercase sm:text-4xl">
              Admin Dashboard
            </h1>
          </div>
          <div className="border border-charcoal bg-inset px-3 py-2 font-mono text-[11px] tracking-[0.08em] text-dim uppercase">
            Reset in <span className="text-gold">{countdownLabel}</span> (IST)
          </div>
        </div>

        <nav
          aria-label="Admin sections"
          className="-mx-4 mb-6 flex snap-x gap-1 overflow-x-auto border-b border-charcoal px-4 pb-px sm:mx-0 sm:px-0"
        >
          {TABS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`inline-flex min-h-11 shrink-0 snap-start cursor-pointer items-center gap-2 border border-b-0 px-3.5 font-mono text-[11px] tracking-[0.1em] uppercase transition-colors sm:px-4 ${
                  active
                    ? 'border-gold bg-surface text-gold'
                    : 'border-transparent bg-transparent text-dim hover:border-charcoal hover:text-paper'
                }`}
                data-testid={`admin-tab-${id}`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            );
          })}
        </nav>

        {activeTab === 'overview' && <OverviewTab defaultDateIst={istDate} />}
        {activeTab === 'claims' && <ClaimsLogTab defaultDateIst={istDate} />}
        {activeTab === 'delegates' && <DelegatesTab />}
        {activeTab === 'staff' && <StaffManagerTab currentUserId={profile.id} />}
        {activeTab === 'import' && <ImportTab />}
        {activeTab === 'settings' && <SettingsTab />}
      </main>

      <Footer />
    </div>
  );
}
