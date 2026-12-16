import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, Download, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { CATEGORIES, formatMonthLabel } from '../data/catalog';
import { createDefaultKaryawanAndRusakData } from '../data/karyawanCatalog';
import {
  CostGroup,
  DailyShoppingSheet,
  DamagedMaterialRow,
  KaryawanAndRusakMonthData,
  KaryawanBumbuRow,
  MenuOrPraktekRow,
  MonthlyStockStore,
} from '../types';
import { ExcelCell, exportRowsToExcel } from '../utils/excel';
import {
  formatQty,
  formatRupiah,
  parseDecimalInput,
  parseRupiahInput,
} from '../utils/format';
import { buildMonthlyReport } from '../utils/monthly';

type SectionFilter = 'all' | 'tunjangan' | 'psdm' | 'rusak';

interface BahanBakuRusakKaryawanProps {
  monthKey: string;
  onChangeMonth: (monthKey: string) => void;
  sheets: DailyShoppingSheet[];
  monthlyStockStore: MonthlyStockStore;
  monthData: KaryawanAndRusakMonthData;
  onUpdateMonthData: (
    monthKey: string,
    updater: (prev: KaryawanAndRusakMonthData) => KaryawanAndRusakMonthData
  ) => void;
}

interface DecimalCellInputProps {
  value: number;
  onCommit: (next: number) => void;
  placeholder?: string;
  className?: string;
  ariaLabel?: string;
}

const DecimalCellInput: React.FC<DecimalCellInputProps> = ({
  value,
  onCommit,
  placeholder = '0',
  className = '',
  ariaLabel,
}) => {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(value === 0 ? '' : formatQty(value));

  useEffect(() => {
    if (!focused) {
      setDraft(value === 0 ? '' : formatQty(value));
    }
  }, [value, focused]);

  return (
    <input
      type="text"
      inputMode="decimal"
      aria-label={ariaLabel}
      value={focused ? draft : value === 0 ? '' : formatQty(value)}
      placeholder={placeholder}
      onFocus={(e) => {
        setFocused(true);
        setDraft(value === 0 ? '' : String(value).replace('.', ','));
        e.currentTarget.select();
      }}
      onChange={(e) => {
        const raw = e.target.value;
        setDraft(raw);
        onCommit(parseDecimalInput(raw));
      }}
      onBlur={() => {
        setFocused(false);
        const parsed = parseDecimalInput(draft);
        onCommit(parsed);
        setDraft(parsed === 0 ? '' : formatQty(parsed));
      }}
      className={className}
    />
  );
};

function resolveItemPriceMap(
  monthKey: string,
  sheets: DailyShoppingSheet[],
  monthlyStockStore: MonthlyStockStore
) {
  const report = buildMonthlyReport(monthKey, sheets, monthlyStockStore);
  const priceByItemId = new Map<string, number>();
  const catalogOptions: Array<{
    itemId: string;
    name: string;
    unit: string;
    costGroup: CostGroup;
    categoryTitle: string;
    price: number;
  }> = [];

  for (const cat of report.categories) {
    for (const row of cat.rows) {
      priceByItemId.set(row.itemId, row.hargaSatuan);
      catalogOptions.push({
        itemId: row.itemId,
        name: row.name,
        unit: row.unit,
        costGroup: cat.costGroup,
        categoryTitle: cat.title,
        price: row.hargaSatuan,
      });
    }
  }

  return { report, priceByItemId, catalogOptions };
}

export interface ComputedKaryawanRusakSummary {
  hargaBeras: number;
  hargaGula: number;
  hargaTehPoci: number;
  hargaTehGopek: number;
  totalKaryawan: number;
  berasMess: number;
  berasLuarMess: number;
  gulaMess: number;
  gulaLuarMess: number;
  tehPociTotal: number;
  tehGopekTotal: number;
  asumsiSubtotal: number;
  bumbuRowsComputed: Array<
    KaryawanBumbuRow & {
      effectivePrice: number;
      fromMonthly: boolean;
      jumlah: number;
    }
  >;
  bumbuTotal: number;
  bumbuBahanBaku1: number;
  bumbuBahanBaku2: number;
  jurnalTunjanganMakan: number;
  jurnalTunjanganBB1: number;
  jurnalTunjanganBB2: number;
  testFoodTotal: number;
  praktekTotal: number;
  jurnalPsdm: number;
  rusakTotal: number;
  rusakByCostGroup: Record<CostGroup, number>;
  grandTotalNonPenjualan: number;
}

