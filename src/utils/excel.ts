import type { Alignment, Borders, Fill, Font, Worksheet } from 'exceljs';

export type ExcelCell = string | number | boolean | null | undefined;

export interface ExcelCellStyleOverride {
  /** ARGB hex fill color, e.g. 'FFEF4444' */
  fill?: string;
  /** ARGB hex font color, e.g. 'FFFFFFFF' */
  fontColor?: string;
  bold?: boolean;
  align?: 'left' | 'center' | 'right';
}

export interface ExcelSheetSpec {
  name: string;
  rows: ExcelCell[][];
  /** Optional per-cell visual override (0-indexed raw row and column coordinates). */
  cellStyleResolver?: (
    rowIndex: number,
    colIndex: number,
    value: ExcelCell
  ) => ExcelCellStyleOverride | undefined;
  /** Optional extra merged ranges (1-indexed Excel coordinates). */
  merges?: StyledExcelMerge[];
}

export interface StyledExcelMerge {
  startRow: number; // 1-indexed
  startCol: number; // 1-indexed
  endRow: number; // 1-indexed
  endCol: number; // 1-indexed
}

export type StyledExcelCellTone =
  | 'default'
  | 'title'
  | 'subtitle'
  | 'meta-label'
  | 'meta-value'
  | 'header'
  | 'header-teal'
  | 'header-amber'
  | 'section'
  | 'zebra'
  | 'total'
  | 'subtotal'
  | 'shift1'
  | 'shift2'
  | 'check'
  | 'paraf'
  | 'note'
  | 'ok'
  | 'warn';

export interface StyledExcelSheetSpec {
  name: string;
  title?: string;
  subtitle?: string;
  /** Number of columns in the main table (used for title/subtitle merges). */
  columnCount: number;
  /** Header row(s) right above the data body (1 or more rows). */
  headers: ExcelCell[][];
  /** Optional header tones per column (applies to last header row). */
  headerTones?: Array<StyledExcelCellTone | undefined>;
  /** Body rows below the header. */
  rows: ExcelCell[][];
  /** Optional per-row style overrides (0-indexed into `rows`). */
  rowTones?: Array<StyledExcelCellTone | undefined>;
  /** Optional per-cell style overrides (row index relative to `rows`, col index 0-based). */
  cellTones?: Record<string, StyledExcelCellTone>;
  /** Optional explicit alignments per column (0-based). */
  columnAligns?: Array<'left' | 'center' | 'right' | undefined>;
  /** Optional explicit number formats per column (0-based). */
  columnNumFmts?: Array<string | undefined>;
  /** Optional minimum/maximum width caps per column (0-based). */
  columnWidthBounds?: Array<{ min?: number; max?: number } | undefined>;
  /** Extra merges inside the worksheet (1-indexed Excel coordinates). */
  merges?: StyledExcelMerge[];
  /** Columns to freeze on the left of the frozen pane. */
  freezeCols?: number;
  /** Add AutoFilter on the main header row (only recommended without vertical merges). */
  autoFilter?: boolean;
  /** Force landscape orientation (defaults to columnCount >= 6). */
  landscape?: boolean;
  /** Optional legend/footer note rows placed beneath the table. */
  footerNotes?: string[];
  /** Whether to highlight ✓ marks and S1/S2 tags automatically. */
  smartStatusStyle?: boolean;
}

const FONT_NAME = 'Calibri';

const COLOR = {
  tealDark: 'FF0F766E',
  tealHeader: 'FF115E59',
  tealSoft: 'FFF0FDFA',
  tealBorder: 'FF99F6E4',
  slateHeader: 'FF1E293B',
  slateDark: 'FF0F172A',
  slateText: 'FF334155',
  slateMuted: 'FF64748B',
  slateSoft: 'FFF8FAFC',
  slatePanel: 'FFF1F5F9',
  slateTotal: 'FFE2E8F0',
  borderLight: 'FFCBD5E1',
  borderHeader: 'FF0F172A',
  amberHeader: 'FFB45309',
  amberSoft: 'FFFFFBEB',
  amberText: 'FF92400E',
  emeraldSoft: 'FFECFDF5',
  emeraldText: 'FF047857',
  roseSoft: 'FFFFF1F2',
  roseText: 'FFBE123C',
  white: 'FFFFFFFF',
};

const THIN_BORDER: Partial<Borders> = {
  top: { style: 'thin', color: { argb: COLOR.borderLight } },
  bottom: { style: 'thin', color: { argb: COLOR.borderLight } },
  left: { style: 'thin', color: { argb: COLOR.borderLight } },
  right: { style: 'thin', color: { argb: COLOR.borderLight } },
};

