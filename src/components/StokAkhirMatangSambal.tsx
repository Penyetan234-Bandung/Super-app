import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, Download, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { formatMonthLabel } from '../data/catalog';
import { MATANG_SAMBAL_SECTIONS } from '../data/matangSambalCatalog';
import {
  MatangSambalMonthData,
  MatangSambalRow,
  MatangSambalSectionId,
  MatangSambalStore,
} from '../types';
import { ExcelCell, exportRowsToExcel } from '../utils/excel';
import {
  formatQty,
  formatRupiah,
  parseDecimalInput,
  parseRupiahInput,
} from '../utils/format';
import { getPreviousMonthKey } from '../utils/monthly';

type SectionFilter = 'all' | MatangSambalSectionId;

interface StokAkhirMatangSambalProps {
  monthKey: string;
  onChangeMonth: (monthKey: string) => void;
  store: MatangSambalStore;
  monthData: MatangSambalMonthData;
  onUpdateMonthData: (
    monthKey: string,
    updater: (prev: MatangSambalMonthData) => MatangSambalMonthData
  ) => void;
}

interface NullableDecimalInputProps {
  value: number | null;
  onCommit: (next: number | null) => void;
  placeholder?: string;
  className?: string;
  ariaLabel?: string;
}

const NullableDecimalInput: React.FC<NullableDecimalInputProps> = ({
  value,
  onCommit,
  placeholder = '-',
  className = '',
  ariaLabel,
}) => {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(
    value === null || value === undefined ? '' : formatQty(value)
  );

  useEffect(() => {
    if (!focused) {
      setDraft(value === null || value === undefined ? '' : formatQty(value));
    }
  }, [value, focused]);

  return (
    <input
      type="text"
      inputMode="decimal"
      aria-label={ariaLabel}
      value={
        focused
          ? draft
          : value === null || value === undefined
          ? ''
          : formatQty(value)
      }
      placeholder={placeholder}
      onFocus={(e) => {
        setFocused(true);
        setDraft(
          value === null || value === undefined
            ? ''
            : String(value).replace('.', ',')
        );
        e.currentTarget.select();
      }}
      onChange={(e) => {
        const raw = e.target.value;
        setDraft(raw);
        if (raw.trim() === '') {
          onCommit(null);
        } else {
          onCommit(parseDecimalInput(raw));
        }
      }}
      onBlur={() => {
        setFocused(false);
        if (draft.trim() === '') {
          onCommit(null);
          setDraft('');
        } else {
          const parsed = parseDecimalInput(draft);
          onCommit(parsed);
          setDraft(formatQty(parsed));
        }
      }}
      className={className}
    />
  );
};

export interface ComputedMatangSambalRow extends MatangSambalRow {
  prevStokAkhir: number | null;
  effectiveStokAwal: number | null;
  isManualStokAwal: boolean;
  jumlah: number;
}

export interface ComputedMatangSambalSummary {
  prevMonthKey: string;
  sections: Record<
    MatangSambalSectionId,
    {
      rows: ComputedMatangSambalRow[];
      totalRp: number;
    }
  >;
  grandTotalRp: number;
}

export function computeMatangSambalSummary(
  monthKey: string,
  store: MatangSambalStore,
  monthData: MatangSambalMonthData
): ComputedMatangSambalSummary {
  const prevMonthKey = getPreviousMonthKey(monthKey);
  const prevData = prevMonthKey ? store[prevMonthKey] : undefined;
  const prevStokAkhirById = new Map<string, number | null>();

  if (prevData) {
    for (const r of prevData.rows) {
      prevStokAkhirById.set(r.id, r.stokAkhir);
    }
  }

  const sections: ComputedMatangSambalSummary['sections'] = {
    matang: { rows: [], totalRp: 0 },
    sambal: { rows: [], totalRp: 0 },
    celupan: { rows: [], totalRp: 0 },
  };

  for (const row of monthData.rows) {
    const prevStokAkhir = prevStokAkhirById.get(row.id) ?? null;
    const isManualStokAwal =
      row.stokAwalOverride !== null && row.stokAwalOverride !== undefined;
    const effectiveStokAwal = isManualStokAwal
      ? row.stokAwalOverride!
      : prevStokAkhir;
    const jumlah = Math.round((row.stokAkhir ?? 0) * (row.price || 0));

    sections[row.section].rows.push({
      ...row,
      prevStokAkhir,
      effectiveStokAwal,
      isManualStokAwal,
      jumlah,
    });
    sections[row.section].totalRp += jumlah;
  }

  const grandTotalRp =
    sections.matang.totalRp + sections.sambal.totalRp + sections.celupan.totalRp;

  return {
    prevMonthKey,
    sections,
    grandTotalRp,
  };
}

