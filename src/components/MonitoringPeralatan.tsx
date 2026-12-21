import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Download,
  Minus,
  Plus,
  RefreshCw,
  Save,
  Table2,
  Wrench,
} from 'lucide-react';
import {
  PERALATAN_CATALOG,
  PERALATAN_DAILY_ITEMS,
  PERALATAN_GROUPS,
  getDaysInMonth,
} from '../data/monitoringPeralatanCatalog';
import {
  MonitoringPeralatanMonthData,
  MonitoringShiftKey,
  PeralatanDayEntry,
  PeralatanMonthlyRow,
} from '../types';
import {
  exportStyledWorkbook,
  StyledExcelCellTone,
  StyledExcelSheetSpec,
} from '../utils/excel';

export interface MonitoringPeralatanProps {
  monthKey: string;
  onChangeMonth: (nextMonthKey: string) => void;
  monthData: MonitoringPeralatanMonthData;
  onUpdateMonthData: (next: MonitoringPeralatanMonthData) => void;
  actorName: string;
  onRefresh?: () => void;
  onSaveNow?: () => Promise<boolean> | void;
  hasUnsavedChanges?: boolean;
  lastSavedAt?: string | null;
  refreshing?: boolean;
  saving?: boolean;
}

type PeralatanSubTab = 'harian' | 'matriks' | 'bulanan';

const MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

function formatMonthLabel(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const mIdx = Number(mStr) - 1;
  return `${MONTH_NAMES[mIdx] || mStr} ${yStr}`;
}

function getDefaultDayForMonth(monthKey: string): number {
  const today = new Date();
  const curKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  if (monthKey === curKey) return today.getDate();
  return 1;
}

function emptyDayEntry(): PeralatanDayEntry {
  return {
    shift1: {},
    shift2: {},
    petugas1: '',
    petugas2: '',
    note1: '',
    note2: '',
  };
}

function emptyMonthlyRow(): PeralatanMonthlyRow {
  return {
    stokAwal: null,
    stokAkhir: null,
    keterangan: '',
  };
}

