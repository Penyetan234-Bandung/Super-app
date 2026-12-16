import {
  CATEGORIES,
  MONTHLY_CATEGORY_ORDER,
  createInitialItems,
} from '../data/catalog';
import {
  CategoryId,
  CostGroup,
  DailyShoppingSheet,
  MonthlyItemStockMeta,
  MonthlyStockStore,
} from '../types';
import { parseDecimalInput } from './format';
import { ExcelCell, exportRowsToExcel } from './excel';

export interface DailyCellData {
  day: number;
  dateISO: string;
  qty: number;
  unitPrice: number | null;
  jumlah: number;
  sisa: number | null;
  hasSheet: boolean;
}

export interface MonthlyItemRow {
  itemId: string;
  categoryId: CategoryId;
  name: string;
  unit: string;
  isCustom?: boolean;
  days: Record<number, DailyCellData>;
  totalBeliQty: number;
  avgBeliHarian: number;
  totalBelanjaRp: number;
  stokAwal: number;
  stokAwalFromPrevMonth: number | null;
  stokAkhir: number;
  stokAkhirFromDaily: number | null;
  pakaiAktual: number;
  pakaiTarget: number;
  selisih: number;
  hargaSatuan: number;
  nilaiStokAkhir: number;
}

export interface MonthlyCategorySummary {
  categoryId: CategoryId;
  title: string;
  costGroup: CostGroup;
  rows: MonthlyItemRow[];
  totalBelanjaRp: number;
  totalNilaiStokAkhir: number;
  totalQtyBeli: number;
  totalAvgBeliHarian: number;
  dailyTotals: Record<number, { qty: number; jumlah: number }>;
}

export interface MonthlyReportData {
  monthKey: string;
  prevMonthKey: string;
  daysInMonth: number;
  sheetsByDay: Record<number, DailyShoppingSheet>;
  activeDaysCount: number;
  categories: MonthlyCategorySummary[];
  dailyGrandTotals: Record<number, number>;
  grandTotalBelanjaRp: number;
  grandTotalStokAkhirRp: number;
  costGroupsBelanja: Record<CostGroup, number>;
  costGroupsStokAkhir: Record<CostGroup, number>;
  extraExpensesTotal: number;
}

export function getDaysInMonth(monthKey: string): number {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return 31;
  return new Date(y, m, 0).getDate();
}

