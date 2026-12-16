import React, { useMemo, useState } from 'react';
import { Calendar, Download, RotateCcw, Search, X } from 'lucide-react';
import { CATEGORIES, formatMonthLabel } from '../data/catalog';
import {
  CategoryId,
  DailyShoppingSheet,
  MonthlyItemStockMeta,
  MonthlyStockStore,
} from '../types';
import {
  formatQty,
  formatRupiah,
  parseDecimalInput,
  parseRupiahInput,
} from '../utils/format';
import { buildMonthlyReport, exportStokAkhirToExcel } from '../utils/monthly';

export type StokAkhirBeliMode = 'avg' | 'total';

interface StokAkhirBulananProps {
  monthKey: string;
  onChangeMonth: (monthKey: string) => void;
  sheets: DailyShoppingSheet[];
  monthlyStockStore: MonthlyStockStore;
  beliMode: StokAkhirBeliMode;
  onChangeBeliMode: (mode: StokAkhirBeliMode) => void;
  onUpdateStockMeta: (
    monthKey: string,
    itemId: string,
    patch: Partial<MonthlyItemStockMeta>
  ) => void;
  onResetManualStokAwal: (monthKey: string) => void;
}

export const StokAkhirBulanan: React.FC<StokAkhirBulananProps> = ({
  monthKey,
  onChangeMonth,
  sheets,
  monthlyStockStore,
  beliMode,
  onChangeBeliMode,
  onUpdateStockMeta,
  onResetManualStokAwal,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<CategoryId | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyWithActivity, setOnlyWithActivity] = useState(false);

  const report = useMemo(
    () => buildMonthlyReport(monthKey, sheets, monthlyStockStore),
    [monthKey, sheets, monthlyStockStore]
  );

  const hasManualStokAwalOverrides = useMemo(() => {
    const monthMeta = monthlyStockStore[monthKey];
    if (!monthMeta) return false;
    return Object.values(monthMeta).some(
      (m) => m.stokAwalOverride !== null && m.stokAwalOverride !== undefined
    );
  }, [monthlyStockStore, monthKey]);

  const filteredCategories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return report.categories
      .filter(
        (c) =>
          q !== '' ||
          selectedCategory === 'all' ||
          c.categoryId === selectedCategory
      )
      .map((c) => ({
        ...c,
        rows: c.rows.filter((r) => {
          if (q && !r.name.toLowerCase().includes(q)) return false;
          if (
            onlyWithActivity &&
            r.stokAwal === 0 &&
            r.totalBeliQty === 0 &&
            r.stokAkhir === 0 &&
            r.nilaiStokAkhir === 0
          ) {
            return false;
          }
          return true;
        }),
      }))
      .filter((c) => c.rows.length > 0);
  }, [report.categories, searchQuery, selectedCategory, onlyWithActivity]);

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <section className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <h1 className="text-base font-bold text-slate-900">
              Stok Akhir Bulanan
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {formatMonthLabel(monthKey)} · Stok Awal otomatis dari Stok Akhir{' '}
              {formatMonthLabel(report.prevMonthKey)} · Beli dari{' '}
              {beliMode === 'avg'
                ? `rata-rata belanja harian (${report.activeDaysCount} hari)`
                : `total belanja harian (${report.activeDaysCount} hari)`}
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
              aria-label="Pilih bulan stok akhir"
              className="min-h-[36px] px-3 py-1.5 text-xs font-semibold text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:border-teal-600 focus:bg-white outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1 p-1 bg-slate-200/80 rounded-lg">
            <button
              type="button"
              onClick={() => onChangeBeliMode('avg')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                beliMode === 'avg'
                  ? 'bg-white text-slate-900 shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Beli: Rata-rata Harian
            </button>
            <button
              type="button"
              onClick={() => onChangeBeliMode('total')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                beliMode === 'total'
                  ? 'bg-white text-slate-900 shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Beli: Total Bulanan
            </button>
          </div>

          {hasManualStokAwalOverrides && (
            <button
              type="button"
              onClick={() => onResetManualStokAwal(monthKey)}
              title="Kembalikan semua Stok Awal ke data otomatis Stok Akhir bulan sebelumnya"
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Sinkron Stok Awal
            </button>
          )}

          <button
            type="button"
            onClick={() => exportStokAkhirToExcel(report, beliMode)}
            className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 text-xs font-semibold text-white bg-[#1e293b] hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Ekspor Excel Stok Akhir
          </button>
        </div>
      </section>

      {/* Valuation Summary Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-300/80 border-t-2 border-t-teal-600 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4">
          <div className="text-xs font-semibold text-slate-600">
            Total Nilai Stok Akhir
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-teal-700 tabular-nums">
            {formatRupiah(report.grandTotalStokAkhirRp)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {formatMonthLabel(monthKey)}
          </div>
        </div>

        <div className="bg-white border border-slate-300/80 border-t-2 border-t-indigo-600 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4">
          <div className="text-xs font-semibold text-slate-600">
            Stok Bahan Baku I
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-indigo-700 tabular-nums">
            {formatRupiah(report.costGroupsStokAkhir.bahan_baku_1)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Sayuran · Minuman · Daging · Gudang · Bumbu
          </div>
        </div>

        <div className="bg-white border border-slate-300/80 border-t-2 border-t-amber-500 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4">
          <div className="text-xs font-semibold text-slate-600">
            Stok Supplies
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-amber-700 tabular-nums">
            {formatRupiah(report.costGroupsStokAkhir.supplies)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Kemasan, plastik & perlengkapan
          </div>
        </div>

        <div className="bg-white border border-slate-300/80 border-t-2 border-t-sky-600 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4">
          <div className="text-xs font-semibold text-slate-600">
            Stok Biang & Gas Arang
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-sky-700 tabular-nums">
            {formatRupiah(
              report.costGroupsStokAkhir.bahan_baku_2 +
                report.costGroupsStokAkhir.gas_arang
            )}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            Biang {formatRupiah(report.costGroupsStokAkhir.bahan_baku_2)}
          </div>
        </div>
      </section>

      {/* Search & Category Filter */}
      <div className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-3 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama bahan di tabel stok akhir..."
              className="w-full min-h-[36px] pl-9 pr-8 py-1.5 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:border-teal-600 focus:bg-white outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <select
            value={selectedCategory}
            onChange={(e) =>
              setSelectedCategory(e.target.value as CategoryId | 'all')
            }
            aria-label="Filter kategori stok akhir"
            className="min-h-[36px] px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-50 border border-slate-300 rounded-lg focus:border-teal-600 outline-none"
          >
            <option value="all">Semua Kategori</option>
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.monthlyTitle}
              </option>
            ))}
          </select>
        </div>

        <label className="inline-flex items-center gap-2 cursor-pointer text-xs text-slate-700 select-none">
          <input
            type="checkbox"
            checked={onlyWithActivity}
            onChange={(e) => setOnlyWithActivity(e.target.checked)}
            className="rounded border-slate-300 text-teal-600 focus:ring-teal-600"
          />
          Hanya bahan yang ada stok / pembelian
        </label>
      </div>

      {/* Exact 9-Column Category Tables Matching Sheet */}
      <div className="space-y-6">
        {filteredCategories.length === 0 ? (
          <div className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl py-12 text-center text-sm text-slate-500">
            Tidak ada bahan yang cocok dengan filter saat ini.
          </div>
        ) : (
          filteredCategories.map((cat) => {
            const totalTitle =
              cat.categoryId === 'minuman'
                ? 'TOTAL MINUMAN'
                : `TOTAL ${cat.title}`;

            return (
              <section
                key={cat.categoryId}
                className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl overflow-hidden"
              >
                <div className="px-5 py-3 bg-[#1e293b] text-white flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-xs font-bold tracking-wide uppercase">
                    {cat.title}
                  </h2>
                  <span className="font-mono text-xs font-bold text-teal-300 tabular-nums">
                    {totalTitle}: {formatRupiah(cat.totalNilaiStokAkhir)}
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-300 bg-slate-100 text-slate-700 font-bold">
                        <th className="border-r border-slate-200 py-2.5 pl-4 pr-2 w-12 text-center">
                          NO
                        </th>
                        <th className="border-r border-slate-200 py-2.5 px-3 min-w-[220px] text-left">
                          NAMA BAHAN
                        </th>
                        <th className="border-r border-slate-300 py-2.5 px-2 w-16 text-center">
                          SAT
                        </th>
                        <th
                          title={`Otomatis diambil dari Stok Akhir ${formatMonthLabel(
                            report.prevMonthKey
                          )}`}
                          className="border-r border-slate-200 py-2.5 px-2 w-24 text-right"
                        >
                          STOK AWAL
                        </th>
                        <th
                          title={
                            beliMode === 'avg'
                              ? 'Rata-rata belanja harian (Total Beli ÷ Hari Belanja Aktif)'
                              : 'Total akumulasi beli harian bulan ini'
                          }
                          className="border-r border-slate-200 py-2.5 px-2 w-24 text-right bg-sky-100/70 text-sky-900"
                        >
                          BELI
                        </th>
                        <th className="border-r border-slate-200 py-2.5 px-2 w-24 text-right bg-amber-100/60 text-amber-900">
                          PAKAI
                        </th>
                        <th className="border-r border-slate-300 py-2.5 px-2 w-24 text-right bg-emerald-100/80 text-emerald-900">
                          STOK AKHIR
                        </th>
                        <th className="border-r border-slate-200 py-2.5 px-2 w-28 text-right">
                          HARGA
                        </th>
                        <th className="py-2.5 pl-2 pr-4 w-32 text-right bg-slate-200/70 text-slate-900">
                          JUMLAH
                        </th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-200/80">
                      {cat.rows.map((row, idx) => {
                        const beliVal =
                          beliMode === 'avg'
                            ? row.avgBeliHarian
                            : row.totalBeliQty;
                        const pakaiVal = Number(
                          (row.stokAwal + beliVal - row.stokAkhir).toFixed(2)
                        );
                        const isNegativePakai = pakaiVal < 0;

                        return (
                          <tr
                            key={row.itemId}
                            className="odd:bg-white even:bg-slate-50/85 hover:bg-sky-50/55 transition-colors"
                          >
                            <td className="border-r border-slate-200/70 py-1.5 pl-4 pr-2 text-center font-mono text-slate-500 tabular-nums">
                              {idx + 1}
                            </td>
                            <td className="border-r border-slate-200/70 py-1.5 px-3 font-medium text-slate-900">
                              {row.name}
                            </td>
                            <td className="border-r border-slate-200 py-1.5 px-2 text-center text-slate-600">
                              {row.unit}
                            </td>

                            <td className="border-r border-slate-200/70 p-1">
                              <input
                                type="text"
                                inputMode="decimal"
                                defaultValue={
                                  row.stokAwal !== 0 ? String(row.stokAwal) : ''
                                }
                                key={`${monthKey}_${row.itemId}_awal_${row.stokAwal}`}
                                onBlur={(e) => {
                                  const raw = e.target.value.trim();
                                  const val =
                                    raw === '' ? null : parseDecimalInput(raw);
                                  onUpdateStockMeta(monthKey, row.itemId, {
                                    stokAwalOverride: val,
                                  });
                                }}
                                placeholder="0"
                                title={
                                  row.stokAwalFromPrevMonth !== null
                                    ? `Otomatis dari Stok Akhir ${formatMonthLabel(
                                        report.prevMonthKey
                                      )}: ${formatQty(row.stokAwalFromPrevMonth)}. Kosongkan untuk reset otomatis.`
                                    : 'Isi stok awal manual jika belum ada catatan bulan sebelumnya'
                                }
                                aria-label={`Stok Awal ${row.name}`}
                                className="w-full px-2 py-1 text-right font-mono tabular-nums bg-white border border-slate-300 rounded focus:border-teal-600 outline-none"
                              />
                            </td>

                            <td
                              title={`Rata-rata harian: ${formatQty(
                                row.avgBeliHarian
                              )} ${row.unit}/hari · Total bulan ini: ${formatQty(
                                row.totalBeliQty
                              )} ${row.unit} (${report.activeDaysCount} hari)`}
                              className="border-r border-slate-200/70 py-1.5 px-2 text-right font-mono tabular-nums text-sky-900 bg-sky-50/35"
                            >
                              {formatQty(beliVal)}
                            </td>

                            <td
                              title={`Rumus: ${formatQty(
                                row.stokAwal
                              )} + ${formatQty(beliVal)} - ${formatQty(
                                row.stokAkhir
                              )} = ${formatQty(pakaiVal)}`}
                              className={`border-r border-slate-200/70 py-1.5 px-2 text-right font-mono tabular-nums ${
                                isNegativePakai
                                  ? 'text-amber-700 font-semibold bg-amber-50/50'
                                  : 'text-slate-800'
                              }`}
                            >
                              {formatQty(pakaiVal)}
                            </td>

                            <td className="border-r border-slate-200 p-1 bg-emerald-50/45">
                              <input
                                type="text"
                                inputMode="decimal"
                                defaultValue={
                                  row.stokAkhir !== 0 ? String(row.stokAkhir) : ''
                                }
                                key={`${monthKey}_${row.itemId}_akhir_${row.stokAkhir}`}
                                onBlur={(e) => {
                                  const raw = e.target.value.trim();
                                  const val =
                                    raw === '' ? null : parseDecimalInput(raw);
                                  onUpdateStockMeta(monthKey, row.itemId, {
                                    stokAkhirOverride: val,
                                  });
                                }}
                                placeholder="0"
                                title={
                                  row.stokAkhirFromDaily !== null
                                    ? `Otomatis dari Sisa harian terakhir (${row.stokAkhirFromDaily}). Ketik angka untuk ubah manual.`
                                    : 'Isi stok akhir bulan'
                                }
                                aria-label={`Stok Akhir ${row.name}`}
                                className="w-full px-2 py-1 text-right font-mono font-semibold tabular-nums bg-white border border-emerald-400/80 text-emerald-950 rounded focus:border-teal-600 outline-none"
                              />
                            </td>

                            <td className="border-r border-slate-200/70 p-1">
                              <input
                                type="text"
                                inputMode="numeric"
                                defaultValue={
                                  row.hargaSatuan > 0
                                    ? formatRupiah(row.hargaSatuan, false)
                                    : ''
                                }
                                key={`${monthKey}_${row.itemId}_hrg_${row.hargaSatuan}`}
                                onBlur={(e) => {
                                  const raw = e.target.value.trim();
                                  const val =
                                    raw === '' ? null : parseRupiahInput(raw);
                                  onUpdateStockMeta(monthKey, row.itemId, {
                                    hargaOverride: val,
                                  });
                                }}
                                placeholder="0"
                                title="Harga satuan terbaru (otomatis dari belanja harian atau isi manual)"
                                aria-label={`Harga ${row.name}`}
                                className="w-full px-2 py-1 text-right font-mono tabular-nums bg-white border border-slate-300 rounded focus:border-teal-600 outline-none"
                              />
                            </td>

                            <td className="py-1.5 pl-2 pr-4 text-right font-mono font-semibold tabular-nums text-slate-900 bg-slate-100/50">
                              {row.nilaiStokAkhir !== 0
                                ? formatRupiah(row.nilaiStokAkhir, false)
                                : '0'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>

                    <tfoot>
                      <tr className="bg-slate-800 text-white font-bold">
                        <td
                          colSpan={8}
                          className="border-r border-slate-700 py-2.5 px-4 text-center tracking-wide"
                        >
                          {totalTitle}
                        </td>
                        <td className="py-2.5 pl-2 pr-4 text-right font-mono text-emerald-300 tabular-nums">
                          {formatRupiah(cat.totalNilaiStokAkhir, false)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </section>
            );
          })
        )}
      </div>
    </div>
  );
};
