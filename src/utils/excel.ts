import * as XLSX from 'xlsx';

export type ExcelCell = string | number | boolean | null | undefined;

export interface ExcelSheetSpec {
  name: string;
  rows: ExcelCell[][];
}

function sanitizeSheetName(raw: string, usedNames: Set<string>): string {
  const cleaned = (raw || 'Sheet')
    .replace(/[:\\/?*[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim() || 'Sheet';

  let candidate = cleaned.slice(0, 31);
  let counter = 2;
  while (usedNames.has(candidate.toLowerCase())) {
    const suffix = ` (${counter})`;
    candidate = `${cleaned.slice(0, 31 - suffix.length)}${suffix}`;
    counter += 1;
  }
  usedNames.add(candidate.toLowerCase());
  return candidate;
}

function computeColWidths(rows: ExcelCell[][]): Array<{ wch: number }> {
  const maxCols = rows.reduce((max, r) => Math.max(max, r.length), 0);
  const widths: Array<{ wch: number }> = [];

  for (let colIdx = 0; colIdx < maxCols; colIdx += 1) {
    let maxLen = 6;
    for (let rowIdx = 0; rowIdx < rows.length; rowIdx += 1) {
      const val = rows[rowIdx]?.[colIdx];
      if (val === null || val === undefined || val === '') continue;
      let len: number;
      if (typeof val === 'number') {
        len = Math.abs(val) >= 1000 ? val.toLocaleString('id-ID').length : String(val).length;
      } else {
        len = String(val).length;
      }
      if (len > maxLen) maxLen = len;
    }
    widths.push({ wch: Math.min(48, Math.max(8, maxLen + 2)) });
  }

  return widths;
}

export function exportRowsToExcel(
  filename: string,
  sheets: ExcelSheetSpec[]
): void {
  const wb = XLSX.utils.book_new();
  const usedNames = new Set<string>();

  for (const sheet of sheets) {
    const normalizedRows = sheet.rows.map((row) =>
      row.map((cell) => (cell === undefined ? null : cell))
    );
    const ws = XLSX.utils.aoa_to_sheet(normalizedRows);
    ws['!cols'] = computeColWidths(normalizedRows);
    const safeName = sanitizeSheetName(sheet.name, usedNames);
    XLSX.utils.book_append_sheet(wb, ws, safeName);
  }

  const finalFilename = filename.toLowerCase().endsWith('.xlsx')
    ? filename
    : `${filename}.xlsx`;

  XLSX.writeFile(wb, finalFilename);
}