export function getPreviousMonthKey(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return '';
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function sheetHasShoppingData(sheet: DailyShoppingSheet): boolean {
  const hasItemEntry = sheet.items.some(
    (item) =>
      parseDecimalInput(item.beli) > 0 ||
      (item.jml || 0) > 0 ||
      item.sisa.trim() !== ''
  );
  if (hasItemEntry) return true;
  const ex = sheet.extraExpenses;
  return (
    (ex.belanjaSore || 0) > 0 ||
    (ex.bensin || 0) > 0 ||
    (ex.parkir || 0) > 0 ||
    (ex.uangMakan || 0) > 0
  );
}

function hasAnyDataForMonth(
  monthKey: string,
  sheets: DailyShoppingSheet[],
  monthlyStockStore: MonthlyStockStore
): boolean {
  if (!monthKey) return false;
  if (
    sheets.some(
      (s) => s.dateISO.startsWith(monthKey) && sheetHasShoppingData(s)
    )
  ) {
    return true;
  }
  const metaMap = monthlyStockStore[monthKey];
  return Boolean(metaMap && Object.keys(metaMap).length > 0);
}

export function buildMonthlyReport(
  monthKey: string,
  sheets: DailyShoppingSheet[],
  monthlyStockStore: MonthlyStockStore,
  depth = 0
): MonthlyReportData {
  const daysInMonth = getDaysInMonth(monthKey);
  const prevMonthKey = getPreviousMonthKey(monthKey);
  const stockMetaForMonth: Record<string, MonthlyItemStockMeta> =
    monthlyStockStore[monthKey] ?? {};

  // Automatically resolve previous month's ending stock (Stok Akhir -> Stok Awal)
  const prevStokAkhirByItem = new Map<string, number>();
  const prevCustomCarryovers: Array<{
    itemId: string;
    categoryId: CategoryId;
    name: string;
    unit: string;
  }> = [];
  if (
    depth < 12 &&
    prevMonthKey &&
    hasAnyDataForMonth(prevMonthKey, sheets, monthlyStockStore)
  ) {
    const prevReport = buildMonthlyReport(
      prevMonthKey,
      sheets,
      monthlyStockStore,
      depth + 1
    );
    for (const cat of prevReport.categories) {
      for (const row of cat.rows) {
        prevStokAkhirByItem.set(row.itemId, row.stokAkhir);
        if (row.isCustom && row.stokAkhir > 0) {
          prevCustomCarryovers.push({
            itemId: row.itemId,
            categoryId: row.categoryId,
            name: row.name,
            unit: row.unit,
          });
        }
      }
    }
  }

  const sheetsByDay: Record<number, DailyShoppingSheet> = {};

  // Pick the latest updated sheet per day within the month
  const monthSheets = sheets
    .filter((s) => s.dateISO.startsWith(monthKey))
    .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt));

  for (const sheet of monthSheets) {
    if (!sheetHasShoppingData(sheet)) continue;
    const dayNum = parseInt(sheet.dateISO.slice(8, 10), 10);
    if (dayNum >= 1 && dayNum <= daysInMonth) {
      sheetsByDay[dayNum] = sheet;
    }
  }

  const activeDaysCount = Object.keys(sheetsByDay).length;

  // Build ordered master item list (canonical + any custom named items in this month's sheets)
  const baseItems = createInitialItems();
  const seenKeyByCategory = new Map<CategoryId, Set<string>>();
  for (const cat of CATEGORIES) {
    seenKeyByCategory.set(cat.id, new Set());
  }

  const orderedItems: Array<{
    itemId: string;
    categoryId: CategoryId;
    name: string;
    unit: string;
    isCustom?: boolean;
  }> = [];

  for (const base of baseItems) {
    if (base.name.trim() === '') continue;
    seenKeyByCategory.get(base.categoryId)?.add(base.id);
    orderedItems.push({
      itemId: base.id,
      categoryId: base.categoryId,
      name: base.name,
      unit: base.unit,
      isCustom: false,
    });
  }

  for (const sheet of monthSheets) {
    for (const item of sheet.items) {
      if (item.name.trim() === '') continue;
      if (stockMetaForMonth[item.id]?.isDeleted) continue;
      const seen = seenKeyByCategory.get(item.categoryId);
      if (seen && !seen.has(item.id)) {
        seen.add(item.id);
        orderedItems.push({
          itemId: item.id,
          categoryId: item.categoryId,
          name: item.name,
          unit: item.unit,
          isCustom: Boolean(item.isCustom || item.id.includes('_custom_')),
        });
      }
    }
  }

  for (const [itemId, meta] of Object.entries(stockMetaForMonth)) {
    if (meta?.isDeleted) continue;
    if (!meta?.customCategoryId || !meta.customName?.trim()) continue;
    const seen = seenKeyByCategory.get(meta.customCategoryId);
    if (seen && !seen.has(itemId)) {
      seen.add(itemId);
      orderedItems.push({
        itemId,
        categoryId: meta.customCategoryId,
        name: meta.customName.trim(),
        unit: meta.customUnit?.trim() || 'pcs',
        isCustom: true,
      });
    }
  }

  for (const prevItem of prevCustomCarryovers) {
    if (stockMetaForMonth[prevItem.itemId]?.isDeleted) continue;
    const seen = seenKeyByCategory.get(prevItem.categoryId);
    if (seen && !seen.has(prevItem.itemId)) {
      seen.add(prevItem.itemId);
      orderedItems.push({
        itemId: prevItem.itemId,
        categoryId: prevItem.categoryId,
        name: prevItem.name,
        unit: prevItem.unit,
        isCustom: true,
      });
    }
  }

  // Index sheet items by itemId and fallback by lowercased name
  const dayItemMaps: Record<
    number,
    {
      byId: Map<string, DailyShoppingSheet['items'][number]>;
      byName: Map<string, DailyShoppingSheet['items'][number]>;
    }
  > = {};

  for (let day = 1; day <= daysInMonth; day++) {
    const sheet = sheetsByDay[day];
    if (!sheet) continue;
    const byId = new Map<string, DailyShoppingSheet['items'][number]>();
    const byName = new Map<string, DailyShoppingSheet['items'][number]>();
    for (const item of sheet.items) {
      byId.set(item.id, item);
      if (item.name.trim()) {
        byName.set(`${item.categoryId}::${item.name.trim().toLowerCase()}`, item);
      }
    }
    dayItemMaps[day] = { byId, byName };
  }

  const rowsByCat: Record<CategoryId, MonthlyItemRow[]> = {
    sayuran: [],
    minuman: [],
    daging: [],
    gudang: [],
    es_softdrink: [],
    supplies: [],
    bumbu: [],
    biang: [],
    gas_arang: [],
    sayuran_karyawan: [],
    lain_lain: [],
  };

  for (const item of orderedItems) {
    const days: Record<number, DailyCellData> = {};
    let totalBeliQty = 0;
    let totalBelanjaRp = 0;
    let latestUnitPrice = 0;
    let latestSisa: number | null = null;

    for (let day = 1; day <= daysInMonth; day++) {
      const dd = String(day).padStart(2, '0');
      const dateISO = `${monthKey}-${dd}`;
      const maps = dayItemMaps[day];
      const match =
        maps?.byId.get(item.itemId) ??
        maps?.byName.get(`${item.categoryId}::${item.name.trim().toLowerCase()}`);

      const qty = match ? parseDecimalInput(match.beli) : 0;
      const jumlah = match ? match.jml || 0 : 0;
      const unitPrice = qty > 0 && jumlah > 0 ? Math.round(jumlah / qty) : null;
      const sisa =
        match && match.sisa.trim() !== '' ? parseDecimalInput(match.sisa) : null;

      if (qty > 0) totalBeliQty += qty;
      if (jumlah > 0) totalBelanjaRp += jumlah;
      if (unitPrice !== null) latestUnitPrice = unitPrice;
      if (sisa !== null) latestSisa = sisa;

      days[day] = {
        day,
        dateISO,
        qty,
        unitPrice,
        jumlah,
        sisa,
        hasSheet: Boolean(sheetsByDay[day]),
      };
    }

    if (latestUnitPrice === 0 && totalBeliQty > 0 && totalBelanjaRp > 0) {
      latestUnitPrice = Math.round(totalBelanjaRp / totalBeliQty);
    }

    const avgBeliHarian =
      activeDaysCount > 0
        ? Number((totalBeliQty / activeDaysCount).toFixed(2))
        : 0;

    const meta = stockMetaForMonth[item.itemId];
    const prevStokAkhir = prevStokAkhirByItem.get(item.itemId) ?? null;

    const stokAwal =
      meta?.stokAwalOverride !== null && meta?.stokAwalOverride !== undefined
        ? meta.stokAwalOverride
        : prevStokAkhir !== null
        ? prevStokAkhir
        : meta?.stokAwal ?? 0;

    const stokAkhir =
      meta?.stokAkhirOverride !== null && meta?.stokAkhirOverride !== undefined
        ? meta.stokAkhirOverride
        : latestSisa ?? 0;

    const hargaSatuan =
      meta?.hargaOverride !== null && meta?.hargaOverride !== undefined
        ? meta.hargaOverride
        : latestUnitPrice;

    const pakaiAktual = Number((stokAwal + avgBeliHarian - stokAkhir).toFixed(2));
    const pakaiTarget = meta?.pakaiTarget || 0;
    const selisih = pakaiTarget > 0 ? Number((pakaiAktual - pakaiTarget).toFixed(2)) : 0;
    const nilaiStokAkhir = Math.round(stokAkhir * hargaSatuan);

    rowsByCat[item.categoryId].push({
      itemId: item.itemId,
      categoryId: item.categoryId,
      name: item.name,
      unit: item.unit,
      isCustom: item.isCustom,
      days,
      totalBeliQty,
      avgBeliHarian,
      totalBelanjaRp,
      stokAwal,
      stokAwalFromPrevMonth: prevStokAkhir,
      stokAkhir,
      stokAkhirFromDaily: latestSisa,
      pakaiAktual,
      pakaiTarget,
      selisih,
      hargaSatuan,
      nilaiStokAkhir,
    });
  }

  const dailyGrandTotals: Record<number, number> = {};
  for (let day = 1; day <= daysInMonth; day++) {
    dailyGrandTotals[day] = 0;
  }

  const costGroupsBelanja: Record<CostGroup, number> = {
    bahan_baku_1: 0,
    bahan_baku_2: 0,
    gas_arang: 0,
    supplies: 0,
    lainnya: 0,
  };

  const costGroupsStokAkhir: Record<CostGroup, number> = {
    bahan_baku_1: 0,
    bahan_baku_2: 0,
    gas_arang: 0,
    supplies: 0,
    lainnya: 0,
  };

  let grandTotalBelanjaRp = 0;
  let grandTotalStokAkhirRp = 0;

  const categories: MonthlyCategorySummary[] = [];

  for (const catId of MONTHLY_CATEGORY_ORDER) {
    const meta = CATEGORIES.find((c) => c.id === catId)!;
    const rows = rowsByCat[catId];
    if (
      (catId === 'sayuran_karyawan' || catId === 'lain_lain') &&
      rows.length === 0
    ) {
      continue;
    }

    const dailyTotals: Record<number, { qty: number; jumlah: number }> = {};
    for (let day = 1; day <= daysInMonth; day++) {
      let dayQty = 0;
      let dayJml = 0;
      for (const row of rows) {
        dayQty += row.days[day].qty;
        dayJml += row.days[day].jumlah;
      }
      dailyTotals[day] = { qty: dayQty, jumlah: dayJml };
      dailyGrandTotals[day] += dayJml;
    }

    const totalBelanjaRp = rows.reduce((acc, r) => acc + r.totalBelanjaRp, 0);
    const totalNilaiStokAkhir = rows.reduce(
      (acc, r) => acc + r.nilaiStokAkhir,
      0
    );
    const totalQtyBeli = rows.reduce((acc, r) => acc + r.totalBeliQty, 0);
    const totalAvgBeliHarian = Number(
      rows.reduce((acc, r) => acc + r.avgBeliHarian, 0).toFixed(2)
    );

    costGroupsBelanja[meta.costGroup] += totalBelanjaRp;
    costGroupsStokAkhir[meta.costGroup] += totalNilaiStokAkhir;
    grandTotalBelanjaRp += totalBelanjaRp;
    grandTotalStokAkhirRp += totalNilaiStokAkhir;

    categories.push({
      categoryId: catId,
      title: meta.monthlyTitle,
      costGroup: meta.costGroup,
      rows,
      totalBelanjaRp,
      totalNilaiStokAkhir,
      totalQtyBeli,
      totalAvgBeliHarian,
      dailyTotals,
    });
  }

  let extraExpensesTotal = 0;
  for (let day = 1; day <= daysInMonth; day++) {
    const s = sheetsByDay[day];
    if (!s) continue;
    extraExpensesTotal +=
      (s.extraExpenses.belanjaSore || 0) +
      (s.extraExpenses.bensin || 0) +
      (s.extraExpenses.parkir || 0) +
      (s.extraExpenses.uangMakan || 0);
  }

  return {
    monthKey,
    prevMonthKey,
    daysInMonth,
    sheetsByDay,
    activeDaysCount,
    categories,
    dailyGrandTotals,
    grandTotalBelanjaRp,
    grandTotalStokAkhirRp,
    costGroupsBelanja,
    costGroupsStokAkhir,
    extraExpensesTotal,
  };
}

