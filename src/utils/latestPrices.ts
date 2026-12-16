import { DEFAULT_DAFTAR_HARGA } from '../data/daftarHargaCatalog';
import {
  DailyShoppingSheet,
  MonthlyStockStore,
  PriceListItem,
} from '../types';
import { parseDecimalInput } from './format';
import { buildMonthlyReport } from './monthly';

export type LatestPriceSource = 'daftar_harga' | 'monitoring' | 'belanja';

export interface LatestPriceEntry {
  price: number;
  source: LatestPriceSource;
  dateLabel?: string;
}

export interface LatestIngredientPriceMap {
  byId: Map<string, LatestPriceEntry>;
  byName: Map<string, LatestPriceEntry>;
}

const DEFAULT_DH_BY_ID = new Map(
  DEFAULT_DAFTAR_HARGA.map((item) => [item.id, item.harga])
);

function normalizeIngredientKey(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/\s+/g, ' ');
}

function formatShortDate(dateISO: string): string {
  if (dateISO.length >= 10) {
    return `${dateISO.slice(8, 10)}/${dateISO.slice(5, 7)}`;
  }
  return dateISO;
}

/**
 * Builds a unified live map of the most up-to-date ("harga terkini") ingredient prices:
 * 1. Explicit manual price overrides set in Daftar Harga Bahan Baku
 * 2. Active month Monitoring Bulanan manual price overrides
 * 3. Latest daily shopping purchase unit price (Jumlah / Qty) across ALL saved sheets (newest date first),
 *    then active month report unit prices
 * 4. Standard prices edited or newly added in Daftar Harga Bahan Baku
 */
export function buildLatestIngredientPriceMap(
  monthKey: string,
  sheets: DailyShoppingSheet[],
  monthlyStockStore: MonthlyStockStore,
  daftarHargaItems: PriceListItem[] = []
): LatestIngredientPriceMap {
  const byId = new Map<string, LatestPriceEntry>();
  const byName = new Map<string, LatestPriceEntry>();

  const setIfMissing = (
    id: string | undefined,
    name: string,
    entry: LatestPriceEntry
  ) => {
    if (entry.price <= 0) return;
    if (id && !byId.has(id)) {
      byId.set(id, entry);
    }
    const rawKey = name.trim().toLowerCase();
    if (rawKey && !byName.has(rawKey)) {
      byName.set(rawKey, entry);
    }
    const normKey = normalizeIngredientKey(name);
    if (normKey && !byName.has(normKey)) {
      byName.set(normKey, entry);
    }
  };

  // 1. Explicit overrides in Daftar Harga Bahan Baku (highest priority master prices)
  for (const item of daftarHargaItems) {
    if (
      item.hargaOverride !== null &&
      item.hargaOverride !== undefined &&
      item.hargaOverride > 0
    ) {
      setIfMissing(item.linkedItemId, item.name, {
        price: item.hargaOverride,
        source: 'daftar_harga',
      });
    }
  }

  // 2. Explicit overrides in Monitoring Bulanan for active month
  const report = buildMonthlyReport(monthKey, sheets, monthlyStockStore);
  const monthMeta = monthlyStockStore[monthKey] ?? {};
  for (const cat of report.categories) {
    for (const row of cat.rows) {
      const override = monthMeta[row.itemId]?.hargaOverride;
      if (override !== null && override !== undefined && override > 0) {
        setIfMissing(row.itemId, row.name, {
          price: override,
          source: 'monitoring',
        });
      }
    }
  }

  // 3. Most recent Belanja Harian unit prices across ALL saved dates (newest dateISO & updatedAt first)
  const sortedSheets = [...sheets].sort((a, b) => {
    const byDate = b.dateISO.localeCompare(a.dateISO);
    if (byDate !== 0) return byDate;
    return b.updatedAt.localeCompare(a.updatedAt);
  });

  for (const sheet of sortedSheets) {
    const dateLabel = formatShortDate(sheet.dateISO);
    for (const item of sheet.items) {
      const qty = parseDecimalInput(item.beli);
      const jml = item.jml || 0;
      if (qty > 0 && jml > 0) {
        const unitPrice = Math.round(jml / qty);
        setIfMissing(item.id, item.name, {
          price: unitPrice,
          source: 'belanja',
          dateLabel,
        });
      }
    }
  }

  // 4. Fallback to monthly report computed prices for active month
  for (const cat of report.categories) {
    for (const row of cat.rows) {
      if (row.hargaSatuan > 0) {
        setIfMissing(row.itemId, row.name, {
          price: row.hargaSatuan,
          source: 'belanja',
        });
      }
    }
  }

  // 5. Fallback to Daftar Harga edited standard prices or newly added master items
  for (const item of daftarHargaItems) {
    if (item.harga <= 0) continue;
    const defaultStd = DEFAULT_DH_BY_ID.get(item.id);
    const isModifiedOrCustom =
      defaultStd === undefined || item.harga !== defaultStd;
    if (isModifiedOrCustom) {
      setIfMissing(item.linkedItemId, item.name, {
        price: item.harga,
        source: 'daftar_harga',
      });
    }
  }

  return { byId, byName };
}

export function lookupLatestPrice(
  priceMap: LatestIngredientPriceMap,
  opts: {
    linkedShoppingItemId?: string;
    name: string;
    unit?: string;
  }
): LatestPriceEntry | null {
  const match =
    (opts.linkedShoppingItemId
      ? priceMap.byId.get(opts.linkedShoppingItemId)
      : undefined) ??
    (opts.name.trim()
      ? priceMap.byName.get(opts.name.trim().toLowerCase()) ??
        priceMap.byName.get(normalizeIngredientKey(opts.name))
      : undefined) ??
    null;

  if (!match || match.price <= 0) return null;

  // Convert Air Galon (19 L) per-gallon shopping price to per-liter when HPP recipe uses liter/ltr/ml
  const unitLower = (opts.unit ?? '').trim().toLowerCase();
  if (
    opts.linkedShoppingItemId === 'es_softdrink_1' &&
    match.price > 1500 &&
    (unitLower === 'liter' || unitLower === 'ltr' || unitLower === 'ml')
  ) {
    return {
      ...match,
      price: Math.round(match.price / 19),
    };
  }

  return match;
}
