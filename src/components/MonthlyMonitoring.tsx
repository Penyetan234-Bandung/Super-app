import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { CATEGORIES, formatMonthLabel } from '../data/catalog';
import {
  CategoryId,
  DailyShoppingSheet,
  MonthlyItemStockMeta,
  MonthlyStockStore,
} from '../types';
import { formatQty, formatRupiah, parseDecimalInput, parseRupiahInput } from '../utils/format';
import { buildMonthlyReport, exportMonthlyToExcel } from '../utils/monthly';

type MonthlySubView = 'matrix' | 'stock' | 'summary';

interface MonthlyMonitoringProps {
  monthKey: string;
  onChangeMonth: (monthKey: string) => void;
  sheets: DailyShoppingSheet[];
  monthlyStockStore: MonthlyStockStore;
  onUpdateStockMeta: (
    monthKey: string,
    itemId: string,
    patch: Partial<MonthlyItemStockMeta>
  ) => void;
  onUpdateDailyCell: (
    dateISO: string,
    itemId: string,
    categoryId: CategoryId,
    name: string,
    unit: string,
    patch: { beli?: string; jml?: number }
  ) => void;
  onOpenDailySheet: (dateISO: string) => void;
  onAddItem: (
    monthKey: string,
    payload: {
      categoryId: CategoryId;
      name: string;
      unit: string;
      stokAwal?: number;
      pakaiTarget?: number;
      hargaSatuan?: number;
    }
  ) => void;
  onRemoveItem?: (monthKey: string, itemId: string) => void;
}

