import { describe, expect, it } from 'vitest';
import { buildCsv, sanitizeCsvCell } from '../src/utils/csvExport';

describe('csvExport', () => {
  it('neutralizes spreadsheet formula injection prefixes', () => {
    expect(sanitizeCsvCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
    expect(sanitizeCsvCell('+cmd|calc')).toBe("'+cmd|calc");
    expect(sanitizeCsvCell('-1+1')).toBe("'-1+1");
    expect(sanitizeCsvCell('@HYPERLINK("http://example.com")')).toBe(
      `"'@HYPERLINK(""http://example.com"")"`,
    );
    expect(sanitizeCsvCell('\tFORMULA')).toBe("'\tFORMULA");
    expect(sanitizeCsvCell('\rFORMULA')).toBe(`"'\rFORMULA"`);
  });

  it('quotes RFC 4180 delimiters and escapes double quotes', () => {
    expect(sanitizeCsvCell('Example, "Delegate"')).toBe('"Example, ""Delegate"""');
    expect(sanitizeCsvCell('Line1\nLine2')).toBe('"Line1\nLine2"');
    expect(sanitizeCsvCell(null)).toBe('');
    expect(sanitizeCsvCell(42)).toBe('42');
  });

  it('builds CRLF-terminated CSV output', () => {
    const csv = buildCsv(['Ref', 'Name'], [['KACT-9001', 'Example Delegate']]);
    expect(csv).toBe('Ref,Name\r\nKACT-9001,Example Delegate\r\n');
  });
});
