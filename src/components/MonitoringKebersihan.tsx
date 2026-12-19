import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Download,
  RefreshCw,
  Save,
  Sparkles,
  Table2,
  Trash2,
} from 'lucide-react';
import { KEBERSIHAN_AREAS } from '../data/monitoringKebersihanCatalog';
import { getDaysInMonth } from '../data/monitoringPeralatanCatalog';
import {
  KebersihanAreaId,
  KebersihanDayEntry,
  MonitoringKebersihanMonthData,
  MonitoringShiftKey,
} from '../types';

export interface MonitoringKebersihanProps {
  monthKey: string;
  onChangeMonth: (nextMonthKey: string) => void;
  monthData: MonitoringKebersihanMonthData;
  onUpdateMonthData: (next: MonitoringKebersihanMonthData) => void;
  actorName: string;
  onRefresh?: () => void;
  refreshing?: boolean;
  saving?: boolean;
}

type KebersihanSubTab = 'checklist' | 'matriks';
type ShiftViewMode = 'shift1' | 'shift2' | 'compare';
type MatrixViewMode = 'shift1' | 'shift2' | 'both';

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

function shiftMonthKey(monthKey: string, delta: number): string {
  const [yStr, mStr] = monthKey.split('-');
  const d = new Date(Number(yStr), Number(mStr) - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function emptyKebersihanDay(): KebersihanDayEntry {
  return {
    s1: [],
    s2: [],
    p1: '',
    p2: '',
    n1: '',
    n2: '',
  };
}

export function exportMonitoringKebersihanToExcel(
  monthData: MonitoringKebersihanMonthData
): void {
  const daysCount = getDaysInMonth(monthData.monthKey);
  const dayCols = Array.from({ length: daysCount }, (_, i) => String(i + 1));
  const wb = XLSX.utils.book_new();

  for (const area of KEBERSIHAN_AREAS) {
    const areaDays = monthData.areas[area.id]?.days || {};
    const header = ['No', 'Tugas Kebersihan', 'Frekuensi', 'Shift', ...dayCols];
    const rows: Array<Array<string | number>> = [];

    area.tasks.forEach((task, idx) => {
      rows.push([
        idx + 1,
        task.label,
        task.freqNote || 'Harian',
        'S1',
        ...dayCols.map((d) => (areaDays[d]?.s1?.includes(task.id) ? '✓' : '')),
      ]);
      rows.push([
        '',
        '',
        '',
        'S2',
        ...dayCols.map((d) => (areaDays[d]?.s2?.includes(task.id) ? '✓' : '')),
      ]);
    });

    rows.push([
      '',
      'Paraf Supervisi',
      '',
      'S1',
      ...dayCols.map((d) => areaDays[d]?.p1 || ''),
    ]);
    rows.push([
      '',
      'Paraf Supervisi',
      '',
      'S2',
      ...dayCols.map((d) => areaDays[d]?.p2 || ''),
    ]);
    rows.push([
      '',
      'Catatan',
      '',
      'S1',
      ...dayCols.map((d) => areaDays[d]?.n1 || ''),
    ]);
    rows.push([
      '',
      'Catatan',
      '',
      'S2',
      ...dayCols.map((d) => areaDays[d]?.n2 || ''),
    ]);

    const safeSheetName = area.shortLabel.slice(0, 31);
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.aoa_to_sheet([header, ...rows]),
      safeSheetName
    );
  }

  XLSX.writeFile(wb, `Monitoring_Kebersihan_${monthData.monthKey}.xlsx`);
}

export const MonitoringKebersihan: React.FC<MonitoringKebersihanProps> = ({
  monthKey,
  onChangeMonth,
  monthData,
  onUpdateMonthData,
  actorName,
  onRefresh,
  refreshing = false,
  saving = false,
}) => {
  const [subTab, setSubTab] = useState<KebersihanSubTab>('checklist');
  const [selectedAreaId, setSelectedAreaId] =
    useState<KebersihanAreaId>('area');
  const [selectedDay, setSelectedDay] = useState<number>(() =>
    getDefaultDayForMonth(monthKey)
  );
  const [shiftMode, setShiftMode] = useState<ShiftViewMode>('shift1');
  const [matrixMode, setMatrixMode] = useState<MatrixViewMode>('both');

  const daysInMonth = useMemo(() => getDaysInMonth(monthKey), [monthKey]);
  const safeDay = Math.min(Math.max(1, selectedDay), daysInMonth);
  const dayKey = String(safeDay);

  const activeArea = useMemo(
    () =>
      KEBERSIHAN_AREAS.find((a) => a.id === selectedAreaId) ||
      KEBERSIHAN_AREAS[0],
    [selectedAreaId]
  );

  const dayEntry: KebersihanDayEntry = useMemo(
    () =>
      monthData.areas[activeArea.id]?.days?.[dayKey] || emptyKebersihanDay(),
    [monthData.areas, activeArea.id, dayKey]
  );

  const areaCompletionForDay = useMemo(() => {
    const map: Record<string, { s1: number; s2: number; total: number }> = {};
    for (const area of KEBERSIHAN_AREAS) {
      const entry = monthData.areas[area.id]?.days?.[dayKey];
      const validIds = new Set(area.tasks.map((t) => t.id));
      const s1 = (entry?.s1 || []).filter((id) => validIds.has(id)).length;
      const s2 = (entry?.s2 || []).filter((id) => validIds.has(id)).length;
      map[area.id] = { s1, s2, total: area.tasks.length };
    }
    return map;
  }, [monthData.areas, dayKey]);

  const updateDayEntry = (patch: Partial<KebersihanDayEntry>) => {
    const prevAreaDays = monthData.areas[activeArea.id]?.days || {};
    const prevEntry = prevAreaDays[dayKey] || emptyKebersihanDay();
    const nextEntry: KebersihanDayEntry = {
      ...prevEntry,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    onUpdateMonthData({
      ...monthData,
      areas: {
        ...monthData.areas,
        [activeArea.id]: {
          days: {
            ...prevAreaDays,
            [dayKey]: nextEntry,
          },
        },
      },
    });
  };

  const handleToggleTask = (taskId: string, shift: MonitoringShiftKey) => {
    const field = shift === 'shift1' ? 's1' : 's2';
    const currentList = dayEntry[field] || [];
    const exists = currentList.includes(taskId);
    const nextList = exists
      ? currentList.filter((id) => id !== taskId)
      : [...currentList, taskId];

    const parafPatch =
      shift === 'shift1' && !dayEntry.p1 && actorName
        ? { p1: actorName }
        : shift === 'shift2' && !dayEntry.p2 && actorName
          ? { p2: actorName }
          : {};

    updateDayEntry({
      [field]: nextList,
      ...parafPatch,
    });
  };

  const handleCheckAll = (shift: MonitoringShiftKey) => {
    const field = shift === 'shift1' ? 's1' : 's2';
    const parafPatch =
      shift === 'shift1' && !dayEntry.p1 && actorName
        ? { p1: actorName }
        : shift === 'shift2' && !dayEntry.p2 && actorName
          ? { p2: actorName }
          : {};
    updateDayEntry({
      [field]: activeArea.tasks.map((t) => t.id),
      ...parafPatch,
    });
  };

  const handleClearAll = (shift: MonitoringShiftKey) => {
    const field = shift === 'shift1' ? 's1' : 's2';
    updateDayEntry({ [field]: [] });
  };

  const handleSwitchMonth = (nextKey: string) => {
    onChangeMonth(nextKey);
    setSelectedDay(getDefaultDayForMonth(nextKey));
  };

  const activeShiftStat = areaCompletionForDay[activeArea.id] || {
    s1: 0,
    s2: 0,
    total: activeArea.tasks.length,
  };
  const s1Pct =
    activeShiftStat.total > 0
      ? Math.round((activeShiftStat.s1 / activeShiftStat.total) * 100)
      : 0;
  const s2Pct =
    activeShiftStat.total > 0
      ? Math.round((activeShiftStat.s2 / activeShiftStat.total) * 100)
      : 0;

  return (
    <div className="space-y-4">
      {/* Header Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5 text-teal-700" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Monitoring Kebersihan
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Checklist housekeeping harian seluruh area untuk Shift 1 &amp;
                Shift 2.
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
              onClick={() => exportMonitoringKebersihanToExcel(monthData)}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Excel</span>
            </button>

            {saving && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700">
                <Save className="w-3.5 h-3.5 animate-pulse" />
                <span>Menyimpan...</span>
              </span>
            )}
          </div>
        </div>

        {/* Sub-Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-1 border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={() => setSubTab('checklist')}
            className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors ${
              subTab === 'checklist'
                ? 'bg-teal-700 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <CheckCheck className="w-3.5 h-3.5" />
            <span>Checklist Harian (Shift 1 &amp; 2)</span>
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
            <span>Matriks Bulanan (1–{daysInMonth})</span>
          </button>
        </div>
      </div>

      {/* Area Selector Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-2.5">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-9 gap-1.5">
          {KEBERSIHAN_AREAS.map((area) => {
            const stat = areaCompletionForDay[area.id] || {
              s1: 0,
              s2: 0,
              total: area.tasks.length,
            };
            const isActive = area.id === activeArea.id;
            const activeCount =
              shiftMode === 'shift2' ? stat.s2 : stat.s1;
            const isDone =
              shiftMode === 'compare'
                ? stat.s1 === stat.total && stat.s2 === stat.total
                : activeCount === stat.total;

            return (
              <button
                key={area.id}
                type="button"
                onClick={() => setSelectedAreaId(area.id)}
                className={`px-2.5 py-2 rounded-lg border text-left transition-colors min-h-[48px] flex flex-col justify-between ${
                  isActive
                    ? 'bg-teal-700 border-teal-700 text-white'
                    : isDone
                      ? 'bg-emerald-50/70 border-emerald-200 text-slate-900 hover:bg-emerald-50'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span className="text-[11px] font-bold leading-tight truncate">
                  {area.shortLabel}
                </span>
                <span
                  className={`text-[10px] tabular-nums mt-0.5 ${
                    isActive
                      ? 'text-teal-100'
                      : isDone
                        ? 'text-emerald-700 font-semibold'
                        : 'text-slate-500'
                  }`}
                >
                  {shiftMode === 'compare'
                    ? `S1:${stat.s1} · S2:${stat.s2}`
                    : `${activeCount}/${stat.total}`}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: CHECKLIST HARIAN */}
      {subTab === 'checklist' && (
        <div className="space-y-4">
          {/* Controls & Progress */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {activeArea.title}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {activeArea.subtitle}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Day Picker */}
                <div className="inline-flex items-center border border-slate-300 rounded-lg bg-white overflow-hidden">
                  <button
                    type="button"
                    disabled={safeDay <= 1}
                    onClick={() => setSelectedDay((d) => Math.max(1, d - 1))}
                    aria-label="Hari sebelumnya"
                    className="min-h-[38px] w-9 flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <select
                    aria-label="Pilih tanggal"
                    value={safeDay}
                    onChange={(e) => setSelectedDay(Number(e.target.value))}
                    className="min-h-[38px] px-2 text-xs font-bold text-slate-900 bg-white outline-none tabular-nums"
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
                    className="min-h-[38px] w-9 flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                {/* Shift Mode Toggle */}
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5">
                  <button
                    type="button"
                    onClick={() => setShiftMode('shift1')}
                    className={`min-h-[34px] px-3 rounded-md text-xs font-bold transition-colors whitespace-nowrap ${
                      shiftMode === 'shift1'
                        ? 'bg-teal-700 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Shift 1
                  </button>
                  <button
                    type="button"
                    onClick={() => setShiftMode('shift2')}
                    className={`min-h-[34px] px-3 rounded-md text-xs font-bold transition-colors whitespace-nowrap ${
                      shiftMode === 'shift2'
                        ? 'bg-amber-600 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Shift 2
                  </button>
                  <button
                    type="button"
                    onClick={() => setShiftMode('compare')}
                    className={`min-h-[34px] px-3 rounded-md text-xs font-bold transition-colors whitespace-nowrap ${
                      shiftMode === 'compare'
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Bandingkan
                  </button>
                </div>
              </div>
            </div>

            {/* Progress Bars */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] font-semibold">
                  <span className="text-slate-700">Progress Shift 1</span>
                  <span className="text-teal-800 tabular-nums">
                    {activeShiftStat.s1}/{activeShiftStat.total} ({s1Pct}%)
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full bg-teal-700 transition-all duration-200"
                    style={{ width: `${s1Pct}%` }}
                  />
                </div>
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] font-semibold">
                  <span className="text-slate-700">Progress Shift 2</span>
                  <span className="text-amber-700 tabular-nums">
                    {activeShiftStat.s2}/{activeShiftStat.total} ({s2Pct}%)
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full bg-amber-600 transition-all duration-200"
                    style={{ width: `${s2Pct}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Bulk Actions */}
            {shiftMode !== 'compare' && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                <p className="text-[11px] text-slate-500">
                  Ketuk baris tugas untuk menandai selesai pada{' '}
                  <span className="font-semibold text-slate-800">
                    {shiftMode === 'shift1' ? 'Shift 1' : 'Shift 2'}
                  </span>
                  .
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleCheckAll(shiftMode)}
                    className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-lg border border-teal-200 bg-teal-50 hover:bg-teal-100 text-xs font-semibold text-teal-800"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    <span>Tandai Semua</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleClearAll(shiftMode)}
                    className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Kosongkan</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Checklist Items */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {shiftMode === 'compare' && (
              <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <span>Uraian Tugas</span>
                <div className="flex items-center gap-5 pr-1">
                  <span className="w-10 text-center text-teal-800">S1</span>
                  <span className="w-10 text-center text-amber-700">S2</span>
                </div>
              </div>
            )}

            <div className="divide-y divide-slate-100">
              {activeArea.tasks.map((task, idx) => {
                const checkedS1 = dayEntry.s1.includes(task.id);
                const checkedS2 = dayEntry.s2.includes(task.id);

                if (shiftMode === 'compare') {
                  return (
                    <div
                      key={task.id}
                      className="px-4 py-3 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span className="text-xs font-semibold text-slate-400 tabular-nums w-5 shrink-0 pt-0.5">
                          {idx + 1}.
                        </span>
                        <div className="min-w-0">
                          <span className="text-xs sm:text-sm text-slate-800 leading-snug">
                            {task.label}
                          </span>
                          {task.freqNote && (
                            <span className="ml-1.5 text-[11px] font-semibold text-slate-500">
                              · {task.freqNote}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-5 shrink-0 pr-1">
                        <button
                          type="button"
                          onClick={() => handleToggleTask(task.id, 'shift1')}
                          aria-label={`${task.label} Shift 1`}
                          className={`w-10 h-10 rounded-lg border flex items-center justify-center transition-colors ${
                            checkedS1
                              ? 'bg-teal-700 border-teal-700 text-white'
                              : 'bg-white border-slate-300 text-transparent hover:border-teal-500'
                          }`}
                        >
                          <Check className="w-4 h-4 stroke-[3]" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleTask(task.id, 'shift2')}
                          aria-label={`${task.label} Shift 2`}
                          className={`w-10 h-10 rounded-lg border flex items-center justify-center transition-colors ${
                            checkedS2
                              ? 'bg-amber-600 border-amber-600 text-white'
                              : 'bg-white border-slate-300 text-transparent hover:border-amber-500'
                          }`}
                        >
                          <Check className="w-4 h-4 stroke-[3]" />
                        </button>
                      </div>
                    </div>
                  );
                }

                const isChecked =
                  shiftMode === 'shift1' ? checkedS1 : checkedS2;
                const activeColor =
                  shiftMode === 'shift1'
                    ? 'bg-teal-700 border-teal-700'
                    : 'bg-amber-600 border-amber-600';

                return (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => handleToggleTask(task.id, shiftMode)}
                    className={`w-full text-left px-4 py-3 flex items-start gap-3 transition-colors min-h-[48px] ${
                      isChecked
                        ? shiftMode === 'shift1'
                          ? 'bg-teal-50/40 hover:bg-teal-50/70'
                          : 'bg-amber-50/40 hover:bg-amber-50/70'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className={`mt-0.5 w-6 h-6 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                        isChecked
                          ? `${activeColor} text-white`
                          : 'bg-white border-slate-300 text-transparent'
                      }`}
                    >
                      <Check className="w-4 h-4 stroke-[3]" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <span
                        className={`text-xs sm:text-sm leading-snug ${
                          isChecked
                            ? 'text-slate-900 font-medium'
                            : 'text-slate-800'
                        }`}
                      >
                        <span className="text-slate-400 font-semibold tabular-nums mr-1.5">
                          {idx + 1}.
                        </span>
                        {task.label}
                      </span>
                      {task.freqNote && (
                        <span className="ml-1.5 text-[11px] font-semibold text-slate-500">
                          · {task.freqNote}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {activeArea.notes.length > 0 && (
              <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 space-y-0.5">
                {activeArea.notes.map((n, i) => (
                  <p key={i} className="text-[11px] text-slate-600">
                    {n}
                  </p>
                ))}
              </div>
            )}
          </div>

          {/* Paraf Supervisi & Catatan */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2.5">
              <p className="text-xs font-bold uppercase tracking-wider text-teal-800">
                Supervisi Shift 1
              </p>
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-slate-600">
                  Paraf / Nama Supervisi
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={dayEntry.p1 || ''}
                  onChange={(e) => updateDayEntry({ p1: e.target.value })}
                  placeholder={actorName || 'Nama petugas / SPV Shift 1'}
                  className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-600"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-slate-600">
                  Catatan Shift 1
                </label>
                <input
                  type="text"
                  maxLength={240}
                  value={dayEntry.n1 || ''}
                  onChange={(e) => updateDayEntry({ n1: e.target.value })}
                  placeholder="Catatan kebersihan atau kendala"
                  className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-600"
                />
              </div>
            </div>

            <div className="space-y-2.5">
              <p className="text-xs font-bold uppercase tracking-wider text-amber-700">
                Supervisi Shift 2
              </p>
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-slate-600">
                  Paraf / Nama Supervisi
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={dayEntry.p2 || ''}
                  onChange={(e) => updateDayEntry({ p2: e.target.value })}
                  placeholder={actorName || 'Nama petugas / SPV Shift 2'}
                  className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-amber-600"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-slate-600">
                  Catatan Shift 2
                </label>
                <input
                  type="text"
                  maxLength={240}
                  value={dayEntry.n2 || ''}
                  onChange={(e) => updateDayEntry({ n2: e.target.value })}
                  placeholder="Catatan kebersihan atau kendala"
                  className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-amber-600"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: MATRIKS BULANAN */}
      {subTab === 'matriks' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                {activeArea.title}
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Rekap centang harian tanggal 1–{daysInMonth} untuk{' '}
                {formatMonthLabel(monthKey)}.
              </p>
            </div>
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
              {(
                [
                  { id: 'both', label: 'Gabungan' },
                  { id: 'shift1', label: 'Shift 1' },
                  { id: 'shift2', label: 'Shift 2' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMatrixMode(opt.id)}
                  className={`min-h-[32px] px-3 rounded-md text-xs font-semibold transition-colors ${
                    matrixMode === opt.id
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
                  <th className="sticky left-0 z-10 bg-slate-50 px-3 py-2.5 font-bold text-slate-700 border-r border-slate-200 min-w-[230px]">
                    Tugas Kebersihan
                  </th>
                  {Array.from({ length: daysInMonth }, (_, i) => i + 1).map(
                    (d) => (
                      <th
                        key={d}
                        onClick={() => {
                          setSelectedDay(d);
                          setSubTab('checklist');
                        }}
                        title={`Buka checklist tanggal ${d}`}
                        className="px-1.5 py-2.5 text-center font-semibold text-slate-600 border-r border-slate-100 min-w-[34px] cursor-pointer hover:bg-teal-50 hover:text-teal-800 tabular-nums"
                      >
                        {d}
                      </th>
                    )
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeArea.tasks.map((task, idx) => (
                  <tr key={task.id} className="hover:bg-slate-50/70">
                    <td className="sticky left-0 z-10 bg-white px-3 py-2 border-r border-slate-200 text-slate-800">
                      <span className="text-slate-400 font-semibold tabular-nums mr-1.5">
                        {idx + 1}.
                      </span>
                      <span className="font-medium">{task.label}</span>
                      {task.freqNote && (
                        <span className="ml-1 text-[10px] text-slate-500">
                          · {task.freqNote}
                        </span>
                      )}
                    </td>
                    {Array.from({ length: daysInMonth }, (_, i) => i + 1).map(
                      (d) => {
                        const entry =
                          monthData.areas[activeArea.id]?.days?.[String(d)];
                        const s1 = entry?.s1?.includes(task.id) ?? false;
                        const s2 = entry?.s2?.includes(task.id) ?? false;
                        if (matrixMode === 'shift1') {
                          return (
                            <td
                              key={d}
                              className={`px-1 py-2 text-center border-r border-slate-100 ${
                                s1 ? 'bg-teal-50 text-teal-800 font-bold' : 'text-slate-200'
                              }`}
                            >
                              {s1 ? '✓' : '·'}
                            </td>
                          );
                        }
                        if (matrixMode === 'shift2') {
                          return (
                            <td
                              key={d}
                              className={`px-1 py-2 text-center border-r border-slate-100 ${
                                s2 ? 'bg-amber-50 text-amber-800 font-bold' : 'text-slate-200'
                              }`}
                            >
                              {s2 ? '✓' : '·'}
                            </td>
                          );
                        }
                        return (
                          <td
                            key={d}
                            className={`px-1 py-2 text-center border-r border-slate-100 text-[10px] font-bold ${
                              s1 && s2
                                ? 'bg-emerald-50 text-emerald-700'
                                : s1
                                  ? 'bg-teal-50 text-teal-800'
                                  : s2
                                    ? 'bg-amber-50 text-amber-700'
                                    : 'text-slate-200'
                            }`}
                          >
                            {s1 && s2 ? '1+2' : s1 ? '1' : s2 ? '2' : '·'}
                          </td>
                        );
                      }
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 text-[11px] text-slate-600 flex flex-wrap gap-x-4 gap-y-1">
            <span>
              <strong className="text-emerald-700">1+2</strong> = Selesai Shift
              1 &amp; 2
            </span>
            <span>
              <strong className="text-teal-800">1</strong> = Hanya Shift 1
            </span>
            <span>
              <strong className="text-amber-700">2</strong> = Hanya Shift 2
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
