#!/usr/bin/env node
/**
 * Local minimal-PII delegate seed generator.
 * Reads input/*.xlsx ("All participants" sheet), keeps ONLY Confirmed rows
 * with KACT-/KPAS-/KPGD- prefixes, strips EVERY column except:
 *   - ref        (canonical uppercase e.g. KACT-9001)
 *   - numeric_id (unique 4+ digit string e.g. 9001)
 *   - name       (trimmed, whitespace-collapsed display name)
 *
 * Outputs strictly to gitignored supabase/seed/:
 *   - delegates_minimal.sql  (atomic upsert + verification count)
 *   - delegates_minimal.csv  (for Supabase Table Editor CSV import)
 *   - bootstrap_admin.sql    (1-line manual SQL Editor admin allowlist insert)
 *
 * Prints aggregate counts ONLY — zero PII written to stdout.
 */
import fs from 'node:fs';
import path from 'node:path';
import ExcelJS from 'exceljs';

const args = process.argv.slice(2);
const fileFlagIdx = args.indexOf('--file');
const outDirFlagIdx = args.indexOf('--out-dir');
const skipAdmin = args.includes('--skip-admin');

const INPUT_DIR = path.resolve(process.cwd(), 'input');
const OUTPUT_DIR =
  outDirFlagIdx !== -1 && args[outDirFlagIdx + 1]
    ? path.resolve(process.cwd(), args[outDirFlagIdx + 1])
    : path.resolve(process.cwd(), 'supabase', 'seed');

const ALLOWED_PREFIXES = new Set(['KACT', 'KPAS', 'KPGD']);
const REF_PATTERN = /^(KACT|KPAS|KPGD)-(\d{1,6})$/;

function resolveWorkbookPath() {
  if (fileFlagIdx !== -1 && args[fileFlagIdx + 1]) {
    return path.resolve(process.cwd(), args[fileFlagIdx + 1]);
  }
  if (!fs.existsSync(INPUT_DIR)) {
    throw new Error('Missing input/ directory. Place the organizer .xlsx workbook inside input/.');
  }
  const files = fs
    .readdirSync(INPUT_DIR)
    .filter((name) => name.toLowerCase().endsWith('.xlsx') && !name.startsWith('~$'))
    .sort();
  if (files.length === 0) {
    throw new Error('No .xlsx file found in input/.');
  }
  return path.join(INPUT_DIR, files[0]);
}

function cellToString(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  if (typeof value === 'object') {
    if ('text' in value && typeof value.text === 'string') return value.text;
    if ('richText' in value && Array.isArray(value.richText)) {
      return value.richText.map((part) => part.text || '').join('');
    }
    if ('result' in value && value.result !== undefined) return String(value.result);
  }
  return '';
}

function cleanName(raw) {
  return raw.replace(/\0/g, '').replace(/\s+/g, ' ').trim();
}

function sqlLiteral(str) {
  return `'${str.replace(/\0/g, '').replace(/'/g, "''")}'`;
}