export const MonthlyMonitoring: React.FC<MonthlyMonitoringProps> = ({
  monthKey,
  onChangeMonth,
  sheets,
  monthlyStockStore,
  onUpdateStockMeta,
  onUpdateDailyCell,
  onOpenDailySheet,
  onAddItem,
  onRemoveItem,
}) => {
  const [subView, setSubView] = useState<MonthlySubView>('matrix');
  const [selectedCategory, setSelectedCategory] = useState<CategoryId | 'all'>('sayuran');
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyActiveDays, setOnlyActiveDays] = useState(false);
  const [onlyNonZeroItems, setOnlyNonZeroItems] = useState(false);
  const [mobileWideTable, setMobileWideTable] = useState(false);

  const [showAddForm, setShowAddForm] = useState(false);
  const [newCategory, setNewCategory] = useState<CategoryId>('sayuran');
  const [newName, setNewName] = useState('');
  const [newUnit, setNewUnit] = useState('kg');
  const [newStokAwal, setNewStokAwal] = useState('');
  const [newPakaiTarget, setNewPakaiTarget] = useState('');
  const [newHargaSatuan, setNewHargaSatuan] = useState('');
  const [formError, setFormError] = useState('');
  const [addedNotice, setAddedNotice] = useState('');

  const report = useMemo(
    () => buildMonthlyReport(monthKey, sheets, monthlyStockStore),
    [monthKey, sheets, monthlyStockStore]
  );

  const visibleDays = useMemo(() => {
    const allDays = Array.from({ length: report.daysInMonth }, (_, i) => i + 1);
    if (!onlyActiveDays) return allDays;
    const active = allDays.filter((d) => Boolean(report.sheetsByDay[d]));
    return active.length > 0 ? active : allDays.slice(0, 7);
  }, [report.daysInMonth, report.sheetsByDay, onlyActiveDays]);

  const latestActiveDayInMonth = useMemo(() => {
    for (let d = report.daysInMonth; d >= 1; d--) {
      if (report.sheetsByDay[d]) return d;
    }
    return 1;
  }, [report.daysInMonth, report.sheetsByDay]);

  const [mobileSelectedDay, setMobileSelectedDay] = useState<number>(
    latestActiveDayInMonth
  );

  useEffect(() => {
    setMobileSelectedDay(latestActiveDayInMonth);
  }, [monthKey, latestActiveDayInMonth]);

  useEffect(() => {
    if (!visibleDays.includes(mobileSelectedDay) && visibleDays.length > 0) {
      setMobileSelectedDay(visibleDays[visibleDays.length - 1]);
    }
  }, [visibleDays, mobileSelectedDay]);

  const filteredCategories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return report.categories
      .filter((c) => q !== '' || selectedCategory === 'all' || c.categoryId === selectedCategory)
      .map((c) => ({
        ...c,
        rows: c.rows.filter((r) => {
          if (q && !r.name.toLowerCase().includes(q)) return false;
          if (
            onlyNonZeroItems &&
            r.totalBeliQty === 0 &&
            r.totalBelanjaRp === 0 &&
            r.stokAwal === 0 &&
            r.stokAkhir === 0
          ) {
            return false;
          }
          return true;
        }),
      }))
      .filter((c) => c.rows.length > 0);
  }, [report.categories, searchQuery, selectedCategory, onlyNonZeroItems]);

  const openAddForm = () => {
    if (selectedCategory !== 'all') {
      setNewCategory(selectedCategory);
    }
    setFormError('');
    setShowAddForm(true);
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = newName.trim();
    if (!trimmedName) {
      setFormError('Nama bahan wajib diisi.');
      return;
    }

    const catMeta = CATEGORIES.find((c) => c.id === newCategory);
    const catTitle = catMeta?.monthlyTitle ?? newCategory;
    const existingCat = report.categories.find((c) => c.categoryId === newCategory);
    const isDuplicate = existingCat?.rows.some(
      (r) => r.name.trim().toLowerCase() === trimmedName.toLowerCase()
    );

    if (isDuplicate) {
      setFormError(`Item "${trimmedName}" sudah ada di kategori ${catTitle}.`);
      return;
    }

    const trimmedUnit = newUnit.trim() || 'pcs';
    const stokAwalVal = newStokAwal.trim() ? parseDecimalInput(newStokAwal) : 0;
    const pakaiTargetVal = newPakaiTarget.trim()
      ? parseDecimalInput(newPakaiTarget)
      : 0;
    const hargaSatuanVal = newHargaSatuan.trim()
      ? parseRupiahInput(newHargaSatuan)
      : 0;

    onAddItem(monthKey, {
      categoryId: newCategory,
      name: trimmedName,
      unit: trimmedUnit,
      stokAwal: stokAwalVal,
      pakaiTarget: pakaiTargetVal,
      hargaSatuan: hargaSatuanVal,
    });

    if (selectedCategory !== 'all' && selectedCategory !== newCategory) {
      setSelectedCategory(newCategory);
    }
    if (
      searchQuery.trim() !== '' &&
      !trimmedName.toLowerCase().includes(searchQuery.trim().toLowerCase())
    ) {
      setSearchQuery('');
    }
    if (onlyNonZeroItems && stokAwalVal === 0) {
      setOnlyNonZeroItems(false);
    }
    if (subView === 'summary') {
      setSubView('matrix');
    }

    setNewName('');
    setNewStokAwal('');
    setNewPakaiTarget('');
    setNewHargaSatuan('');
    setFormError('');
    setShowAddForm(false);
    setAddedNotice(
      `Item "${trimmedName}" (${trimmedUnit}) berhasil ditambahkan ke kategori ${catTitle}.`
    );
  };

  return (
    <div className="space-y-5">
      {/* Header Controls */}
      <section className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <h1 className="text-base font-bold text-slate-900">
              Monitoring Harga & Rekap Bulanan
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {formatMonthLabel(monthKey)} · {report.activeDaysCount} hari terisi dari belanja harian
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-slate-500" />
            <input
              type="month"
              value={monthKey}
              onChange={(e) => {
                if (e.target.value) onChangeMonth(e.target.value);
              }}
              aria-label="Pilih bulan monitoring"
              className="min-h-[36px] px-3 py-1.5 text-xs font-semibold text-slate-900 bg-white border border-slate-300 rounded-lg focus:border-teal-600 outline-none"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 sm:gap-3">
          <div className="grid grid-cols-3 sm:flex items-center gap-1 p-1 bg-slate-200/80 rounded-lg w-full sm:w-auto">
            {(
              [
                { id: 'matrix', label: 'Matriks (1–31)', shortLabel: 'Harian' },
                { id: 'stock', label: 'Rekap Stok & Pakai', shortLabel: 'Stok & Pakai' },
                { id: 'summary', label: 'Ringkasan Biaya', shortLabel: 'Ringkasan' },
              ] as Array<{ id: MonthlySubView; label: string; shortLabel: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubView(tab.id)}
                className={`min-h-[36px] px-2 sm:px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 text-center ${
                  subView === tab.id
                    ? 'bg-white text-slate-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span className="sm:hidden">{tab.shortLabel}</span>
                <span className="hidden sm:inline">{tab.label}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => {
                if (showAddForm) {
                  setShowAddForm(false);
                } else {
                  openAddForm();
                }
              }}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah Item
            </button>

            <button
              type="button"
              onClick={() => exportMonthlyToExcel(report)}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Ekspor Excel
            </button>
          </div>
        </div>
      </section>

      {addedNotice && (
        <div className="bg-teal-50/70 border border-teal-200 rounded-lg px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-medium text-teal-900">
            <Check className="w-4 h-4 text-teal-700 shrink-0" />
            <span>{addedNotice}</span>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setAddedNotice('');
                openAddForm();
              }}
              className="text-xs font-semibold text-teal-700 hover:text-teal-900 whitespace-nowrap"
            >
              Tambah lagi
            </button>
            <button
              type="button"
              onClick={() => setAddedNotice('')}
              aria-label="Tutup pemberitahuan"
              className="text-teal-700 hover:text-teal-900 p-0.5"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {showAddForm && (
        <section className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="flex items-center justify-between gap-3 pb-3 mb-4 border-b border-slate-200">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Tambah Item Bahan Baru
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Periode {formatMonthLabel(monthKey)} · Tersinkron otomatis dengan Matriks Harian, Stok & Pakai, dan Belanja Harian
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              aria-label="Tutup form tambah item"
              className="p-1.5 text-slate-400 hover:text-slate-700 rounded transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleAddSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
              <div className="lg:col-span-3">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Kategori
                </label>
                <select
                  value={newCategory}
                  onChange={(e) => {
                    setNewCategory(e.target.value as CategoryId);
                    setFormError('');
                  }}
                  className="w-full min-h-[36px] px-3 py-1.5 text-xs font-semibold text-slate-900 bg-slate-50 border border-slate-200 rounded focus:border-teal-600 focus:bg-white outline-none"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.monthlyTitle}
                    </option>
                  ))}
                </select>
              </div>

              <div className="lg:col-span-4">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Bahan Baru
                </label>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => {
                    setNewName(e.target.value);
                    if (formError) setFormError('');
                  }}
                  placeholder="Contoh: Bawang Bombay / Garam Halus"
                  autoFocus
                  className="w-full min-h-[36px] px-3 py-1.5 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded focus:border-teal-600 focus:bg-white outline-none"
                />
              </div>

              <div className="lg:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Satuan
                </label>
                <input
                  type="text"
                  value={newUnit}
                  onChange={(e) => setNewUnit(e.target.value)}
                  placeholder="kg / pcs / ikat"
                  className="w-full min-h-[36px] px-3 py-1.5 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded focus:border-teal-600 focus:bg-white outline-none"
                />
              </div>

              <div className="lg:col-span-3">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Harga Satuan (@ Rp, opsional)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={newHargaSatuan}
                  onChange={(e) => setNewHargaSatuan(e.target.value)}
                  placeholder="0"
                  className="w-full min-h-[36px] px-3 py-1.5 text-right font-mono text-sm tabular-nums text-slate-900 bg-slate-50 border border-slate-200 rounded focus:border-teal-600 focus:bg-white outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
              <div className="lg:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Stok Awal (opsional)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={newStokAwal}
                  onChange={(e) => setNewStokAwal(e.target.value)}
                  placeholder="0"
                  className="w-full min-h-[36px] px-3 py-1.5 text-right font-mono text-sm tabular-nums text-slate-900 bg-slate-50 border border-slate-200 rounded focus:border-teal-600 focus:bg-white outline-none"
                />
              </div>

              <div className="lg:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Pakai Target (opsional)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={newPakaiTarget}
                  onChange={(e) => setNewPakaiTarget(e.target.value)}
                  placeholder="0"
                  className="w-full min-h-[36px] px-3 py-1.5 text-right font-mono text-sm tabular-nums text-slate-900 bg-slate-50 border border-slate-200 rounded focus:border-teal-600 focus:bg-white outline-none"
                />
              </div>

              <div className="lg:col-span-8 flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="text-xs">
                  {formError ? (
                    <span className="font-medium text-red-600">{formError}</span>
                  ) : (
                    <span className="text-slate-500">
                      Qty belanja harian (Tgl 1–31) dapat langsung diisi di tabel setelah disimpan.
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowAddForm(false)}
                    className="min-h-[36px] px-4 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded transition-colors whitespace-nowrap"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 min-h-[36px] px-4 py-1.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded transition-colors whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Simpan Item
                  </button>
                </div>
              </div>
            </div>
          </form>
        </section>
      )}

      {/* Monthly KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-300/80 border-t-2 border-t-teal-600 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">
            Total Belanja Barang ({formatMonthLabel(monthKey)})
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-teal-800 tabular-nums">
            {formatRupiah(report.grandTotalBelanjaRp)}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            Biaya tambahan harian: {formatRupiah(report.extraExpensesTotal)}
          </div>
        </div>

        <div className="bg-white border border-slate-300/80 border-t-2 border-t-indigo-600 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">
            Biaya Bahan Baku I (Belanja)
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
            {formatRupiah(report.costGroupsBelanja.bahan_baku_1)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Sayuran · Minuman · Daging · Gudang · Bumbu
          </div>
        </div>

        <div className="bg-white border border-slate-300/80 border-t-2 border-t-amber-500 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">
            Biang, Gas & Supplies (Belanja)
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
            {formatRupiah(
              report.costGroupsBelanja.bahan_baku_2 +
                report.costGroupsBelanja.gas_arang +
                report.costGroupsBelanja.supplies
            )}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            Supplies {formatRupiah(report.costGroupsBelanja.supplies)}
          </div>
        </div>

        <div className="bg-white border border-slate-300/80 border-t-2 border-t-emerald-600 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">
            Total Nilai Stok Akhir
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-emerald-700 tabular-nums">
            {formatRupiah(report.grandTotalStokAkhirRp)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Stok Akhir × Harga Satuan Terbaru
          </div>
        </div>
      </section>

      {/* Filter Toolbar for Matrix & Stock views */}
      {subView !== 'summary' && (
        <div className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-3 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 flex-1">
            <div className="relative flex-1 min-w-[210px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari bahan di monitoring bulanan..."
                className="w-full min-h-[36px] pl-9 pr-8 py-1.5 text-sm bg-white border border-slate-300 rounded-lg focus:border-teal-600 outline-none"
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
              aria-label="Filter kategori bulanan"
              className="min-h-[36px] px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg focus:border-teal-600 outline-none"
            >
              <option value="all">Semua Kategori</option>
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.monthlyTitle}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            {subView === 'matrix' && (
              <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 select-none">
                <input
                  type="checkbox"
                  checked={onlyActiveDays}
                  onChange={(e) => setOnlyActiveDays(e.target.checked)}
                  className="rounded border-slate-300 text-teal-600 focus:ring-teal-600"
                />
                Hanya tanggal ada belanja ({report.activeDaysCount})
              </label>
            )}

            <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 select-none">
              <input
                type="checkbox"
                checked={onlyNonZeroItems}
                onChange={(e) => setOnlyNonZeroItems(e.target.checked)}
                className="rounded border-slate-300 text-teal-600 focus:ring-teal-600"
              />
              Sembunyikan item kosong
            </label>

            <button
              type="button"
              onClick={() => setMobileWideTable((prev) => !prev)}
              className="md:hidden ml-auto px-2.5 py-1.5 text-[11px] font-semibold text-teal-800 bg-teal-50 border border-teal-300 rounded-md whitespace-nowrap"
            >
              {mobileWideTable ? 'Mode Kartu Mobile' : 'Mode Tabel Lebar'}
            </button>
          </div>
        </div>
      )}

      {/* SUBVIEW 1: Daily 1..31 Matrix */}
      {subView === 'matrix' && (
        <div className="space-y-4 sm:space-y-6">
          {/* Mobile Day Picker Bar (eliminates 31-day horizontal scroll on mobile) */}
          {!mobileWideTable && (
            <div className="md:hidden bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-3 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const idx = visibleDays.indexOf(mobileSelectedDay);
                    if (idx > 0) setMobileSelectedDay(visibleDays[idx - 1]);
                  }}
                  disabled={visibleDays.indexOf(mobileSelectedDay) <= 0}
                  aria-label="Tanggal sebelumnya"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 disabled:opacity-40"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                <div className="text-center min-w-0">
                  <div className="text-xs font-bold text-slate-900">
                    Tanggal {mobileSelectedDay} {formatMonthLabel(monthKey)}
                  </div>
                  <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                    Total hari ini:{' '}
                    <strong className="text-teal-700">
                      {formatRupiah(report.dailyGrandTotals[mobileSelectedDay] ?? 0)}
                    </strong>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const idx = visibleDays.indexOf(mobileSelectedDay);
                    if (idx >= 0 && idx < visibleDays.length - 1) {
                      setMobileSelectedDay(visibleDays[idx + 1]);
                    }
                  }}
                  disabled={
                    visibleDays.indexOf(mobileSelectedDay) < 0 ||
                    visibleDays.indexOf(mobileSelectedDay) >= visibleDays.length - 1
                  }
                  aria-label="Tanggal berikutnya"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 disabled:opacity-40"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {visibleDays.map((day) => {
                  const isSelected = day === mobileSelectedDay;
                  const hasData = (report.dailyGrandTotals[day] ?? 0) > 0;
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => setMobileSelectedDay(day)}
                      className={`min-h-[36px] min-w-[42px] px-2.5 py-1 rounded-md text-xs font-mono font-semibold tabular-nums shrink-0 border transition-colors ${
                        isSelected
                          ? 'bg-teal-700 text-white border-teal-700'
                          : hasData
                            ? 'bg-teal-50/80 text-teal-900 border-teal-200'
                            : 'bg-slate-50 text-slate-500 border-slate-200'
                      }`}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() =>
                  onOpenDailySheet(
                    `${monthKey}-${String(mobileSelectedDay).padStart(2, '0')}`
                  )
                }
                className="w-full min-h-[38px] px-3 py-1.5 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 inline-flex items-center justify-center gap-1.5"
              >
                <ExternalLink className="w-3.5 h-3.5 text-teal-700" />
                <span>Buka Form Belanja Tgl {mobileSelectedDay}</span>
              </button>
            </div>
          )}

          {filteredCategories.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-lg py-12 px-4 text-center">
              <p className="text-sm text-slate-500">
                Tidak ada data bahan yang cocok dengan filter saat ini.
              </p>
              <button
                type="button"
                onClick={openAddForm}
                className="mt-3 inline-flex items-center gap-1.5 min-h-[36px] px-4 py-1.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Item Baru
              </button>
            </div>
          ) : (
            filteredCategories.map((cat) => {
              const selectedDayTotal = cat.dailyTotals[mobileSelectedDay] ?? {
                qty: 0,
                jumlah: 0,
              };
              return (
              <section
                key={cat.categoryId}
                className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl overflow-hidden"
              >
                <div className="px-4 py-3 bg-[#1e293b] text-white flex flex-wrap items-center justify-between gap-2 sm:gap-3">
                  <div className="flex items-baseline gap-2.5">
                    <h2 className="text-xs font-bold tracking-wide uppercase">
                      {cat.title}
                    </h2>
                    <span className="text-xs text-slate-300 tabular-nums">
                      {cat.rows.length} bahan
                    </span>
                  </div>
                  <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-xs">
                    <span className="text-slate-300">
                      Total Beli:{' '}
                      <strong className="font-mono text-white tabular-nums">
                        {formatQty(cat.totalQtyBeli)}
                      </strong>
                    </span>
                    <span className="text-slate-300">
                      Total Belanja:{' '}
                      <strong className="font-mono text-teal-300 tabular-nums">
                        {formatRupiah(cat.totalBelanjaRp)}
                      </strong>
                    </span>
                  </div>
                </div>

                {/* Mobile Vertical Cards per Selected Day */}
                {!mobileWideTable && (
                  <div className="md:hidden divide-y divide-slate-200/80">
                    {cat.rows.map((row, idx) => {
                      const cell = row.days[mobileSelectedDay];
                      const dateISO = `${monthKey}-${String(mobileSelectedDay).padStart(2, '0')}`;
                      return (
                        <div key={row.itemId} className="p-3.5 space-y-2.5 odd:bg-white even:bg-slate-50/75">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                                  {idx + 1}.
                                </span>
                                <span className="text-xs font-semibold text-slate-900">
                                  {row.name}
                                </span>
                                <span className="text-[11px] text-slate-500">
                                  ({row.unit})
                                </span>
                              </div>
                              <div className="mt-0.5 text-[11px] text-slate-500 font-mono tabular-nums">
                                Sebulan: {row.totalBeliQty > 0 ? formatQty(row.totalBeliQty) : '0'} {row.unit} ·{' '}
                                {row.totalBelanjaRp > 0 ? formatRupiah(row.totalBelanjaRp) : 'Rp 0'}
                              </div>
                            </div>

                            {row.isCustom && onRemoveItem && (
                              <button
                                type="button"
                                onClick={() => onRemoveItem(monthKey, row.itemId)}
                                aria-label={`Hapus ${row.name}`}
                                className="p-1.5 text-slate-400 hover:text-red-600 rounded shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>

                          <div className="grid grid-cols-3 gap-2">
                            <div>
                              <label className="block text-[10px] font-medium text-slate-500 mb-1">
                                Qty Tgl {mobileSelectedDay}
                              </label>
                              <input
                                type="text"
                                inputMode="decimal"
                                defaultValue={
                                  cell && cell.qty > 0 ? String(cell.qty) : ''
                                }
                                key={`m_${row.itemId}_${dateISO}_q_${cell?.qty ?? 0}`}
                                onBlur={(e) => {
                                  const val = e.target.value.trim();
                                  const parsed = parseDecimalInput(val);
                                  if (parsed !== (cell?.qty ?? 0)) {
                                    onUpdateDailyCell(
                                      dateISO,
                                      row.itemId,
                                      row.categoryId,
                                      row.name,
                                      row.unit,
                                      { beli: val }
                                    );
                                  }
                                }}
                                placeholder="0"
                                className="w-full min-h-[38px] px-2 py-1 text-right font-mono text-xs tabular-nums bg-slate-50 border border-slate-200 rounded focus:border-teal-600 focus:bg-white outline-none"
                              />
                            </div>

                            <div>
                              <span className="block text-[10px] font-medium text-slate-500 mb-1">
                                @ Satuan
                              </span>
                              <div className="min-h-[38px] px-2 py-1 rounded bg-slate-50 border border-slate-200/70 flex items-center justify-end font-mono text-xs tabular-nums text-slate-700">
                                {cell?.unitPrice !== null && cell?.unitPrice !== undefined
                                  ? formatRupiah(cell.unitPrice, false)
                                  : '—'}
                              </div>
                            </div>

                            <div>
                              <label className="block text-[10px] font-medium text-slate-500 mb-1">
                                Jumlah (Rp)
                              </label>
                              <input
                                type="text"
                                inputMode="numeric"
                                defaultValue={
                                  cell && cell.jumlah > 0
                                    ? formatRupiah(cell.jumlah, false)
                                    : ''
                                }
                                key={`m_${row.itemId}_${dateISO}_j_${cell?.jumlah ?? 0}`}
                                onBlur={(e) => {
                                  const parsed = parseRupiahInput(e.target.value);
                                  if (parsed !== (cell?.jumlah ?? 0)) {
                                    onUpdateDailyCell(
                                      dateISO,
                                      row.itemId,
                                      row.categoryId,
                                      row.name,
                                      row.unit,
                                      { jml: parsed }
                                    );
                                  }
                                }}
                                placeholder="0"
                                className="w-full min-h-[38px] px-2 py-1 text-right font-mono text-xs tabular-nums bg-slate-50 border border-slate-200 rounded focus:border-teal-600 focus:bg-white outline-none"
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}

                    <div className="px-3.5 py-2.5 bg-slate-800 text-white flex items-center justify-between text-xs font-bold">
                      <span>TOTAL {cat.title} (Tgl {mobileSelectedDay})</span>
                      <span className="font-mono tabular-nums text-teal-300">
                        {formatQty(selectedDayTotal.qty)} ·{' '}
                        {formatRupiah(selectedDayTotal.jumlah)}
                      </span>
                    </div>
                  </div>
                )}

                <div
                  className={`${
                    mobileWideTable ? 'block' : 'hidden md:block'
                  } overflow-x-auto`}
                >
                  <table className="w-full border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-300 bg-slate-100 text-slate-700 font-bold">
                        <th
                          rowSpan={2}
                          className="sticky left-0 z-20 bg-slate-100 border-r border-slate-300 py-2 px-2.5 w-10 text-center"
                        >
                          No
                        </th>
                        <th
                          rowSpan={2}
                          className="sticky left-10 z-20 bg-slate-100 border-r border-slate-300 py-2 px-3 min-w-[200px] text-left"
                        >
                          Nama Bahan
                        </th>
                        <th
                          rowSpan={2}
                          className="border-r border-slate-300 py-2 px-2 w-14 text-center"
                        >
                          Sat
                        </th>
                        {visibleDays.map((day) => {
                          const dd = String(day).padStart(2, '0');
                          const dateISO = `${monthKey}-${dd}`;
                          const hasSheet = Boolean(report.sheetsByDay[day]);
                          return (
                            <th
                              key={day}
                              colSpan={3}
                              className={`border-r border-slate-300 py-1.5 px-2 text-center ${
                                hasSheet ? 'bg-teal-100/75 text-teal-950' : 'bg-slate-100'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => onOpenDailySheet(dateISO)}
                                title={`Buka input harian tanggal ${dateISO}`}
                                className="hover:text-teal-700 hover:underline font-mono font-bold tabular-nums"
                              >
                                Tgl {day}
                              </button>
                            </th>
                          );
                        })}
                        <th
                          colSpan={2}
                          className="bg-slate-200/80 py-1.5 px-2 text-center font-bold text-slate-900"
                        >
                          Total Bulan Ini
                        </th>
                      </tr>
                      <tr className="border-b border-slate-300 bg-slate-100 text-[11px] text-slate-600 font-semibold">
                        {visibleDays.map((day) => (
                          <React.Fragment key={day}>
                            <th className="border-r border-slate-200 py-1 px-1.5 w-16 text-right bg-sky-100/50 text-sky-900">
                              Qty
                            </th>
                            <th
                              title="Harga satuan otomatis berdasarkan Jumlah ÷ Qty yang dibeli"
                              className="border-r border-slate-200 py-1 px-1.5 w-24 text-right whitespace-nowrap text-teal-800 bg-teal-100/60"
                            >
                              @ Satuan
                            </th>
                            <th className="border-r border-slate-300 py-1 px-1.5 w-24 text-right">
                              Jumlah
                            </th>
                          </React.Fragment>
                        ))}
                        <th className="bg-slate-200/60 border-r border-slate-300 py-1 px-2 w-20 text-right">
                          Qty
                        </th>
                        <th className="bg-slate-200/60 py-1 px-2.5 w-28 text-right">
                          Jumlah (Rp)
                        </th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-200/80">
                      {cat.rows.map((row, idx) => (
                        <tr
                          key={row.itemId}
                          className="group odd:bg-white even:bg-slate-50/85 hover:bg-sky-50/55 transition-colors"
                        >
                          <td className="sticky left-0 z-10 bg-white group-even:bg-slate-50 group-hover:bg-sky-50 border-r border-slate-200 py-1.5 px-2.5 text-center font-mono text-slate-500 tabular-nums transition-colors">
                            {idx + 1}
                          </td>
                          <td className="sticky left-10 z-10 bg-white group-even:bg-slate-50 group-hover:bg-sky-50 border-r border-slate-200 py-1.5 px-3 font-medium text-slate-800 whitespace-nowrap transition-colors">
                            <div className="flex items-center justify-between gap-2">
                              <span>{row.name}</span>
                              {row.isCustom && onRemoveItem && (
                                <button
                                  type="button"
                                  onClick={() => onRemoveItem(monthKey, row.itemId)}
                                  title="Hapus item tambahan"
                                  aria-label={`Hapus ${row.name}`}
                                  className="p-1 text-slate-400 hover:text-red-600 rounded transition-colors shrink-0"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                          <td className="border-r border-slate-200 py-1.5 px-2 text-center text-slate-500">
                            {row.unit}
                          </td>

                          {visibleDays.map((day) => {
                            const cell = row.days[day];
                            return (
                              <React.Fragment key={day}>
                                <td className="border-r border-slate-100 p-0.5">
                                  <input
                                    type="text"
                                    inputMode="decimal"
                                    defaultValue={
                                      cell.qty > 0 ? String(cell.qty) : ''
                                    }
                                    key={`${row.itemId}_${cell.dateISO}_q_${cell.qty}`}
                                    onBlur={(e) => {
                                      const val = e.target.value.trim();
                                      const parsed = parseDecimalInput(val);
                                      if (parsed !== cell.qty) {
                                        onUpdateDailyCell(
                                          cell.dateISO,
                                          row.itemId,
                                          row.categoryId,
                                          row.name,
                                          row.unit,
                                          { beli: val }
                                        );
                                      }
                                    }}
                                    placeholder="—"
                                    className={`w-full px-1.5 py-1 text-right font-mono tabular-nums rounded outline-none transition-colors ${
                                      cell.qty > 0
                                        ? 'bg-teal-50/40 text-slate-900 font-semibold focus:bg-white focus:ring-1 focus:ring-teal-600'
                                        : 'bg-transparent text-slate-400 focus:bg-white focus:text-slate-900 focus:ring-1 focus:ring-teal-600'
                                    }`}
                                  />
                                </td>
                                <td
                                  title={
                                    cell.unitPrice !== null
                                      ? `Harga satuan: ${formatRupiah(cell.jumlah)} ÷ ${formatQty(cell.qty)} ${row.unit} = ${formatRupiah(cell.unitPrice)}`
                                      : 'Harga satuan otomatis (Jumlah ÷ Qty)'
                                  }
                                  className={`border-r border-slate-100 py-1.5 px-1.5 text-right font-mono tabular-nums bg-slate-50/40 ${
                                    cell.unitPrice !== null
                                      ? 'text-slate-700 font-medium'
                                      : 'text-slate-400'
                                  }`}
                                >
                                  {cell.unitPrice !== null
                                    ? formatRupiah(cell.unitPrice, false)
                                    : '—'}
                                </td>
                                <td className="border-r border-slate-200 p-0.5">
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    defaultValue={
                                      cell.jumlah > 0
                                        ? formatRupiah(cell.jumlah, false)
                                        : ''
                                    }
                                    key={`${row.itemId}_${cell.dateISO}_j_${cell.jumlah}`}
                                    onBlur={(e) => {
                                      const parsed = parseRupiahInput(
                                        e.target.value
                                      );
                                      if (parsed !== cell.jumlah) {
                                        onUpdateDailyCell(
                                          cell.dateISO,
                                          row.itemId,
                                          row.categoryId,
                                          row.name,
                                          row.unit,
                                          { jml: parsed }
                                        );
                                      }
                                    }}
                                    placeholder="—"
                                    className={`w-full px-1.5 py-1 text-right font-mono tabular-nums rounded outline-none transition-colors ${
                                      cell.jumlah > 0
                                        ? 'bg-slate-50 text-slate-900 font-medium focus:bg-white focus:ring-1 focus:ring-teal-600'
                                        : 'bg-transparent text-slate-400 focus:bg-white focus:text-slate-900 focus:ring-1 focus:ring-teal-600'
                                    }`}
                                  />
                                </td>
                              </React.Fragment>
                            );
                          })}

                          <td className="bg-slate-50/70 border-r border-slate-200 py-1.5 px-2 text-right font-mono font-semibold tabular-nums text-slate-900">
                            {row.totalBeliQty > 0
                              ? formatQty(row.totalBeliQty)
                              : '—'}
                          </td>
                          <td className="bg-slate-50/70 py-1.5 px-2.5 text-right font-mono font-semibold tabular-nums text-slate-900">
                            {row.totalBelanjaRp > 0
                              ? formatRupiah(row.totalBelanjaRp, false)
                              : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>

                    <tfoot>
                      <tr className="bg-slate-800 font-bold text-white">
                        <td
                          colSpan={3}
                          className="sticky left-0 z-10 bg-slate-800 border-r border-slate-700 py-2.5 px-3 text-right"
                        >
                          TOTAL {cat.title}
                        </td>
                        {visibleDays.map((day) => {
                          const dt = cat.dailyTotals[day];
                          return (
                            <React.Fragment key={day}>
                              <td className="border-r border-slate-700 py-2.5 px-1.5 text-right font-mono tabular-nums text-sky-200">
                                {dt.qty > 0 ? formatQty(dt.qty) : '—'}
                              </td>
                              <td className="border-r border-slate-700 py-2.5 px-1.5 text-right font-mono text-slate-400">
                                —
                              </td>
                              <td className="border-r border-slate-700 py-2.5 px-1.5 text-right font-mono tabular-nums">
                                {dt.jumlah > 0
                                  ? formatRupiah(dt.jumlah, false)
                                  : '—'}
                              </td>
                            </React.Fragment>
                          );
                        })}
                        <td className="bg-slate-900 border-r border-slate-700 py-2.5 px-2 text-right font-mono tabular-nums text-sky-200">
                          {formatQty(cat.totalQtyBeli)}
                        </td>
                        <td className="bg-slate-900 py-2.5 px-2.5 text-right font-mono tabular-nums text-teal-300">
                          {formatRupiah(cat.totalBelanjaRp, false)}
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
      )}

      {/* SUBVIEW 2: Stock & Usage Recap (Right-hand Monitoring Columns) */}
      {subView === 'stock' && (
        <div className="space-y-6">
          {filteredCategories.length === 0 ? (
            <div className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl py-12 px-4 text-center">
              <p className="text-sm text-slate-500">
                Tidak ada data bahan yang cocok dengan filter saat ini.
              </p>
              <button
                type="button"
                onClick={openAddForm}
                className="mt-3 inline-flex items-center gap-1.5 min-h-[36px] px-4 py-1.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Item Baru
              </button>
            </div>
          ) : (
          filteredCategories.map((cat) => (
            <section
              key={cat.categoryId}
              className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl overflow-hidden"
            >
              <div className="px-4 py-3 bg-[#1e293b] text-white flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-xs font-bold tracking-wide uppercase">
                  {cat.title} — STOK &amp; PEMAKAIAN
                </h2>
                <div className="flex items-baseline gap-4 text-xs">
                  <span className="text-slate-300">
                    Belanja Bulan Ini:{' '}
                    <strong className="font-mono text-white tabular-nums">
                      {formatRupiah(cat.totalBelanjaRp)}
                    </strong>
                  </span>
                  <span className="text-slate-300">
                    Nilai Stok Akhir:{' '}
                    <strong className="font-mono text-teal-300 tabular-nums">
                      {formatRupiah(cat.totalNilaiStokAkhir)}
                    </strong>
                  </span>
                </div>
              </div>

              {/* Mobile Vertical Stock & Usage Cards */}
              {!mobileWideTable && (
                <div className="md:hidden divide-y divide-slate-200/80">
                  {cat.rows.map((row, idx) => {
                    const isBoros = row.selisih > 0;
                    const isHemat = row.selisih < 0;
                    return (
                      <div key={row.itemId} className="p-3.5 space-y-2.5 odd:bg-white even:bg-slate-50/75">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                                {idx + 1}.
                              </span>
                              <span className="text-xs font-semibold text-slate-900">
                                {row.name}
                              </span>
                              <span className="text-[11px] text-slate-500">
                                ({row.unit})
                              </span>
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-500 font-mono tabular-nums">
                              Rata-rata beli: {formatQty(row.avgBeliHarian)} · Pakai aktual:{' '}
                              {formatQty(row.pakaiAktual)}
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <div className="text-[10px] text-slate-500">Nilai Stok</div>
                            <div className="font-mono text-xs font-bold text-slate-900 tabular-nums">
                              {row.nilaiStokAkhir > 0
                                ? formatRupiah(row.nilaiStokAkhir)
                                : '—'}
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[10px] font-medium text-slate-500 mb-1">
                              Stok Awal
                            </label>
                            <input
                              type="text"
                              inputMode="decimal"
                              defaultValue={
                                row.stokAwal > 0 ? String(row.stokAwal) : ''
                              }
                              key={`m_${monthKey}_${row.itemId}_sa_${row.stokAwal}`}
                              onBlur={(e) => {
                                const raw = e.target.value.trim();
                                const val =
                                  raw === '' ? null : parseDecimalInput(raw);
                                onUpdateStockMeta(monthKey, row.itemId, {
                                  stokAwalOverride: val,
                                });
                              }}
                              placeholder="0"
                              className="w-full min-h-[38px] px-2 py-1 text-right font-mono text-xs tabular-nums bg-slate-50 border border-slate-200 rounded focus:border-teal-600 focus:bg-white outline-none"
                            />
                          </div>

                          <div>
                            <label className="block text-[10px] font-medium text-slate-500 mb-1">
                              Pakai Target
                            </label>
                            <input
                              type="text"
                              inputMode="decimal"
                              defaultValue={
                                row.pakaiTarget > 0 ? String(row.pakaiTarget) : ''
                              }
                              key={`m_${row.itemId}_pt_${row.pakaiTarget}`}
                              onBlur={(e) => {
                                const val = parseDecimalInput(e.target.value);
                                if (val !== row.pakaiTarget) {
                                  onUpdateStockMeta(monthKey, row.itemId, {
                                    pakaiTarget: val,
                                  });
                                }
                              }}
                              placeholder="0"
                              className="w-full min-h-[38px] px-2 py-1 text-right font-mono text-xs tabular-nums bg-slate-50 border border-slate-200 rounded focus:border-teal-600 focus:bg-white outline-none"
                            />
                          </div>

                          <div>
                            <label className="block text-[10px] font-medium text-slate-500 mb-1">
                              Stok Akhir
                            </label>
                            <input
                              type="text"
                              inputMode="decimal"
                              defaultValue={
                                row.stokAkhir > 0 ? String(row.stokAkhir) : ''
                              }
                              key={`m_${row.itemId}_sak_${row.stokAkhir}`}
                              onBlur={(e) => {
                                const raw = e.target.value.trim();
                                const val =
                                  raw === '' ? null : parseDecimalInput(raw);
                                onUpdateStockMeta(monthKey, row.itemId, {
                                  stokAkhirOverride: val,
                                });
                              }}
                              placeholder="0"
                              className="w-full min-h-[38px] px-2 py-1 text-right font-mono text-xs tabular-nums bg-slate-50 border border-slate-200 rounded focus:border-teal-600 focus:bg-white outline-none"
                            />
                          </div>

                          <div>
                            <label className="block text-[10px] font-medium text-slate-500 mb-1">
                              Harga (@ Rp)
                            </label>
                            <input
                              type="text"
                              inputMode="numeric"
                              defaultValue={
                                row.hargaSatuan > 0
                                  ? formatRupiah(row.hargaSatuan, false)
                                  : ''
                              }
                              key={`m_${row.itemId}_hg_${row.hargaSatuan}`}
                              onBlur={(e) => {
                                const raw = e.target.value.trim();
                                const val =
                                  raw === '' ? null : parseRupiahInput(raw);
                                onUpdateStockMeta(monthKey, row.itemId, {
                                  hargaOverride: val,
                                });
                              }}
                              placeholder="0"
                              className="w-full min-h-[38px] px-2 py-1 text-right font-mono text-xs tabular-nums bg-slate-50 border border-slate-200 rounded focus:border-teal-600 focus:bg-white outline-none"
                            />
                          </div>
                        </div>

                        <div className="flex items-center justify-between text-[11px] pt-1">
                          <span className="text-slate-500">
                            Selisih:{' '}
                            <strong
                              className={`font-mono tabular-nums ${
                                isBoros
                                  ? 'text-red-600'
                                  : isHemat
                                    ? 'text-emerald-700'
                                    : 'text-slate-500'
                              }`}
                            >
                              {row.pakaiTarget > 0
                                ? `${row.selisih > 0 ? '+' : ''}${formatQty(row.selisih)} ${
                                    isBoros ? 'boros' : isHemat ? 'hemat' : ''
                                  }`
                                : '—'}
                            </strong>
                          </span>

                          {row.isCustom && onRemoveItem && (
                            <button
                              type="button"
                              onClick={() => onRemoveItem(monthKey, row.itemId)}
                              className="text-red-600 hover:underline font-medium"
                            >
                              Hapus item
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  <div className="px-3.5 py-2.5 bg-slate-800 text-white flex items-center justify-between text-xs font-bold">
                    <span>TOTAL {cat.title}</span>
                    <span className="font-mono tabular-nums text-teal-300">
                      {formatRupiah(cat.totalNilaiStokAkhir)}
                    </span>
                  </div>
                </div>
              )}

              <div
                className={`${
                  mobileWideTable ? 'block' : 'hidden md:block'
                } overflow-x-auto`}
              >
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-300 bg-slate-100 text-slate-700 font-bold">
                      <th className="py-2.5 pl-4 pr-2 w-10 text-center">No</th>
                      <th className="py-2.5 px-3 min-w-[200px] text-left">
                        Nama Bahan
                      </th>
                      <th className="py-2.5 px-2 w-14 text-center">Sat</th>
                      <th className="py-2.5 px-2 w-24 text-right">
                        Stok Awal
                      </th>
                      <th className="py-2.5 px-2 w-24 text-right bg-sky-100/70 text-sky-900">
                        Rata-rata Beli
                      </th>
                      <th className="py-2.5 px-2 w-24 text-right bg-amber-100/60 text-amber-900">
                        Pakai Aktual
                      </th>
                      <th className="py-2.5 px-2 w-24 text-right">
                        Pakai Target
                      </th>
                      <th className="py-2.5 px-2 w-28 text-right">
                        Selisih
                      </th>
                      <th className="py-2.5 px-2 w-24 text-right bg-emerald-100/80 text-emerald-900">
                        Stok Akhir
                      </th>
                      <th className="py-2.5 px-2 w-28 text-right">
                        Harga (@)
                      </th>
                      <th className="py-2.5 pl-2 pr-4 w-32 text-right">
                        Nilai Stok Akhir
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/80">
                    {cat.rows.map((row, idx) => {
                      const isBoros = row.selisih > 0;
                      const isHemat = row.selisih < 0;
                      return (
                        <tr key={row.itemId} className="odd:bg-white even:bg-slate-50/85 hover:bg-sky-50/55 transition-colors">
                          <td className="py-1.5 pl-4 pr-2 text-center font-mono text-slate-500 tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="py-1.5 px-3 font-medium text-slate-800">
                            <div className="flex items-center justify-between gap-2">
                              <span>{row.name}</span>
                              {row.isCustom && onRemoveItem && (
                                <button
                                  type="button"
                                  onClick={() => onRemoveItem(monthKey, row.itemId)}
                                  title="Hapus item tambahan"
                                  aria-label={`Hapus ${row.name}`}
                                  className="p-1 text-slate-400 hover:text-red-600 rounded transition-colors shrink-0"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                          <td className="py-1.5 px-2 text-center text-slate-500">
                            {row.unit}
                          </td>
                          <td className="py-1 px-2">
                            <input
                              type="text"
                              inputMode="decimal"
                              defaultValue={
                                row.stokAwal > 0 ? String(row.stokAwal) : ''
                              }
                              key={`${monthKey}_${row.itemId}_sa_${row.stokAwal}`}
                              onBlur={(e) => {
                                const raw = e.target.value.trim();
                                const val =
                                  raw === '' ? null : parseDecimalInput(raw);
                                onUpdateStockMeta(monthKey, row.itemId, {
                                  stokAwalOverride: val,
                                });
                              }}
                              placeholder="0"
                              className="w-full px-2 py-1 text-right font-mono tabular-nums bg-white border border-slate-300 rounded focus:border-teal-600 outline-none"
                            />
                          </td>
                          <td
                            title={`Total beli bulan ini: ${formatQty(row.totalBeliQty)} ${row.unit}`}
                            className="py-1.5 px-2 text-right font-mono font-semibold tabular-nums text-sky-900"
                          >
                            {formatQty(row.avgBeliHarian)}
                          </td>
                          <td className="py-1.5 px-2 text-right font-mono tabular-nums text-amber-900">
                            {formatQty(row.pakaiAktual)}
                          </td>
                          <td className="py-1 px-2">
                            <input
                              type="text"
                              inputMode="decimal"
                              defaultValue={
                                row.pakaiTarget > 0
                                  ? String(row.pakaiTarget)
                                  : ''
                              }
                              key={`${row.itemId}_pt_${row.pakaiTarget}`}
                              onBlur={(e) => {
                                const val = parseDecimalInput(e.target.value);
                                if (val !== row.pakaiTarget) {
                                  onUpdateStockMeta(monthKey, row.itemId, {
                                    pakaiTarget: val,
                                  });
                                }
                              }}
                              placeholder="0"
                              className="w-full px-2 py-1 text-right font-mono tabular-nums bg-white border border-slate-300 rounded focus:border-teal-600 outline-none"
                            />
                          </td>
                          <td
                            className={`py-1.5 px-2 text-right font-mono tabular-nums font-medium ${
                              isBoros
                                ? 'text-red-600'
                                : isHemat
                                ? 'text-emerald-700'
                                : 'text-slate-400'
                            }`}
                          >
                            {row.pakaiTarget > 0
                              ? `${row.selisih > 0 ? '+' : ''}${formatQty(
                                  row.selisih
                                )} ${isBoros ? 'boros' : isHemat ? 'hemat' : ''}`
                              : '—'}
                          </td>
                          <td className="py-1 px-2">
                            <input
                              type="text"
                              inputMode="decimal"
                              defaultValue={
                                row.stokAkhir > 0 ? String(row.stokAkhir) : ''
                              }
                              key={`${row.itemId}_sak_${row.stokAkhir}`}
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
                                  ? `Otomatis dari Sisa harian terakhir (${row.stokAkhirFromDaily})`
                                  : 'Isi stok akhir'
                              }
                              className="w-full px-2 py-1 text-right font-mono tabular-nums bg-white border border-emerald-400/80 rounded focus:border-teal-600 outline-none"
                            />
                          </td>
                          <td className="py-1 px-2">
                            <input
                              type="text"
                              inputMode="numeric"
                              defaultValue={
                                row.hargaSatuan > 0
                                  ? formatRupiah(row.hargaSatuan, false)
                                  : ''
                              }
                              key={`${row.itemId}_hg_${row.hargaSatuan}`}
                              onBlur={(e) => {
                                const raw = e.target.value.trim();
                                const val =
                                  raw === '' ? null : parseRupiahInput(raw);
                                onUpdateStockMeta(monthKey, row.itemId, {
                                  hargaOverride: val,
                                });
                              }}
                              placeholder="0"
                              className="w-full px-2 py-1 text-right font-mono tabular-nums bg-white border border-slate-300 rounded focus:border-teal-600 outline-none"
                            />
                          </td>
                          <td className="py-1.5 pl-2 pr-4 text-right font-mono font-semibold tabular-nums text-slate-900">
                            {row.nilaiStokAkhir > 0
                              ? formatRupiah(row.nilaiStokAkhir, false)
                              : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-800 font-bold text-white">
                      <td colSpan={4} className="py-2.5 px-4 text-right">
                        TOTAL {cat.title}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums text-sky-200">
                        {formatQty(cat.totalQtyBeli)}
                      </td>
                      <td colSpan={5} className="py-2.5 px-2 text-right text-slate-300 font-normal">
                        Total Nilai Stok Akhir:
                      </td>
                      <td className="py-2.5 pl-2 pr-4 text-right font-mono tabular-nums text-emerald-300">
                        {formatRupiah(cat.totalNilaiStokAkhir)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </section>
          ))
          )}
        </div>
      )}

      {/* SUBVIEW 3: Category & Cost Group Summary */}
      {subView === 'summary' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-7 bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 bg-[#1e293b] text-white">
              <h2 className="text-sm font-bold tracking-wide">
                Rekapitulasi Per Kategori ({formatMonthLabel(monthKey)})
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-300 text-xs font-bold text-slate-700">
                    <th className="py-2.5 pl-4 sm:pl-5 pr-2 text-left">Kategori</th>
                    <th className="py-2.5 px-2 sm:px-3 text-right">Total Belanja</th>
                    <th className="py-2.5 pl-2 pr-4 sm:pr-5 text-right">Nilai Stok</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80">
                  {report.categories.map((cat) => (
                    <tr key={cat.categoryId} className="odd:bg-white even:bg-slate-50/85 hover:bg-sky-50/55 transition-colors">
                      <td className="py-2.5 pl-4 sm:pl-5 pr-2 font-medium text-slate-800">
                        {cat.title}
                      </td>
                      <td className="py-2.5 px-2 sm:px-3 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                        {formatRupiah(cat.totalBelanjaRp)}
                      </td>
                      <td className="py-2.5 pl-2 pr-4 sm:pr-5 text-right font-mono tabular-nums text-emerald-700 font-medium whitespace-nowrap">
                        {formatRupiah(cat.totalNilaiStokAkhir)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-slate-800 font-bold text-white">
                  <tr>
                    <td className="py-3 pl-4 sm:pl-5 pr-2">TOTAL</td>
                    <td className="py-3 px-2 sm:px-3 text-right font-mono tabular-nums text-teal-300 whitespace-nowrap">
                      {formatRupiah(report.grandTotalBelanjaRp)}
                    </td>
                    <td className="py-3 pl-2 pr-4 sm:pr-5 text-right font-mono tabular-nums text-emerald-300 whitespace-nowrap">
                      {formatRupiah(report.grandTotalStokAkhirRp)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </section>

          <section className="lg:col-span-5 bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 bg-[#1e293b] text-white">
              <h2 className="text-sm font-bold tracking-wide">
                Kelompok Biaya Operasional
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-300 text-xs font-bold text-slate-700">
                  <th className="py-2.5 pl-5 pr-2 text-left">Kelompok Biaya</th>
                  <th className="py-2.5 px-3 text-right">Belanja</th>
                  <th className="py-2.5 pl-3 pr-5 text-right">Stok Akhir</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80">
                <tr className="odd:bg-white even:bg-slate-50/85 hover:bg-sky-50/55 transition-colors">
                  <td className="py-3 pl-5 pr-2 font-medium text-slate-800">
                    Biaya Bahan Baku I
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900">
                    {formatRupiah(report.costGroupsBelanja.bahan_baku_1)}
                  </td>
                  <td className="py-3 pl-3 pr-5 text-right font-mono tabular-nums text-emerald-700">
                    {formatRupiah(report.costGroupsStokAkhir.bahan_baku_1)}
                  </td>
                </tr>
                <tr className="odd:bg-white even:bg-slate-50/85 hover:bg-sky-50/55 transition-colors">
                  <td className="py-3 pl-5 pr-2 font-medium text-slate-800">
                    Biaya Bahan Baku II (Biang)
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900">
                    {formatRupiah(report.costGroupsBelanja.bahan_baku_2)}
                  </td>
                  <td className="py-3 pl-3 pr-5 text-right font-mono tabular-nums text-emerald-700">
                    {formatRupiah(report.costGroupsStokAkhir.bahan_baku_2)}
                  </td>
                </tr>
                <tr className="odd:bg-white even:bg-slate-50/85 hover:bg-sky-50/55 transition-colors">
                  <td className="py-3 pl-5 pr-2 font-medium text-slate-800">
                    Biaya Gas & Arang
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900">
                    {formatRupiah(report.costGroupsBelanja.gas_arang)}
                  </td>
                  <td className="py-3 pl-3 pr-5 text-right font-mono tabular-nums text-emerald-700">
                    {formatRupiah(report.costGroupsStokAkhir.gas_arang)}
                  </td>
                </tr>
                <tr className="odd:bg-white even:bg-slate-50/85 hover:bg-sky-50/55 transition-colors">
                  <td className="py-3 pl-5 pr-2 font-medium text-slate-800">
                    Biaya Supplies
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900">
                    {formatRupiah(report.costGroupsBelanja.supplies)}
                  </td>
                  <td className="py-3 pl-3 pr-5 text-right font-mono tabular-nums text-emerald-700">
                    {formatRupiah(report.costGroupsStokAkhir.supplies)}
                  </td>
                </tr>
                {report.costGroupsBelanja.lainnya > 0 && (
                  <tr className="odd:bg-white even:bg-slate-50/85 hover:bg-sky-50/55 transition-colors">
                    <td className="py-3 pl-5 pr-2 font-medium text-slate-800">
                      Karyawan & Lain-Lain
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900">
                      {formatRupiah(report.costGroupsBelanja.lainnya)}
                    </td>
                    <td className="py-3 pl-3 pr-5 text-right font-mono tabular-nums text-emerald-700">
                      {formatRupiah(report.costGroupsStokAkhir.lainnya)}
                    </td>
                  </tr>
                )}
              </tbody>
              <tfoot className="bg-slate-800 font-bold text-white">
                <tr>
                  <td className="py-3 pl-5 pr-2">Total</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-teal-300">
                    {formatRupiah(report.grandTotalBelanjaRp)}
                  </td>
                  <td className="py-3 pl-3 pr-5 text-right font-mono tabular-nums text-emerald-300">
                    {formatRupiah(report.grandTotalStokAkhirRp)}
                  </td>
                </tr>
              </tfoot>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