export function exportMonthlyToExcel(report: MonthlyReportData): void {
  const dayHeaders: string[] = [];
  for (let d = 1; d <= report.daysInMonth; d++) {
    dayHeaders.push(`Tgl ${d} Qty`, `Tgl ${d} @`, `Tgl ${d} Jumlah`);
  }

  const rows: ExcelCell[][] = [
    ['MONITORING HARGA & REKAP BELANJA BULANAN — PENYETAN 234'],
    ['Bulan', report.monthKey],
    [],
    [
      'KATEGORI',
      'NO',
      'NAMA BAHAN',
      'SAT',
      ...dayHeaders,
      'STOK AWAL',
      'RATA-RATA BELI HARIAN',
      'TOTAL BELI (QTY)',
      'TOTAL BELANJA (Rp)',
      'PAKAI TARGET',
      'SELISIH (-HEMAT/+BOROS)',
      'PAKAI AKTUAL',
      'STOK AKHIR',
      'HARGA (@)',
      'NILAI STOK AKHIR (Rp)',
    ],
  ];

  for (const cat of report.categories) {
    cat.rows.forEach((row, idx) => {
      const dayCells: ExcelCell[] = [];
      for (let d = 1; d <= report.daysInMonth; d++) {
        const cell = row.days[d];
        dayCells.push(
          cell.qty > 0 ? cell.qty : null,
          cell.unitPrice !== null ? cell.unitPrice : null,
          cell.jumlah > 0 ? cell.jumlah : null
        );
      }
      rows.push([
        cat.title,
        idx + 1,
        row.name,
        row.unit,
        ...dayCells,
        row.stokAwal,
        row.avgBeliHarian,
        row.totalBeliQty,
        row.totalBelanjaRp,
        row.pakaiTarget,
        row.selisih,
        row.pakaiAktual,
        row.stokAkhir,
        row.hargaSatuan,
        row.nilaiStokAkhir,
      ]);
    });

    const catDayCells: ExcelCell[] = [];
    for (let d = 1; d <= report.daysInMonth; d++) {
      const dt = cat.dailyTotals[d];
      catDayCells.push(
        dt.qty > 0 ? dt.qty : null,
        null,
        dt.jumlah > 0 ? dt.jumlah : null
      );
    }
    rows.push([
      cat.title,
      null,
      `TOTAL ${cat.title}`,
      null,
      ...catDayCells,
      null,
      cat.totalAvgBeliHarian,
      cat.totalQtyBeli,
      cat.totalBelanjaRp,
      null,
      null,
      null,
      null,
      null,
      cat.totalNilaiStokAkhir,
    ]);
    rows.push([]);
  }

  const summaryRows: ExcelCell[][] = [
    ['RINGKASAN BIAYA BULANAN — PENYETAN 234'],
    ['Bulan', report.monthKey],
    [],
    ['KELOMPOK BIAYA', 'TOTAL BELANJA (Rp)', 'NILAI STOK AKHIR (Rp)'],
    [
      'Biaya Bahan Baku I',
      report.costGroupsBelanja.bahan_baku_1,
      report.costGroupsStokAkhir.bahan_baku_1,
    ],
    [
      'Biaya Bahan Baku II / Biang',
      report.costGroupsBelanja.bahan_baku_2,
      report.costGroupsStokAkhir.bahan_baku_2,
    ],
    [
      'Biaya Gas & Arang',
      report.costGroupsBelanja.gas_arang,
      report.costGroupsStokAkhir.gas_arang,
    ],
    [
      'Biaya Supplies',
      report.costGroupsBelanja.supplies,
      report.costGroupsStokAkhir.supplies,
    ],
    [
      'TOTAL KESELURUHAN',
      report.grandTotalBelanjaRp,
      report.grandTotalStokAkhirRp,
    ],
  ];

  exportRowsToExcel(`monitoring-bulanan-penyetan-234-${report.monthKey}.xlsx`, [
    { name: 'Monitoring Bulanan', rows },
    { name: 'Ringkasan Biaya', rows: summaryRows },
  ]);
}

