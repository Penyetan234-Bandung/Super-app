import rawImport from './spreadsheetImport.json';
import {
  formatIndonesianDateLabel,
  hydrateSheetCatalog,
} from './catalog';
import {
  CategoryId,
  DailyShoppingSheet,
  KaryawanAndRusakStore,
  MatangSambalStore,
  MonthlyStockStore,
  ShoppingItem,
  StockMonitoringStore,
} from '../types';

export interface CompactShoppingItem {
  id: string;
  categoryId: CategoryId;
  name: string;
  unit: string;
  sisa?: string;
  beli: string;
  jml: number;
  isCustom?: boolean;
  kasirChecked?: boolean;
  kasirTimbangan?: string;
  kasirNote?: string;
  kasirCheckedBy?: string;
  kasirCheckedAt?: string;
}

export interface CompactDailySheet {
  id: string;
  dateISO: string;
  dateLabel?: string;
  items: CompactShoppingItem[];
  extraExpenses?: {
    belanjaSore: number;
    bensin: number;
    parkir: number;
    uangMakan: number;
  };
  modalBelanja?: number;
  signOff?: {
    disusunOleh: string;
    diperiksaOleh: string;
    disetujuiOleh: string;
  };
  updatedAt?: string;
}

interface RawSpreadsheetBundle {
  sheets: CompactDailySheet[];
  monthlyStockStore: MonthlyStockStore;
  matangSambalStore: MatangSambalStore;
  karyawanRusakStore: KaryawanAndRusakStore;
}

const typedImport = rawImport as unknown as RawSpreadsheetBundle;

export function expandCompactSheet(compact: CompactDailySheet): DailyShoppingSheet {
  const baseSheet: DailyShoppingSheet = {
    id: compact.id,
    dateISO: compact.dateISO,
    dateLabel: compact.dateLabel || formatIndonesianDateLabel(compact.dateISO),
    items: (compact.items || []).map(
      (item): ShoppingItem => ({
        id: item.id,
        categoryId: item.categoryId,
        name: item.name,
        unit: item.unit,
        sisa: item.sisa ?? '',
        beli: item.beli ?? '',
        jml: typeof item.jml === 'number' ? item.jml : 0,
        isCustom: Boolean(item.isCustom),
        ...(item.kasirChecked ? { kasirChecked: true } : {}),
        ...(typeof item.kasirTimbangan === 'string' && item.kasirTimbangan
          ? { kasirTimbangan: item.kasirTimbangan }
          : {}),
        ...(typeof item.kasirNote === 'string' && item.kasirNote
          ? { kasirNote: item.kasirNote }
          : {}),
        ...(typeof item.kasirCheckedBy === 'string' && item.kasirCheckedBy
          ? { kasirCheckedBy: item.kasirCheckedBy }
          : {}),
        ...(typeof item.kasirCheckedAt === 'string' && item.kasirCheckedAt
          ? { kasirCheckedAt: item.kasirCheckedAt }
          : {}),
      })
    ),
    extraExpenses: compact.extraExpenses ?? {
      belanjaSore: 0,
      bensin: 0,
      parkir: 0,
      uangMakan: 0,
    },
    modalBelanja: compact.modalBelanja ?? 0,
    signOff: compact.signOff ?? {
      disusunOleh: '',
      diperiksaOleh: '',
      disetujuiOleh: '',
    },
    updatedAt: compact.updatedAt ?? `${compact.dateISO}T20:00:00.000Z`,
  };

  return hydrateSheetCatalog(baseSheet);
}

export function compactDailySheet(sheet: DailyShoppingSheet): CompactDailySheet {
  const activeItems: CompactShoppingItem[] = [];
  for (const item of sheet.items) {
    const hasKasirCheck =
      Boolean(item.kasirChecked) ||
      Boolean(item.kasirTimbangan?.trim()) ||
      Boolean(item.kasirNote?.trim());
    const hasValue =
      item.beli.trim() !== '' ||
      item.sisa.trim() !== '' ||
      (item.jml || 0) > 0 ||
      hasKasirCheck;
    if (!hasValue && !item.isCustom) {
      continue;
    }
    if (!hasValue && item.isCustom && item.name.trim() === '') {
      continue;
    }
    const entry: CompactShoppingItem = {
      id: item.id,
      categoryId: item.categoryId,
      name: item.name,
      unit: item.unit,
      beli: item.beli,
      jml: item.jml || 0,
    };
    if (item.sisa.trim() !== '') {
      entry.sisa = item.sisa;
    }
    if (item.isCustom) {
      entry.isCustom = true;
    }
    if (item.kasirChecked) {
      entry.kasirChecked = true;
    }
    if (item.kasirTimbangan && item.kasirTimbangan.trim() !== '') {
      entry.kasirTimbangan = item.kasirTimbangan.trim();
    }
    if (item.kasirNote && item.kasirNote.trim() !== '') {
      entry.kasirNote = item.kasirNote.trim();
    }
    if (item.kasirCheckedBy && item.kasirCheckedBy.trim() !== '') {
      entry.kasirCheckedBy = item.kasirCheckedBy.trim();
    }
    if (item.kasirCheckedAt && item.kasirCheckedAt.trim() !== '') {
      entry.kasirCheckedAt = item.kasirCheckedAt.trim();
    }
    activeItems.push(entry);
  }

  return {
    id: sheet.id,
    dateISO: sheet.dateISO,
    dateLabel: sheet.dateLabel,
    items: activeItems,
    extraExpenses: {
      belanjaSore: sheet.extraExpenses.belanjaSore || 0,
      bensin: sheet.extraExpenses.bensin || 0,
      parkir: sheet.extraExpenses.parkir || 0,
      uangMakan: sheet.extraExpenses.uangMakan || 0,
    },
    modalBelanja: sheet.modalBelanja || 0,
    signOff: {
      disusunOleh: sheet.signOff.disusunOleh || '',
      diperiksaOleh: sheet.signOff.diperiksaOleh || '',
      disetujuiOleh: sheet.signOff.disetujuiOleh || '',
    },
    updatedAt: sheet.updatedAt || new Date().toISOString(),
  };
}

export function getImportedSheets(): DailyShoppingSheet[] {
  return [...typedImport.sheets]
    .sort((a, b) => b.dateISO.localeCompare(a.dateISO))
    .map(expandCompactSheet);
}

export function getImportedMonthlyStockStore(): MonthlyStockStore {
  return JSON.parse(JSON.stringify(typedImport.monthlyStockStore)) as MonthlyStockStore;
}

export function getImportedMatangSambalStore(): MatangSambalStore {
  return JSON.parse(JSON.stringify(typedImport.matangSambalStore)) as MatangSambalStore;
}

export function getImportedKaryawanRusakStore(): KaryawanAndRusakStore {
  return JSON.parse(JSON.stringify(typedImport.karyawanRusakStore)) as KaryawanAndRusakStore;
}

export function getImportedMonitoringStokStore(): StockMonitoringStore {
  return {};
}

export function getAllImportedMonthKeys(): string[] {
  const keys = new Set<string>();
  for (const s of typedImport.sheets) {
    if (s.dateISO && s.dateISO.length >= 7) keys.add(s.dateISO.slice(0, 7));
  }
  for (const k of Object.keys(typedImport.monthlyStockStore)) keys.add(k);
  for (const k of Object.keys(typedImport.matangSambalStore)) keys.add(k);
  for (const k of Object.keys(typedImport.karyawanRusakStore)) keys.add(k);
  return Array.from(keys).sort();
}
