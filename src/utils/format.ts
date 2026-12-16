import { CategoryId, DailyShoppingSheet } from '../types';
import { CATEGORIES, REKAP_CATEGORY_ORDER } from '../data/catalog';
import { ExcelCell, exportRowsToExcel } from './excel';

export function formatRupiah(value: number, withPrefix = true): string {
  const abs = Math.abs(Math.round(value));
  const formatted = new Intl.NumberFormat('id-ID').format(abs);
  const sign = value < 0 ? '-' : '';
  return withPrefix ? `${sign}Rp ${formatted}` : `${sign}${formatted}`;
}

export function formatQty(value: number): string {
  if (!Number.isFinite(value) || value === 0) return '0';
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value);
}

export function parseDecimalInput(raw: string): number {
  if (!raw) return 0;
  const cleaned = raw.trim().replace(/\s+/g, '').replace(',', '.');
  const num = parseFloat(cleaned);
  return Number.isFinite(num) ? num : 0;
}

export function parseRupiahInput(raw: string): number {
  const digits = raw.replace(/[^\d]/g, '');
  if (!digits) return 0;
  return parseInt(digits, 10) || 0;
}

export function computeSheetTotals(sheet: DailyShoppingSheet) {
  const categoryTotals: Record<CategoryId, number> = {
    sayuran: 0,
    minuman: 0,
    daging: 0,
    gudang: 0,
    es_softdrink: 0,
    supplies: 0,
    bumbu: 0,
    biang: 0,
    gas_arang: 0,
    sayuran_karyawan: 0,
    lain_lain: 0,
  };

  const categoryCounts: Record<CategoryId, { total: number; toBuy: number; priced: number }> = {
    sayuran: { total: 0, toBuy: 0, priced: 0 },
    minuman: { total: 0, toBuy: 0, priced: 0 },
    daging: { total: 0, toBuy: 0, priced: 0 },
    gudang: { total: 0, toBuy: 0, priced: 0 },
    es_softdrink: { total: 0, toBuy: 0, priced: 0 },
    supplies: { total: 0, toBuy: 0, priced: 0 },
    bumbu: { total: 0, toBuy: 0, priced: 0 },
    biang: { total: 0, toBuy: 0, priced: 0 },
    gas_arang: { total: 0, toBuy: 0, priced: 0 },
    sayuran_karyawan: { total: 0, toBuy: 0, priced: 0 },
    lain_lain: { total: 0, toBuy: 0, priced: 0 },
  };

  let totalItemsToBuy = 0;
  let totalItemsPriced = 0;

  for (const item of sheet.items) {
    if (!(item.categoryId in categoryTotals)) continue;
    categoryTotals[item.categoryId] += item.jml || 0;
    const hasName = item.name.trim().length > 0;
    const hasBeli = item.beli.trim() !== '' && item.beli.trim() !== '0';
    const hasJml = (item.jml || 0) > 0;

    if (hasName) {
      categoryCounts[item.categoryId].total += 1;
    }
    if (hasBeli) {
      categoryCounts[item.categoryId].toBuy += 1;
      totalItemsToBuy += 1;
    }
    if (hasJml) {
      categoryCounts[item.categoryId].priced += 1;
      totalItemsPriced += 1;
    }
  }

  const itemsTotal = Object.values(categoryTotals).reduce((acc, v) => acc + v, 0);
  const extraTotal =
    (sheet.extraExpenses.belanjaSore || 0) +
    (sheet.extraExpenses.bensin || 0) +
    (sheet.extraExpenses.parkir || 0) +
    (sheet.extraExpenses.uangMakan || 0);

  const totalBelanja = itemsTotal + extraTotal;
  const sisaModal = (sheet.modalBelanja || 0) - totalBelanja;

  return {
    categoryTotals,
    categoryCounts,
    itemsTotal,
    extraTotal,
    totalBelanja,
    sisaModal,
    totalItemsToBuy,
    totalItemsPriced,
  };
}

