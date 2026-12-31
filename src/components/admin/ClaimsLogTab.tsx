import React, { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, RefreshCw, Search } from 'lucide-react';
import { fetchAllClaimsForExport, fetchClaimLogs } from '../../services/adminApi';
import type { ClaimLogRow } from '../../types/domain';
import { downloadCsv } from '../../utils/csvExport';
import { formatIstDateTime } from '../../utils/istTime';

interface ClaimsLogTabProps {
  defaultDateIst: string;
}

const PAGE_SIZE = 50;

export function ClaimsLogTab({ defaultDateIst }: ClaimsLogTabProps) {
  const [dateFilter, setDateFilter] = useState(defaultDateIst);
  const [allDates, setAllDates] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [page, setPage] = useState(0);

  const [rows, setRows] = useState<ClaimLogRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeDate = allDates ? undefined : dateFilter || undefined;

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchClaimLogs({
        dateIst: activeDate,
        search: appliedSearch,
        limit: PAGE_SIZE,
        offset: page * PAGE_SIZE,
      });
      setRows(res.rows);
      setTotal(res.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load claim logs.');
    } finally {
      setLoading(false);
    }
  }, [activeDate, appliedSearch, page]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(0);
    setAppliedSearch(searchInput.trim());
  };

  const handleExport = async () => {
    setExporting(true);
    setError(null);
    try {
      const exportRows = await fetchAllClaimsForExport(activeDate);
      const stamp = activeDate ?? 'all-dates';
      downloadCsv(
        `kriti-claims-${stamp}.csv`,
        [
          'Claim ID',
          'Date (IST)',
          'Token #',
          'Timestamp (IST)',
          'Delegate Ref',
          'Numeric ID',
          'Delegate Name',
          'Entry Method',
          'Input Kind',
          'Approved By',
          'Staff Username',
          'Staff Email',
          'Staff Role',
        ],
        exportRows.map((r) => [
          r.id,
          r.claim_date_ist,
          r.token_seq,
          formatIstDateTime(r.claimed_at),
          r.delegate_ref,
          r.delegate_numeric_id,
          r.delegate_name,
          r.entry_method,
          r.raw_input_kind,
          r.staff_display_name,
          r.staff_username ?? '',
          r.staff_email,
          r.staff_role,
        ]),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'CSV export failed.');
    } finally {
      setExporting(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-4" data-testid="admin-claims-tab">
      <div className="space-y-3 border border-charcoal bg-surface p-4 lg:flex lg:flex-wrap lg:items-end lg:justify-between lg:gap-4 lg:space-y-0">
        <div className="grid grid-cols-1 gap-3 sm:flex sm:flex-wrap sm:items-end">
          <div className="min-w-0">
            <label className="block font-mono text-[11px] tracking-[0.1em] text-dim uppercase">
              Date (IST)
            </label>
            <input
              type="date"
              value={dateFilter}
              disabled={allDates}
              onChange={(e) => {
                setPage(0);
                setDateFilter(e.target.value);
              }}
              className="mt-1 min-h-11 w-full border border-edge bg-inset px-2.5 font-mono text-base text-paper focus:border-gold focus:outline-none disabled:opacity-40 sm:min-h-10 sm:w-auto sm:text-xs"
            />
          </div>
          <label className="flex min-h-11 cursor-pointer items-center gap-2 border border-charcoal bg-inset px-3 font-mono text-[11px] tracking-[0.08em] text-chalk uppercase sm:min-h-10">
            <input
              type="checkbox"
              checked={allDates}
              onChange={(e) => {
                setPage(0);
                setAllDates(e.target.checked);
              }}
              className="h-4 w-4 accent-gold"
            />
            All dates
          </label>
          <form onSubmit={handleSearchSubmit} className="flex w-full items-end gap-2 sm:w-auto">
            <div className="min-w-0 flex-1 sm:flex-none">
              <label
                htmlFor="claims-search"
                className="block font-mono text-[11px] tracking-[0.1em] text-dim uppercase"
              >
                Search Delegate
              </label>
              <input
                id="claims-search"
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Name, KACT-..., or 9001"
                className="mt-1 min-h-11 w-full min-w-0 border border-edge bg-inset px-3 font-mono text-base text-paper placeholder:text-ephemeral focus:border-gold focus:outline-none sm:min-h-10 sm:w-56 sm:text-xs"
              />
            </div>
            <button
              type="submit"
              className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 border border-edge bg-inset px-3 font-mono text-[11px] tracking-[0.1em] text-chalk uppercase hover:border-gold hover:text-paper sm:min-h-10"
            >
              <Search className="h-3.5 w-3.5" />
              Find
            </button>
          </form>
        </div>

        <div className="flex w-full items-center gap-2 sm:w-auto">
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-1.5 border border-edge bg-inset px-3 font-mono text-[11px] tracking-[0.1em] text-chalk uppercase hover:border-gold disabled:opacity-50 sm:min-h-10 sm:flex-none"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => void handleExport()}
            disabled={exporting || total === 0}
            className="inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-1.5 bg-rust px-3.5 font-mono text-[11px] font-medium tracking-[0.1em] text-paper uppercase hover:bg-rust-press disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-10 sm:flex-none"
            data-testid="export-claims-csv-btn"
          >
            <Download className="h-3.5 w-3.5" />
            {exporting ? 'Exporting…' : 'Export CSV'}
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="border border-rust/60 bg-rust/15 px-4 py-3 text-sm text-paper">
          {error}
        </div>
      )}

      <div className="border border-charcoal bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-charcoal px-4 py-2.5 font-mono text-[11px] tracking-[0.1em] text-dim uppercase">
          <span>Audit Log ({total.toLocaleString()} claims)</span>
          <span>
            Page {page + 1} / {totalPages}
          </span>
        </div>

        {/* Mobile stacked claim cards */}
        <div className="divide-y divide-charcoal md:hidden">
          {loading && rows.length === 0 ? (
            <p className="px-4 py-10 text-center font-mono text-xs text-ephemeral uppercase">
              Loading Claims…
            </p>
          ) : rows.length === 0 ? (
            <p className="px-4 py-10 text-center font-mono text-xs text-ephemeral uppercase">
              No matching claims found.
            </p>
          ) : (
            rows.map((row) => (
              <div key={row.id} className="space-y-2 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-medium text-paper break-words">{row.delegate_name}</div>
                    <div className="font-mono text-[11px] text-gold">
                      {row.delegate_ref} · #{row.token_seq}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 border px-2 py-0.5 font-mono text-[10px] uppercase ${
                      row.entry_method === 'qr_scan'
                        ? 'border-success/50 text-success-bright'
                        : 'border-warning/60 text-warning'
                    }`}
                  >
                    {row.entry_method === 'qr_scan' ? 'QR' : 'Manual'}
                  </span>
                </div>
                <div className="font-mono text-[11px] text-chalk">
                  {formatIstDateTime(row.claimed_at)}
                </div>
                <div className="font-mono text-[11px] text-ephemeral break-words">
                  By {row.staff_display_name} ({row.staff_username ? `@${row.staff_username}` : row.staff_email} · {row.staff_role})
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop table */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[760px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-charcoal bg-inset font-mono text-[11px] tracking-[0.1em] text-dim uppercase">
                <th className="px-4 py-3 font-medium">Claimed (IST)</th>
                <th className="px-4 py-3 font-medium">Token</th>
                <th className="px-4 py-3 font-medium">Delegate</th>
                <th className="px-4 py-3 font-medium">Method</th>
                <th className="px-4 py-3 font-medium">Approved By</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-charcoal">
              {loading && rows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center font-mono text-xs text-ephemeral uppercase">
                    Loading Claims…
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center font-mono text-xs text-ephemeral uppercase">
                    No matching claims found.
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr key={row.id} className="hover:bg-inset/60">
                    <td className="px-4 py-3 font-mono text-xs text-chalk whitespace-nowrap">
                      {formatIstDateTime(row.claimed_at)}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-gold">#{row.token_seq}</td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-paper">{row.delegate_name}</div>
                      <div className="font-mono text-[11px] text-ephemeral">{row.delegate_ref}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] uppercase">
                      <span
                        className={`inline-block border px-2 py-0.5 ${
                          row.entry_method === 'qr_scan'
                            ? 'border-success/50 text-success-bright'
                            : 'border-warning/60 text-warning'
                        }`}
                      >
                        {row.entry_method === 'qr_scan' ? 'QR' : 'Manual'}
                      </span>
                      <span className="ml-2 text-ephemeral">
                        {row.raw_input_kind === 'numeric_only' ? 'num' : 'ref'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-chalk">{row.staff_display_name}</div>
                      <div className="font-mono text-[11px] text-ephemeral">
                        {row.staff_username ? `@${row.staff_username}` : row.staff_email} ·{' '}
                        {row.staff_role}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-charcoal px-4 py-3">
          <button
            type="button"
            disabled={page === 0 || loading}
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            className="inline-flex min-h-10 cursor-pointer items-center gap-1 border border-edge bg-inset px-3.5 font-mono text-[11px] tracking-[0.1em] text-chalk uppercase disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Prev
          </button>
          <button
            type="button"
            disabled={page + 1 >= totalPages || loading}
            onClick={() => setPage((p) => p + 1)}
            className="inline-flex min-h-10 cursor-pointer items-center gap-1 border border-edge bg-inset px-3.5 font-mono text-[11px] tracking-[0.1em] text-chalk uppercase disabled:cursor-not-allowed disabled:opacity-40"
          >
            Next
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