export function exportMatangSambalToExcel(
  monthKey: string,
  store: MatangSambalStore,
  monthData: MatangSambalMonthData
): void {
  const summary = computeMatangSambalSummary(monthKey, store, monthData);

  const rows: ExcelCell[][] = [
    ['STOK AKHIR BAHAN BAKU MATANG & SAMBEL — PENYETAN 234'],
    ['Bulan', monthKey],
    [],
  ];

  for (const sec of MATANG_SAMBAL_SECTIONS) {
    const secData = summary.sections[sec.id];
    rows.push([
      'NO',
      sec.title,
      'SATUAN',
      'STOK AWAL',
      'PAKAI',
      'STOK AKHIR',
      'HARGA',
      'JUMLAH',
    ]);
    secData.rows.forEach((r, idx) => {
      rows.push([
        idx + 1,
        r.name,
        r.unit,
        r.effectiveStokAwal !== null ? r.effectiveStokAwal : null,
        r.pakai !== null ? r.pakai : null,
        r.stokAkhir !== null ? r.stokAkhir : null,
        r.price,
        r.jumlah,
      ]);
    });
    rows.push([null, 'Jumlah', null, null, null, null, null, secData.totalRp]);
    if (sec.subtitle) {
      rows.push([null, null, null, null, null, null, sec.subtitle, null]);
    }
    rows.push(['Persediaan Akhir BB I', secData.totalRp]);
    rows.push(['By Bahan Baku I', null, secData.totalRp]);
    rows.push([]);
  }

  rows.push(['TOTAL PERSEDIAAN AKHIR BB I (MATANG + SAMBAL + CELUPAN)', summary.grandTotalRp]);

  exportRowsToExcel(`stok-akhir-matang-sambal-penyetan-234-${monthKey}.xlsx`, [
    { name: 'Stok Matang & Sambal', rows },
  ]);
}

const DEFAULT_ROW_ID_PREFIXES = new Set(['mt_', 'sb_', 'cl_']);

function isDefaultRowId(id: string): boolean {
  for (const prefix of DEFAULT_ROW_ID_PREFIXES) {
    if (id.startsWith(prefix) && !id.includes('_custom_')) {
      return true;
    }
  }
  return false;
}

