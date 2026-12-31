export type DelegatePrefix = 'KACT' | 'KPAS' | 'KPGD' | 'KORG';

export interface ParsedDelegateInput {
  /** Normalized lookup string sent to RPC (e.g., "KACT-9001" or "9001") */
  query: string;
  /** Canonical full ref when a valid prefix was supplied, else null */
  canonicalRef: string | null;
  /** Normalized 4+ digit numeric suffix */
  numericId: string;
  prefix: DelegatePrefix | null;
  kind: 'prefixed_ref' | 'numeric_only';
}

const PREFIXED_PATTERN = /^(KACT|KPAS|KPGD|KORG)-(\d{1,6})$/;
const NUMERIC_PATTERN = /^(\d{1,6})$/;

/**
 * Parses QR payloads or manual ID entries into a canonical delegate lookup descriptor.
 * - Accepts hyphenated KACT-XXXX / KPAS-XXXX / KPGD-XXXX / KORG-XXXX (case-insensitive, trimmed).
 * - Accepts bare digits (e.g. "42" -> "0042", "9001" -> "9001").
 * - Rejects KUNC-* and all arbitrary/malformed payloads safely.
 */
export function parseDelegateInput(raw: string): ParsedDelegateInput | null {
  const clean = raw.trim().toUpperCase();
  if (!clean) return null;

  const prefixed = PREFIXED_PATTERN.exec(clean);
  if (prefixed) {
    const prefix = prefixed[1] as DelegatePrefix;
    const rawDigits = prefixed[2];
    const numericId = rawDigits.length < 4 ? rawDigits.padStart(4, '0') : rawDigits;
    const canonicalRef = `${prefix}-${numericId}`;
    return {
      query: canonicalRef,
      canonicalRef,
      numericId,
      prefix,
      kind: 'prefixed_ref',
    };
  }

  const numeric = NUMERIC_PATTERN.exec(clean);
  if (numeric) {
    const rawDigits = numeric[1];
    const numericId = rawDigits.length < 4 ? rawDigits.padStart(4, '0') : rawDigits;
    return {
      query: numericId,
      canonicalRef: null,
      numericId,
      prefix: null,
      kind: 'numeric_only',
    };
  }

  return null;
}

export function getPrefixLabel(ref: string): 'ACT' | 'PAS' | 'PG' | 'ORG' | 'OTHER' {
  if (ref.startsWith('KACT-')) return 'ACT';
  if (ref.startsWith('KPAS-')) return 'PAS';
  if (ref.startsWith('KPGD-')) return 'PG';
  if (ref.startsWith('KORG-')) return 'ORG';
  return 'OTHER';
}