export function computeKaryawanRusakSummary(
  monthKey: string,
  sheets: DailyShoppingSheet[],
  monthlyStockStore: MonthlyStockStore,
  data: KaryawanAndRusakMonthData
): ComputedKaryawanRusakSummary {
  const { priceByItemId, catalogOptions } = resolveItemPriceMap(
    monthKey,
    sheets,
    monthlyStockStore
  );

  const catalogById = new Map(catalogOptions.map((o) => [o.itemId, o]));

  const monthlyBeras = priceByItemId.get('gudang_2') ?? 0;
  const monthlyGula = priceByItemId.get('gudang_4') ?? 0;
  const monthlyTehPoci = priceByItemId.get('gudang_25') ?? 0;
  const monthlyTehGopek = priceByItemId.get('gudang_24') ?? 0;

  const hargaBeras =
    data.berasPriceOverride !== null && data.berasPriceOverride !== undefined
      ? data.berasPriceOverride
      : monthlyBeras > 0
      ? monthlyBeras
      : 17100;

  const hargaGula =
    data.gulaPriceOverride !== null && data.gulaPriceOverride !== undefined
      ? data.gulaPriceOverride
      : monthlyGula > 0
      ? monthlyGula
      : 17600;

  const hargaTehPoci =
    data.tehPociPriceOverride !== null && data.tehPociPriceOverride !== undefined
      ? data.tehPociPriceOverride
      : monthlyTehPoci > 0
      ? monthlyTehPoci
      : 3250;

  const hargaTehGopek =
    data.tehGopekPriceOverride !== null && data.tehGopekPriceOverride !== undefined
      ? data.tehGopekPriceOverride
      : monthlyTehGopek > 0
      ? monthlyTehGopek
      : 3100;

  const totalKaryawan = data.karyawanMess + data.karyawanLuarMess;

  const berasMess = Math.round(
    data.karyawanMess * (1 / 10) * 3 * data.hariMess * hargaBeras
  );
  const berasLuarMess = Math.round(
    data.karyawanLuarMess * (1 / 10) * 3 * data.hariLuarMess * hargaBeras
  );

  const gulaMess = Math.round(
    data.karyawanMess * (1 / 20) * 3 * data.hariMess * hargaGula
  );
  const gulaLuarMess = Math.round(
    data.karyawanLuarMess * (1 / 20) * 3 * data.hariLuarMess * hargaGula
  );

  const tehPociTotal = Math.round(data.hariMess * hargaTehPoci);
  const tehGopekTotal = Math.round(data.hariMess * hargaTehGopek);

  const asumsiSubtotal =
    berasMess +
    berasLuarMess +
    gulaMess +
    gulaLuarMess +
    tehPociTotal +
    tehGopekTotal;

  let bumbuTotal = 0;
  let bumbuBahanBaku1 = 0;
  let bumbuBahanBaku2 = 0;

  const bumbuRowsComputed = data.bumbuRows.map((row) => {
    const monthlyPrice = row.linkedItemId
      ? priceByItemId.get(row.linkedItemId) ?? 0
      : 0;
    const hasManual =
      row.priceOverride !== null && row.priceOverride !== undefined;
    const effectivePrice = hasManual
      ? row.priceOverride!
      : monthlyPrice > 0
      ? monthlyPrice
      : row.defaultPrice;
    const fromMonthly = !hasManual && monthlyPrice > 0;
    const jumlah = Math.round(row.qty * effectivePrice);

    bumbuTotal += jumlah;
    if (row.costGroup === 'bahan_baku_2') {
      bumbuBahanBaku2 += jumlah;
    } else {
      bumbuBahanBaku1 += jumlah;
    }

    return {
      ...row,
      effectivePrice,
      fromMonthly,
      jumlah,
    };
  });

  const jurnalTunjanganBB1 = asumsiSubtotal + bumbuBahanBaku1;
  const jurnalTunjanganBB2 = bumbuBahanBaku2;
  const jurnalTunjanganMakan = jurnalTunjanganBB1 + jurnalTunjanganBB2;

  const testFoodTotal = data.testFoodRows.reduce(
    (acc, r) => acc + Math.round(r.qty * r.price),
    0
  );
  const praktekTotal = data.praktekRows.reduce(
    (acc, r) => acc + Math.round(r.qty * r.price),
    0
  );
  const jurnalPsdm = testFoodTotal + praktekTotal;

  const rusakByCostGroup: Record<CostGroup, number> = {
    bahan_baku_1: 0,
    bahan_baku_2: 0,
    gas_arang: 0,
    supplies: 0,
    lainnya: 0,
  };

  let rusakTotal = 0;
  for (const row of data.rusakRows) {
    const jml = Math.round(row.qty * row.price);
    rusakTotal += jml;
    const linked = row.linkedItemId ? catalogById.get(row.linkedItemId) : undefined;
    const cg: CostGroup = linked ? linked.costGroup : 'bahan_baku_1';
    rusakByCostGroup[cg] += jml;
  }

  const grandTotalNonPenjualan = jurnalTunjanganMakan + jurnalPsdm + rusakTotal;

  return {
    hargaBeras,
    hargaGula,
    hargaTehPoci,
    hargaTehGopek,
    totalKaryawan,
    berasMess,
    berasLuarMess,
    gulaMess,
    gulaLuarMess,
    tehPociTotal,
    tehGopekTotal,
    asumsiSubtotal,
    bumbuRowsComputed,
    bumbuTotal,
    bumbuBahanBaku1,
    bumbuBahanBaku2,
    jurnalTunjanganMakan,
    jurnalTunjanganBB1,
    jurnalTunjanganBB2,
    testFoodTotal,
    praktekTotal,
    jurnalPsdm,
    rusakTotal,
    rusakByCostGroup,
    grandTotalNonPenjualan,
  };
}

export function exportKaryawanRusakToExcel(
  monthKey: string,
  sheets: DailyShoppingSheet[],
  monthlyStockStore: MonthlyStockStore,
  data: KaryawanAndRusakMonthData
): void {
  const summary = computeKaryawanRusakSummary(
    monthKey,
    sheets,
    monthlyStockStore,
    data
  );

  const rows: ExcelCell[][] = [
    ['BAHAN BAKU RUSAK & PEMAKAIAN KARYAWAN — PENYETAN 234'],
    ['Bulan', monthKey],
    [],
    ['ASUMSI PEMAKAIAN BAHAN BAKU OLEH KARYAWAN'],
    ['Karyawan Mes + Staff', data.karyawanMess],
    ['Karyawan Luar Mess', data.karyawanLuarMess],
    ['Total Karyawan', summary.totalKaryawan],
    ['Hari Mess', data.hariMess],
    ['Hari Luar Mess', data.hariLuarMess],
    ['Beras Mess', summary.berasMess],
    ['Beras Luar Mess', summary.berasLuarMess],
    ['Gula Mess', summary.gulaMess],
    ['Gula Luar Mess', summary.gulaLuarMess],
    ['Teh Poci', summary.tehPociTotal],
    ['Teh Gopek', summary.tehGopekTotal],
    ['Subtotal Asumsi Karyawan', summary.asumsiSubtotal],
    [],
    ['BUMBU & BAHAN BAKU KARYAWAN'],
    ['NO', 'BAHAN BAKU', 'SAT', 'QTY', 'HARGA', 'JUMLAH', 'KELOMPOK'],
    ...summary.bumbuRowsComputed.map((r, i) => [
      i + 1,
      r.name,
      r.unit,
      r.qty,
      r.effectivePrice,
      r.jumlah,
      r.costGroup === 'bahan_baku_2' ? 'Bahan Baku 2' : 'Bahan Baku 1',
    ]),
    [null, 'TOTAL BUMBU KARYAWAN', null, null, null, summary.bumbuTotal],
    [null, 'JURNAL By Tunjangan Makan', null, null, null, summary.jurnalTunjanganMakan],
    [null, 'By Bahan Baku 1', null, null, null, summary.jurnalTunjanganBB1],
    [null, 'By Bahan Baku 2', null, null, null, summary.jurnalTunjanganBB2],
    [],
    ['TEST FOOD / TRAINER / KORWIL / DRIVER SOLO'],
    ['NO', 'BAHAN BAKU', 'SAT', 'QTY', 'HARGA', 'JUMLAH'],
    ...data.testFoodRows.map((r, i) => [
      i + 1,
      r.name,
      r.unit,
      r.qty,
      r.price,
      Math.round(r.qty * r.price),
    ]),
    [null, 'TOTAL TEST FOOD', null, null, null, summary.testFoodTotal],
    [],
    ['PRAKTEK'],
    ['NO', 'BAHAN BAKU', 'SAT', 'QTY', 'HARGA', 'JUMLAH'],
    ...data.praktekRows.map((r, i) => [
      i + 1,
      r.name,
      r.unit,
      r.qty,
      r.price,
      Math.round(r.qty * r.price),
    ]),
    [null, 'TOTAL PRAKTEK', null, null, null, summary.praktekTotal],
    [null, 'JURNAL By Psdm (Bahan Baku 1)', null, null, null, summary.jurnalPsdm],
    [],
    ['BAHAN BAKU RUSAK / SPOILAGE'],
    ['NO', 'BAHAN BAKU', 'SAT', 'QTY', 'HARGA', 'JUMLAH', 'KETERANGAN'],
    ...data.rusakRows.map((r, i) => [
      i + 1,
      r.name,
      r.unit,
      r.qty,
      r.price,
      Math.round(r.qty * r.price),
      r.note,
    ]),
    [null, 'TOTAL BAHAN BAKU RUSAK', null, null, null, summary.rusakTotal],
    [],
    ['TOTAL BEBAN NON-PENJUALAN', summary.grandTotalNonPenjualan],
  ];

  exportRowsToExcel(
    `bahan-baku-rusak-karyawan-penyetan-234-${monthKey}.xlsx`,
    [{ name: 'Rusak & Karyawan', rows }]
  );
}

