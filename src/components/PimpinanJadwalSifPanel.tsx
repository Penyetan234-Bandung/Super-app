import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  CalendarPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  LayoutList,
  Plus,
  Printer,
  RefreshCw,
  Table2,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { formatMonthLabel } from '../data/catalog';
import {
  DEFAULT_SHIFT_DEFINITIONS,
  DIVISION_BANNER_CLASSES,
  ShiftCalendarWeek,
  buildRosterFromEmployees,
  ensureJadwalSif,
  exportJadwalSifToExcel,
  getDivisionShortLabel,
  getEffectiveAssignedDivisionId,
  getMonthCalendarWeeks,
  inferDivisionIdForEmployee,
} from '../data/jadwalSifCatalog';
import {
  AbsensiStatusCode,
  PimpinanJadwalSifData,
  PimpinanLemburRow,
  PimpinanPayrollMonthData,
  ShiftCode,
  ShiftDivisionGroup,
  ShiftLegendDefinition,
  ShiftScheduleCell,
  ShiftScheduleNote,
  ShiftScheduleRosterRow,
} from '../types';

interface PimpinanJadwalSifPanelProps {
  monthKey: string;
  availableMonthKeys: string[];
  monthData: PimpinanPayrollMonthData;
  searchQuery: string;
  onUpdateMonthData: (
    targetMonth: string,
    updater: (prev: PimpinanPayrollMonthData) => PimpinanPayrollMonthData
  ) => void;
  onCreateMonth?: (newMonthKey: string) => void;
  onChangeMonth?: (monthKey: string) => void;
  onNotify: (message: string) => void;
}

const SHIFT_BRUSHES: Array<{
  code: ShiftCode;
  short: string;
  label: string;
  chipClass: string;
}> = [
  {
    code: 'P',
    short: 'P',
    label: 'P (Pagi)',
    chipClass: 'bg-white text-slate-900 border-slate-300',
  },
  {
    code: 'S',
    short: 'S',
    label: 'S (Siang Split)',
    chipClass: 'bg-white text-slate-900 border-slate-300',
  },
  {
    code: 'S1',
    short: 'S1',
    label: 'S1 (Siang)',
    chipClass: 'bg-white text-slate-900 border-slate-300',
  },
  {
    code: 'M',
    short: 'M',
    label: 'M (Malam)',
    chipClass: 'bg-white text-slate-900 border-slate-300',
  },
  {
    code: 'OFF',
    short: 'OFF',
    label: 'Libur / OFF',
    chipClass: 'bg-red-600 text-white border-red-700',
  },
  {
    code: 'BLK',
    short: 'BLK',
    label: 'Non-Sif (Hitam)',
    chipClass: 'bg-slate-950 text-white border-slate-950',
  },
  {
    code: '',
    short: 'Hapus',
    label: 'Kosongkan Sel',
    chipClass: 'bg-slate-100 text-slate-600 border-slate-300',
  },
];

function getShiftCellStyle(
  cell: ShiftScheduleCell | undefined,
  homeDivisionId: string,
  divisions: ShiftDivisionGroup[]
): string {
  if (!cell || !cell.code) {
    return 'bg-white text-slate-300 hover:bg-slate-50';
  }
  if (cell.code === 'OFF') {
    return 'bg-red-600 text-white font-bold hover:bg-red-700';
  }
  if (cell.code === 'BLK') {
    return 'bg-slate-950 text-slate-950 font-bold hover:bg-slate-800';
  }
  const assignedId = getEffectiveAssignedDivisionId(cell, homeDivisionId);
  if (assignedId) {
    const targetDiv = divisions.find((d) => d.id === assignedId);
    if (targetDiv) {
      return DIVISION_BANNER_CLASSES[targetDiv.colorKey].cell;
    }
  }
  return 'bg-white text-slate-900 font-bold hover:bg-slate-100';
}

function getShiftCellTooltip(
  nama: string,
  dayLabel: string,
  cell: ShiftScheduleCell | undefined,
  homeDivisionId: string,
  divisions: ShiftDivisionGroup[]
): string {
  if (!cell || !cell.code) return `${nama} · ${dayLabel}: Kosong`;
  if (cell.code === 'OFF') return `${nama} · ${dayLabel}: OFF (Libur)`;
  if (cell.code === 'BLK') return `${nama} · ${dayLabel}: Non-Sif (Hitam)`;
  const assignedId = getEffectiveAssignedDivisionId(cell, homeDivisionId);
  if (assignedId) {
    const targetDiv = divisions.find((d) => d.id === assignedId);
    if (targetDiv) {
      return `${nama} · ${dayLabel}: ${cell.code} (Tugas di luar bagian → ${targetDiv.name})`;
    }
  }
  return `${nama} · ${dayLabel}: ${cell.code}`;
}

function renumberRoster(
  roster: ShiftScheduleRosterRow[]
): ShiftScheduleRosterRow[] {
  let n = 1;
  return roster.map((row) => {
    if (row.divisionId === 'div_belanja') {
      return { ...row, noLabel: '' };
    }
    return { ...row, noLabel: String(n++) };
  });
}

function swapShiftCode(code: ShiftCode): ShiftCode {
  if (code === 'P') return 'M';
  if (code === 'M') return 'P';
  return code;
}