const HEADER_BORDER: Partial<Borders> = {
  top: { style: 'thin', color: { argb: COLOR.borderHeader } },
  bottom: { style: 'medium', color: { argb: COLOR.borderHeader } },
  left: { style: 'thin', color: { argb: COLOR.borderLight } },
  right: { style: 'thin', color: { argb: COLOR.borderLight } },
};

const TOTAL_BORDER: Partial<Borders> = {
  top: { style: 'thin', color: { argb: COLOR.slateHeader } },
  bottom: { style: 'double', color: { argb: COLOR.slateHeader } },
  left: { style: 'thin', color: { argb: COLOR.borderLight } },
  right: { style: 'thin', color: { argb: COLOR.borderLight } },
};

function solidFill(argb: string): Fill {
  return { type: 'pattern', pattern: 'solid', fgColor: { argb } };
}

function makeFont(overrides: Partial<Font> = {}): Partial<Font> {
  return {
    name: FONT_NAME,
    size: 10,
    color: { argb: COLOR.slateDark },
    ...overrides,
  };
}

function applyTone(
  cell: { font: Partial<Font>; fill: Fill; border: Partial<Borders>; alignment: Partial<Alignment> },
  tone: StyledExcelCellTone,
  alignOverride?: 'left' | 'center' | 'right'
): void {
  const baseAlign: Partial<Alignment> = {
    vertical: 'middle',
    wrapText: true,
    ...(alignOverride ? { horizontal: alignOverride } : {}),
  };

  switch (tone) {
    case 'title':
      cell.font = makeFont({ size: 13, bold: true, color: { argb: COLOR.white } });
      cell.fill = solidFill(COLOR.tealDark);
      cell.border = {
        top: { style: 'medium', color: { argb: COLOR.tealDark } },
        bottom: { style: 'thin', color: { argb: COLOR.tealHeader } },
        left: { style: 'thin', color: { argb: COLOR.tealDark } },
        right: { style: 'thin', color: { argb: COLOR.tealDark } },
      };
      cell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true, indent: 1 };
      return;
    case 'subtitle':
      cell.font = makeFont({ size: 9.5, italic: true, color: { argb: COLOR.tealHeader } });
      cell.fill = solidFill(COLOR.tealSoft);
      cell.border = {
        bottom: { style: 'thin', color: { argb: COLOR.tealBorder } },
        left: { style: 'thin', color: { argb: COLOR.borderLight } },
        right: { style: 'thin', color: { argb: COLOR.borderLight } },
      };
      cell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true, indent: 1 };
      return;
    case 'meta-label':
      cell.font = makeFont({ size: 9.5, bold: true, color: { argb: COLOR.slateText } });
      cell.fill = solidFill(COLOR.slatePanel);
      cell.border = THIN_BORDER;
      cell.alignment = { ...baseAlign, horizontal: alignOverride ?? 'left' };
      return;
    case 'meta-value':
      cell.font = makeFont({ size: 9.5, color: { argb: COLOR.slateDark } });
      cell.fill = solidFill(COLOR.white);
      cell.border = THIN_BORDER;
      cell.alignment = { ...baseAlign, horizontal: alignOverride ?? 'left' };
      return;
    case 'header':
      cell.font = makeFont({ size: 10, bold: true, color: { argb: COLOR.white } });
      cell.fill = solidFill(COLOR.slateHeader);
      cell.border = HEADER_BORDER;
      cell.alignment = { ...baseAlign, horizontal: alignOverride ?? 'center' };
      return;
    case 'header-teal':
      cell.font = makeFont({ size: 10, bold: true, color: { argb: COLOR.white } });
      cell.fill = solidFill(COLOR.tealDark);
      cell.border = HEADER_BORDER;
      cell.alignment = { ...baseAlign, horizontal: alignOverride ?? 'center' };
      return;
    case 'header-amber':
      cell.font = makeFont({ size: 10, bold: true, color: { argb: COLOR.white } });
      cell.fill = solidFill(COLOR.amberHeader);
      cell.border = HEADER_BORDER;
      cell.alignment = { ...baseAlign, horizontal: alignOverride ?? 'center' };
      return;
    case 'section':
      cell.font = makeFont({ size: 10, bold: true, color: { argb: COLOR.tealHeader } });
      cell.fill = solidFill(COLOR.tealSoft);
      cell.border = THIN_BORDER;
      cell.alignment = { ...baseAlign, horizontal: alignOverride ?? 'left' };
      return;
    case 'zebra':
      cell.font = makeFont({ size: 9.5, color: { argb: COLOR.slateDark } });
      cell.fill = solidFill(COLOR.slateSoft);
      cell.border = THIN_BORDER;
      cell.alignment = baseAlign;
      return;
    case 'subtotal':
      cell.font = makeFont({ size: 9.5, bold: true, color: { argb: COLOR.slateDark } });
      cell.fill = solidFill(COLOR.slatePanel);
      cell.border = {
        top: { style: 'thin', color: { argb: COLOR.slateText } },
        bottom: { style: 'thin', color: { argb: COLOR.slateText } },
        left: { style: 'thin', color: { argb: COLOR.borderLight } },
        right: { style: 'thin', color: { argb: COLOR.borderLight } },
      };
      cell.alignment = baseAlign;
      return;
    case 'total':
      cell.font = makeFont({ size: 10, bold: true, color: { argb: COLOR.slateDark } });
      cell.fill = solidFill(COLOR.slateTotal);
      cell.border = TOTAL_BORDER;
      cell.alignment = baseAlign;
      return;
    case 'shift1':
      cell.font = makeFont({ size: 9.5, bold: true, color: { argb: COLOR.tealHeader } });
      cell.fill = solidFill(COLOR.tealSoft);
      cell.border = THIN_BORDER;
      cell.alignment = { ...baseAlign, horizontal: alignOverride ?? 'center' };
      return;
    case 'shift2':
      cell.font = makeFont({ size: 9.5, bold: true, color: { argb: COLOR.amberText } });
      cell.fill = solidFill(COLOR.amberSoft);
      cell.border = THIN_BORDER;
      cell.alignment = { ...baseAlign, horizontal: alignOverride ?? 'center' };
      return;
    case 'check':
      cell.font = makeFont({ size: 10.5, bold: true, color: { argb: COLOR.emeraldText } });
      cell.fill = solidFill(COLOR.emeraldSoft);
      cell.border = THIN_BORDER;
      cell.alignment = { ...baseAlign, horizontal: 'center' };
      return;
    case 'paraf':
      cell.font = makeFont({ size: 8.5, bold: true, color: { argb: COLOR.slateText } });
      cell.fill = solidFill(COLOR.slatePanel);
      cell.border = THIN_BORDER;
      cell.alignment = { ...baseAlign, horizontal: alignOverride ?? 'center' };
      return;
    case 'note':
      cell.font = makeFont({ size: 8.5, italic: true, color: { argb: COLOR.amberText } });
      cell.fill = solidFill(COLOR.amberSoft);
      cell.border = THIN_BORDER;
      cell.alignment = { ...baseAlign, horizontal: alignOverride ?? 'left' };
      return;
    case 'ok':
      cell.font = makeFont({ size: 9.5, bold: true, color: { argb: COLOR.emeraldText } });
      cell.fill = solidFill(COLOR.emeraldSoft);
      cell.border = THIN_BORDER;
      cell.alignment = { ...baseAlign, horizontal: alignOverride ?? 'center' };
      return;
    case 'warn':
      cell.font = makeFont({ size: 9.5, bold: true, color: { argb: COLOR.roseText } });
      cell.fill = solidFill(COLOR.roseSoft);
      cell.border = THIN_BORDER;
      cell.alignment = { ...baseAlign, horizontal: alignOverride ?? 'center' };
      return;
    default:
      cell.font = makeFont({ size: 9.5, color: { argb: COLOR.slateDark } });
      cell.fill = solidFill(COLOR.white);
      cell.border = THIN_BORDER;
      cell.alignment = baseAlign;
  }
}

