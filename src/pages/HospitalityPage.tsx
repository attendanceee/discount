import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  QrCode,
  ShieldX,
} from 'lucide-react';
import { TopBar } from '../components/layout/TopBar';
import { Footer } from '../components/layout/Footer';
import { OfflineBanner } from '../components/layout/OfflineBanner';
import { QrScannerModal } from '../components/scanner/QrScannerModal';
import { useIstClock } from '../hooks/useIstClock';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { lookupDelegate, redeemToken } from '../services/attendanceApi';
import type { ClaimRpcResponse, EntryMethod, StaffProfile } from '../types/domain';
import { parseDelegateInput } from '../utils/refParser';

interface HospitalityPageProps {
  profile: StaffProfile;
  onSignOut: () => void;
  adminSwitchSlot?: React.ReactNode;
}

type ViewState =
  | { kind: 'idle' }
  | { kind: 'looking_up' }
  | { kind: 'result'; response: ClaimRpcResponse; query: string; entryMethod: EntryMethod };

export function HospitalityPage({ profile, onSignOut, adminSwitchSlot }: HospitalityPageProps) {
  const online = useOnlineStatus();
  const { status: istStatus, istDate, clockLabel, countdownLabel } = useIstClock(true);

  const [scannerOpen, setScannerOpen] = useState(false);
  const [manualId, setManualId] = useState('');
  const [view, setView] = useState<ViewState>({ kind: 'idle' });
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [claiming, setClaiming] = useState(false);

  // One idempotency UUID per active eligible lookup so Wi-Fi retries never double-claim
  const requestIdRef = useRef<string>('');

  const scanningPaused = istStatus ? !istStatus.scanning_enabled : false;
  const windowClosed = istStatus ? !istStatus.within_active_window : false;

  const runLookup = async (rawInput: string, entryMethod: EntryMethod) => {
    setScannerOpen(false);
    setErrorMsg(null);

    if (!online) {
      setErrorMsg('No internet connection. Reconnect before checking an ID.');
      return;
    }

    const parsed = parseDelegateInput(rawInput);
    if (!parsed) {
      setView({
        kind: 'result',
        query: rawInput,
        entryMethod,
        response: { status: 'INELIGIBLE', delegate_name: null, delegate_ref: null },
      });
      return;
    }

    setView({ kind: 'looking_up' });
    try {
      const response = await lookupDelegate(parsed.query, entryMethod);
      requestIdRef.current = crypto.randomUUID();
      setView({ kind: 'result', response, query: parsed.query, entryMethod });
      setManualId('');
    } catch (err) {
      setView({ kind: 'idle' });
      setErrorMsg(err instanceof Error ? err.message : 'Lookup failed. Please retry.');
    }
  };

  const handleMarkCompleted = async () => {
    if (view.kind !== 'result' || view.response.status !== 'ELIGIBLE' || claiming) return;
    if (!online) {
      setErrorMsg('Offline — cannot complete claim right now.');
      return;
    }
    setClaiming(true);
    setErrorMsg(null);
    try {
      const res = await redeemToken(view.query, view.entryMethod, requestIdRef.current);
      setView({ kind: 'result', response: res, query: view.query, entryMethod: view.entryMethod });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Claim failed. Tap again to retry safely.');
    } finally {
      setClaiming(false);
    }
  };

  const resetToIdle = () => {
    setErrorMsg(null);
    setView({ kind: 'idle' });
    setManualId('');
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualId.trim()) return;
    void runLookup(manualId, 'manual_entry');
  };

  return (
    <div className="kriti-scan-grid flex min-h-[100dvh] flex-col bg-abyssal">
      <TopBar
        role={profile.role}
        displayName={profile.display_name}
        istClock={clockLabel}
        istDate={istDate}
        onSignOut={onSignOut}
        navSlot={adminSwitchSlot}
      />
      {!online && <OfflineBanner />}

      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col py-6 pr-[max(1rem,env(safe-area-inset-right))] pl-[max(1rem,env(safe-area-inset-left))] sm:py-8">
        <div className="my-auto w-full">
        {/* Mobile IST strip */}
        <div className="mb-4 flex items-center justify-between border border-charcoal bg-inset px-3.5 py-2 font-mono text-[11px] tracking-[0.08em] text-dim uppercase md:hidden">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-success-bright" aria-hidden="true" />
            {istDate}
          </span>
          <span className="text-gold">{clockLabel} IST</span>
        </div>

        {(scanningPaused || windowClosed) && (
          <div
            role="status"
            className="mb-5 flex items-center gap-2.5 border border-warning/60 bg-warning/10 px-4 py-3 text-sm text-paper"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 text-warning" />
            <span>
              {scanningPaused
                ? 'Token scanning is temporarily paused by an administrator.'
                : 'Scanning window is currently closed.'}
            </span>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="mb-5 border border-rust/60 bg-rust/15 px-4 py-3 text-sm text-paper"
          >
            {errorMsg}
          </div>
        )}

        {/* IDLE — Main launcher screen (camera stays OFF until button click!) */}
        {view.kind === 'idle' && (
          <section className="border border-charcoal bg-surface p-5 sm:p-8" data-testid="hospitality-idle">
            <div className="mb-6">
              <p className="font-mono text-[11px] tracking-[0.14em] text-gold uppercase">
                Daily Food Token Desk
              </p>
              <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-paper uppercase sm:text-4xl">
                Verify Delegate
              </h1>
              <p className="mt-1.5 font-mono text-[11px] tracking-[0.08em] text-ephemeral uppercase">
                Resets in <span className="text-chalk">{countdownLabel}</span> (12:00 AM IST)
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setScannerOpen(true);
              }}
              disabled={!online || scanningPaused || windowClosed}
              className="flex min-h-16 w-full cursor-pointer items-center justify-center gap-3 bg-rust px-6 font-mono text-sm font-semibold tracking-[0.14em] text-paper uppercase transition-colors hover:bg-rust-press disabled:cursor-not-allowed disabled:opacity-45"
              data-testid="open-scanner-btn"
            >
              <QrCode className="h-6 w-6" />
              Scan QR Code
            </button>

            <div className="my-6 flex items-center gap-3">
              <span className="h-px flex-1 bg-charcoal" />
              <span className="font-mono text-[11px] tracking-[0.14em] text-ephemeral uppercase">
                Or Enter ID
              </span>
              <span className="h-px flex-1 bg-charcoal" />
            </div>

            <form onSubmit={handleManualSubmit} className="space-y-3">
              <label
                htmlFor="manual-delegate-id"
                className="block font-mono text-[11px] tracking-[0.12em] text-dim uppercase"
              >
                Delegate ID
              </label>
              <div className="flex gap-2">
                <input
                  id="manual-delegate-id"
                  type="text"
                  inputMode="text"
                  autoComplete="off"
                  autoCapitalize="characters"
                  enterKeyHint="go"
                  value={manualId}
                  onChange={(e) => setManualId(e.target.value)}
                  placeholder="9001 or KACT-9001"
                  className="min-h-13 min-w-0 flex-1 border border-edge bg-inset px-3.5 font-mono text-base tracking-[0.06em] text-paper uppercase placeholder:text-ephemeral focus:border-gold focus:outline-none"
                  data-testid="manual-id-input"
                />
                <button
                  type="submit"
                  disabled={!manualId.trim() || !online || scanningPaused || windowClosed}
                  className="inline-flex min-h-13 min-w-13 shrink-0 cursor-pointer items-center justify-center border border-gold bg-inset px-4 font-mono text-xs font-medium tracking-[0.12em] text-gold uppercase transition-colors hover:bg-gold hover:text-abyssal disabled:cursor-not-allowed disabled:opacity-45"
                  aria-label="Check delegate ID"
                  data-testid="manual-id-submit"
                >
                  <ArrowRight className="h-5 w-5" />
                </button>
              </div>
              <p className="font-mono text-[11px] text-ephemeral">
                Accepts 4-digit number or full KACT / KPAS / KPGD / KORG code.
              </p>
            </form>
          </section>
        )}

        {/* LOOKING UP */}
        {view.kind === 'looking_up' && (
          <section className="border border-charcoal bg-surface p-10 text-center">
            <div className="mx-auto mb-4 h-7 w-7 animate-spin border-2 border-charcoal border-t-gold" />
            <p className="font-mono text-xs tracking-[0.14em] text-dim uppercase">
              Verifying Delegate…
            </p>
          </section>
        )}

        {/* ELIGIBLE — STRICT PRIVACY: Delegate NAME ONLY + single irreversible MARK COMPLETED button */}
        {view.kind === 'result' && view.response.status === 'ELIGIBLE' && (
          <section
            className="border border-gold/60 bg-surface p-5 text-center sm:p-8"
            data-testid="eligible-card"
          >
            <h2
              className="font-display text-3xl leading-tight font-bold text-paper break-words [overflow-wrap:anywhere] sm:text-5xl"
              data-testid="eligible-delegate-name"
            >
              {view.response.delegate_name}
            </h2>
            <button
              type="button"
              onClick={handleMarkCompleted}
              disabled={claiming || !online}
              className="mt-8 min-h-16 w-full cursor-pointer bg-rust font-mono text-sm font-semibold tracking-[0.16em] text-paper uppercase transition-colors hover:bg-rust-press disabled:cursor-not-allowed disabled:opacity-50"
              data-testid="mark-completed-btn"
            >
              {claiming ? 'Completing…' : 'Mark Completed'}
            </button>
          </section>
        )}

        {/* COMPLETED — Name ONLY + immutable notice */}
        {view.kind === 'result' && view.response.status === 'COMPLETED' && (
          <section
            className="border border-success/70 bg-surface p-5 text-center sm:p-8"
            data-testid="completed-card"
          >
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center border border-success bg-success/15">
              <CheckCircle2 className="h-8 w-8 text-success-bright" />
            </div>
            <p className="font-mono text-xs font-medium tracking-[0.16em] text-success-bright uppercase">
              Completed
            </p>
            <h2
              className="mt-2 font-display text-3xl leading-tight font-bold text-paper break-words [overflow-wrap:anywhere] sm:text-4xl"
              data-testid="completed-delegate-name"
            >
              {view.response.delegate_name}
            </h2>
            <button
              type="button"
              onClick={resetToIdle}
              className="mt-8 min-h-13 w-full cursor-pointer border border-edge bg-inset font-mono text-xs font-semibold tracking-[0.14em] text-paper uppercase transition-colors hover:border-gold"
              data-testid="done-next-btn"
            >
              Done
            </button>
          </section>
        )}

        {/* ALREADY CLAIMED — Name + ID ONLY (no prior actor/time/phone/email/college) */}
        {view.kind === 'result' && view.response.status === 'ALREADY_CLAIMED' && (
          <section
            className="border border-rust/80 bg-surface p-5 text-center sm:p-8"
            data-testid="already-claimed-card"
          >
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center border border-rust bg-rust/15">
              <AlertTriangle className="h-8 w-8 text-rust-text" />
            </div>
            <p className="font-mono text-xs font-semibold tracking-[0.16em] text-rust-text uppercase">
              Already Claimed Today
            </p>
            <h2
              className="mt-3 font-display text-3xl leading-tight font-bold text-paper break-words [overflow-wrap:anywhere] sm:text-4xl"
              data-testid="claimed-delegate-name"
            >
              {view.response.delegate_name}
            </h2>
            <p
              className="mt-2 font-mono text-sm tracking-[0.12em] text-gold uppercase"
              data-testid="claimed-delegate-ref"
            >
              {view.response.delegate_ref}
            </p>
            <button
              type="button"
              onClick={resetToIdle}
              className="mt-8 min-h-13 w-full cursor-pointer border border-edge bg-inset font-mono text-xs font-semibold tracking-[0.14em] text-paper uppercase transition-colors hover:border-gold"
              data-testid="done-next-btn"
            >
              Done
            </button>
          </section>
        )}

        {/* NOT FOUND / INELIGIBLE / PAUSED / WINDOW CLOSED / RATE LIMITED — Neutral error */}
        {view.kind === 'result' &&
          !['ELIGIBLE', 'COMPLETED', 'ALREADY_CLAIMED'].includes(view.response.status) && (
            <section
              className="border border-charcoal bg-surface p-8 text-center"
              data-testid="ineligible-card"
            >
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center border border-edge bg-inset">
                <ShieldX className="h-8 w-8 text-rust-text" />
              </div>
              <h2 className="font-display text-3xl font-bold text-paper uppercase">
                {view.response.status === 'SCANNING_PAUSED'
                  ? 'Scanning Paused'
                  : view.response.status === 'WINDOW_CLOSED'
                    ? 'Window Closed'
                    : view.response.status === 'RATE_LIMITED'
                      ? 'Slow Down — Try Again'
                      : 'Not Eligible / Invalid ID'}
              </h2>
              <button
                type="button"
                onClick={resetToIdle}
                className="mt-8 min-h-13 w-full cursor-pointer border border-edge bg-inset font-mono text-xs font-semibold tracking-[0.14em] text-paper uppercase transition-colors hover:border-gold"
                data-testid="done-next-btn"
              >
                Done
              </button>
            </section>
          )}
        </div>
      </main>

      <Footer />

      <QrScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDecode={(val) => void runLookup(val, 'qr_scan')}
        onManualSubmit={(val) => void runLookup(val, 'manual_entry')}
      />
    </div>
  );
}
