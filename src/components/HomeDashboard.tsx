import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Search,
  X,
} from 'lucide-react';
import {
  CATEGORIES,
  formatIndonesianDateLabel,
  formatMonthLabel,
} from '../data/catalog';
import { createDefaultKaryawanAndRusakData } from '../data/karyawanCatalog';
import { createDefaultMatangSambalMonthData } from '../data/matangSambalCatalog';
import { createDefaultStockMonitoringMonthData } from '../data/monitoringStokCatalog';
import {
  ActiveTab,
  CategoryId,
  DailyShoppingSheet,
  HppLaukData,
  HppRecipe,
  HppSambalData,
  KaryawanAndRusakStore,
  MatangSambalStore,
  MonthlyStockStore,
  NaskotPackage,
  PriceListItem,
  StockMonitoringStore,
} from '../types';
import { computeSheetTotals, formatQty, formatRupiah } from '../utils/format';
import {
  buildMonthlyReport,
  getPreviousMonthKey,
  sheetHasShoppingData,
} from '../utils/monthly';
import { computeKaryawanRusakSummary } from './BahanBakuRusakKaryawan';
import { computeHppLauk } from './HppLauk';
import { computeNaskotPackages } from './HppNaskot';
import { computeLalapanAndRataSambal } from './HppSambal';
import { computeHppRecipes } from './HppSayuran';
import { computeMonthDays } from './MonitoringStok';
import { computeMatangSambalSummary } from './StokAkhirMatangSambal';

interface HomeDashboardProps {
  activeSheet: DailyShoppingSheet;
  sheets: DailyShoppingSheet[];
  monthlyStockStore: MonthlyStockStore;
  matangSambalStore: MatangSambalStore;
  karyawanRusakStore: KaryawanAndRusakStore;
  monitoringStokStore: StockMonitoringStore;
  daftarHargaItems: PriceListItem[];
  hppSayuranRecipes: HppRecipe[];
  hppSambalData: HppSambalData;
  hppLaukData: HppLaukData;
  hppNaskotPackages: NaskotPackage[];
  onSelectSheet: (sheetId: string) => void;
  onOpenDate: (dateISO: string) => void;
  onNavigate: (tab: ActiveTab, targetMonthKey?: string) => void;
}

function shiftDateISO(dateISO: string, deltaDays: number): string {
  const dt = new Date(`${dateISO}T12:00:00`);
  if (Number.isNaN(dt.getTime())) return dateISO;
  dt.setDate(dt.getDate() + deltaDays);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

interface DonutSegment {
  id: string;
  label: string;
  value: number;
  color: string;
  hint?: string;
}

function formatCompactRupiah(value: number): { main: string; suffix: string } {
  const abs = Math.abs(Math.round(value));
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000_000) {
    const m = (abs / 1_000_000_000)
      .toFixed(abs % 1_000_000_000 === 0 ? 0 : 2)
      .replace('.', ',');
    return { main: `${sign}${m}`, suffix: 'M' };
  }
  if (abs >= 1_000_000) {
    const jt = (abs / 1_000_000)
      .toFixed(abs % 1_000_000 === 0 ? 0 : 2)
      .replace('.', ',');
    return { main: `${sign}${jt}`, suffix: 'Jt' };
  }
  if (abs >= 1_000) {
    const k = Math.round(abs / 1_000);
    return {
      main: `${sign}${new Intl.NumberFormat('id-ID').format(k)}`,
      suffix: 'Rb',
    };
  }
  return { main: `${sign}${abs}`, suffix: 'Rp' };
}

function computeDeltaPct(current: number, previous: number): number | null {
  if (previous <= 0) return current > 0 ? null : 0;
  return Number((((current - previous) / previous) * 100).toFixed(1));
}