function sanitizeSheetName(raw: string, usedNames: Set<string>): string {
  const cleaned =
    (raw || 'Sheet')
      .replace(/[:\\/?*[\]]/g, '-')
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

function formatCellDisplayLength(val: ExcelCell): number {
  if (val === null || val === undefined || val === '') return 0;
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return 0;
    const formatted = Math.abs(val) >= 1000 ? val.toLocaleString('id-ID') : String(val);
    return formatted.length;
  }
  const str = String(val);
  const lines = str.split(/\r?\n/);
  return lines.reduce((max, line) => Math.max(max, line.length), 0);
}

function estimateWrappedLines(text: string, colWidth: number): number {
  if (!text) return 1;
  const effectiveChars = Math.max(4, Math.floor(colWidth - 2));
  const paragraphs = text.split(/\r?\n/);
  let total = 0;
  for (const para of paragraphs) {
    if (!para.trim()) {
      total += 1;
      continue;
    }
    const words = para.split(/\s+/);
    let lineLen = 0;
    let lines = 1;
    for (const word of words) {
      if (word.length > effectiveChars) {
        if (lineLen > 0) {
          lines += 1;
          lineLen = 0;
        }
        lines += Math.floor((word.length - 1) / effectiveChars);
        lineLen = word.length % effectiveChars || effectiveChars;
      } else if (lineLen === 0) {
        lineLen = word.length;
      } else if (lineLen + 1 + word.length <= effectiveChars) {
        lineLen += 1 + word.length;
      } else {
        lines += 1;
        lineLen = word.length;
      }
    }
    total += lines;
  }
  return Math.max(1, total);
}

