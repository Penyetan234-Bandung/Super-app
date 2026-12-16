import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Download,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { formatMonthLabel } from '../data/catalog';
import { createInitialDaftarHarga } from '../data/daftarHargaCatalog';
import {
  DailyShoppingSheet,
  MonthlyStockStore,
  PriceListItem,
} from '../types';
import { ExcelCell, exportRowsToExcel } from '../utils/excel';
import {
  formatQty,
  formatRupiah,
  parseDecimalInput,
  parseRupiahInput,
} from '../utils/format';
import { buildMonthlyReport } from '../utils/monthly';

type PriceFilter =
  | 'all'
  | 'from_shopping'
  | 'has_price'
  | 'empty_price'
  | 'has_porsi';

interface DaftarHargaBahanBakuProps {
  monthKey: string;
  onChangeMonth: (monthKey: string) => void;
  sheets: DailyShoppingSheet[];
  monthlyStockStore: MonthlyStockStore;
  items: PriceListItem[];
  onUpdateItems: (updater: (prev: PriceListItem[]) => PriceListItem[]) => void;
}

interface ShoppingPriceMatch {
  price: number;
  dateISO: string;
  source: 'month_belanja' | 'latest_belanja';
}

function buildShoppingPriceLookup(
  monthKey: string,
  sheets: DailyShoppingSheet[],
  monthlyStockStore: MonthlyStockStore
): {
  byId: Map<string, ShoppingPriceMatch>;
  byName: Map<string, ShoppingPriceMatch>;
} {
  const byId = new Map<string, ShoppingPriceMatch>();
  const byName = new Map<string, ShoppingPriceMatch>();

  // 1. Prioritize active month's daily shopping entries (via buildMonthlyReport)
  const report = buildMonthlyReport(monthKey, sheets, monthlyStockStore);
  for (const cat of report.categories) {
    for (const row of cat.rows) {
      let latestDayDate = '';
      for (let d = report.daysInMonth; d >= 1; d--) {
        const cell = row.days[d];
        if (cell.unitPrice !== null && cell.unitPrice > 0) {
          latestDayDate = cell.dateISO;
          break;
        }
      }
      if (row.hargaSatuan > 0) {
        const match: ShoppingPriceMatch = {
          price: row.hargaSatuan,
          dateISO: latestDayDate || monthKey,
          source: 'month_belanja',
        };
        byId.set(row.itemId, match);
        if (row.name.trim()) {
          byName.set(row.name.trim().toLowerCase(), match);
        }
      }
    }
  }

  // 2. Fallback to latest daily shopping sheet across all saved dates
  const sortedSheets = [...sheets].sort((a, b) =>
    b.dateISO.localeCompare(a.dateISO)
  );
  for (const sheet of sortedSheets) {
    for (const item of sheet.items) {
      const qty = parseDecimalInput(item.beli);
      const jml = item.jml || 0;
      if (qty > 0 && jml > 0) {
        const unitPrice = Math.round(jml / qty);
        const match: ShoppingPriceMatch = {
          price: unitPrice,
          dateISO: sheet.dateISO,
          source: 'latest_belanja',
        };
        if (!byId.has(item.id)) {
          byId.set(item.id, match);
        }
        const key = item.name.trim().toLowerCase();
        if (key && !byName.has(key)) {
          byName.set(key, match);
        }
      }
    }
  }

  return { byId, byName };
}