export const PimpinanJadwalSifPanel: React.FC<PimpinanJadwalSifPanelProps> = ({
  monthKey,
  availableMonthKeys,
  monthData,
  searchQuery,
  onUpdateMonthData,
  onCreateMonth,
  onChangeMonth,
  onNotify,
}) => {
  const weeks = useMemo(() => getMonthCalendarWeeks(monthKey), [monthKey]);
  const jadwal = useMemo(() => ensureJadwalSif(monthData), [monthData]);

  // Default to week 2 (index 2 = 14–20 Des) for 2026-12 if it has cells, otherwise first week with data or week 0
  const defaultWeekIdx = useMemo(() => {
    const withData = weeks.findIndex((w) =>
      jadwal.roster.some((r) =>
        w.days.some((d) => Boolean(jadwal.cells[r.id]?.[d.dateISO]?.code))
      )
    );
    if (monthKey === '2026-12' && weeks.length > 2) return 2;
    return withData >= 0 ? withData : 0;
  }, [monthKey, weeks, jadwal.roster, jadwal.cells]);

  const [selectedWeekIdx, setSelectedWeekIdx] = useState<number | 'all'>(
    defaultWeekIdx
  );
  useEffect(() => {
    setSelectedWeekIdx(defaultWeekIdx);
  }, [monthKey, defaultWeekIdx]);

  const [activeBrush, setActiveBrush] = useState<ShiftCode>('P');
  const [activeAssignedDivisionId, setActiveAssignedDivisionId] =
    useState<string>('');
  const [mobileView, setMobileView] = useState<'cards' | 'table'>('cards');
  const [editMode, setEditMode] = useState(false);
  const [copiedWA, setCopiedWA] = useState(false);

  // Add roster form state
  const [showAddRoster, setShowAddRoster] = useState(false);
  const [newNama, setNewNama] = useState('');
  const [newTglMasuk, setNewTglMasuk] = useState('');
  const [newDivisionId, setNewDivisionId] = useState('div_preparation');

  const query = searchQuery.trim().toLowerCase();

  const updateJadwal = (
    updater: (cur: PimpinanJadwalSifData) => PimpinanJadwalSifData
  ) => {
    onUpdateMonthData(monthKey, (prev) => {
      const current = ensureJadwalSif(prev);
      const next = updater(current);
      return {
        ...prev,
        absensi: {
          ...prev.absensi,
          jadwalSif: next,
        },
      };
    });
  };

  const handleTapCell = (
    rosterId: string,
    dateISO: string,
    homeDivisionId: string
  ) => {
    updateJadwal((cur) => {
      const empCells = { ...(cur.cells[rosterId] ?? {}) };
      const existing = empCells[dateISO];
      const nextAssignedDivId: string | undefined =
        activeBrush === '' ||
        activeBrush === 'OFF' ||
        activeBrush === 'BLK' ||
        !activeAssignedDivisionId ||
        activeAssignedDivisionId === homeDivisionId
          ? undefined
          : activeAssignedDivisionId;

      const existingAssignedId = getEffectiveAssignedDivisionId(
        existing,
        homeDivisionId
      );

      const isSame =
        (existing?.code ?? '') === activeBrush &&
        existingAssignedId === nextAssignedDivId;

      if (activeBrush === '' || isSame) {
        delete empCells[dateISO];
      } else {
        empCells[dateISO] = nextAssignedDivId
          ? { code: activeBrush, assignedDivisionId: nextAssignedDivId }
          : { code: activeBrush };
      }

      return {
        ...cur,
        cells: {
          ...cur.cells,
          [rosterId]: empCells,
        },
      };
    });
  };

  const handleCopyPrevWeek = (rotatePM: boolean) => {
    if (selectedWeekIdx === 'all' || selectedWeekIdx <= 0) return;
    const prevWeek = weeks[selectedWeekIdx - 1];
    const targetWeek = weeks[selectedWeekIdx];
    if (!prevWeek || !targetWeek) return;

    let copiedCount = 0;
    updateJadwal((cur) => {
      const nextCells = { ...cur.cells };
      for (const row of cur.roster) {
        const prevRow = cur.cells[row.id] ?? {};
        const nextRow = { ...prevRow };
        for (let i = 0; i < 7; i++) {
          const srcCell = prevRow[prevWeek.days[i].dateISO];
          const dstISO = targetWeek.days[i].dateISO;
          if (srcCell && srcCell.code) {
            const nextCode = rotatePM
              ? swapShiftCode(srcCell.code)
              : srcCell.code;
            const assignedDivId = getEffectiveAssignedDivisionId(
              srcCell,
              row.divisionId
            );
            nextRow[dstISO] = assignedDivId
              ? { code: nextCode, assignedDivisionId: assignedDivId }
              : { code: nextCode };
            copiedCount += 1;
          }
        }
        nextCells[row.id] = nextRow;
      }
      return { ...cur, cells: nextCells };
    });

    onNotify(
      copiedCount > 0
        ? rotatePM
          ? `Jadwal ${prevWeek.label} disalin ke ${targetWeek.label} dengan pertukaran P ↔ M (${copiedCount} sel).`
          : `Jadwal ${prevWeek.label} berhasil disalin ke ${targetWeek.label} (${copiedCount} sel).`
        : `${prevWeek.label} belum memiliki jadwal sif untuk disalin.`
    );
  };

  const handleSyncOffToAbsen = () => {
    let syncedCount = 0;
    onUpdateMonthData(monthKey, (prev) => {
      const curJadwal = ensureJadwalSif(prev);
      const nextGrid = { ...prev.absensi.grid };

      for (const row of curJadwal.roster) {
        // Match linked employeeId or name match
        const emp =
          prev.employees.find((e) => e.id === row.employeeId) ??
          prev.employees.find((e) => {
            const target = row.nama.trim().toUpperCase();
            const upper = e.nama.trim().toUpperCase();
            if (target === 'SALWA') return upper.includes('SYALWA');
            if (target === 'ARDI') return upper.includes('ARDIAN');
            if (target === 'RADITIA') return upper.includes('RADITYA');
            return upper.startsWith(target);
          });
        if (!emp) continue;

        const empGrid: Record<string, AbsensiStatusCode> = {
          ...(nextGrid[emp.id] ?? {}),
        };
        const rowCells = curJadwal.cells[row.id] ?? {};
        let rowChanged = false;

        for (const [dateISO, cell] of Object.entries(rowCells)) {
          if (!dateISO.startsWith(monthKey)) continue;
          const dayNum = String(Number(dateISO.slice(8, 10)));
          if (cell.code === 'OFF') {
            const existingCode = empGrid[dayNum] ?? '';
            if (existingCode === '' || existingCode === 'OFF') {
              if (existingCode !== 'OFF') {
                empGrid[dayNum] = 'OFF';
                syncedCount += 1;
                rowChanged = true;
              }
            }
          }
        }
        if (rowChanged) {
          nextGrid[emp.id] = empGrid;
        }
      }

      return {
        ...prev,
        absensi: {
          ...prev.absensi,
          grid: nextGrid,
        },
      };
    });

    onNotify(
      syncedCount > 0
        ? `${syncedCount} hari libur (OFF) dari Jadwal Sif berhasil disinkronkan ke Rekap Absen.`
        : 'Semua hari OFF pada Jadwal Sif bulan ini sudah sinkron dengan Rekap Absen.'
    );
  };

  const handleLoadEmployeesFromMonth = () => {
    let addedCount = 0;
    updateJadwal((cur) => {
      const existingEmpIds = new Set(
        cur.roster.map((r) => r.employeeId).filter(Boolean)
      );
      const existingNames = new Set(
        cur.roster.map((r) => r.nama.trim().toUpperCase())
      );
      const freshRoster = buildRosterFromEmployees(
        monthData.employees,
        cur.divisions
      );
      const toAdd = freshRoster.filter(
        (fr) =>
          (!fr.employeeId || !existingEmpIds.has(fr.employeeId)) &&
          !existingNames.has(fr.nama.trim().toUpperCase())
      );
      addedCount = toAdd.length;
      if (addedCount === 0) return cur;

      const combined = [...cur.roster, ...toAdd];
      const divOrder = new Map(cur.divisions.map((d, idx) => [d.id, idx]));
      combined.sort(
        (a, b) =>
          (divOrder.get(a.divisionId) ?? 99) -
          (divOrder.get(b.divisionId) ?? 99)
      );

      return {
        ...cur,
        roster: renumberRoster(combined),
      };
    });

    onNotify(
      addedCount > 0
        ? `${addedCount} karyawan baru dari Draft Gaji ditambahkan ke daftar Jadwal Sif.`
        : 'Semua karyawan aktif di Draft Gaji sudah ada di Jadwal Sif.'
    );
  };

  const handleAddRosterRow = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newNama.trim().toUpperCase();
    if (!cleanName) return;

    const matchedEmp = monthData.employees.find((emp) =>
      emp.nama.toUpperCase().includes(cleanName)
    );

    const newRow: ShiftScheduleRosterRow = {
      id: `sr_custom_${Date.now()}`,
      employeeId: matchedEmp?.id,
      noLabel: '',
      nama: cleanName,
      tglMasuk:
        newTglMasuk.trim() ||
        (matchedEmp?.tglMasuk ? matchedEmp.tglMasuk : ''),
      divisionId: newDivisionId,
    };

    updateJadwal((cur) => {
      const nextRoster = [...cur.roster];
      const lastIdxInDiv = nextRoster.reduce(
        (acc, r, idx) => (r.divisionId === newDivisionId ? idx : acc),
        -1
      );
      if (lastIdxInDiv >= 0) {
        nextRoster.splice(lastIdxInDiv + 1, 0, newRow);
      } else {
        nextRoster.push(newRow);
      }
      return {
        ...cur,
        roster: renumberRoster(nextRoster),
      };
    });

    setNewNama('');
    setNewTglMasuk('');
    setShowAddRoster(false);
    onNotify(`${cleanName} ditambahkan ke Jadwal Sif.`);
  };

  const handleUpdateRosterRow = (
    id: string,
    patch: Partial<ShiftScheduleRosterRow>
  ) => {
    updateJadwal((cur) => {
      const nextRoster = cur.roster.map((r) =>
        r.id === id ? { ...r, ...patch } : r
      );
      if (patch.divisionId) {
        const divOrder = new Map(cur.divisions.map((d, idx) => [d.id, idx]));
        nextRoster.sort(
          (a, b) =>
            (divOrder.get(a.divisionId) ?? 99) -
            (divOrder.get(b.divisionId) ?? 99)
        );
      }
      return {
        ...cur,
        roster: renumberRoster(nextRoster),
      };
    });
  };

  const handleMoveRosterRow = (id: string, dir: -1 | 1) => {
    updateJadwal((cur) => {
      const target = cur.roster.find((r) => r.id === id);
      if (!target) return cur;
      const sameDivIndices = cur.roster
        .map((r, idx) => (r.divisionId === target.divisionId ? idx : -1))
        .filter((idx) => idx >= 0);
      const posInDiv = sameDivIndices.indexOf(
        cur.roster.findIndex((r) => r.id === id)
      );
      const swapPos = posInDiv + dir;
      if (swapPos < 0 || swapPos >= sameDivIndices.length) return cur;

      const idxA = sameDivIndices[posInDiv];
      const idxB = sameDivIndices[swapPos];
      const next = [...cur.roster];
      [next[idxA], next[idxB]] = [next[idxB], next[idxA]];
      return {
        ...cur,
        roster: renumberRoster(next),
      };
    });
  };

  const handleRemoveRosterRow = (id: string) => {
    updateJadwal((cur) => {
      const nextRoster = cur.roster.filter((r) => r.id !== id);
      const nextCells = { ...cur.cells };
      delete nextCells[id];
      return {
        ...cur,
        roster: renumberRoster(nextRoster),
        cells: nextCells,
      };
    });
  };

  const handleAddNote = (weekIndex: number) => {
    const newNote: ShiftScheduleNote = {
      id: `sn_${Date.now()}`,
      weekIndex,
      tanggal: '',
      namaKaryawan: jadwal.roster[0]?.nama ?? '',
      kategori: 'lembur',
      durasiJam: 2,
      catatan: '',
    };
    updateJadwal((cur) => ({
      ...cur,
      notes: [...cur.notes, newNote],
    }));
  };

  const handleUpdateNote = (id: string, patch: Partial<ShiftScheduleNote>) => {
    updateJadwal((cur) => ({
      ...cur,
      notes: cur.notes.map((n) => (n.id === id ? { ...n, ...patch } : n)),
    }));
  };

  const handleDeleteNote = (id: string) => {
    updateJadwal((cur) => ({
      ...cur,
      notes: cur.notes.filter((n) => n.id !== id),
    }));
  };

  const handlePushLemburNotesToAbsensi = (weekIndex: number | 'all') => {
    const targetNotes = jadwal.notes.filter(
      (n) =>
        n.kategori === 'lembur' &&
        n.durasiJam > 0 &&
        (weekIndex === 'all' || n.weekIndex === weekIndex)
    );
    if (targetNotes.length === 0) {
      onNotify('Tidak ada catatan lembur dengan durasi jam untuk disalin.');
      return;
    }

    let added = 0;
    onUpdateMonthData(monthKey, (prev) => {
      const existingKeys = new Set(
        prev.absensi.lemburRows.map(
          (r) =>
            `${r.tanggal.trim()}|${r.namaKaryawan.trim().toUpperCase()}|${r.durasiJam}`
        )
      );
      const newRows: PimpinanLemburRow[] = [];
      for (const note of targetNotes) {
        const matchedEmp = prev.employees.find((e) => {
          const t = note.namaKaryawan.trim().toUpperCase();
          const u = e.nama.trim().toUpperCase();
          if (t === 'SALWA') return u.includes('SYALWA');
          if (t === 'ARDI') return u.includes('ARDIAN');
          if (t === 'RADITIA') return u.includes('RADITYA');
          return u === t || u.startsWith(t);
        });
        const empName = matchedEmp?.nama ?? note.namaKaryawan.trim().toUpperCase();
        const tglStr = note.tanggal.trim()
          ? `${note.tanggal.trim().padStart(2, '0')}/${monthKey.slice(5, 7)}/${monthKey.slice(0, 4)}`
          : '';
        const key = `${tglStr}|${empName}|${note.durasiJam}`;
        if (existingKeys.has(key)) continue;
        existingKeys.add(key);
        added += 1;
        newRows.push({
          id: `lbr_sif_${Date.now()}_${added}`,
          tanggal: tglStr,
          namaKaryawan: empName,
          mulai: '-',
          selesai: '-',
          durasiJam: note.durasiJam,
          alasan: note.catatan || 'Dari Jadwal Sif',
        });
      }

      if (added === 0) return prev;
      return {
        ...prev,
        absensi: {
          ...prev.absensi,
          lemburRows: [...prev.absensi.lemburRows, ...newRows],
        },
      };
    });

    onNotify(
      added > 0
        ? `${added} catatan lembur dikirim ke Rekap Lembur (tab Rekap Absen).`
        : 'Semua catatan lembur sudah ada di Rekap Lembur.'
    );
  };

  const handleUpdateShiftDef = (
    code: 'P' | 'S' | 'M' | 'S1',
    patch: Partial<ShiftLegendDefinition>
  ) => {
    updateJadwal((cur) => {
      const defs = cur.shiftDefinitions ?? DEFAULT_SHIFT_DEFINITIONS;
      return {
        ...cur,
        shiftDefinitions: defs.map((d) =>
          d.code === code ? { ...d, ...patch } : d
        ),
      };
    });
  };

  const handleCopyWhatsApp = async (wk: ShiftCalendarWeek) => {
    const lines: string[] = [
      `*JADWAL SIF PENYETAN 234*`,
      `Bulan: *${formatMonthLabel(monthKey)}*`,
      `${wk.label} (${wk.rangeLabel})`,
      '',
    ];

    for (const div of jadwal.divisions) {
      const rows = jadwal.roster.filter((r) => r.divisionId === div.id);
      if (rows.length === 0) continue;
      lines.push(`*${div.name}*`);
      for (const r of rows) {
        const seq = wk.days
          .map((d) => {
            const cell = jadwal.cells[r.id]?.[d.dateISO];
            const c = cell?.code ?? '';
            const assignedId = getEffectiveAssignedDivisionId(
              cell,
              r.divisionId
            );
            const targetDiv = assignedId
              ? jadwal.divisions.find((dv) => dv.id === assignedId)
              : undefined;
            const suffix = targetDiv ? ` (${targetDiv.name})` : '';
            return `${d.weekdayShort.slice(0, 2)} ${d.dayNum}:${c || '-'}${suffix}`;
          })
          .join(' | ');
        lines.push(`- ${r.nama}: ${seq}`);
      }
      lines.push('');
    }

    const wkNotes = jadwal.notes.filter((n) => n.weekIndex === wk.weekIndex);
    if (wkNotes.length > 0) {
      lines.push('*Catatan / Lembur:*');
      for (const n of wkNotes) {
        lines.push(
          `- ${n.namaKaryawan}${n.tanggal ? ` (Tgl ${n.tanggal})` : ''}: ${n.catatan}`
        );
      }
      lines.push('');
    }

    const defs = jadwal.shiftDefinitions ?? DEFAULT_SHIFT_DEFINITIONS;
    lines.push('*Jam Shift:*');
    for (const d of defs) {
      lines.push(`${d.code} = ${d.title} (${d.hours})`);
    }

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedWA(true);
      onNotify(`Jadwal ${wk.label} berhasil disalin untuk WhatsApp.`);
      window.setTimeout(() => setCopiedWA(false), 3000);
    } catch {
      onNotify('Gagal menyalin otomatis. Gunakan Export Excel atau Cetak.');
    }
  };

  const visibleWeeks = useMemo(() => {
    if (selectedWeekIdx === 'all') return weeks;
    const found = weeks[selectedWeekIdx];
    return found ? [found] : [weeks[0]];
  }, [weeks, selectedWeekIdx]);

  const filteredRoster = useMemo(() => {
    if (!query) return jadwal.roster;
    return jadwal.roster.filter((r) => {
      const divName =
        jadwal.divisions.find((d) => d.id === r.divisionId)?.name ?? '';
      return (
        r.nama.toLowerCase().includes(query) ||
        divName.toLowerCase().includes(query)
      );
    });
  }, [jadwal.roster, jadwal.divisions, query]);

  const shiftDefinitions =
    jadwal.shiftDefinitions ?? DEFAULT_SHIFT_DEFINITIONS;

  const hasDec2026 = availableMonthKeys.includes('2026-12');

  const renderWeekBlock = (wk: ShiftCalendarWeek) => {
    const wkNotes = jadwal.notes.filter((n) => n.weekIndex === wk.weekIndex);

    // Daily headcounts per weekday in this week (counting cross-station rolling in destination station)
    const weekHasSchedule = jadwal.roster.some((r) =>
      wk.days.some((d) => Boolean(jadwal.cells[r.id]?.[d.dateISO]?.code))
    );

    const dailyTotals = wk.days.map((day) => {
      let pagi = 0;
      let siang = 0;
      let malam = 0;
      let off = 0;
      const stationActiveCount = new Map<string, number>();

      for (const r of jadwal.roster) {
        const cell = jadwal.cells[r.id]?.[day.dateISO];
        const code = cell?.code ?? '';
        const effDivId =
          getEffectiveAssignedDivisionId(cell, r.divisionId) ?? r.divisionId;

        if (code === 'P') {
          pagi += 1;
          stationActiveCount.set(
            effDivId,
            (stationActiveCount.get(effDivId) ?? 0) + 1
          );
        } else if (code === 'S' || code === 'S1') {
          siang += 1;
          stationActiveCount.set(
            effDivId,
            (stationActiveCount.get(effDivId) ?? 0) + 1
          );
        } else if (code === 'M') {
          malam += 1;
          stationActiveCount.set(
            effDivId,
            (stationActiveCount.get(effDivId) ?? 0) + 1
          );
        } else if (code === 'OFF') {
          off += 1;
        }
      }

      const missingStations: string[] = [];
      if (weekHasSchedule) {
        for (const div of jadwal.divisions) {
          if (div.id === 'div_belanja') continue;
          const hasHomeRows = jadwal.roster.some((r) => r.divisionId === div.id);
          if (!hasHomeRows) continue;
          if ((stationActiveCount.get(div.id) ?? 0) === 0) {
            missingStations.push(div.name);
          }
        }
      }

      return { day, pagi, siang, malam, off, missingStations };
    });

    return (
      <div key={wk.weekIndex} className="space-y-4">
        {/* Mobile 7-Day Card View (only for single week on <md) */}
        {mobileView === 'cards' && (
          <div className="md:hidden space-y-3">
            {jadwal.divisions.map((div) => {
              const divRows = filteredRoster.filter(
                (r) => r.divisionId === div.id
              );
              if (divRows.length === 0) return null;
              const style =
                DIVISION_BANNER_CLASSES[div.colorKey] ??
                DIVISION_BANNER_CLASSES.sky;

              return (
                <div
                  key={div.id}
                  className="bg-white border border-slate-300/80 rounded-xl overflow-hidden shadow-[0_1px_3px_rgba(15,23,42,0.05)]"
                >
                  <div
                    className={`px-3.5 py-2 text-xs font-bold tracking-wider uppercase flex items-center justify-between ${style.banner}`}
                  >
                    <span>{div.name}</span>
                    <span className="text-[11px] font-semibold opacity-80">
                      {divRows.length} org
                    </span>
                  </div>

                  <div className="divide-y divide-slate-200/80">
                    {divRows.map((row) => {
                      const empCells = jadwal.cells[row.id] ?? {};
                      let offCnt = 0;
                      let workCnt = 0;
                      for (const d of wk.days) {
                        const c = empCells[d.dateISO]?.code ?? '';
                        if (c === 'OFF') offCnt += 1;
                        else if (c === 'P' || c === 'S' || c === 'S1' || c === 'M')
                          workCnt += 1;
                      }

                      return (
                        <div key={row.id} className="p-3 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-sm font-bold text-slate-900 truncate">
                                {row.noLabel ? `${row.noLabel}. ` : ''}
                                {row.nama}
                              </div>
                              <div className="text-[11px] text-slate-500 tabular-nums">
                                Masuk {row.tglMasuk || '-'} · Kerja {workCnt} · OFF{' '}
                                {offCnt}
                              </div>
                            </div>
                            {editMode && (
                              <button
                                type="button"
                                onClick={() => handleRemoveRosterRow(row.id)}
                                aria-label={`Hapus ${row.nama}`}
                                className="p-2 text-rose-600 hover:bg-rose-50 rounded-lg"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>

                          <div className="grid grid-cols-7 gap-1">
                            {wk.days.map((day) => {
                              const cell = empCells[day.dateISO];
                              const code = cell?.code ?? '';
                              const assignedId = getEffectiveAssignedDivisionId(
                                cell,
                                row.divisionId
                              );
                              const targetDiv = assignedId
                                ? jadwal.divisions.find(
                                    (dv) => dv.id === assignedId
                                  )
                                : undefined;
                              return (
                                <button
                                  key={day.dateISO}
                                  type="button"
                                  onClick={() =>
                                    handleTapCell(
                                      row.id,
                                      day.dateISO,
                                      row.divisionId
                                    )
                                  }
                                  title={getShiftCellTooltip(
                                    row.nama,
                                    `${day.weekdayShort} ${day.dayNum}`,
                                    cell,
                                    row.divisionId,
                                    jadwal.divisions
                                  )}
                                  className={`min-h-[48px] rounded-lg border flex flex-col items-center justify-center p-1 transition-colors ${
                                    day.inMonth
                                      ? 'border-slate-300'
                                      : 'border-dashed border-slate-200 opacity-75'
                                  } ${getShiftCellStyle(
                                    cell,
                                    row.divisionId,
                                    jadwal.divisions
                                  )}`}
                                >
                                  <span className="text-[9px] font-medium opacity-75 leading-none">
                                    {day.weekdayShort} {day.dayNum}
                                  </span>
                                  <span className="mt-1 text-xs font-bold leading-none">
                                    {code === 'BLK'
                                      ? '■'
                                      : code === 'OFF'
                                        ? 'OFF'
                                        : code || '·'}
                                  </span>
                                  {targetDiv && (
                                    <span className="mt-0.5 text-[8px] font-bold leading-none opacity-85">
                                      {getDivisionShortLabel(targetDiv)}
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Spreadsheet Grid Table (Desktop + Printable + Optional Mobile Matrix) */}
        <div
          className={`${
            mobileView === 'table' ? 'block' : 'hidden md:block'
          } bg-white border border-slate-300 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl overflow-hidden min-w-0`}
        >
          <div className="px-4 py-2.5 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold">
              <span>
                Bulan : {formatMonthLabel(monthKey)} · {wk.label} (
                {wk.rangeLabel})
              </span>
            </div>
            <div className="no-print flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopyWhatsApp(wk)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-md border border-slate-700 transition-colors whitespace-nowrap cursor-pointer"
              >
                {copiedWA ? (
                  <Check className="w-3 h-3 text-emerald-400" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
                <span>{copiedWA ? 'Tersalin' : 'Salin WA Minggu Ini'}</span>
              </button>
            </div>
          </div>

          <div className="w-full max-w-full overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-300 text-slate-900 font-bold">
                  <th
                    rowSpan={2}
                    className="w-9 px-2 py-2 text-center border-r border-slate-300"
                  >
                    No
                  </th>
                  <th
                    rowSpan={2}
                    className="min-w-[130px] px-2.5 py-2 text-left border-r border-slate-300"
                  >
                    NAMA
                  </th>
                  <th
                    rowSpan={2}
                    className="w-24 px-2 py-2 text-center border-r border-slate-300 whitespace-nowrap"
                  >
                    Tgl Masuk
                  </th>
                  <th
                    colSpan={7}
                    className="px-2 py-1.5 text-center border-r border-slate-300 bg-slate-200/60"
                  >
                    Hari / Tanggal
                  </th>
                  <th
                    rowSpan={2}
                    className="no-print w-24 px-2 py-2 text-center border-r border-slate-300 whitespace-nowrap bg-slate-100"
                  >
                    Ringkas
                  </th>
                  {editMode && (
                    <th
                      rowSpan={2}
                      className="no-print w-44 px-2 py-2 text-center bg-slate-100"
                    >
                      Bagian / Aksi
                    </th>
                  )}
                </tr>
                <tr className="bg-slate-50 border-b border-slate-300 text-slate-900">
                  {wk.days.map((day) => (
                    <th
                      key={day.dateISO}
                      className={`min-w-[54px] px-1 py-1.5 text-center border-r border-slate-300 ${
                        !day.inMonth ? 'text-slate-400 bg-slate-100/70' : ''
                      }`}
                    >
                      <div className="text-[11px] font-semibold leading-tight">
                        {day.weekdayShort}
                      </div>
                      <div className="font-mono text-xs font-bold tabular-nums leading-tight mt-0.5">
                        {day.dayNum}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {jadwal.divisions.map((div) => {
                  const divRows = filteredRoster.filter(
                    (r) => r.divisionId === div.id
                  );
                  if (divRows.length === 0) return null;
                  const style =
                    DIVISION_BANNER_CLASSES[div.colorKey] ??
                    DIVISION_BANNER_CLASSES.sky;

                  return (
                    <React.Fragment key={div.id}>
                      {/* Division Banner Row spanning columns */}
                      <tr className="border-t border-b border-slate-300">
                        <td
                          colSpan={3}
                          className="bg-slate-50 border-r border-slate-300 px-2 py-1"
                        />
                        <td
                          colSpan={7}
                          className={`px-3 py-1 text-center text-[11px] font-bold tracking-wider uppercase border-r border-slate-300 ${style.banner}`}
                        >
                          {div.name}
                        </td>
                        <td
                          colSpan={editMode ? 2 : 1}
                          className="no-print bg-slate-50 px-2 py-1"
                        />
                      </tr>

                      {divRows.map((row) => {
                        const empCells = jadwal.cells[row.id] ?? {};
                        let countP = 0;
                        let countM = 0;
                        let countS = 0;
                        let countOff = 0;
                        for (const d of wk.days) {
                          const code = empCells[d.dateISO]?.code ?? '';
                          if (code === 'P') countP += 1;
                          else if (code === 'M') countM += 1;
                          else if (code === 'S' || code === 'S1') countS += 1;
                          else if (code === 'OFF') countOff += 1;
                        }

                        return (
                          <tr
                            key={row.id}
                            className="border-b border-slate-300 hover:bg-slate-50/70 transition-colors"
                          >
                            <td className="px-2 py-1 text-center font-mono font-bold text-slate-700 border-r border-slate-300 tabular-nums">
                              {row.noLabel}
                            </td>
                            <td className="px-2.5 py-1 font-bold text-slate-900 border-r border-slate-300 whitespace-nowrap">
                              {editMode ? (
                                <input
                                  type="text"
                                  value={row.nama}
                                  onChange={(e) =>
                                    handleUpdateRosterRow(row.id, {
                                      nama: e.target.value.toUpperCase(),
                                    })
                                  }
                                  className="w-full min-w-[90px] px-1.5 py-0.5 text-xs font-bold bg-slate-50 border border-slate-300 rounded outline-none focus:border-teal-600"
                                />
                              ) : (
                                row.nama
                              )}
                            </td>
                            <td className="px-2 py-1 text-center font-mono text-[11px] font-semibold text-slate-800 border-r border-slate-300 tabular-nums whitespace-nowrap">
                              {editMode ? (
                                <input
                                  type="text"
                                  value={row.tglMasuk}
                                  onChange={(e) =>
                                    handleUpdateRosterRow(row.id, {
                                      tglMasuk: e.target.value,
                                    })
                                  }
                                  placeholder="dd/mm/yy"
                                  className="w-20 px-1 py-0.5 text-center text-[11px] bg-slate-50 border border-slate-300 rounded outline-none focus:border-teal-600"
                                />
                              ) : (
                                row.tglMasuk || '-'
                              )}
                            </td>

                            {wk.days.map((day) => {
                              const cell = empCells[day.dateISO];
                              const code = cell?.code ?? '';
                              const assignedId = getEffectiveAssignedDivisionId(
                                cell,
                                row.divisionId
                              );
                              const targetDiv = assignedId
                                ? jadwal.divisions.find(
                                    (dv) => dv.id === assignedId
                                  )
                                : undefined;
                              return (
                                <td
                                  key={day.dateISO}
                                  className="p-0 border-r border-slate-300 text-center"
                                >
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleTapCell(
                                        row.id,
                                        day.dateISO,
                                        row.divisionId
                                      )
                                    }
                                    title={getShiftCellTooltip(
                                      row.nama,
                                      `${day.weekdayShort} ${day.dayNum}`,
                                      cell,
                                      row.divisionId,
                                      jadwal.divisions
                                    )}
                                    className={`w-full h-9 px-1 flex flex-col items-center justify-center transition-colors cursor-pointer ${
                                      !day.inMonth ? 'opacity-70' : ''
                                    } ${getShiftCellStyle(
                                      cell,
                                      row.divisionId,
                                      jadwal.divisions
                                    )}`}
                                  >
                                    <span className="text-xs leading-none">
                                      {code === 'OFF' || code === 'BLK'
                                        ? ''
                                        : code}
                                    </span>
                                    {targetDiv && (
                                      <span className="mt-0.5 text-[8px] font-bold leading-none opacity-85">
                                        {getDivisionShortLabel(targetDiv)}
                                      </span>
                                    )}
                                  </button>
                                </td>
                              );
                            })}

                            <td className="no-print px-2 py-1 text-center font-mono text-[11px] text-slate-600 border-r border-slate-300 tabular-nums whitespace-nowrap">
                              <span className="text-slate-900 font-semibold">
                                {countP}P
                              </span>{' '}
                              <span className="text-slate-600">
                                {countS > 0 ? `${countS}S ` : ''}
                                {countM}M
                              </span>{' '}
                              <span className="text-rose-700 font-semibold">
                                {countOff}L
                              </span>
                            </td>

                            {editMode && (
                              <td className="no-print px-2 py-1">
                                <div className="flex items-center justify-center gap-1">
                                  <select
                                    aria-label={`Bagian ${row.nama}`}
                                    value={row.divisionId}
                                    onChange={(e) =>
                                      handleUpdateRosterRow(row.id, {
                                        divisionId: e.target.value,
                                      })
                                    }
                                    className="max-w-[110px] px-1 py-0.5 text-[11px] bg-slate-50 border border-slate-300 rounded outline-none"
                                  >
                                    {jadwal.divisions.map((d) => (
                                      <option key={d.id} value={d.id}>
                                        {d.name}
                                      </option>
                                    ))}
                                  </select>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleMoveRosterRow(row.id, -1)
                                    }
                                    title="Geser atas"
                                    className="p-1 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded"
                                  >
                                    <ChevronUp className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleMoveRosterRow(row.id, 1)
                                    }
                                    title="Geser bawah"
                                    className="p-1 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded"
                                  >
                                    <ChevronDown className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleRemoveRosterRow(row.id)
                                    }
                                    title="Hapus baris"
                                    className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </React.Fragment>
                  );
                })}

                {/* Daily Coverage Count Summary Row */}
                <tr className="no-print bg-slate-100 border-t-2 border-slate-400 text-[11px]">
                  <td
                    colSpan={3}
                    className="px-2.5 py-2 font-bold text-slate-800 border-r border-slate-300"
                  >
                    Kontrol Harian (P / S / M / OFF)
                  </td>
                  {dailyTotals.map((dt) => (
                    <td
                      key={dt.day.dateISO}
                      className="px-1 py-1.5 text-center font-mono tabular-nums border-r border-slate-300"
                    >
                      <div className="font-semibold text-slate-900">
                        {dt.pagi}P · {dt.malam}M
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {dt.siang}S · {dt.off}L
                      </div>
                      {dt.missingStations.length > 0 && (
                        <div
                          title={`Stasiun tanpa shift: ${dt.missingStations.join(', ')}`}
                          className="mt-0.5 inline-flex items-center justify-center gap-0.5 text-[10px] font-semibold text-amber-700"
                        >
                          <AlertTriangle className="w-3 h-3" />
                          <span>{dt.missingStations.length}</span>
                        </div>
                      )}
                    </td>
                  ))}
                  <td
                    colSpan={editMode ? 2 : 1}
                    className="px-2 py-1.5 text-[10px] text-slate-500 text-center"
                  >
                    Stasiun kosong
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Shift Legend + Weekly Notes Block (matching bottom of screenshot) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Shift Legend */}
          <div className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.05)] rounded-xl p-3.5 sm:p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                SHIFT
              </h4>
              <span className="text-[11px] text-slate-500">
                Merah = OFF · Hitam = Non-Sif · Warna bagian = Tugas luar bagian
              </span>
            </div>
            <div className="divide-y divide-slate-200/70">
              {shiftDefinitions.map((def) => (
                <div
                  key={def.code}
                  className="py-1.5 flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3 text-xs"
                >
                  <span className="w-8 font-mono font-bold text-slate-900 shrink-0">
                    {def.code}
                  </span>
                  {editMode ? (
                    <div className="flex-1 flex flex-col sm:flex-row gap-1.5">
                      <input
                        type="text"
                        value={def.title}
                        onChange={(e) =>
                          handleUpdateShiftDef(def.code, {
                            title: e.target.value,
                          })
                        }
                        className="w-28 px-2 py-1 text-xs bg-slate-50 border border-slate-300 rounded outline-none focus:border-teal-600"
                      />
                      <input
                        type="text"
                        value={def.hours}
                        onChange={(e) =>
                          handleUpdateShiftDef(def.code, {
                            hours: e.target.value,
                          })
                        }
                        className="flex-1 px-2 py-1 text-xs bg-slate-50 border border-slate-300 rounded outline-none focus:border-teal-600"
                      />
                    </div>
                  ) : (
                    <div className="text-slate-700">
                      <span className="font-semibold text-slate-900">
                        {def.title}
                      </span>{' '}
                      — {def.hours}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Weekly Notes & Lembur */}
          <div className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.05)] rounded-xl p-3.5 sm:p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                Catatan Jadwal &amp; Lembur ({wk.label})
              </h4>
              <div className="no-print flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handlePushLemburNotesToAbsensi(wk.weekIndex)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-300 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Kirim Lembur → Absen</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleAddNote(wk.weekIndex)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>Tambah Catatan</span>
                </button>
              </div>
            </div>

            {wkNotes.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-500">
                Belum ada catatan jam khusus, backup, atau lembur di{' '}
                {wk.label}.
              </p>
            ) : (
              <div className="space-y-1.5">
                {wkNotes.map((note) => (
                  <div
                    key={note.id}
                    className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 p-2 rounded-lg bg-slate-50 border border-slate-200/80 text-xs"
                  >
                    <select
                      aria-label="Karyawan catatan"
                      value={note.namaKaryawan}
                      onChange={(e) =>
                        handleUpdateNote(note.id, {
                          namaKaryawan: e.target.value,
                        })
                      }
                      className="w-28 px-2 py-1 text-xs font-semibold text-slate-900 bg-white border border-slate-300 rounded outline-none"
                    >
                      {jadwal.roster.map((r) => (
                        <option key={r.id} value={r.nama}>
                          {r.nama}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={note.tanggal}
                      onChange={(e) =>
                        handleUpdateNote(note.id, { tanggal: e.target.value })
                      }
                      placeholder="Tgl"
                      className="w-12 px-1.5 py-1 text-center font-mono text-xs bg-white border border-slate-300 rounded outline-none tabular-nums"
                    />
                    <select
                      aria-label="Kategori catatan"
                      value={note.kategori}
                      onChange={(e) =>
                        handleUpdateNote(note.id, {
                          kategori: e.target.value as ShiftScheduleNote['kategori'],
                        })
                      }
                      className="w-24 px-1.5 py-1 text-xs bg-white border border-slate-300 rounded outline-none"
                    >
                      <option value="lembur">Lembur</option>
                      <option value="jam_khusus">Jam Khusus</option>
                      <option value="backup">Backup</option>
                      <option value="lainnya">Lainnya</option>
                    </select>
                    {note.kategori === 'lembur' && (
                      <input
                        type="number"
                        min={0}
                        step={0.5}
                        value={note.durasiJam || ''}
                        onChange={(e) =>
                          handleUpdateNote(note.id, {
                            durasiJam: Number(e.target.value) || 0,
                          })
                        }
                        placeholder="Jam"
                        title="Durasi jam lembur"
                        className="w-14 px-1.5 py-1 text-center font-mono text-xs bg-white border border-slate-300 rounded outline-none tabular-nums"
                      />
                    )}
                    <input
                      type="text"
                      value={note.catatan}
                      onChange={(e) =>
                        handleUpdateNote(note.id, { catatan: e.target.value })
                      }
                      placeholder="Mis. Lembur 2 Jam (Backup jum'atan)"
                      className="flex-1 min-w-[140px] px-2 py-1 text-xs bg-white border border-slate-300 rounded outline-none focus:border-teal-600"
                    />
                    <button
                      type="button"
                      onClick={() => handleDeleteNote(note.id)}
                      aria-label="Hapus catatan"
                      className="no-print p-1 text-slate-400 hover:text-rose-600 rounded"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4 sm:space-y-5 min-w-0">
      {/* Prompt to open/create Desember 2026 template if viewing another month and 2026-12 doesn't exist */}
      {!hasDec2026 && monthKey !== '2026-12' && onCreateMonth && (
        <div className="no-print bg-teal-50/80 border border-teal-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-teal-950">
            <span className="font-bold">Template Jadwal Desember 2026</span>{' '}
            (sesuai daftar stasiun &amp; minggu 7–20 Des) siap dipakai.
          </div>
          <button
            type="button"
            onClick={() => onCreateMonth('2026-12')}
            className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <CalendarPlus className="w-3.5 h-3.5" />
            <span>Buat &amp; Buka Bulan Desember 2026</span>
          </button>
        </div>
      )}

      {hasDec2026 && monthKey !== '2026-12' && onChangeMonth && (
        <div className="no-print bg-slate-100 border border-slate-300/80 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700">
          <span>
            Sedang membuka periode <strong>{formatMonthLabel(monthKey)}</strong>.
            Jadwal Desember 2026 juga sudah tersedia.
          </span>
          <button
            type="button"
            onClick={() => onChangeMonth('2026-12')}
            className="px-2.5 py-1 text-xs font-semibold text-teal-800 bg-white border border-teal-300 hover:bg-teal-50 rounded-md whitespace-nowrap cursor-pointer"
          >
            Buka Desember 2026 →
          </button>
        </div>
      )}

      {/* Top Week Selector + Utility Actions Bar */}
      <div className="no-print bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/80 rounded-lg">
            {weeks.map((wk) => {
              const isSelected = selectedWeekIdx === wk.weekIndex;
              return (
                <button
                  key={wk.weekIndex}
                  type="button"
                  onClick={() => setSelectedWeekIdx(wk.weekIndex)}
                  className={`min-h-[38px] sm:min-h-[34px] px-2.5 sm:px-3 py-1.5 text-xs rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    isSelected
                      ? 'bg-white text-slate-900 font-bold shadow-xs'
                      : 'text-slate-600 font-medium hover:text-slate-900'
                  }`}
                >
                  {wk.label}{' '}
                  <span className="text-[11px] font-normal opacity-75">
                    ({wk.rangeLabel})
                  </span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setSelectedWeekIdx('all')}
              className={`min-h-[38px] sm:min-h-[34px] px-2.5 sm:px-3 py-1.5 text-xs rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                selectedWeekIdx === 'all'
                  ? 'bg-white text-slate-900 font-bold shadow-xs'
                  : 'text-slate-600 font-medium hover:text-slate-900'
              }`}
            >
              Semua Minggu
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {selectedWeekIdx !== 'all' && selectedWeekIdx > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => handleCopyPrevWeek(true)}
                  title="Salin jadwal minggu sebelumnya dan tukar P ↔ M"
                  className="inline-flex items-center gap-1.5 min-h-[38px] sm:min-h-[34px] px-2.5 py-1.5 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-300 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5" />
                  <span>Salin &amp; Tukar P ↔ M</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleCopyPrevWeek(false)}
                  title="Salin persis dari minggu sebelumnya"
                  className="inline-flex items-center gap-1.5 min-h-[38px] sm:min-h-[34px] px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Salin Sama</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={handleSyncOffToAbsen}
              className="inline-flex items-center gap-1.5 min-h-[38px] sm:min-h-[34px] px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Sinkron OFF → Absen</span>
            </button>

            <button
              type="button"
              onClick={() =>
                exportJadwalSifToExcel(monthData, selectedWeekIdx)
              }
              className="inline-flex items-center gap-1.5 min-h-[38px] sm:min-h-[34px] px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Excel Sif</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 min-h-[38px] sm:min-h-[34px] px-2.5 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak Sif</span>
            </button>
          </div>
        </div>

        {/* Shift Brush & Highlight Palette */}
        <div className="pt-2.5 border-t border-slate-200/80 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="space-y-1.5">
            <div className="text-[11px] font-bold text-slate-700">
              Pilih Kode Shift lalu ketuk tanggal (ketuk ulang untuk menghapus):
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {SHIFT_BRUSHES.map((b) => {
                const isSelected = activeBrush === b.code;
                return (
                  <button
                    key={b.code || 'CLEAR'}
                    type="button"
                    onClick={() => setActiveBrush(b.code)}
                    className={`min-h-[38px] sm:min-h-0 px-2.5 sm:px-3 py-1.5 text-xs font-semibold rounded-lg border transition-all whitespace-nowrap cursor-pointer ${
                      b.chipClass
                    } ${
                      isSelected
                        ? 'ring-2 ring-slate-900 ring-offset-1'
                        : 'opacity-80 hover:opacity-100'
                    }`}
                  >
                    {b.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
            <div className="space-y-1.5 min-w-0">
              <div className="text-[11px] font-semibold text-slate-600">
                Tugas di Luar Bagian Normal (Warna sesuai bagian tujuan):
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setActiveAssignedDivisionId('')}
                  className={`inline-flex items-center gap-1.5 min-h-[34px] sm:min-h-0 px-2 py-1 text-[11px] font-semibold rounded-md border bg-white text-slate-800 transition-all whitespace-nowrap cursor-pointer ${
                    activeAssignedDivisionId === ''
                      ? 'ring-2 ring-slate-900 border-slate-900'
                      : 'border-slate-300 opacity-80 hover:opacity-100'
                  }`}
                >
                  <span className="w-3 h-3 rounded-xs border bg-white border-slate-300" />
                  <span>Bagian Normal</span>
                </button>
                {jadwal.divisions.map((div) => {
                  const isSelected = activeAssignedDivisionId === div.id;
                  const style =
                    DIVISION_BANNER_CLASSES[div.colorKey] ??
                    DIVISION_BANNER_CLASSES.sky;
                  return (
                    <button
                      key={div.id}
                      type="button"
                      onClick={() => setActiveAssignedDivisionId(div.id)}
                      className={`inline-flex items-center gap-1.5 min-h-[34px] sm:min-h-0 px-2 py-1 text-[11px] font-semibold rounded-md border bg-white text-slate-800 transition-all whitespace-nowrap cursor-pointer ${
                        isSelected
                          ? 'ring-2 ring-slate-900 border-slate-900'
                          : 'border-slate-300 opacity-80 hover:opacity-100'
                      }`}
                    >
                      <span
                        className={`w-3 h-3 rounded-xs border ${style.swatch}`}
                      />
                      <span>{div.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleLoadEmployeesFromMonth}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-300 rounded-lg whitespace-nowrap cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Muat Karyawan Gaji</span>
              </button>
              <button
                type="button"
                onClick={() => setEditMode((v) => !v)}
                className={`inline-flex items-center gap-1.5 min-h-[36px] px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border whitespace-nowrap cursor-pointer ${
                  editMode
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                <span>{editMode ? 'Selesai Atur Roster' : 'Atur Roster & Bagian'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowAddRoster((v) => !v)}
                className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1.5 text-[11px] font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Baris</span>
              </button>
            </div>
          </div>
        </div>

        {/* Inline Add Roster Row Form */}
        {showAddRoster && (
          <form
            onSubmit={handleAddRosterRow}
            className="pt-3 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-4 gap-2 items-end"
          >
            <label className="block">
              <span className="text-[11px] font-semibold text-slate-600">
                Nama Panggilan / Karyawan
              </span>
              <input
                type="text"
                required
                value={newNama}
                onChange={(e) => {
                  const val = e.target.value;
                  setNewNama(val);
                  if (val.trim()) {
                    setNewDivisionId(inferDivisionIdForEmployee(val, ''));
                  }
                }}
                placeholder="Mis. PUPUT"
                className="mt-1 w-full min-h-[38px] px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg outline-none focus:border-teal-600"
              />
            </label>
            <label className="block">
              <span className="text-[11px] font-semibold text-slate-600">
                Tgl Masuk
              </span>
              <input
                type="text"
                value={newTglMasuk}
                onChange={(e) => setNewTglMasuk(e.target.value)}
                placeholder="Mis. 16/12/26"
                className="mt-1 w-full min-h-[38px] px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg outline-none focus:border-teal-600"
              />
            </label>
            <label className="block">
              <span className="text-[11px] font-semibold text-slate-600">
                Bagian / Stasiun
              </span>
              <select
                value={newDivisionId}
                onChange={(e) => setNewDivisionId(e.target.value)}
                className="mt-1 w-full min-h-[38px] px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg outline-none focus:border-teal-600"
              >
                {jadwal.divisions.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex items-center gap-2">
              <button
                type="submit"
                className="flex-1 min-h-[38px] px-3 py-1.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg whitespace-nowrap cursor-pointer"
              >
                Simpan ke Jadwal
              </button>
              <button
                type="button"
                onClick={() => setShowAddRoster(false)}
                className="min-h-[38px] px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
              >
                Batal
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Mobile View Switcher */}
      <div className="no-print md:hidden grid grid-cols-2 gap-1 p-1 bg-slate-200/80 rounded-lg w-full">
        <button
          type="button"
          onClick={() => setMobileView('cards')}
          className={`inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
            mobileView === 'cards'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <LayoutList className="w-3.5 h-3.5" />
          <span>Per Bagian</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileView('table')}
          className={`inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
            mobileView === 'table'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Table2 className="w-3.5 h-3.5" />
          <span>Tabel Spreadsheet</span>
        </button>
      </div>

      {/* Active Week(s) */}
      <div className="space-y-6">{visibleWeeks.map(renderWeekBlock)}</div>
    </div>
  );
};
