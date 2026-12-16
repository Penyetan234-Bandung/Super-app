import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Download,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { formatMonthLabel } from '../data/catalog';
import { createStockMonitoringDayItems } from '../data/monitoringStokCatalog';
import { StockMonitoringItemRow, StockMonitoringMonthData } from '../types';
import { ExcelCell, exportRowsToExcel } from '../utils/excel';
import { formatQty, parseDecimalInput } from '../utils/format';
import { getDaysInMonth, getPreviousMonthKey } from '../utils/monthly';

type MonitoringStokView = 'dashboard' | 'matrix' | 'daily';

interface MonitoringStokProps {
  monthKey: string;
  onChangeMonth: (monthKey: string) => void;
  monthData: StockMonitoringMonthData;
  prevMonthData?: StockMonitoringMonthData;
  onUpdateMonthData: (
    monthKey: string,
    updater: (prev: StockMonitoringMonthData) => StockMonitoringMonthData
  ) => void;
}

interface ComputedDailyRow {
  row: StockMonitoringItemRow;
  effectiveStokAwal: number;
  isManualStokAwal: boolean;
  prevStokAkhir: number | null;
  buat: number;
  jumlah: number;
  stokAkhir: number | null;
  plu: number | null;
  selisih: number | null;
  status: 'cocok' | 'kurang' | 'lebih' | 'belum';
}

export interface ComputedDaySummary {
  day: number;
  dateISO: string;
  shortDateLabel: string;
  longDateLabel: string;
  itemCount: number;
  rows: ComputedDailyRow[];
  totalStokAwal: number;
  totalDibuat: number;
  totalJumlah: number;
  totalStokAkhir: number;
  totalPlu: number;
  cocokCount: number;
  kurangCount: number;
  lebihCount: number;
  evaluatedCount: number;
  selisihBersih: number;
  akurasiPct: number | null;
  hasEntry: boolean;
}

function formatDayLabels(
  monthKey: string,
  day: number
): { dateISO: string; shortDateLabel: string; longDateLabel: string } {
  const dd = String(day).padStart(2, '0');
  const dateISO = `${monthKey}-${dd}`;
  const date = new Date(`${dateISO}T00:00:00`);
  if (Number.isNaN(date.getTime())) {
    return { dateISO, shortDateLabel: dateISO, longDateLabel: dateISO };
  }
  const shortDateLabel = new Intl.DateTimeFormat('id-ID', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  }).format(date);
  const longDateLabel = new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
  return { dateISO, shortDateLabel, longDateLabel };
}

function formatPct(pct: number | null): string {
  if (pct === null) return '—';
  return `${pct.toFixed(1).replace('.', ',')}%`;
}

export function computeMonthDays(
  monthKey: string,
  monthData: StockMonitoringMonthData,
  prevMonthData?: StockMonitoringMonthData
): ComputedDaySummary[] {
  const daysInMonth = getDaysInMonth(monthKey);
  const templates = monthData.itemTemplates;

  // Hari 01: ambil Stok akhir dari hari terakhir bulan sebelumnya
  const prevEndingByItem = new Map<string, number>();
  if (prevMonthData) {
    const prevMonthKey = getPreviousMonthKey(monthKey);
    const prevDaysCount = prevMonthKey ? getDaysInMonth(prevMonthKey) : 0;
    const lastPrevDay = prevDaysCount ? prevMonthData.days[prevDaysCount] : undefined;
    if (lastPrevDay) {
      for (const item of lastPrevDay.items) {
        if (item.stokAkhir !== null && item.stokAkhir !== undefined) {
          prevEndingByItem.set(item.id, item.stokAkhir);
        }
      }
    }
  }

  let runningPrevEnding = prevEndingByItem;
  const result: ComputedDaySummary[] = [];

  for (let day = 1; day <= daysInMonth; day++) {
    const savedDay = monthData.days[day];
    const savedById = new Map(
      (savedDay?.items ?? []).map((item) => [item.id, item])
    );

    const mergedRows: StockMonitoringItemRow[] = templates.map((tpl) => {
      const existing = savedById.get(tpl.id);
      if (existing) {
        return {
          ...existing,
          name: existing.name || tpl.name,
        };
      }
      return {
        id: tpl.id,
        name: tpl.name,
        stokAwal: null,
        buat: null,
        stokAkhir: null,
        plu: null,
      };
    });

    const nextRunningEnding = new Map<string, number>();
    const computedRows: ComputedDailyRow[] = [];

    let totalStokAwal = 0;
    let totalDibuat = 0;
    let totalJumlah = 0;
    let totalStokAkhir = 0;
    let totalPlu = 0;
    let cocokCount = 0;
    let kurangCount = 0;
    let lebihCount = 0;
    let evaluatedCount = 0;
    let selisihBersih = 0;
    let hasEntry = false;

    for (const row of mergedRows) {
      const prevStokAkhir = runningPrevEnding.get(row.id) ?? null;
      // Hari 02..31 selalu memakai Stok akhir hari sebelumnya;
      // Hari 01 memakai Stok akhir akhir bulan sebelumnya jika tersedia, atau input manual jika belum ada.
      const allowManualDayOne = day === 1 && prevStokAkhir === null;
      const isManualStokAwal =
        allowManualDayOne &&
        row.stokAwal !== null &&
        row.stokAwal !== undefined;
      const effectiveStokAwal = isManualStokAwal
        ? row.stokAwal!
        : prevStokAkhir ?? 0;
      const buatVal = row.buat ?? 0;
      const jumlah = Number((effectiveStokAwal + buatVal).toFixed(2));

      const isRowFilled =
        isManualStokAwal ||
        row.buat !== null ||
        row.stokAkhir !== null ||
        row.plu !== null;
      if (isRowFilled) hasEntry = true;

      const isEvaluated = row.stokAkhir !== null || row.plu !== null;
      let selisih: number | null = null;
      let status: ComputedDailyRow['status'] = 'belum';

      if (isEvaluated) {
        const endVal = row.stokAkhir ?? 0;
        const pluVal = row.plu ?? 0;
        selisih = Number((endVal + pluVal - jumlah).toFixed(2));
        evaluatedCount += 1;
        selisihBersih = Number((selisihBersih + selisih).toFixed(2));
        if (selisih === 0) {
          status = 'cocok';
          cocokCount += 1;
        } else if (selisih < 0) {
          status = 'kurang';
          kurangCount += 1;
        } else {
          status = 'lebih';
          lebihCount += 1;
        }
      }

      if (row.stokAkhir !== null && row.stokAkhir !== undefined) {
        nextRunningEnding.set(row.id, row.stokAkhir);
      }

      totalStokAwal = Number((totalStokAwal + effectiveStokAwal).toFixed(2));
      totalDibuat = Number((totalDibuat + buatVal).toFixed(2));
      totalJumlah = Number((totalJumlah + jumlah).toFixed(2));
      totalStokAkhir = Number((totalStokAkhir + (row.stokAkhir ?? 0)).toFixed(2));
      totalPlu = Number((totalPlu + (row.plu ?? 0)).toFixed(2));

      computedRows.push({
        row,
        effectiveStokAwal,
        isManualStokAwal,
        prevStokAkhir,
        buat: buatVal,
        jumlah,
        stokAkhir: row.stokAkhir,
        plu: row.plu,
        selisih,
        status,
      });
    }

    runningPrevEnding = nextRunningEnding;
    const labels = formatDayLabels(monthKey, day);
    const akurasiPct =
      evaluatedCount > 0 ? (cocokCount / evaluatedCount) * 100 : null;

    result.push({
      day,
      ...labels,
      itemCount: mergedRows.length,
      rows: computedRows,
      totalStokAwal,
      totalDibuat,
      totalJumlah,
      totalStokAkhir,
      totalPlu,
      cocokCount,
      kurangCount,
      lebihCount,
      evaluatedCount,
      selisihBersih,
      akurasiPct,
      hasEntry,
    });
  }

  return result;
}