export function buildWhatsAppSummary(sheet: DailyShoppingSheet): string {
  const totals = computeSheetTotals(sheet);
  const lines: string[] = [];

  lines.push(`*DAFTAR BELANJA PENYETAN 234*`);
  lines.push(`Hari, Tanggal: ${sheet.dateLabel || sheet.dateISO}`);
  lines.push('');

  for (const catId of REKAP_CATEGORY_ORDER) {
    const meta = CATEGORIES.find((c) => c.id === catId);
    if (!meta) continue;
    const activeItems = sheet.items.filter(
      (item) =>
        item.categoryId === catId &&
        item.name.trim() !== '' &&
        (item.beli.trim() !== '' || item.jml > 0 || item.sisa.trim() !== '')
    );

    if (activeItems.length === 0) continue;

    lines.push(`*${meta.title}*`);
    activeItems.forEach((item, idx) => {
      const beliPart = item.beli.trim() ? `Beli: ${item.beli} ${item.unit}` : '';
      const sisaPart = item.sisa.trim() ? `Sisa: ${item.sisa}` : '';
      const jmlPart = item.jml > 0 ? formatRupiah(item.jml) : '';
      const details = [sisaPart, beliPart, jmlPart].filter(Boolean).join(' | ');
      lines.push(`${idx + 1}. ${item.name} — ${details}`);
    });
    if (totals.categoryTotals[catId] > 0) {
      lines.push(`Subtotal ${meta.rekapTitle}: *${formatRupiah(totals.categoryTotals[catId])}*`);
    }
    lines.push('');
  }

  lines.push(`*REKAPITULASI BELANJA*`);
  REKAP_CATEGORY_ORDER.forEach((catId, idx) => {
    const meta = CATEGORIES.find((c) => c.id === catId)!;
    const val = totals.categoryTotals[catId];
    if (val > 0 || idx < 7) {
      lines.push(`${idx + 1}. ${meta.rekapTitle}: ${formatRupiah(val)}`);
    }
  });
  lines.push(`Belanja Sore: ${formatRupiah(sheet.extraExpenses.belanjaSore)}`);
  lines.push(`Bensin: ${formatRupiah(sheet.extraExpenses.bensin)}`);
  lines.push(`Parkir: ${formatRupiah(sheet.extraExpenses.parkir)}`);
  lines.push(`Uang Makan: ${formatRupiah(sheet.extraExpenses.uangMakan)}`);
  lines.push(`------------------------------`);
  lines.push(`*TOTAL BELANJA:* ${formatRupiah(totals.totalBelanja)}`);
  lines.push(`*MODAL BELANJA:* ${formatRupiah(sheet.modalBelanja)}`);
  lines.push(`*SISA:* ${formatRupiah(totals.sisaModal)}`);

  if (sheet.signOff.disusunOleh || sheet.signOff.diperiksaOleh || sheet.signOff.disetujuiOleh) {
    lines.push('');
    if (sheet.signOff.disusunOleh) lines.push(`Disusun: ${sheet.signOff.disusunOleh}`);
    if (sheet.signOff.diperiksaOleh) lines.push(`Diperiksa: ${sheet.signOff.diperiksaOleh}`);
    if (sheet.signOff.disetujuiOleh) lines.push(`Disetujui: ${sheet.signOff.disetujuiOleh}`);
  }

  return lines.join('\n');
}

export function exportSheetToExcel(sheet: DailyShoppingSheet): void {
  const totals = computeSheetTotals(sheet);
  const rows: ExcelCell[][] = [
    ['DAFTAR BELANJA PENYETAN 234'],
    ['Hari, Tanggal', sheet.dateLabel || sheet.dateISO],
    [],
    ['KATEGORI', 'NO', 'NAMA BARANG', 'SISA', 'BELI', 'SAT', 'JML (Rp)'],
  ];

  for (const cat of CATEGORIES) {
    const items = sheet.items.filter((i) => i.categoryId === cat.id && i.name.trim() !== '');
    if (items.length === 0) continue;
    items.forEach((item, idx) => {
      rows.push([
        cat.title,
        idx + 1,
        item.name,
        item.sisa,
        item.beli,
        item.unit,
        item.jml || 0,
      ]);
    });
    rows.push([cat.title, null, `Total ${cat.rekapTitle}`, null, null, null, totals.categoryTotals[cat.id]]);
    rows.push([]);
  }

  const rekapRows: ExcelCell[][] = [
    ['REKAPITULASI BELANJA HARIAN — PENYETAN 234'],
    ['Hari, Tanggal', sheet.dateLabel || sheet.dateISO],
    [],
    ['NO', 'KETERANGAN', 'JML (Rp)'],
  ];
  REKAP_CATEGORY_ORDER.forEach((catId, idx) => {
    const meta = CATEGORIES.find((c) => c.id === catId)!;
    rekapRows.push([idx + 1, meta.rekapTitle, totals.categoryTotals[catId]]);
  });
  rekapRows.push([null, 'Belanja Sore', sheet.extraExpenses.belanjaSore]);
  rekapRows.push([null, 'Bensin', sheet.extraExpenses.bensin]);
  rekapRows.push([null, 'Parkir', sheet.extraExpenses.parkir]);
  rekapRows.push([null, 'Uang Makan', sheet.extraExpenses.uangMakan]);
  rekapRows.push([null, 'TOTAL BELANJA', totals.totalBelanja]);
  rekapRows.push([null, 'MODAL BELANJA', sheet.modalBelanja]);
  rekapRows.push([null, 'SISA', totals.sisaModal]);
  rekapRows.push([]);
  rekapRows.push(['Disusun Oleh', sheet.signOff.disusunOleh]);
  rekapRows.push(['Diperiksa Oleh', sheet.signOff.diperiksaOleh]);
  rekapRows.push(['Disetujui Oleh', sheet.signOff.disetujuiOleh]);

  exportRowsToExcel(`daftar-belanja-penyetan-234-${sheet.dateISO}.xlsx`, [
    { name: 'Belanja Harian', rows },
    { name: 'Rekapitulasi', rows: rekapRows },
  ]);
}
