import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarCheck2,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Download,
  RefreshCw,
  Save,
  Sparkles,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import {
  KEBERSIHAN_BAGIAN,
  KEBERSIHAN_BAGIAN_GROUPS,
  KebersihanBagianMeta,
  KebersihanBagianTaskRef,
} from '../data/monitoringKebersihanCatalog';
import { getDaysInMonth } from '../data/monitoringPeralatanCatalog';
import {
  KebersihanBagianGroupId,
  KebersihanBagianId,
  KebersihanDayEntry,
  MonitoringKebersihanMonthData,
  MonitoringShiftKey,
} from '../types';
import {
  exportStyledWorkbook,
  StyledExcelCellTone,
  StyledExcelMerge,
  StyledExcelSheetSpec,
} from '../utils/excel';

export interface MonitoringKebersihanProps {
  monthKey: string;
  onChangeMonth: (nextMonthKey: string) => void;
  monthData: MonitoringKebersihanMonthData;
  onUpdateMonthData: (next: MonitoringKebersihanMonthData) => void;
  actorName: string;
  onRefresh?: () => void;
  onSaveNow?: () => Promise<boolean> | void;
  hasUnsavedChanges?: boolean;
  lastSavedAt?: string | null;
  refreshing?: boolean;
  saving?: boolean;
  isPimpinan?: boolean;
}

type KebersihanSubTab = 'checklist' | 'rekap' | 'matriks';
type ShiftViewMode = 'shift1' | 'shift2' | 'compare';
type MatrixViewMode = 'shift1' | 'shift2' | 'both';
type GroupFilter = 'all' | KebersihanBagianGroupId;
type BulkCheckScope = 'all' | 'bagian' | 'fasilitas' | 'active';
type BulkCheckShift = 'both' | 'shift1' | 'shift2';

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

const GROUP_LABEL_BY_ID: Record<KebersihanBagianGroupId, string> = {
  bagian: 'Per Bagian',
  fasilitas: 'Area Umum & Fasilitas',
};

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

function isTaskChecked(
  monthData: MonitoringKebersihanMonthData,
  task: KebersihanBagianTaskRef,
  dayKey: string,
  shift: MonitoringShiftKey
): boolean {
  const field = shift === 'shift1' ? 's1' : 's2';
  const list = monthData.areas[task.sourceAreaId]?.days?.[dayKey]?.[field];
  return Array.isArray(list) && list.includes(task.sourceTaskId);
}

function getBagianMetaEntry(
  monthData: MonitoringKebersihanMonthData,
  bagian: KebersihanBagianMeta,
  dayKey: string
): { p1: string; p2: string; n1: string; n2: string } {
  const own = monthData.areas[bagian.id]?.days?.[dayKey];
  const fallback = bagian.legacyMetaAreaId
    ? monthData.areas[bagian.legacyMetaAreaId]?.days?.[dayKey]
    : undefined;
  return {
    p1: own?.p1 || fallback?.p1 || '',
    p2: own?.p2 || fallback?.p2 || '',
    n1: own?.n1 || fallback?.n1 || '',
    n2: own?.n2 || fallback?.n2 || '',
  };
}

function setAreaDayEntry(
  areas: MonitoringKebersihanMonthData['areas'],
  areaId: string,
  dayKey: string,
  nextEntry: KebersihanDayEntry
): MonitoringKebersihanMonthData['areas'] {
  const prevAreaDays = areas[areaId]?.days || {};
  return {
    ...areas,
    [areaId]: {
      days: {
        ...prevAreaDays,
        [dayKey]: nextEntry,
      },
    },
  };
}

function patchBagianMeta(
  areas: MonitoringKebersihanMonthData['areas'],
  bagian: KebersihanBagianMeta,
  dayKey: string,
  patch: Partial<Pick<KebersihanDayEntry, 'p1' | 'p2' | 'n1' | 'n2'>>
): MonitoringKebersihanMonthData['areas'] {
  const prevEntry = areas[bagian.id]?.days?.[dayKey] || emptyKebersihanDay();
  return setAreaDayEntry(areas, bagian.id, dayKey, {
    ...prevEntry,
    ...patch,
    updatedAt: new Date().toISOString(),
  });
}