const InteractiveDonutChart: React.FC<{
  segments: DonutSegment[];
  centerLabel: string;
  size?: number;
  strokeWidth?: number;
}> = ({ segments, centerLabel, size = 184, strokeWidth = 26 }) => {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const nonZeroSegments = segments.filter((s) => s.value > 0);
  const total = nonZeroSegments.reduce((acc, s) => acc + s.value, 0);

  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const cx = size / 2;
  const cy = size / 2;

  const activeSegment =
    hoveredId !== null
      ? nonZeroSegments.find((s) => s.id === hoveredId) ?? null
      : null;

  const centerCompact = formatCompactRupiah(
    activeSegment ? activeSegment.value : total
  );
  const activePct =
    activeSegment && total > 0
      ? ((activeSegment.value / total) * 100).toFixed(1).replace('.', ',')
      : null;

  let cumulativeFraction = 0;

  return (
    <div className="@container w-full">
      <div className="flex flex-col @[460px]:flex-row items-center gap-4 @[460px]:gap-5">
        <div
          className="relative shrink-0"
          style={{ width: size, height: size }}
        >
          <svg
            width={size}
            height={size}
            viewBox={`0 0 ${size} ${size}`}
            role="img"
            aria-label={centerLabel}
            className="-rotate-90"
          >
            {/* Base Ring */}
            <circle
              cx={cx}
              cy={cy}
              r={radius}
              fill="none"
              stroke="#e2e8f0"
              strokeWidth={strokeWidth}
            />
            {total > 0 &&
              nonZeroSegments.map((seg) => {
                const fraction = seg.value / total;
                const gapPx = nonZeroSegments.length > 1 ? 2.5 : 0;
                const arcLength = Math.max(
                  0,
                  fraction * circumference - gapPx
                );
                const offset = -cumulativeFraction * circumference;
                cumulativeFraction += fraction;
                const isHighlighted = hoveredId === seg.id;
                const isDimmed = hoveredId !== null && !isHighlighted;

                return (
                  <circle
                    key={seg.id}
                    cx={cx}
                    cy={cy}
                    r={radius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth={isHighlighted ? strokeWidth + 4 : strokeWidth}
                    strokeDasharray={`${arcLength} ${circumference}`}
                    strokeDashoffset={offset}
                    strokeLinecap="butt"
                    className="cursor-pointer transition-all duration-150"
                    style={{ opacity: isDimmed ? 0.35 : 1 }}
                    onMouseEnter={() => setHoveredId(seg.id)}
                    onMouseLeave={() => setHoveredId(null)}
                  />
                );
              })}
          </svg>

          {/* Center Readout */}
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-5 pointer-events-none">
            <span className="text-[11px] font-medium text-slate-500 truncate max-w-full">
              {activeSegment ? activeSegment.label : centerLabel}
            </span>
            <span className="mt-0.5 font-mono text-lg font-bold text-slate-900 tabular-nums leading-tight">
              {centerCompact.main} {centerCompact.suffix}
            </span>
            {activePct !== null ? (
              <span className="mt-0.5 font-mono text-[11px] font-semibold text-teal-700 tabular-nums">
                {activePct}%
              </span>
            ) : (
              <span className="mt-0.5 text-[10px] text-slate-400 tabular-nums">
                {nonZeroSegments.length} komponen
              </span>
            )}
          </div>
        </div>

        {/* Interactive Tabular Legend */}
        <div className="flex-1 min-w-0 w-full divide-y divide-slate-100">
          {segments.map((seg) => {
            const pct = total > 0 ? (seg.value / total) * 100 : 0;
            const isHovered = hoveredId === seg.id;
            return (
              <div
                key={seg.id}
                onMouseEnter={() => seg.value > 0 && setHoveredId(seg.id)}
                onMouseLeave={() => setHoveredId(null)}
                className={`py-2 px-1.5 rounded-md flex items-center justify-between gap-2 text-xs transition-colors cursor-default ${
                  isHovered ? 'bg-slate-50' : ''
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    aria-hidden="true"
                    className="w-2.5 h-2.5 rounded-xs shrink-0"
                    style={{ backgroundColor: seg.color }}
                  />
                  <span
                    title={seg.label}
                    className="font-medium text-slate-700 truncate"
                  >
                    {seg.label}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                  <span className="text-slate-900 font-semibold text-[11px] sm:text-xs">
                    {formatRupiah(seg.value)}
                  </span>
                  <span className="w-10 text-right text-slate-500 text-[11px]">
                    {pct.toFixed(1).replace('.', ',')}%
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  activeSheet,
  sheets,
  monthlyStockStore,
  matangSambalStore,
  karyawanRusakStore,
  monitoringStokStore,
  daftarHargaItems,
  hppSayuranRecipes,
  hppSambalData,
  hppLaukData,
  hppNaskotPackages,
  onSelectSheet,
  onOpenDate,
  onNavigate,
}) => {
  const availableMonthKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const s of sheets) {
      const mk = s.dateISO.slice(0, 7);
      if (/^\d{4}-\d{2}$/.test(mk) && sheetHasShoppingData(s)) {
        keys.add(mk);
      }
    }
    for (const [k, v] of Object.entries(monthlyStockStore)) {
      if (/^\d{4}-\d{2}$/.test(k) && Object.keys(v).length > 0) {
        keys.add(k);
      }
    }
    for (const [k, v] of Object.entries(matangSambalStore)) {
      if (
        /^\d{4}-\d{2}$/.test(k) &&
        v.rows.some((r) => (r.stokAkhir ?? 0) > 0 || (r.pakai ?? 0) > 0)
      ) {
        keys.add(k);
      }
    }
    for (const [k, v] of Object.entries(karyawanRusakStore)) {
      if (
        /^\d{4}-\d{2}$/.test(k) &&
        (v.karyawanMess > 0 || v.rusakRows.length > 0)
      ) {
        keys.add(k);
      }
    }
    for (const [k, v] of Object.entries(monitoringStokStore)) {
      if (/^\d{4}-\d{2}$/.test(k) && Object.keys(v.days).length > 0) {
        keys.add(k);
      }
    }
    if (keys.size === 0) {
      keys.add(activeSheet.dateISO.slice(0, 7));
    }
    return Array.from(keys).sort((a, b) => b.localeCompare(a));
  }, [
    sheets,
    monthlyStockStore,
    matangSambalStore,
    karyawanRusakStore,
    monitoringStokStore,
    activeSheet.dateISO,
  ]);

  const availableDateEntries = useMemo(() => {
    const map = new Map<
      string,
      {
        dateISO: string;
        totalBelanja: number;
        itemsBought: number;
        hasShopping: boolean;
        hasMonitoring: boolean;
      }
    >();

    for (const s of sheets) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(s.dateISO)) continue;
      if (!sheetHasShoppingData(s)) continue;
      const totals = computeSheetTotals(s);
      map.set(s.dateISO, {
        dateISO: s.dateISO,
        totalBelanja: totals.totalBelanja,
        itemsBought: totals.totalItemsToBuy,
        hasShopping: true,
        hasMonitoring: false,
      });
    }

    for (const [mk, monData] of Object.entries(monitoringStokStore)) {
      if (!/^\d{4}-\d{2}$/.test(mk)) continue;
      for (const [dayKey, dayVal] of Object.entries(monData.days ?? {})) {
        const dayNum = Number(dayKey);
        if (!Number.isFinite(dayNum) || dayNum < 1 || dayNum > 31) continue;
        const hasAny = (dayVal?.items ?? []).some(
          (i) =>
            (i.buat !== null && i.buat !== undefined && i.buat > 0) ||
            (i.plu !== null && i.plu !== undefined && i.plu > 0) ||
            (i.stokAkhir !== null && i.stokAkhir !== undefined)
        );
        if (!hasAny) continue;
        const dateISO = `${mk}-${String(dayNum).padStart(2, '0')}`;
        const existing = map.get(dateISO);
        if (existing) {
          existing.hasMonitoring = true;
        } else {
          map.set(dateISO, {
            dateISO,
            totalBelanja: 0,
            itemsBought: 0,
            hasShopping: false,
            hasMonitoring: true,
          });
        }
      }
    }

    return Array.from(map.values()).sort((a, b) =>
      b.dateISO.localeCompare(a.dateISO)
    );
  }, [sheets, monitoringStokStore]);

  const latestMonthKey = availableMonthKeys[0];
  const latestDateISO =
    availableDateEntries[0]?.dateISO ?? activeSheet.dateISO;

  const [viewMode, setViewMode] = useState<'monthly' | 'daily'>('monthly');
  const [selectedMonthKey, setSelectedMonthKey] = useState<string>(latestMonthKey);
  const [selectedDateISO, setSelectedDateISO] = useState<string>(latestDateISO);
  const [dailyCategoryFilter, setDailyCategoryFilter] = useState<
    'all' | CategoryId
  >('all');
  const [dailyItemMode, setDailyItemMode] = useState<
    'bought' | 'with_sisa' | 'all_filled'
  >('bought');
  const [dailySearch, setDailySearch] = useState('');
  const [trendMode, setTrendMode] = useState<'belanja' | 'stok'>('belanja');
  const [hoveredDay, setHoveredDay] = useState<number | null>(null);

  useEffect(() => {
    if (!availableMonthKeys.includes(selectedMonthKey)) {
      setSelectedMonthKey(latestMonthKey);
    }
  }, [availableMonthKeys, latestMonthKey, selectedMonthKey]);

  const handleSelectDailyDate = (nextDateISO: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(nextDateISO)) return;
    setSelectedDateISO(nextDateISO);
    const mk = nextDateISO.slice(0, 7);
    if (availableMonthKeys.includes(mk)) {
      setSelectedMonthKey(mk);
    }
  };

  const dashboard = useMemo(() => {
    const mk = selectedMonthKey;
    const prevMk = getPreviousMonthKey(mk);

    const report = buildMonthlyReport(mk, sheets, monthlyStockStore);
    const prevReport = prevMk
      ? buildMonthlyReport(prevMk, sheets, monthlyStockStore)
      : null;

    const totalBelanjaAll = report.grandTotalBelanjaRp + report.extraExpensesTotal;
    const prevTotalBelanjaAll = prevReport
      ? prevReport.grandTotalBelanjaRp + prevReport.extraExpensesTotal
      : 0;

    const matangData =
      matangSambalStore[mk] ?? createDefaultMatangSambalMonthData();
    const prevMatangData = prevMk
      ? matangSambalStore[prevMk] ?? createDefaultMatangSambalMonthData()
      : null;
    const matangSummary = computeMatangSambalSummary(
      mk,
      matangSambalStore,
      matangData
    );
    const prevMatangSummary =
      prevMk && prevMatangData
        ? computeMatangSambalSummary(prevMk, matangSambalStore, prevMatangData)
        : null;

    const karyawanData =
      karyawanRusakStore[mk] ?? createDefaultKaryawanAndRusakData(mk);
    const prevKaryawanData = prevMk
      ? karyawanRusakStore[prevMk] ?? createDefaultKaryawanAndRusakData(prevMk)
      : null;
    const karyawanSummary = computeKaryawanRusakSummary(
      mk,
      sheets,
      monthlyStockStore,
      karyawanData
    );
    const prevKaryawanSummary =
      prevMk && prevKaryawanData
        ? computeKaryawanRusakSummary(
            prevMk,
            sheets,
            monthlyStockStore,
            prevKaryawanData
          )
        : null;

    const monitoringData =
      monitoringStokStore[mk] ?? createDefaultStockMonitoringMonthData();
    const prevMonitoringData = prevMk ? monitoringStokStore[prevMk] : undefined;
    const monitoringDays = computeMonthDays(
      mk,
      monitoringData,
      prevMonitoringData
    );
    const filledMonitoringDays = monitoringDays.filter((d) => d.hasEntry);
    const monTotalDibuat = filledMonitoringDays.reduce(
      (sum, d) => sum + d.totalDibuat,
      0
    );
    const monTotalPlu = filledMonitoringDays.reduce(
      (sum, d) => sum + d.totalPlu,
      0
    );
    const monTotalEvaluated = filledMonitoringDays.reduce(
      (sum, d) => sum + d.evaluatedCount,
      0
    );
    const monTotalCocok = filledMonitoringDays.reduce(
      (sum, d) => sum + d.cocokCount,
      0
    );
    const monAkurasiPct =
      monTotalEvaluated > 0
        ? (monTotalCocok / monTotalEvaluated) * 100
        : null;

    // Daily shopping bar breakdown (goods + extra expenses per day)
    const dailyBars = Array.from({ length: report.daysInMonth }, (_, idx) => {
      const day = idx + 1;
      const sheet = report.sheetsByDay[day];
      const goodsTotal = report.dailyGrandTotals[day] ?? 0;
      const extraTotal = sheet
        ? (sheet.extraExpenses.belanjaSore || 0) +
          (sheet.extraExpenses.bensin || 0) +
          (sheet.extraExpenses.parkir || 0) +
          (sheet.extraExpenses.uangMakan || 0)
        : 0;
      const itemsBought = sheet
        ? sheet.items.filter((i) => i.beli.trim() !== '' && i.beli.trim() !== '0')
            .length
        : 0;
      const dateISO = `${mk}-${String(day).padStart(2, '0')}`;
      const shortDate = new Intl.DateTimeFormat('id-ID', {
        weekday: 'short',
        day: '2-digit',
        month: 'short',
      }).format(new Date(`${dateISO}T00:00:00`));
      return {
        day,
        dateISO,
        shortDate,
        goodsTotal,
        extraTotal,
        total: goodsTotal + extraTotal,
        itemsBought,
        sheet,
      };
    });

    const maxDailyBelanja = Math.max(
      1,
      ...dailyBars.map((b) => b.total)
    );
    const avgDailyBelanja =
      report.activeDaysCount > 0
        ? Math.round(totalBelanjaAll / report.activeDaysCount)
        : 0;

    // Category spending ranking
    const categorySpending = [...report.categories]
      .filter((c) => c.totalBelanjaRp > 0)
      .sort((a, b) => b.totalBelanjaRp - a.totalBelanjaRp);

    // Top 6 highest-spend individual ingredients in this month
    const topIngredients = report.categories
      .flatMap((c) =>
        c.rows.map((r) => ({
          ...r,
          categoryTitle: c.title,
        }))
      )
      .filter((r) => r.totalBelanjaRp > 0)
      .sort((a, b) => b.totalBelanjaRp - a.totalBelanjaRp)
      .slice(0, 6);

    // Latest 5 shopping days in this month
    const recentMonthSheets = dailyBars
      .filter((b) => b.sheet !== undefined)
      .sort((a, b) => b.day - a.day)
      .slice(0, 5)
      .map((b) => {
        const totals = computeSheetTotals(b.sheet!);
        return {
          sheet: b.sheet!,
          day: b.day,
          shortDate: b.shortDate,
          itemsBought: totals.totalItemsToBuy,
          totalBelanja: totals.totalBelanja,
          sisaModal: totals.sisaModal,
        };
      });

    // HPP Menu snapshot for selected month prices
    const sambalComputed = computeHppRecipes(
      hppSambalData.recipes,
      mk,
      sheets,
      monthlyStockStore,
      true,
      daftarHargaItems
    );
    const sambalAvg = computeLalapanAndRataSambal(
      hppSambalData,
      mk,
      sheets,
      monthlyStockStore,
      true,
      sambalComputed.computed,
      daftarHargaItems
    );
    const laukComputed = computeHppLauk(
      hppLaukData,
      hppSambalData,
      mk,
      sheets,
      monthlyStockStore,
      true,
      daftarHargaItems
    );
    const naskotComputed = computeNaskotPackages(
      hppNaskotPackages,
      hppSambalData,
      mk,
      sheets,
      monthlyStockStore,
      true,
      daftarHargaItems,
      hppLaukData,
      hppSayuranRecipes
    );

    const naskotWithPrice = naskotComputed.filter((p) => p.pkg.sellingPrice > 0);
    const avgNaskotFoodCostPct =
      naskotWithPrice.length > 0
        ? naskotWithPrice.reduce((acc, p) => acc + p.foodCostPct, 0) /
          naskotWithPrice.length
        : 0;

    const totalStokAkhirCombined =
      report.grandTotalStokAkhirRp + matangSummary.grandTotalRp;
    const prevTotalStokAkhirCombined =
      (prevReport?.grandTotalStokAkhirRp ?? 0) +
      (prevMatangSummary?.grandTotalRp ?? 0);

    return {
      mk,
      prevMk,
      report,
      prevReport,
      totalBelanjaAll,
      prevTotalBelanjaAll,
      matangSummary,
      karyawanData,
      karyawanSummary,
      prevKaryawanSummary,
      monitoringDays,
      filledMonitoringDaysCount: filledMonitoringDays.length,
      monTotalDibuat,
      monTotalPlu,
      monAkurasiPct,
      dailyBars,
      maxDailyBelanja,
      avgDailyBelanja,
      categorySpending,
      topIngredients,
      recentMonthSheets,
      sambalRata2: sambalAvg.rata2Sambal,
      laukCount: laukComputed.computed.length,
      naskotCount: naskotComputed.length,
      avgNaskotFoodCostPct,
      totalStokAkhirCombined,
      prevTotalStokAkhirCombined,
    };
  }, [
    selectedMonthKey,
    sheets,
    monthlyStockStore,
    matangSambalStore,
    karyawanRusakStore,
    monitoringStokStore,
    daftarHargaItems,
    hppSayuranRecipes,
    hppSambalData,
    hppLaukData,
    hppNaskotPackages,
  ]);

  const belanjaDelta = computeDeltaPct(
    dashboard.totalBelanjaAll,
    dashboard.prevTotalBelanjaAll
  );
  const stokDelta = computeDeltaPct(
    dashboard.totalStokAkhirCombined,
    dashboard.prevTotalStokAkhirCombined
  );
  const nonPenjualanDelta = computeDeltaPct(
    dashboard.karyawanSummary.grandTotalNonPenjualan,
    dashboard.prevKaryawanSummary?.grandTotalNonPenjualan ?? 0
  );

  const belanjaCompact = formatCompactRupiah(dashboard.totalBelanjaAll);
  const stokCompact = formatCompactRupiah(dashboard.totalStokAkhirCombined);
  const nonJualCompact = formatCompactRupiah(
    dashboard.karyawanSummary.grandTotalNonPenjualan
  );
  const avgDayCompact = formatCompactRupiah(dashboard.avgDailyBelanja);

  const costGroupDonutSegments: DonutSegment[] = [
    {
      id: 'bb1',
      label: 'Bahan Baku I',
      value: dashboard.report.costGroupsBelanja.bahan_baku_1,
      color: '#0f766e',
    },
    {
      id: 'bb2',
      label: 'Bahan Baku II (Biang)',
      value: dashboard.report.costGroupsBelanja.bahan_baku_2,
      color: '#2563eb',
    },
    {
      id: 'gas',
      label: 'Gas & Arang',
      value: dashboard.report.costGroupsBelanja.gas_arang,
      color: '#d97706',
    },
    {
      id: 'sup',
      label: 'Supplies & Kemasan',
      value: dashboard.report.costGroupsBelanja.supplies,
      color: '#475569',
    },
    {
      id: 'extra',
      label: 'Operasional Tambahan',
      value: dashboard.report.extraExpensesTotal,
      color: '#e11d48',
    },
  ];

  const stockCompositionDonutSegments: DonutSegment[] = [
    {
      id: 'raw_stock',
      label: 'Stok Bahan Baku',
      value: dashboard.report.grandTotalStokAkhirRp,
      color: '#0f766e',
    },
    {
      id: 'matang',
      label: 'Stok Matang',
      value: dashboard.matangSummary.sections.matang.totalRp,
      color: '#2563eb',
    },
    {
      id: 'sambal',
      label: 'Sambal',
      value: dashboard.matangSummary.sections.sambal.totalRp,
      color: '#dc2626',
    },
    {
      id: 'celupan',
      label: 'Celupan & Rendaman',
      value: dashboard.matangSummary.sections.celupan.totalRp,
      color: '#d97706',
    },
  ];

  const nonPenjualanDonutSegments: DonutSegment[] = [
    {
      id: 'tunjangan',
      label: 'Tunjangan Makan Karyawan',
      value: dashboard.karyawanSummary.jurnalTunjanganMakan,
      color: '#0f766e',
    },
    {
      id: 'psdm',
      label: 'Test Food & Praktek PSDM',
      value: dashboard.karyawanSummary.jurnalPsdm,
      color: '#2563eb',
    },
    {
      id: 'rusak',
      label: 'Bahan Baku Rusak',
      value: dashboard.karyawanSummary.rusakTotal,
      color: '#dc2626',
    },
  ];

  const hoveredBar =
    hoveredDay !== null
      ? dashboard.dailyBars.find((b) => b.day === hoveredDay) ?? null
      : null;
  const hoveredMonDay =
    hoveredDay !== null
      ? dashboard.monitoringDays.find((d) => d.day === hoveredDay) ?? null
      : null;

  const maxMonitoringBar = Math.max(
    1,
    ...dashboard.monitoringDays.map((d) => Math.max(d.totalDibuat, d.totalPlu))
  );

  const avgLinePct =
    dashboard.maxDailyBelanja > 0
      ? Math.min(
          100,
          (dashboard.avgDailyBelanja / dashboard.maxDailyBelanja) * 100
        )
      : 0;

  const dailySnapshot = useMemo(() => {
    const mk = selectedDateISO.slice(0, 7);
    const dayNum = Number(selectedDateISO.slice(8, 10));
    const sheet = sheets.find((s) => s.dateISO === selectedDateISO) ?? null;
    const totals = sheet ? computeSheetTotals(sheet) : null;

    const prevMk = getPreviousMonthKey(mk);
    const monData =
      monitoringStokStore[mk] ?? createDefaultStockMonitoringMonthData();
    const prevMonData = prevMk ? monitoringStokStore[prevMk] : undefined;
    const monDays = computeMonthDays(mk, monData, prevMonData);
    const monitoringDay =
      monDays.find((d) => d.day === dayNum && d.dateISO === selectedDateISO) ??
      null;

    const itemsWithSisaCount = sheet
      ? sheet.items.filter(
          (i) => i.sisa.trim() !== '' && i.sisa.trim() !== '0'
        ).length
      : 0;

    const categoryBreakdown = sheet && totals
      ? CATEGORIES.map((cat) => ({
          id: cat.id,
          title: cat.rekapTitle,
          total: totals.categoryTotals[cat.id] ?? 0,
          boughtCount: totals.categoryCounts[cat.id]?.toBuy ?? 0,
        }))
          .filter((c) => c.total > 0 || c.boughtCount > 0)
          .sort((a, b) => b.total - a.total)
      : [];

    const q = dailySearch.trim().toLowerCase();
    const filteredItems = sheet
      ? sheet.items.filter((item) => {
          if (dailyCategoryFilter !== 'all' && item.categoryId !== dailyCategoryFilter) {
            return false;
          }
          if (q && !item.name.toLowerCase().includes(q)) {
            return false;
          }
          const hasBeli = item.beli.trim() !== '' && item.beli.trim() !== '0';
          const hasSisa = item.sisa.trim() !== '' && item.sisa.trim() !== '0';
          const hasJml = item.jml > 0;
          if (dailyItemMode === 'bought') return hasBeli || hasJml;
          if (dailyItemMode === 'with_sisa') return hasSisa;
          return hasBeli || hasSisa || hasJml;
        })
      : [];

    const costGroupTotals = {
      bahan_baku_1: 0,
      bahan_baku_2: 0,
      gas_arang: 0,
      supplies: 0,
      lainnya: 0,
    };
    if (totals) {
      for (const cat of CATEGORIES) {
        costGroupTotals[cat.costGroup] += totals.categoryTotals[cat.id] ?? 0;
      }
    }

    const donutSegments: DonutSegment[] = sheet && totals
      ? [
          {
            id: 'bb1',
            label: 'Bahan Baku I',
            value: costGroupTotals.bahan_baku_1,
            color: '#0f766e',
          },
          {
            id: 'bb2',
            label: 'Bahan Baku II (Biang)',
            value: costGroupTotals.bahan_baku_2,
            color: '#2563eb',
          },
          {
            id: 'gas',
            label: 'Gas & Arang',
            value: costGroupTotals.gas_arang,
            color: '#d97706',
          },
          {
            id: 'sup',
            label: 'Supplies & Kemasan',
            value: costGroupTotals.supplies,
            color: '#475569',
          },
          {
            id: 'extra',
            label: 'Operasional & Lainnya',
            value: totals.extraTotal + costGroupTotals.lainnya,
            color: '#e11d48',
          },
        ]
      : [];

    return {
      sheet,
      totals,
      monitoringDay,
      itemsWithSisaCount,
      categoryBreakdown,
      filteredItems,
      donutSegments,
      dateLabel:
        sheet?.dateLabel || formatIndonesianDateLabel(selectedDateISO),
    };
  }, [
    selectedDateISO,
    sheets,
    monitoringStokStore,
    dailyCategoryFilter,
    dailyItemMode,
    dailySearch,
  ]);

  const categoryTitleById = useMemo(() => {
    const map = new Map<CategoryId, string>();
    for (const c of CATEGORIES) map.set(c.id, c.rekapTitle);
    return map;
  }, []);

  const categoryBarPalette = [
    'bg-teal-600',
    'bg-sky-600',
    'bg-indigo-600',
    'bg-amber-600',
    'bg-emerald-600',
    'bg-rose-600',
    'bg-cyan-700',
    'bg-slate-600',
  ];

  return (
    <div className="w-full min-w-0 max-w-full space-y-4 sm:space-y-5">
      {/* Top Executive Summary Header */}
      <section className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl px-4 py-4 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 min-w-0">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
            {viewMode === 'monthly' ? (
              <>
                <span className="font-semibold text-teal-700">
                  {selectedMonthKey === latestMonthKey
                    ? 'Bulan Terbaru'
                    : 'Periode Arsip'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {dashboard.report.activeDaysCount} dari{' '}
                  {dashboard.report.daysInMonth} hari terisi belanja
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {dashboard.karyawanSummary.totalKaryawan} karyawan aktif
                </span>
              </>
            ) : (
              <>
                <span className="font-semibold text-teal-700">
                  Filter Per Tanggal
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Belanja:{' '}
                  {dailySnapshot.sheet &&
                  sheetHasShoppingData(dailySnapshot.sheet)
                    ? 'Terisi'
                    : 'Belum ada input'}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Stok PLU:{' '}
                  {dailySnapshot.monitoringDay?.hasEntry
                    ? 'Terisi'
                    : 'Belum ada input'}
                </span>
              </>
            )}
          </div>
          <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900">
            {viewMode === 'monthly'
              ? `Ringkasan Operasional — ${formatMonthLabel(selectedMonthKey)}`
              : `Data Harian — ${dailySnapshot.dateLabel}`}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
          {/* Mode Filter Switcher: Bulanan vs Per Hari */}
          <div className="grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 bg-slate-200/80 border border-slate-300/70 rounded-lg w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setViewMode('monthly')}
              className={`min-h-[38px] sm:min-h-[32px] px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                viewMode === 'monthly'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Per Bulan
            </button>
            <button
              type="button"
              onClick={() => setViewMode('daily')}
              className={`min-h-[38px] sm:min-h-[32px] px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                viewMode === 'daily'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Per Hari (Tanggal)
            </button>
          </div>

          {viewMode === 'monthly' ? (
            <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 min-h-[40px] flex-1 sm:flex-initial">
              <Calendar className="w-4 h-4 text-slate-500 shrink-0" />
              <select
                aria-label="Pilih bulan ringkasan"
                value={selectedMonthKey}
                onChange={(e) => setSelectedMonthKey(e.target.value)}
                className="w-full bg-transparent text-xs font-semibold text-slate-800 outline-none cursor-pointer"
              >
                {availableMonthKeys.map((mk, idx) => (
                  <option key={mk} value={mk}>
                    {formatMonthLabel(mk)}
                    {idx === 0 ? ' (Terbaru)' : ''}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 w-full sm:w-auto">
              <button
                type="button"
                aria-label="Tanggal sebelumnya"
                onClick={() =>
                  handleSelectDailyDate(shiftDateISO(selectedDateISO, -1))
                }
                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 shrink-0"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <input
                type="date"
                aria-label="Filter tanggal data harian"
                value={selectedDateISO}
                onChange={(e) => handleSelectDailyDate(e.target.value)}
                className="flex-1 sm:flex-initial min-h-[40px] px-2.5 py-1 text-xs font-semibold text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:border-teal-600 focus:bg-white outline-none"
              />
              <button
                type="button"
                aria-label="Tanggal berikutnya"
                onClick={() =>
                  handleSelectDailyDate(shiftDateISO(selectedDateISO, 1))
                }
                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 shrink-0"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {viewMode === 'monthly' ? (
            <>
              <button
                type="button"
                onClick={() => onNavigate('monthly', selectedMonthKey)}
                className="min-h-[40px] px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Buka Monitoring Bulanan
              </button>

              <button
                type="button"
                onClick={() => onNavigate('input')}
                className="min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Isi Belanja Harian
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => onOpenDate(selectedDateISO)}
              className="flex-1 sm:flex-initial min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {dailySnapshot.sheet
                ? 'Edit Belanja Tanggal Ini'
                : 'Buat & Isi Belanja Tanggal Ini'}
            </button>
          )}
        </div>
      </section>

      {/* DAILY FILTER VIEW (PER HARI / PER TANGGAL) */}
      {viewMode === 'daily' && (
        <div className="space-y-4 sm:space-y-5 min-w-0">
          {/* Quick Date Picker from Recorded Dates */}
          {availableDateEntries.length > 0 && (
            <section className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="text-xs font-semibold text-slate-700 shrink-0">
                Loncat cepat ke tanggal yang sudah terisi ({availableDateEntries.length} hari):
              </div>
              <select
                aria-label="Pilih dari daftar tanggal terisi"
                value={
                  availableDateEntries.some((d) => d.dateISO === selectedDateISO)
                    ? selectedDateISO
                    : ''
                }
                onChange={(e) => {
                  if (e.target.value) handleSelectDailyDate(e.target.value);
                }}
                className="w-full sm:w-80 min-h-[40px] px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-50 border border-slate-300 rounded-lg focus:border-teal-600 outline-none"
              >
                <option value="">— Pilih tanggal tercatat —</option>
                {availableDateEntries.map((entry) => (
                  <option key={entry.dateISO} value={entry.dateISO}>
                    {formatIndonesianDateLabel(entry.dateISO)}
                    {entry.hasShopping
                      ? ` · ${formatRupiah(entry.totalBelanja)} (${entry.itemsBought} item)`
                      : ' · Stok PLU terisi'}
                  </option>
                ))}
              </select>
            </section>
          )}

          {/* 4 Daily KPI Cards */}
          <section className="grid grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-4">
            <div className="bg-white border border-slate-300/80 border-t-2 border-t-teal-600 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-3.5 sm:p-5 min-w-0">
              <div className="text-[11px] sm:text-xs font-semibold text-slate-600 truncate">
                Total Belanja Hari Ini
              </div>
              <div className="mt-1.5 font-mono text-base sm:text-2xl font-bold text-teal-800 tabular-nums break-words">
                {formatRupiah(dailySnapshot.totals?.totalBelanja ?? 0)}
              </div>
              <div className="mt-2 pt-2 border-t border-slate-200/80 text-[10px] sm:text-[11px] text-slate-600 tabular-nums truncate">
                Barang {formatRupiah(dailySnapshot.totals?.itemsTotal ?? 0)} · Tambahan{' '}
                {formatRupiah(dailySnapshot.totals?.extraTotal ?? 0)}
              </div>
            </div>

            <div
              className={`bg-white border border-slate-300/80 border-t-2 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-3.5 sm:p-5 min-w-0 ${
                (dailySnapshot.totals?.sisaModal ?? 0) < 0
                  ? 'border-t-rose-600'
                  : (dailySnapshot.totals?.sisaModal ?? 0) > 0
                    ? 'border-t-emerald-600'
                    : 'border-t-slate-400'
              }`}
            >
              <div className="text-[11px] sm:text-xs font-semibold text-slate-600 truncate">
                Sisa Modal Belanja
              </div>
              <div
                className={`mt-1.5 font-mono text-base sm:text-2xl font-bold tabular-nums break-words ${
                  (dailySnapshot.totals?.sisaModal ?? 0) < 0
                    ? 'text-rose-700'
                    : (dailySnapshot.totals?.sisaModal ?? 0) > 0
                      ? 'text-emerald-700'
                      : 'text-slate-900'
                }`}
              >
                {formatRupiah(dailySnapshot.totals?.sisaModal ?? 0)}
              </div>
              <div className="mt-2 pt-2 border-t border-slate-200/80 text-[10px] sm:text-[11px] text-slate-600 tabular-nums truncate">
                Modal {formatRupiah(dailySnapshot.sheet?.modalBelanja ?? 0)}
              </div>
            </div>

            <div className="bg-white border border-slate-300/80 border-t-2 border-t-amber-500 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-3.5 sm:p-5 min-w-0">
              <div className="text-[11px] sm:text-xs font-semibold text-slate-600 truncate">
                Item Belanja &amp; Stok
              </div>
              <div className="mt-1.5 font-mono text-base sm:text-2xl font-bold text-amber-900 tabular-nums">
                {dailySnapshot.totals?.totalItemsToBuy ?? 0} item
              </div>
              <div className="mt-2 pt-2 border-t border-slate-200/80 text-[10px] sm:text-[11px] text-slate-600 tabular-nums truncate">
                {dailySnapshot.totals?.totalItemsPriced ?? 0} bernominal ·{' '}
                {dailySnapshot.itemsWithSisaCount} cek sisa
              </div>
            </div>

            <div className="bg-white border border-slate-300/80 border-t-2 border-t-indigo-600 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-3.5 sm:p-5 min-w-0">
              <div className="text-[11px] sm:text-xs font-semibold text-slate-600 truncate">
                Produksi vs Terjual (PLU)
              </div>
              <div className="mt-1.5 font-mono text-base sm:text-2xl font-bold text-indigo-800 tabular-nums">
                {dailySnapshot.monitoringDay?.hasEntry
                  ? `${formatQty(dailySnapshot.monitoringDay.totalPlu)} PLU`
                  : 'Belum diisi'}
              </div>
              <div className="mt-2 pt-2 border-t border-slate-200/80 text-[10px] sm:text-[11px] text-slate-600 tabular-nums truncate">
                {dailySnapshot.monitoringDay?.hasEntry
                  ? `Dibuat ${formatQty(dailySnapshot.monitoringDay.totalDibuat)} · Selisih ${formatQty(dailySnapshot.monitoringDay.selisihBersih)}`
                  : 'Belum ada input Monitoring Stok'}
              </div>
            </div>
          </section>

          {/* Daily Spending Composition + Category Breakdown */}
          {dailySnapshot.sheet && sheetHasShoppingData(dailySnapshot.sheet) ? (
            <>
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                <div className="lg:col-span-5 bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4 sm:p-5">
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        Komposisi Belanja Tanggal Ini
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Distribusi kelompok belanja {dailySnapshot.dateLabel}
                      </p>
                    </div>
                  </div>
                  <InteractiveDonutChart
                    segments={dailySnapshot.donutSegments}
                    centerLabel="Belanja Hari Ini"
                    size={156}
                    strokeWidth={22}
                  />
                </div>

                <div className="lg:col-span-7 bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4 sm:p-5 flex flex-col justify-between space-y-4 min-w-0">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <h3 className="text-sm font-bold text-slate-900">
                        Rincian Kategori &amp; Biaya Tambahan
                      </h3>
                      <span className="font-mono text-xs font-semibold text-teal-800 tabular-nums">
                        {dailySnapshot.categoryBreakdown.length} kategori aktif
                      </span>
                    </div>

                    {dailySnapshot.categoryBreakdown.length > 0 ? (
                      <div className="space-y-2.5">
                        {dailySnapshot.categoryBreakdown.map((cat, idx) => {
                          const topVal =
                            dailySnapshot.categoryBreakdown[0]?.total || 1;
                          const pct =
                            topVal > 0
                              ? Math.max(3, (cat.total / topVal) * 100)
                              : 0;
                          const barColor =
                            categoryBarPalette[idx % categoryBarPalette.length];
                          return (
                            <div key={cat.id} className="space-y-1">
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="font-semibold text-slate-800 truncate">
                                  {cat.title} ({cat.boughtCount} item)
                                </span>
                                <span className="font-mono font-semibold text-slate-900 tabular-nums shrink-0">
                                  {formatRupiah(cat.total)}
                                </span>
                              </div>
                              <div className="h-2 w-full rounded-full bg-slate-200/80 overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${barColor}`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500 py-4">
                        Tidak ada nominal belanja barang pada tanggal ini.
                      </p>
                    )}
                  </div>

                  {/* Extra Expenses & Sign-Off Summary */}
                  <div className="bg-slate-100/90 border border-slate-200 rounded-lg p-3 grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                    <div>
                      <div className="text-[11px] font-medium text-slate-500">Belanja Sore</div>
                      <div className="font-mono font-bold text-slate-900 tabular-nums">
                        {formatRupiah(
                          dailySnapshot.sheet.extraExpenses.belanjaSore
                        )}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] font-medium text-slate-500">Bensin</div>
                      <div className="font-mono font-bold text-slate-900 tabular-nums">
                        {formatRupiah(dailySnapshot.sheet.extraExpenses.bensin)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] font-medium text-slate-500">Parkir</div>
                      <div className="font-mono font-bold text-slate-900 tabular-nums">
                        {formatRupiah(dailySnapshot.sheet.extraExpenses.parkir)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] font-medium text-slate-500">Uang Makan</div>
                      <div className="font-mono font-bold text-slate-900 tabular-nums">
                        {formatRupiah(
                          dailySnapshot.sheet.extraExpenses.uangMakan
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              {/* Daily Items Table / Mobile List */}
              <section className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl overflow-hidden min-w-0">
                <div className="p-3.5 sm:p-4 bg-[#1e293b] text-white flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-white">
                      Daftar Belanja &amp; Cek Stok — {dailySnapshot.dateLabel}
                    </h3>
                    <p className="text-xs text-slate-300 mt-0.5">
                      Menampilkan {dailySnapshot.filteredItems.length} item sesuai filter
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <div className="relative min-w-[200px]">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={dailySearch}
                        onChange={(e) => setDailySearch(e.target.value)}
                        placeholder="Cari nama barang..."
                        className="w-full min-h-[38px] pl-8 pr-7 py-1 text-xs bg-white border border-slate-200 rounded-lg focus:border-teal-600 outline-none"
                      />
                      {dailySearch && (
                        <button
                          type="button"
                          onClick={() => setDailySearch('')}
                          aria-label="Hapus pencarian barang"
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <select
                      aria-label="Filter kategori barang harian"
                      value={dailyCategoryFilter}
                      onChange={(e) =>
                        setDailyCategoryFilter(
                          e.target.value as 'all' | CategoryId
                        )
                      }
                      className="min-h-[38px] px-2.5 py-1 text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded-lg focus:border-teal-600 outline-none"
                    >
                      <option value="all">Semua Kategori</option>
                      {CATEGORIES.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.rekapTitle}
                        </option>
                      ))}
                    </select>

                    <div className="grid grid-cols-3 sm:inline-flex p-0.5 bg-slate-200/70 rounded-lg">
                      <button
                        type="button"
                        onClick={() => setDailyItemMode('bought')}
                        className={`min-h-[34px] px-2.5 py-1 text-[11px] font-semibold rounded-md whitespace-nowrap ${
                          dailyItemMode === 'bought'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600'
                        }`}
                      >
                        Dibeli
                      </button>
                      <button
                        type="button"
                        onClick={() => setDailyItemMode('with_sisa')}
                        className={`min-h-[34px] px-2.5 py-1 text-[11px] font-semibold rounded-md whitespace-nowrap ${
                          dailyItemMode === 'with_sisa'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600'
                        }`}
                      >
                        Ada Sisa
                      </button>
                      <button
                        type="button"
                        onClick={() => setDailyItemMode('all_filled')}
                        className={`min-h-[34px] px-2.5 py-1 text-[11px] font-semibold rounded-md whitespace-nowrap ${
                          dailyItemMode === 'all_filled'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600'
                        }`}
                      >
                        Semua Terisi
                      </button>
                    </div>
                  </div>
                </div>

                {dailySnapshot.filteredItems.length > 0 ? (
                  <>
                    {/* Mobile Compact List */}
                    <div className="md:hidden divide-y divide-slate-200">
                      {dailySnapshot.filteredItems.map((item) => (
                        <div
                          key={item.id}
                          className="px-3.5 py-2.5 odd:bg-white even:bg-slate-50/80 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold text-slate-900 truncate">
                              {item.name}
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-500 flex flex-wrap items-center gap-x-1.5">
                              <span>
                                {categoryTitleById.get(item.categoryId) ??
                                  item.categoryId}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums text-sky-800">
                                Sisa: {item.sisa || '-'}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums text-teal-800">
                                Beli: {item.beli || '-'} {item.unit}
                              </span>
                            </div>
                          </div>
                          <div className="font-mono text-xs font-bold text-slate-900 tabular-nums shrink-0">
                            {formatRupiah(item.jml)}
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Desktop Table */}
                    <div className="hidden md:block w-full overflow-x-auto">
                      <table className="w-full text-xs border-collapse">
                        <thead>
                          <tr className="bg-slate-100 border-b border-slate-300 text-slate-700 font-bold">
                            <th className="px-4 py-2.5 text-left">Nama Barang</th>
                            <th className="px-4 py-2.5 text-left">Kategori</th>
                            <th className="px-4 py-2.5 text-right bg-sky-100/70 text-sky-900">
                              Sisa Stok
                            </th>
                            <th className="px-4 py-2.5 text-right bg-teal-100/70 text-teal-900">
                              Beli
                            </th>
                            <th className="px-4 py-2.5 text-right bg-emerald-100/60 text-emerald-950">
                              Nominal (Rp)
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200/80">
                          {dailySnapshot.filteredItems.map((item) => (
                            <tr
                              key={item.id}
                              className="odd:bg-white even:bg-slate-50/85 hover:bg-sky-50/55 transition-colors"
                            >
                              <td className="px-4 py-2 font-semibold text-slate-900">
                                {item.name}
                              </td>
                              <td className="px-4 py-2 text-slate-600">
                                {categoryTitleById.get(item.categoryId) ??
                                  item.categoryId}
                              </td>
                              <td className="px-4 py-2 text-right font-mono tabular-nums text-sky-900">
                                {item.sisa ? `${item.sisa} ${item.unit}` : '—'}
                              </td>
                              <td className="px-4 py-2 text-right font-mono font-medium tabular-nums text-teal-900">
                                {item.beli ? `${item.beli} ${item.unit}` : '—'}
                              </td>
                              <td className="px-4 py-2 text-right font-mono font-bold tabular-nums text-slate-900">
                                {formatRupiah(item.jml)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                ) : (
                  <div className="px-4 py-8 text-center text-xs text-slate-500">
                    Tidak ada item belanja yang cocok dengan filter tanggal atau kata kunci ini.
                  </div>
                )}
              </section>
            </>
          ) : (
            <section className="bg-white border border-dashed border-slate-300 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-6 sm:p-8 text-center space-y-2.5">
              <h3 className="text-sm font-bold text-slate-900">
                Belum ada catatan Belanja Harian pada {dailySnapshot.dateLabel}
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Pilih tanggal lain pada pemilih tanggal di atas, atau buat lembar input belanja baru untuk tanggal ini.
              </p>
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => onOpenDate(selectedDateISO)}
                  className="min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors"
                >
                  Buat &amp; Isi Belanja Tanggal Ini
                </button>
              </div>
            </section>
          )}

          {/* Daily Monitoring Stok (PLU) Snapshot */}
          {dailySnapshot.monitoringDay?.hasEntry && (
            <section className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl overflow-hidden min-w-0">
              <div className="p-3.5 sm:p-4 bg-[#1e293b] text-white flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-white">
                    Monitoring Produksi &amp; Penjualan (PLU) —{' '}
                    {dailySnapshot.dateLabel}
                  </h3>
                  <p className="text-xs text-slate-300 mt-0.5 tabular-nums">
                    Dibuat {formatQty(dailySnapshot.monitoringDay.totalDibuat)} · Terjual PLU{' '}
                    {formatQty(dailySnapshot.monitoringDay.totalPlu)} · Akurasi{' '}
                    {dailySnapshot.monitoringDay.akurasiPct !== null
                      ? `${dailySnapshot.monitoringDay.akurasiPct.toFixed(1).replace('.', ',')}%`
                      : '—'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onNavigate('monitoring_stok', selectedDateISO.slice(0, 7))
                  }
                  className="text-xs font-semibold text-teal-300 hover:text-teal-200 whitespace-nowrap"
                >
                  Buka Monitoring Stok →
                </button>
              </div>

              <div className="w-full overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-300 text-slate-700 font-bold">
                      <th className="px-3.5 py-2.5 text-left">Item Menu</th>
                      <th className="px-3 py-2.5 text-right">Awal</th>
                      <th className="px-3 py-2.5 text-right bg-sky-100/70 text-sky-900">
                        Buat
                      </th>
                      <th className="px-3 py-2.5 text-right bg-emerald-100/60 text-emerald-900">
                        Akhir
                      </th>
                      <th className="px-3 py-2.5 text-right bg-indigo-100/70 text-indigo-900">
                        PLU Kasir
                      </th>
                      <th className="px-3.5 py-2.5 text-right">Selisih</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/80">
                    {dailySnapshot.monitoringDay.rows
                      .filter(
                        (r) =>
                          r.buat > 0 ||
                          (r.plu ?? 0) > 0 ||
                          r.stokAkhir !== null ||
                          r.effectiveStokAwal > 0
                      )
                      .map((r) => (
                        <tr
                          key={r.row.id}
                          className="odd:bg-white even:bg-slate-50/85 hover:bg-sky-50/55 transition-colors"
                        >
                          <td className="px-3.5 py-2 font-semibold text-slate-900 whitespace-nowrap">
                            {r.row.name}
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-600">
                            {formatQty(r.effectiveStokAwal)}
                          </td>
                          <td className="px-3 py-2 text-right font-mono font-medium tabular-nums text-sky-900">
                            {formatQty(r.buat)}
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums text-emerald-900">
                            {r.stokAkhir !== null ? formatQty(r.stokAkhir) : '—'}
                          </td>
                          <td className="px-3 py-2 text-right font-mono font-semibold tabular-nums text-indigo-800">
                            {r.plu !== null ? formatQty(r.plu) : '—'}
                          </td>
                          <td
                            className={`px-3.5 py-2 text-right font-mono font-bold tabular-nums ${
                              (r.selisih ?? 0) < 0
                                ? 'text-rose-700'
                                : (r.selisih ?? 0) > 0
                                  ? 'text-amber-700'
                                  : 'text-emerald-700'
                            }`}
                          >
                            {r.selisih !== null ? formatQty(r.selisih) : '—'}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}

      {viewMode === 'monthly' && (
        <>

      {/* Top 4 Monthly KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* KPI 1: Total Belanja Bulan Ini */}
        <div className="bg-white border border-slate-300/80 border-t-2 border-t-teal-600 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600">
              Total Belanja Bulan Ini
            </span>
            {belanjaDelta !== null && (
              <span
                className={`inline-flex items-center gap-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                  belanjaDelta > 0 ? 'text-amber-700' : 'text-emerald-700'
                }`}
              >
                {belanjaDelta > 0 ? (
                  <ArrowUpRight className="w-3.5 h-3.5" />
                ) : (
                  <ArrowDownRight className="w-3.5 h-3.5" />
                )}
                {Math.abs(belanjaDelta)}%
              </span>
            )}
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="font-mono text-2xl xl:text-3xl font-bold text-teal-900 tabular-nums">
              {belanjaCompact.main}
            </span>
            <span className="font-mono text-base font-semibold text-teal-700">
              {belanjaCompact.suffix}
            </span>
          </div>
          <div className="mt-2.5 pt-2.5 border-t border-slate-200/80 flex items-center justify-between text-[11px] text-slate-500">
            <span className="font-mono font-semibold tabular-nums text-slate-700">
              {formatRupiah(dashboard.totalBelanjaAll)}
            </span>
            <span className="tabular-nums">
              Tambahan {formatCompactRupiah(dashboard.report.extraExpensesTotal).main}{' '}
              {formatCompactRupiah(dashboard.report.extraExpensesTotal).suffix}
            </span>
          </div>
        </div>

        {/* KPI 2: Total Nilai Stok Akhir */}
        <div className="bg-white border border-slate-300/80 border-t-2 border-t-indigo-600 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600">
              Total Aset Stok Akhir
            </span>
            {stokDelta !== null && (
              <span
                className={`inline-flex items-center gap-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                  stokDelta >= 0 ? 'text-emerald-700' : 'text-rose-600'
                }`}
              >
                {stokDelta >= 0 ? (
                  <ArrowUpRight className="w-3.5 h-3.5" />
                ) : (
                  <ArrowDownRight className="w-3.5 h-3.5" />
                )}
                {Math.abs(stokDelta)}%
              </span>
            )}
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="font-mono text-2xl xl:text-3xl font-bold text-indigo-900 tabular-nums">
              {stokCompact.main}
            </span>
            <span className="font-mono text-base font-semibold text-indigo-700">
              {stokCompact.suffix}
            </span>
          </div>
          <div className="mt-2.5 pt-2.5 border-t border-slate-200/80 flex items-center justify-between text-[11px] text-slate-500">
            <span className="font-mono font-semibold tabular-nums text-slate-700">
              {formatRupiah(dashboard.totalStokAkhirCombined)}
            </span>
            <span className="tabular-nums">
              Matang {formatCompactRupiah(dashboard.matangSummary.grandTotalRp).main}{' '}
              {formatCompactRupiah(dashboard.matangSummary.grandTotalRp).suffix}
            </span>
          </div>
        </div>

        {/* KPI 3: Biaya Non-Penjualan (Karyawan, PSDM, Rusak) */}
        <div className="bg-white border border-slate-300/80 border-t-2 border-t-rose-600 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600">
              Karyawan, PSDM &amp; Rusak
            </span>
            {nonPenjualanDelta !== null && (
              <span
                className={`inline-flex items-center gap-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                  nonPenjualanDelta > 0 ? 'text-amber-700' : 'text-emerald-700'
                }`}
              >
                {nonPenjualanDelta > 0 ? (
                  <ArrowUpRight className="w-3.5 h-3.5" />
                ) : (
                  <ArrowDownRight className="w-3.5 h-3.5" />
                )}
                {Math.abs(nonPenjualanDelta)}%
              </span>
            )}
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="font-mono text-2xl xl:text-3xl font-bold text-rose-800 tabular-nums">
              {nonJualCompact.main}
            </span>
            <span className="font-mono text-base font-semibold text-rose-600">
              {nonJualCompact.suffix}
            </span>
          </div>
          <div className="mt-2.5 pt-2.5 border-t border-slate-200/80 flex items-center justify-between text-[11px] text-slate-500">
            <span className="font-mono font-semibold tabular-nums text-slate-700">
              {formatRupiah(dashboard.karyawanSummary.grandTotalNonPenjualan)}
            </span>
            <span className="tabular-nums">
              Rusak {formatCompactRupiah(dashboard.karyawanSummary.rusakTotal).main}{' '}
              {formatCompactRupiah(dashboard.karyawanSummary.rusakTotal).suffix}
            </span>
          </div>
        </div>

        {/* KPI 4: Rata-rata Belanja / Hari */}
        <div className="bg-white border border-slate-300/80 border-t-2 border-t-amber-500 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600">
              Rata-rata Belanja / Hari
            </span>
            <span className="font-mono text-[11px] font-semibold text-amber-800 tabular-nums">
              {dashboard.report.activeDaysCount} hari
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="font-mono text-2xl xl:text-3xl font-bold text-amber-900 tabular-nums">
              {avgDayCompact.main}
            </span>
            <span className="font-mono text-base font-semibold text-amber-700">
              {avgDayCompact.suffix}
            </span>
          </div>
          <div className="mt-2.5 pt-2.5 border-t border-slate-200/80 flex items-center justify-between text-[11px] text-slate-500">
            <span className="font-mono font-semibold tabular-nums text-slate-700">
              {formatRupiah(dashboard.avgDailyBelanja)}
            </span>
            <span className="tabular-nums">
              vs{' '}
              {formatCompactRupiah(
                dashboard.prevReport && dashboard.prevReport.activeDaysCount > 0
                  ? Math.round(
                      dashboard.prevTotalBelanjaAll /
                        dashboard.prevReport.activeDaysCount
                    )
                  : 0
              ).main}{' '}
              {formatCompactRupiah(
                dashboard.prevReport && dashboard.prevReport.activeDaysCount > 0
                  ? Math.round(
                      dashboard.prevTotalBelanjaAll /
                        dashboard.prevReport.activeDaysCount
                    )
                  : 0
              ).suffix}{' '}
              bln lalu
            </span>
          </div>
        </div>
      </section>

      {/* Primary Charts Row: Daily Trend Bar Chart + Cost Group Donut */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Left: Daily Trend Chart */}
        <div className="lg:col-span-6 2xl:col-span-7 bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-5 flex flex-col justify-between min-w-0">
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {trendMode === 'belanja'
                    ? 'Grafik Belanja Harian'
                    : 'Grafik Produksi vs Terjual (PLU)'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {trendMode === 'belanja'
                    ? `Pergerakan belanja tanggal 1–${dashboard.report.daysInMonth} ${formatMonthLabel(selectedMonthKey)}`
                    : `Perbandingan porsi dibuat vs terjual kasir pada ${formatMonthLabel(selectedMonthKey)}`}
                </p>
              </div>

              <div className="flex items-center gap-1 p-1 bg-slate-200/80 rounded-lg border border-slate-300/70 shrink-0 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setTrendMode('belanja')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    trendMode === 'belanja'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Belanja (Rp)
                </button>
                <button
                  type="button"
                  onClick={() => setTrendMode('stok')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    trendMode === 'stok'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Stok (PLU)
                </button>
              </div>
            </div>

            {/* Interactive Hover Readout Strip */}
            <div className="mt-3 min-h-[36px] px-3 py-2 rounded-lg bg-slate-100 border border-slate-300/80 flex flex-wrap items-center justify-between gap-2 text-xs">
              {trendMode === 'belanja' ? (
                hoveredBar ? (
                  <>
                    <span className="font-semibold text-slate-900">
                      {hoveredBar.shortDate}
                    </span>
                    <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums text-[11px]">
                      <span className="text-teal-700 font-semibold">
                        Barang: {formatRupiah(hoveredBar.goodsTotal)}
                      </span>
                      <span className="text-amber-700 font-semibold">
                        Tambahan: {formatRupiah(hoveredBar.extraTotal)}
                      </span>
                      <span className="text-slate-900 font-bold">
                        Total: {formatRupiah(hoveredBar.total)}
                      </span>
                      <span className="text-slate-500">
                        ({hoveredBar.itemsBought} item)
                      </span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex items-center gap-4 text-[11px] text-slate-600">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-xs bg-teal-700" />
                        Belanja Barang
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-xs bg-amber-500" />
                        Pengeluaran Tambahan
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-slate-600 tabular-nums">
                      Rata-rata/hari: {formatRupiah(dashboard.avgDailyBelanja)}
                    </span>
                  </>
                )
              ) : hoveredMonDay ? (
                <>
                  <span className="font-semibold text-slate-900">
                    {hoveredMonDay.shortDateLabel}
                  </span>
                  <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums text-[11px]">
                    <span className="text-slate-800 font-semibold">
                      Dibuat: {formatQty(hoveredMonDay.totalDibuat)}
                    </span>
                    <span className="text-teal-700 font-semibold">
                      Terjual PLU: {formatQty(hoveredMonDay.totalPlu)}
                    </span>
                    <span className="text-slate-600">
                      Selisih: {formatQty(hoveredMonDay.selisihBersih)}
                    </span>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-center gap-4 text-[11px] text-slate-600">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-slate-800" />
                      Dibuat
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-teal-600" />
                      Terjual (PLU)
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-slate-600 tabular-nums">
                    {dashboard.filledMonitoringDaysCount} hari terisi · Akurasi{' '}
                    {dashboard.monAkurasiPct !== null
                      ? `${dashboard.monAkurasiPct.toFixed(1).replace('.', ',')}%`
                      : '—'}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Chart Body */}
          {trendMode === 'belanja' ? (
            <div className="mt-4">
              <div className="relative h-52 flex items-end gap-[3px] sm:gap-1 pt-4 pb-1 border-b border-slate-200">
                {/* Horizontal grid guides + average line */}
                <div
                  aria-hidden="true"
                  className="absolute inset-x-0 top-4 bottom-1 pointer-events-none flex flex-col justify-between"
                >
                  <div className="border-t border-dashed border-slate-200/80" />
                  <div className="border-t border-dashed border-slate-200/80" />
                  <div className="border-t border-dashed border-slate-200/80" />
                  <div />
                </div>

                {dashboard.avgDailyBelanja > 0 && (
                  <div
                    aria-hidden="true"
                    className="absolute inset-x-0 border-t border-dashed border-teal-700/60 pointer-events-none z-10"
                    style={{ bottom: `calc(${avgLinePct}% * 0.9 + 4px)` }}
                  />
                )}

                {dashboard.dailyBars.map((bar) => {
                  const totalHeightPct =
                    bar.total > 0
                      ? Math.max(4, (bar.total / dashboard.maxDailyBelanja) * 100)
                      : 0;
                  const extraSharePct =
                    bar.total > 0 ? (bar.extraTotal / bar.total) * 100 : 0;
                  const goodsSharePct = 100 - extraSharePct;
                  const isHovered = hoveredDay === bar.day;

                  return (
                    <button
                      key={bar.day}
                      type="button"
                      onMouseEnter={() => setHoveredDay(bar.day)}
                      onMouseLeave={() => setHoveredDay(null)}
                      onFocus={() => setHoveredDay(bar.day)}
                      onBlur={() => setHoveredDay(null)}
                      onClick={() => {
                        if (bar.sheet) {
                          onSelectSheet(bar.sheet.id);
                          onNavigate('input');
                        }
                      }}
                      title={`${bar.shortDate}: ${formatRupiah(bar.total)}`}
                      className="flex-1 h-full flex flex-col justify-end items-center group cursor-pointer focus:outline-none"
                    >
                      <div
                        className={`w-full rounded-t-xs overflow-hidden flex flex-col justify-end transition-opacity ${
                          hoveredDay !== null && !isHovered
                            ? 'opacity-45'
                            : 'opacity-100'
                        }`}
                        style={{
                          height: `${totalHeightPct}%`,
                          minHeight: bar.total > 0 ? '3px' : '0px',
                        }}
                      >
                        {bar.extraTotal > 0 && (
                          <div
                            className="w-full bg-amber-500"
                            style={{ height: `${extraSharePct}%` }}
                          />
                        )}
                        {bar.goodsTotal > 0 && (
                          <div
                            className="w-full bg-teal-700 group-hover:bg-teal-800"
                            style={{ height: `${goodsSharePct}%` }}
                          />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* X-axis Day Labels */}
              <div className="mt-1.5 flex items-center gap-[3px] sm:gap-1 text-[10px] font-mono text-slate-400 tabular-nums">
                {dashboard.dailyBars.map((bar) => (
                  <span key={bar.day} className="flex-1 text-center">
                    {bar.day === 1 ||
                    bar.day % 5 === 0 ||
                    bar.day === dashboard.report.daysInMonth
                      ? bar.day
                      : ''}
                  </span>
                ))}
              </div>
            </div>
          ) : dashboard.filledMonitoringDaysCount > 0 ? (
            <div className="mt-4">
              <div className="relative h-52 flex items-end gap-[3px] sm:gap-1 pt-4 pb-1 border-b border-slate-200">
                {dashboard.monitoringDays.map((md) => {
                  const dibuatH =
                    md.totalDibuat > 0
                      ? Math.max(4, (md.totalDibuat / maxMonitoringBar) * 100)
                      : 0;
                  const pluH =
                    md.totalPlu > 0
                      ? Math.max(4, (md.totalPlu / maxMonitoringBar) * 100)
                      : 0;
                  const isHovered = hoveredDay === md.day;
                  return (
                    <button
                      key={md.day}
                      type="button"
                      onMouseEnter={() => setHoveredDay(md.day)}
                      onMouseLeave={() => setHoveredDay(null)}
                      onClick={() => onNavigate('monitoring_stok', selectedMonthKey)}
                      title={`${md.shortDateLabel}: Dibuat ${formatQty(md.totalDibuat)} / PLU ${formatQty(md.totalPlu)}`}
                      className={`flex-1 h-full flex items-end justify-center gap-px cursor-pointer transition-opacity ${
                        hoveredDay !== null && !isHovered
                          ? 'opacity-45'
                          : 'opacity-100'
                      }`}
                    >
                      <div
                        className="w-1/2 bg-slate-800 rounded-t-xs"
                        style={{ height: `${dibuatH}%` }}
                      />
                      <div
                        className="w-1/2 bg-teal-600 rounded-t-xs"
                        style={{ height: `${pluH}%` }}
                      />
                    </button>
                  );
                })}
              </div>
              <div className="mt-1.5 flex items-center gap-[3px] sm:gap-1 text-[10px] font-mono text-slate-400 tabular-nums">
                {dashboard.monitoringDays.map((md) => (
                  <span key={md.day} className="flex-1 text-center">
                    {md.day === 1 ||
                    md.day % 5 === 0 ||
                    md.day === dashboard.report.daysInMonth
                      ? md.day
                      : ''}
                  </span>
                ))}
              </div>
            </div>
          ) : (
            <div className="mt-4 h-56 rounded-lg border border-dashed border-slate-200 bg-slate-50/70 flex flex-col items-center justify-center text-center px-6">
              <p className="text-sm font-semibold text-slate-800">
                Belum ada input Monitoring Stok pada {formatMonthLabel(selectedMonthKey)}
              </p>
              <p className="mt-1 text-xs text-slate-500 max-w-sm">
                Isi data stok awal, jumlah dibuat, stok akhir, dan PLU kasir harian
                untuk menampilkan grafik perbandingan produksi vs penjualan.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('monitoring_stok', selectedMonthKey)}
                className="mt-3 min-h-[38px] px-4 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap"
              >
                Buka Monitoring Stok
              </button>
            </div>
          )}
        </div>

        {/* Right: Cost Group Donut Chart */}
        <div className="lg:col-span-6 2xl:col-span-5 bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-5 flex flex-col justify-between min-w-0">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Komposisi Pengeluaran Belanja
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Distribusi kelompok biaya bulan {formatMonthLabel(selectedMonthKey)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('monthly', selectedMonthKey)}
                className="text-xs font-semibold text-teal-700 hover:text-teal-800 whitespace-nowrap shrink-0"
              >
                Rincian
              </button>
            </div>

            <div className="mt-5">
              <InteractiveDonutChart
                segments={costGroupDonutSegments}
                centerLabel="Total Belanja"
                size={156}
                strokeWidth={22}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Secondary Analytics Row: Category Ranking Bar Chart + Dual Donut (Stok Akhir & Non-Penjualan) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Left 6 cols: Category Spending Horizontal Bar Chart */}
        <div className="lg:col-span-6 bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-5 flex flex-col justify-between min-w-0">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Belanja per Kategori Bahan
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Peringkat porsi belanja kategori pada{' '}
                  {formatMonthLabel(selectedMonthKey)}
                </p>
              </div>
              <span className="font-mono text-xs font-bold text-teal-800 tabular-nums">
                {formatRupiah(dashboard.report.grandTotalBelanjaRp)}
              </span>
            </div>

            {dashboard.categorySpending.length > 0 ? (
              <div className="mt-4 space-y-3">
                {dashboard.categorySpending.map((cat, idx) => {
                  const sharePct =
                    dashboard.report.grandTotalBelanjaRp > 0
                      ? (cat.totalBelanjaRp /
                          dashboard.report.grandTotalBelanjaRp) *
                        100
                      : 0;
                  const topVal = dashboard.categorySpending[0].totalBelanjaRp;
                  const barWidthPct =
                    topVal > 0 ? Math.max(2, (cat.totalBelanjaRp / topVal) * 100) : 0;
                  const barColor =
                    categoryBarPalette[idx % categoryBarPalette.length];

                  return (
                    <div key={cat.categoryId} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono text-[11px] text-slate-500 w-4 tabular-nums">
                            {idx + 1}.
                          </span>
                          <span className="font-semibold text-slate-800 truncate">
                            {cat.title}
                          </span>
                        </div>
                        <div className="flex items-center gap-3 shrink-0 font-mono tabular-nums">
                          <span className="text-slate-900 font-semibold">
                            {formatRupiah(cat.totalBelanjaRp)}
                          </span>
                          <span className="w-11 text-right text-[11px] text-slate-500">
                            {sharePct.toFixed(1).replace('.', ',')}%
                          </span>
                        </div>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-200/80 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${barColor} transition-all duration-200`}
                          style={{ width: `${barWidthPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="mt-6 py-10 text-center text-xs text-slate-500">
                Belum ada transaksi kategori pada bulan ini.
              </div>
            )}
          </div>
        </div>

        {/* Right 6 cols: Stock & Non-Sales Dual Donut Summaries */}
        <div className="lg:col-span-6 bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-5 flex flex-col justify-between space-y-6 min-w-0">
          {/* Donut A: Nilai Stok Akhir */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Komposisi Nilai Stok Akhir
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Bahan baku mentah, lauk matang, sambal &amp; celupan
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('matang_sambal', selectedMonthKey)}
                className="text-xs font-semibold text-teal-700 hover:text-teal-800 whitespace-nowrap shrink-0"
              >
                Lihat Stok
              </button>
            </div>
            <InteractiveDonutChart
              segments={stockCompositionDonutSegments}
              centerLabel="Total Stok"
              size={152}
              strokeWidth={22}
            />
          </div>

          <div className="border-t border-slate-200 pt-5">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Karyawan, PSDM &amp; Bahan Rusak
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Mess {dashboard.karyawanData.karyawanMess} org · Luar{' '}
                  {dashboard.karyawanData.karyawanLuarMess} org ·{' '}
                  {dashboard.karyawanData.rusakRows.length} item rusak
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('rusak_karyawan', selectedMonthKey)}
                className="text-xs font-semibold text-teal-700 hover:text-teal-800 whitespace-nowrap shrink-0"
              >
                Detail
              </button>
            </div>
            <InteractiveDonutChart
              segments={nonPenjualanDonutSegments}
              centerLabel="Non-Penjualan"
              size={152}
              strokeWidth={22}
            />
          </div>
        </div>
      </section>

      {/* Bottom Row: Top Ingredients + HPP & Monitoring Snapshot + Recent Shopping Days */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Top 6 Bahan Belanja Terbesar */}
        <div className="lg:col-span-6 xl:col-span-5 bg-white border border-slate-300/80 border-t-2 border-t-amber-500 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-5 min-w-0">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h3 className="text-sm font-bold text-slate-900">
              Top 6 Pengeluaran Bahan
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('stok_akhir', selectedMonthKey)}
              className="text-xs font-semibold text-teal-700 hover:text-teal-800 whitespace-nowrap"
            >
              Stok Akhir
            </button>
          </div>

          {dashboard.topIngredients.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-100 border-y border-slate-300 text-slate-700">
                    <th className="py-2 px-2 text-left font-bold">Bahan</th>
                    <th className="py-2 px-2 text-right font-bold">Qty Beli</th>
                    <th className="py-2 px-2 text-right font-bold">Total Rp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80">
                  {dashboard.topIngredients.map((item) => (
                    <tr
                      key={item.itemId}
                      className="odd:bg-white even:bg-slate-50/85 hover:bg-sky-50/55 transition-colors"
                    >
                      <td className="py-2.5 px-2">
                        <div className="font-semibold text-slate-800 truncate max-w-[180px]">
                          {item.name}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {item.categoryTitle}
                        </div>
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {formatQty(item.totalBeliQty)} {item.unit}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums font-bold text-teal-900 whitespace-nowrap">
                        {formatRupiah(item.totalBelanjaRp)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="py-8 text-center text-xs text-slate-500">
              Belum ada data pengeluaran bahan pada bulan ini.
            </p>
          )}
        </div>

        {/* HPP Menu & Monitoring Stok Snapshot */}
        <div className="lg:col-span-6 xl:col-span-3 bg-white border border-slate-300/80 border-t-2 border-t-indigo-600 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-5 flex flex-col justify-between space-y-4 min-w-0">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Ringkasan HPP &amp; Master
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Mengikuti harga belanja {formatMonthLabel(selectedMonthKey)}
            </p>

            <div className="mt-4 divide-y divide-slate-200/80 text-xs">
              <div className="py-2.5 px-2 rounded-xs odd:bg-white even:bg-slate-50/75 flex items-center justify-between gap-2">
                <span className="text-slate-600 truncate">Rata-rata HPP Sambal</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap shrink-0">
                  {formatRupiah(dashboard.sambalRata2)}
                </span>
              </div>
              <div className="py-2.5 px-2 rounded-xs odd:bg-white even:bg-slate-50/75 flex items-center justify-between gap-2">
                <span className="text-slate-600 truncate">Food Cost Naskot</span>
                <span className="font-mono font-bold text-teal-700 tabular-nums whitespace-nowrap shrink-0">
                  {dashboard.avgNaskotFoodCostPct.toFixed(1).replace('.', ',')}%
                </span>
              </div>
              <div className="py-2.5 px-2 rounded-xs odd:bg-white even:bg-slate-50/75 flex items-center justify-between gap-2">
                <span className="text-slate-600 truncate">Resep HPP Sayuran</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap shrink-0">
                  {hppSayuranRecipes.length} menu
                </span>
              </div>
              <div className="py-2.5 px-2 rounded-xs odd:bg-white even:bg-slate-50/75 flex items-center justify-between gap-2">
                <span className="text-slate-600 truncate">Resep HPP Lauk</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap shrink-0">
                  {dashboard.laukCount} menu
                </span>
              </div>
              <div className="py-2.5 px-2 rounded-xs odd:bg-white even:bg-slate-50/75 flex items-center justify-between gap-2">
                <span className="text-slate-600 truncate">Paket Naskot</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap shrink-0">
                  {dashboard.naskotCount} paket
                </span>
              </div>
              <div className="py-2.5 px-2 rounded-xs odd:bg-white even:bg-slate-50/75 flex items-center justify-between gap-2">
                <span className="text-slate-600 truncate">Master Daftar Harga</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap shrink-0">
                  {daftarHargaItems.length} item
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('hpp_lauk', selectedMonthKey)}
              className="min-h-[36px] px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg transition-colors whitespace-nowrap"
            >
              HPP Lauk
            </button>
            <button
              type="button"
              onClick={() => onNavigate('hpp_naskot', selectedMonthKey)}
              className="min-h-[36px] px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg transition-colors whitespace-nowrap"
            >
              HPP Naskot
            </button>
          </div>
        </div>

        {/* 5 Hari Belanja Terbaru di Bulan Ini */}
        <div className="lg:col-span-12 xl:col-span-4 bg-white border border-slate-300/80 border-t-2 border-t-teal-600 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-5 flex flex-col justify-between min-w-0">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3 className="text-sm font-bold text-slate-900">
                Tanggal Belanja Terbaru
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('history')}
                className="text-xs font-semibold text-teal-700 hover:text-teal-800 whitespace-nowrap"
              >
                Semua Riwayat
              </button>
            </div>

            {dashboard.recentMonthSheets.length > 0 ? (
              <div className="divide-y divide-slate-200/80">
                {dashboard.recentMonthSheets.map((entry) => (
                  <button
                    key={entry.sheet.id}
                    type="button"
                    onClick={() => {
                      onSelectSheet(entry.sheet.id);
                      onNavigate('input');
                    }}
                    className="w-full py-2.5 px-2.5 rounded-lg odd:bg-white even:bg-slate-50/80 hover:bg-sky-50/70 flex items-center justify-between gap-3 text-left transition-colors group"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 group-hover:text-teal-700 truncate">
                        {entry.sheet.dateLabel || entry.shortDate}
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        {entry.itemsBought} item dibeli · Sisa modal{' '}
                        {formatRupiah(entry.sisaModal)}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="font-mono text-xs font-bold text-teal-900 tabular-nums">
                        {formatRupiah(entry.totalBelanja)}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-teal-700" />
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <p className="py-8 text-center text-xs text-slate-500">
                Belum ada catatan belanja harian pada bulan ini.
              </p>
            )}
          </div>

          <div className="pt-4 mt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-xs text-slate-500">
            <span>Sheet aktif: {activeSheet.dateLabel || activeSheet.dateISO}</span>
            <button
              type="button"
              onClick={() => onNavigate('rekap')}
              className="font-semibold text-teal-700 hover:underline whitespace-nowrap"
            >
              Rekap Harian
            </button>
          </div>
        </div>
      </section>
        </>
      )}
    </div>
  );
};