function buildMergedCellSkipSet(ws: Worksheet): Set<string> {
  const skipped = new Set<string>();
  const merges = (ws.model as { merges?: string[] })?.merges || [];
  for (const range of merges) {
    const match = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(range);
    if (!match) continue;
    const startCol = colLettersToNumber(match[1]);
    const startRow = Number(match[2]);
    const endCol = colLettersToNumber(match[3]);
    const endRow = Number(match[4]);
    if (endCol > startCol) {
      for (let r = startRow; r <= endRow; r += 1) {
        for (let c = startCol; c <= endCol; c += 1) {
          skipped.add(`${r}:${c}`);
        }
      }
    }
  }
  return skipped;
}

function colLettersToNumber(letters: string): number {
  let num = 0;
  for (let i = 0; i < letters.length; i += 1) {
    num = num * 26 + (letters.charCodeAt(i) - 64);
  }
  return num;
}

function autoFitWorksheetColumnsAndRows(
  ws: Worksheet,
  columnCount: number,
  options?: {
    columnWidthBounds?: Array<{ min?: number; max?: number } | undefined>;
    minRowHeight?: number;
    headerRowNumbers?: Set<number>;
    titleRowNumbers?: Set<number>;
    subtitleRowNumbers?: Set<number>;
    skipAutoFitRows?: Set<number>;
  }
): void {
  const horizontallyMerged = buildMergedCellSkipSet(ws);
  const widths: number[] = [];

  for (let colIdx = 1; colIdx <= columnCount; colIdx += 1) {
    let maxLen = 0;
    ws.eachRow({ includeEmpty: false }, (row, rowNum) => {
      if (options?.titleRowNumbers?.has(rowNum)) return;
      if (options?.subtitleRowNumbers?.has(rowNum)) return;
      if (horizontallyMerged.has(`${rowNum}:${colIdx}`)) return;
      const cell = row.getCell(colIdx);
      const val = cell.value;
      if (val === null || val === undefined || val === '') return;
      let len = 0;
      if (typeof val === 'number') {
        len = Math.abs(val) >= 1000 ? val.toLocaleString('id-ID').length : String(val).length;
        // Account for potential negative sign / decimals / currency padding
        len += 1;
      } else if (typeof val === 'object') {
        len = String(cell.text || '').length;
      } else {
        len = formatCellDisplayLength(val as ExcelCell);
      }
      if (options?.headerRowNumbers?.has(rowNum)) {
        // Bold headers are slightly wider in Calibri
        len = Math.ceil(len * 1.12);
      }
      if (len > maxLen) maxLen = len;
    });

    const bounds = options?.columnWidthBounds?.[colIdx - 1];
    const minW = bounds?.min ?? 6;
    const maxW = bounds?.max ?? 46;
    const computed = Math.min(maxW, Math.max(minW, maxLen + 3));
    widths.push(computed);
    ws.getColumn(colIdx).width = computed;
  }

  const baseMinHeight = options?.minRowHeight ?? 20;

  ws.eachRow({ includeEmpty: true }, (row, rowNum) => {
    if (options?.skipAutoFitRows?.has(rowNum)) return;
    if (options?.titleRowNumbers?.has(rowNum)) {
      row.height = 30;
      return;
    }
    if (options?.subtitleRowNumbers?.has(rowNum)) {
      row.height = 20;
      return;
    }

    let maxLines = 1;
    let hasContent = false;
    for (let colIdx = 1; colIdx <= columnCount; colIdx += 1) {
      if (horizontallyMerged.has(`${rowNum}:${colIdx}`)) continue;
      const cell = row.getCell(colIdx);
      const text = cell.text;
      if (!text) continue;
      hasContent = true;
      const w = widths[colIdx - 1] || 10;
      const lines = estimateWrappedLines(text, w);
      if (lines > maxLines) maxLines = lines;
    }

    if (!hasContent) {
      row.height = 10;
      return;
    }

    if (options?.headerRowNumbers?.has(rowNum)) {
      row.height = Math.max(26, maxLines * 15 + 10);
    } else {
      row.height = Math.max(baseMinHeight, maxLines * 14 + 7);
    }
  });
}

function configurePrintSetup(ws: Worksheet, landscape: boolean): void {
  ws.pageSetup = {
    paperSize: 9, // A4
    orientation: landscape ? 'landscape' : 'portrait',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    horizontalCentered: true,
    margins: {
      left: 0.3,
      right: 0.3,
      top: 0.4,
      bottom: 0.4,
      header: 0.2,
      footer: 0.2,
    },
  };
  ws.views = ws.views?.length ? ws.views : [{ showGridLines: true }];
}

