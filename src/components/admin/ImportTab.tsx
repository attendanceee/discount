import React, { useState } from 'react';
import { CheckCircle2, FileSpreadsheet, ShieldAlert, Upload } from 'lucide-react';
import { submitMinimalImport } from '../../services/adminApi';
import type { ImportResult, MinimalImportRow } from '../../types/domain';
import { parseDelegateInput } from '../../utils/refParser';

function cellToString(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  if (typeof value === 'object') {
    const obj = value as { text?: unknown; richText?: Array<{ text?: string }>; result?: unknown };
    if (typeof obj.text === 'string') return obj.text;
    if (Array.isArray(obj.richText)) return obj.richText.map((p) => p.text ?? '').join('');
    if (obj.result !== undefined) return String(obj.result);
  }
  return '';
}

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

interface ParsedFileSummary {
  rows: MinimalImportRow[];
  skippedNonConfirmed: number;
  skippedInvalidRef: number;
  skippedBlankName: number;
  duplicatesInFile: number;
  prefixCounts: { KACT: number; KPAS: number; KPGD: number; KORG: number };
}

export function ImportTab() {
  const [fileName, setFileName] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ParsedFileSummary | null>(null);
  const [preview, setPreview] = useState<ImportResult | null>(null);
  const [committed, setCommitted] = useState<ImportResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const normalizeAndSummarize = (rawRows: Array<{ ref: string; name: string; status: string }>): ParsedFileSummary => {
    const seenRef = new Set<string>();
    const prefixCounts = { KACT: 0, KPAS: 0, KPGD: 0, KORG: 0 };
    const rows: MinimalImportRow[] = [];
    let skippedNonConfirmed = 0;
    let skippedInvalidRef = 0;
    let skippedBlankName = 0;
    let duplicatesInFile = 0;

    for (const raw of rawRows) {
      const status = raw.status.trim().toLowerCase();
      if (status && status !== 'confirmed') {
        skippedNonConfirmed += 1;
        continue;
      }
      const p = parseDelegateInput(raw.ref);
      if (!p || !p.canonicalRef || !p.prefix) {
        skippedInvalidRef += 1;
        continue;
      }
      const name = raw.name.replace(/\0/g, '').replace(/\s+/g, ' ').trim();
      if (!name) {
        skippedBlankName += 1;
        continue;
      }
      if (seenRef.has(p.canonicalRef)) {
        duplicatesInFile += 1;
        continue;
      }
      seenRef.add(p.canonicalRef);
      prefixCounts[p.prefix] += 1;
      rows.push({
        ref: p.canonicalRef,
        numeric_id: p.numericId,
        name: name.slice(0, 160),
      });
    }

    return {
      rows,
      skippedNonConfirmed,
      skippedInvalidRef,
      skippedBlankName,
      duplicatesInFile,
      prefixCounts,
    };
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLoading(true);
    setError(null);
    setPreview(null);
    setCommitted(null);
    setParsed(null);
    setFileName(file.name);

    try {
      const ext = file.name.toLowerCase();
      let extracted: Array<{ ref: string; name: string; status: string }> = [];

      if (ext.endsWith('.xlsx')) {
        const buffer = await file.arrayBuffer();
        const ExcelJS = (await import('exceljs')).default;
        const wb = new ExcelJS.Workbook();
        await wb.xlsx.load(buffer);
        const sheet = wb.getWorksheet('All participants') ?? wb.worksheets[0];
        if (!sheet) throw new Error('Workbook contains no sheets.');

        const headers: Record<string, number> = {};
        sheet.getRow(1).eachCell((cell, colNumber) => {
          headers[cellToString(cell.value).trim().toLowerCase()] = colNumber;
        });
        const refCol = headers['ref'];
        const nameCol = headers['name'];
        const statusCol = headers['status'];
        if (!refCol || !nameCol) {
          throw new Error('Required columns "Ref" and "Name" were not found in header row.');
        }

        sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
          if (rowNumber === 1) return;
          extracted.push({
            ref: cellToString(row.getCell(refCol).value),
            name: cellToString(row.getCell(nameCol).value),
            status: statusCol ? cellToString(row.getCell(statusCol).value) : 'Confirmed',
          });
        });
      } else if (ext.endsWith('.csv')) {
        const text = await file.text();
        const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
        if (lines.length < 2) throw new Error('CSV file must include a header row and data rows.');
        const headerCols = parseCsvLine(lines[0]).map((h) => h.trim().toLowerCase());
        const refIdx = headerCols.indexOf('ref');
        const nameIdx = headerCols.indexOf('name');
        const statusIdx = headerCols.indexOf('status');
        if (refIdx === -1 || nameIdx === -1) {
          throw new Error('CSV must include "ref" and "name" columns.');
        }
        extracted = lines.slice(1).map((line) => {
          const cols = parseCsvLine(line);
          return {
            ref: cols[refIdx] ?? '',
            name: cols[nameIdx] ?? '',
            status: statusIdx === -1 ? 'Confirmed' : (cols[statusIdx] ?? ''),
          };
        });
      } else {
        throw new Error('Please upload an .xlsx or .csv file.');
      }

      const summary = normalizeAndSummarize(extracted);
      if (summary.rows.length === 0) {
        throw new Error('No eligible KACT-/KPAS-/KPGD-/KORG- confirmed rows found.');
      }
      setParsed(summary);

      const dryRunResult = await submitMinimalImport('dry_run', summary.rows);
      setPreview(dryRunResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to parse or preview file.');
    } finally {
      setLoading(false);
    }
  };

  const handleCommit = async () => {
    if (!parsed || !preview || preview.collisions.length > 0) return;
    setLoading(true);
    setError(null);
    try {
      const result = await submitMinimalImport('commit', parsed.rows);
      setCommitted(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import commit failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6" data-testid="admin-import-tab">
      <div className="border border-charcoal bg-surface p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <FileSpreadsheet className="mt-0.5 h-5 w-5 shrink-0 text-gold" />
          <div className="min-w-0">
            <h2 className="font-display text-2xl font-bold tracking-tight text-paper uppercase">
              Minimal-PII Delegate Import
            </h2>
            <p className="mt-1 text-sm text-dim">
              Upload the organizer <span className="font-mono text-chalk">.xlsx</span> workbook or a minimal{' '}
              <span className="font-mono text-chalk">.csv</span> (<span className="font-mono">ref,numeric_id,name</span>).
              Phones, emails, colleges, categories, and all other columns are stripped{' '}
              <strong className="text-paper">in your browser before anything is transmitted</strong>.
            </p>
          </div>
        </div>

        <label className="mt-5 flex min-h-24 cursor-pointer flex-col items-center justify-center border border-dashed border-edge bg-inset px-4 py-6 text-center transition-colors hover:border-gold">
          <Upload className="mb-2 h-5 w-5 text-gold" />
          <span className="break-words font-mono text-xs tracking-[0.12em] text-paper uppercase">
            {fileName ? `Selected: ${fileName}` : 'Choose .xlsx or .csv file'}
          </span>
          <span className="mt-1 font-mono text-[11px] text-ephemeral">
            Reads &ldquo;All participants&rdquo; sheet · Confirmed KACT / KPAS / KPGD / KORG only
          </span>
          <input
            type="file"
            accept=".xlsx,.csv"
            onChange={(e) => void handleFileChange(e)}
            disabled={loading}
            className="sr-only"
          />
        </label>
      </div>

      {loading && (
        <div className="border border-charcoal bg-surface p-6 text-center">
          <div className="mx-auto mb-2 h-6 w-6 animate-spin border-2 border-charcoal border-t-gold" />
          <p className="font-mono text-xs tracking-[0.12em] text-dim uppercase">
            Processing Locally &amp; Running Dry-Run…
          </p>
        </div>
      )}

      {error && (
        <div role="alert" className="border border-rust/60 bg-rust/15 px-4 py-3 text-sm text-paper">
          {error}
        </div>
      )}

      {parsed && preview && !committed && (
        <div className="space-y-4 border border-gold/50 bg-surface p-4 sm:p-5">
          <h3 className="font-mono text-[11px] tracking-[0.14em] text-gold uppercase">
            Dry-Run Preview (Zero Database Changes Yet)
          </h3>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 font-mono text-xs">
            <div className="border border-charcoal bg-inset p-3">
              <div className="text-[10px] text-dim uppercase">Eligible Rows</div>
              <div className="mt-1 text-xl text-paper tabular-nums">{parsed.rows.length}</div>
              <div className="mt-1 text-[10px] text-ephemeral">
                KACT {parsed.prefixCounts.KACT} · KPAS {parsed.prefixCounts.KPAS} · KPGD {parsed.prefixCounts.KPGD} · KORG {parsed.prefixCounts.KORG}
              </div>
            </div>
            <div className="border border-charcoal bg-inset p-3">
              <div className="text-[10px] text-dim uppercase">Will Insert (New)</div>
              <div className="mt-1 text-xl text-success-bright tabular-nums">{preview.new_count}</div>
            </div>
            <div className="border border-charcoal bg-inset p-3">
              <div className="text-[10px] text-dim uppercase">Will Update Name</div>
              <div className="mt-1 text-xl text-gold-bright tabular-nums">{preview.updated_count}</div>
            </div>
            <div className="border border-charcoal bg-inset p-3">
              <div className="text-[10px] text-dim uppercase">Unchanged</div>
              <div className="mt-1 text-xl text-chalk tabular-nums">{preview.unchanged_count}</div>
            </div>
          </div>

          <p className="font-mono text-[11px] text-ephemeral">
            Skipped locally: {parsed.skippedNonConfirmed} non-confirmed · {parsed.skippedInvalidRef} non-KACT/KPAS/KPGD/KORG · {parsed.skippedBlankName} blank name · {parsed.duplicatesInFile} duplicate ref.
          </p>

          {preview.collisions.length > 0 ? (
            <div className="border border-rust bg-rust/15 p-4 text-sm text-paper">
              <div className="flex items-center gap-2 font-mono text-xs text-rust-text uppercase">
                <ShieldAlert className="h-4 w-4" />
                Numeric ID Collisions Detected — Import Blocked
              </div>
              <ul className="mt-2 list-disc pl-5 font-mono text-xs text-chalk">
                {preview.collisions.slice(0, 10).map((c) => (
                  <li key={`${c.ref}-${c.numeric_id}`}>
                    {c.ref} ({c.numeric_id}): {c.reason}
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void handleCommit()}
              disabled={loading}
              className="min-h-11 w-full cursor-pointer bg-rust px-5 font-mono text-xs font-semibold tracking-[0.12em] text-paper uppercase hover:bg-rust-press disabled:opacity-50 sm:w-auto"
            >
              Commit Upsert ({parsed.rows.length} Delegates)
            </button>
          )}
        </div>
      )}

      {committed && (
        <div className="border border-success/70 bg-success/10 p-5">
          <div className="flex items-center gap-2 font-mono text-xs tracking-[0.12em] text-success-bright uppercase">
            <CheckCircle2 className="h-4 w-4" />
            Import Committed
          </div>
          <p className="mt-2 font-mono text-xs text-paper">
            {committed.new_count} inserted · {committed.updated_count} updated · {committed.unchanged_count} unchanged.
          </p>
        </div>
      )}
    </div>
  );
}