export function exportMonitoringStokToExcel(
  monthKey: string,
  monthData: StockMonitoringMonthData,
  prevMonthData?: StockMonitoringMonthData
): void {
  const days = computeMonthDays(monthKey, monthData, prevMonthData);
  const totalDibuat = days.reduce((s, d) => s + d.totalDibuat, 0);
  const totalPlu = days.reduce((s, d) => s + d.totalPlu, 0);
  const totalCocok = days.reduce((s, d) => s + d.cocokCount, 0);
  const totalKurang = days.reduce((s, d) => s + d.kurangCount, 0);
  const totalLebih = days.reduce((s, d) => s + d.lebihCount, 0);
  const totalEval = days.reduce((s, d) => s + d.evaluatedCount, 0);
  const selisihBersih = Number(
    days.reduce((s, d) => s + d.selisihBersih, 0).toFixed(2)
  );
  const avgAccuracy =
    totalEval > 0 ? `${((totalCocok / totalEval) * 100).toFixed(1)}%` : null;

  const rows: ExcelCell[][] = [
    ['DASHBOARD MONITORING STOK BULANAN — PENYETAN 234'],
    ['Bulan', monthKey],
    [],
    [
      'Hari',
      'Tanggal',
      'Item',
      'Stok awal',
      'Dibuat',
      'Jumlah',
      'Stok akhir',
      'Terjual (PLU)',
      'Cocok',
      'Kurang',
      'Lebih',
      'Selisih bersih',
      'Akurasi',
    ],
    ...days.map((d) => [
      d.day,
      d.shortDateLabel,
      d.itemCount,
      d.totalStokAwal,
      d.totalDibuat,
      d.totalJumlah,
      d.totalStokAkhir,
      d.totalPlu,
      d.cocokCount,
      d.kurangCount,
      d.lebihCount,
      d.selisihBersih,
      d.akurasiPct !== null ? `${d.akurasiPct.toFixed(1)}%` : null,
    ]),
    [
      'TOTAL',
      null,
      monthData.itemTemplates.length,
      '-',
      totalDibuat,
      '-',
      '-',
      totalPlu,
      totalCocok,
      totalKurang,
      totalLebih,
      selisihBersih,
      avgAccuracy,
    ],
  ];

  exportRowsToExcel(`monitoring-stok-penyetan-234-${monthKey}.xlsx`, [
    { name: 'Monitoring Stok', rows },
  ]);
}

interface NullableDecimalInputProps {
  value: number | null;
  placeholder?: string;
  ariaLabel: string;
  title?: string;
  onCommit: (next: number | null) => void;
  className?: string;
}

const NullableDecimalInput: React.FC<NullableDecimalInputProps> = ({
  value,
  placeholder = '0',
  ariaLabel,
  title,
  onCommit,
  className = '',
}) => {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState('');

  useEffect(() => {
    if (!focused) {
      setDraft(value === null || value === undefined ? '' : String(value));
    }
  }, [value, focused]);

  return (
    <input
      type="text"
      inputMode="decimal"
      aria-label={ariaLabel}
      title={title}
      value={
        focused
          ? draft
          : value === null || value === undefined
          ? ''
          : formatQty(value)
      }
      placeholder={placeholder}
      onFocus={() => {
        setFocused(true);
        setDraft(value === null || value === undefined ? '' : String(value));
      }}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        setFocused(false);
        const trimmed = draft.trim();
        if (trimmed === '') {
          if (value !== null) onCommit(null);
          return;
        }
        const parsed = parseDecimalInput(trimmed);
        if (parsed !== value) {
          onCommit(parsed);
        }
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          (e.target as HTMLInputElement).blur();
        }
      }}
      className={className}
    />
  );
};

