import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { fetchDashboardStats } from '../../services/adminApi';
import type { DashboardStats } from '../../types/domain';

interface OverviewTabProps {
  defaultDateIst: string;
}

export function OverviewTab({ defaultDateIst }: OverviewTabProps) {
  const [selectedDate, setSelectedDate] = useState(defaultDateIst);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (dateIst: string) => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchDashboardStats(dateIst);
      setStats(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard overview.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(selectedDate);
  }, [selectedDate, load]);

  const maxHourly = stats ? Math.max(1, ...stats.hourly.map((h) => h.count)) : 1;
  const hourlyMap = new Map<number, number>();
  for (const item of stats?.hourly ?? []) {
    hourlyMap.set(item.hour, item.count);
  }
  const allHours = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    count: hourlyMap.get(hour) ?? 0,
  }));

  const qrPct =
    stats && stats.claims_on_date > 0
      ? Math.round((stats.qr_claims / stats.claims_on_date) * 100)
      : 0;
  const manualPct =
    stats && stats.claims_on_date > 0 ? 100 - qrPct : 0;

  return (
    <div className="space-y-6" data-testid="admin-overview-tab">
      <div className="flex flex-wrap items-end justify-between gap-4 border border-charcoal bg-surface p-4">
        <div>
          <p className="font-mono text-[11px] tracking-[0.14em] text-gold uppercase">
            Live Summary (IST)
          </p>
          <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-paper uppercase">
            Daily Token Overview
          </h2>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:gap-3">
          <label className="flex min-w-0 flex-1 items-center gap-2 font-mono text-[11px] tracking-[0.1em] text-dim uppercase sm:flex-none">
            Date
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="min-h-11 min-w-0 flex-1 border border-edge bg-inset px-2.5 font-mono text-base text-paper focus:border-gold focus:outline-none sm:min-h-10 sm:flex-none sm:text-xs"
              data-testid="overview-date-input"
            />
          </label>
          <button
            type="button"
            onClick={() => void load(selectedDate)}
            disabled={loading}
            className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 border border-edge bg-inset px-3 font-mono text-[11px] tracking-[0.1em] text-chalk uppercase transition-colors hover:border-gold hover:text-paper disabled:opacity-50 sm:min-h-10"
            data-testid="overview-refresh-btn"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="border border-rust/60 bg-rust/15 px-4 py-3 text-sm text-paper">
          {error}
        </div>
      )}

      {loading && !stats ? (
        <div className="border border-charcoal bg-surface p-10 text-center">
          <div className="mx-auto mb-3 h-6 w-6 animate-spin border-2 border-charcoal border-t-gold" />
          <p className="font-mono text-xs tracking-[0.12em] text-dim uppercase">
            Loading Metrics…
          </p>
        </div>
      ) : stats ? (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
            <div className="border border-charcoal bg-surface p-4 sm:p-5">
              <p className="font-mono text-[11px] tracking-[0.12em] text-dim uppercase">
                Active Delegates
              </p>
              <p className="mt-2 font-display text-4xl font-bold text-paper tabular-nums">
                {stats.active_delegates.toLocaleString()}
              </p>
              <p className="mt-1 font-mono text-[11px] text-ephemeral">
                {stats.total_delegates.toLocaleString()} total in directory
              </p>
            </div>

            <div className="border border-success/50 bg-surface p-4 sm:p-5">
              <p className="font-mono text-[11px] tracking-[0.12em] text-dim uppercase">
                Claimed ({stats.date_ist})
              </p>
              <p className="mt-2 font-display text-4xl font-bold text-success-bright tabular-nums">
                {stats.claims_on_date.toLocaleString()}
              </p>
              <p className="mt-1 font-mono text-[11px] text-ephemeral">
                {stats.unique_served_on_date.toLocaleString()} unique · Limit {stats.daily_token_limit}/day
              </p>
            </div>

            <div className="border border-gold/50 bg-surface p-4 sm:p-5">
              <p className="font-mono text-[11px] tracking-[0.12em] text-dim uppercase">
                Remaining Capacity
              </p>
              <p className="mt-2 font-display text-4xl font-bold text-gold-bright tabular-nums">
                {stats.remaining_on_date.toLocaleString()}
              </p>
              <p className="mt-1 font-mono text-[11px] text-ephemeral">
                of {stats.total_capacity_on_date.toLocaleString()} daily tokens
              </p>
            </div>

            <div className="border border-charcoal bg-surface p-4 sm:p-5">
              <p className="font-mono text-[11px] tracking-[0.12em] text-dim uppercase">
                QR vs Manual Split
              </p>
              <p className="mt-2 font-display text-4xl font-bold text-paper tabular-nums">
                {qrPct}% <span className="text-lg font-normal text-ephemeral">/</span> {manualPct}%
              </p>
              <p className="mt-1 font-mono text-[11px] text-ephemeral">
                QR {stats.qr_claims.toLocaleString()} · Manual {stats.manual_claims.toLocaleString()}
              </p>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <section className="border border-charcoal bg-surface p-5">
              <h3 className="font-mono text-[11px] tracking-[0.14em] text-gold uppercase">
                Prefix Breakdown (Active)
              </h3>
              <dl className="mt-4 space-y-3">
                {(['KACT', 'KPAS', 'KPGD', 'KORG'] as const).map((prefix) => {
                  const val = stats.prefix_counts[prefix] ?? 0;
                  const pct =
                    stats.active_delegates > 0
                      ? Math.round((val / stats.active_delegates) * 100)
                      : 0;
                  return (
                    <div key={prefix}>
                      <div className="flex items-baseline justify-between font-mono text-xs">
                        <dt className="text-chalk">{prefix}</dt>
                        <dd className="text-paper tabular-nums">
                          {val.toLocaleString()} <span className="text-ephemeral">({pct}%)</span>
                        </dd>
                      </div>
                      <div className="mt-1.5 h-2 w-full bg-inset">
                        <div
                          className={`h-full ${
                            prefix === 'KACT'
                              ? 'bg-rust'
                              : prefix === 'KPAS'
                                ? 'bg-gold'
                                : prefix === 'KPGD'
                                  ? 'bg-success'
                                  : 'bg-chalk'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </dl>
            </section>

            <section className="min-w-0 border border-charcoal bg-surface p-4 sm:p-5 lg:col-span-2">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="font-mono text-[11px] tracking-[0.14em] text-gold uppercase">
                  Hourly Distribution (IST)
                </h3>
                <span className="font-mono text-[11px] text-ephemeral">Peak: {maxHourly}</span>
              </div>
              <div
                className="mt-4 flex h-36 items-end gap-0.5 border-b border-l border-charcoal px-1 pt-2 pb-1 sm:h-44 sm:gap-1 sm:px-2"
                role="img"
                aria-label={`Hourly claims bar chart for ${stats.date_ist}`}
              >
                {allHours.map(({ hour, count }) => {
                  const heightPct = count > 0 ? Math.max(4, Math.round((count / maxHourly) * 100)) : 0;
                  return (
                    <div
                      key={hour}
                      className="group flex h-full flex-1 flex-col items-center justify-end"
                      title={`${String(hour).padStart(2, '0')}:00 IST — ${count} claim(s)`}
                    >
                      <div
                        className={`w-full transition-colors ${
                          count > 0 ? 'bg-rust group-hover:bg-gold' : 'bg-charcoal/40'
                        }`}
                        style={{ height: `${heightPct}%`, minHeight: count > 0 ? '3px' : '1px' }}
                      />
                    </div>
                  );
                })}
              </div>
              <div className="mt-1.5 flex justify-between font-mono text-[10px] text-ephemeral tabular-nums">
                <span>00h</span>
                <span>06h</span>
                <span>12h</span>
                <span>18h</span>
                <span>23h</span>
              </div>
            </section>
          </div>

          <section className="border border-charcoal bg-surface">
            <div className="border-b border-charcoal px-4 py-3.5 sm:px-5">
              <h3 className="font-mono text-[11px] tracking-[0.14em] text-gold uppercase">
                Approving Staff Activity ({stats.date_ist})
              </h3>
            </div>
            {/* Mobile stacked cards */}
            <div className="divide-y divide-charcoal md:hidden">
              {stats.by_staff.length === 0 ? (
                <p className="px-4 py-8 text-center font-mono text-xs text-ephemeral uppercase">
                  No claims recorded on {stats.date_ist}.
                </p>
              ) : (
                stats.by_staff.map((member) => {
                  const highManual =
                    member.manual_claims >= 10 &&
                    member.manual_claims > member.qr_claims;
                  return (
                    <div key={member.staff_id} className="space-y-2 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="truncate font-medium text-paper">{member.display_name}</div>
                          {member.username && (
                            <div className="font-mono text-[11px] text-ephemeral">@{member.username}</div>
                          )}
                        </div>
                        <span className="shrink-0 border border-charcoal bg-inset px-2 py-0.5 font-mono text-[10px] text-dim uppercase">
                          {member.role}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-2 font-mono text-xs tabular-nums">
                        <div className="border border-charcoal bg-inset px-2.5 py-1.5">
                          <div className="text-[10px] text-ephemeral uppercase">Total</div>
                          <div className="text-paper">{member.total_claims}</div>
                        </div>
                        <div className="border border-charcoal bg-inset px-2.5 py-1.5">
                          <div className="text-[10px] text-ephemeral uppercase">QR</div>
                          <div className="text-chalk">{member.qr_claims}</div>
                        </div>
                        <div className="border border-charcoal bg-inset px-2.5 py-1.5">
                          <div className="text-[10px] text-ephemeral uppercase">Manual</div>
                          <div className={highManual ? 'font-semibold text-warning' : 'text-chalk'}>
                            {member.manual_claims}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[540px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-charcoal bg-inset font-mono text-[11px] tracking-[0.1em] text-dim uppercase">
                    <th className="px-4 py-3 font-medium">Staff Member</th>
                    <th className="px-4 py-3 font-medium">Role</th>
                    <th className="px-4 py-3 text-right font-medium">Total</th>
                    <th className="px-4 py-3 text-right font-medium">QR</th>
                    <th className="px-4 py-3 text-right font-medium">Manual</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-charcoal">
                  {stats.by_staff.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center font-mono text-xs text-ephemeral uppercase">
                        No claims recorded on {stats.date_ist}.
                      </td>
                    </tr>
                  ) : (
                    stats.by_staff.map((member) => {
                      const highManual =
                        member.manual_claims >= 10 &&
                        member.manual_claims > member.qr_claims;
                      return (
                        <tr key={member.staff_id} className="hover:bg-inset/60">
                          <td className="px-4 py-3 text-paper">
                            <div className="font-medium">{member.display_name}</div>
                            {member.username && (
                              <div className="font-mono text-[11px] text-ephemeral">
                                @{member.username}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 font-mono text-[11px] text-dim uppercase">
                            {member.role}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-paper tabular-nums">
                            {member.total_claims}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-chalk tabular-nums">
                            {member.qr_claims}
                          </td>
                          <td
                            className={`px-4 py-3 text-right font-mono tabular-nums ${
                              highManual ? 'text-warning font-semibold' : 'text-chalk'
                            }`}
                          >
                            {member.manual_claims}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}