function csvCell(str) {
  const safe = str.replace(/\0/g, '');
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

async function main() {
  const workbookPath = resolveWorkbookPath();
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(workbookPath);

  const sheet = workbook.getWorksheet('All participants');
  if (!sheet) {
    throw new Error('Sheet "All participants" not found in workbook.');
  }

  const headerRow = sheet.getRow(1);
  const headers = {};
  headerRow.eachCell((cell, colNumber) => {
    headers[cellToString(cell.value).trim().toLowerCase()] = colNumber;
  });

  const refCol = headers['ref'];
  const nameCol = headers['name'];
  const statusCol = headers['status'];
  if (!refCol || !nameCol || !statusCol) {
    throw new Error('Required columns Ref, Name, Status missing from "All participants".');
  }

  const seenRefs = new Map();
  const seenNumericIds = new Map();
  const prefixCounts = { KACT: 0, KPAS: 0, KPGD: 0 };
  const records = [];

  let totalRows = 0;
  let skippedPendingOrOther = 0;
  let skippedUnrecognizedPrefix = 0;
  let skippedBlankName = 0;
  let formulaRiskCount = 0;

  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber === 1) return;
    const rawRef = cellToString(row.getCell(refCol).value).trim().toUpperCase();
    const rawName = cleanName(cellToString(row.getCell(nameCol).value));
    const rawStatus = cellToString(row.getCell(statusCol).value).trim().toLowerCase();

    if (!rawRef && !rawName && !rawStatus) return;
    totalRows += 1;

    if (rawStatus !== 'confirmed') {
      skippedPendingOrOther += 1;
      return;
    }

    const match = REF_PATTERN.exec(rawRef);
    if (!match || !ALLOWED_PREFIXES.has(match[1])) {
      skippedUnrecognizedPrefix += 1;
      return;
    }

    if (!rawName) {
      skippedBlankName += 1;
      return;
    }

    const prefix = match[1];
    const digits = match[2];
    const numericId = digits.length < 4 ? digits.padStart(4, '0') : digits;
    const ref = `${prefix}-${numericId}`;

    if (seenRefs.has(ref)) {
      throw new Error(`Duplicate canonical ref detected at row ${rowNumber}. Aborting.`);
    }
    if (seenNumericIds.has(numericId)) {
      throw new Error(
        `Numeric ID collision detected at row ${rowNumber} across prefixes (${seenNumericIds.get(numericId)} vs ${prefix}). Aborting.`,
      );
    }

    if (/^[=+\-@\t\r]/.test(rawName)) {
      formulaRiskCount += 1;
    }

    seenRefs.set(ref, true);
    seenNumericIds.set(numericId, prefix);
    prefixCounts[prefix] += 1;
    records.push({ ref, numeric_id: numericId, name: rawName });
  });

  records.sort((a, b) => a.numeric_id.localeCompare(b.numeric_id) || a.ref.localeCompare(b.ref));

  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  // 1. Atomic SQL upsert file (paste directly into Supabase SQL Editor)
  const sqlLines = [
    '-- KRITI 2027 — Minimal Delegate Seed (IDs & Names ONLY)',
    '-- Generated locally from input/ workbook. DO NOT COMMIT TO GIT.',
    '-- Safe to re-run: idempotent upsert preserves all token_claims history.',
    '',
    'begin;',
    '',
    'insert into public.delegates (ref, numeric_id, name, is_active)',
    'values',
  ];

  records.forEach((rec, idx) => {
    const suffix = idx === records.length - 1 ? '' : ',';
    sqlLines.push(`  (${sqlLiteral(rec.ref)}, ${sqlLiteral(rec.numeric_id)}, ${sqlLiteral(rec.name)}, true)${suffix}`);
  });

  sqlLines.push(
    'on conflict (ref) do update',
    '  set numeric_id = excluded.numeric_id,',
    '      name = excluded.name,',
    '      updated_at = now();',
    '',
    'commit;',
    '',
    '-- Verify counts after load:',
    'select',
    '  count(*) as total_delegates,',
    '  count(*) filter (where is_active) as active_delegates,',
    "  count(*) filter (where ref like 'KACT-%') as kact_count,",
    "  count(*) filter (where ref like 'KPAS-%') as kpas_count,",
    "  count(*) filter (where ref like 'KPGD-%') as kpgd_count",
    'from public.delegates;',
    '',
  );

  const sqlPath = path.join(OUTPUT_DIR, 'delegates_minimal.sql');
  fs.writeFileSync(sqlPath, sqlLines.join('\n'), 'utf8');

  // 2. Minimal CSV file (for Supabase Table Editor -> Import CSV)
  const csvLines = ['ref,numeric_id,name'];
  for (const rec of records) {
    csvLines.push(`${csvCell(rec.ref)},${csvCell(rec.numeric_id)},${csvCell(rec.name)}`);
  }
  const csvPath = path.join(OUTPUT_DIR, 'delegates_minimal.csv');
  fs.writeFileSync(csvPath, csvLines.join('\n') + '\n', 'utf8');

  // 3. Optional 1-line bootstrap admin allowlist snippet (gitignored!)
  if (!skipAdmin) {
    const adminEmail = (process.env.BOOTSTRAP_ADMIN_EMAIL || '<YOUR_ADMIN_EMAIL>').trim().toLowerCase();
    const adminName = (process.env.BOOTSTRAP_ADMIN_NAME || 'Chief Admin').trim();
    const adminSql = [
      '-- KRITI 2027 — Bootstrap Admin Google OAuth Allowlist',
      '-- Paste this into Supabase Dashboard -> SQL Editor -> Run once.',
      '-- DO NOT COMMIT TO GIT.',
      '',
      'insert into public.staff_allowlist (email, display_name, role)',
      `values (${sqlLiteral(adminEmail)}, ${sqlLiteral(adminName)}, 'admin')`,
      "on conflict (email) do update set role = 'admin';",
      '',
      '-- Verify:',
      'select email, display_name, role from public.staff_allowlist;',
      '',
    ].join('\n');
    fs.writeFileSync(path.join(OUTPUT_DIR, 'bootstrap_admin.sql'), adminSql, 'utf8');
  }

  console.log(
    JSON.stringify(
      {
        status: 'OK',
        source_sheet: 'All participants',
        total_rows_scanned: totalRows,
        eligible_exported: records.length,
        prefix_counts: prefixCounts,
        numeric_id_collisions: 0,
        skipped_non_confirmed: skippedPendingOrOther,
        skipped_unrecognized_prefix: skippedUnrecognizedPrefix,
        skipped_blank_name: skippedBlankName,
        formula_like_names_detected: formulaRiskCount,
        sql_bytes: fs.statSync(sqlPath).size,
        csv_bytes: fs.statSync(csvPath).size,
        outputs: [
          'supabase/seed/delegates_minimal.sql',
          'supabase/seed/delegates_minimal.csv',
          ...(skipAdmin ? [] : ['supabase/seed/bootstrap_admin.sql']),
        ],
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error('Seed generation failed:', err.message);
  process.exit(1);
});
