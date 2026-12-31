import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, RefreshCw, Search } from 'lucide-react';
import { fetchDelegates, toggleDelegateActive } from '../../services/adminApi';
import type { DelegateMinimalRecord } from '../../types/domain';
import { getPrefixLabel } from '../../utils/refParser';

const PAGE_SIZE = 50;

export function DelegatesTab() {
  const [prefix, setPrefix] = useState<'ALL' | 'KACT' | 'KPAS' | 'KPGD' | 'KORG'>('ALL');
  const [status, setStatus] = useState<'ALL' | 'ACTIVE' | 'DISABLED'>('ALL');
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [page, setPage] = useState(0);

  const [rows, setRows] = useState<DelegateMinimalRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchDelegates({
        search: appliedSearch,
        prefix,
        status,
        limit: PAGE_SIZE,
        offset: page * PAGE_SIZE,
      });
      setRows(res.rows);
      setTotal(res.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load delegates.');
    } finally {
      setLoading(false);
    }
  }, [appliedSearch, prefix, status, page]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleToggle = async (record: DelegateMinimalRecord) => {
    const nextState = !record.is_active;
    const confirmed = window.confirm(
      nextState
        ? `Re-enable food coupon eligibility for ${record.ref}?`
        : `Disable food coupon eligibility for ${record.ref}? Their claim history stays preserved.`,
    );
    if (!confirmed) return;

    setBusyId(record.id);
    setError(null);
    try {
      await toggleDelegateActive(record.id, nextState);
      setRows((prev) =>
        prev.map((row) => (row.id === record.id ? { ...row, is_active: nextState } : row)),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update delegate status.');
    } finally {
      setBusyId(null);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-4" data-testid="admin-delegates-tab">
      <div className="space-y-3 border border-charcoal bg-surface p-4 lg:flex lg:flex-wrap lg:items-end lg:justify-between lg:gap-4 lg:space-y-0">
        <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:items-end">
          <div className="min-w-0">
            <label className="block font-mono text-[11px] tracking-[0.1em] text-dim uppercase">
              Prefix
            </label>
            <select
              value={prefix}
              onChange={(e) => {
                setPage(0);
                setPrefix(e.target.value as 'ALL' | 'KACT' | 'KPAS' | 'KPGD' | 'KORG');
              }}
              className="mt-1 min-h-11 w-full border border-edge bg-inset px-2.5 font-mono text-base text-paper focus:border-gold focus:outline-none sm:min-h-10 sm:w-auto sm:text-xs"
            >
              <option value="ALL">All Confirmed</option>
              <option value="KACT">KACT (Active)</option>
              <option value="KPAS">KPAS (Passive)</option>
              <option value="KPGD">KPGD (PG)</option>
              <option value="KORG">KORG (Organiser)</option>
            </select>
          </div>
          <div className="min-w-0">
            <label className="block font-mono text-[11px] tracking-[0.1em] text-dim uppercase">
              Status
            </label>
            <select
              value={status}
              onChange={(e) => {
                setPage(0);
                setStatus(e.target.value as 'ALL' | 'ACTIVE' | 'DISABLED');
              }}
              className="mt-1 min-h-11 w-full border border-edge bg-inset px-2.5 font-mono text-base text-paper focus:border-gold focus:outline-none sm:min-h-10 sm:w-auto sm:text-xs"
            >
              <option value="ALL">All</option>
              <option value="ACTIVE">Active</option>
              <option value="DISABLED">Disabled</option>
            </select>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setPage(0);
              setAppliedSearch(searchInput.trim());
            }}
            className="col-span-2 flex w-full items-end gap-2 sm:w-auto"
          >
            <div className="min-w-0 flex-1 sm:flex-none">
              <label
                htmlFor="delegates-search"
                className="block font-mono text-[11px] tracking-[0.1em] text-dim uppercase"
              >
                Search
              </label>
              <input
                id="delegates-search"
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Name, KACT-..., or 9001"
                className="mt-1 min-h-11 w-full min-w-0 border border-edge bg-inset px-3 font-mono text-base text-paper placeholder:text-ephemeral focus:border-gold focus:outline-none sm:min-h-10 sm:w-56 sm:text-xs"
              />
            </div>
            <button
              type="submit"
              className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 border border-edge bg-inset px-3 font-mono text-[11px] tracking-[0.1em] text-chalk uppercase hover:border-gold sm:min-h-10"
            >
              <Search className="h-3.5 w-3.5" />
              Find
            </button>
          </form>
        </div>

        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-1.5 border border-edge bg-inset px-3 font-mono text-[11px] tracking-[0.1em] text-chalk uppercase hover:border-gold disabled:opacity-50 sm:min-h-10 sm:w-auto"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div role="alert" className="border border-rust/60 bg-rust/15 px-4 py-3 text-sm text-paper">
          {error}
        </div>
      )}

      <div className="border border-charcoal bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-charcoal px-4 py-2.5 font-mono text-[11px] tracking-[0.1em] text-dim uppercase">
          <span>Directory ({total.toLocaleString()} — ID &amp; Name only)</span>
          <span>
            Page {page + 1} / {totalPages}
          </span>
        </div>

        {/* Mobile stacked delegate cards */}
        <div className="divide-y divide-charcoal md:hidden">
          {loading && rows.length === 0 ? (
            <p className="px-4 py-10 text-center font-mono text-xs text-ephemeral uppercase">
              Loading Delegates…
            </p>
          ) : rows.length === 0 ? (
            <p className="px-4 py-10 text-center font-mono text-xs text-ephemeral uppercase">
              No matching delegates found.
            </p>
          ) : (
            rows.map((d) => (
              <div key={d.id} className="flex items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <div className="font-medium text-paper break-words">{d.name}</div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-[11px]">
                    <span className="text-gold">{d.ref}</span>
                    <span className="text-ephemeral">{getPrefixLabel(d.ref)}</span>
                    <span
                      className={
                        d.is_active ? 'text-success-bright' : 'text-rust-text'
                      }
                    >
                      {d.is_active ? 'Active' : 'Disabled'}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busyId === d.id}
                  onClick={() => void handleToggle(d)}
                  className="min-h-11 shrink-0 cursor-pointer border border-edge bg-inset px-3 font-mono text-[10px] tracking-[0.1em] text-chalk uppercase hover:border-gold disabled:opacity-45"
                >
                  {busyId === d.id ? 'Saving…' : d.is_active ? 'Disable' : 'Enable'}
                </button>
              </div>
            ))
          )}
        </div>

        {/* Desktop table */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[600px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-charcoal bg-inset font-mono text-[11px] tracking-[0.1em] text-dim uppercase">
                <th className="px-4 py-3 font-medium">Ref</th>
                <th className="px-4 py-3 font-medium">Numeric</th>
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-charcoal">
              {loading && rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center font-mono text-xs text-ephemeral uppercase">
                    Loading Delegates…
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center font-mono text-xs text-ephemeral uppercase">
                    No matching delegates found.
                  </td>
                </tr>
              ) : (
                rows.map((d) => (
                  <tr key={d.id} className="hover:bg-inset/60">
                    <td className="px-4 py-3 font-mono text-xs text-gold">{d.ref}</td>
                    <td className="px-4 py-3 font-mono text-xs text-chalk">{d.numeric_id}</td>
                    <td className="px-4 py-3 font-medium text-paper">{d.name}</td>
                    <td className="px-4 py-3 font-mono text-[11px] text-dim">
                      {getPrefixLabel(d.ref)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block border px-2 py-0.5 font-mono text-[10px] tracking-[0.1em] uppercase ${
                          d.is_active
                            ? 'border-success/50 text-success-bright'
                            : 'border-rust/70 text-rust-text'
                        }`}
                      >
                        {d.is_active ? 'Active' : 'Disabled'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        disabled={busyId === d.id}
                        onClick={() => void handleToggle(d)}
                        className="min-h-8 cursor-pointer border border-edge bg-inset px-2.5 font-mono text-[10px] tracking-[0.1em] text-chalk uppercase hover:border-gold disabled:opacity-45"
                      >
                        {busyId === d.id
                          ? 'Saving…'
                          : d.is_active
                            ? 'Disable'
                            : 'Enable'}
                      </button>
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
