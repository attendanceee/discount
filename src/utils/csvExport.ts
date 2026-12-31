/**
 * Escapes CSV cells per RFC 4180 AND neutralizes spreadsheet formula injection
 * (=, +, -, @, TAB, CR prefixes) before download.
 */
export function sanitizeCsvCell(value: unknown): string {
  let str = value === null || value === undefined ? '' : String(value);
  str = str.replace(/\0/g, '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCsv(headers: string[], rows: Array<Array<unknown>>): string {
  const lines = [headers.map(sanitizeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(sanitizeCsvCell).join(','));
  }
  return lines.join('\r\n') + '\r\n';
}

export function downloadCsv(filename: string, headers: string[], rows: Array<Array<unknown>>): void {
  const content = buildCsv(headers, rows);
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