const DibuatVsTerjualChart: React.FC<{ days: ComputedDaySummary[] }> = ({
  days,
}) => {
  const [hoverDay, setHoverDay] = useState<number | null>(null);
  const maxVal = Math.max(
    1,
    ...days.map((d) => Math.max(d.totalDibuat, d.totalPlu))
  );

  const width = 620;
  const height = 220;
  const padL = 42;
  const padR = 14;
  const padT = 18;
  const padB = 30;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const ticks = [0, 0.2, 0.4, 0.6, 0.8, 1];
  const slotW = plotW / Math.max(1, days.length);
  const barW = Math.max(3, Math.min(7, slotW * 0.34));

  const hovered = hoverDay !== null ? days.find((d) => d.day === hoverDay) : null;

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div>
          <h3 className="text-xs font-bold text-slate-900">
            Dibuat vs Terjual per Hari
          </h3>
          <p className="text-[11px] text-slate-500">
            Perbandingan total produksi harian dengan penjualan kasir (PLU)
          </p>
        </div>
        <div className="flex items-center gap-4 text-[11px] text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-[#1e293b] inline-block" />
            Dibuat
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-teal-600 inline-block" />
            Terjual (PLU)
          </span>
        </div>
      </div>

      <div className="relative">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-56 overflow-visible"
          role="img"
          aria-label="Grafik Dibuat vs Terjual per Hari"
        >
          {ticks.map((ratio) => {
            const val = maxVal * ratio;
            const y = padT + plotH - ratio * plotH;
            return (
              <g key={ratio}>
                <line
                  x1={padL}
                  y1={y}
                  x2={width - padR}
                  y2={y}
                  stroke={ratio === 0 ? '#64748b' : '#e2e8f0'}
                  strokeWidth={ratio === 0 ? 1.2 : 1}
                />
                <text
                  x={padL - 6}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-slate-500 text-[9px] font-mono"
                >
                  {maxVal <= 1
                    ? val.toFixed(1).replace('.0', '').replace('.', ',')
                    : Math.round(val)}
                </text>
              </g>
            );
          })}

          {days.map((d, idx) => {
            const cx = padL + idx * slotW + slotW / 2;
            const hDibuat = (d.totalDibuat / maxVal) * plotH;
            const hPlu = (d.totalPlu / maxVal) * plotH;
            const isHovered = hoverDay === d.day;

            return (
              <g
                key={d.day}
                onMouseEnter={() => setHoverDay(d.day)}
                onMouseLeave={() => setHoverDay(null)}
                className="cursor-pointer"
              >
                <rect
                  x={padL + idx * slotW}
                  y={padT}
                  width={slotW}
                  height={plotH}
                  fill={isHovered ? 'rgba(15, 23, 42, 0.04)' : 'transparent'}
                />
                {hDibuat > 0 && (
                  <rect
                    x={cx - barW - 1}
                    y={padT + plotH - hDibuat}
                    width={barW}
                    height={hDibuat}
                    rx={1.5}
                    fill="#1e293b"
                  />
                )}
                {hPlu > 0 && (
                  <rect
                    x={cx + 1}
                    y={padT + plotH - hPlu}
                    width={barW}
                    height={hPlu}
                    rx={1.5}
                    fill="#0d9488"
                  />
                )}
                <text
                  x={cx}
                  y={height - 10}
                  textAnchor="middle"
                  className={`text-[9px] font-mono ${
                    isHovered ? 'fill-slate-900 font-bold' : 'fill-slate-500'
                  }`}
                >
                  {d.day}
                </text>
              </g>
            );
          })}
        </svg>

        {hovered && (
          <div className="mt-1 px-3 py-1.5 bg-slate-900 text-white rounded text-[11px] flex flex-wrap items-center justify-between gap-3">
            <span className="font-semibold">
              Hari {hovered.day} ({hovered.shortDateLabel})
            </span>
            <span className="font-mono tabular-nums">
              Dibuat: <strong>{formatQty(hovered.totalDibuat)}</strong> · Terjual:{' '}
              <strong>{formatQty(hovered.totalPlu)}</strong>
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

const SelisihBersihChart: React.FC<{ days: ComputedDaySummary[] }> = ({
  days,
}) => {
  const [hoverDay, setHoverDay] = useState<number | null>(null);
  const maxAbs = Math.max(
    1,
    ...days.map((d) => Math.abs(d.selisihBersih))
  );

  const width = 620;
  const height = 220;
  const padL = 42;
  const padR = 14;
  const padT = 18;
  const padB = 30;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const zeroY = padT + plotH / 2;
  const halfH = plotH / 2;
  const slotW = plotW / Math.max(1, days.length);
  const barW = Math.max(4, Math.min(11, slotW * 0.56));
  const ticks = [1, 0.5, 0, -0.5, -1];

  const hovered = hoverDay !== null ? days.find((d) => d.day === hoverDay) : null;

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div>
          <h3 className="text-xs font-bold text-slate-900">
            Selisih Bersih per Hari (minus = kurang)
          </h3>
          <p className="text-[11px] text-slate-500">
            Pemantauan kelebihan atau kekurangan stok harian terhadap catatan POS
          </p>
        </div>
        <div className="flex items-center gap-4 text-[11px] text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 inline-block" />
            Lebih (+)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-rose-600 inline-block" />
            Kurang (-)
          </span>
        </div>
      </div>

      <div className="relative">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-56 overflow-visible"
          role="img"
          aria-label="Grafik Selisih Bersih per Hari"
        >
          {ticks.map((ratio) => {
            const val = maxAbs * ratio;
            const y = zeroY - ratio * halfH;
            const label =
              ratio === 0
                ? '0'
                : `${val > 0 ? '+' : ''}${
                    maxAbs <= 1
                      ? val.toFixed(1).replace('.0', '').replace('.', ',')
                      : Math.round(val)
                  }`;
            return (
              <g key={ratio}>
                <line
                  x1={padL}
                  y1={y}
                  x2={width - padR}
                  y2={y}
                  stroke={ratio === 0 ? '#475569' : '#e2e8f0'}
                  strokeWidth={ratio === 0 ? 1.3 : 1}
                />
                <text
                  x={padL - 6}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-slate-500 text-[9px] font-mono"
                >
                  {label}
                </text>
              </g>
            );
          })}

          {days.map((d, idx) => {
            const cx = padL + idx * slotW + slotW / 2;
            const barH = (Math.abs(d.selisihBersih) / maxAbs) * halfH;
            const isPositive = d.selisihBersih > 0;
            const isNegative = d.selisihBersih < 0;
            const isHovered = hoverDay === d.day;

            return (
              <g
                key={d.day}
                onMouseEnter={() => setHoverDay(d.day)}
                onMouseLeave={() => setHoverDay(null)}
                className="cursor-pointer"
              >
                <rect
                  x={padL + idx * slotW}
                  y={padT}
                  width={slotW}
                  height={plotH}
                  fill={isHovered ? 'rgba(15, 23, 42, 0.04)' : 'transparent'}
                />
                {isPositive && (
                  <rect
                    x={cx - barW / 2}
                    y={zeroY - barH}
                    width={barW}
                    height={Math.max(2, barH)}
                    rx={1.5}
                    fill="#16a34a"
                  />
                )}
                {isNegative && (
                  <rect
                    x={cx - barW / 2}
                    y={zeroY}
                    width={barW}
                    height={Math.max(2, barH)}
                    rx={1.5}
                    fill="#dc2626"
                  />
                )}
                <text
                  x={cx}
                  y={height - 10}
                  textAnchor="middle"
                  className={`text-[9px] font-mono ${
                    isHovered ? 'fill-slate-900 font-bold' : 'fill-slate-500'
                  }`}
                >
                  {d.day}
                </text>
              </g>
            );
          })}
        </svg>

        {hovered && (
          <div className="mt-1 px-3 py-1.5 bg-slate-900 text-white rounded text-[11px] flex flex-wrap items-center justify-between gap-3">
            <span className="font-semibold">
              Hari {hovered.day} ({hovered.shortDateLabel})
            </span>
            <span className="font-mono tabular-nums">
              Selisih bersih:{' '}
              <strong>
                {hovered.selisihBersih > 0 ? '+' : ''}
                {formatQty(hovered.selisihBersih)}
              </strong>{' '}
              · Cocok {hovered.cocokCount} · Kurang {hovered.kurangCount} · Lebih{' '}
              {hovered.lebihCount}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

export const MonitoringStok: React.FC<MonitoringStokProps> = ({
  monthKey,
  onChangeMonth,
  monthData,
  prevMonthData,
  onUpdateMonthData,
}) => {
  const [view, setView] = useState<MonitoringStokView>('dashboard');
  const [selectedDay, setSelectedDay] = useState<number>(1);
  const [newItemName, setNewItemName] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyFilledDays, setOnlyFilledDays] = useState(false);

  const daysInMonth = getDaysInMonth(monthKey);
  const activeDayNum = Math.min(Math.max(1, selectedDay), daysInMonth);

  const computedDays = useMemo(
    () => computeMonthDays(monthKey, monthData, prevMonthData),
    [monthKey, monthData, prevMonthData]
  );

  const activeDaySummary =
    computedDays.find((d) => d.day === activeDayNum) ?? computedDays[0];

  const monthlyTotals = useMemo(() => {
    const totalDibuat = Number(
      computedDays.reduce((s, d) => s + d.totalDibuat, 0).toFixed(2)
    );
    const totalPlu = Number(
      computedDays.reduce((s, d) => s + d.totalPlu, 0).toFixed(2)
    );
    const totalCocok = computedDays.reduce((s, d) => s + d.cocokCount, 0);
    const totalKurang = computedDays.reduce((s, d) => s + d.kurangCount, 0);
    const totalLebih = computedDays.reduce((s, d) => s + d.lebihCount, 0);
    const totalEvaluated = computedDays.reduce(
      (s, d) => s + d.evaluatedCount,
      0
    );
    const selisihBersih = Number(
      computedDays.reduce((s, d) => s + d.selisihBersih, 0).toFixed(2)
    );
    const filledDaysCount = computedDays.filter((d) => d.hasEntry).length;
    const akurasiPct =
      totalEvaluated > 0 ? (totalCocok / totalEvaluated) * 100 : null;

    return {
      totalDibuat,
      totalPlu,
      totalCocok,
      totalKurang,
      totalLebih,
      totalEvaluated,
      selisihBersih,
      filledDaysCount,
      akurasiPct,
    };
  }, [computedDays]);

  const visibleDays = useMemo(() => {
    if (!onlyFilledDays) return computedDays;
    const active = computedDays.filter((d) => d.hasEntry);
    return active.length > 0 ? active : computedDays.slice(0, 7);
  }, [computedDays, onlyFilledDays]);

  const dayRowLookup = useMemo(() => {
    const map = new Map<number, Map<string, ComputedDailyRow>>();
    for (const d of computedDays) {
      const inner = new Map<string, ComputedDailyRow>();
      for (const r of d.rows) {
        inner.set(r.row.id, r);
      }
      map.set(d.day, inner);
    }
    return map;
  }, [computedDays]);

  const itemMonthTotals = useMemo(() => {
    const totals = new Map<
      string,
      { totalBuat: number; totalPlu: number; selisihBersih: number; hasEval: boolean }
    >();
    for (const tpl of monthData.itemTemplates) {
      totals.set(tpl.id, {
        totalBuat: 0,
        totalPlu: 0,
        selisihBersih: 0,
        hasEval: false,
      });
    }
    for (const d of computedDays) {
      for (const r of d.rows) {
        const entry = totals.get(r.row.id);
        if (!entry) continue;
        entry.totalBuat = Number((entry.totalBuat + r.buat).toFixed(2));
        entry.totalPlu = Number((entry.totalPlu + (r.plu ?? 0)).toFixed(2));
        if (r.selisih !== null) {
          entry.selisihBersih = Number(
            (entry.selisihBersih + r.selisih).toFixed(2)
          );
          entry.hasEval = true;
        }
      }
    }
    return totals;
  }, [computedDays, monthData.itemTemplates]);

  const filteredTemplates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return monthData.itemTemplates;
    return monthData.itemTemplates.filter((t) =>
      t.name.toLowerCase().includes(q)
    );
  }, [monthData.itemTemplates, searchQuery]);

  const handleOpenDay = (day: number) => {
    setSelectedDay(day);
    setView('daily');
  };

  const handleUpdateDayCell = (
    day: number,
    itemId: string,
    patch: Partial<StockMonitoringItemRow>
  ) => {
    onUpdateMonthData(monthKey, (prev) => {
      const existingDay = prev.days[day] ?? {
        items: createStockMonitoringDayItems(prev.itemTemplates),
        updatedAt: new Date().toISOString(),
      };

      const existingIds = new Set(existingDay.items.map((i) => i.id));
      const baseItems = [
        ...existingDay.items,
        ...prev.itemTemplates
          .filter((t) => !existingIds.has(t.id))
          .map((t) => ({
            id: t.id,
            name: t.name,
            stokAwal: null,
            buat: null,
            stokAkhir: null,
            plu: null,
          })),
      ];

      const nextItems = baseItems.map((item) =>
        item.id === itemId ? { ...item, ...patch } : item
      );

      // Sync item rename across month templates so dashboard & other days reflect the same item name
      const nextTemplates =
        patch.name !== undefined
          ? prev.itemTemplates.map((t) =>
              t.id === itemId ? { ...t, name: patch.name! } : t
            )
          : prev.itemTemplates;

      return {
        ...prev,
        itemTemplates: nextTemplates,
        days: {
          ...prev.days,
          [day]: {
            items: nextItems,
            updatedAt: new Date().toISOString(),
          },
        },
      };
    });
  };

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newItemName.trim();
    if (!clean) return;

    const id = `ms_custom_${Date.now()}`;
    onUpdateMonthData(monthKey, (prev) => {
      const nextTemplates = [...prev.itemTemplates, { id, name: clean }];
      const nextDays: StockMonitoringMonthData['days'] = {};
      for (const [dKey, dVal] of Object.entries(prev.days)) {
        nextDays[Number(dKey)] = {
          ...dVal,
          items: [
            ...dVal.items,
            {
              id,
              name: clean,
              stokAwal: null,
              buat: null,
              stokAkhir: null,
              plu: null,
            },
          ],
        };
      }
      return {
        ...prev,
        itemTemplates: nextTemplates,
        days: nextDays,
      };
    });
    setNewItemName('');
  };

  const handleRemoveItem = (itemId: string) => {
    onUpdateMonthData(monthKey, (prev) => {
      if (prev.itemTemplates.length <= 1) return prev;
      const nextTemplates = prev.itemTemplates.filter((t) => t.id !== itemId);
      const nextDays: StockMonitoringMonthData['days'] = {};
      for (const [dKey, dVal] of Object.entries(prev.days)) {
        nextDays[Number(dKey)] = {
          ...dVal,
          items: dVal.items.filter((i) => i.id !== itemId),
        };
      }
      return {
        ...prev,
        itemTemplates: nextTemplates,
        days: nextDays,
      };
    });
  };

  return (
    <div className="space-y-5">
      {/* Header Toolbar */}
      <section className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <h1 className="text-base font-bold text-slate-900">
              {view === 'dashboard'
                ? 'Dashboard Stok Bulanan'
                : view === 'matrix'
                ? `Matriks Stok Harian (1–${daysInMonth})`
                : `Pengisian Stok Harian — Hari ${String(activeDayNum).padStart(
                    2,
                    '0'
                  )}`}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {view === 'daily'
                ? `${activeDaySummary.longDateLabel} · Rekap produksi (Buat), stok akhir, dan penjualan kasir (PLU)`
                : `${formatMonthLabel(monthKey)} · ${
                    monthlyTotals.filledDaysCount
                  } tanggal tersimpan · Semua tanggal otomatis tersimpan dan dapat dilihat.`}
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
              aria-label="Pilih bulan monitoring stok"
              className="min-h-[36px] px-3 py-1.5 text-xs font-semibold text-slate-900 bg-white border border-slate-300 rounded-lg focus:border-teal-600 outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1 p-1 bg-slate-200/80 rounded-lg">
            <button
              type="button"
              onClick={() => setView('dashboard')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                view === 'dashboard'
                  ? 'bg-white text-slate-900 shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Dashboard Bulanan
            </button>
            <button
              type="button"
              onClick={() => setView('matrix')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                view === 'matrix'
                  ? 'bg-white text-slate-900 shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Matriks Harian (1–{daysInMonth})
            </button>
            <button
              type="button"
              onClick={() => setView('daily')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                view === 'daily'
                  ? 'bg-white text-slate-900 shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Pengisian Harian (01–{daysInMonth})
            </button>
          </div>

          <button
            type="button"
            onClick={() =>
              exportMonitoringStokToExcel(monthKey, monthData, prevMonthData)
            }
            className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 text-xs font-semibold text-white bg-[#1e293b] hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Export Excel
          </button>
        </div>
      </section>

      {/* DASHBOARD VIEW */}
      {view === 'dashboard' && (
        <>
          {/* 5 KPI Cards */}
          <section className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-4">
            <div className="bg-white border border-slate-300/80 border-t-2 border-t-sky-600 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4">
              <div className="text-xs font-medium text-slate-500">
                Total Dibuat
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-sky-900 tabular-nums">
                {formatQty(monthlyTotals.totalDibuat)}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                Akumulasi produksi harian
              </div>
            </div>

            <div className="bg-white border border-slate-300/80 border-t-2 border-t-indigo-600 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4">
              <div className="text-xs font-medium text-slate-500">
                Total Terjual (PLU)
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-indigo-900 tabular-nums">
                {formatQty(monthlyTotals.totalPlu)}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                Akumulasi penjualan POS/kasir
              </div>
            </div>

            <div
              className={`bg-white border border-slate-300/80 border-t-2 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4 ${
                monthlyTotals.selisihBersih < 0
                  ? 'border-t-rose-600'
                  : monthlyTotals.selisihBersih > 0
                  ? 'border-t-emerald-600'
                  : 'border-t-slate-700'
              }`}
            >
              <div className="text-xs font-medium text-slate-500">
                Selisih Bersih
              </div>
              <div
                className={`mt-1 font-mono text-2xl font-bold tabular-nums ${
                  monthlyTotals.selisihBersih < 0
                    ? 'text-rose-600'
                    : monthlyTotals.selisihBersih > 0
                    ? 'text-emerald-700'
                    : 'text-slate-900'
                }`}
              >
                {monthlyTotals.selisihBersih > 0 ? '+' : ''}
                {formatQty(monthlyTotals.selisihBersih)}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                {monthlyTotals.selisihBersih < 0
                  ? 'Kurang bersih'
                  : monthlyTotals.selisihBersih > 0
                  ? 'Lebih bersih'
                  : 'Seimbang'}
              </div>
            </div>

            <div className="bg-white border border-slate-300/80 border-t-2 border-t-teal-600 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4">
              <div className="text-xs font-medium text-slate-500">
                Akurasi Bulan Ini
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-teal-700 tabular-nums">
                {formatPct(monthlyTotals.akurasiPct)}
              </div>
              <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
                {monthlyTotals.totalEvaluated > 0
                  ? `${monthlyTotals.totalCocok} dari ${monthlyTotals.totalEvaluated} baris cocok`
                  : 'Belum ada baris dihitung'}
              </div>
            </div>

            <div className="bg-white border border-slate-300/80 border-t-2 border-t-amber-500 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4 col-span-2 sm:col-span-1">
              <div className="text-xs font-medium text-slate-500">
                Hari Sudah Terisi
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {monthlyTotals.filledDaysCount}
              </div>
              <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
                dari {daysInMonth} hari bulan ini
              </div>
            </div>
          </section>

          {/* Daily Summary Table */}
          <section className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl overflow-hidden">
            <div className="px-4 py-3 bg-[#1e293b] text-white flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-bold tracking-wide uppercase">
                Rekapitulasi Harian Stok ({formatMonthLabel(monthKey)})
              </h2>
              <span className="text-[11px] text-slate-300 font-mono tabular-nums">
                {monthData.itemTemplates.length} item dipantau · Klik nomor hari untuk input
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-300 text-slate-700 font-bold">
                    <th className="py-2.5 px-3 text-center w-14">Hari</th>
                    <th className="py-2.5 px-3 text-left min-w-[110px]">
                      Tanggal
                    </th>
                    <th className="py-2.5 px-2.5 text-center w-14">Item</th>
                    <th className="py-2.5 px-2.5 text-right w-24">Stok awal</th>
                    <th className="py-2.5 px-2.5 text-right w-20 bg-sky-100/70 text-sky-900">Dibuat</th>
                    <th className="py-2.5 px-2.5 text-right w-20">Jumlah</th>
                    <th className="py-2.5 px-2.5 text-right w-24 bg-emerald-100/80 text-emerald-900">
                      Stok akhir
                    </th>
                    <th className="py-2.5 px-2.5 text-right w-24 bg-indigo-100/70 text-indigo-900">
                      Terjual (PLU)
                    </th>
                    <th className="py-2.5 px-2 text-center w-16">Cocok</th>
                    <th className="py-2.5 px-2 text-center w-16">Kurang</th>
                    <th className="py-2.5 px-2 text-center w-16">Lebih</th>
                    <th className="py-2.5 px-2.5 text-right w-24">
                      Selisih bersih
                    </th>
                    <th className="py-2.5 pl-2.5 pr-4 text-right w-20">
                      Akurasi
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80">
                  {computedDays.map((d) => (
                    <tr
                      key={d.day}
                      className={`transition-colors ${
                        d.hasEntry
                          ? 'bg-teal-50/55 hover:bg-teal-100/55'
                          : 'odd:bg-white even:bg-slate-50/85 hover:bg-sky-50/55'
                      }`}
                    >
                      <td className="py-1.5 px-3 text-center font-mono">
                        <button
                          type="button"
                          onClick={() => handleOpenDay(d.day)}
                          title={`Buka pengisian stok Hari ${String(d.day).padStart(2, '0')}`}
                          className="font-bold text-teal-700 hover:text-teal-900 hover:underline px-1.5 py-0.5 rounded"
                        >
                          {d.day}
                        </button>
                      </td>
                      <td className="py-1.5 px-3 text-slate-700 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleOpenDay(d.day)}
                          className="hover:text-teal-700 hover:underline text-left"
                        >
                          {d.shortDateLabel}
                        </button>
                      </td>
                      <td className="py-1.5 px-2.5 text-center font-mono tabular-nums text-slate-600">
                        {d.itemCount}
                      </td>
                      <td className="py-1.5 px-2.5 text-right font-mono tabular-nums text-slate-700">
                        {formatQty(d.totalStokAwal)}
                      </td>
                      <td className="py-1.5 px-2.5 text-right font-mono tabular-nums text-slate-800 font-medium">
                        {formatQty(d.totalDibuat)}
                      </td>
                      <td className="py-1.5 px-2.5 text-right font-mono tabular-nums text-slate-800">
                        {formatQty(d.totalJumlah)}
                      </td>
                      <td className="py-1.5 px-2.5 text-right font-mono tabular-nums text-slate-700">
                        {formatQty(d.totalStokAkhir)}
                      </td>
                      <td className="py-1.5 px-2.5 text-right font-mono tabular-nums text-slate-800 font-medium">
                        {formatQty(d.totalPlu)}
                      </td>
                      <td className="py-1.5 px-2 text-center font-mono tabular-nums text-emerald-700 font-medium">
                        {d.cocokCount}
                      </td>
                      <td
                        className={`py-1.5 px-2 text-center font-mono tabular-nums font-medium ${
                          d.kurangCount > 0 ? 'text-rose-600' : 'text-slate-500'
                        }`}
                      >
                        {d.kurangCount}
                      </td>
                      <td
                        className={`py-1.5 px-2 text-center font-mono tabular-nums font-medium ${
                          d.lebihCount > 0 ? 'text-amber-600' : 'text-slate-500'
                        }`}
                      >
                        {d.lebihCount}
                      </td>
                      <td
                        className={`py-1.5 px-2.5 text-right font-mono tabular-nums font-semibold ${
                          d.selisihBersih < 0
                            ? 'text-rose-600'
                            : d.selisihBersih > 0
                            ? 'text-emerald-700'
                            : 'text-slate-700'
                        }`}
                      >
                        {d.selisihBersih > 0 ? '+' : ''}
                        {formatQty(d.selisihBersih)}
                      </td>
                      <td className="py-1.5 pl-2.5 pr-4 text-right font-mono tabular-nums text-slate-600">
                        {d.akurasiPct !== null ? formatPct(d.akurasiPct) : ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-[#1e293b] text-white font-bold">
                    <td className="py-2.5 px-3 text-center">TOTAL</td>
                    <td className="py-2.5 px-3"></td>
                    <td className="py-2.5 px-2.5 text-center font-mono tabular-nums">
                      {monthData.itemTemplates.length}
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-mono text-slate-300">
                      -
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-mono tabular-nums">
                      {formatQty(monthlyTotals.totalDibuat)}
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-mono text-slate-300">
                      -
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-mono text-slate-300">
                      -
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-mono tabular-nums">
                      {formatQty(monthlyTotals.totalPlu)}
                    </td>
                    <td className="py-2.5 px-2 text-center font-mono tabular-nums">
                      {monthlyTotals.totalCocok}
                    </td>
                    <td className="py-2.5 px-2 text-center font-mono tabular-nums">
                      {monthlyTotals.totalKurang}
                    </td>
                    <td className="py-2.5 px-2 text-center font-mono tabular-nums">
                      {monthlyTotals.totalLebih}
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-mono tabular-nums">
                      {monthlyTotals.selisihBersih > 0 ? '+' : ''}
                      {formatQty(monthlyTotals.selisihBersih)}
                    </td>
                    <td className="py-2.5 pl-2.5 pr-4 text-right font-mono tabular-nums">
                      {monthlyTotals.akurasiPct !== null
                        ? formatPct(monthlyTotals.akurasiPct)
                        : ''}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </section>

          {/* 2 Charts */}
          <section className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            <DibuatVsTerjualChart days={computedDays} />
            <SelisihBersihChart days={computedDays} />
          </section>
        </>
      )}

      {/* DAILY ENTRY VIEW */}
      {view === 'daily' && (
        <>
          {/* Day Navigation & Formula Reference */}
          <section className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setView('dashboard')}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Dashboard
              </button>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={activeDayNum <= 1}
                  onClick={() => setSelectedDay(Math.max(1, activeDayNum - 1))}
                  aria-label="Hari sebelumnya"
                  className="min-h-[36px] px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-40 rounded-lg transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                <select
                  value={activeDayNum}
                  onChange={(e) => setSelectedDay(Number(e.target.value))}
                  aria-label="Pilih hari"
                  className="min-h-[36px] px-3 py-1.5 text-xs font-bold text-slate-900 bg-white border border-slate-300 rounded-lg focus:border-teal-600 outline-none"
                >
                  {computedDays.map((d) => (
                    <option key={d.day} value={d.day}>
                      Hari {String(d.day).padStart(2, '0')} — {d.shortDateLabel}
                      {d.hasEntry ? ' •' : ''}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  disabled={activeDayNum >= daysInMonth}
                  onClick={() =>
                    setSelectedDay(Math.min(daysInMonth, activeDayNum + 1))
                  }
                  aria-label="Hari berikutnya"
                  className="min-h-[36px] px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-40 rounded-lg transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="text-xs text-slate-600 leading-relaxed">
              <span>
                <strong className="text-slate-800">Stok awal</strong> = Stok akhir
                hari sebelumnya
              </span>
              <span className="mx-2 text-slate-300">|</span>
              <span>
                <strong className="text-slate-800">Jumlah</strong> = Stok awal +
                Buat
              </span>
              <span className="mx-2 text-slate-300">|</span>
              <span>
                <strong className="text-slate-800">Selisih</strong> = (Stok akhir
                + PLU) − Jumlah
              </span>
              <span className="mx-2 text-slate-300">|</span>
              <span className="text-slate-500">
                PLU = terjual menurut kasir/POS
              </span>
            </div>
          </section>

          {/* Daily Sheet Table */}
          <section className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl overflow-hidden">
            <div className="px-4 py-3 bg-[#1e293b] text-white flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xs font-bold tracking-wide uppercase">
                  Pengisian Stok Harian — Hari{' '}
                  {String(activeDayNum).padStart(2, '0')} (
                  {activeDaySummary.longDateLabel})
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-[11px] font-mono tabular-nums text-slate-200">
                <span>Cocok: <strong className="text-emerald-300">{activeDaySummary.cocokCount}</strong></span>
                <span>Kurang: <strong className="text-rose-300">{activeDaySummary.kurangCount}</strong></span>
                <span>Lebih: <strong className="text-amber-300">{activeDaySummary.lebihCount}</strong></span>
                <span>
                  Akurasi: <strong className="text-teal-300">{formatPct(activeDaySummary.akurasiPct)}</strong>
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-300 text-slate-700 font-bold">
                    <th className="py-2.5 pl-4 pr-2 text-center w-12">No</th>
                    <th className="py-2.5 px-3 text-left min-w-[200px]">
                      Nama item
                    </th>
                    <th
                      className="py-2.5 px-2 text-right w-28"
                      title="Otomatis dari Stok akhir hari sebelumnya"
                    >
                      Stok awal
                    </th>
                    <th className="py-2.5 px-2 text-right w-24 bg-sky-100/70 text-sky-900">Buat</th>
                    <th className="py-2.5 px-2.5 text-right w-24">Jumlah</th>
                    <th className="py-2.5 px-2 text-right w-24 bg-emerald-100/80 text-emerald-900">Stok akhir</th>
                    <th className="py-2.5 px-2 text-right w-24 bg-indigo-100/70 text-indigo-900">PLU</th>
                    <th className="py-2.5 px-2.5 text-right w-24">Selisih</th>
                    <th className="py-2.5 px-3 text-left w-32">Keterangan</th>
                    <th className="py-2.5 pr-3 w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80">
                  {activeDaySummary.rows.map((item, idx) => (
                    <tr
                      key={item.row.id}
                      className="odd:bg-white even:bg-slate-50/85 hover:bg-sky-50/55 transition-colors"
                    >
                      <td className="py-1.5 pl-4 pr-2 text-center font-mono text-slate-500 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="py-1.5 px-3">
                        <input
                          type="text"
                          value={item.row.name}
                          aria-label={`Nama item baris ${idx + 1}`}
                          onChange={(e) =>
                            handleUpdateDayCell(activeDayNum, item.row.id, {
                              name: e.target.value,
                            })
                          }
                          className="w-full min-h-[34px] px-2 py-1 text-xs font-medium text-slate-900 bg-transparent border border-transparent hover:border-slate-300 focus:border-teal-600 focus:bg-white rounded outline-none"
                        />
                      </td>
                      <td className="py-1.5 px-2.5 text-right font-mono tabular-nums">
                        {activeDayNum === 1 && item.prevStokAkhir === null ? (
                          <NullableDecimalInput
                            value={item.row.stokAwal}
                            placeholder="0"
                            ariaLabel={`Stok awal ${item.row.name}`}
                            title="Stok awal Hari 01 (belum ada stok akhir bulan sebelumnya)"
                            onCommit={(nextVal) =>
                              handleUpdateDayCell(activeDayNum, item.row.id, {
                                stokAwal: nextVal,
                              })
                            }
                            className="w-full min-h-[34px] px-2 py-1 text-right font-mono tabular-nums bg-white border border-slate-300 text-slate-900 rounded focus:border-teal-600 outline-none"
                          />
                        ) : (
                          <span
                            title={
                              activeDayNum === 1
                                ? `Otomatis dari Stok akhir akhir bulan sebelumnya (${formatQty(
                                    item.effectiveStokAwal
                                  )})`
                                : item.prevStokAkhir !== null
                                ? `Otomatis dari Stok akhir Hari ${String(
                                    activeDayNum - 1
                                  ).padStart(2, '0')} (${formatQty(
                                    item.prevStokAkhir
                                  )})`
                                : `Otomatis dari Stok akhir Hari ${String(
                                    activeDayNum - 1
                                  ).padStart(2, '0')} (belum diisi)`
                            }
                            className={`inline-block font-semibold ${
                              item.prevStokAkhir !== null
                                ? 'text-slate-800'
                                : 'text-slate-400'
                            }`}
                          >
                            {formatQty(item.effectiveStokAwal)}
                          </span>
                        )}
                      </td>
                      <td className="py-1.5 px-2">
                        <NullableDecimalInput
                          value={item.row.buat}
                          placeholder=""
                          ariaLabel={`Buat ${item.row.name}`}
                          onCommit={(nextVal) =>
                            handleUpdateDayCell(activeDayNum, item.row.id, {
                              buat: nextVal,
                            })
                          }
                          className="w-full min-h-[34px] px-2 py-1 text-right font-mono tabular-nums bg-white border border-sky-300 text-slate-900 rounded focus:border-teal-600 outline-none"
                        />
                      </td>
                      <td className="py-1.5 px-2.5 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatQty(item.jumlah)}
                      </td>
                      <td className="py-1.5 px-2">
                        <NullableDecimalInput
                          value={item.row.stokAkhir}
                          placeholder=""
                          ariaLabel={`Stok akhir ${item.row.name}`}
                          onCommit={(nextVal) =>
                            handleUpdateDayCell(activeDayNum, item.row.id, {
                              stokAkhir: nextVal,
                            })
                          }
                          className="w-full min-h-[34px] px-2 py-1 text-right font-mono tabular-nums bg-white border border-emerald-400/80 text-slate-900 rounded focus:border-teal-600 outline-none"
                        />
                      </td>
                      <td className="py-1.5 px-2">
                        <NullableDecimalInput
                          value={item.row.plu}
                          placeholder=""
                          ariaLabel={`PLU terjual ${item.row.name}`}
                          onCommit={(nextVal) =>
                            handleUpdateDayCell(activeDayNum, item.row.id, {
                              plu: nextVal,
                            })
                          }
                          className="w-full min-h-[34px] px-2 py-1 text-right font-mono tabular-nums bg-white border border-indigo-300 text-slate-900 rounded focus:border-teal-600 outline-none"
                        />
                      </td>
                      <td
                        className={`py-1.5 px-2.5 text-right font-mono tabular-nums font-semibold ${
                          item.selisih === null
                            ? 'text-slate-400'
                            : item.selisih < 0
                            ? 'text-rose-600'
                            : item.selisih > 0
                            ? 'text-emerald-700'
                            : 'text-slate-800'
                        }`}
                      >
                        {item.selisih === null
                          ? ''
                          : `${item.selisih > 0 ? '+' : ''}${formatQty(
                              item.selisih
                            )}`}
                      </td>
                      <td className="py-1.5 px-3">
                        {item.status === 'belum' && (
                          <span className="italic text-slate-400">
                            Belum dihitung
                          </span>
                        )}
                        {item.status === 'cocok' && (
                          <span className="font-semibold text-emerald-700">
                            Cocok
                          </span>
                        )}
                        {item.status === 'kurang' && (
                          <span className="font-semibold text-rose-600">
                            Kurang
                          </span>
                        )}
                        {item.status === 'lebih' && (
                          <span className="font-semibold text-amber-700">
                            Lebih
                          </span>
                        )}
                      </td>
                      <td className="py-1.5 pr-3 text-right">
                        {monthData.itemTemplates.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(item.row.id)}
                            title="Hapus item dari daftar monitoring"
                            aria-label={`Hapus ${item.row.name}`}
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-800 font-bold text-white">
                    <td colSpan={2} className="py-2.5 px-4 text-right">
                      TOTAL HARI {String(activeDayNum).padStart(2, '0')}
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-mono tabular-nums">
                      {formatQty(activeDaySummary.totalStokAwal)}
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-mono tabular-nums">
                      {formatQty(activeDaySummary.totalDibuat)}
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-mono tabular-nums">
                      {formatQty(activeDaySummary.totalJumlah)}
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-mono tabular-nums">
                      {formatQty(activeDaySummary.totalStokAkhir)}
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-mono tabular-nums">
                      {formatQty(activeDaySummary.totalPlu)}
                    </td>
                      <td
                        className={`py-2.5 px-2.5 text-right font-mono tabular-nums ${
                          activeDaySummary.selisihBersih < 0
                            ? 'text-rose-300'
                            : activeDaySummary.selisihBersih > 0
                            ? 'text-emerald-300'
                            : 'text-white'
                        }`}
                      >
                        {activeDaySummary.evaluatedCount > 0
                          ? `${activeDaySummary.selisihBersih > 0 ? '+' : ''}${formatQty(
                              activeDaySummary.selisihBersih
                            )}`
                          : '—'}
                      </td>
                      <td colSpan={2} className="py-2.5 px-3 text-xs font-medium text-teal-300">
                        {activeDaySummary.evaluatedCount > 0
                          ? `Akurasi ${formatPct(activeDaySummary.akurasiPct)}`
                          : 'Belum dihitung'}
                      </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <form
              onSubmit={handleAddItem}
              className="flex flex-wrap items-center gap-2 px-4 py-3 border-t border-slate-200 bg-slate-50/70"
            >
              <input
                type="text"
                value={newItemName}
                onChange={(e) => setNewItemName(e.target.value)}
                placeholder="Tambah item baru di daftar monitoring stok..."
                className="flex-1 min-w-[220px] min-h-[36px] px-3 py-1.5 text-sm bg-white border border-slate-200 rounded-lg focus:border-teal-600 outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 min-h-[36px] px-4 py-1.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Item
              </button>
            </form>
          </section>
        </>
      )}

      {/* MATRIX VIEW (1..31 like Monitoring Belanja) */}
      {view === 'matrix' && (
        <>
          <div className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-3 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari item di matriks monitoring stok..."
                className="w-full min-h-[36px] pl-9 pr-8 py-1.5 text-sm bg-white border border-slate-300 rounded-lg focus:border-teal-600 outline-none"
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

            <div className="flex flex-wrap items-center gap-3 text-xs">
              <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 select-none">
                <input
                  type="checkbox"
                  checked={onlyFilledDays}
                  onChange={(e) => setOnlyFilledDays(e.target.checked)}
                  className="rounded border-slate-300 text-teal-600 focus:ring-teal-600"
                />
                Hanya tanggal terisi ({monthlyTotals.filledDaysCount})
              </label>
            </div>
          </div>

          <section className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl overflow-hidden">
            <div className="px-4 py-3 bg-[#1e293b] text-white flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-bold tracking-wide uppercase">
                Matriks Stok Harian ({formatMonthLabel(monthKey)})
              </h2>
              <span className="text-[11px] text-slate-300 font-mono tabular-nums">
                Klik judul Tgl 1–{daysInMonth} untuk membuka sheet harian · Stok awal otomatis dari Stok akhir hari sebelumnya
              </span>
            </div>

            <div className="overflow-x-auto">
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
                      className="sticky left-10 z-20 bg-slate-100 border-r border-slate-300 py-2 px-3 min-w-[190px] text-left"
                    >
                      Nama Item
                    </th>
                    {visibleDays.map((d) => (
                      <th
                        key={d.day}
                        colSpan={5}
                        className={`border-r border-slate-300 py-1.5 px-2 text-center ${
                          d.hasEntry ? 'bg-teal-100/75 text-teal-950' : 'bg-slate-100'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleOpenDay(d.day)}
                          title={`Buka pengisian harian ${d.shortDateLabel}`}
                          className="hover:text-teal-700 hover:underline font-mono font-bold tabular-nums"
                        >
                          Tgl {d.day}
                        </button>
                      </th>
                    ))}
                    <th
                      colSpan={3}
                      className="bg-slate-200/80 py-1.5 px-2 text-center font-bold text-slate-900"
                    >
                      Total Bulan Ini
                    </th>
                  </tr>
                  <tr className="border-b border-slate-300 bg-slate-100 text-[11px] text-slate-600 font-semibold">
                    {visibleDays.map((d) => (
                      <React.Fragment key={d.day}>
                        <th
                          title="Otomatis dari Stok akhir hari sebelumnya"
                          className="border-r border-slate-200 py-1 px-1.5 w-12 text-right"
                        >
                          Awal
                        </th>
                        <th className="border-r border-slate-200 py-1 px-1.5 w-14 text-right bg-sky-100/60 text-sky-900">
                          Buat
                        </th>
                        <th className="border-r border-slate-200 py-1 px-1.5 w-14 text-right bg-emerald-100/70 text-emerald-900">
                          Akhir
                        </th>
                        <th className="border-r border-slate-200 py-1 px-1.5 w-14 text-right bg-indigo-100/60 text-indigo-900">
                          PLU
                        </th>
                        <th className="border-r border-slate-300 py-1 px-1.5 w-14 text-right">
                          Selisih
                        </th>
                      </React.Fragment>
                    ))}
                    <th className="bg-slate-200/60 border-r border-slate-300 py-1 px-2 w-16 text-right">
                      Buat
                    </th>
                    <th className="bg-slate-200/60 border-r border-slate-300 py-1 px-2 w-16 text-right">
                      PLU
                    </th>
                    <th className="bg-slate-200/60 py-1 px-2.5 w-20 text-right">
                      Selisih
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80">
                  {filteredTemplates.length === 0 ? (
                    <tr>
                      <td
                        colSpan={2 + visibleDays.length * 5 + 3}
                        className="py-10 px-4 text-center text-sm text-slate-500"
                      >
                        Tidak ada item yang cocok dengan pencarian.
                      </td>
                    </tr>
                  ) : (
                    filteredTemplates.map((tpl, idx) => {
                      const monthSum = itemMonthTotals.get(tpl.id) ?? {
                        totalBuat: 0,
                        totalPlu: 0,
                        selisihBersih: 0,
                        hasEval: false,
                      };
                      return (
                        <tr
                          key={tpl.id}
                          className="group odd:bg-white even:bg-slate-50/85 hover:bg-sky-50/55 transition-colors"
                        >
                          <td className="sticky left-0 z-10 bg-white group-even:bg-slate-50 group-hover:bg-sky-50 border-r border-slate-200 py-1.5 px-2.5 text-center font-mono text-slate-500 tabular-nums transition-colors">
                            {idx + 1}
                          </td>
                          <td className="sticky left-10 z-10 bg-white group-even:bg-slate-50 group-hover:bg-sky-50 border-r border-slate-200 py-1.5 px-3 font-medium text-slate-800 whitespace-nowrap transition-colors">
                            <div className="flex items-center justify-between gap-2">
                              <span>{tpl.name}</span>
                              {monthData.itemTemplates.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveItem(tpl.id)}
                                  title="Hapus item dari daftar monitoring"
                                  aria-label={`Hapus ${tpl.name}`}
                                  className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors shrink-0"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                          {visibleDays.map((d) => {
                            const cell = dayRowLookup.get(d.day)?.get(tpl.id);
                            if (!cell) return null;
                            return (
                              <React.Fragment key={d.day}>
                                <td className="border-r border-slate-100 p-0.5 text-right font-mono tabular-nums bg-slate-50/60">
                                  {d.day === 1 && cell.prevStokAkhir === null ? (
                                    <NullableDecimalInput
                                      value={cell.row.stokAwal}
                                      placeholder="0"
                                      ariaLabel={`Stok awal ${tpl.name} Tgl ${d.day}`}
                                      onCommit={(nextVal) =>
                                        handleUpdateDayCell(d.day, tpl.id, {
                                          stokAwal: nextVal,
                                        })
                                      }
                                      className="w-full px-1 py-1 text-right font-mono tabular-nums bg-white text-slate-900 rounded outline-none focus:ring-1 focus:ring-teal-600"
                                    />
                                  ) : (
                                    <span
                                      className={`px-1.5 py-1 inline-block ${
                                        cell.prevStokAkhir !== null
                                          ? 'text-slate-700 font-medium'
                                          : 'text-slate-400'
                                      }`}
                                    >
                                      {formatQty(cell.effectiveStokAwal)}
                                    </span>
                                  )}
                                </td>
                                <td className="border-r border-slate-100 p-0.5">
                                  <NullableDecimalInput
                                    value={cell.row.buat}
                                    placeholder="—"
                                    ariaLabel={`Buat ${tpl.name} Tgl ${d.day}`}
                                    onCommit={(nextVal) =>
                                      handleUpdateDayCell(d.day, tpl.id, {
                                        buat: nextVal,
                                      })
                                    }
                                    className={`w-full px-1 py-1 text-right font-mono tabular-nums rounded outline-none transition-colors ${
                                      cell.row.buat !== null && cell.row.buat !== undefined
                                        ? 'bg-sky-50/70 text-sky-900 font-medium focus:bg-white focus:ring-1 focus:ring-teal-600'
                                        : 'bg-transparent text-slate-900 focus:bg-white focus:ring-1 focus:ring-teal-600'
                                    }`}
                                  />
                                </td>
                                <td className="border-r border-slate-100 p-0.5">
                                  <NullableDecimalInput
                                    value={cell.row.stokAkhir}
                                    placeholder="—"
                                    ariaLabel={`Stok akhir ${tpl.name} Tgl ${d.day}`}
                                    onCommit={(nextVal) =>
                                      handleUpdateDayCell(d.day, tpl.id, {
                                        stokAkhir: nextVal,
                                      })
                                    }
                                    className={`w-full px-1 py-1 text-right font-mono tabular-nums rounded outline-none transition-colors ${
                                      cell.row.stokAkhir !== null && cell.row.stokAkhir !== undefined
                                        ? 'bg-emerald-50/70 text-emerald-900 font-medium focus:bg-white focus:ring-1 focus:ring-teal-600'
                                        : 'bg-transparent text-slate-900 focus:bg-white focus:ring-1 focus:ring-teal-600'
                                    }`}
                                  />
                                </td>
                                <td className="border-r border-slate-100 p-0.5">
                                  <NullableDecimalInput
                                    value={cell.row.plu}
                                    placeholder="—"
                                    ariaLabel={`PLU ${tpl.name} Tgl ${d.day}`}
                                    onCommit={(nextVal) =>
                                      handleUpdateDayCell(d.day, tpl.id, {
                                        plu: nextVal,
                                      })
                                    }
                                    className={`w-full px-1 py-1 text-right font-mono tabular-nums rounded outline-none transition-colors ${
                                      cell.row.plu !== null && cell.row.plu !== undefined
                                        ? 'bg-indigo-50/70 text-indigo-900 font-medium focus:bg-white focus:ring-1 focus:ring-teal-600'
                                        : 'bg-transparent text-slate-900 focus:bg-white focus:ring-1 focus:ring-teal-600'
                                    }`}
                                  />
                                </td>
                                <td
                                  className={`border-r border-slate-200 py-1 px-1.5 text-right font-mono tabular-nums font-semibold ${
                                    cell.selisih === null
                                      ? 'text-slate-300'
                                      : cell.selisih < 0
                                      ? 'text-rose-600'
                                      : cell.selisih > 0
                                      ? 'text-emerald-700'
                                      : 'text-slate-700'
                                  }`}
                                >
                                  {cell.selisih === null
                                    ? '—'
                                    : `${cell.selisih > 0 ? '+' : ''}${formatQty(
                                        cell.selisih
                                      )}`}
                                </td>
                              </React.Fragment>
                            );
                          })}
                          <td className="bg-slate-100/70 border-r border-slate-200 py-1.5 px-2 text-right font-mono tabular-nums font-semibold text-sky-900">
                            {formatQty(monthSum.totalBuat)}
                          </td>
                          <td className="bg-slate-100/70 border-r border-slate-200 py-1.5 px-2 text-right font-mono tabular-nums font-semibold text-indigo-900">
                            {formatQty(monthSum.totalPlu)}
                          </td>
                          <td
                            className={`bg-slate-50 py-1.5 px-2.5 text-right font-mono tabular-nums font-bold ${
                              !monthSum.hasEval
                                ? 'text-slate-400'
                                : monthSum.selisihBersih < 0
                                ? 'text-rose-600'
                                : monthSum.selisihBersih > 0
                                ? 'text-emerald-700'
                                : 'text-slate-800'
                            }`}
                          >
                            {monthSum.hasEval
                              ? `${
                                  monthSum.selisihBersih > 0 ? '+' : ''
                                }${formatQty(monthSum.selisihBersih)}`
                              : '—'}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                <tfoot>
                  <tr className="bg-[#1e293b] text-white font-bold">
                    <td className="sticky left-0 z-10 bg-[#1e293b] border-r border-slate-700 py-2.5 px-2.5 text-center">
                      —
                    </td>
                    <td className="sticky left-10 z-10 bg-[#1e293b] border-r border-slate-700 py-2.5 px-3 text-left">
                      TOTAL HARIAN
                    </td>
                    {visibleDays.map((d) => (
                      <React.Fragment key={d.day}>
                        <td className="border-r border-slate-700 py-2.5 px-1.5 text-right font-mono tabular-nums text-slate-300">
                          {formatQty(d.totalStokAwal)}
                        </td>
                        <td className="border-r border-slate-700 py-2.5 px-1.5 text-right font-mono tabular-nums">
                          {formatQty(d.totalDibuat)}
                        </td>
                        <td className="border-r border-slate-700 py-2.5 px-1.5 text-right font-mono tabular-nums text-slate-300">
                          {formatQty(d.totalStokAkhir)}
                        </td>
                        <td className="border-r border-slate-700 py-2.5 px-1.5 text-right font-mono tabular-nums">
                          {formatQty(d.totalPlu)}
                        </td>
                        <td className="border-r border-slate-600 py-2.5 px-1.5 text-right font-mono tabular-nums">
                          {d.evaluatedCount > 0
                            ? `${d.selisihBersih > 0 ? '+' : ''}${formatQty(
                                d.selisihBersih
                              )}`
                            : '—'}
                        </td>
                      </React.Fragment>
                    ))}
                    <td className="border-r border-slate-700 py-2.5 px-2 text-right font-mono tabular-nums">
                      {formatQty(monthlyTotals.totalDibuat)}
                    </td>
                    <td className="border-r border-slate-700 py-2.5 px-2 text-right font-mono tabular-nums">
                      {formatQty(monthlyTotals.totalPlu)}
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-mono tabular-nums">
                      {monthlyTotals.totalEvaluated > 0
                        ? `${
                            monthlyTotals.selisihBersih > 0 ? '+' : ''
                          }${formatQty(monthlyTotals.selisihBersih)}`
                        : '—'}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <form
              onSubmit={handleAddItem}
              className="flex flex-wrap items-center gap-2 px-4 py-3 border-t border-slate-200 bg-slate-50/70"
            >
              <input
                type="text"
                value={newItemName}
                onChange={(e) => setNewItemName(e.target.value)}
                placeholder="Tambah item baru di daftar monitoring stok..."
                className="flex-1 min-w-[220px] min-h-[36px] px-3 py-1.5 text-sm bg-white border border-slate-200 rounded-lg focus:border-teal-600 outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 min-h-[36px] px-4 py-1.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Item
              </button>
            </form>
          </section>
        </>
      )}
    </div>
  );
};
