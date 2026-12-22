export type CsvValue = string | number | boolean | null | undefined;

/**
 * RFC 4180 with CRLF line ends and a byte order mark, without which Excel reads UTF-8 names as the
 * local code page. An empty cell means not applicable or not known, never 0. A text cell that
 * starts like a formula is prefixed with an apostrophe, so a name cannot run as one in a
 * spreadsheet; numbers are written as they are, so a negative number is still a number.
 */
export function toCsv(header: string[], rows: CsvValue[][]): string {
  const lines = [header, ...rows].map((row) => row.map(cell).join(','));
  return '\ufeff' + lines.join('\r\n') + '\r\n';
}

function cell(value: CsvValue): string {
  if (value == null) {
    return '';
  }
  if (typeof value !== 'string') {
    return String(value);
  }
  const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}