export function exportStokAkhirToExcel(
  report: MonthlyReportData,
  beliMode: 'avg' | 'total' = 'avg'
): void {
  const rows: ExcelCell[][] = [
    ['STOK AKHIR BULANAN — PENYETAN 234'],
    ['Bulan', report.monthKey],
    [
      'Sumber Data Beli',
      beliMode === 'avg' ? 'Rata-rata Belanja Harian' : 'Total Belanja Harian',
    ],
    [],
    [
      'KATEGORI',
      'NO',
      'NAMA BAHAN',
      'SAT',
      'STOK AWAL',
      'BELI',
      'PAKAI',
      'STOK AKHIR',
      'HARGA',
      'JUMLAH',
    ],
  ];

  for (const cat of report.categories) {
    cat.rows.forEach((row, idx) => {
      const beliVal =
        beliMode === 'avg' ? row.avgBeliHarian : row.totalBeliQty;
      const pakaiVal = Number(
        (row.stokAwal + beliVal - row.stokAkhir).toFixed(2)
      );
      rows.push([
        cat.title,
        idx + 1,
        row.name,
        row.unit,
        row.stokAwal,
        beliVal,
        pakaiVal,
        row.stokAkhir,
        row.hargaSatuan,
        row.nilaiStokAkhir,
      ]);
    });

    const totalTitle =
      cat.categoryId === 'minuman' ? 'TOTAL MINUMAN' : `TOTAL ${cat.title}`;
    rows.push([
      cat.title,
      null,
      totalTitle,
      null,
      null,
      beliMode === 'avg' ? cat.totalAvgBeliHarian : cat.totalQtyBeli,
      null,
      null,
      null,
      cat.totalNilaiStokAkhir,
    ]);
    rows.push([]);
  }

  rows.push([
    'TOTAL KESELURUHAN NILAI STOK AKHIR',
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    report.grandTotalStokAkhirRp,
  ]);

  exportRowsToExcel(`stok-akhir-bulanan-penyetan-234-${report.monthKey}.xlsx`, [
    { name: 'Stok Akhir Bulanan', rows },
  ]);
}