function shiftMonthKey(monthKey: string, delta: number): string {
  const [yStr, mStr] = monthKey.split('-');
  const d = new Date(Number(yStr), Number(mStr) - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function exportMonitoringPeralatanToExcel(
  monthData: MonitoringPeralatanMonthData
): void {
  const daysCount = getDaysInMonth(monthData.monthKey);
  const dayCols = Array.from({ length: daysCount }, (_, i) => String(i + 1));
  const monthLabel = formatMonthLabel(monthData.monthKey);

  const buildDailySpec = (shift: MonitoringShiftKey): StyledExcelSheetSpec => {
    const isShift1 = shift === 'shift1';
    const colCount = 3 + daysCount;
    const rows: Array<Array<string | number>> = [];
    const rowTones: Array<StyledExcelCellTone | undefined> = [];

    PERALATAN_DAILY_ITEMS.forEach((item, idx) => {
      const groupLabel =
        PERALATAN_GROUPS.find((g) => g.id === item.group)?.label || '';
      const vals = dayCols.map((d) => {
        const entry = monthData.daily[d];
        const v = entry ? entry[shift]?.[item.id] : null;
        return typeof v === 'number' ? v : '';
      });
      rows.push([idx + 1, item.name, groupLabel, ...vals]);
      rowTones.push(idx % 2 === 1 ? 'zebra' : 'default');
    });

    rows.push([
      '',
      'Petugas Shift',
      '',
      ...dayCols.map((d) => {
        const entry = monthData.daily[d];
        return isShift1 ? entry?.petugas1 || '' : entry?.petugas2 || '';
      }),
    ]);
    rowTones.push('paraf');

    rows.push([
      '',
      'Catatan / Kerusakan',
      '',
      ...dayCols.map((d) => {
        const entry = monthData.daily[d];
        return isShift1 ? entry?.note1 || '' : entry?.note2 || '';
      }),
    ]);
    rowTones.push('note');

    const headerTone: StyledExcelCellTone = isShift1 ? 'header-teal' : 'header-amber';

    return {
      name: isShift1 ? 'Daily Shift 1' : 'Daily Shift 2',
      title: `MONITORING PERALATAN HARIAN (${isShift1 ? 'SHIFT 1' : 'SHIFT 2'}) — PENYETAN 234`,
      subtitle: `Bulan ${monthLabel} · ${PERALATAN_DAILY_ITEMS.length} item peralatan · Tanggal 1–${daysCount}`,
      columnCount: colCount,
      headers: [['No', 'Nama Peralatan', 'Kategori', ...dayCols]],
      headerTones: [
        headerTone,
        headerTone,
        headerTone,
        ...dayCols.map(() => headerTone),
      ],
      rows,
      rowTones,
      merges: [
        {
          startRow: 4 + PERALATAN_DAILY_ITEMS.length + 1,
          startCol: 1,
          endRow: 4 + PERALATAN_DAILY_ITEMS.length + 1,
          endCol: 3,
        },
        {
          startRow: 4 + PERALATAN_DAILY_ITEMS.length + 2,
          startCol: 1,
          endRow: 4 + PERALATAN_DAILY_ITEMS.length + 2,
          endCol: 3,
        },
      ],
      columnAligns: [
        'center',
        'left',
        'left',
        ...dayCols.map(() => 'center' as const),
      ],
      columnWidthBounds: [
        { min: 5, max: 6 },
        { min: 24, max: 38 },
        { min: 15, max: 22 },
        ...dayCols.map(() => ({ min: 4.8, max: 14 })),
      ],
      freezeCols: 3,
      landscape: true,
      footerNotes: [
        'Keterangan: Isi angka menunjukkan jumlah unit peralatan yang tersedia & berfungsi pada tanggal tersebut.',
      ],
    };
  };

  let sumAwal = 0;
  let sumAkhir = 0;
  let countAwal = 0;
  let countAkhir = 0;
  const bulananRows: Array<Array<string | number>> = [];
  const bulananRowTones: Array<StyledExcelCellTone | undefined> = [];
  const bulananCellTones: Record<string, StyledExcelCellTone> = {};

  PERALATAN_CATALOG.forEach((item, idx) => {
    const groupLabel =
      PERALATAN_GROUPS.find((g) => g.id === item.group)?.label || '';
    const row = monthData.monthly[item.id];
    const awal = typeof row?.stokAwal === 'number' ? row.stokAwal : null;
    const akhir = typeof row?.stokAkhir === 'number' ? row.stokAkhir : null;
    const selisih = awal !== null && akhir !== null ? akhir - awal : '';
    if (awal !== null) {
      sumAwal += awal;
      countAwal += 1;
    }
    if (akhir !== null) {
      sumAkhir += akhir;
      countAkhir += 1;
    }
    bulananRows.push([
      idx + 1,
      item.name,
      groupLabel,
      awal ?? '',
      akhir ?? '',
      selisih,
      row?.keterangan || '',
    ]);
    bulananRowTones.push(idx % 2 === 1 ? 'zebra' : 'default');
    if (typeof selisih === 'number') {
      bulananCellTones[`${idx}:5`] = selisih < 0 ? 'warn' : selisih > 0 ? 'ok' : 'default';
    }
  });

  bulananRows.push([
    '',
    'TOTAL',
    `${PERALATAN_CATALOG.length} Item`,
    countAwal > 0 ? sumAwal : '',
    countAkhir > 0 ? sumAkhir : '',
    countAwal > 0 && countAkhir > 0 ? sumAkhir - sumAwal : '',
    '',
  ]);
  bulananRowTones.push('total');

  const bulananSpec: StyledExcelSheetSpec = {
    name: 'Bulanan',
    title: 'STOK OPNAME PERALATAN BULANAN — PENYETAN 234',
    subtitle: `Bulan ${monthLabel} · Total ${PERALATAN_CATALOG.length} item peralatan`,
    columnCount: 7,
    headers: [
      [
        'No',
        'Nama Peralatan',
        'Kategori',
        'Stok Awal Bulan',
        'Stok Akhir Bulan',
        'Selisih',
        'Keterangan',
      ],
    ],
    rows: bulananRows,
    rowTones: bulananRowTones,
    cellTones: bulananCellTones,
    columnAligns: [
      'center',
      'left',
      'left',
      'right',
      'right',
      'right',
      'left',
    ],
    columnNumFmts: [
      undefined,
      undefined,
      undefined,
      '#,##0',
      '#,##0',
      '+#,##0;-#,##0;0',
      undefined,
    ],
    columnWidthBounds: [
      { min: 6, max: 7 },
      { min: 26, max: 42 },
      { min: 16, max: 24 },
      { min: 14, max: 18 },
      { min: 14, max: 18 },
      { min: 11, max: 14 },
      { min: 24, max: 44 },
    ],
    freezeCols: 2,
    autoFilter: false,
    landscape: true,
    footerNotes: [
      'Keterangan: Selisih = Stok Akhir − Stok Awal. Nilai merah menandakan kekurangan/kerusakan.',
    ],
  };

  void exportStyledWorkbook(`Monitoring_Peralatan_${monthData.monthKey}.xlsx`, [
    buildDailySpec('shift1'),
    buildDailySpec('shift2'),
    bulananSpec,
  ]);
}

export const MonitoringPeralatan: React.FC<MonitoringPeralatanProps> = ({
  monthKey,
  onChangeMonth,
  monthData,
  onUpdateMonthData,
  actorName,
  onRefresh,
  onSaveNow,
  hasUnsavedChanges = false,
  lastSavedAt = null,
  refreshing = false,
  saving = false,
}) => {
  const [subTab, setSubTab] = useState<PeralatanSubTab>('harian');
  const [justSaved, setJustSaved] = useState(false);
  const [selectedDay, setSelectedDay] = useState<number>(() =>
    getDefaultDayForMonth(monthKey)
  );
  const [activeShift, setActiveShift] = useState<MonitoringShiftKey>('shift1');
  const [matrixShift, setMatrixShift] = useState<
    'shift1' | 'shift2' | 'both'
  >('both');

  const handleSaveClick = async () => {
    if (!onSaveNow || saving) return;
    const ok = await onSaveNow();
    if (ok !== false) {
      setJustSaved(true);
      window.setTimeout(() => setJustSaved(false), 3500);
    }
  };

  const savedTimeLabel = lastSavedAt
    ? new Date(lastSavedAt).toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  const daysInMonth = useMemo(() => getDaysInMonth(monthKey), [monthKey]);
  const safeDay = Math.min(Math.max(1, selectedDay), daysInMonth);
  const dayKey = String(safeDay);

  const dayEntry: PeralatanDayEntry = useMemo(
    () => monthData.daily[dayKey] || emptyDayEntry(),
    [monthData.daily, dayKey]
  );

  const otherShift: MonitoringShiftKey =
    activeShift === 'shift1' ? 'shift2' : 'shift1';

  const shiftStats = useMemo(() => {
    let s1Filled = 0;
    let s2Filled = 0;
    let s1Total = 0;
    let s2Total = 0;
    for (const item of PERALATAN_DAILY_ITEMS) {
      const v1 = dayEntry.shift1[item.id];
      const v2 = dayEntry.shift2[item.id];
      if (typeof v1 === 'number') {
        s1Filled += 1;
        s1Total += v1;
      }
      if (typeof v2 === 'number') {
        s2Filled += 1;
        s2Total += v2;
      }
    }
    return { s1Filled, s2Filled, s1Total, s2Total };
  }, [dayEntry]);

  const updateDayEntry = (patch: Partial<PeralatanDayEntry>) => {
    const prev = monthData.daily[dayKey] || emptyDayEntry();
    const nextEntry: PeralatanDayEntry = {
      ...prev,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    onUpdateMonthData({
      ...monthData,
      daily: {
        ...monthData.daily,
        [dayKey]: nextEntry,
      },
    });
  };

  const handleSetCount = (
    itemId: string,
    raw: string,
    shift: MonitoringShiftKey = activeShift
  ) => {
    const prev = monthData.daily[dayKey] || emptyDayEntry();
    const shiftMap = { ...(prev[shift] || {}) };
    if (raw.trim() === '') {
      shiftMap[itemId] = null;
    } else {
      const parsed = Math.max(0, Math.floor(Number(raw)));
      if (!Number.isFinite(parsed)) return;
      shiftMap[itemId] = parsed;
    }
    const petugasPatch =
      shift === 'shift1' && !prev.petugas1 && actorName
        ? { petugas1: actorName }
        : shift === 'shift2' && !prev.petugas2 && actorName
          ? { petugas2: actorName }
          : {};
    updateDayEntry({
      [shift]: shiftMap,
      ...petugasPatch,
    });
  };

  const handleStepCount = (itemId: string, delta: number) => {
    const current = dayEntry[activeShift][itemId];
    const base = typeof current === 'number' ? current : 0;
    const nextVal = Math.max(0, base + delta);
    handleSetCount(itemId, String(nextVal), activeShift);
  };

  const handleCopyOtherShift = () => {
    const prev = monthData.daily[dayKey] || emptyDayEntry();
    const source = prev[otherShift] || {};
    const copied: Record<string, number | null> = {};
    for (const item of PERALATAN_DAILY_ITEMS) {
      if (typeof source[item.id] === 'number') {
        copied[item.id] = source[item.id];
      }
    }
    const petugasPatch =
      activeShift === 'shift1' && !prev.petugas1 && actorName
        ? { petugas1: actorName }
        : activeShift === 'shift2' && !prev.petugas2 && actorName
          ? { petugas2: actorName }
          : {};
    updateDayEntry({
      [activeShift]: {
        ...(prev[activeShift] || {}),
        ...copied,
      },
      ...petugasPatch,
    });
  };

  const handleUpdateMonthly = (
    itemId: string,
    patch: Partial<PeralatanMonthlyRow>
  ) => {
    const prev = monthData.monthly[itemId] || emptyMonthlyRow();
    onUpdateMonthData({
      ...monthData,
      monthly: {
        ...monthData.monthly,
        [itemId]: {
          ...prev,
          ...patch,
        },
      },
    });
  };

  const handleCopyLatestDailyToBulanan = () => {
    const nextMonthly = { ...monthData.monthly };
    for (const item of PERALATAN_DAILY_ITEMS) {
      let latestVal: number | null = null;
      for (let d = daysInMonth; d >= 1; d -= 1) {
        const entry = monthData.daily[String(d)];
        if (!entry) continue;
        if (typeof entry.shift2[item.id] === 'number') {
          latestVal = entry.shift2[item.id];
          break;
        }
        if (typeof entry.shift1[item.id] === 'number') {
          latestVal = entry.shift1[item.id];
          break;
        }
      }
      if (latestVal !== null) {
        const prev = nextMonthly[item.id] || emptyMonthlyRow();
        nextMonthly[item.id] = {
          ...prev,
          stokAkhir: latestVal,
        };
      }
    }
    onUpdateMonthData({
      ...monthData,
      monthly: nextMonthly,
    });
  };

  const handleSwitchMonth = (nextKey: string) => {
    onChangeMonth(nextKey);
    setSelectedDay(getDefaultDayForMonth(nextKey));
  };

  const dailyGroups = useMemo(
    () =>
      PERALATAN_GROUPS.map((g) => ({
        ...g,
        items: PERALATAN_DAILY_ITEMS.filter((i) => i.group === g.id),
      })).filter((g) => g.items.length > 0),
    []
  );

  const allGroups = useMemo(
    () =>
      PERALATAN_GROUPS.map((g) => ({
        ...g,
        items: PERALATAN_CATALOG.filter((i) => i.group === g.id),
      })).filter((g) => g.items.length > 0),
    []
  );

  const monthlySummary = useMemo(() => {
    let filled = 0;
    let minusCount = 0;
    for (const item of PERALATAN_CATALOG) {
      const row = monthData.monthly[item.id];
      if (
        row &&
        (typeof row.stokAwal === 'number' || typeof row.stokAkhir === 'number')
      ) {
        filled += 1;
      }
      if (
        row &&
        typeof row.stokAwal === 'number' &&
        typeof row.stokAkhir === 'number' &&
        row.stokAkhir < row.stokAwal
      ) {
        minusCount += 1;
      }
    }
    return { filled, minusCount };
  }, [monthData.monthly]);

  const currentPetugas =
    activeShift === 'shift1' ? dayEntry.petugas1 || '' : dayEntry.petugas2 || '';
  const currentNote =
    activeShift === 'shift1' ? dayEntry.note1 || '' : dayEntry.note2 || '';

  return (
    <div className="space-y-4">
      {/* Header Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0">
              <Wrench className="w-5 h-5 text-teal-700" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Monitoring Peralatan
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Pencatatan jumlah peralatan layak pakai Shift 1 &amp; Shift 2
                serta rekap aset bulanan.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Month Switcher */}
            <div className="inline-flex items-center border border-slate-200 rounded-lg bg-slate-50 overflow-hidden">
              <button
                type="button"
                onClick={() => handleSwitchMonth(shiftMonthKey(monthKey, -1))}
                aria-label="Bulan sebelumnya"
                className="min-h-[38px] w-9 flex items-center justify-center text-slate-600 hover:bg-slate-100 transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-2.5 text-xs font-semibold text-slate-900 whitespace-nowrap min-w-[116px] text-center">
                {formatMonthLabel(monthKey)}
              </span>
              <button
                type="button"
                onClick={() => handleSwitchMonth(shiftMonthKey(monthKey, 1))}
                aria-label="Bulan berikutnya"
                className="min-h-[38px] w-9 flex items-center justify-center text-slate-600 hover:bg-slate-100 transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {onRefresh && (
              <button
                type="button"
                onClick={onRefresh}
                disabled={refreshing}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors disabled:opacity-60"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`}
                />
                <span>Segarkan</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => exportMonitoringPeralatanToExcel(monthData)}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Excel</span>
            </button>

            {onSaveNow && (
              <button
                type="button"
                onClick={() => void handleSaveClick()}
                disabled={saving}
                className={`inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-lg text-xs font-semibold text-white transition-colors disabled:opacity-70 whitespace-nowrap shrink-0 ${
                  justSaved && !hasUnsavedChanges
                    ? 'bg-emerald-700 hover:bg-emerald-800'
                    : 'bg-teal-700 hover:bg-teal-800'
                }`}
              >
                {justSaved && !hasUnsavedChanges && !saving ? (
                  <Check className="w-3.5 h-3.5 stroke-[3]" />
                ) : (
                  <Save className={`w-3.5 h-3.5 ${saving ? 'animate-pulse' : ''}`} />
                )}
                <span>
                  {saving
                    ? 'Menyimpan...'
                    : justSaved && !hasUnsavedChanges
                      ? 'OK · Tersimpan'
                      : 'Simpan / OK'}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Sub-Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-1 border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={() => setSubTab('harian')}
            className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors ${
              subTab === 'harian'
                ? 'bg-teal-700 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <ClipboardList className="w-3.5 h-3.5" />
            <span>Harian (Shift 1 &amp; 2)</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('matriks')}
            className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors ${
              subTab === 'matriks'
                ? 'bg-teal-700 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Table2 className="w-3.5 h-3.5" />
            <span>Rekap Matriks (1–{daysInMonth})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('bulanan')}
            className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors ${
              subTab === 'bulanan'
                ? 'bg-teal-700 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Wrench className="w-3.5 h-3.5" />
            <span>Rekap Bulanan ({PERALATAN_CATALOG.length} Aset)</span>
          </button>
        </div>
      </div>

      {/* TAB 1: HARIAN */}
      {subTab === 'harian' && (
        <div className="space-y-4">
          {/* Day & Shift Controls */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              {/* Day picker */}
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-600">
                  Tanggal:
                </span>
                <div className="inline-flex items-center border border-slate-300 rounded-lg bg-white overflow-hidden">
                  <button
                    type="button"
                    disabled={safeDay <= 1}
                    onClick={() => setSelectedDay((d) => Math.max(1, d - 1))}
                    aria-label="Hari sebelumnya"
                    className="min-h-[40px] w-9 flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <select
                    aria-label="Pilih tanggal"
                    value={safeDay}
                    onChange={(e) => setSelectedDay(Number(e.target.value))}
                    className="min-h-[40px] px-2 text-xs sm:text-sm font-bold text-slate-900 bg-white outline-none tabular-nums"
                  >
                    {Array.from({ length: daysInMonth }, (_, i) => i + 1).map(
                      (d) => (
                        <option key={d} value={d}>
                          {d} {MONTH_NAMES[Number(monthKey.split('-')[1]) - 1]}
                        </option>
                      )
                    )}
                  </select>
                  <button
                    type="button"
                    disabled={safeDay >= daysInMonth}
                    onClick={() =>
                      setSelectedDay((d) => Math.min(daysInMonth, d + 1))
                    }
                    aria-label="Hari berikutnya"
                    className="min-h-[40px] w-9 flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Shift Switcher */}
              <div className="flex items-center gap-2">
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5">
                  <button
                    type="button"
                    onClick={() => setActiveShift('shift1')}
                    className={`min-h-[36px] px-4 rounded-md text-xs font-bold transition-colors whitespace-nowrap ${
                      activeShift === 'shift1'
                        ? 'bg-teal-700 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Shift 1
                    <span className="ml-1.5 font-normal opacity-85 tabular-nums">
                      ({shiftStats.s1Filled}/{PERALATAN_DAILY_ITEMS.length})
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveShift('shift2')}
                    className={`min-h-[36px] px-4 rounded-md text-xs font-bold transition-colors whitespace-nowrap ${
                      activeShift === 'shift2'
                        ? 'bg-amber-600 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Shift 2
                    <span className="ml-1.5 font-normal opacity-85 tabular-nums">
                      ({shiftStats.s2Filled}/{PERALATAN_DAILY_ITEMS.length})
                    </span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleCopyOtherShift}
                  className="min-h-[38px] px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 whitespace-nowrap"
                >
                  Salin dari {otherShift === 'shift1' ? 'Shift 1' : 'Shift 2'}
                </button>
              </div>
            </div>

            {/* Summary Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
              <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2">
                <p className="text-[11px] font-medium text-slate-500">
                  Shift 1 Terisi
                </p>
                <p className="text-sm font-bold text-slate-900 tabular-nums">
                  {shiftStats.s1Filled} / {PERALATAN_DAILY_ITEMS.length} item
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2">
                <p className="text-[11px] font-medium text-slate-500">
                  Shift 2 Terisi
                </p>
                <p className="text-sm font-bold text-slate-900 tabular-nums">
                  {shiftStats.s2Filled} / {PERALATAN_DAILY_ITEMS.length} item
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2">
                <p className="text-[11px] font-medium text-slate-500">
                  Total Unit S1
                </p>
                <p className="text-sm font-bold text-teal-800 tabular-nums">
                  {shiftStats.s1Total} pcs
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2">
                <p className="text-[11px] font-medium text-slate-500">
                  Total Unit S2
                </p>
                <p className="text-sm font-bold text-amber-800 tabular-nums">
                  {shiftStats.s2Total} pcs
                </p>
              </div>
            </div>

            {/* Petugas & Note for active shift */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-slate-100 pt-3">
              <div className="space-y-1">
                <label
                  htmlFor="peralatan-petugas"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Petugas {activeShift === 'shift1' ? 'Shift 1' : 'Shift 2'}
                </label>
                <input
                  id="peralatan-petugas"
                  type="text"
                  maxLength={80}
                  value={currentPetugas}
                  onChange={(e) =>
                    updateDayEntry(
                      activeShift === 'shift1'
                        ? { petugas1: e.target.value }
                        : { petugas2: e.target.value }
                    )
                  }
                  placeholder={actorName || 'Nama petugas cek'}
                  className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-slate-300 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
                />
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="peralatan-note"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Catatan / Kerusakan{' '}
                  {activeShift === 'shift1' ? 'Shift 1' : 'Shift 2'}
                </label>
                <input
                  id="peralatan-note"
                  type="text"
                  maxLength={240}
                  value={currentNote}
                  onChange={(e) =>
                    updateDayEntry(
                      activeShift === 'shift1'
                        ? { note1: e.target.value }
                        : { note2: e.target.value }
                    )
                  }
                  placeholder="Contoh: 1 gelas dingin pecah saat dicuci"
                  className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-slate-300 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
                />
              </div>
            </div>
          </div>

          {/* Grouped Item Controls */}
          <div className="space-y-3">
            {dailyGroups.map((group) => (
              <div
                key={group.id}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden"
              >
                <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    {group.label}
                  </h3>
                  <span className="text-[11px] text-slate-500">
                    Input aktif:{' '}
                    <span className="font-semibold text-slate-800">
                      {activeShift === 'shift1' ? 'Shift 1' : 'Shift 2'}
                    </span>
                  </span>
                </div>

                <div className="divide-y divide-slate-100">
                  {group.items.map((item) => {
                    const activeVal = dayEntry[activeShift][item.id];
                    const otherVal = dayEntry[otherShift][item.id];
                    const s1Val = dayEntry.shift1[item.id];
                    const s2Val = dayEntry.shift2[item.id];
                    const diff =
                      typeof s1Val === 'number' && typeof s2Val === 'number'
                        ? s2Val - s1Val
                        : null;

                    return (
                      <div
                        key={item.id}
                        className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900">
                            {item.name}
                          </p>
                          <p className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                            {otherShift === 'shift1' ? 'Shift 1' : 'Shift 2'}:{' '}
                            <span className="font-semibold text-slate-700">
                              {typeof otherVal === 'number' ? otherVal : '–'}
                            </span>
                            {diff !== null && (
                              <>
                                {' · '}
                                Selisih S2−S1:{' '}
                                <span
                                  className={`font-semibold ${
                                    diff < 0
                                      ? 'text-red-600'
                                      : diff > 0
                                        ? 'text-emerald-700'
                                        : 'text-slate-600'
                                  }`}
                                >
                                  {diff > 0 ? `+${diff}` : diff}
                                </span>
                              </>
                            )}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleStepCount(item.id, -1)}
                            aria-label={`Kurangi ${item.name}`}
                            className="w-10 h-10 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 active:bg-slate-100 flex items-center justify-center text-slate-700"
                          >
                            <Minus className="w-4 h-4" />
                          </button>
                          <input
                            type="number"
                            inputMode="numeric"
                            min={0}
                            aria-label={`${item.name} ${activeShift === 'shift1' ? 'Shift 1' : 'Shift 2'}`}
                            value={typeof activeVal === 'number' ? activeVal : ''}
                            onChange={(e) =>
                              handleSetCount(item.id, e.target.value)
                            }
                            placeholder="0"
                            className="w-20 h-10 px-2 rounded-lg border border-slate-300 text-center text-sm font-bold text-slate-900 tabular-nums focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
                          />
                          <button
                            type="button"
                            onClick={() => handleStepCount(item.id, 1)}
                            aria-label={`Tambah ${item.name}`}
                            className="w-10 h-10 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 active:bg-slate-100 flex items-center justify-center text-slate-700"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: REKAP MATRIKS */}
      {subTab === 'matriks' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Rekap Harian Tanggal 1–{daysInMonth}
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Geser ke samping untuk melihat seluruh tanggal dalam bulan{' '}
                {formatMonthLabel(monthKey)}.
              </p>
            </div>
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
              {(
                [
                  { id: 'both', label: 'S1 / S2' },
                  { id: 'shift1', label: 'Shift 1' },
                  { id: 'shift2', label: 'Shift 2' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMatrixShift(opt.id)}
                  className={`min-h-[32px] px-3 rounded-md text-xs font-semibold transition-colors ${
                    matrixShift === opt.id
                      ? 'bg-teal-700 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70">
                  <th className="sticky left-0 z-10 bg-slate-50 px-3 py-2.5 font-bold text-slate-700 border-r border-slate-200 min-w-[150px]">
                    Nama Peralatan
                  </th>
                  {Array.from({ length: daysInMonth }, (_, i) => i + 1).map(
                    (d) => (
                      <th
                        key={d}
                        onClick={() => {
                          setSelectedDay(d);
                          setSubTab('harian');
                        }}
                        title={`Buka input tanggal ${d}`}
                        className="px-2 py-2.5 text-center font-semibold text-slate-600 border-r border-slate-100 min-w-[46px] cursor-pointer hover:bg-teal-50 hover:text-teal-800 tabular-nums"
                      >
                        {d}
                      </th>
                    )
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {PERALATAN_DAILY_ITEMS.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="sticky left-0 z-10 bg-white px-3 py-2 font-semibold text-slate-900 border-r border-slate-200 whitespace-nowrap">
                      {item.name}
                    </td>
                    {Array.from({ length: daysInMonth }, (_, i) => i + 1).map(
                      (d) => {
                        const entry = monthData.daily[String(d)];
                        const v1 = entry?.shift1?.[item.id];
                        const v2 = entry?.shift2?.[item.id];
                        if (matrixShift === 'shift1') {
                          return (
                            <td
                              key={d}
                              className="px-2 py-2 text-center border-r border-slate-100 tabular-nums text-slate-700"
                            >
                              {typeof v1 === 'number' ? v1 : '–'}
                            </td>
                          );
                        }
                        if (matrixShift === 'shift2') {
                          return (
                            <td
                              key={d}
                              className="px-2 py-2 text-center border-r border-slate-100 tabular-nums text-slate-700"
                            >
                              {typeof v2 === 'number' ? v2 : '–'}
                            </td>
                          );
                        }
                        const hasAny =
                          typeof v1 === 'number' || typeof v2 === 'number';
                        return (
                          <td
                            key={d}
                            className="px-1.5 py-2 text-center border-r border-slate-100 tabular-nums whitespace-nowrap text-[11px]"
                          >
                            {hasAny ? (
                              <span className="text-slate-800">
                                {typeof v1 === 'number' ? v1 : '–'}
                                <span className="text-slate-300 mx-0.5">/</span>
                                <span className="text-amber-700 font-medium">
                                  {typeof v2 === 'number' ? v2 : '–'}
                                </span>
                              </span>
                            ) : (
                              <span className="text-slate-300">–</span>
                            )}
                          </td>
                        );
                      }
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: REKAP BULANAN */}
      {subTab === 'bulanan' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-slate-600">
              <span className="font-bold text-slate-900 tabular-nums">
                {monthlySummary.filled} / {PERALATAN_CATALOG.length}
              </span>{' '}
              aset tercatat bulan ini
              {monthlySummary.minusCount > 0 && (
                <>
                  {' · '}
                  <span className="font-semibold text-red-600 tabular-nums">
                    {monthlySummary.minusCount} selisih kurang
                  </span>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={handleCopyLatestDailyToBulanan}
              className="min-h-[38px] px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 whitespace-nowrap"
            >
              Ambil Stok Akhir dari Harian Terbaru
            </button>
          </div>

          {allGroups.map((group) => (
            <div
              key={group.id}
              className="bg-white border border-slate-200 rounded-xl overflow-hidden"
            >
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  {group.label}
                </h3>
              </div>

              {/* Mobile Cards */}
              <div className="md:hidden divide-y divide-slate-100">
                {group.items.map((item) => {
                  const row = monthData.monthly[item.id] || emptyMonthlyRow();
                  const selisih =
                    typeof row.stokAwal === 'number' &&
                    typeof row.stokAkhir === 'number'
                      ? row.stokAkhir - row.stokAwal
                      : null;
                  return (
                    <div key={item.id} className="p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-900">
                          {item.name}
                        </p>
                        {selisih !== null && (
                          <span
                            className={`text-xs font-bold tabular-nums ${
                              selisih < 0
                                ? 'text-red-600'
                                : selisih > 0
                                  ? 'text-emerald-700'
                                  : 'text-slate-600'
                            }`}
                          >
                            Selisih: {selisih > 0 ? `+${selisih}` : selisih}
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="space-y-1">
                          <label className="block text-[11px] font-medium text-slate-500">
                            Stok Awal
                          </label>
                          <input
                            type="number"
                            inputMode="numeric"
                            min={0}
                            value={
                              typeof row.stokAwal === 'number'
                                ? row.stokAwal
                                : ''
                            }
                            onChange={(e) => {
                              const raw = e.target.value;
                              handleUpdateMonthly(item.id, {
                                stokAwal:
                                  raw.trim() === ''
                                    ? null
                                    : Math.max(0, Math.floor(Number(raw))),
                              });
                            }}
                            placeholder="0"
                            className="w-full min-h-[40px] px-2.5 rounded-lg border border-slate-300 text-sm font-semibold text-slate-900 tabular-nums"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="block text-[11px] font-medium text-slate-500">
                            Stok Akhir
                          </label>
                          <input
                            type="number"
                            inputMode="numeric"
                            min={0}
                            value={
                              typeof row.stokAkhir === 'number'
                                ? row.stokAkhir
                                : ''
                            }
                            onChange={(e) => {
                              const raw = e.target.value;
                              handleUpdateMonthly(item.id, {
                                stokAkhir:
                                  raw.trim() === ''
                                    ? null
                                    : Math.max(0, Math.floor(Number(raw))),
                              });
                            }}
                            placeholder="0"
                            className="w-full min-h-[40px] px-2.5 rounded-lg border border-slate-300 text-sm font-semibold text-slate-900 tabular-nums"
                          />
                        </div>
                      </div>
                      <input
                        type="text"
                        maxLength={200}
                        value={row.keterangan || ''}
                        onChange={(e) =>
                          handleUpdateMonthly(item.id, {
                            keterangan: e.target.value,
                          })
                        }
                        placeholder="Keterangan (rusak terjatuh, hilang, penambahan, dll)"
                        className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-200 text-xs text-slate-800 placeholder:text-slate-400"
                      />
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="px-4 py-2.5 min-w-[200px]">
                        Nama Peralatan
                      </th>
                      <th className="px-4 py-2.5 w-36 text-center">
                        Stok Awal Bulan
                      </th>
                      <th className="px-4 py-2.5 w-36 text-center">
                        Stok Akhir Bulan
                      </th>
                      <th className="px-4 py-2.5 w-28 text-center">Selisih</th>
                      <th className="px-4 py-2.5 min-w-[240px]">Keterangan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {group.items.map((item) => {
                      const row = monthData.monthly[item.id] || emptyMonthlyRow();
                      const selisih =
                        typeof row.stokAwal === 'number' &&
                        typeof row.stokAkhir === 'number'
                          ? row.stokAkhir - row.stokAwal
                          : null;
                      return (
                        <tr key={item.id} className="hover:bg-slate-50/60">
                          <td className="px-4 py-2.5 font-semibold text-slate-900">
                            {item.name}
                          </td>
                          <td className="px-4 py-2 text-center">
                            <input
                              type="number"
                              inputMode="numeric"
                              min={0}
                              value={
                                typeof row.stokAwal === 'number'
                                  ? row.stokAwal
                                  : ''
                              }
                              onChange={(e) => {
                                const raw = e.target.value;
                                handleUpdateMonthly(item.id, {
                                  stokAwal:
                                    raw.trim() === ''
                                      ? null
                                      : Math.max(0, Math.floor(Number(raw))),
                                });
                              }}
                              placeholder="–"
                              className="w-24 h-9 px-2 rounded-lg border border-slate-300 text-center text-xs font-semibold text-slate-900 tabular-nums focus:outline-none focus:border-teal-600"
                            />
                          </td>
                          <td className="px-4 py-2 text-center">
                            <input
                              type="number"
                              inputMode="numeric"
                              min={0}
                              value={
                                typeof row.stokAkhir === 'number'
                                  ? row.stokAkhir
                                  : ''
                              }
                              onChange={(e) => {
                                const raw = e.target.value;
                                handleUpdateMonthly(item.id, {
                                  stokAkhir:
                                    raw.trim() === ''
                                      ? null
                                      : Math.max(0, Math.floor(Number(raw))),
                                });
                              }}
                              placeholder="–"
                              className="w-24 h-9 px-2 rounded-lg border border-slate-300 text-center text-xs font-semibold text-slate-900 tabular-nums focus:outline-none focus:border-teal-600"
                            />
                          </td>
                          <td className="px-4 py-2 text-center tabular-nums font-bold">
                            {selisih === null ? (
                              <span className="text-slate-300">–</span>
                            ) : (
                              <span
                                className={
                                  selisih < 0
                                    ? 'text-red-600'
                                    : selisih > 0
                                      ? 'text-emerald-700'
                                      : 'text-slate-600'
                                }
                              >
                                {selisih > 0 ? `+${selisih}` : selisih}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-2">
                            <input
                              type="text"
                              maxLength={200}
                              value={row.keterangan || ''}
                              onChange={(e) =>
                                handleUpdateMonthly(item.id, {
                                  keterangan: e.target.value,
                                })
                              }
                              placeholder="Contoh: Rusak terjatuh, meledak, dll"
                              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-teal-600"
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}

      {onSaveNow && (
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <p className="text-xs text-slate-600 tabular-nums">
            {saving
              ? 'Menyimpan perubahan ke server...'
              : hasUnsavedChanges
                ? 'Ada perubahan yang belum tersimpan.'
                : savedTimeLabel
                  ? `Tersimpan pukul ${savedTimeLabel}.`
                  : 'Perubahan otomatis tersimpan. Tekan Simpan / OK untuk menyimpan langsung.'}
          </p>
          <button
            type="button"
            onClick={() => void handleSaveClick()}
            disabled={saving}
            className={`inline-flex items-center justify-center gap-1.5 min-h-[40px] px-5 rounded-lg text-xs font-semibold text-white transition-colors disabled:opacity-70 whitespace-nowrap shrink-0 ${
              justSaved && !hasUnsavedChanges
                ? 'bg-emerald-700 hover:bg-emerald-800'
                : 'bg-teal-700 hover:bg-teal-800'
            }`}
          >
            {justSaved && !hasUnsavedChanges && !saving ? (
              <Check className="w-4 h-4 stroke-[3]" />
            ) : (
              <Save className={`w-4 h-4 ${saving ? 'animate-pulse' : ''}`} />
            )}
            <span>
              {saving
                ? 'Menyimpan...'
                : justSaved && !hasUnsavedChanges
                  ? 'OK · Tersimpan'
                  : 'Simpan / OK'}
            </span>
          </button>
        </div>
      )}
    </div>
  );
};
