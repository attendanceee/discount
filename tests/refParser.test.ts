import { describe, expect, it } from 'vitest';
import { getPrefixLabel, parseDelegateInput } from '../src/utils/refParser';

describe('parseDelegateInput', () => {
  it('accepts hyphenated KACT, KPAS, and KPGD refs case-insensitively', () => {
    expect(parseDelegateInput('kact-9001')).toEqual({
      query: 'KACT-9001',
      canonicalRef: 'KACT-9001',
      numericId: '9001',
      prefix: 'KACT',
      kind: 'prefixed_ref',
    });
    expect(parseDelegateInput('  KPAS-9042  ')).toEqual({
      query: 'KPAS-9042',
      canonicalRef: 'KPAS-9042',
      numericId: '9042',
      prefix: 'KPAS',
      kind: 'prefixed_ref',
    });
    expect(parseDelegateInput('KPGD-9105')).toEqual({
      query: 'KPGD-9105',
      canonicalRef: 'KPGD-9105',
      numericId: '9105',
      prefix: 'KPGD',
      kind: 'prefixed_ref',
    });
    expect(parseDelegateInput('korg-9999')).toEqual({
      query: 'KORG-9999',
      canonicalRef: 'KORG-9999',
      numericId: '9999',
      prefix: 'KORG',
      kind: 'prefixed_ref',
    });
  });

  it('left-pads short numeric suffixes to 4 digits', () => {
    expect(parseDelegateInput('42')).toEqual({
      query: '0042',
      canonicalRef: null,
      numericId: '0042',
      prefix: null,
      kind: 'numeric_only',
    });
    expect(parseDelegateInput('kact-7')).toEqual({
      query: 'KACT-0007',
      canonicalRef: 'KACT-0007',
      numericId: '0007',
      prefix: 'KACT',
      kind: 'prefixed_ref',
    });
    expect(parseDelegateInput('900')).toEqual({
      query: '0900',
      canonicalRef: null,
      numericId: '0900',
      prefix: null,
      kind: 'numeric_only',
    });
  });

  it('preserves 4+ digit numeric IDs as-is', () => {
    expect(parseDelegateInput('9999')?.query).toBe('9999');
    expect(parseDelegateInput('12345')?.query).toBe('12345');
  });

  it('rejects KUNC pending refs, blanks, and malformed strings', () => {
    expect(parseDelegateInput('KUNC-9001')).toBeNull();
    expect(parseDelegateInput('kunc-AB12')).toBeNull();
    expect(parseDelegateInput('')).toBeNull();
    expect(parseDelegateInput('   ')).toBeNull();
    expect(parseDelegateInput('KACT9001')).toBeNull();
    expect(parseDelegateInput('KACT-9001-EXTRA')).toBeNull();
    expect(parseDelegateInput('DROP TABLE delegates')).toBeNull();
  });
});

describe('getPrefixLabel', () => {
  it('maps prefixes cleanly', () => {
    expect(getPrefixLabel('KACT-9001')).toBe('ACT');
    expect(getPrefixLabel('KPAS-9002')).toBe('PAS');
    expect(getPrefixLabel('KPGD-9003')).toBe('PG');
    expect(getPrefixLabel('KORG-9999')).toBe('ORG');
    expect(getPrefixLabel('OTHER-9004')).toBe('OTHER');
  });
});