export function exportMonitoringKebersihanToExcel(
  monthData: MonitoringKebersihanMonthData
): void {
  const daysCount = getDaysInMonth(monthData.monthKey);
  const dayCols = Array.from({ length: daysCount }, (_, i) => String(i + 1));
  const monthLabel = formatMonthLabel(monthData.monthKey);
  const sheets: StyledExcelSheetSpec[] = [];

  // Sheet 1: Ringkasan per Bagian
  let totalTasks = 0;
  let totalTarget = 0;
  let totalS1 = 0;
  let totalS2 = 0;

  const summaryRows = KEBERSIHAN_BAGIAN.map((bagian, idx) => {
    const target = bagian.tasks.length * daysCount;
    let s1Done = 0;
    let s2Done = 0;
    for (const d of dayCols) {
      for (const t of bagian.tasks) {
        if (isTaskChecked(monthData, t, d, 'shift1')) s1Done += 1;
        if (isTaskChecked(monthData, t, d, 'shift2')) s2Done += 1;
      }
    }
    totalTasks += bagian.tasks.length;
    totalTarget += target;
    totalS1 += s1Done;
    totalS2 += s2Done;
    const s1Pct = target > 0 ? s1Done / target : 0;
    const s2Pct = target > 0 ? s2Done / target : 0;
    return [
      idx + 1,
      GROUP_LABEL_BY_ID[bagian.group],
      bagian.shortLabel,
      bagian.tasks.length,
      target,
      s1Done,
      s1Pct,
      s2Done,
      s2Pct,
    ];
  });

  const summaryRowTones: Array<StyledExcelCellTone | undefined> = summaryRows.map(
    (_, i) => (i % 2 === 1 ? 'zebra' : 'default')
  );
  summaryRows.push([
    '',
    'TOTAL',
    `${KEBERSIHAN_BAGIAN.length} Bagian`,
    totalTasks,
    totalTarget,
    totalS1,
    totalTarget > 0 ? totalS1 / totalTarget : 0,
    totalS2,
    totalTarget > 0 ? totalS2 / totalTarget : 0,
  ]);
  summaryRowTones.push('total');

  sheets.push({
    name: 'Rekap Per Bagian',
    title: 'REKAP MONITORING KEBERSIHAN PER BAGIAN — PENYETAN 234',
    subtitle: `Periode: ${monthLabel} · Total ${KEBERSIHAN_BAGIAN.length} bagian (${totalTasks} tugas) · ${daysCount} hari`,
    columnCount: 9,
    headers: [
      [
        'No',
        'Kelompok',
        'Bagian',
        'Jml Tugas',
        'Target Bulanan',
        'Selesai Shift 1',
        '% Shift 1',
        'Selesai Shift 2',
        '% Shift 2',
      ],
    ],
    headerTones: [
      'header',
      'header',
      'header',
      'header',
      'header',
      'header-teal',
      'header-teal',
      'header-amber',
      'header-amber',
    ],
    rows: summaryRows,
    rowTones: summaryRowTones,
    columnAligns: [
      'center',
      'left',
      'left',
      'right',
      'right',
      'right',
      'right',
      'right',
      'right',
    ],
    columnNumFmts: [
      undefined,
      undefined,
      undefined,
      '#,##0',
      '#,##0',
      '#,##0',
      '0.0%',
      '#,##0',
      '0.0%',
    ],
    columnWidthBounds: [
      { min: 6, max: 7 },
      { min: 22, max: 26 },
      { min: 16, max: 24 },
      { min: 11, max: 14 },
      { min: 14, max: 18 },
      { min: 14, max: 18 },
      { min: 11, max: 14 },
      { min: 14, max: 18 },
      { min: 11, max: 14 },
    ],
    freezeCols: 0,
    autoFilter: false,
    landscape: true,
    footerNotes: [
      'Keterangan: Target Bulanan = Jumlah Tugas × Jumlah Hari dalam bulan tersebut (per shift).',
    ],
  });

  // Sheet per Bagian (header starts on Excel row 5: 1=title, 2=subtitle, 3=spacer, 4=header)
  const HEADER_ROW = 4;
  const DATA_START_ROW = HEADER_ROW + 1;

  for (const bagian of KEBERSIHAN_BAGIAN) {
    const colCount = 4 + daysCount;
    const rows: Array<Array<string | number>> = [];
    const rowTones: Array<StyledExcelCellTone | undefined> = [];
    const cellTones: Record<string, StyledExcelCellTone> = {};
    const merges: StyledExcelMerge[] = [];

    bagian.tasks.forEach((task, idx) => {
      const r1 = rows.length;
      const r2 = r1 + 1;
      const excelR1 = DATA_START_ROW + r1;
      const excelR2 = DATA_START_ROW + r2;

      rows.push([
        idx + 1,
        task.label,
        task.freqNote || 'Harian',
        'S1',
        ...dayCols.map((d) =>
          isTaskChecked(monthData, task, d, 'shift1') ? '✓' : ''
        ),
      ]);
      rowTones.push(idx % 2 === 1 ? 'zebra' : 'default');
      cellTones[`${r1}:3`] = 'shift1';

      rows.push([
        '',
        '',
        '',
        'S2',
        ...dayCols.map((d) =>
          isTaskChecked(monthData, task, d, 'shift2') ? '✓' : ''
        ),
      ]);
      rowTones.push(idx % 2 === 1 ? 'zebra' : 'default');
      cellTones[`${r2}:3`] = 'shift2';

      // Merge No, Tugas Kebersihan, and Frekuensi vertically across S1 & S2
      merges.push({ startRow: excelR1, startCol: 1, endRow: excelR2, endCol: 1 });
      merges.push({ startRow: excelR1, startCol: 2, endRow: excelR2, endCol: 2 });
      merges.push({ startRow: excelR1, startCol: 3, endRow: excelR2, endCol: 3 });
    });

    // Paraf Supervisi (S1 & S2)
    const parafR1 = rows.length;
    const parafR2 = parafR1 + 1;
    rows.push([
      '',
      'Paraf Supervisi',
      '',
      'S1',
      ...dayCols.map((d) => getBagianMetaEntry(monthData, bagian, d).p1),
    ]);
    rowTones.push('paraf');
    cellTones[`${parafR1}:3`] = 'shift1';

    rows.push([
      '',
      '',
      '',
      'S2',
      ...dayCols.map((d) => getBagianMetaEntry(monthData, bagian, d).p2),
    ]);
    rowTones.push('paraf');
    cellTones[`${parafR2}:3`] = 'shift2';
    merges.push({
      startRow: DATA_START_ROW + parafR1,
      startCol: 1,
      endRow: DATA_START_ROW + parafR2,
      endCol: 3,
    });

    // Catatan (S1 & S2)
    const noteR1 = rows.length;
    const noteR2 = noteR1 + 1;
    rows.push([
      '',
      'Catatan',
      '',
      'S1',
      ...dayCols.map((d) => getBagianMetaEntry(monthData, bagian, d).n1),
    ]);
    rowTones.push('note');
    cellTones[`${noteR1}:3`] = 'shift1';

    rows.push([
      '',
      '',
      '',
      'S2',
      ...dayCols.map((d) => getBagianMetaEntry(monthData, bagian, d).n2),
    ]);
    rowTones.push('note');
    cellTones[`${noteR2}:3`] = 'shift2';
    merges.push({
      startRow: DATA_START_ROW + noteR1,
      startCol: 1,
      endRow: DATA_START_ROW + noteR2,
      endCol: 3,
    });

    sheets.push({
      name: bagian.shortLabel,
      title: `MONITORING KEBERSIHAN — ${bagian.title.toUpperCase()}`,
      subtitle: `${GROUP_LABEL_BY_ID[bagian.group]} · Bulan ${monthLabel} · ${bagian.tasks.length} tugas · Format Harian (Tanggal 1–${daysCount})`,
      columnCount: colCount,
      headers: [['No', 'Tugas Kebersihan', 'Frekuensi', 'Shift', ...dayCols]],
      rows,
      rowTones,
      cellTones,
      merges,
      columnAligns: [
        'center',
        'left',
        'center',
        'center',
        ...dayCols.map(() => 'center' as const),
      ],
      columnWidthBounds: [
        { min: 5, max: 6 },
        { min: 30, max: 44 },
        { min: 11, max: 16 },
        { min: 6, max: 7 },
        ...dayCols.map(() => ({ min: 4.5, max: 14 })),
      ],
      freezeCols: 4,
      landscape: true,
      smartStatusStyle: true,
      footerNotes: [
        'Keterangan: ✓ = Selesai dilaksanakan · S1 = Shift 1 · S2 = Shift 2',
      ],
    });
  }

  void exportStyledWorkbook(
    `Monitoring_Kebersihan_PerBagian_${monthData.monthKey}.xlsx`,
    sheets
  );
}

