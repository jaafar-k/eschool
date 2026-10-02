/** Minimal CSV helpers (no external deps). RFC-style quoting. */

const MAX_IMPORT_ROWS = 2000;

export type CsvImportError = { row: number; message: string };

export type CsvImportResult = {
  created: number;
  updated: number;
  skipped: number;
  errors: CsvImportError[];
};

export function emptyImportResult(): CsvImportResult {
  return { created: 0, updated: 0, skipped: 0, errors: [] };
}

/** Escape a single CSV field. */
export function csvEscape(value: string | number | null | undefined): string {
  const s = value == null ? '' : String(value);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function toCsv(headers: string[], rows: Array<Array<string | number | null | undefined>>): string {
  const lines = [
    headers.map(csvEscape).join(','),
    ...rows.map((row) => row.map(csvEscape).join(',')),
  ];
  return `${lines.join('\n')}\n`;
}

/** Parse CSV text into header + row objects (keyed by header). */
export function parseCsv(text: string): { headers: string[]; rows: Record<string, string>[] } {
  const records = parseCsvRecords(text);
  if (!records.length) {
    return { headers: [], rows: [] };
  }
  const headers = records[0].map((h) => h.trim());
  if (records.length - 1 > MAX_IMPORT_ROWS) {
    throw new Error(`CSV exceeds max ${MAX_IMPORT_ROWS} data rows`);
  }
  const rows: Record<string, string>[] = [];
  for (let i = 1; i < records.length; i++) {
    const cells = records[i];
    // Skip completely empty lines
    if (cells.every((c) => !c.trim())) continue;
    const row: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      row[headers[c]] = (cells[c] ?? '').trim();
    }
    rows.push(row);
  }
  return { headers, rows };
}

/** Parse raw CSV into array-of-arrays, handling quotes. */
function parseCsvRecords(text: string): string[][] {
  const normalized = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const records: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    if (inQuotes) {
      if (ch === '"') {
        if (normalized[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
      continue;
    }
    if (ch === ',') {
      row.push(field);
      field = '';
      continue;
    }
    if (ch === '\n') {
      row.push(field);
      records.push(row);
      row = [];
      field = '';
      continue;
    }
    field += ch;
  }
  // Last field / row
  if (field.length || row.length) {
    row.push(field);
    records.push(row);
  }
  return records;
}

export function requireHeaders(headers: string[], required: string[]) {
  const set = new Set(headers.map((h) => h.trim()));
  const missing = required.filter((h) => !set.has(h));
  if (missing.length) {
    throw new Error(`Missing CSV columns: ${missing.join(', ')}`);
  }
}