export const BahanBakuRusakKaryawan: React.FC<BahanBakuRusakKaryawanProps> = ({
  monthKey,
  onChangeMonth,
  sheets,
  monthlyStockStore,
  monthData,
  onUpdateMonthData,
}) => {
  const [sectionFilter, setSectionFilter] = useState<SectionFilter>('all');
  const [confirmReset, setConfirmReset] = useState(false);

  const { catalogOptions, priceByItemId } = useMemo(
    () => resolveItemPriceMap(monthKey, sheets, monthlyStockStore),
    [monthKey, sheets, monthlyStockStore]
  );

  const summary = useMemo(
    () =>
      computeKaryawanRusakSummary(
        monthKey,
        sheets,
        monthlyStockStore,
        monthData
      ),
    [monthKey, sheets, monthlyStockStore, monthData]
  );

  const updateBumbuRow = (
    rowId: string,
    patch: Partial<KaryawanBumbuRow>
  ) => {
    onUpdateMonthData(monthKey, (prev) => ({
      ...prev,
      bumbuRows: prev.bumbuRows.map((r) =>
        r.id === rowId ? { ...r, ...patch } : r
      ),
    }));
  };

  const updateTestFoodRow = (
    rowId: string,
    patch: Partial<MenuOrPraktekRow>
  ) => {
    onUpdateMonthData(monthKey, (prev) => ({
      ...prev,
      testFoodRows: prev.testFoodRows.map((r) =>
        r.id === rowId ? { ...r, ...patch } : r
      ),
    }));
  };

  const addTestFoodRow = () => {
    onUpdateMonthData(monthKey, (prev) => ({
      ...prev,
      testFoodRows: [
        ...prev.testFoodRows,
        {
          id: `tf_custom_${Date.now()}`,
          name: '',
          unit: 'Porsi',
          qty: 0,
          price: 0,
        },
      ],
    }));
  };

  const updatePraktekRow = (
    rowId: string,
    patch: Partial<MenuOrPraktekRow>
  ) => {
    onUpdateMonthData(monthKey, (prev) => ({
      ...prev,
      praktekRows: prev.praktekRows.map((r) =>
        r.id === rowId ? { ...r, ...patch } : r
      ),
    }));
  };

  const addPraktekRow = () => {
    onUpdateMonthData(monthKey, (prev) => ({
      ...prev,
      praktekRows: [
        ...prev.praktekRows,
        {
          id: `pk_custom_${Date.now()}`,
          name: '',
          unit: 'Pket',
          qty: 0,
          price: 0,
        },
      ],
    }));
  };

  const updateRusakRow = (
    rowId: string,
    patch: Partial<DamagedMaterialRow>
  ) => {
    onUpdateMonthData(monthKey, (prev) => ({
      ...prev,
      rusakRows: prev.rusakRows.map((r) =>
        r.id === rowId ? { ...r, ...patch } : r
      ),
    }));
  };

  const addRusakRow = () => {
    onUpdateMonthData(monthKey, (prev) => ({
      ...prev,
      rusakRows: [
        ...prev.rusakRows,
        {
          id: `rk_${Date.now()}`,
          name: '',
          unit: 'Kg',
          qty: 0,
          price: 0,
          note: '',
        },
      ],
    }));
  };

  const removeRusakRow = (rowId: string) => {
    onUpdateMonthData(monthKey, (prev) => ({
      ...prev,
      rusakRows:
        prev.rusakRows.length > 1
          ? prev.rusakRows.filter((r) => r.id !== rowId)
          : [{ id: `rk_${Date.now()}`, name: '', unit: 'Kg', qty: 0, price: 0, note: '' }],
    }));
  };

  const handleResetMonth = () => {
    onUpdateMonthData(monthKey, () => createDefaultKaryawanAndRusakData(monthKey));
    setConfirmReset(false);
  };

  const showTunjangan = sectionFilter === 'all' || sectionFilter === 'tunjangan';
  const showPsdm = sectionFilter === 'all' || sectionFilter === 'psdm';
  const showRusak = sectionFilter === 'all' || sectionFilter === 'rusak';

  return (
    <div className="space-y-5">
      {/* Header Toolbar */}
      <section className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <h1 className="text-base font-bold text-slate-900">
              Bahan Baku Rusak &amp; Pemakaian Karyawan
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {formatMonthLabel(monthKey)} · Harga bahan pokok otomatis mengikuti
              rata-rata/harga satuan terakhir Monitoring Bulanan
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
              aria-label="Pilih bulan rusak dan karyawan"
              className="min-h-[36px] px-3 py-1.5 text-xs font-semibold text-slate-900 bg-white border border-slate-300 rounded-lg focus:border-teal-600 outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1 p-1 bg-slate-200/80 rounded-lg overflow-x-auto">
            {(
              [
                { id: 'all', label: 'Semua' },
                { id: 'tunjangan', label: 'Tunjangan Makan' },
                { id: 'psdm', label: 'Test Food & Praktek' },
                { id: 'rusak', label: 'Bahan Rusak' },
              ] as Array<{ id: SectionFilter; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSectionFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  sectionFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {confirmReset ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleResetMonth}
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
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-medium text-slate-700 hover:text-red-700 bg-white hover:bg-red-50/60 border border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Bulan Ini
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              exportKaryawanRusakToExcel(
                monthKey,
                sheets,
                monthlyStockStore,
                monthData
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
        <div className="bg-white border border-slate-300/80 border-t-2 border-t-teal-600 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">
            By Tunjangan Makan
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
            {formatRupiah(summary.jurnalTunjanganMakan)}
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            BB 1: {formatRupiah(summary.jurnalTunjanganBB1)} · BB 2:{' '}
            {formatRupiah(summary.jurnalTunjanganBB2)}
          </div>
        </div>

        <div className="bg-white border border-slate-300/80 border-t-2 border-t-indigo-600 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">
            By Psdm (Test Food &amp; Praktek)
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-indigo-900 tabular-nums">
            {formatRupiah(summary.jurnalPsdm)}
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            Test Food: {formatRupiah(summary.testFoodTotal)} · Praktek:{' '}
            {formatRupiah(summary.praktekTotal)}
          </div>
        </div>

        <div className="bg-white border border-slate-300/80 border-t-2 border-t-rose-600 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">
            Bahan Baku Rusak
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-rose-600 tabular-nums">
            {formatRupiah(summary.rusakTotal)}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {monthData.rusakRows.filter((r) => r.qty > 0 || r.name.trim()).length}{' '}
            baris catatan kerusakan
          </div>
        </div>

        <div className="bg-white border border-slate-300/80 border-t-2 border-t-emerald-600 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">
            Total Beban Non-Penjualan
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-emerald-700 tabular-nums">
            {formatRupiah(summary.grandTotalNonPenjualan)}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {summary.totalKaryawan} karyawan ({monthData.karyawanMess} mes +{' '}
            {monthData.karyawanLuarMess} luar mes)
          </div>
        </div>
      </section>

      {/* SECTION 1: ASUMSI & BUMBU KARYAWAN */}
      {showTunjangan && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Asumsi Pemakaian Bahan Baku Oleh Karyawan */}
          <section className="xl:col-span-5 bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl overflow-hidden">
            <div className="px-4 py-3 bg-[#1e293b] text-white flex items-center justify-between gap-2">
              <h2 className="text-xs font-bold tracking-wide uppercase">
                Asumsi Pemakaian Bahan Baku Oleh Karyawan
              </h2>
              <span className="font-mono text-xs font-semibold text-teal-300 tabular-nums">
                {summary.totalKaryawan} Org
              </span>
            </div>

            <div className="p-4 space-y-4">
              {/* Headcount & Day Parameters */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Karyawan Mes + Staff
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={monthData.karyawanMess || ''}
                    placeholder="0"
                    onChange={(e) =>
                      onUpdateMonthData(monthKey, (prev) => ({
                        ...prev,
                        karyawanMess: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="w-full min-h-[36px] px-3 py-1.5 font-mono text-sm font-semibold text-right tabular-nums bg-slate-50 border border-slate-200 rounded-lg focus:border-teal-600 focus:bg-white outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Karyawan Luar Mess
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={monthData.karyawanLuarMess || ''}
                    placeholder="0"
                    onChange={(e) =>
                      onUpdateMonthData(monthKey, (prev) => ({
                        ...prev,
                        karyawanLuarMess: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="w-full min-h-[36px] px-3 py-1.5 font-mono text-sm font-semibold text-right tabular-nums bg-slate-50 border border-slate-200 rounded-lg focus:border-teal-600 focus:bg-white outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Hari Mes (dlm bulan)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={31}
                    value={monthData.hariMess || ''}
                    onChange={(e) =>
                      onUpdateMonthData(monthKey, (prev) => ({
                        ...prev,
                        hariMess: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="w-full min-h-[36px] px-3 py-1.5 font-mono text-sm font-semibold text-right tabular-nums bg-slate-50 border border-slate-200 rounded-lg focus:border-teal-600 focus:bg-white outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Hari Luar Mess
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={31}
                    value={monthData.hariLuarMess || ''}
                    onChange={(e) =>
                      onUpdateMonthData(monthKey, (prev) => ({
                        ...prev,
                        hariLuarMess: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="w-full min-h-[36px] px-3 py-1.5 font-mono text-sm font-semibold text-right tabular-nums bg-slate-50 border border-slate-200 rounded-lg focus:border-teal-600 focus:bg-white outline-none"
                  />
                </div>
              </div>

              {/* Calculation Rows */}
              <div className="border border-slate-200 rounded-lg divide-y divide-slate-200 text-xs">
                {/* Beras */}
                <div className="p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-800">- Beras</span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] text-slate-500">Harga/Kg:</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={
                          summary.hargaBeras === 0
                            ? ''
                            : formatQty(summary.hargaBeras)
                        }
                        onChange={(e) => {
                          const v = parseRupiahInput(e.target.value);
                          onUpdateMonthData(monthKey, (prev) => ({
                            ...prev,
                            berasPriceOverride: v,
                          }));
                        }}
                        className="w-24 px-2 py-1 font-mono text-xs text-right tabular-nums bg-slate-50 border border-slate-200 rounded focus:border-teal-600 focus:bg-white outline-none"
                      />
                      {monthData.berasPriceOverride !== null &&
                        monthData.berasPriceOverride !== undefined && (
                          <button
                            type="button"
                            title="Kembalikan ke harga bulanan otomatis"
                            onClick={() =>
                              onUpdateMonthData(monthKey, (prev) => ({
                                ...prev,
                                berasPriceOverride: null,
                              }))
                            }
                            className="text-slate-400 hover:text-teal-700"
                          >
                            <RotateCcw className="w-3 h-3" />
                          </button>
                        )}
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-slate-600">
                    <span className="font-mono text-[11px]">
                      Mess {monthData.karyawanMess} × 1/10 × 3 × {monthData.hariMess}{' '}
                      × {formatQty(summary.hargaBeras)}
                    </span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {formatRupiah(summary.berasMess)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600">
                    <span className="font-mono text-[11px]">
                      Luar Mess {monthData.karyawanLuarMess} × 1/10 × 3 ×{' '}
                      {monthData.hariLuarMess} × {formatQty(summary.hargaBeras)}
                    </span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {formatRupiah(summary.berasLuarMess)}
                    </span>
                  </div>
                </div>

                {/* Gula */}
                <div className="p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-800">- Gula</span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] text-slate-500">Harga/Kg:</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={
                          summary.hargaGula === 0
                            ? ''
                            : formatQty(summary.hargaGula)
                        }
                        onChange={(e) => {
                          const v = parseRupiahInput(e.target.value);
                          onUpdateMonthData(monthKey, (prev) => ({
                            ...prev,
                            gulaPriceOverride: v,
                          }));
                        }}
                        className="w-24 px-2 py-1 font-mono text-xs text-right tabular-nums bg-slate-50 border border-slate-200 rounded focus:border-teal-600 focus:bg-white outline-none"
                      />
                      {monthData.gulaPriceOverride !== null &&
                        monthData.gulaPriceOverride !== undefined && (
                          <button
                            type="button"
                            title="Kembalikan ke harga bulanan otomatis"
                            onClick={() =>
                              onUpdateMonthData(monthKey, (prev) => ({
                                ...prev,
                                gulaPriceOverride: null,
                              }))
                            }
                            className="text-slate-400 hover:text-teal-700"
                          >
                            <RotateCcw className="w-3 h-3" />
                          </button>
                        )}
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-slate-600">
                    <span className="font-mono text-[11px]">
                      Mess {monthData.karyawanMess} × 1/20 × 3 × {monthData.hariMess}{' '}
                      × {formatQty(summary.hargaGula)}
                    </span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {formatRupiah(summary.gulaMess)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600">
                    <span className="font-mono text-[11px]">
                      Luar Mess {monthData.karyawanLuarMess} × 1/20 × 3 ×{' '}
                      {monthData.hariLuarMess} × {formatQty(summary.hargaGula)}
                    </span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {formatRupiah(summary.gulaLuarMess)}
                    </span>
                  </div>
                </div>

                {/* Teh */}
                <div className="p-3 space-y-2">
                  <div className="font-bold text-slate-800">- Teh</div>
                  <div className="flex items-center justify-between gap-2 text-slate-600">
                    <div className="flex items-center gap-1.5">
                      <span>Teh Poci {monthData.hariMess} ×</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={
                          summary.hargaTehPoci === 0
                            ? ''
                            : formatQty(summary.hargaTehPoci)
                        }
                        onChange={(e) => {
                          const v = parseRupiahInput(e.target.value);
                          onUpdateMonthData(monthKey, (prev) => ({
                            ...prev,
                            tehPociPriceOverride: v,
                          }));
                        }}
                        className="w-20 px-2 py-0.5 font-mono text-xs text-right tabular-nums bg-slate-50 border border-slate-200 rounded focus:border-teal-600 focus:bg-white outline-none"
                      />
                    </div>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {formatRupiah(summary.tehPociTotal)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-slate-600">
                    <div className="flex items-center gap-1.5">
                      <span>Teh Gopek {monthData.hariMess} ×</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={
                          summary.hargaTehGopek === 0
                            ? ''
                            : formatQty(summary.hargaTehGopek)
                        }
                        onChange={(e) => {
                          const v = parseRupiahInput(e.target.value);
                          onUpdateMonthData(monthKey, (prev) => ({
                            ...prev,
                            tehGopekPriceOverride: v,
                          }));
                        }}
                        className="w-20 px-2 py-0.5 font-mono text-xs text-right tabular-nums bg-slate-50 border border-slate-200 rounded focus:border-teal-600 focus:bg-white outline-none"
                      />
                    </div>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {formatRupiah(summary.tehGopekTotal)}
                    </span>
                  </div>
                </div>

                {/* Subtotal Asumsi */}
                <div className="p-3 bg-slate-800 text-white flex items-center justify-between">
                  <span className="font-bold">
                    Subtotal Beras, Gula &amp; Teh
                  </span>
                  <span className="font-mono text-sm font-bold text-emerald-300 tabular-nums">
                    {formatRupiah(summary.asumsiSubtotal)}
                  </span>
                </div>
              </div>

              {/* JURNAL By Tunjangan Makan */}
              <div className="rounded-xl border border-slate-300/80 border-t-2 border-t-teal-600 bg-teal-50/40 p-3.5 space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold text-slate-900">
                  <span>JURNAL — By Tunjangan Makan</span>
                  <span className="font-mono text-sm text-teal-800 tabular-nums">
                    {formatRupiah(summary.jurnalTunjanganMakan)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs text-slate-700 pl-3">
                  <span>By Bahan Baku 1 (Asumsi + Bumbu)</span>
                  <span className="font-mono font-semibold tabular-nums">
                    {formatRupiah(summary.jurnalTunjanganBB1)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs text-slate-700 pl-3">
                  <span>By Bahan Baku 2 (Biang Kuning &amp; Coklat)</span>
                  <span className="font-mono font-semibold tabular-nums">
                    {formatRupiah(summary.jurnalTunjanganBB2)}
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* Bumbu Karyawan 12-item Table */}
          <section className="xl:col-span-7 bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl overflow-hidden">
            <div className="px-4 py-3 bg-[#1e293b] text-white flex items-center justify-between gap-2">
              <h2 className="text-xs font-bold tracking-wide uppercase">
                Pemakaian Bumbu &amp; Bahan Karyawan
              </h2>
              <span className="font-mono text-xs font-semibold text-teal-300 tabular-nums">
                {formatRupiah(summary.bumbuTotal)}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-300 text-slate-700 font-bold">
                    <th className="py-2.5 px-2.5 text-center w-10">
                      No
                    </th>
                    <th className="py-2.5 px-3 text-left min-w-[160px]">
                      Bahan Baku
                    </th>
                    <th className="py-2.5 px-2 text-center w-14">
                      Sat
                    </th>
                    <th className="py-2.5 px-2 text-right w-24 bg-sky-100/60 text-sky-900">
                      Qty
                    </th>
                    <th className="py-2.5 px-2 text-right w-32 bg-teal-100/50 text-teal-900">
                      Harga
                    </th>
                    <th className="py-2.5 px-3 text-right w-28">
                      Jumlah
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80">
                  {summary.bumbuRowsComputed.map((row, idx) => (
                    <tr key={row.id} className="odd:bg-white even:bg-slate-50/85 hover:bg-sky-50/55 transition-colors">
                      <td className="py-1.5 px-2.5 text-center font-mono text-slate-500 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="py-1.5 px-3 font-medium text-slate-900">
                        {row.name}
                        {row.costGroup === 'bahan_baku_2' && (
                          <span className="ml-1.5 text-[10px] font-semibold text-teal-700">
                            (BB 2)
                          </span>
                        )}
                      </td>
                      <td className="py-1.5 px-2 text-center text-slate-500">
                        {row.unit}
                      </td>
                      <td className="py-1 px-1.5">
                        <DecimalCellInput
                          value={row.qty}
                          ariaLabel={`Qty ${row.name}`}
                          onCommit={(val) =>
                            updateBumbuRow(row.id, { qty: val })
                          }
                          className="w-full min-h-[30px] px-2 py-1 font-mono text-xs text-right tabular-nums bg-white border border-slate-300 rounded focus:border-teal-600 outline-none"
                        />
                      </td>
                      <td className="py-1 px-1.5">
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            inputMode="numeric"
                            aria-label={`Harga ${row.name}`}
                            value={
                              row.effectivePrice === 0
                                ? ''
                                : formatQty(row.effectivePrice)
                            }
                            onChange={(e) =>
                              updateBumbuRow(row.id, {
                                priceOverride: parseRupiahInput(e.target.value),
                              })
                            }
                            className="w-full min-h-[30px] px-2 py-1 font-mono text-xs text-right tabular-nums bg-white border border-slate-300 rounded focus:border-teal-600 outline-none"
                          />
                          {row.priceOverride !== null &&
                            row.priceOverride !== undefined && (
                              <button
                                type="button"
                                title="Reset ke harga otomatis"
                                onClick={() =>
                                  updateBumbuRow(row.id, { priceOverride: null })
                                }
                                className="text-slate-400 hover:text-teal-700 shrink-0"
                              >
                                <RotateCcw className="w-3 h-3" />
                              </button>
                            )}
                        </div>
                      </td>
                      <td className="py-1.5 px-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                        {row.jumlah > 0 ? formatRupiah(row.jumlah) : '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-800 font-bold text-white">
                    <td colSpan={5} className="py-2.5 px-3 text-left">
                      TOTAL BUMBU KARYAWAN
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-300">
                      {formatRupiah(summary.bumbuTotal)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* SECTION 2: TEST FOOD / TRAINER / KORWIL / DRIVER SOLO & PRAKTEK */}
      {showPsdm && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Test Food 32 items */}
          <section className="xl:col-span-7 bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl overflow-hidden">
            <div className="px-4 py-3 bg-[#1e293b] text-white flex items-center justify-between gap-2">
              <h2 className="text-xs font-bold tracking-wide uppercase">
                Test Food / Trainer / Korwil / Driver Solo
              </h2>
              <button
                type="button"
                onClick={addTestFoodRow}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-teal-600 hover:bg-teal-500 text-white rounded transition-colors whitespace-nowrap"
              >
                <Plus className="w-3 h-3" />
                Baris
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-300 text-slate-700 font-bold">
                    <th className="py-2.5 px-2.5 text-center w-10">
                      No
                    </th>
                    <th className="py-2.5 px-3 text-left min-w-[170px]">
                      Menu / Bahan
                    </th>
                    <th className="py-2.5 px-2 text-center w-16">
                      Sat
                    </th>
                    <th className="py-2.5 px-2 text-right w-20 bg-sky-100/60 text-sky-900">
                      Qty
                    </th>
                    <th className="py-2.5 px-2 text-right w-28 bg-teal-100/50 text-teal-900">
                      Harga
                    </th>
                    <th className="py-2.5 px-3 text-right w-28">
                      Jumlah
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80">
                  {monthData.testFoodRows.map((row, idx) => {
                    const jml = Math.round(row.qty * row.price);
                    return (
                      <tr key={row.id} className="odd:bg-white even:bg-slate-50/85 hover:bg-sky-50/55 transition-colors">
                        <td className="py-1 px-2.5 text-center font-mono text-slate-500 tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="py-1 px-2">
                          <input
                            type="text"
                            value={row.name}
                            placeholder="Nama menu..."
                            onChange={(e) =>
                              updateTestFoodRow(row.id, { name: e.target.value })
                            }
                            className="w-full min-h-[28px] px-2 py-0.5 text-xs font-medium text-slate-900 bg-transparent border border-transparent hover:border-slate-300 focus:border-teal-600 focus:bg-white rounded outline-none"
                          />
                        </td>
                        <td className="py-1 px-1.5">
                          <input
                            type="text"
                            value={row.unit}
                            onChange={(e) =>
                              updateTestFoodRow(row.id, { unit: e.target.value })
                            }
                            className="w-full min-h-[28px] px-1.5 py-0.5 text-xs text-center text-slate-600 bg-transparent border border-transparent hover:border-slate-300 focus:border-teal-600 focus:bg-white rounded outline-none"
                          />
                        </td>
                        <td className="py-1 px-1.5">
                          <DecimalCellInput
                            value={row.qty}
                            ariaLabel={`Qty ${row.name}`}
                            onCommit={(val) =>
                              updateTestFoodRow(row.id, { qty: val })
                            }
                            className="w-full min-h-[28px] px-2 py-0.5 font-mono text-xs text-right tabular-nums bg-white border border-slate-300 rounded focus:border-teal-600 outline-none"
                          />
                        </td>
                        <td className="py-1 px-1.5">
                          <input
                            type="text"
                            inputMode="numeric"
                            aria-label={`Harga ${row.name}`}
                            value={row.price === 0 ? '' : formatQty(row.price)}
                            onChange={(e) =>
                              updateTestFoodRow(row.id, {
                                price: parseRupiahInput(e.target.value),
                              })
                            }
                            className="w-full min-h-[28px] px-2 py-0.5 font-mono text-xs text-right tabular-nums bg-white border border-slate-300 rounded focus:border-teal-600 outline-none"
                          />
                        </td>
                        <td className="py-1 px-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                          {jml > 0 ? formatRupiah(jml) : '-'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-800 font-bold text-white">
                    <td colSpan={5} className="py-2.5 px-3">
                      TOTAL TEST FOOD
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-300">
                      {formatRupiah(summary.testFoodTotal)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </section>

          {/* Praktek + JURNAL By Psdm */}
          <div className="xl:col-span-5 space-y-5">
            <section className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl overflow-hidden">
              <div className="px-4 py-3 bg-[#1e293b] text-white flex items-center justify-between gap-2">
                <h2 className="text-xs font-bold tracking-wide uppercase">
                  Praktek
                </h2>
                <button
                  type="button"
                  onClick={addPraktekRow}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-teal-600 hover:bg-teal-500 text-white rounded transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3 h-3" />
                  Baris
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-300 text-slate-700 font-bold">
                      <th className="py-2.5 px-2.5 text-center w-10">
                        No
                      </th>
                      <th className="py-2.5 px-3 text-left min-w-[130px]">
                        Bahan Baku
                      </th>
                      <th className="py-2.5 px-2 text-center w-14">
                        Sat
                      </th>
                      <th className="py-2.5 px-2 text-right w-16 bg-sky-100/60 text-sky-900">
                        Qty
                      </th>
                      <th className="py-2.5 px-2 text-right w-24 bg-teal-100/50 text-teal-900">
                        Harga
                      </th>
                      <th className="py-2.5 px-3 text-right w-24">
                        Jumlah
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/80">
                    {monthData.praktekRows.map((row, idx) => {
                      const jml = Math.round(row.qty * row.price);
                      return (
                        <tr key={row.id} className="odd:bg-white even:bg-slate-50/85 hover:bg-sky-50/55 transition-colors">
                          <td className="py-1 px-2.5 text-center font-mono text-slate-500 tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="py-1 px-2">
                            <input
                              type="text"
                              value={row.name}
                              placeholder="Item praktek..."
                              onChange={(e) =>
                                updatePraktekRow(row.id, { name: e.target.value })
                              }
                              className="w-full min-h-[28px] px-2 py-0.5 text-xs font-medium text-slate-900 bg-transparent border border-transparent hover:border-slate-300 focus:border-teal-600 focus:bg-white rounded outline-none"
                            />
                          </td>
                          <td className="py-1 px-1">
                            <input
                              type="text"
                              value={row.unit}
                              onChange={(e) =>
                                updatePraktekRow(row.id, { unit: e.target.value })
                              }
                              className="w-full min-h-[28px] px-1 py-0.5 text-xs text-center text-slate-600 bg-transparent border border-transparent hover:border-slate-300 focus:border-teal-600 focus:bg-white rounded outline-none"
                            />
                          </td>
                          <td className="py-1 px-1">
                            <DecimalCellInput
                              value={row.qty}
                              ariaLabel={`Qty ${row.name || `baris ${idx + 1}`}`}
                              onCommit={(val) =>
                                updatePraktekRow(row.id, { qty: val })
                              }
                              className="w-full min-h-[28px] px-1.5 py-0.5 font-mono text-xs text-right tabular-nums bg-white border border-slate-300 rounded focus:border-teal-600 outline-none"
                            />
                          </td>
                          <td className="py-1 px-1">
                            <input
                              type="text"
                              inputMode="numeric"
                              aria-label={`Harga ${row.name || `baris ${idx + 1}`}`}
                              value={row.price === 0 ? '' : formatQty(row.price)}
                              onChange={(e) =>
                                updatePraktekRow(row.id, {
                                  price: parseRupiahInput(e.target.value),
                                })
                              }
                              className="w-full min-h-[28px] px-1.5 py-0.5 font-mono text-xs text-right tabular-nums bg-white border border-slate-300 rounded focus:border-teal-600 outline-none"
                            />
                          </td>
                          <td className="py-1 px-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                            {jml > 0 ? formatRupiah(jml) : '-'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-800 font-bold text-white">
                      <td colSpan={5} className="py-2.5 px-3">
                        TOTAL PRAKTEK
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-300">
                        {formatRupiah(summary.praktekTotal)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </section>

            {/* JURNAL By Psdm */}
            <section className="bg-indigo-50/40 border border-slate-300/80 border-t-2 border-t-indigo-600 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-slate-900">
                <span>JURNAL — By Psdm</span>
                <span className="font-mono text-base text-indigo-900 tabular-nums">
                  {formatRupiah(summary.jurnalPsdm)}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-slate-700 pl-3">
                <span>By Bahan Baku 1 (Test Food + Praktek)</span>
                <span className="font-mono font-semibold tabular-nums">
                  {formatRupiah(summary.jurnalPsdm)}
                </span>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* SECTION 3: BAHAN BAKU RUSAK / SPOILAGE */}
      {showRusak && (
        <section className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl overflow-hidden">
          <div className="px-4 py-3 bg-[#1e293b] text-white flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xs font-bold tracking-wide uppercase">
                Bahan Baku Rusak / Basi / Reject
              </h2>
              <p className="text-[11px] text-slate-300 mt-0.5">
                Pilih bahan dari daftar belanja untuk mengisi satuan dan harga
                satuan bulan berjalan secara otomatis
              </p>
            </div>
            <button
              type="button"
              onClick={addRusakRow}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-teal-600 hover:bg-teal-500 text-white rounded-lg transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah Barang Rusak
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-300 text-slate-700 font-bold">
                  <th className="py-2.5 px-2.5 text-center w-10">
                    No
                  </th>
                  <th className="py-2.5 px-3 text-left min-w-[210px]">
                    Pilih dari Katalog
                  </th>
                  <th className="py-2.5 px-3 text-left min-w-[180px]">
                    Nama Bahan Rusak
                  </th>
                  <th className="py-2.5 px-2 text-center w-20">
                    Sat
                  </th>
                  <th className="py-2.5 px-2 text-right w-24 bg-sky-100/60 text-sky-900">
                    Qty
                  </th>
                  <th className="py-2.5 px-2 text-right w-28 bg-teal-100/50 text-teal-900">
                    Harga (@)
                  </th>
                  <th className="py-2.5 px-3 text-right w-28 bg-rose-100/70 text-rose-900">
                    Jumlah
                  </th>
                  <th className="py-2.5 px-3 text-left min-w-[180px]">
                    Keterangan
                  </th>
                  <th className="py-2.5 px-2 text-center w-12">
                    Hapus
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80">
                {monthData.rusakRows.map((row, idx) => {
                  const jml = Math.round(row.qty * row.price);
                  return (
                    <tr key={row.id} className="odd:bg-white even:bg-slate-50/85 hover:bg-sky-50/55 transition-colors">
                      <td className="py-1.5 px-2.5 text-center font-mono text-slate-500 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="py-1.5 px-2">
                        <select
                          value={row.linkedItemId ?? ''}
                          aria-label={`Pilih katalog baris ${idx + 1}`}
                          onChange={(e) => {
                            const selectedId = e.target.value;
                            if (!selectedId) {
                              updateRusakRow(row.id, { linkedItemId: undefined });
                              return;
                            }
                            const found = catalogOptions.find(
                              (o) => o.itemId === selectedId
                            );
                            if (found) {
                              const latestPrice =
                                priceByItemId.get(found.itemId) ?? found.price;
                              updateRusakRow(row.id, {
                                linkedItemId: found.itemId,
                                name: found.name,
                                unit: found.unit,
                                price: latestPrice,
                              });
                            }
                          }}
                          className="w-full min-h-[30px] px-2 py-1 text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded focus:border-teal-600 focus:bg-white outline-none"
                        >
                          <option value="">-- Input manual / bebas --</option>
                          {CATEGORIES.map((cat) => {
                            const opts = catalogOptions.filter(
                              (o) =>
                                o.categoryTitle === cat.monthlyTitle &&
                                o.name.trim() !== ''
                            );
                            if (opts.length === 0) return null;
                            return (
                              <optgroup key={cat.id} label={cat.monthlyTitle}>
                                {opts.map((opt) => (
                                  <option key={opt.itemId} value={opt.itemId}>
                                    {opt.name} ({opt.unit})
                                  </option>
                                ))}
                              </optgroup>
                            );
                          })}
                        </select>
                      </td>
                      <td className="py-1.5 px-2">
                        <input
                          type="text"
                          value={row.name}
                          placeholder="Nama bahan baku..."
                          onChange={(e) =>
                            updateRusakRow(row.id, { name: e.target.value })
                          }
                          className="w-full min-h-[30px] px-2 py-1 text-xs font-medium text-slate-900 bg-white border border-slate-300 rounded focus:border-teal-600 outline-none"
                        />
                      </td>
                      <td className="py-1.5 px-1.5">
                        <input
                          type="text"
                          value={row.unit}
                          onChange={(e) =>
                            updateRusakRow(row.id, { unit: e.target.value })
                          }
                          className="w-full min-h-[30px] px-1.5 py-1 text-xs text-center text-slate-600 bg-white border border-slate-300 rounded focus:border-teal-600 outline-none"
                        />
                      </td>
                      <td className="py-1.5 px-1.5">
                        <DecimalCellInput
                          value={row.qty}
                          ariaLabel={`Qty rusak ${row.name || idx + 1}`}
                          onCommit={(val) => updateRusakRow(row.id, { qty: val })}
                          className="w-full min-h-[30px] px-2 py-1 font-mono text-xs text-right tabular-nums bg-white border border-slate-300 rounded focus:border-teal-600 outline-none"
                        />
                      </td>
                      <td className="py-1.5 px-1.5">
                        <input
                          type="text"
                          inputMode="numeric"
                          aria-label={`Harga rusak ${row.name || idx + 1}`}
                          value={row.price === 0 ? '' : formatQty(row.price)}
                          onChange={(e) =>
                            updateRusakRow(row.id, {
                              price: parseRupiahInput(e.target.value),
                            })
                          }
                          className="w-full min-h-[30px] px-2 py-1 font-mono text-xs text-right tabular-nums bg-white border border-slate-300 rounded focus:border-teal-600 outline-none"
                        />
                      </td>
                      <td className="py-1.5 px-3 text-right font-mono font-semibold text-rose-700 tabular-nums">
                        {jml > 0 ? formatRupiah(jml) : '-'}
                      </td>
                      <td className="py-1.5 px-2">
                        <input
                          type="text"
                          value={row.note}
                          placeholder="Mis. Basi, busuk, pecah..."
                          onChange={(e) =>
                            updateRusakRow(row.id, { note: e.target.value })
                          }
                          className="w-full min-h-[30px] px-2 py-1 text-xs text-slate-700 bg-white border border-slate-300 rounded focus:border-teal-600 outline-none"
                        />
                      </td>
                      <td className="py-1.5 px-2 text-center">
                        <button
                          type="button"
                          onClick={() => removeRusakRow(row.id)}
                          aria-label="Hapus baris"
                          className="p-1.5 text-slate-400 hover:text-red-600 rounded transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-rose-950 font-bold text-white">
                  <td colSpan={6} className="py-2.5 px-3">
                    TOTAL BAHAN BAKU RUSAK
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-rose-300">
                    {formatRupiah(summary.rusakTotal)}
                  </td>
                  <td colSpan={2} className="py-2.5 px-3 text-[11px] font-medium text-rose-200 font-mono tabular-nums">
                    BB 1: {formatRupiah(summary.rusakByCostGroup.bahan_baku_1)} · BB 2:{' '}
                    {formatRupiah(summary.rusakByCostGroup.bahan_baku_2)} · Supplies:{' '}
                    {formatRupiah(summary.rusakByCostGroup.supplies)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