function triggerBlobDownload(buffer: ArrayBuffer | Uint8Array, filename: string): void {
  const safeName = filename.toLowerCase().endsWith('.xlsx')
    ? filename
    : `${filename}.xlsx`;
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const blob = new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = safeName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Exports richly formatted `.xlsx` workbooks with banner headers, full grid borders,
 * zebra striping, merged cells, freeze panes, print setup, and auto-fitted columns/rows.
 */
export async function exportStyledWorkbook(
  filename: string,
  sheets: StyledExcelSheetSpec[]
): Promise<void> {
  const ExcelJSModule = await import('exceljs');
  const WorkbookCtor = ExcelJSModule.Workbook ?? ExcelJSModule.default?.Workbook;
  if (!WorkbookCtor) {
    throw new Error('Modul Excel gagal dimuat.');
  }

  const wb = new WorkbookCtor();
  wb.creator = 'Penyetan 234';
  wb.created = new Date();
  const usedNames = new Set<string>();

  for (const spec of sheets) {
    const safeName = sanitizeSheetName(spec.name, usedNames);
    const ws = wb.addWorksheet(safeName);
    const colCount = Math.max(1, spec.columnCount);
    const titleRowNumbers = new Set<number>();
    const subtitleRowNumbers = new Set<number>();
    const headerRowNumbers = new Set<number>();

    let currentRow = 1;

    // 1. Title banner
    if (spec.title) {
      const r = ws.getRow(currentRow);
      r.getCell(1).value = spec.title;
      for (let c = 1; c <= colCount; c += 1) {
        applyTone(r.getCell(c), 'title');
      }
      if (colCount > 1) {
        ws.mergeCells(currentRow, 1, currentRow, colCount);
      }
      titleRowNumbers.add(currentRow);
      currentRow += 1;
    }

    // 2. Subtitle strip
    if (spec.subtitle) {
      const r = ws.getRow(currentRow);
      r.getCell(1).value = spec.subtitle;
      for (let c = 1; c <= colCount; c += 1) {
        applyTone(r.getCell(c), 'subtitle');
      }
      if (colCount > 1) {
        ws.mergeCells(currentRow, 1, currentRow, colCount);
      }
      subtitleRowNumbers.add(currentRow);
      currentRow += 1;
    }

    // Small spacer row between banner and table header
    if (spec.title || spec.subtitle) {
      currentRow += 1;
    }

    // 3. Header row(s)
    const firstHeaderRow = currentRow;
    let lastHeaderRow = currentRow;
    spec.headers.forEach((hRow, hIdx) => {
      const r = ws.getRow(currentRow);
      for (let c = 0; c < colCount; c += 1) {
        const val = hRow[c] ?? null;
        const cell = r.getCell(c + 1);
        cell.value = val;
        const customTone =
          hIdx === spec.headers.length - 1 ? spec.headerTones?.[c] : undefined;
        applyTone(cell, customTone ?? 'header', 'center');
      }
      headerRowNumbers.add(currentRow);
      lastHeaderRow = currentRow;
      currentRow += 1;
    });

    // 4. Data body rows
    const dataStartRow = currentRow;
    spec.rows.forEach((dRow, rIdx) => {
      const r = ws.getRow(currentRow);
      const explicitRowTone = spec.rowTones?.[rIdx];
      const defaultRowTone: StyledExcelCellTone =
        explicitRowTone ?? (rIdx % 2 === 1 ? 'zebra' : 'default');

      for (let c = 0; c < colCount; c += 1) {
        const val = dRow[c] ?? null;
        const cell = r.getCell(c + 1);
        cell.value = val;

        let tone: StyledExcelCellTone =
          spec.cellTones?.[`${rIdx}:${c}`] ?? defaultRowTone;

        if (spec.smartStatusStyle && !spec.cellTones?.[`${rIdx}:${c}`] && !explicitRowTone) {
          if (val === '✓') tone = 'check';
          else if (val === 'S1') tone = 'shift1';
          else if (val === 'S2') tone = 'shift2';
        }

        const alignOverride = spec.columnAligns?.[c];
        const effectiveAlign =
          alignOverride ??
          (typeof val === 'number'
            ? 'right'
            : val === '✓' || val === 'S1' || val === 'S2'
              ? 'center'
              : 'left');

        applyTone(cell, tone, effectiveAlign);

        const numFmt = spec.columnNumFmts?.[c];
        if (numFmt && typeof val === 'number') {
          cell.numFmt = numFmt;
        } else if (typeof val === 'number' && !numFmt) {
          cell.numFmt = Number.isInteger(val) ? '#,##0' : '#,##0.##';
        }
      }
      currentRow += 1;
    });

    // 5. Explicit merges (offset cleanly relative to 1-based sheet coordinates provided)
    if (spec.merges && spec.merges.length > 0) {
      for (const m of spec.merges) {
        if (m.endRow >= m.startRow && m.endCol >= m.startCol) {
          ws.mergeCells(m.startRow, m.startCol, m.endRow, m.endCol);
        }
      }
    }

    // 6. Optional legend / footer notes beneath table
    if (spec.footerNotes && spec.footerNotes.length > 0) {
      currentRow += 1;
      for (const note of spec.footerNotes) {
        const r = ws.getRow(currentRow);
        r.getCell(1).value = note;
        r.getCell(1).font = makeFont({ size: 8.5, italic: true, color: { argb: COLOR.slateMuted } });
        r.getCell(1).alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
        if (colCount > 1) {
          ws.mergeCells(currentRow, 1, currentRow, colCount);
        }
        currentRow += 1;
      }
    }

    // 7. AutoFilter & Freeze Panes
    if (spec.autoFilter && spec.rows.length > 0 && spec.headers.length > 0) {
      ws.autoFilter = {
        from: { row: lastHeaderRow, column: 1 },
        to: { row: dataStartRow + spec.rows.length - 1, column: colCount },
      };
    }

    ws.views = [
      {
        state: 'frozen',
        xSplit: Math.min(spec.freezeCols ?? 0, colCount - 1),
        ySplit: spec.headers.length > 0 ? lastHeaderRow : firstHeaderRow - 1,
        showGridLines: true,
      },
    ];

    // 8. Auto-fit widths & row heights
    autoFitWorksheetColumnsAndRows(ws, colCount, {
      columnWidthBounds: spec.columnWidthBounds,
      headerRowNumbers,
      titleRowNumbers,
      subtitleRowNumbers,
      minRowHeight: 20,
    });

    // Repeat header rows when printed across pages
    if (spec.headers.length > 0) {
      ws.pageSetup.printTitlesRow = `${firstHeaderRow}:${lastHeaderRow}`;
    }

    configurePrintSetup(ws, spec.landscape ?? colCount >= 6);
  }

  const buffer = await wb.xlsx.writeBuffer();
  triggerBlobDownload(buffer, filename);
}

function isRowEmpty(row: ExcelCell[]): boolean {
  return row.every((cell) => cell === null || cell === undefined || String(cell).trim() === '');
}

function countNonEmptyCells(row: ExcelCell[]): number {
  return row.reduce<number>(
    (count, cell) =>
      cell !== null && cell !== undefined && String(cell).trim() !== ''
        ? count + 1
        : count,
    0
  );
}

function looksLikeTotalRow(row: ExcelCell[]): boolean {
  const joined = row
    .filter((c) => typeof c === 'string')
    .map((c) => String(c).trim().toUpperCase())
    .join(' ');
  if (!joined) return false;
  return /\b(GRAND TOTAL|TOTAL BELANJA|TOTAL|SUBTOTAL|MODAL BELANJA|SISA MODAL|JUMLAH TOTAL)\b/.test(
    joined
  );
}

function looksLikeHeaderRow(row: ExcelCell[], maxCols: number): boolean {
  const nonEmpty = countNonEmptyCells(row);
  if (nonEmpty < Math.min(3, maxCols)) return false;
  const textCount = row.filter(
    (c) => typeof c === 'string' && c.trim() !== '' && !/^\d+([.,]\d+)?$/.test(c.trim())
  ).length;
  return textCount >= Math.max(2, Math.floor(nonEmpty * 0.7));
}

function inferColumnAlignment(
  headerText: string,
  colIndex: number,
  rows: ExcelCell[][],
  headerRowIdx: number
): 'left' | 'center' | 'right' {
  const h = headerText.trim().toLowerCase();
  if (/^(no|no\.|hari|tgl|tanggal|sat|satuan|shift|kode|status|cek)$/.test(h)) {
    return 'center';
  }
  if (/(rp|jml|jumlah|harga|total|biaya|nilai|selisih|stok|beli|sisa|target|persen|%|qty|dibuat|terjual|cocok|kurang|lebih)/.test(h)) {
    return 'right';
  }
  let numCount = 0;
  let valCount = 0;
  for (let i = headerRowIdx + 1; i < rows.length; i += 1) {
    const v = rows[i]?.[colIndex];
    if (v === null || v === undefined || v === '') continue;
    valCount += 1;
    if (typeof v === 'number') numCount += 1;
  }
  if (valCount > 0 && numCount / valCount >= 0.6) return 'right';
  return 'left';
}

/**
 * Backward-compatible Excel exporter used across all modules.
 * Automatically formats titles, metadata rows, bold colored table headers,
 * borders, zebra rows, totals, number formatting, freeze panes, and auto-fitted cells.
 */
export function exportRowsToExcel(
  filename: string,
  sheets: ExcelSheetSpec[]
): void {
  void (async () => {
    try {
      const ExcelJSModule = await import('exceljs');
      const WorkbookCtor = ExcelJSModule.Workbook ?? ExcelJSModule.default?.Workbook;
      if (!WorkbookCtor) {
        throw new Error('Modul Excel gagal dimuat.');
      }

      const wb = new WorkbookCtor();
      wb.creator = 'Penyetan 234';
      wb.created = new Date();
      const usedNames = new Set<string>();

      for (const sheet of sheets) {
        const safeName = sanitizeSheetName(sheet.name, usedNames);
        const ws = wb.addWorksheet(safeName);
        const rows = sheet.rows.map((r) => r.map((c) => (c === undefined ? null : c)));
        const colCount = Math.max(
          1,
          rows.reduce((max, r) => Math.max(max, r.length), 0)
        );

        // Detect first table header row index
        let headerRowIdx = -1;
        for (let i = 0; i < Math.min(rows.length, 10); i += 1) {
          if (looksLikeHeaderRow(rows[i], colCount)) {
            headerRowIdx = i;
            break;
          }
        }
        if (headerRowIdx === -1 && rows.length > 0 && countNonEmptyCells(rows[0]) >= 2) {
          headerRowIdx = 0;
        }

        const titleRowNumbers = new Set<number>();
        const subtitleRowNumbers = new Set<number>();
        const headerRowNumbers = new Set<number>();
        const colAligns: Array<'left' | 'center' | 'right'> = [];
        const colNumFmts: Array<string | undefined> = [];

        if (headerRowIdx >= 0) {
          const hdr = rows[headerRowIdx];
          for (let c = 0; c < colCount; c += 1) {
            const hText = String(hdr[c] ?? '');
            colAligns.push(inferColumnAlignment(hText, c, rows, headerRowIdx));
            if (/(rp|harga|jml|jumlah|biaya|total|modal|gaji|upah|bonus|potongan|lembur|saldo|sisa)/i.test(hText) && !/(item|hari|tgl|qty|kurang|lebih|cocok)/i.test(hText)) {
              colNumFmts.push('#,##0');
            } else {
              colNumFmts.push(undefined);
            }
          }
        }

        let inTableSection = false;
        let dataRowStripe = 0;
        let lastHeaderExcelRow = 0;

        rows.forEach((rawRow, rIdx) => {
          const excelRowNum = rIdx + 1;
          const wsRow = ws.getRow(excelRowNum);
          const empty = isRowEmpty(rawRow);
          const nonEmpty = countNonEmptyCells(rawRow);

          if (empty) {
            dataRowStripe = 0;
            return;
          }

          // Top title banner (first single-cell row before table header)
          if (rIdx === 0 && nonEmpty === 1 && (headerRowIdx > 0 || headerRowIdx === -1)) {
            wsRow.getCell(1).value = rawRow.find((c) => c !== null && String(c).trim() !== '') ?? '';
            for (let c = 1; c <= colCount; c += 1) {
              applyTone(wsRow.getCell(c), 'title');
            }
            if (colCount > 1) {
              ws.mergeCells(excelRowNum, 1, excelRowNum, colCount);
            }
            titleRowNumbers.add(excelRowNum);
            return;
          }

          // Metadata key-value rows above the table header
          if (headerRowIdx > 0 && rIdx < headerRowIdx) {
            const isMetaPair = nonEmpty === 2;
            const isSubtitle = nonEmpty === 1;
            if (isSubtitle) {
              wsRow.getCell(1).value = rawRow.find((c) => c !== null && String(c).trim() !== '') ?? '';
              for (let c = 1; c <= colCount; c += 1) {
                applyTone(wsRow.getCell(c), 'subtitle');
              }
              if (colCount > 1) {
                ws.mergeCells(excelRowNum, 1, excelRowNum, colCount);
              }
              subtitleRowNumbers.add(excelRowNum);
            } else if (isMetaPair) {
              const labelCell = wsRow.getCell(1);
              labelCell.value = rawRow[0] ?? '';
              applyTone(labelCell, 'meta-label', 'left');
              const valCell = wsRow.getCell(2);
              valCell.value = rawRow[1] ?? '';
              for (let c = 2; c <= colCount; c += 1) {
                applyTone(wsRow.getCell(c), 'meta-value', 'left');
              }
              if (colCount > 2) {
                ws.mergeCells(excelRowNum, 2, excelRowNum, colCount);
              }
            } else {
              for (let c = 0; c < colCount; c += 1) {
                const cell = wsRow.getCell(c + 1);
                cell.value = rawRow[c] ?? null;
                applyTone(cell, c === 0 ? 'meta-label' : 'meta-value', 'left');
              }
            }
            return;
          }

          // Primary table header row (or repeated section header with identical structure)
          if (rIdx === headerRowIdx) {
            inTableSection = true;
            dataRowStripe = 0;
            lastHeaderExcelRow = excelRowNum;
            headerRowNumbers.add(excelRowNum);
            for (let c = 0; c < colCount; c += 1) {
              const cell = wsRow.getCell(c + 1);
              cell.value = rawRow[c] ?? null;
              applyTone(cell, 'header', colAligns[c] ?? 'center');
            }
            return;
          }

          // Sign-off / trailing note pairs strictly after a blank line at the bottom of a table
          if (
            inTableSection &&
            nonEmpty <= 2 &&
            !looksLikeTotalRow(rawRow) &&
            rIdx > headerRowIdx + 1 &&
            rIdx > 0 &&
            isRowEmpty(rows[rIdx - 1])
          ) {
            if (nonEmpty === 1) {
              wsRow.getCell(1).value =
                rawRow.find((c) => c !== null && String(c).trim() !== '') ?? '';
              for (let c = 1; c <= colCount; c += 1) {
                applyTone(wsRow.getCell(c), 'section', 'left');
              }
              if (colCount > 1) {
                ws.mergeCells(excelRowNum, 1, excelRowNum, colCount);
              }
              return;
            }
            const lbl = wsRow.getCell(1);
            lbl.value = rawRow[0] ?? null;
            applyTone(lbl, 'meta-label', 'left');
            const val = wsRow.getCell(2);
            val.value = rawRow[1] ?? null;
            applyTone(val, 'meta-value', 'left');
            return;
          }

          // Total / subtotal rows
          const isTotal = looksLikeTotalRow(rawRow);
          const tone: StyledExcelCellTone = isTotal
            ? 'total'
            : dataRowStripe % 2 === 1
              ? 'zebra'
              : 'default';

          for (let c = 0; c < colCount; c += 1) {
            const val = rawRow[c] ?? null;
            const cell = wsRow.getCell(c + 1);
            cell.value = val;

            let cellTone: StyledExcelCellTone = tone;
            if (!isTotal && val === '✓') cellTone = 'check';
            else if (!isTotal && val === 'S1') cellTone = 'shift1';
            else if (!isTotal && val === 'S2') cellTone = 'shift2';

            const align =
              typeof val === 'number'
                ? 'right'
                : val === '✓' || val === 'S1' || val === 'S2'
                  ? 'center'
                  : colAligns[c] ?? 'left';

            applyTone(cell, cellTone, align);

            const override = sheet.cellStyleResolver?.(rIdx, c, val);
            if (override) {
              if (override.fill) {
                cell.fill = solidFill(override.fill);
              }
              if (override.fontColor !== undefined || override.bold !== undefined) {
                cell.font = {
                  ...(cell.font ?? {}),
                  ...(override.fontColor !== undefined
                    ? { color: { argb: override.fontColor } }
                    : {}),
                  ...(override.bold !== undefined ? { bold: override.bold } : {}),
                };
              }
              if (override.align) {
                cell.alignment = {
                  ...(cell.alignment ?? {}),
                  horizontal: override.align,
                };
              }
            }

            if (typeof val === 'number') {
              cell.numFmt =
                colNumFmts[c] ?? (Number.isInteger(val) ? '#,##0' : '#,##0.##');
            }
          }
          dataRowStripe += 1;
        });

        // Apply any explicit worksheet merges before auto-fitting columns
        if (sheet.merges && sheet.merges.length > 0) {
          for (const merge of sheet.merges) {
            ws.mergeCells(merge.startRow, merge.startCol, merge.endRow, merge.endCol);
          }
        }

        // Auto-fit columns and rows
        autoFitWorksheetColumnsAndRows(ws, colCount, {
          headerRowNumbers,
          titleRowNumbers,
          subtitleRowNumbers,
          minRowHeight: 20,
        });

        if (lastHeaderExcelRow > 0) {
          ws.views = [
            {
              state: 'frozen',
              xSplit: 0,
              ySplit: lastHeaderExcelRow,
              showGridLines: true,
            },
          ];
          ws.pageSetup.printTitlesRow = `${lastHeaderExcelRow}:${lastHeaderExcelRow}`;
        }

        configurePrintSetup(ws, colCount >= 6);
      }

      const buffer = await wb.xlsx.writeBuffer();
      triggerBlobDownload(buffer, filename);
    } catch (err) {
      // Fallback safely to console without crashing UI
      console.error('Export Excel gagal:', err);
    }
  })();
}