function resolveEffectivePrice(
  item: PriceListItem,
  lookup: {
    byId: Map<string, ShoppingPriceMatch>;
    byName: Map<string, ShoppingPriceMatch>;
  }
): {
  effectiveHarga: number;
  shoppingMatch: ShoppingPriceMatch | null;
  sourceLabel: string;
  isFromShopping: boolean;
  isManualOverride: boolean;
} {
  const shoppingMatch =
    (item.linkedItemId ? lookup.byId.get(item.linkedItemId) : undefined) ??
    (item.name.trim()
      ? lookup.byName.get(item.name.trim().toLowerCase())
      : undefined) ??
    null;

  const isManualOverride =
    item.hargaOverride !== null && item.hargaOverride !== undefined;

  if (isManualOverride) {
    return {
      effectiveHarga: item.hargaOverride!,
      shoppingMatch,
      sourceLabel: 'Manual',
      isFromShopping: false,
      isManualOverride: true,
    };
  }

  if (shoppingMatch && shoppingMatch.price > 0) {
    const ddmm =
      shoppingMatch.dateISO.length >= 10
        ? `${shoppingMatch.dateISO.slice(8, 10)}/${shoppingMatch.dateISO.slice(5, 7)}`
        : shoppingMatch.dateISO;
    return {
      effectiveHarga: shoppingMatch.price,
      shoppingMatch,
      sourceLabel: `Belanja ${ddmm}`,
      isFromShopping: true,
      isManualOverride: false,
    };
  }

  return {
    effectiveHarga: item.harga,
    shoppingMatch: null,
    sourceLabel: item.harga > 0 ? 'Standar' : '-',
    isFromShopping: false,
    isManualOverride: false,
  };
}

export function exportDaftarHargaToExcel(
  items: PriceListItem[],
  monthKey: string,
  sheets: DailyShoppingSheet[],
  monthlyStockStore: MonthlyStockStore
): void {
  const lookup = buildShoppingPriceLookup(monthKey, sheets, monthlyStockStore);

  const rows: ExcelCell[][] = [
    ['DAFTAR HARGA BAHAN BAKU — PENYETAN 234'],
    ['Bulan Referensi Belanja', monthKey],
    [],
    [
      'NO',
      'NAMA BARANG',
      'SAT',
      'HARGA',
      'PORSI',
      'SUMBER HARGA',
      'HARGA STANDAR',
      'KETERANGAN',
    ],
  ];

  items.forEach((item, idx) => {
    const resolved = resolveEffectivePrice(item, lookup);
    rows.push([
      idx + 1,
      item.name,
      item.unit,
      resolved.effectiveHarga > 0 ? resolved.effectiveHarga : null,
      item.porsi !== null && item.porsi > 0 ? item.porsi : null,
      resolved.sourceLabel,
      item.harga > 0 ? item.harga : null,
      item.note,
    ]);
  });

  exportRowsToExcel(`daftar-harga-bahan-baku-penyetan-234-${monthKey}.xlsx`, [
    { name: 'Daftar Harga', rows },
  ]);
}

