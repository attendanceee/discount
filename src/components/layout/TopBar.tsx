import React from 'react';
import { LogOut, Shield, Utensils } from 'lucide-react';
import type { AppRole } from '../../types/domain';

interface TopBarProps {
  role: AppRole;
  displayName: string;
  istClock?: string;
  istDate?: string;
  onSignOut: () => void;
  navSlot?: React.ReactNode;
}

export function TopBar({ role, displayName, istClock, istDate, onSignOut, navSlot }: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-charcoal bg-abyssal/95 backdrop-blur-sm pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex min-h-14 max-w-6xl flex-nowrap items-center justify-between gap-2 py-2 pr-[max(0.75rem,env(safe-area-inset-right))] pl-[max(0.75rem,env(safe-area-inset-left))] sm:gap-3 sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-4">
          <div className="flex shrink-0 items-baseline gap-1 select-none">
            <span className="font-display text-2xl font-bold tracking-tight text-paper">kriti</span>
            <span className="inline-block h-1.5 w-1.5 bg-rust" aria-hidden="true" />
          </div>
          <span className="hidden h-4 w-px shrink-0 bg-charcoal sm:inline-block" aria-hidden="true" />
          <span className="inline-flex min-w-0 items-center gap-1.5 font-mono text-[11px] tracking-[0.1em] text-dim uppercase sm:tracking-[0.12em]">
            {role === 'admin' ? (
              <>
                <Shield className="h-3.5 w-3.5 shrink-0 text-gold" />
                <span className="truncate">Admin</span>
              </>
            ) : (
              <>
                <Utensils className="h-3.5 w-3.5 shrink-0 text-rust-text" />
                <span className="truncate">Hospitality</span>
              </>
            )}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          {navSlot}
          {istClock && (
            <div
              className="hidden items-center gap-2 border border-charcoal bg-inset px-2.5 py-1.5 font-mono text-[11px] tracking-[0.08em] text-chalk md:flex"
              aria-label="Current Indian Standard Time"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-success-bright" aria-hidden="true" />
              <span>{istDate}</span>
              <span className="text-gold">{istClock} IST</span>
            </div>
          )}
          <span className="hidden max-w-[140px] truncate font-mono text-[11px] tracking-[0.06em] text-dim lg:inline">
            {displayName}
          </span>
          <button
            type="button"
            onClick={onSignOut}
            aria-label="Sign Out"
            className="inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center gap-1.5 border border-charcoal bg-surface px-3 font-mono text-[11px] tracking-[0.1em] text-chalk uppercase transition-colors hover:border-edge hover:text-paper"
            data-testid="sign-out-btn"
          >
            <LogOut className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        </div>
      </div>
    </header>
  );
}
