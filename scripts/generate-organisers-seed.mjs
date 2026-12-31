#!/usr/bin/env node
/**
 * Local minimal-PII organiser seed & shareable ID sheet generator.
 * Reads gitignored input/organisers.tsv (Committee \t Name \t Batch \t Role),
 * normalizes names (trim, collapse spaces, title-case multi-letter ALL-CAPS words),
 * assigns reverse 4-digit IDs counting DOWN from --start-id (default 9999),
 * verifies zero numeric ID collisions against input/delegates.xlsx (if present),
 * and checks aggregate case-insensitive name overlap against confirmed delegates.
 *
 * Outputs strictly to gitignored folders:
 *   - supabase/seed/organisers_minimal.sql  (atomic upsert: ref, numeric_id, name, is_active)
 *   - supabase/seed/organisers_minimal.csv  (ref,numeric_id,name for Table Editor CSV import)
 *   - output/organisers_id_sheet.csv        (printable roster with committee/batch/role/overlap flag)
 *   - output/organisers_share_list.md       (clean Markdown table grouped by order)
 *   - output/organisers_share_list.txt      (compact WhatsApp/plain-text shareable list)
 *
 * Prints aggregate counts ONLY — zero personal names written to stdout.
 */
import fs from 'node:fs';
import path from 'node:path';
import ExcelJS from 'exceljs';

const args = process.argv.slice(2);
const fileFlagIdx = args.indexOf('--file');
const startFlagIdx = args.indexOf('--start-id');

const INPUT_FILE =
  fileFlagIdx !== -1 && args[fileFlagIdx + 1]
    ? path.resolve(process.cwd(), args[fileFlagIdx + 1])
    : path.resolve(process.cwd(), 'input', 'organisers.tsv');
const DELEGATES_XLSX = path.resolve(process.cwd(), 'input', 'delegates.xlsx');
const SEED_DIR = path.resolve(process.cwd(), 'supabase', 'seed');
const OUTPUT_DIR = path.resolve(process.cwd(), 'output');

const START_ID =
  startFlagIdx !== -1 && args[startFlagIdx + 1]
    ? Number.parseInt(args[startFlagIdx + 1], 10)
    : 9999;

if (!Number.isInteger(START_ID) || START_ID < 1000 || START_ID > 9999) {
  throw new Error('--start-id must be an integer between 1000 and 9999.');
}

function normalizeName(raw) {
  const collapsed = raw.replace(/\0/g, '').replace(/\s+/g, ' ').trim();
  return collapsed
    .split(' ')
    .map((word) => {
      // Normalize multi-letter ALL-CAPS words (e.g., "SUMANTH" -> "Sumanth") while preserving initials ("V", "S K")
      if (word.length >= 2 && word === word.toUpperCase() && /^[A-Z]+$/.test(word)) {
        return word[0] + word.slice(1).toLowerCase();
      }
      return word;
    })
    .join(' ');
}

function sqlLiteral(str) {
  return `'${str.replace(/\0/g, '').replace(/'/g, "''")}'`;
}

function csvCell(str) {
  const safe = String(str ?? '').replace(/\0/g, '');
  const guarded = /^[=+\-@\t\r]/.test(safe) ? `'${safe}` : safe;
  if (/[",\r\n]/.test(guarded)) {
    return `"${guarded.replace(/"/g, '""')}"`;
  }
  return guarded;
}

async function loadDelegateChecks() {
  const numericIds = new Set();
  const confirmedNames = new Set();
  if (!fs.existsSync(DELEGATES_XLSX)) {
    return { checked: false, numericIds, confirmedNames };
  }
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(DELEGATES_XLSX);
  const ws = wb.getWorksheet('All participants');
  if (!ws) return { checked: false, numericIds, confirmedNames };

  const headers = {};
  ws.getRow(1).eachCell((cell, colNumber) => {
    headers[String(cell.value ?? '').trim().toLowerCase()] = colNumber;
  });

  ws.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber === 1) return;
    const status = String(row.getCell(headers['status']).value ?? '').trim().toLowerCase();
    const ref = String(row.getCell(headers['ref']).value ?? '').trim().toUpperCase();
    const name = normalizeName(String(row.getCell(headers['name']).value ?? '')).toLowerCase();
    if (status === 'confirmed' && /^(KACT|KPAS|KPGD)-(\d+)$/.test(ref)) {
      const digits = ref.split('-')[1];
      const padded = digits.length < 4 ? digits.padStart(4, '0') : digits;
      numericIds.add(padded);
      if (name) confirmedNames.add(name);
    }
  });
  return { checked: true, numericIds, confirmedNames };
}