export const DaftarHargaBahanBaku: React.FC<DaftarHargaBahanBakuProps> = ({
  monthKey,
  onChangeMonth,
  sheets,
  monthlyStockStore,
  items,
  onUpdateItems,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<PriceFilter>('all');
  const [confirmReset, setConfirmReset] = useState(false);

  const lookup = useMemo(
    () => buildShoppingPriceLookup(monthKey, sheets, monthlyStockStore),
    [monthKey, sheets, monthlyStockStore]
  );

  const enrichedItems = useMemo(
    () =>
      items.map((item, idx) => ({
        item,
        rowNumber: idx + 1,
        ...resolveEffectivePrice(item, lookup),
      })),
    [items, lookup]
  );

  const stats = useMemo(() => {
    let filledCount = 0;
    let emptyCount = 0;
    let fromShoppingCount = 0;
    let manualCount = 0;

    for (const row of enrichedItems) {
      if (row.effectiveHarga > 0) filledCount += 1;
      else emptyCount += 1;
      if (row.isFromShopping) fromShoppingCount += 1;
      if (row.isManualOverride) manualCount += 1;
    }

    return {
      total: enrichedItems.length,
      filledCount,
      emptyCount,
      fromShoppingCount,
      manualCount,
    };
  }, [enrichedItems]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedItems.filter((row) => {
      const { item, effectiveHarga, isFromShopping } = row;
      if (
        q &&
        !item.name.toLowerCase().includes(q) &&
        !item.note.toLowerCase().includes(q) &&
        !item.unit.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (filter === 'from_shopping') return isFromShopping;
      if (filter === 'has_price') return effectiveHarga > 0;
      if (filter === 'empty_price') return effectiveHarga === 0;
      if (filter === 'has_porsi')
        return item.porsi !== null && item.porsi > 0;
      return true;
    });
  }, [enrichedItems, searchQuery, filter]);

  const updateItem = (id: string, patch: Partial<PriceListItem>) => {
    onUpdateItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  };

  const addNewItem = () => {
    const newItem: PriceListItem = {
      id: `dh_custom_${Date.now()}`,
      name: '',
      unit: 'kg',
      harga: 0,
      hargaOverride: null,
      porsi: null,
      note: '',
    };
    onUpdateItems((prev) => [...prev, newItem]);
    setFilter('all');
    setSearchQuery('');
  };

  const removeItem = (id: string) => {
    onUpdateItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleResetAllManualHarga = () => {
    onUpdateItems((prev) =>
      prev.map((item) => ({ ...item, hargaOverride: null }))
    );
  };

  const handleResetDefault = () => {
    onUpdateItems(() => createInitialDaftarHarga());
    setConfirmReset(false);
  };

  return (
    <div className="space-y-5">
      {/* Header Toolbar */}
      <section className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <h1 className="text-base font-bold text-slate-900">
              Daftar Harga Bahan Baku
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Kolom Harga otomatis diambil dari data Belanja Harian (Jumlah ÷
              Qty) bulan {formatMonthLabel(monthKey)}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-slate-400" />
            <input
              type="month"
              value={monthKey}
              onChange={(e) => {
                if (e.target.value) onChangeMonth(e.target.value);
              }}
              aria-label="Pilih bulan sumber data belanja"
              className="min-h-[36px] px-3 py-1.5 text-xs font-semibold text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:border-teal-600 focus:bg-white outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {stats.manualCount > 0 && (
            <button
              type="button"
              onClick={handleResetAllManualHarga}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Sinkron Belanja ({stats.manualCount})
            </button>
          )}

          {confirmReset ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleResetDefault}
                className="min-h-[36px] px-3 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors whitespace-nowrap"
              >
                Yakin Reset?
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="min-h-[36px] px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
              >
                Batal
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-medium text-slate-700 hover:text-red-700 bg-slate-50 hover:bg-red-50/60 border border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Standar
            </button>
          )}

          <button
            type="button"
            onClick={addNewItem}
            className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Tambah Bahan
          </button>

          <button
            type="button"
            onClick={() =>
              exportDaftarHargaToExcel(
                items,
                monthKey,
                sheets,
                monthlyStockStore
              )
            }
            className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 text-xs font-semibold text-white bg-[#1e293b] hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Export Excel
          </button>
        </div>
      </section>

      {/* Top 4 KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-300/80 border-t-2 border-t-slate-700 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4">
          <div className="text-xs font-semibold text-slate-600">
            Total Bahan Baku
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
            {stats.total}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Item master daftar harga
          </div>
        </div>

        <div className="bg-white border border-slate-300/80 border-t-2 border-t-teal-600 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4">
          <div className="text-xs font-semibold text-slate-600">
            Terambil dari Data Belanja
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-teal-700 tabular-nums">
            {stats.fromShoppingCount}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Harga satuan live {formatMonthLabel(monthKey)}
          </div>
        </div>

        <div className="bg-white border border-slate-300/80 border-t-2 border-t-emerald-600 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4">
          <div className="text-xs font-semibold text-slate-600">
            Sudah Ada Harga
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-emerald-700 tabular-nums">
            {stats.filledCount}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {stats.emptyCount} item belum ada harga
          </div>
        </div>

        <div className="bg-white border border-slate-300/80 border-t-2 border-t-amber-500 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4">
          <div className="text-xs font-semibold text-slate-600">
            Ubah Manual
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-amber-700 tabular-nums">
            {stats.manualCount}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Item dioverride manual di tabel
          </div>
        </div>
      </section>

      {/* Search & Filter Bar */}
      <div className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-3 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama barang, satuan, atau keterangan (mis. Ayam, Bawang, Biang, super)..."
            className="w-full min-h-[38px] pl-9 pr-8 py-1.5 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:border-teal-600 focus:bg-white outline-none transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Hapus pencarian"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/80 rounded-lg overflow-x-auto">
          {(
            [
              { id: 'all', label: 'Semua' },
              { id: 'from_shopping', label: 'Dari Belanja' },
              { id: 'has_price', label: 'Ada Harga' },
              { id: 'empty_price', label: 'Harga Kosong' },
              { id: 'has_porsi', label: 'Ada Porsi' },
            ] as Array<{ id: PriceFilter; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                filter === tab.id
                  ? 'bg-white text-slate-900 shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Price List Table */}
      <section className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl overflow-hidden">
        <div className="px-4 py-3 bg-[#1e293b] text-white flex items-center justify-between gap-2">
          <h2 className="text-xs font-bold tracking-wide uppercase">
            Tabel Daftar Harga Bahan Baku
          </h2>
          <span className="font-mono text-xs text-teal-300 font-semibold tabular-nums">
            Menampilkan {filteredItems.length} dari {items.length} bahan
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-100 border-b border-slate-300 text-slate-700 font-bold">
                <th className="py-2.5 px-2.5 text-center w-12">
                  NO
                </th>
                <th className="py-2.5 px-3 text-left min-w-[200px]">
                  NAMA BARANG
                </th>
                <th className="py-2.5 px-2 text-center w-24">
                  SAT
                </th>
                <th className="py-2.5 px-2 text-right w-36 bg-teal-100/70 text-teal-900">
                  HARGA
                </th>
                <th className="py-2.5 px-2 text-right w-28 bg-sky-100/70 text-sky-900">
                  PORSI
                </th>
                <th className="py-2.5 px-3 text-left w-32">
                  SUMBER
                </th>
                <th className="py-2.5 px-3 text-right w-28">
                  STANDAR
                </th>
                <th className="py-2.5 px-3 text-left min-w-[150px]">
                  KETERANGAN
                </th>
                <th className="py-2.5 px-2 text-center w-12">
                  HAPUS
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80">
              {filteredItems.map(
                ({
                  item,
                  rowNumber,
                  effectiveHarga,
                  shoppingMatch,
                  sourceLabel,
                  isFromShopping,
                  isManualOverride,
                }) => (
                  <tr
                    key={item.id}
                    className="odd:bg-white even:bg-slate-50/85 hover:bg-sky-50/55 transition-colors"
                  >
                    <td className="py-1.5 px-2.5 text-center font-mono text-slate-500 tabular-nums">
                      {rowNumber}
                    </td>
                    <td className="py-1 px-2">
                      <input
                        type="text"
                        value={item.name}
                        placeholder="Nama bahan baku..."
                        onChange={(e) =>
                          updateItem(item.id, { name: e.target.value })
                        }
                        className="w-full min-h-[30px] px-2 py-0.5 text-xs font-medium text-slate-900 bg-transparent border border-transparent hover:border-slate-200 focus:border-teal-600 focus:bg-white rounded outline-none"
                      />
                    </td>
                    <td className="py-1 px-1.5">
                      <input
                        type="text"
                        value={item.unit}
                        onChange={(e) =>
                          updateItem(item.id, { unit: e.target.value })
                        }
                        className="w-full min-h-[30px] px-2 py-0.5 text-xs text-center text-slate-600 bg-transparent border border-transparent hover:border-slate-200 focus:border-teal-600 focus:bg-white rounded outline-none"
                      />
                    </td>
                    <td className="py-1 px-1.5">
                      <div className="flex items-center gap-1">
                        <input
                          type="text"
                          inputMode="numeric"
                          aria-label={`Harga ${item.name}`}
                          value={
                            effectiveHarga === 0
                              ? ''
                              : formatQty(effectiveHarga)
                          }
                          placeholder="-"
                          onChange={(e) => {
                            const raw = e.target.value.trim();
                            if (raw === '') {
                              updateItem(item.id, {
                                hargaOverride: shoppingMatch ? 0 : null,
                                harga: 0,
                              });
                            } else {
                              updateItem(item.id, {
                                hargaOverride: parseRupiahInput(raw),
                              });
                            }
                          }}
                          className={`w-full min-h-[30px] px-2 py-1 font-mono text-xs font-semibold text-right tabular-nums border rounded focus:border-teal-600 focus:bg-white outline-none ${
                            isFromShopping
                              ? 'bg-teal-50/60 border-teal-200 text-teal-900'
                              : isManualOverride
                              ? 'bg-amber-50/70 border-amber-300 text-slate-900'
                              : effectiveHarga === 0
                              ? 'bg-amber-50/40 border-amber-200 text-slate-500'
                              : 'bg-slate-50 border-slate-200 text-slate-900'
                          }`}
                        />
                        {isManualOverride && shoppingMatch && (
                          <button
                            type="button"
                            title="Kembalikan ke harga dari data belanja"
                            onClick={() =>
                              updateItem(item.id, { hargaOverride: null })
                            }
                            className="text-slate-400 hover:text-teal-700 shrink-0"
                          >
                            <RotateCcw className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="py-1 px-1.5">
                      <input
                        type="text"
                        inputMode="numeric"
                        aria-label={`Harga porsi ${item.name}`}
                        value={
                          item.porsi === null || item.porsi === 0
                            ? ''
                            : formatQty(item.porsi)
                        }
                        placeholder="-"
                        onChange={(e) => {
                          const raw = e.target.value.trim();
                          updateItem(item.id, {
                            porsi: raw === '' ? null : parseRupiahInput(raw),
                          });
                        }}
                        className="w-full min-h-[30px] px-2 py-1 font-mono text-xs text-right tabular-nums bg-slate-50 border border-slate-200 rounded focus:border-teal-600 focus:bg-white outline-none"
                      />
                    </td>
                    <td className="py-1.5 px-3 text-left whitespace-nowrap">
                      <span
                        className={
                          isFromShopping
                            ? 'font-medium text-teal-700'
                            : isManualOverride
                            ? 'font-medium text-amber-700'
                            : 'text-slate-400'
                        }
                      >
                        {sourceLabel}
                      </span>
                    </td>
                    <td className="py-1.5 px-3 text-right font-mono text-slate-500 tabular-nums">
                      {item.harga > 0 ? formatRupiah(item.harga) : '-'}
                    </td>
                    <td className="py-1 px-2">
                      <input
                        type="text"
                        value={item.note}
                        placeholder="Catatan..."
                        onChange={(e) =>
                          updateItem(item.id, { note: e.target.value })
                        }
                        className="w-full min-h-[30px] px-2 py-0.5 text-xs text-slate-600 bg-transparent border border-transparent hover:border-slate-200 focus:border-teal-600 focus:bg-white rounded outline-none"
                      />
                    </td>
                    <td className="py-1.5 px-2 text-center">
                      <button
                        type="button"
                        onClick={() => removeItem(item.id)}
                        aria-label={`Hapus ${item.name || 'baris'}`}
                        className="p-1.5 text-slate-400 hover:text-red-600 rounded transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                )
              )}

              {filteredItems.length === 0 && (
                <tr>
                  <td
                    colSpan={9}
                    className="py-10 px-6 text-center text-sm text-slate-500"
                  >
                    Tidak ada bahan yang cocok dengan pencarian atau filter ini.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