export const StokAkhirMatangSambal: React.FC<StokAkhirMatangSambalProps> = ({
  monthKey,
  onChangeMonth,
  store,
  monthData,
  onUpdateMonthData,
}) => {
  const [sectionFilter, setSectionFilter] = useState<SectionFilter>('all');

  const summary = useMemo(
    () => computeMatangSambalSummary(monthKey, store, monthData),
    [monthKey, store, monthData]
  );

  const hasManualStokAwal = useMemo(
    () =>
      monthData.rows.some(
        (r) => r.stokAwalOverride !== null && r.stokAwalOverride !== undefined
      ),
    [monthData.rows]
  );

  const updateRow = (rowId: string, patch: Partial<MatangSambalRow>) => {
    onUpdateMonthData(monthKey, (prev) => ({
      ...prev,
      rows: prev.rows.map((r) => (r.id === rowId ? { ...r, ...patch } : r)),
    }));
  };

  const addRow = (section: MatangSambalSectionId) => {
    const prefix =
      section === 'matang' ? 'mt' : section === 'sambal' ? 'sb' : 'cl';
    const defaultUnit = section === 'matang' ? 'porsi' : 'Kg';
    onUpdateMonthData(monthKey, (prev) => ({
      ...prev,
      rows: [
        ...prev.rows,
        {
          id: `${prefix}_custom_${Date.now()}`,
          section,
          name: '',
          unit: defaultUnit,
          stokAwalOverride: null,
          pakai: null,
          stokAkhir: null,
          price: 0,
        },
      ],
    }));
  };

  const removeRow = (rowId: string) => {
    onUpdateMonthData(monthKey, (prev) => ({
      ...prev,
      rows: prev.rows.filter((r) => r.id !== rowId),
    }));
  };

  const handleResetManualStokAwal = () => {
    onUpdateMonthData(monthKey, (prev) => ({
      ...prev,
      rows: prev.rows.map((r) => ({ ...r, stokAwalOverride: null })),
    }));
  };

  const visibleSections = MATANG_SAMBAL_SECTIONS.filter(
    (sec) => sectionFilter === 'all' || sectionFilter === sec.id
  );

  return (
    <div className="space-y-5">
      {/* Header Toolbar */}
      <section className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <h1 className="text-base font-bold text-slate-900">
              Stok Akhir Bahan Baku Matang &amp; Sambel
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {formatMonthLabel(monthKey)} · Stok Awal otomatis dari Stok Akhir{' '}
              {formatMonthLabel(summary.prevMonthKey)} · Jumlah = Stok Akhir ×
              Harga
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
              aria-label="Pilih bulan stok akhir matang dan sambal"
              className="min-h-[36px] px-3 py-1.5 text-xs font-semibold text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:border-teal-600 focus:bg-white outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1 p-1 bg-slate-200/80 rounded-lg overflow-x-auto">
            {(
              [
                { id: 'all', label: 'Semua' },
                { id: 'matang', label: 'Matang' },
                { id: 'sambal', label: 'Sambal' },
                { id: 'celupan', label: 'Celupan' },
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

          {hasManualStokAwal && (
            <button
              type="button"
              onClick={handleResetManualStokAwal}
              title="Kembalikan semua Stok Awal ke data otomatis Stok Akhir bulan sebelumnya"
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Sinkron Stok Awal
            </button>
          )}

          <button
            type="button"
            onClick={() => exportMatangSambalToExcel(monthKey, store, monthData)}
            className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 text-xs font-semibold text-white bg-[#1e293b] hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Export Excel
          </button>
        </div>
      </section>

      {/* Top 4 KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-300/80 border-t-2 border-t-amber-500 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4">
          <div className="text-xs font-semibold text-slate-600">
            Stok Akhir Matang
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-amber-700 tabular-nums">
            {formatRupiah(summary.sections.matang.totalRp)}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {
              summary.sections.matang.rows.filter(
                (r) => (r.stokAkhir ?? 0) > 0
              ).length
            }{' '}
            dari {summary.sections.matang.rows.length} item terisi
          </div>
        </div>

        <div className="bg-white border border-slate-300/80 border-t-2 border-t-rose-600 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4">
          <div className="text-xs font-semibold text-slate-600">
            Stok Akhir Sambal
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-rose-700 tabular-nums">
            {formatRupiah(summary.sections.sambal.totalRp)}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {
              summary.sections.sambal.rows.filter(
                (r) => (r.stokAkhir ?? 0) > 0
              ).length
            }{' '}
            dari {summary.sections.sambal.rows.length} sambal terisi
          </div>
        </div>

        <div className="bg-white border border-slate-300/80 border-t-2 border-t-indigo-600 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4">
          <div className="text-xs font-semibold text-slate-600">
            Stok Akhir Celupan
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-indigo-700 tabular-nums">
            {formatRupiah(summary.sections.celupan.totalRp)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Harga per 100 gram
          </div>
        </div>

        <div className="bg-white border border-slate-300/80 border-t-2 border-t-teal-600 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4">
          <div className="text-xs font-semibold text-slate-600">
            Persediaan Akhir BB I (Total)
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-teal-700 tabular-nums">
            {formatRupiah(summary.grandTotalRp)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Matang + Sambal + Celupan
          </div>
        </div>
      </section>

      {/* Sections */}
      <div className="space-y-6">
        {visibleSections.map((sec) => {
          const secData = summary.sections[sec.id];
          return (
            <div key={sec.id} className="space-y-3">
              <section className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl overflow-hidden">
                <div className="px-4 py-3 bg-[#1e293b] text-white flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <h2 className="text-xs font-bold tracking-wide uppercase">
                      {sec.title}
                    </h2>
                    {sec.subtitle && (
                      <span className="text-[11px] text-slate-300">
                        · {sec.subtitle}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs font-semibold text-teal-300 tabular-nums">
                      {formatRupiah(secData.totalRp)}
                    </span>
                    <button
                      type="button"
                      onClick={() => addRow(sec.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-teal-600 hover:bg-teal-500 text-white rounded transition-colors whitespace-nowrap"
                    >
                      <Plus className="w-3 h-3" />
                      Baris
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-100 border-b border-slate-300 text-slate-700 font-bold">
                        <th className="py-2.5 px-2.5 text-center w-10">
                          No
                        </th>
                        <th className="py-2.5 px-3 text-left min-w-[190px]">
                          {sec.title}
                        </th>
                        <th className="py-2.5 px-2 text-center w-20">
                          Satuan
                        </th>
                        <th className="py-2.5 px-2 text-right w-28">
                          Stok Awal
                        </th>
                        <th className="py-2.5 px-2 text-right w-24 bg-sky-100/70 text-sky-900">
                          Pakai
                        </th>
                        <th className="py-2.5 px-2 text-right w-28 bg-emerald-100/80 text-emerald-900">
                          Stok Akhir
                        </th>
                        <th className="py-2.5 px-2 text-right w-28">
                          Harga
                        </th>
                        <th className="py-2.5 px-3 text-right w-32 bg-slate-200/70 text-slate-900">
                          Jumlah
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/80">
                      {secData.rows.map((row, idx) => {
                        const isCustom = !isDefaultRowId(row.id);
                        return (
                          <tr
                            key={row.id}
                            className="odd:bg-white even:bg-slate-50/85 hover:bg-sky-50/55 transition-colors"
                          >
                            <td className="py-1.5 px-2.5 text-center font-mono text-slate-500 tabular-nums">
                              {idx + 1}
                            </td>
                            <td className="py-1 px-2">
                              {isCustom ? (
                                <div className="flex items-center gap-1.5">
                                  <input
                                    type="text"
                                    value={row.name}
                                    placeholder="Nama bahan..."
                                    onChange={(e) =>
                                      updateRow(row.id, { name: e.target.value })
                                    }
                                    className="w-full min-h-[28px] px-2 py-0.5 text-xs font-medium text-slate-900 bg-white border border-slate-300 rounded focus:border-teal-600 outline-none"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => removeRow(row.id)}
                                    title="Hapus baris"
                                    className="p-1 text-slate-400 hover:text-red-600 shrink-0"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <span className="px-1 font-medium text-slate-900">
                                  {row.name}
                                </span>
                              )}
                            </td>
                            <td className="py-1 px-1.5 text-center text-slate-600">
                              {isCustom ? (
                                <input
                                  type="text"
                                  value={row.unit}
                                  onChange={(e) =>
                                    updateRow(row.id, { unit: e.target.value })
                                  }
                                  className="w-full min-h-[28px] px-1.5 py-0.5 text-xs text-center text-slate-600 bg-white border border-slate-300 rounded focus:border-teal-600 outline-none"
                                />
                              ) : (
                                row.unit
                              )}
                            </td>
                            <td className="py-1 px-1.5">
                              <div className="flex items-center gap-1">
                                <NullableDecimalInput
                                  value={row.effectiveStokAwal}
                                  ariaLabel={`Stok Awal ${row.name}`}
                                  onCommit={(val) =>
                                    updateRow(row.id, {
                                      stokAwalOverride: val,
                                    })
                                  }
                                  className={`w-full min-h-[30px] px-2 py-1 font-mono text-xs text-right tabular-nums border rounded focus:border-teal-600 focus:bg-white outline-none ${
                                    row.isManualStokAwal
                                      ? 'bg-amber-50/75 border-amber-400 text-slate-900 font-semibold'
                                      : 'bg-white border-slate-300 text-slate-700'
                                  }`}
                                />
                                {row.isManualStokAwal &&
                                  row.prevStokAkhir !== null && (
                                    <button
                                      type="button"
                                      title="Kembalikan ke Stok Akhir bulan lalu"
                                      onClick={() =>
                                        updateRow(row.id, {
                                          stokAwalOverride: null,
                                        })
                                      }
                                      className="text-slate-400 hover:text-teal-700 shrink-0"
                                    >
                                      <RotateCcw className="w-3 h-3" />
                                    </button>
                                  )}
                              </div>
                            </td>
                            <td className="py-1 px-1.5 bg-sky-50/35">
                              <NullableDecimalInput
                                value={row.pakai}
                                ariaLabel={`Pakai ${row.name}`}
                                onCommit={(val) =>
                                  updateRow(row.id, { pakai: val })
                                }
                                className="w-full min-h-[30px] px-2 py-1 font-mono text-xs text-right tabular-nums bg-white border border-sky-300 rounded focus:border-teal-600 outline-none"
                              />
                            </td>
                            <td className="py-1 px-1.5 bg-emerald-50/45">
                              <NullableDecimalInput
                                value={row.stokAkhir}
                                ariaLabel={`Stok Akhir ${row.name}`}
                                onCommit={(val) =>
                                  updateRow(row.id, { stokAkhir: val })
                                }
                                className="w-full min-h-[30px] px-2 py-1 font-mono text-xs font-semibold text-right tabular-nums bg-white border border-emerald-400/80 text-emerald-950 rounded focus:border-teal-600 outline-none"
                              />
                            </td>
                            <td className="py-1 px-1.5">
                              <input
                                type="text"
                                inputMode="numeric"
                                aria-label={`Harga ${row.name}`}
                                value={
                                  row.price === 0 ? '' : formatQty(row.price)
                                }
                                placeholder="-"
                                onChange={(e) =>
                                  updateRow(row.id, {
                                    price: parseRupiahInput(e.target.value),
                                  })
                                }
                                className="w-full min-h-[30px] px-2 py-1 font-mono text-xs text-right tabular-nums bg-white border border-slate-300 rounded focus:border-teal-600 outline-none"
                              />
                            </td>
                            <td className="py-1.5 px-3 text-right font-mono font-semibold text-slate-900 tabular-nums bg-slate-100/50">
                              {row.jumlah > 0 ? formatRupiah(row.jumlah) : '-'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="bg-slate-800 text-white font-bold">
                        <td colSpan={7} className="py-2.5 px-3">
                          JUMLAH {sec.title.replace('STOK AKHIR ', '')}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-emerald-300 tabular-nums">
                          {formatRupiah(secData.totalRp)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </section>

              {/* Journal Summary Row Below Section */}
              <div className="bg-white border border-slate-300/80 border-t-2 border-t-teal-600 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-6">
                  <span className="font-semibold text-slate-700">
                    Persediaan Akhir BB I
                  </span>
                  <span className="font-mono font-bold text-slate-900 tabular-nums">
                    {formatRupiah(secData.totalRp)}
                  </span>
                </div>
                <div className="flex items-center gap-6">
                  <span className="text-slate-600">By Bahan Baku I</span>
                  <span className="font-mono font-bold text-teal-700 tabular-nums">
                    {formatRupiah(secData.totalRp)}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