async function main() {
  if (!fs.existsSync(INPUT_FILE)) {
    throw new Error(`Missing organiser TSV file at ${path.relative(process.cwd(), INPUT_FILE)}.`);
  }

  const lines = fs
    .readFileSync(INPUT_FILE, 'utf8')
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);

  const { checked, numericIds: delegateNumericIds, confirmedNames } = await loadDelegateChecks();

  const seenOrgNames = new Set();
  const seenRefs = new Set();
  const records = [];
  let overlapCount = 0;

  lines.forEach((line, idx) => {
    const parts = line.split('\t');
    if (parts.length < 4) {
      throw new Error(`Row ${idx + 1} has fewer than 4 tab-separated columns.`);
    }
    const committee = parts[0].replace(/\s+/g, ' ').trim();
    const name = normalizeName(parts[1]);
    const batch = parts[2].replace(/\s+/g, ' ').trim();
    const role = parts[3].replace(/\s+/g, ' ').trim();

    if (!name) throw new Error(`Blank name at row ${idx + 1}.`);
    const nameKey = name.toLowerCase();
    if (seenOrgNames.has(nameKey)) {
      throw new Error(`Duplicate organiser name detected at row ${idx + 1}. Aborting.`);
    }
    seenOrgNames.add(nameKey);

    const assignedNum = START_ID - idx;
    if (assignedNum < 1000) {
      throw new Error(`Reverse ID counter fell below 1000 at row ${idx + 1}.`);
    }
    const numericId = String(assignedNum).padStart(4, '0');
    const ref = `KORG-${numericId}`;

    if (seenRefs.has(ref)) throw new Error(`Duplicate ref ${ref}. Aborting.`);
    if (delegateNumericIds.has(numericId)) {
      throw new Error(`Numeric ID collision detected with confirmed delegate ID ${numericId}. Aborting.`);
    }
    seenRefs.add(ref);

    const overlapsDelegate = confirmedNames.has(nameKey);
    if (overlapsDelegate) overlapCount += 1;

    records.push({
      ref,
      numeric_id: numericId,
      name,
      committee,
      batch,
      role,
      overlaps_delegate: overlapsDelegate,
    });
  });

  fs.mkdirSync(SEED_DIR, { recursive: true });
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  // 1. Minimal SQL upsert (ref, numeric_id, name, is_active ONLY)
  const sqlLines = [
    '-- KRITI 2027 — Minimal Organiser Seed (IDs & Names ONLY)',
    '-- Generated locally from input/organisers.tsv. DO NOT COMMIT TO GIT.',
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
    '  count(*) filter (where ref like \'KORG-%\') as korg_total,',
    '  count(*) filter (where ref like \'KORG-%\' and is_active) as korg_active',
    'from public.delegates;',
    '',
  );
  const sqlPath = path.join(SEED_DIR, 'organisers_minimal.sql');
  fs.writeFileSync(sqlPath, sqlLines.join('\n'), 'utf8');

  // 2. Minimal CSV (Supabase Table Editor CSV import)
  const minCsv = ['ref,numeric_id,name'];
  for (const r of records) {
    minCsv.push(`${csvCell(r.ref)},${csvCell(r.numeric_id)},${csvCell(r.name)}`);
  }
  const minCsvPath = path.join(SEED_DIR, 'organisers_minimal.csv');
  fs.writeFileSync(minCsvPath, minCsv.join('\n') + '\n', 'utf8');

  // 3. Printable local roster CSV (QR mail-merge + committee/batch/role)
  const sheetCsv = ['ref,numeric_id,name,committee,batch,role,possible_delegate_name_overlap'];
  for (const r of records) {
    sheetCsv.push(
      [
        csvCell(r.ref),
        csvCell(r.numeric_id),
        csvCell(r.name),
        csvCell(r.committee),
        csvCell(r.batch),
        csvCell(r.role),
        r.overlaps_delegate ? 'CHECK' : 'NO',
      ].join(','),
    );
  }
  const sheetCsvPath = path.join(OUTPUT_DIR, 'organisers_id_sheet.csv');
  fs.writeFileSync(sheetCsvPath, sheetCsv.join('\n') + '\n', 'utf8');

  // 4. Shareable Markdown table
  const mdLines = [
    '# KRITI 2027 — Organiser Food Coupon IDs',
    '',
    `> Total: **${records.length}** organisers (\`${records[0].ref}\` → \`${records[records.length - 1].ref}\`). Keep private — do not commit to Git.`,
    '',
    '| ID | Name | Committee | Role | Batch |',
    '| --- | --- | --- | --- | --- |',
  ];
  for (const r of records) {
    mdLines.push(`| \`${r.ref}\` | ${r.name} | ${r.committee} | ${r.role} | ${r.batch} |`);
  }
  mdLines.push('');
  const mdPath = path.join(OUTPUT_DIR, 'organisers_share_list.md');
  fs.writeFileSync(mdPath, mdLines.join('\n'), 'utf8');

  // 5. Shareable WhatsApp / plain-text list grouped by committee
  const byCommittee = new Map();
  for (const r of records) {
    if (!byCommittee.has(r.committee)) byCommittee.set(r.committee, []);
    byCommittee.get(r.committee).push(r);
  }
  const txtLines = [
    'KRITI 2027 — Organiser Food Coupon IDs',
    `Range: ${records[0].ref} to ${records[records.length - 1].ref} (${records.length} total)`,
    'Show your QR code or tell your 4-digit ID at the hospitality desk.',
    '',
  ];
  for (const [committee, members] of byCommittee.entries()) {
    txtLines.push(`[${committee}]`);
    for (const m of members) {
      txtLines.push(`${m.ref} — ${m.name} (${m.role})`);
    }
    txtLines.push('');
  }
  const txtPath = path.join(OUTPUT_DIR, 'organisers_share_list.txt');
  fs.writeFileSync(txtPath, txtLines.join('\n'), 'utf8');

  console.log(
    JSON.stringify(
      {
        status: 'OK',
        total_organisers: records.length,
        start_ref: records[0].ref,
        end_ref: records[records.length - 1].ref,
        checked_against_delegates_xlsx: checked,
        numeric_id_collisions: 0,
        possible_delegate_name_overlaps: overlapCount,
        sql_bytes: fs.statSync(sqlPath).size,
        outputs: [
          'supabase/seed/organisers_minimal.sql',
          'supabase/seed/organisers_minimal.csv',
          'output/organisers_id_sheet.csv',
          'output/organisers_share_list.md',
          'output/organisers_share_list.txt',
        ],
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error('Organiser seed generation failed:', err.message);
  process.exit(1);
});
