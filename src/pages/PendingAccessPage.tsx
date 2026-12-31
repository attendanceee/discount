import { Clock, LogOut, RefreshCw } from 'lucide-react';
import { Footer } from '../components/layout/Footer';

interface PendingAccessPageProps {
  email: string;
  isDisabled: boolean;
  onRefresh: () => void;
  onSignOut: () => void;
}

export function PendingAccessPage({ email, isDisabled, onRefresh, onSignOut }: PendingAccessPageProps) {
  return (
    <div className="kriti-scan-grid flex min-h-[100dvh] flex-col bg-abyssal">
      <main className="flex flex-1 flex-col px-4 py-8 sm:py-12">
        <div className="my-auto mx-auto w-full max-w-md border border-charcoal bg-surface p-5 text-center sm:p-8">
          <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center border border-warning/60 bg-warning/10">
            <Clock className="h-6 w-6 text-warning" />
          </div>
          <h1 className="font-display text-3xl font-bold tracking-wide text-paper uppercase">
            {isDisabled ? 'Account Disabled' : 'Access Pending Approval'}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-dim">
            Signed in as <span className="font-mono break-all text-chalk">{email}</span>.{' '}
            {isDisabled
              ? 'Your staff account has been deactivated by an administrator.'
              : 'An admin must assign your role before you can access the food coupon desk.'}
          </p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              onClick={onRefresh}
              className="inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 border border-edge bg-inset px-4 font-mono text-xs tracking-[0.1em] text-paper uppercase hover:border-gold"
            >
              <RefreshCw className="h-4 w-4" />
              Check Status
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 bg-rust px-4 font-mono text-xs tracking-[0.1em] text-paper uppercase hover:bg-rust-press"
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </button>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