export const MonitoringKebersihan: React.FC<MonitoringKebersihanProps> = ({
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
  isPimpinan = false,
}) => {
  const [subTab, setSubTab] = useState<KebersihanSubTab>('checklist');
  const [groupFilter, setGroupFilter] = useState<GroupFilter>('all');
  const [selectedBagianId, setSelectedBagianId] =
    useState<KebersihanBagianId>('sambal');
  const [selectedDay, setSelectedDay] = useState<number>(() =>
    getDefaultDayForMonth(monthKey)
  );
  const [shiftMode, setShiftMode] = useState<ShiftViewMode>('shift1');
  const [matrixMode, setMatrixMode] = useState<MatrixViewMode>('both');
  const [justSaved, setJustSaved] = useState(false);
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [bulkDays, setBulkDays] = useState<number[]>(() => [
    getDefaultDayForMonth(monthKey),
  ]);
  const [bulkScope, setBulkScope] = useState<BulkCheckScope>('all');
  const [bulkShift, setBulkShift] = useState<BulkCheckShift>('both');
  const [bulkNotice, setBulkNotice] = useState<string | null>(null);
  const justSavedTimerRef = useRef<number | null>(null);
  const bulkNoticeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (justSavedTimerRef.current !== null) {
        window.clearTimeout(justSavedTimerRef.current);
      }
      if (bulkNoticeTimerRef.current !== null) {
        window.clearTimeout(bulkNoticeTimerRef.current);
      }
    };
  }, []);

  const handleSaveClick = async () => {
    if (!onSaveNow || saving) return;
    const ok = await onSaveNow();
    if (ok !== false) {
      setJustSaved(true);
      if (justSavedTimerRef.current !== null) {
        window.clearTimeout(justSavedTimerRef.current);
      }
      justSavedTimerRef.current = window.setTimeout(() => {
        justSavedTimerRef.current = null;
        setJustSaved(false);
      }, 3500);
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

  const visibleBagianList = useMemo(
    () =>
      groupFilter === 'all'
        ? KEBERSIHAN_BAGIAN
        : KEBERSIHAN_BAGIAN.filter((b) => b.group === groupFilter),
    [groupFilter]
  );

  const activeBagian = useMemo(
    () =>
      KEBERSIHAN_BAGIAN.find((b) => b.id === selectedBagianId) ||
      KEBERSIHAN_BAGIAN[0],
    [selectedBagianId]
  );

  const activeMeta = useMemo(
    () => getBagianMetaEntry(monthData, activeBagian, dayKey),
    [monthData, activeBagian, dayKey]
  );

  const bagianStatsForDay = useMemo(() => {
    const map: Record<string, { s1: number; s2: number; total: number }> = {};
    for (const bagian of KEBERSIHAN_BAGIAN) {
      let s1 = 0;
      let s2 = 0;
      for (const task of bagian.tasks) {
        if (isTaskChecked(monthData, task, dayKey, 'shift1')) s1 += 1;
        if (isTaskChecked(monthData, task, dayKey, 'shift2')) s2 += 1;
      }
      map[bagian.id] = { s1, s2, total: bagian.tasks.length };
    }
    return map;
  }, [monthData, dayKey]);

  const groupProgressForDay = useMemo(() => {
    const out: Record<
      KebersihanBagianGroupId,
      { s1: number; s2: number; total: number; doneBagianS1: number; doneBagianS2: number; countBagian: number }
    > = {
      bagian: { s1: 0, s2: 0, total: 0, doneBagianS1: 0, doneBagianS2: 0, countBagian: 0 },
      fasilitas: { s1: 0, s2: 0, total: 0, doneBagianS1: 0, doneBagianS2: 0, countBagian: 0 },
    };
    for (const bagian of KEBERSIHAN_BAGIAN) {
      const stat = bagianStatsForDay[bagian.id];
      const bucket = out[bagian.group];
      bucket.s1 += stat.s1;
      bucket.s2 += stat.s2;
      bucket.total += stat.total;
      bucket.countBagian += 1;
      if (stat.total > 0 && stat.s1 === stat.total) bucket.doneBagianS1 += 1;
      if (stat.total > 0 && stat.s2 === stat.total) bucket.doneBagianS2 += 1;
    }
    return out;
  }, [bagianStatsForDay]);

  const overallDayStats = useMemo(() => {
    let s1 = 0;
    let s2 = 0;
    let total = 0;
    for (const bagian of KEBERSIHAN_BAGIAN) {
      const stat = bagianStatsForDay[bagian.id];
      s1 += stat.s1;
      s2 += stat.s2;
      total += stat.total;
    }
    return {
      s1,
      s2,
      total,
      s1Pct: total > 0 ? Math.round((s1 / total) * 100) : 0,
      s2Pct: total > 0 ? Math.round((s2 / total) * 100) : 0,
    };
  }, [bagianStatsForDay]);

  const handleSelectGroupFilter = (next: GroupFilter) => {
    setGroupFilter(next);
    if (next !== 'all' && activeBagian.group !== next) {
      const firstInGroup = KEBERSIHAN_BAGIAN.find((b) => b.group === next);
      if (firstInGroup) setSelectedBagianId(firstInGroup.id);
    }
  };

  const handleUpdateMeta = (
    patch: Partial<Pick<KebersihanDayEntry, 'p1' | 'p2' | 'n1' | 'n2'>>
  ) => {
    const nextAreas = patchBagianMeta(monthData.areas, activeBagian, dayKey, patch);
    onUpdateMonthData({
      ...monthData,
      areas: nextAreas,
    });
  };

  const handleToggleTask = (
    task: KebersihanBagianTaskRef,
    shift: MonitoringShiftKey
  ) => {
    const field = shift === 'shift1' ? 's1' : 's2';
    const prevEntry =
      monthData.areas[task.sourceAreaId]?.days?.[dayKey] || emptyKebersihanDay();
    const currentList = Array.isArray(prevEntry[field]) ? prevEntry[field] : [];
    const exists = currentList.includes(task.sourceTaskId);
    const nextList = exists
      ? currentList.filter((id) => id !== task.sourceTaskId)
      : [...currentList, task.sourceTaskId];

    let nextAreas = setAreaDayEntry(
      monthData.areas,
      task.sourceAreaId,
      dayKey,
      {
        ...prevEntry,
        [field]: nextList,
        updatedAt: new Date().toISOString(),
      }
    );

    const parafField = shift === 'shift1' ? 'p1' : 'p2';
    if (!activeMeta[parafField] && actorName) {
      nextAreas = patchBagianMeta(nextAreas, activeBagian, dayKey, {
        [parafField]: actorName,
      });
    }

    onUpdateMonthData({
      ...monthData,
      areas: nextAreas,
    });
  };

  const handleCheckAll = (shift: MonitoringShiftKey) => {
    const field = shift === 'shift1' ? 's1' : 's2';
    const bySourceArea = new Map<string, string[]>();
    for (const task of activeBagian.tasks) {
      const list = bySourceArea.get(task.sourceAreaId) || [];
      list.push(task.sourceTaskId);
      bySourceArea.set(task.sourceAreaId, list);
    }

    let nextAreas = monthData.areas;
    for (const [sourceAreaId, idsToAdd] of bySourceArea.entries()) {
      const prevEntry = nextAreas[sourceAreaId]?.days?.[dayKey] || emptyKebersihanDay();
      const merged = Array.from(
        new Set([...(Array.isArray(prevEntry[field]) ? prevEntry[field] : []), ...idsToAdd])
      );
      nextAreas = setAreaDayEntry(nextAreas, sourceAreaId, dayKey, {
        ...prevEntry,
        [field]: merged,
        updatedAt: new Date().toISOString(),
      });
    }

    const parafField = shift === 'shift1' ? 'p1' : 'p2';
    if (!activeMeta[parafField] && actorName) {
      nextAreas = patchBagianMeta(nextAreas, activeBagian, dayKey, {
        [parafField]: actorName,
      });
    }

    onUpdateMonthData({
      ...monthData,
      areas: nextAreas,
    });
  };

  const handleClearAll = (shift: MonitoringShiftKey) => {
    const field = shift === 'shift1' ? 's1' : 's2';
    const bySourceArea = new Map<string, Set<string>>();
    for (const task of activeBagian.tasks) {
      const set = bySourceArea.get(task.sourceAreaId) || new Set<string>();
      set.add(task.sourceTaskId);
      bySourceArea.set(task.sourceAreaId, set);
    }

    let nextAreas = monthData.areas;
    for (const [sourceAreaId, idsToRemove] of bySourceArea.entries()) {
      const prevEntry = nextAreas[sourceAreaId]?.days?.[dayKey];
      if (!prevEntry) continue;
      const filtered = (Array.isArray(prevEntry[field]) ? prevEntry[field] : []).filter(
        (id) => !idsToRemove.has(id)
      );
      nextAreas = setAreaDayEntry(nextAreas, sourceAreaId, dayKey, {
        ...prevEntry,
        [field]: filtered,
        updatedAt: new Date().toISOString(),
      });
    }

    onUpdateMonthData({
      ...monthData,
      areas: nextAreas,
    });
  };

  const handleSwitchMonth = (nextKey: string) => {
    onChangeMonth(nextKey);
    const nextDay = getDefaultDayForMonth(nextKey);
    setSelectedDay(nextDay);
    setBulkModalOpen(false);
    setBulkDays([nextDay]);
  };

  const bagianGroupCount = useMemo(
    () => KEBERSIHAN_BAGIAN.filter((b) => b.group === 'bagian').length,
    []
  );
  const fasilitasGroupCount = useMemo(
    () => KEBERSIHAN_BAGIAN.filter((b) => b.group === 'fasilitas').length,
    []
  );

  const bulkTargetBagian = useMemo(() => {
    if (bulkScope === 'active') return [activeBagian];
    if (bulkScope === 'bagian') {
      return KEBERSIHAN_BAGIAN.filter((b) => b.group === 'bagian');
    }
    if (bulkScope === 'fasilitas') {
      return KEBERSIHAN_BAGIAN.filter((b) => b.group === 'fasilitas');
    }
    return KEBERSIHAN_BAGIAN;
  }, [bulkScope, activeBagian]);

  const bulkRangeEndDay = useMemo(() => {
    const today = new Date();
    const curKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
    if (monthKey === curKey) return Math.min(today.getDate(), daysInMonth);
    return safeDay;
  }, [monthKey, daysInMonth, safeDay]);

  const openBulkModal = () => {
    if (!isPimpinan) return;
    setBulkDays([safeDay]);
    setBulkScope('all');
    setBulkShift('both');
    setBulkModalOpen(true);
  };

  const toggleBulkDay = (d: number) => {
    setBulkDays((prev) =>
      prev.includes(d)
        ? prev.filter((item) => item !== d)
        : [...prev, d].sort((a, b) => a - b)
    );
  };

  const handleApplyBulkCheckDates = () => {
    if (!isPimpinan) return;
    const validDays = Array.from(
      new Set(bulkDays.filter((d) => d >= 1 && d <= daysInMonth))
    ).sort((a, b) => a - b);
    if (validDays.length === 0 || bulkTargetBagian.length === 0) return;

    const shiftsToApply: MonitoringShiftKey[] =
      bulkShift === 'both' ? ['shift1', 'shift2'] : [bulkShift];
    const nowIso = new Date().toISOString();
    let nextAreas = monthData.areas;

    for (const d of validDays) {
      const dk = String(d);
      for (const bagian of bulkTargetBagian) {
        const bySourceArea = new Map<string, string[]>();
        for (const task of bagian.tasks) {
          const list = bySourceArea.get(task.sourceAreaId) || [];
          list.push(task.sourceTaskId);
          bySourceArea.set(task.sourceAreaId, list);
        }

        for (const shift of shiftsToApply) {
          const field = shift === 'shift1' ? 's1' : 's2';
          const parafField = shift === 'shift1' ? 'p1' : 'p2';

          for (const [sourceAreaId, idsToAdd] of bySourceArea.entries()) {
            const prevEntry =
              nextAreas[sourceAreaId]?.days?.[dk] || emptyKebersihanDay();
            const merged = Array.from(
              new Set([
                ...(Array.isArray(prevEntry[field]) ? prevEntry[field] : []),
                ...idsToAdd,
              ])
            );
            nextAreas = setAreaDayEntry(nextAreas, sourceAreaId, dk, {
              ...prevEntry,
              [field]: merged,
              updatedAt: nowIso,
            });
          }

          const currentMeta = getBagianMetaEntry(
            { ...monthData, areas: nextAreas },
            bagian,
            dk
          );
          if (!currentMeta[parafField] && actorName) {
            nextAreas = patchBagianMeta(nextAreas, bagian, dk, {
              [parafField]: actorName,
            });
          }
        }
      }
    }

    onUpdateMonthData({
      ...monthData,
      areas: nextAreas,
    });
    setBulkModalOpen(false);
    const shiftLabel =
      bulkShift === 'both'
        ? 'Shift 1 & 2'
        : bulkShift === 'shift1'
          ? 'Shift 1'
          : 'Shift 2';
    setBulkNotice(
      `Berhasil menceklis ${validDays.length} tanggal · ${bulkTargetBagian.length} bagian (${shiftLabel}). Tekan Simpan / OK bila ingin simpan langsung.`
    );
    if (bulkNoticeTimerRef.current !== null) {
      window.clearTimeout(bulkNoticeTimerRef.current);
    }
    bulkNoticeTimerRef.current = window.setTimeout(() => {
      bulkNoticeTimerRef.current = null;
      setBulkNotice(null);
    }, 6000);
  };

  const activeStat = bagianStatsForDay[activeBagian.id] || {
    s1: 0,
    s2: 0,
    total: activeBagian.tasks.length,
  };
  const s1Pct =
    activeStat.total > 0 ? Math.round((activeStat.s1 / activeStat.total) * 100) : 0;
  const s2Pct =
    activeStat.total > 0 ? Math.round((activeStat.s2 / activeStat.total) * 100) : 0;

  const groupedForSelector = useMemo(() => {
    if (groupFilter !== 'all') {
      return [
        {
          meta: KEBERSIHAN_BAGIAN_GROUPS.find((g) => g.id === groupFilter)!,
          items: visibleBagianList,
        },
      ];
    }
    return KEBERSIHAN_BAGIAN_GROUPS.map((meta) => ({
      meta,
      items: KEBERSIHAN_BAGIAN.filter((b) => b.group === meta.id),
    }));
  }, [groupFilter, visibleBagianList]);

  const dayPickerControl = (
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
        {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((d) => (
          <option key={d} value={d}>
            {d} {MONTH_NAMES[Number(monthKey.split('-')[1]) - 1]}
          </option>
        ))}
      </select>
      <button
        type="button"
        disabled={safeDay >= daysInMonth}
        onClick={() => setSelectedDay((d) => Math.min(daysInMonth, d + 1))}
        aria-label="Hari berikutnya"
        className="min-h-[38px] w-9 flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-40"
      >
        <ChevronRight className="w-4 h-4" />
      </button>
    </div>
  );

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
                Monitoring Kebersihan Per Bagian
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                {KEBERSIHAN_BAGIAN.length} bagian operasional · Shift 1:{' '}
                <span className="font-semibold text-teal-800">
                  {overallDayStats.s1}/{overallDayStats.total} ({overallDayStats.s1Pct}%)
                </span>{' '}
                · Shift 2:{' '}
                <span className="font-semibold text-amber-700">
                  {overallDayStats.s2}/{overallDayStats.total} ({overallDayStats.s2Pct}%)
                </span>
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
                className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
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

        {/* Sub-Navigation Tabs + Kelompok Filter */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => setSubTab('checklist')}
              className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                subTab === 'checklist'
                  ? 'bg-teal-700 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>Checklist Harian</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('rekap')}
              className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                subTab === 'rekap'
                  ? 'bg-teal-700 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <ClipboardList className="w-3.5 h-3.5" />
              <span>Rekap Per Bagian</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('matriks')}
              className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                subTab === 'matriks'
                  ? 'bg-teal-700 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" />
              <span>Matriks Bulanan (1–{daysInMonth})</span>
            </button>
          </div>

          <div
            role="tablist"
            aria-label="Filter kelompok bagian"
            className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-100 self-start md:self-auto overflow-x-auto max-w-full"
          >
            {(
              [
                { id: 'all', label: 'Semua' },
                ...KEBERSIHAN_BAGIAN_GROUPS.map((g) => ({
                  id: g.id,
                  label: g.label,
                })),
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={groupFilter === opt.id}
                onClick={() => handleSelectGroupFilter(opt.id)}
                className={`min-h-[32px] px-2.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  groupFilter === opt.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Grouped Bagian Selector Bar (for Checklist & Matriks) */}
      {subTab !== 'rekap' && (
        <div className="bg-white border border-slate-200 rounded-xl p-3 sm:p-4 space-y-3">
          {groupedForSelector.map(({ meta, items }, groupIdx) => {
            const gStat = groupProgressForDay[meta.id];
            return (
              <div
                key={meta.id}
                className={groupIdx > 0 ? 'pt-3 border-t border-slate-100' : ''}
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
                  <span className="text-xs font-bold text-slate-800">
                    {meta.label}
                  </span>
                  <span className="text-[11px] text-slate-500 tabular-nums">
                    {items.length} bagian · S1 {gStat.s1}/{gStat.total} · S2{' '}
                    {gStat.s2}/{gStat.total}
                  </span>
                </div>
                <div
                  className={`grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-1.5 ${
                    items.length === 7
                      ? 'xl:grid-cols-7'
                      : items.length === 6
                        ? 'xl:grid-cols-6'
                        : 'xl:grid-cols-5'
                  }`}
                >
                  {items.map((bagian) => {
                    const stat = bagianStatsForDay[bagian.id] || {
                      s1: 0,
                      s2: 0,
                      total: bagian.tasks.length,
                    };
                    const isActive = bagian.id === activeBagian.id;
                    const activeCount =
                      shiftMode === 'shift2' ? stat.s2 : stat.s1;
                    const isDone =
                      shiftMode === 'compare'
                        ? stat.total > 0 &&
                          stat.s1 === stat.total &&
                          stat.s2 === stat.total
                        : stat.total > 0 && activeCount === stat.total;

                    return (
                      <button
                        key={bagian.id}
                        type="button"
                        onClick={() => setSelectedBagianId(bagian.id)}
                        className={`px-3 py-2 rounded-lg border text-left transition-colors min-h-[48px] flex flex-col justify-between ${
                          isActive
                            ? 'bg-teal-700 border-teal-700 text-white'
                            : isDone
                              ? 'bg-emerald-50/70 border-emerald-200 text-slate-900 hover:bg-emerald-50'
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span className="text-xs font-semibold leading-tight truncate">
                          {bagian.shortLabel}
                        </span>
                        <span
                          className={`text-[11px] tabular-nums mt-0.5 ${
                            isActive
                              ? 'text-teal-100'
                              : isDone
                                ? 'text-emerald-700 font-semibold'
                                : 'text-slate-500'
                          }`}
                        >
                          {shiftMode === 'compare'
                            ? `S1 ${stat.s1}/${stat.total} · S2 ${stat.s2}/${stat.total}`
                            : `${activeCount}/${stat.total} tugas`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 1: CHECKLIST HARIAN */}
      {subTab === 'checklist' && (
        <div className="space-y-4">
          {/* Controls & Progress */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-medium text-slate-500">
                  {GROUP_LABEL_BY_ID[activeBagian.group]} ·{' '}
                  {activeBagian.tasks.length} tugas
                </p>
                <h3 className="text-sm font-bold text-slate-900 mt-0.5">
                  {activeBagian.title}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {activeBagian.subtitle}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {dayPickerControl}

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
                    {activeStat.s1}/{activeStat.total} ({s1Pct}%)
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
                    {activeStat.s2}/{activeStat.total} ({s2Pct}%)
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
            {(shiftMode !== 'compare' || isPimpinan) && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                <p className="text-[11px] text-slate-500">
                  {shiftMode !== 'compare' ? (
                    <>
                      Ketuk baris tugas untuk menandai selesai pada{' '}
                      <span className="font-semibold text-slate-800">
                        {shiftMode === 'shift1' ? 'Shift 1' : 'Shift 2'}
                      </span>
                      . Perubahan tersimpan otomatis.
                    </>
                  ) : (
                    'Ketuk kotak S1 atau S2 untuk menandai tugas pada kedua shift.'
                  )}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {isPimpinan && (
                    <button
                      type="button"
                      onClick={openBulkModal}
                      className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-xs font-semibold text-emerald-800 whitespace-nowrap shrink-0"
                    >
                      <CalendarCheck2 className="w-3.5 h-3.5" />
                      <span>Ceklis Semua Tanggal</span>
                    </button>
                  )}
                  {shiftMode !== 'compare' && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleCheckAll(shiftMode)}
                        className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-lg border border-teal-200 bg-teal-50 hover:bg-teal-100 text-xs font-semibold text-teal-800 whitespace-nowrap shrink-0"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                        <span>Tandai Semua</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleClearAll(shiftMode)}
                        className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-600 whitespace-nowrap shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Kosongkan</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}
            {isPimpinan && bulkNotice && (
              <div className="flex items-start justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                <span>{bulkNotice}</span>
                <button
                  type="button"
                  onClick={() => setBulkNotice(null)}
                  aria-label="Tutup pemberitahuan"
                  className="text-emerald-700 hover:text-emerald-900 shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Checklist Items */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {shiftMode === 'compare' && (
              <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-[11px] font-bold text-slate-600">
                <span>Uraian Tugas</span>
                <div className="flex items-center gap-5 pr-1">
                  <span className="w-10 text-center text-teal-800">S1</span>
                  <span className="w-10 text-center text-amber-700">S2</span>
                </div>
              </div>
            )}

            <div className="divide-y divide-slate-100">
              {activeBagian.tasks.map((task, idx) => {
                const checkedS1 = isTaskChecked(monthData, task, dayKey, 'shift1');
                const checkedS2 = isTaskChecked(monthData, task, dayKey, 'shift2');

                if (shiftMode === 'compare') {
                  return (
                    <div
                      key={task.key}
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
                            <span className="ml-1.5 text-[11px] font-medium text-slate-500">
                              · {task.freqNote}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-5 shrink-0 pr-1">
                        <button
                          type="button"
                          onClick={() => handleToggleTask(task, 'shift1')}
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
                          onClick={() => handleToggleTask(task, 'shift2')}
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
                    key={task.key}
                    type="button"
                    onClick={() => handleToggleTask(task, shiftMode)}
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
                        <span className="ml-1.5 text-[11px] font-medium text-slate-500">
                          · {task.freqNote}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {activeBagian.notes.length > 0 && (
              <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 space-y-0.5">
                {activeBagian.notes.map((n, i) => (
                  <p key={i} className="text-[11px] text-slate-600">
                    {n}
                  </p>
                ))}
              </div>
            )}
          </div>

          {/* Paraf Supervisi & Catatan per Bagian */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2.5">
              <p className="text-xs font-bold text-teal-800">
                Supervisi Shift 1 — {activeBagian.shortLabel}
              </p>
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-slate-600">
                  Paraf / Nama Supervisi
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={activeMeta.p1}
                  onChange={(e) => handleUpdateMeta({ p1: e.target.value })}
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
                  value={activeMeta.n1}
                  onChange={(e) => handleUpdateMeta({ n1: e.target.value })}
                  placeholder="Catatan kebersihan atau kendala bagian ini"
                  className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-600"
                />
              </div>
            </div>

            <div className="space-y-2.5">
              <p className="text-xs font-bold text-amber-700">
                Supervisi Shift 2 — {activeBagian.shortLabel}
              </p>
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-slate-600">
                  Paraf / Nama Supervisi
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={activeMeta.p2}
                  onChange={(e) => handleUpdateMeta({ p2: e.target.value })}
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
                  value={activeMeta.n2}
                  onChange={(e) => handleUpdateMeta({ n2: e.target.value })}
                  placeholder="Catatan kebersihan atau kendala bagian ini"
                  className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-amber-600"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: REKAP PER BAGIAN */}
      {subTab === 'rekap' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Rekap Kebersihan Per Bagian
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                Tanggal {safeDay} {formatMonthLabel(monthKey)} · Ketuk baris
                bagian untuk membuka checklist.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {isPimpinan && (
                <button
                  type="button"
                  onClick={openBulkModal}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-xs font-semibold text-emerald-800 whitespace-nowrap shrink-0"
                >
                  <CalendarCheck2 className="w-3.5 h-3.5" />
                  <span>Ceklis Semua Tanggal</span>
                </button>
              )}
              {dayPickerControl}
            </div>
          </div>
          {isPimpinan && bulkNotice && (
            <div className="mx-4 mt-3 flex items-start justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
              <span>{bulkNotice}</span>
              <button
                type="button"
                onClick={() => setBulkNotice(null)}
                aria-label="Tutup pemberitahuan"
                className="text-emerald-700 hover:text-emerald-900 shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-600">
                  <th className="px-4 py-2.5 font-semibold min-w-[170px]">
                    Bagian
                  </th>
                  <th className="px-3 py-2.5 font-semibold min-w-[130px]">
                    Kelompok
                  </th>
                  <th className="px-3 py-2.5 font-semibold text-right min-w-[120px]">
                    Shift 1
                  </th>
                  <th className="px-3 py-2.5 font-semibold text-right min-w-[120px]">
                    Shift 2
                  </th>
                  <th className="px-3 py-2.5 font-semibold min-w-[130px]">
                    Paraf S1
                  </th>
                  <th className="px-3 py-2.5 font-semibold min-w-[130px]">
                    Paraf S2
                  </th>
                  <th className="px-4 py-2.5 font-semibold min-w-[200px]">
                    Catatan
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleBagianList.map((bagian) => {
                  const stat = bagianStatsForDay[bagian.id] || {
                    s1: 0,
                    s2: 0,
                    total: bagian.tasks.length,
                  };
                  const pct1 =
                    stat.total > 0 ? Math.round((stat.s1 / stat.total) * 100) : 0;
                  const pct2 =
                    stat.total > 0 ? Math.round((stat.s2 / stat.total) * 100) : 0;
                  const meta = getBagianMetaEntry(monthData, bagian, dayKey);
                  const noteSummary = [
                    meta.n1 ? `S1: ${meta.n1}` : '',
                    meta.n2 ? `S2: ${meta.n2}` : '',
                  ]
                    .filter(Boolean)
                    .join(' · ');

                  return (
                    <tr
                      key={bagian.id}
                      onClick={() => {
                        setSelectedBagianId(bagian.id);
                        setSubTab('checklist');
                      }}
                      className="cursor-pointer hover:bg-slate-50 transition-colors"
                    >
                      <td className="px-4 py-3 font-semibold text-slate-900">
                        {bagian.shortLabel}
                      </td>
                      <td className="px-3 py-3 text-slate-500">
                        {GROUP_LABEL_BY_ID[bagian.group]}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        <span
                          className={
                            stat.s1 === stat.total && stat.total > 0
                              ? 'font-semibold text-emerald-700'
                              : stat.s1 > 0
                                ? 'font-semibold text-teal-800'
                                : 'text-slate-400'
                          }
                        >
                          {stat.s1}/{stat.total} ({pct1}%)
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        <span
                          className={
                            stat.s2 === stat.total && stat.total > 0
                              ? 'font-semibold text-emerald-700'
                              : stat.s2 > 0
                                ? 'font-semibold text-amber-700'
                                : 'text-slate-400'
                          }
                        >
                          {stat.s2}/{stat.total} ({pct2}%)
                        </span>
                      </td>
                      <td className="px-3 py-3 text-slate-700 truncate max-w-[160px]">
                        {meta.p1 || <span className="text-slate-300">—</span>}
                      </td>
                      <td className="px-3 py-3 text-slate-700 truncate max-w-[160px]">
                        {meta.p2 || <span className="text-slate-300">—</span>}
                      </td>
                      <td className="px-4 py-3 text-slate-600 truncate max-w-[260px]">
                        {noteSummary || <span className="text-slate-300">—</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: MATRIKS BULANAN */}
      {subTab === 'matriks' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold text-slate-800">
                {activeBagian.title} · {GROUP_LABEL_BY_ID[activeBagian.group]}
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
                  className={`min-h-[32px] px-3 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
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
                {activeBagian.tasks.map((task, idx) => (
                  <tr key={task.key} className="hover:bg-slate-50/70">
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
                        const dk = String(d);
                        const s1 = isTaskChecked(monthData, task, dk, 'shift1');
                        const s2 = isTaskChecked(monthData, task, dk, 'shift2');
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
                            className={`px-1 py-2 text-center border-r border-slate-100 text-[10px] font-bold tabular-nums ${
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

      {/* Modal Ceklis Semua Tanggal Dipilih (Khusus Pimpinan) */}
      {isPimpinan && bulkModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
          onClick={() => setBulkModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="bulk-ceklis-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xl max-h-[90vh] flex flex-col"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
              <div>
                <h3
                  id="bulk-ceklis-title"
                  className="text-sm sm:text-base font-bold text-slate-900"
                >
                  Ceklis Semua Tanggal Dipilih
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Bulan {formatMonthLabel(monthKey)} · Khusus akun pimpinan
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBulkModalOpen(false)}
                aria-label="Tutup"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-900 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-5 py-4 space-y-4 overflow-y-auto">
              {/* Scope */}
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-700">
                  Cakupan Bagian
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'all', label: `Semua Bagian (${KEBERSIHAN_BAGIAN.length})` },
                      { id: 'bagian', label: `Per Bagian (${bagianGroupCount})` },
                      { id: 'fasilitas', label: `Area & Fasilitas (${fasilitasGroupCount})` },
                      { id: 'active', label: `Bagian Ini (${activeBagian.shortLabel})` },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setBulkScope(opt.id)}
                      className={`min-h-[38px] px-3 rounded-lg border text-xs font-semibold text-left transition-colors truncate ${
                        bulkScope === opt.id
                          ? 'bg-teal-700 border-teal-700 text-white'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-teal-400 hover:bg-slate-50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Shift */}
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-700">
                  Shift yang Diceklis
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'both', label: 'Shift 1 & 2' },
                      { id: 'shift1', label: 'Shift 1' },
                      { id: 'shift2', label: 'Shift 2' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setBulkShift(opt.id)}
                      className={`min-h-[38px] px-3 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap ${
                        bulkShift === opt.id
                          ? opt.id === 'shift2'
                            ? 'bg-amber-600 border-amber-600 text-white'
                            : 'bg-teal-700 border-teal-700 text-white'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Day Picker Grid */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-700">
                    Pilih Tanggal ({bulkDays.length} dipilih)
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setBulkDays([safeDay])}
                      className="min-h-[28px] px-2 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-medium text-slate-700 whitespace-nowrap"
                    >
                      Tgl aktif ({safeDay})
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setBulkDays(
                          Array.from({ length: bulkRangeEndDay }, (_, i) => i + 1)
                        )
                      }
                      className="min-h-[28px] px-2 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-medium text-slate-700 whitespace-nowrap tabular-nums"
                    >
                      1–{bulkRangeEndDay}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setBulkDays(
                          Array.from({ length: daysInMonth }, (_, i) => i + 1)
                        )
                      }
                      className="min-h-[28px] px-2 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-medium text-slate-700 whitespace-nowrap tabular-nums"
                    >
                      Semua tgl
                    </button>
                    <button
                      type="button"
                      onClick={() => setBulkDays([])}
                      className="min-h-[28px] px-2 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-medium text-slate-500 whitespace-nowrap"
                    >
                      Reset
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-7 gap-1.5 pt-0.5">
                  {Array.from({ length: daysInMonth }, (_, i) => i + 1).map(
                    (d) => {
                      const selected = bulkDays.includes(d);
                      return (
                        <button
                          key={d}
                          type="button"
                          onClick={() => toggleBulkDay(d)}
                          className={`min-h-[38px] rounded-lg border text-xs font-semibold tabular-nums transition-colors ${
                            selected
                              ? 'bg-teal-700 border-teal-700 text-white'
                              : 'bg-white border-slate-200 text-slate-700 hover:border-teal-400 hover:bg-teal-50'
                          }`}
                        >
                          {d}
                        </button>
                      );
                    }
                  )}
                </div>
              </div>

              <p className="text-[11px] text-slate-500 leading-relaxed border-t border-slate-100 pt-3">
                Tindakan ini menambahkan centang pada tugas yang belum terisi di
                tanggal terpilih. Paraf petugas yang sudah ada tidak akan ditimpa.
              </p>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <p className="text-xs font-medium text-slate-600 tabular-nums">
                {bulkDays.length} tanggal × {bulkTargetBagian.length} bagian ·{' '}
                {bulkShift === 'both'
                  ? 'Shift 1 & 2'
                  : bulkShift === 'shift1'
                    ? 'Shift 1'
                    : 'Shift 2'}
              </p>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setBulkModalOpen(false)}
                  className="min-h-[38px] px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 whitespace-nowrap"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={bulkDays.length === 0}
                  onClick={handleApplyBulkCheckDates}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-4 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-50 disabled:cursor-not-allowed text-xs font-semibold text-white whitespace-nowrap"
                >
                  <CheckCheck className="w-4 h-4" />
                  <span>Terapkan Ceklis</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
