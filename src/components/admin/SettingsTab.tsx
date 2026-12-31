import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Save, ShieldAlert } from 'lucide-react';
import { fetchAppSettings, updateAppSettings } from '../../services/adminApi';
import type { AppSettings } from '../../types/domain';

export function SettingsTab() {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [dailyLimit, setDailyLimit] = useState(1);
  const [scanningEnabled, setScanningEnabled] = useState(true);
  const [enforceWindow, setEnforceWindow] = useState(true);
  const [activeFrom, setActiveFrom] = useState('2026-12-31');
  const [activeUntil, setActiveUntil] = useState('2027-01-31');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAppSettings();
      setSettings(data);
      setDailyLimit(data.daily_token_limit);
      setScanningEnabled(data.scanning_enabled);
      setEnforceWindow(data.enforce_active_window);
      setActiveFrom(data.active_from_date);
      setActiveUntil(data.active_until_date);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;

    if (dailyLimit < 1 || dailyLimit > 10 || !Number.isInteger(dailyLimit)) {
      setError('Daily token limit must be a whole number from 1 to 10.');
      return;
    }
    if (enforceWindow && activeUntil < activeFrom) {
      setError('Active end date cannot be earlier than start date.');
      return;
    }
    if (dailyLimit !== settings.daily_token_limit) {
      const ok = window.confirm(
        `Change daily token limit per delegate from ${settings.daily_token_limit} to ${dailyLimit}? This takes effect immediately for all hospitality scanners.`,
      );
      if (!ok) return;
    }
    if (scanningEnabled !== settings.scanning_enabled && !scanningEnabled) {
      const ok = window.confirm(
        'Pause ALL food token scanning immediately? Hospitality staff will be blocked until re-enabled.',
      );
      if (!ok) return;
    }

    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const updated = await updateAppSettings({
        daily_token_limit: dailyLimit,
        scanning_enabled: scanningEnabled,
        enforce_active_window: enforceWindow,
        active_from_date: activeFrom,
        active_until_date: activeUntil,
      });
      setSettings(updated);
      setNotice('System settings saved and active immediately.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  if (loading && !settings) {
    return (
      <div className="border border-charcoal bg-surface p-10 text-center">
        <div className="mx-auto mb-3 h-6 w-6 animate-spin border-2 border-charcoal border-t-gold" />
        <p className="font-mono text-xs tracking-[0.12em] text-dim uppercase">
          Loading Settings…
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="space-y-6" data-testid="admin-settings-tab">
      {error && (
        <div role="alert" className="border border-rust/60 bg-rust/15 px-4 py-3 text-sm text-paper">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="border border-success/60 bg-success/15 px-4 py-3 text-sm text-paper">
          {notice}
        </div>
      )}

      <div className="space-y-5 border border-charcoal bg-surface p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-charcoal pb-3">
          <div>
            <p className="font-mono text-[11px] tracking-[0.14em] text-gold uppercase">
              Runtime Policy
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold text-paper uppercase">
              Token Rules &amp; Operational Window
            </h2>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 border border-edge bg-inset px-3 font-mono text-[11px] tracking-[0.1em] text-chalk uppercase hover:border-gold"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Reload
          </button>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          <div className="border border-charcoal bg-inset p-4">
            <label
              htmlFor="daily-token-limit"
              className="block font-mono text-[11px] tracking-[0.12em] text-gold uppercase"
            >
              Daily Token Limit per Delegate
            </label>
            <p className="mt-1 text-xs text-dim">
              Allowed range: 1–10 tokens per IST calendar day. Default is 1.
            </p>
            <input
              id="daily-token-limit"
              type="number"
              min={1}
              max={10}
              step={1}
              value={dailyLimit}
              onChange={(e) => setDailyLimit(Number(e.target.value))}
              className="mt-3 min-h-12 w-full border border-edge bg-surface px-3 font-mono text-xl text-paper focus:border-gold focus:outline-none sm:w-32"
              data-testid="daily-token-limit-input"
            />
          </div>

          <div className="border border-charcoal bg-inset p-4">
            <div className="flex items-start gap-2.5">
              <ShieldAlert className={`mt-0.5 h-4 w-4 shrink-0 ${scanningEnabled ? 'text-success-bright' : 'text-rust-text'}`} />
              <div>
                <p className="font-mono text-[11px] tracking-[0.12em] text-gold uppercase">
                  Scanning Kill-Switch
                </p>
                <p className="mt-1 text-xs text-dim">
                  Turn off to immediately pause QR lookups and token redemptions across all desks.
                </p>
              </div>
            </div>
            <label className="mt-4 inline-flex min-h-10 cursor-pointer items-center gap-3 border border-edge bg-surface px-3.5 font-mono text-xs tracking-[0.1em] uppercase">
              <input
                type="checkbox"
                checked={scanningEnabled}
                onChange={(e) => setScanningEnabled(e.target.checked)}
                className="h-4 w-4 accent-success"
                data-testid="scanning-enabled-toggle"
              />
              <span className={scanningEnabled ? 'text-success-bright' : 'text-rust-text'}>
                {scanningEnabled ? 'Scanning Active' : 'Scanning Paused'}
              </span>
            </label>
          </div>
        </div>

        <div className="border border-charcoal bg-inset p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-mono text-[11px] tracking-[0.12em] text-gold uppercase">
                Active Operational Window (IST)
              </p>
              <p className="mt-1 text-xs text-dim">
                No pass-day restrictions. All active delegates can claim within this date range.
              </p>
            </div>
            <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 border border-edge bg-surface px-3 font-mono text-[11px] tracking-[0.08em] text-chalk uppercase">
              <input
                type="checkbox"
                checked={enforceWindow}
                onChange={(e) => setEnforceWindow(e.target.checked)}
                className="accent-gold"
              />
              Enforce window
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="window-from"
                className="block font-mono text-[11px] tracking-[0.1em] text-dim uppercase"
              >
                From Date (IST)
              </label>
              <input
                id="window-from"
                type="date"
                value={activeFrom}
                disabled={!enforceWindow}
                onChange={(e) => setActiveFrom(e.target.value)}
                className="mt-1 min-h-11 w-full border border-edge bg-surface px-3 font-mono text-base text-paper focus:border-gold focus:outline-none disabled:opacity-45 sm:min-h-10 sm:text-xs"
              />
            </div>
            <div>
              <label
                htmlFor="window-until"
                className="block font-mono text-[11px] tracking-[0.1em] text-dim uppercase"
              >
                Until Date (IST)
              </label>
              <input
                id="window-until"
                type="date"
                value={activeUntil}
                disabled={!enforceWindow}
                onChange={(e) => setActiveUntil(e.target.value)}
                className="mt-1 min-h-11 w-full border border-edge bg-surface px-3 font-mono text-base text-paper focus:border-gold focus:outline-none disabled:opacity-45 sm:min-h-10 sm:text-xs"
              />
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 bg-rust px-5 font-mono text-xs font-semibold tracking-[0.14em] text-paper uppercase hover:bg-rust-press disabled:opacity-50 sm:w-auto"
          data-testid="save-settings-btn"
        >
          <Save className="h-4 w-4" />
          {saving ? 'Saving…' : 'Save Settings'}
        </button>
      </div>
    </form>
  );
}
