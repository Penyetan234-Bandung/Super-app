import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BarChart3,
  Calendar,
  CalendarCheck,
  CalendarRange,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Crown,
  FileSpreadsheet,
  LayoutList,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Table2,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { formatMonthLabel } from '../data/catalog';
import { buildJadwalSifExcelRows } from '../data/jadwalSifCatalog';
import {
  autoApplyBmKlrToMonth,
  computeEmployeePayroll,
  createDefaultPimpinanPayrollMonth,
} from '../data/pimpinanPayrollCatalog';
import {
  AbsensiStatusCode,
  PimpinanIzinSakitRow,
  PimpinanLemburRow,
  PimpinanPayrollEmployee,
  PimpinanPayrollMonthData,
  PimpinanPayrollStore,
} from '../types';
import {
  ExcelCell,
  ExcelCellStyleOverride,
  StyledExcelMerge,
  exportRowsToExcel,
} from '../utils/excel';
import { formatRupiah, parseRupiahInput } from '../utils/format';
import { PimpinanJadwalSifPanel } from './PimpinanJadwalSifPanel';
import { PimpinanRingkasanPanel } from './PimpinanRingkasanPanel';

export type PimpinanSubTab =
  | 'ringkasan'
  | 'draft'
  | 'slip'
  | 'absen'
  | 'jadwal_sif';

interface PimpinanDashboardProps {
  monthKey: string;
  availableMonthKeys: string[];
  onChangeMonth: (monthKey: string) => void;
  monthData: PimpinanPayrollMonthData;
  allMonthsStore: PimpinanPayrollStore;
  onUpdateMonthData: (
    targetMonth: string,
    updater: (prev: PimpinanPayrollMonthData) => PimpinanPayrollMonthData
  ) => void;
  onCreateMonth: (newMonthKey: string) => void;
}

const WEEKDAY_LABELS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

const ABSEN_LEGEND: Array<{
  code: AbsensiStatusCode;
  label: string;
  cellClass: string;
  chipClass: string;
}> = [
  {
    code: '',
    label: 'Hadir',
    cellClass: 'bg-white text-slate-400 hover:bg-slate-50',
    chipClass: 'bg-white text-slate-700 border-slate-300',
  },
  {
    code: 'OFF',
    label: 'OFF',
    cellClass: 'bg-red-500 text-white font-bold',
    chipClass: 'bg-red-500 text-white border-red-600',
  },
  {
    code: 'IZIN',
    label: 'IZIN',
    cellClass: 'bg-purple-500 text-white font-bold',
    chipClass: 'bg-purple-500 text-white border-purple-600',
  },
  {
    code: 'SD',
    label: 'SD (Sakit Surat)',
    cellClass: 'bg-emerald-300 text-slate-900 font-bold',
    chipClass: 'bg-emerald-300 text-slate-900 border-emerald-400',
  },
  {
    code: 'SND',
    label: 'SND (Sakit No Surat)',
    cellClass: 'bg-sky-300 text-slate-900 font-bold',
    chipClass: 'bg-sky-300 text-slate-900 border-sky-400',
  },
  {
    code: 'ALFA',
    label: 'ALFA',
    cellClass: 'bg-slate-600 text-white font-bold',
    chipClass: 'bg-slate-600 text-white border-slate-700',
  },
  {
    code: 'CUTI',
    label: 'CUTI',
    cellClass: 'bg-yellow-300 text-slate-900 font-bold',
    chipClass: 'bg-yellow-300 text-slate-900 border-yellow-400',
  },
  {
    code: 'SO',
    label: 'SO',
    cellClass: 'bg-orange-400 text-slate-950 font-bold',
    chipClass: 'bg-orange-400 text-slate-950 border-orange-500',
  },
  {
    code: 'BM',
    label: 'BM (Belum Masuk)',
    cellClass: 'bg-slate-200 text-slate-700 font-bold',
    chipClass: 'bg-slate-200 text-slate-800 border-slate-300',
  },
  {
    code: 'KLR',
    label: 'KLR (Keluar / Resign)',
    cellClass: 'bg-rose-900 text-white font-bold',
    chipClass: 'bg-rose-900 text-white border-rose-950',
  },
];

const ABSEN_EXCEL_STYLE: Record<AbsensiStatusCode, ExcelCellStyleOverride> = {
  '': { fill: 'FFFFFFFF', fontColor: 'FF334155', bold: false, align: 'center' },
  OFF: { fill: 'FFEF4444', fontColor: 'FFFFFFFF', bold: true, align: 'center' },
  IZIN: { fill: 'FFA855F7', fontColor: 'FFFFFFFF', bold: true, align: 'center' },
  SD: { fill: 'FF6EE7B7', fontColor: 'FF0F172A', bold: true, align: 'center' },
  SND: { fill: 'FF7DD3FC', fontColor: 'FF0F172A', bold: true, align: 'center' },
  ALFA: { fill: 'FF475569', fontColor: 'FFFFFFFF', bold: true, align: 'center' },
  CUTI: { fill: 'FFFDE047', fontColor: 'FF0F172A', bold: true, align: 'center' },
  SO: { fill: 'FFFB923C', fontColor: 'FF020617', bold: true, align: 'center' },
  BM: { fill: 'FFE2E8F0', fontColor: 'FF334155', bold: true, align: 'center' },
  KLR: { fill: 'FF881337', fontColor: 'FFFFFFFF', bold: true, align: 'center' },
};

const ABSEN_LEMBUR_EXCEL_STYLE: ExcelCellStyleOverride = {
  fill: 'FFE0F2FE',
  fontColor: 'FF0C4A6E',
  bold: true,
  align: 'center',
};

function getAbsenCellClass(code: AbsensiStatusCode): string {
  return (
    ABSEN_LEGEND.find((l) => l.code === code)?.cellClass ??
    'bg-white text-slate-400'
  );
}

function getAbsenStatusLabel(code: AbsensiStatusCode): string {
  return ABSEN_LEGEND.find((l) => l.code === code)?.label ?? 'Hadir';
}

function computeAbsenJmlKerja(
  empGrid: Record<string, AbsensiStatusCode>,
  daysInMonth: number
): number {
  let jmlKerja = 0;
  for (let d = 1; d <= daysInMonth; d++) {
    const st = empGrid[String(d)] ?? '';
    if (st === '' || st === 'CUTI' || st === 'SO' || st === 'IZIN') {
      jmlKerja += 1;
    } else if (st === 'OFF') {
      let run = 0;
      let cur = d;
      while (cur >= 1 && empGrid[String(cur)] === 'OFF') {
        run++;
        cur--;
      }
      cur = d + 1;
      while (cur <= daysInMonth && empGrid[String(cur)] === 'OFF') {
        run++;
        cur++;
      }
      if (run < 10) jmlKerja += 1;
    }
  }
  return jmlKerja;
}

function fmtNum(val: number): string {
  if (!val) return '-';
  return new Intl.NumberFormat('id-ID').format(Math.round(val));
}

function parseLemburDay(
  rawTanggal: string,
  monthKey: string,
  daysInMonth: number
): number | null {
  const trimmed = rawTanggal.trim();
  if (!trimmed) return null;

  const [mkYearStr, mkMonthStr] = monthKey.split('-');
  const mkYear = Number(mkYearStr);
  const mkMonth = Number(mkMonthStr);

  // ISO format: YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/.exec(trimmed);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (mkYear && y !== mkYear) return null;
    if (mkMonth && m !== mkMonth) return null;
    return d >= 1 && d <= daysInMonth ? d : null;
  }

  // Indonesian format: DD/MM/YYYY, D/M/YY, DD-MM-YYYY, or DD/MM
  const idMatch = /^(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?$/.exec(trimmed);
  if (idMatch) {
    const d = Number(idMatch[1]);
    const m = Number(idMatch[2]);
    const yRaw = idMatch[3];
    if (yRaw) {
      const y = yRaw.length === 2 ? 2000 + Number(yRaw) : Number(yRaw);
      if (mkYear && y !== mkYear) return null;
    }
    if (mkMonth && m !== mkMonth) return null;
    return d >= 1 && d <= daysInMonth ? d : null;
  }

  // Plain day number (e.g. "22")
  const dayOnly = /^(\d{1,2})$/.exec(trimmed);
  if (dayOnly) {
    const d = Number(dayOnly[1]);
    return d >= 1 && d <= daysInMonth ? d : null;
  }

  return null;
}

function formatLemburHours(hours: number): string {
  const rounded = Math.round(hours * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

interface LemburDayEntry {
  hours: number;
  notes: string[];
}

function buildLemburLookup(
  absensi: PimpinanPayrollMonthData['absensi'],
  monthKey: string
): {
  byEmpDay: Map<string, Map<number, LemburDayEntry>>;
  totalByEmp: Map<string, number>;
} {
  const byEmpDay = new Map<string, Map<number, LemburDayEntry>>();
  const totalByEmp = new Map<string, number>();

  for (const row of absensi.lemburRows) {
    const empKey = row.namaKaryawan.trim().toUpperCase();
    const hours = Number(row.durasiJam) || 0;
    if (!empKey || hours <= 0) continue;

    totalByEmp.set(
      empKey,
      Math.round(((totalByEmp.get(empKey) ?? 0) + hours) * 10) / 10
    );

    const day = parseLemburDay(row.tanggal, monthKey, absensi.daysInMonth);
    if (day === null) continue;

    let dayMap = byEmpDay.get(empKey);
    if (!dayMap) {
      dayMap = new Map<number, LemburDayEntry>();
      byEmpDay.set(empKey, dayMap);
    }
    const existing = dayMap.get(day) ?? { hours: 0, notes: [] };
    existing.hours = Math.round((existing.hours + hours) * 10) / 10;
    if (row.alasan.trim()) existing.notes.push(row.alasan.trim());
    dayMap.set(day, existing);
  }

  return { byEmpDay, totalByEmp };
}

function formatAbsenDate(day: number, monthKey: string): string {
  const [y, m] = monthKey.split('-');
  const dd = String(day).padStart(2, '0');
  const mm = m ? m.padStart(2, '0') : '01';
  return `${dd}/${mm}/${y || new Date().getFullYear()}`;
}

function isIzinSakitStatus(
  status: AbsensiStatusCode | ''
): status is 'IZIN' | 'SND' | 'SD' {
  return status === 'IZIN' || status === 'SND' || status === 'SD';
}

function izinSakitFieldsForStatus(status: 'IZIN' | 'SND' | 'SD'): {
  sakit: string;
  izin: string;
  alfa: string;
} {
  if (status === 'SND') return { sakit: 'SND', izin: '', alfa: '' };
  if (status === 'SD') return { sakit: 'SD', izin: '', alfa: '' };
  return { sakit: '', izin: 'Izin', alfa: '' };
}

function mergeIzinSakitWithGrid(
  data: Pick<PimpinanPayrollMonthData, 'employees' | 'absensi'>,
  monthKey: string
): PimpinanIzinSakitRow[] {
  const baseRows = data.absensi.izinSakitRows;
  const existingKeys = new Set<string>();

  for (const row of baseRows) {
    const empKey = row.namaKaryawan.trim().toUpperCase();
    const day = parseLemburDay(row.tanggal, monthKey, data.absensi.daysInMonth);
    if (empKey && day !== null) {
      existingKeys.add(`${empKey}::${day}`);
    }
  }

  const additions: PimpinanIzinSakitRow[] = [];
  for (const emp of data.employees) {
    const empKey = emp.nama.trim().toUpperCase();
    if (!empKey) continue;
    const empGrid = data.absensi.grid[emp.id] ?? {};
    for (let day = 1; day <= data.absensi.daysInMonth; day++) {
      const st = empGrid[String(day)] ?? '';
      if (!isIzinSakitStatus(st)) continue;
      const key = `${empKey}::${day}`;
      if (existingKeys.has(key)) continue;
      existingKeys.add(key);
      additions.push({
        id: `izs_auto_${emp.id}_${day}`,
        tanggal: formatAbsenDate(day, monthKey),
        namaKaryawan: emp.nama,
        ...izinSakitFieldsForStatus(st),
        alasan: '',
      });
    }
  }

  if (additions.length === 0) return baseRows;
  return [...baseRows, ...additions];
}

export function exportPimpinanPayrollToExcel(
  data: PimpinanPayrollMonthData
): void {
  const headers = [
    'No',
    'Nama Karyawan',
    'Bagian',
    'Tgl Masuk',
    'Lepas Training',
    'Masa Kerja',
    'Kontrak Ke',
    'Lembur (Jam)',
    'SND',
    'SD',
    'Izin',
    'Alfa',
    'Telat',
    'Jam',
    'Hari',
    'Gaji Pokok',
    'Tunj Penyetaraan',
    'Tunj Lain',
    'Tunj Ops',
    'Tunj Istri',
    'Tunj Anak',
    'Tunj Masa Kerja',
    'Tunj Kslmtn',
    'Tunj Kasir',
    'Tunj Pulsa',
    'Tunj Komp Mess',
    'Tunj T4 Tnggal',
    'Tunj Jamkes',
    'Lembur (Rp)',
    'Tanggal Merah (Rp)',
    'Gaji Kotor',
    'IS (2.5%)',
    'Pot Jamkes',
    'Pot Hari',
    'Pot Jam',
    'Pot Telat',
    'Pot Sakit',
    'Pot Ijin',
    'Pot Alfa',
    'Pot Bon',
    'Pot Hutang',
    'Pot BMT',
    'Pot BPJS',
    'Total Potongan',
    'Gaji Bersih',
    'Saldo Hut Kry',
    'Angs BMT Ke',
    'Keterangan Kontrak',
  ];

  const draftRows: ExcelCell[][] = [
    [`DRAFT GAJI KARYAWAN — ${data.slipMeta.cabang || 'PENYETAN 234'}`],
    ['Periode', data.slipMeta.gajiBulanLabel || formatMonthLabel(data.monthKey)],
    [],
    headers,
    ...data.employees.map((e, idx) => {
      const c = computeEmployeePayroll(e);
      return [
        idx + 1,
        e.nama,
        e.bagian,
        e.tglMasuk,
        e.lepasTraining,
        e.masaKerja,
        e.kontrakKe,
        e.cntLembur,
        e.cntSnd,
        e.cntSd,
        e.cntIzin,
        e.cntAlfa,
        e.cntTlt,
        e.cntJam,
        e.cntHari,
        e.gajiPokok,
        e.tunjPenyetaraan,
        e.tunjLain,
        e.tunjOps,
        e.tunjIstri,
        e.tunjAnak,
        e.tunjMasaKerja,
        e.tunjKslmtn,
        e.tunjKasir,
        e.tunjPulsa,
        e.tunjKompMess,
        e.tunjT4Tinggal,
        e.tunjJamkes,
        e.lemburRp,
        e.tglMerahRp,
        c.gajiKotor,
        c.isPotongan,
        e.potJamkes,
        e.potHari,
        e.potJam,
        e.potTelat,
        e.potSakit,
        e.potIjin,
        e.potAlfa,
        e.potBon,
        e.potHutang,
        e.potBmt,
        e.potBpjs,
        c.totalPotongan,
        c.gajiBersih,
        e.saldoHutKry,
        e.angsBmtKe,
        e.keteranganKontrak,
      ];
    }),
  ];

  const dayCols = Array.from({ length: data.absensi.daysInMonth }, (_, i) => i + 1);
  const { byEmpDay: lemburByEmpDay, totalByEmp: lemburTotalByEmp } =
    buildLemburLookup(data.absensi, data.monthKey);
  const absenColCount = 3 + dayCols.length + 1;
  const absenCellStyles = new Map<string, ExcelCellStyleOverride>();
  const absenMerges: StyledExcelMerge[] = [];

  const absenHeaderRows: ExcelCell[][] = [
    ['REKAP ABSENSI KARYAWAN — PENYETAN 234'],
    ['Periode', data.absensi.periodLabel || formatMonthLabel(data.monthKey)],
    [],
    ['No', 'Nama Karyawan', 'Bagian', ...dayCols, 'Total Lembur (Jam)'],
  ];
  const absenDataStartRow = absenHeaderRows.length;

  const absenDataRows: ExcelCell[][] = data.employees.map((e, idx) => {
    const rIdx = absenDataStartRow + idx;
    const empKey = e.nama.trim().toUpperCase();
    const dayMap = lemburByEmpDay.get(empKey);
    const totalLembur = lemburTotalByEmp.get(empKey) ?? e.cntLembur;
    const dayCells = dayCols.map((d, dIdx) => {
      const cIdx = 3 + dIdx;
      const status = data.absensi.grid[e.id]?.[String(d)] || '';
      const lbr = dayMap?.get(d)?.hours ?? 0;
      if (status) {
        const style = ABSEN_EXCEL_STYLE[status];
        if (style) {
          absenCellStyles.set(`${rIdx}:${cIdx}`, style);
        }
      } else if (lbr > 0) {
        absenCellStyles.set(`${rIdx}:${cIdx}`, ABSEN_LEMBUR_EXCEL_STYLE);
      } else {
        absenCellStyles.set(`${rIdx}:${cIdx}`, ABSEN_EXCEL_STYLE['']);
      }
      if (lbr > 0) {
        const label = formatLemburHours(lbr);
        return status ? `${status} (${label})` : label;
      }
      return status;
    });
    absenCellStyles.set(`${rIdx}:${3 + dayCols.length}`, { align: 'center' });
    return [idx + 1, e.nama, e.bagian, ...dayCells, totalLembur || ''];
  });

  // Compact color-coded legend block matching ABSEN_LEGEND + Lembur (Jam)
  const legendItems: Array<{ label: string; style: ExcelCellStyleOverride }> = [
    ...ABSEN_LEGEND.map((item) => ({
      label: item.label,
      style: ABSEN_EXCEL_STYLE[item.code],
    })),
    { label: 'Lembur (Jam)', style: ABSEN_LEMBUR_EXCEL_STYLE },
  ];
  const legendPerRow = 6;
  const legendSpan = Math.max(2, Math.floor(absenColCount / legendPerRow));
  const legendRowGroups = [
    legendItems.slice(0, legendPerRow),
    legendItems.slice(legendPerRow),
  ].filter((group) => group.length > 0);

  const absenLegendRows: ExcelCell[][] = [[], ['KETERANGAN WARNA ABSEN']];
  const legendBaseRow = absenDataStartRow + absenDataRows.length + absenLegendRows.length;

  legendRowGroups.forEach((group, gIdx) => {
    const rIdx = legendBaseRow + gIdx;
    const row: ExcelCell[] = new Array(absenColCount).fill('');
    group.forEach((item, iIdx) => {
      const startCol = iIdx * legendSpan;
      const endCol = Math.min(absenColCount - 1, startCol + legendSpan - 1);
      if (startCol >= absenColCount) return;
      row[startCol] = item.label;
      for (let c = startCol; c <= endCol; c += 1) {
        absenCellStyles.set(`${rIdx}:${c}`, {
          ...item.style,
          bold: item.label === 'Hadir' ? false : true,
          align: 'center',
        });
      }
      if (endCol > startCol) {
        absenMerges.push({
          startRow: rIdx + 1,
          startCol: startCol + 1,
          endRow: rIdx + 1,
          endCol: endCol + 1,
        });
      }
    });
    absenLegendRows.push(row);
  });

  const absenRows: ExcelCell[][] = [
    ...absenHeaderRows,
    ...absenDataRows,
    ...absenLegendRows,
  ];

  const lemburIzinRows: ExcelCell[][] = [
    ['REKAP LEMBUR'],
    ['Tanggal', 'Nama Karyawan', 'Mulai', 'Selesai', 'Durasi (Jam)', 'Alasan'],
    ...data.absensi.lemburRows.map((r) => [
      r.tanggal,
      r.namaKaryawan,
      r.mulai,
      r.selesai,
      r.durasiJam,
      r.alasan,
    ]),
    [],
    ['REKAP IZIN DAN SAKIT'],
    ['Tanggal', 'Nama Karyawan', 'Sakit', 'Izin', 'Alfa', 'Alasan'],
    ...mergeIzinSakitWithGrid(data, data.monthKey).map((r) => [
      r.tanggal,
      r.namaKaryawan,
      r.sakit,
      r.izin,
      r.alfa,
      r.alasan,
    ]),
  ];

  exportRowsToExcel(`pimpinan-gaji-penyetan234-${data.monthKey}.xlsx`, [
    { name: 'Draft Gaji', rows: draftRows },
    {
      name: 'Rekap Absensi',
      rows: absenRows,
      cellStyleResolver: (rowIndex, colIndex) =>
        absenCellStyles.get(`${rowIndex}:${colIndex}`),
      merges: absenMerges,
    },
    { name: 'Lembur & Izin Sakit', rows: lemburIzinRows },
    { name: 'Jadwal Sif', rows: buildJadwalSifExcelRows(data, 'all') },
  ]);
}

const NumCell: React.FC<{
  value: number;
  onChange: (next: number) => void;
  className?: string;
  placeholder?: string;
  allowDecimal?: boolean;
}> = ({
  value,
  onChange,
  className = '',
  placeholder = '-',
  allowDecimal = false,
}) => {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState('');

  return (
    <input
      type="text"
      inputMode={allowDecimal ? 'decimal' : 'numeric'}
      value={
        focused
          ? draft
          : value === 0
            ? ''
            : allowDecimal
              ? formatLemburHours(value)
              : fmtNum(value)
      }
      placeholder={placeholder}
      onFocus={() => {
        setFocused(true);
        setDraft(
          value === 0
            ? ''
            : allowDecimal
              ? String(value)
              : String(Math.round(value))
        );
      }}
      onBlur={() => {
        setFocused(false);
      }}
      onChange={(e) => {
        const raw = e.target.value;
        setDraft(raw);
        if (allowDecimal) {
          const parsed = Number(raw.replace(',', '.'));
          onChange(Number.isFinite(parsed) && parsed >= 0 ? parsed : 0);
        } else {
          onChange(parseRupiahInput(raw));
        }
      }}
      className={`w-full min-w-[74px] px-1.5 py-1 text-right font-mono text-[11px] tabular-nums bg-transparent rounded border border-transparent hover:border-slate-300 focus:border-teal-600 focus:bg-white outline-none ${className}`}
    />
  );
};

const MobileNumField: React.FC<{
  label: string;
  value: number;
  onChange: (next: number) => void;
  placeholder?: string;
  allowDecimal?: boolean;
}> = ({ label, value, onChange, placeholder = '0', allowDecimal = false }) => {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState('');

  return (
    <label className="block space-y-1 min-w-0">
      <span className="block text-[11px] font-medium text-slate-600 truncate">
        {label}
      </span>
      <input
        type="text"
        inputMode={allowDecimal ? 'decimal' : 'numeric'}
        value={
          focused
            ? draft
            : value === 0
              ? ''
              : allowDecimal
                ? String(value)
                : fmtNum(value)
        }
        placeholder={placeholder}
        onFocus={() => {
          setFocused(true);
          setDraft(
            value === 0
              ? ''
              : allowDecimal
                ? String(value)
                : String(Math.round(value))
          );
        }}
        onBlur={() => setFocused(false)}
        onChange={(e) => {
          const raw = e.target.value;
          setDraft(raw);
          if (allowDecimal) {
            const parsed = Number(raw.replace(',', '.'));
            onChange(Number.isFinite(parsed) ? parsed : 0);
          } else {
            onChange(parseRupiahInput(raw));
          }
        }}
        className="w-full min-h-[42px] px-2.5 py-2 text-right font-mono text-sm font-semibold tabular-nums text-slate-900 bg-white border border-slate-200 rounded-lg focus:border-teal-600 outline-none"
      />
    </label>
  );
};

const MobileTextField: React.FC<{
  label: string;
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  className?: string;
  inputClassName?: string;
}> = ({
  label,
  value,
  onChange,
  placeholder = '',
  className = '',
  inputClassName = '',
}) => (
  <label className={`block space-y-1 min-w-0 ${className}`}>
    <span className="block text-[11px] font-medium text-slate-600 truncate">
      {label}
    </span>
    <input
      type="text"
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      className={`w-full min-h-[42px] px-2.5 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:border-teal-600 outline-none ${inputClassName}`}
    />
  </label>
);

interface EmployeeNameSuggestion {
  nama: string;
  bagian?: string;
}

const EmployeeNameAutocomplete: React.FC<{
  value: string;
  suggestions: EmployeeNameSuggestion[];
  onChange: (next: string) => void;
  placeholder?: string;
  className?: string;
}> = ({ value, suggestions, onChange, placeholder, className = '' }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [highlightIndex, setHighlightIndex] = useState(0);
  const [coords, setCoords] = useState<{
    top?: number;
    bottom?: number;
    left: number;
    width: number;
  } | null>(null);

  const filtered = useMemo(() => {
    const q = value.trim().toLowerCase();
    const prefixMatches: EmployeeNameSuggestion[] = [];
    const containsMatches: EmployeeNameSuggestion[] = [];

    for (const s of suggestions) {
      const lower = s.nama.toLowerCase();
      if (!q) {
        prefixMatches.push(s);
      } else if (lower.startsWith(q)) {
        prefixMatches.push(s);
      } else if (lower.includes(q)) {
        containsMatches.push(s);
      }
    }

    return [...prefixMatches, ...containsMatches].slice(0, 8);
  }, [value, suggestions]);

  const updateCoords = () => {
    const el = inputRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const estimatedHeight = Math.min(filtered.length, 8) * 34 + 12;
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const openUpward = spaceBelow < estimatedHeight && spaceAbove > spaceBelow;
    const width = Math.max(rect.width, 200);
    const maxLeft = Math.max(8, window.innerWidth - width - 8);
    const left = Math.min(Math.max(8, rect.left), maxLeft);

    if (openUpward) {
      setCoords({
        bottom: window.innerHeight - rect.top + 4,
        left,
        width,
      });
    } else {
      setCoords({
        top: rect.bottom + 4,
        left,
        width,
      });
    }
  };

  useEffect(() => {
    if (!open) return;
    updateCoords();
    const handlePosition = () => updateCoords();
    window.addEventListener('scroll', handlePosition, true);
    window.addEventListener('resize', handlePosition);
    return () => {
      window.removeEventListener('scroll', handlePosition, true);
      window.removeEventListener('resize', handlePosition);
    };
  }, [open, filtered.length]);

  useEffect(() => {
    setHighlightIndex(0);
  }, [value, open]);

  const handleSelect = (nama: string) => {
    onChange(nama);
    setOpen(false);
    inputRef.current?.blur();
  };

  const showMenu = open && filtered.length > 0 && coords !== null;

  return (
    <>
      <input
        ref={inputRef}
        type="text"
        value={value}
        autoComplete="off"
        placeholder={placeholder}
        aria-autocomplete="list"
        aria-expanded={showMenu}
        onFocus={() => {
          setOpen(true);
          updateCoords();
        }}
        onBlur={() => setOpen(false)}
        onChange={(e) => {
          onChange(e.target.value);
          if (!open) setOpen(true);
        }}
        onKeyDown={(e) => {
          if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
            setOpen(true);
            return;
          }
          if (!showMenu) return;
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setHighlightIndex((i) => (i + 1) % filtered.length);
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setHighlightIndex((i) => (i - 1 + filtered.length) % filtered.length);
          } else if (e.key === 'Enter') {
            const picked = filtered[highlightIndex];
            if (picked) {
              e.preventDefault();
              handleSelect(picked.nama);
            }
          } else if (e.key === 'Escape') {
            setOpen(false);
          }
        }}
        className={className}
      />
      {showMenu &&
        createPortal(
          <ul
            role="listbox"
            style={{
              position: 'fixed',
              top: coords.top,
              bottom: coords.bottom,
              left: coords.left,
              width: coords.width,
            }}
            className="z-[9999] max-h-60 overflow-y-auto rounded-lg border border-slate-300 bg-white py-1 shadow-lg"
          >
            {filtered.map((opt, i) => {
              const isHighlighted = i === highlightIndex;
              return (
                <li
                  key={opt.nama.toLowerCase()}
                  role="option"
                  aria-selected={isHighlighted}
                  onMouseEnter={() => setHighlightIndex(i)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    handleSelect(opt.nama);
                  }}
                  className={`flex cursor-pointer items-center justify-between gap-2 px-2.5 py-1.5 text-[11px] transition-colors ${
                    isHighlighted
                      ? 'bg-teal-50 text-teal-900'
                      : 'text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <span className="truncate font-semibold">{opt.nama}</span>
                  {opt.bagian && (
                    <span className="shrink-0 text-[10px] font-medium text-slate-400">
                      {opt.bagian}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>,
          document.body
        )}
    </>
  );
};

export const PimpinanDashboard: React.FC<PimpinanDashboardProps> = ({
  monthKey,
  availableMonthKeys,
  onChangeMonth,
  monthData,
  allMonthsStore,
  onUpdateMonthData,
  onCreateMonth,
}) => {
  const [subTab, setSubTab] = useState<PimpinanSubTab>('ringkasan');
  const [searchTerm, setSearchTerm] = useState('');
  const [tableDensity, setTableDensity] = useState<'compact' | 'full'>('full');
  const [mobileDraftView, setMobileDraftView] = useState<'cards' | 'table'>(
    'cards'
  );
  const [expandedEmpIds, setExpandedEmpIds] = useState<Record<string, boolean>>(
    {}
  );
  const [mobileAbsenView, setMobileAbsenView] = useState<'employee' | 'matrix'>(
    'employee'
  );
  const [selectedAbsenEmpId, setSelectedAbsenEmpId] = useState<string>('');
  const [selectedSlipEmployeeId, setSelectedSlipEmployeeId] =
    useState<string>('all');
  const [activeBrush, setActiveBrush] = useState<AbsensiStatusCode>('OFF');
  const [newMonthInput, setNewMonthInput] = useState('');
  const [showNewMonthForm, setShowNewMonthForm] = useState(false);
  const [confirmDeleteEmpId, setConfirmDeleteEmpId] = useState<string | null>(
    null
  );
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  const computedRows = useMemo(() => {
    return monthData.employees.map((emp, idx) => ({
      index: idx + 1,
      emp,
      calc: computeEmployeePayroll(emp),
    }));
  }, [monthData.employees]);

  const filteredRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return computedRows;
    return computedRows.filter(
      (r) =>
        r.emp.nama.toLowerCase().includes(q) ||
        r.emp.bagian.toLowerCase().includes(q)
    );
  }, [computedRows, searchTerm]);

  const summary = useMemo(() => {
    let gajiPokok = 0;
    let tunjPenyetaraan = 0;
    let tunjLain = 0;
    let tunjOps = 0;
    let tunjIstri = 0;
    let tunjAnak = 0;
    let tunjMasaKerja = 0;
    let tunjKslmtn = 0;
    let tunjKasir = 0;
    let tunjPulsa = 0;
    let tunjKompMess = 0;
    let tunjT4Tinggal = 0;
    let tunjJamkes = 0;
    let lemburRp = 0;
    let tglMerahRp = 0;
    let gajiKotor = 0;
    let isPotongan = 0;
    let potJamkes = 0;
    let potHari = 0;
    let potJam = 0;
    let potTelat = 0;
    let potSakit = 0;
    let potIjin = 0;
    let potAlfa = 0;
    let potBon = 0;
    let potHutang = 0;
    let potBmt = 0;
    let potBpjs = 0;
    let totalPotongan = 0;
    let gajiBersih = 0;
    let cntLembur = 0;
    let cntSnd = 0;
    let cntSd = 0;
    let cntIzin = 0;
    let cntAlfa = 0;
    let cntJam = 0;

    for (const { emp, calc } of computedRows) {
      gajiPokok += emp.gajiPokok;
      tunjPenyetaraan += emp.tunjPenyetaraan;
      tunjLain += emp.tunjLain;
      tunjOps += emp.tunjOps;
      tunjIstri += emp.tunjIstri;
      tunjAnak += emp.tunjAnak;
      tunjMasaKerja += emp.tunjMasaKerja;
      tunjKslmtn += emp.tunjKslmtn;
      tunjKasir += emp.tunjKasir;
      tunjPulsa += emp.tunjPulsa;
      tunjKompMess += emp.tunjKompMess;
      tunjT4Tinggal += emp.tunjT4Tinggal;
      tunjJamkes += emp.tunjJamkes;
      lemburRp += emp.lemburRp;
      tglMerahRp += emp.tglMerahRp;
      gajiKotor += calc.gajiKotor;
      isPotongan += calc.isPotongan;
      potJamkes += emp.potJamkes;
      potHari += emp.potHari;
      potJam += emp.potJam;
      potTelat += emp.potTelat;
      potSakit += emp.potSakit;
      potIjin += emp.potIjin;
      potAlfa += emp.potAlfa;
      potBon += emp.potBon;
      potHutang += emp.potHutang;
      potBmt += emp.potBmt;
      potBpjs += emp.potBpjs;
      totalPotongan += calc.totalPotongan;
      gajiBersih += calc.gajiBersih;
      cntLembur += emp.cntLembur;
      cntSnd += emp.cntSnd;
      cntSd += emp.cntSd;
      cntIzin += emp.cntIzin;
      cntAlfa += emp.cntAlfa;
      cntJam += emp.cntJam;
    }

    // Jurnal breakdown matching Draft Gaji spreadsheet:
    // Tunjangan Karyawan = Masa Kerja + Keselamatan + Kasir + Pulsa + Komp Mess + T4 Tinggal
    const tunjanganCash =
      tunjMasaKerja +
      tunjKslmtn +
      tunjKasir +
      tunjPulsa +
      tunjKompMess +
      tunjT4Tinggal;
    const byLembur = lemburRp + tglMerahRp;
    const totalJurnalKotor = gajiBersih + isPotongan;
    const byGaji = Math.max(0, totalJurnalKotor - byLembur - tunjanganCash);
    const totalJurnal = byGaji + byLembur + tunjanganCash;
    const selisihJurnal = totalJurnal - isPotongan - gajiBersih;

    const totalJamkesCombined =
      potJamkes + (monthData.jurnalSettings.holdingJamkes || 0);
    const asumsiOmset = monthData.jurnalSettings.asumsiOmset || 0;
    const rataRataHari = Math.max(1, monthData.jurnalSettings.rataRataHari || 30);
    const rataRataOmset = asumsiOmset > 0 ? Math.round(asumsiOmset / rataRataHari) : 0;
    const gajiPlusPotKasbon =
      gajiKotor - tunjJamkes - lemburRp - tglMerahRp;
    const pctGaji = asumsiOmset > 0 ? (gajiPlusPotKasbon / asumsiOmset) * 100 : 0;
    const pctLembur = asumsiOmset > 0 ? (byLembur / asumsiOmset) * 100 : 0;
    const pctTotal = pctGaji + pctLembur;

    return {
      gajiPokok,
      tunjPenyetaraan,
      tunjLain,
      tunjOps,
      tunjIstri,
      tunjAnak,
      tunjMasaKerja,
      tunjKslmtn,
      tunjKasir,
      tunjPulsa,
      tunjKompMess,
      tunjT4Tinggal,
      tunjJamkes,
      lemburRp,
      tglMerahRp,
      gajiKotor,
      isPotongan,
      potJamkes,
      potHari,
      potJam,
      potTelat,
      potSakit,
      potIjin,
      potAlfa,
      potBon,
      potHutang,
      potBmt,
      potBpjs,
      totalPotongan,
      gajiBersih,
      cntLembur,
      cntSnd,
      cntSd,
      cntIzin,
      cntAlfa,
      cntJam,
      byGaji,
      byLembur,
      tunjanganCash,
      totalJurnal,
      selisihJurnal,
      totalJamkesCombined,
      rataRataOmset,
      gajiPlusPotKasbon,
      pctGaji,
      pctLembur,
      pctTotal,
    };
  }, [computedRows, monthData.jurnalSettings]);

  const updateEmployee = (
    empId: string,
    patch: Partial<PimpinanPayrollEmployee>
  ) => {
    onUpdateMonthData(monthKey, (prev) => ({
      ...prev,
      employees: prev.employees.map((e) =>
        e.id === empId ? { ...e, ...patch } : e
      ),
    }));
  };

  const handleAddEmployee = () => {
    const newId = `emp_${Date.now()}`;
    const nextEmp: PimpinanPayrollEmployee = {
      id: newId,
      nama: 'KARYAWAN BARU',
      bagian: 'Operasional',
      tglMasuk: '',
      lepasTraining: '',
      masaKerja: '0 Tahun, 0 Bulan, 1 Hari',
      kontrakKe: 0,
      cntLembur: 0,
      cntSnd: 0,
      cntSd: 0,
      cntIzin: 0,
      cntAlfa: 0,
      cntTlt: 0,
      cntJam: 0,
      cntHari: 0,
      gajiPokok: 1800000,
      tunjPenyetaraan: 0,
      tunjLain: 0,
      tunjOps: 0,
      tunjIstri: 0,
      tunjAnak: 0,
      tunjMasaKerja: 0,
      tunjKslmtn: 0,
      tunjKasir: 0,
      tunjPulsa: 0,
      tunjKompMess: 0,
      tunjT4Tinggal: 0,
      tunjJamkes: 75000,
      lemburRp: 0,
      tglMerahRp: 0,
      isAutoZakat: false,
      potIsOverride: null,
      potJamkes: 75000,
      potHari: 0,
      potJam: 0,
      potTelat: 0,
      potSakit: 0,
      potIjin: 0,
      potAlfa: 0,
      potBon: 0,
      potHutang: 0,
      potBmt: 0,
      potBpjs: 0,
      saldoHutKry: 0,
      angsBmtKe: '',
      keteranganKontrak: '',
      naskotCount: 0,
    };
    onUpdateMonthData(monthKey, (prev) => ({
      ...prev,
      employees: [...prev.employees, nextEmp],
    }));
    setSearchTerm('');
    setExpandedEmpIds((prev) => ({ ...prev, [newId]: true }));
  };

  const handleDeleteEmployee = (empId: string) => {
    onUpdateMonthData(monthKey, (prev) => {
      const nextGrid = { ...prev.absensi.grid };
      delete nextGrid[empId];
      return {
        ...prev,
        employees: prev.employees.filter((e) => e.id !== empId),
        absensi: {
          ...prev.absensi,
          grid: nextGrid,
        },
      };
    });
    setConfirmDeleteEmpId(null);
  };

  const handleSyncCountsFromAbsensi = () => {
    onUpdateMonthData(monthKey, (prev) => {
      const lemburMap = new Map<string, number>();
      for (const row of prev.absensi.lemburRows) {
        const key = row.namaKaryawan.trim().toUpperCase();
        lemburMap.set(key, (lemburMap.get(key) ?? 0) + (row.durasiJam || 0));
      }

      const nextEmployees = prev.employees.map((emp) => {
        const empGrid = prev.absensi.grid[emp.id] ?? {};
        let snd = 0;
        let sd = 0;
        let izin = 0;
        let alfa = 0;
        for (const status of Object.values(empGrid)) {
          if (status === 'SND') snd += 1;
          else if (status === 'SD') sd += 1;
          else if (status === 'IZIN') izin += 1;
          else if (status === 'ALFA') alfa += 1;
        }
        const lemburHours =
          lemburMap.get(emp.nama.trim().toUpperCase()) ?? emp.cntLembur;
        return {
          ...emp,
          cntLembur: lemburHours,
          cntSnd: snd,
          cntSd: sd,
          cntIzin: izin,
          cntAlfa: alfa,
        };
      });

      return {
        ...prev,
        employees: nextEmployees,
      };
    });
    setSyncMessage(
      'Hitungan Lembur, SND, SD, Izin, dan Alfa berhasil disinkronkan dari Rekap Absen.'
    );
    window.setTimeout(() => setSyncMessage(null), 4000);
  };

  const handleToggleAbsenCell = (empId: string, day: number) => {
    onUpdateMonthData(monthKey, (prev) => {
      const empRow = { ...(prev.absensi.grid[empId] ?? {}) };
      const key = String(day);
      const current = empRow[key] ?? '';
      const nextStatus: AbsensiStatusCode =
        current === activeBrush ? '' : activeBrush;
      if (!nextStatus) {
        delete empRow[key];
      } else {
        empRow[key] = nextStatus;
      }

      let nextIzinSakitRows = prev.absensi.izinSakitRows;
      const emp = prev.employees.find((e) => e.id === empId);
      const empKey = emp?.nama.trim().toUpperCase() ?? '';
      if (emp && empKey) {
        const matchIdx = nextIzinSakitRows.findIndex(
          (r) =>
            r.namaKaryawan.trim().toUpperCase() === empKey &&
            parseLemburDay(r.tanggal, monthKey, prev.absensi.daysInMonth) === day
        );

        if (isIzinSakitStatus(nextStatus)) {
          const fields = izinSakitFieldsForStatus(nextStatus);
          if (matchIdx >= 0) {
            nextIzinSakitRows = nextIzinSakitRows.map((r, i) =>
              i === matchIdx ? { ...r, ...fields } : r
            );
          } else {
            nextIzinSakitRows = [
              ...nextIzinSakitRows,
              {
                id: `izs_auto_${empId}_${day}`,
                tanggal: formatAbsenDate(day, monthKey),
                namaKaryawan: emp.nama,
                ...fields,
                alasan: '',
              },
            ];
          }
        } else if (isIzinSakitStatus(current) && matchIdx >= 0) {
          nextIzinSakitRows = nextIzinSakitRows.filter(
            (r) =>
              !(
                r.namaKaryawan.trim().toUpperCase() === empKey &&
                parseLemburDay(r.tanggal, monthKey, prev.absensi.daysInMonth) === day
              )
          );
        }
      }

      return {
        ...prev,
        absensi: {
          ...prev.absensi,
          grid: {
            ...prev.absensi.grid,
            [empId]: empRow,
          },
          izinSakitRows: nextIzinSakitRows,
        },
      };
    });
  };

  const handleAutoApplyBmKlr = () => {
    const previewRes = autoApplyBmKlrToMonth(monthData, false);
    let appliedCount = 0;
    if (previewRes.changed) {
      for (const emp of previewRes.data.employees) {
        const prevRow = monthData.absensi.grid[emp.id] ?? {};
        const nextRow = previewRes.data.absensi.grid[emp.id] ?? {};
        for (let d = 1; d <= previewRes.data.absensi.daysInMonth; d++) {
          const k = String(d);
          if (
            prevRow[k] !== nextRow[k] &&
            (nextRow[k] === 'BM' || nextRow[k] === 'KLR')
          ) {
            appliedCount += 1;
          }
        }
      }
      onUpdateMonthData(monthKey, (prev) => autoApplyBmKlrToMonth(prev, false).data);
    }
    setSyncMessage(
      appliedCount > 0
        ? `${appliedCount} sel absen berhasil ditandai otomatis sebagai BM (Belum Masuk) / KLR (Keluar).`
        : 'Semua karyawan masuk pertengahan bulan (BM) dan keluar (KLR) pada periode ini sudah sesuai.'
    );
    window.setTimeout(() => setSyncMessage(null), 4000);
  };

  const handleAddLemburRow = () => {
    const newRow: PimpinanLemburRow = {
      id: `lbr_${Date.now()}`,
      tanggal: '',
      namaKaryawan: monthData.employees[0]?.nama ?? '',
      mulai: '16.00',
      selesai: '18.00',
      durasiJam: 2,
      alasan: '',
    };
    onUpdateMonthData(monthKey, (prev) => ({
      ...prev,
      absensi: {
        ...prev.absensi,
        lemburRows: [...prev.absensi.lemburRows, newRow],
      },
    }));
  };

  const handleUpdateLemburRow = (
    id: string,
    patch: Partial<PimpinanLemburRow>
  ) => {
    onUpdateMonthData(monthKey, (prev) => ({
      ...prev,
      absensi: {
        ...prev.absensi,
        lemburRows: prev.absensi.lemburRows.map((r) =>
          r.id === id ? { ...r, ...patch } : r
        ),
      },
    }));
  };

  const handleDeleteLemburRow = (id: string) => {
    onUpdateMonthData(monthKey, (prev) => ({
      ...prev,
      absensi: {
        ...prev.absensi,
        lemburRows: prev.absensi.lemburRows.filter((r) => r.id !== id),
      },
    }));
  };

  const handleAddIzinSakitRow = () => {
    const newRow: PimpinanIzinSakitRow = {
      id: `izs_${Date.now()}`,
      tanggal: '',
      namaKaryawan: monthData.employees[0]?.nama ?? '',
      sakit: 'SND',
      izin: '',
      alfa: '',
      alasan: '',
    };
    onUpdateMonthData(monthKey, (prev) => ({
      ...prev,
      absensi: {
        ...prev.absensi,
        izinSakitRows: [...prev.absensi.izinSakitRows, newRow],
      },
    }));
  };

  const handleUpdateIzinSakitRow = (
    id: string,
    patch: Partial<PimpinanIzinSakitRow>
  ) => {
    onUpdateMonthData(monthKey, (prev) => {
      const exists = prev.absensi.izinSakitRows.some((r) => r.id === id);
      let nextRows: PimpinanIzinSakitRow[];
      if (exists) {
        nextRows = prev.absensi.izinSakitRows.map((r) =>
          r.id === id ? { ...r, ...patch } : r
        );
      } else {
        const merged = mergeIzinSakitWithGrid(prev, monthKey);
        const found = merged.find((r) => r.id === id);
        if (!found) return prev;
        nextRows = [...prev.absensi.izinSakitRows, { ...found, ...patch }];
      }
      return {
        ...prev,
        absensi: {
          ...prev.absensi,
          izinSakitRows: nextRows,
        },
      };
    });
  };

  const handleDeleteIzinSakitRow = (id: string) => {
    onUpdateMonthData(monthKey, (prev) => {
      const merged = mergeIzinSakitWithGrid(prev, monthKey);
      const target = merged.find((r) => r.id === id);
      let nextGrid = prev.absensi.grid;

      if (target) {
        const empKey = target.namaKaryawan.trim().toUpperCase();
        const day = parseLemburDay(
          target.tanggal,
          monthKey,
          prev.absensi.daysInMonth
        );
        const emp = prev.employees.find(
          (e) => e.nama.trim().toUpperCase() === empKey
        );
        if (emp && day !== null) {
          const curStatus = prev.absensi.grid[emp.id]?.[String(day)] ?? '';
          if (isIzinSakitStatus(curStatus)) {
            const empRow = { ...(prev.absensi.grid[emp.id] ?? {}) };
            delete empRow[String(day)];
            nextGrid = {
              ...prev.absensi.grid,
              [emp.id]: empRow,
            };
          }
        }
      }

      return {
        ...prev,
        absensi: {
          ...prev.absensi,
          grid: nextGrid,
          izinSakitRows: prev.absensi.izinSakitRows.filter((r) => r.id !== id),
        },
      };
    });
  };

  const lemburTotalJam = useMemo(
    () =>
      monthData.absensi.lemburRows.reduce(
        (sum, r) => sum + (Number(r.durasiJam) || 0),
        0
      ),
    [monthData.absensi.lemburRows]
  );

  const displayIzinSakitRows = useMemo(
    () => mergeIzinSakitWithGrid(monthData, monthKey),
    [monthData, monthKey]
  );

  const izinSakitTotals = useMemo(() => {
    let sakit = 0;
    let izin = 0;
    let alfa = 0;
    for (const r of displayIzinSakitRows) {
      if (r.sakit.trim()) sakit += 1;
      if (r.izin.trim()) izin += 1;
      if (r.alfa.trim()) alfa += 1;
    }
    return { sakit, izin, alfa };
  }, [displayIzinSakitRows]);

  const { byEmpDay: lemburByEmpDay, totalByEmp: lemburTotalByEmp } = useMemo(
    () => buildLemburLookup(monthData.absensi, monthKey),
    [monthData.absensi, monthKey]
  );

  const employeeNameSuggestions = useMemo<EmployeeNameSuggestion[]>(() => {
    const map = new Map<string, EmployeeNameSuggestion>();
    const add = (rawName: string, rawBagian?: string) => {
      const nama = rawName.trim();
      if (!nama) return;
      const key = nama.toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          nama,
          bagian: rawBagian?.trim() || undefined,
        });
      }
    };

    for (const emp of monthData.employees) {
      add(emp.nama, emp.bagian);
    }
    for (const m of Object.values(allMonthsStore)) {
      for (const emp of m.employees) {
        add(emp.nama, emp.bagian);
      }
    }
    for (const row of monthData.absensi.lemburRows) {
      add(row.namaKaryawan);
    }

    return Array.from(map.values());
  }, [monthData.employees, allMonthsStore, monthData.absensi.lemburRows]);

  const slipRows = useMemo(() => {
    if (selectedSlipEmployeeId === 'all') return filteredRows;
    return filteredRows.filter((r) => r.emp.id === selectedSlipEmployeeId);
  }, [filteredRows, selectedSlipEmployeeId]);

  const activeAbsenRow = useMemo(() => {
    const source = filteredRows.length > 0 ? filteredRows : computedRows;
    if (source.length === 0) return null;
    return source.find((r) => r.emp.id === selectedAbsenEmpId) ?? source[0];
  }, [filteredRows, computedRows, selectedAbsenEmpId]);

  const activeAbsenSource = filteredRows.length > 0 ? filteredRows : computedRows;
  const activeAbsenIdx = activeAbsenRow
    ? activeAbsenSource.findIndex((r) => r.emp.id === activeAbsenRow.emp.id)
    : -1;

  const toggleExpandEmp = (empId: string) => {
    setExpandedEmpIds((prev) => ({ ...prev, [empId]: !prev[empId] }));
  };

  return (
    <div className="w-full min-w-0 max-w-full space-y-4 sm:space-y-5">
      {/* Executive Header Bar */}
      <section className="no-print bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl px-3.5 py-3.5 sm:px-5 sm:py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 sm:gap-4 min-w-0">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-amber-100/80 border border-amber-300/80 flex items-center justify-center shrink-0">
            <Crown className="w-4 h-4 sm:w-5 sm:h-5 text-amber-800" />
          </div>
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] sm:text-xs text-slate-600">
              <span className="font-semibold text-amber-800">
                Akses Eksklusif Pimpinan
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums font-medium">
                {monthData.employees.length} karyawan
              </span>
              <span aria-hidden="true">·</span>
              <span>{monthData.slipMeta.cabang}</span>
            </div>
            <h2 className="text-base sm:text-xl font-bold tracking-tight text-slate-900 leading-snug">
              Penggajian, Slip Gaji &amp; Absensi —{' '}
              {formatMonthLabel(monthKey)}
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
          <div className="flex items-center gap-2 bg-white border border-slate-300 rounded-lg px-3 min-h-[42px] sm:min-h-[38px] flex-1 sm:flex-initial min-w-[140px]">
            <Calendar className="w-4 h-4 text-slate-500 shrink-0" />
            <select
              aria-label="Pilih bulan penggajian"
              value={monthKey}
              onChange={(e) => onChangeMonth(e.target.value)}
              className="w-full bg-transparent text-xs font-semibold text-slate-800 outline-none cursor-pointer"
            >
              {availableMonthKeys.map((mk) => (
                <option key={mk} value={mk}>
                  {formatMonthLabel(mk)}
                </option>
              ))}
            </select>
          </div>

          {showNewMonthForm ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (/^\d{4}-\d{2}$/.test(newMonthInput)) {
                  onCreateMonth(newMonthInput);
                  setShowNewMonthForm(false);
                  setNewMonthInput('');
                }
              }}
              className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto"
            >
              <input
                type="month"
                required
                value={newMonthInput}
                onChange={(e) => setNewMonthInput(e.target.value)}
                className="flex-1 sm:flex-initial min-h-[42px] sm:min-h-[38px] px-2.5 text-xs bg-white border border-slate-300 rounded-lg outline-none focus:border-teal-600"
              />
              <button
                type="submit"
                className="min-h-[42px] sm:min-h-[38px] px-3 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg whitespace-nowrap"
              >
                Buat
              </button>
              <button
                type="button"
                onClick={() => setShowNewMonthForm(false)}
                className="min-h-[42px] sm:min-h-[38px] px-2.5 text-xs text-slate-600 bg-white border border-slate-300 rounded-lg"
              >
                Batal
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setShowNewMonthForm(true)}
              className="inline-flex items-center justify-center gap-1.5 min-h-[42px] sm:min-h-[38px] px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Bulan Baru</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center justify-center gap-1.5 min-h-[42px] sm:min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 flex-1 sm:flex-initial"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>
              {subTab === 'slip' ? 'Cetak Slip Gaji' : 'Cetak Laporan'}
            </span>
          </button>
        </div>
      </section>

      {/* Executive KPI Strip */}
      <section className="no-print grid grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-4">
        <div className="bg-white border border-slate-300/80 border-t-2 border-t-emerald-600 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-3 sm:p-4 min-w-0">
          <div className="text-[11px] sm:text-xs font-semibold text-slate-600 truncate">
            Total Gaji Bersih
          </div>
          <div className="mt-1 sm:mt-1.5 font-mono text-[15px] sm:text-xl font-bold text-emerald-800 tabular-nums break-words">
            {formatRupiah(summary.gajiBersih)}
          </div>
          <div className="mt-1 text-[10px] sm:text-[11px] text-slate-500 tabular-nums truncate">
            Pokok {formatRupiah(summary.gajiPokok)}
          </div>
        </div>

        <div className="bg-white border border-slate-300/80 border-t-2 border-t-teal-600 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-3 sm:p-4 min-w-0">
          <div className="text-[11px] sm:text-xs font-semibold text-slate-600 truncate">
            Total Gaji Kotor
          </div>
          <div className="mt-1 sm:mt-1.5 font-mono text-[15px] sm:text-xl font-bold text-teal-700 tabular-nums break-words">
            {formatRupiah(summary.gajiKotor)}
          </div>
          <div className="mt-1 text-[10px] sm:text-[11px] text-slate-500 tabular-nums truncate">
            Lembur {formatRupiah(summary.lemburRp)}
          </div>
        </div>

        <div className="bg-white border border-slate-300/80 border-t-2 border-t-amber-500 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-3 sm:p-4 min-w-0">
          <div className="text-[11px] sm:text-xs font-semibold text-slate-600 truncate">
            Potongan &amp; Infak
          </div>
          <div className="mt-1 sm:mt-1.5 font-mono text-[15px] sm:text-xl font-bold text-amber-700 tabular-nums break-words">
            {formatRupiah(summary.totalPotongan)}
          </div>
          <div className="mt-1 text-[10px] sm:text-[11px] text-slate-500 tabular-nums truncate">
            Bon {formatRupiah(summary.potBon)} · IS {formatRupiah(summary.isPotongan)}
          </div>
        </div>

        <div className="bg-white border border-slate-300/80 border-t-2 border-t-indigo-600 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-3 sm:p-4 min-w-0">
          <div className="text-[11px] sm:text-xs font-semibold text-slate-600 truncate">
            Rasio Gaji vs Omset
          </div>
          <div className="mt-1 sm:mt-1.5 font-mono text-[15px] sm:text-xl font-bold text-indigo-700 tabular-nums">
            {monthData.jurnalSettings.asumsiOmset > 0
              ? `${summary.pctTotal.toFixed(1).replace('.', ',')}%`
              : 'Belum diisi'}
          </div>
          <div className="mt-1 text-[10px] sm:text-[11px] text-slate-500 tabular-nums truncate">
            Lembur {lemburTotalJam} jam · Izin/Skt{' '}
            {izinSakitTotals.sakit + izinSakitTotals.izin}
          </div>
        </div>
      </section>

      {/* Segmented Sub-Tab Bar + Search */}
      <div className="no-print bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-2.5 sm:p-3 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2.5 sm:gap-3 min-w-0">
        <div className="grid grid-cols-2 sm:grid-cols-5 md:inline-flex items-center gap-1 p-1 bg-slate-200/80 rounded-lg w-full md:w-auto min-w-0">
          <button
            type="button"
            onClick={() => setSubTab('ringkasan')}
            className={`inline-flex items-center justify-center gap-1.5 min-h-[42px] md:min-h-[36px] px-2 md:px-3.5 py-1.5 text-[11px] md:text-xs font-semibold rounded-md transition-colors min-w-0 ${
              subTab === 'ringkasan'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5 shrink-0" />
            <span className="md:hidden truncate">Ringkasan</span>
            <span className="hidden md:inline whitespace-nowrap">
              Ringkasan SDM &amp; Gaji
            </span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('draft')}
            className={`inline-flex items-center justify-center gap-1.5 min-h-[42px] md:min-h-[36px] px-2 md:px-3.5 py-1.5 text-[11px] md:text-xs font-semibold rounded-md transition-colors min-w-0 ${
              subTab === 'draft'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
            <span className="md:hidden truncate">Draft Gaji</span>
            <span className="hidden md:inline whitespace-nowrap">
              Draft Gaji Karyawan
            </span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('slip')}
            className={`inline-flex items-center justify-center gap-1.5 min-h-[42px] md:min-h-[36px] px-2 md:px-3.5 py-1.5 text-[11px] md:text-xs font-semibold rounded-md transition-colors min-w-0 ${
              subTab === 'slip'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Printer className="w-3.5 h-3.5 shrink-0" />
            <span className="md:hidden truncate">Slip Gaji</span>
            <span className="hidden md:inline whitespace-nowrap">
              Slip Gaji Karyawan
            </span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('absen')}
            className={`inline-flex items-center justify-center gap-1.5 min-h-[42px] md:min-h-[36px] px-2 md:px-3.5 py-1.5 text-[11px] md:text-xs font-semibold rounded-md transition-colors min-w-0 ${
              subTab === 'absen'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <CalendarCheck className="w-3.5 h-3.5 shrink-0" />
            <span className="md:hidden truncate">Absensi</span>
            <span className="hidden md:inline whitespace-nowrap">
              Rekap Absen
            </span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('jadwal_sif')}
            className={`col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 min-h-[42px] md:min-h-[36px] px-2 md:px-3.5 py-1.5 text-[11px] md:text-xs font-semibold rounded-md transition-colors min-w-0 ${
              subTab === 'jadwal_sif'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <CalendarRange className="w-3.5 h-3.5 shrink-0" />
            <span className="md:hidden truncate">Jadwal Sif</span>
            <span className="hidden md:inline whitespace-nowrap">
              Jadwal Sif
            </span>
          </button>
        </div>

        <div className="relative flex-1 md:max-w-sm min-w-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Cari nama karyawan atau bagian..."
            className="w-full min-h-[42px] sm:min-h-[38px] pl-9 pr-3 py-1.5 text-sm sm:text-xs bg-white border border-slate-300 rounded-lg focus:border-teal-600 outline-none"
          />
        </div>
      </div>

      {syncMessage && (
        <div
          role="status"
          className="no-print px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800"
        >
          {syncMessage}
        </div>
      )}

      {/* SUB-TAB 0: RINGKASAN EKSEKUTIF */}
      {subTab === 'ringkasan' && (
        <PimpinanRingkasanPanel
          allMonthsStore={allMonthsStore}
          selectedMonthKey={monthKey}
          onSelectMonth={onChangeMonth}
          searchTerm={searchTerm}
          onResetSearch={() => setSearchTerm('')}
        />
      )}

      {/* SUB-TAB 1: DRAFT GAJI KARYAWAN */}
      {subTab === 'draft' && (
        <div className="space-y-4 sm:space-y-5 min-w-0">
          <div className="no-print flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5 sm:gap-3">
            {/* Mobile view switcher */}
            <div className="md:hidden grid grid-cols-2 gap-1 p-1 bg-slate-200/80 rounded-lg w-full">
              <button
                type="button"
                onClick={() => setMobileDraftView('cards')}
                className={`inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                  mobileDraftView === 'cards'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <LayoutList className="w-3.5 h-3.5" />
                <span>Daftar Kartu</span>
              </button>
              <button
                type="button"
                onClick={() => setMobileDraftView('table')}
                className={`inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                  mobileDraftView === 'table'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Table2 className="w-3.5 h-3.5" />
                <span>Tabel Lengkap</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <div
                className={`${
                  mobileDraftView === 'table' ? 'grid grid-cols-2 w-full sm:w-auto sm:flex' : 'hidden md:flex'
                } items-center gap-1 p-1 bg-slate-200/80 rounded-lg`}
              >
                <button
                  type="button"
                  onClick={() => setTableDensity('full')}
                  className={`min-h-[38px] sm:min-h-0 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    tableDensity === 'full'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Semua Kolom
                </button>
                <button
                  type="button"
                  onClick={() => setTableDensity('compact')}
                  className={`min-h-[38px] sm:min-h-0 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    tableDensity === 'compact'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Ringkas
                </button>
              </div>
              <button
                type="button"
                onClick={handleSyncCountsFromAbsensi}
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 min-h-[42px] sm:min-h-[36px] px-3 py-1.5 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-300 hover:bg-teal-100 rounded-lg transition-colors whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                <span>Sinkron Absen</span>
              </button>
              <button
                type="button"
                onClick={handleAddEmployee}
                className="sm:hidden flex-1 inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3.5 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap"
              >
                <UserPlus className="w-3.5 h-3.5 shrink-0" />
                <span>Tambah</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleAddEmployee}
              className="hidden sm:inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Tambah Karyawan</span>
            </button>
          </div>

          <div className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl overflow-hidden min-w-0">
            <div className="px-3.5 py-3 sm:px-4 bg-[#1e293b] text-white flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                  DRAFT GAJI KARYAWAN — PENYETAN 234 {monthData.slipMeta.cabang}
                </h3>
                <p className="text-[11px] text-slate-300 mt-0.5">
                  <span className="md:hidden">
                    Ketuk nama karyawan untuk melihat atau mengubah rincian gaji. Perubahan tersimpan otomatis.
                  </span>
                  <span className="hidden md:inline">
                    Klik nominal atau kolom teks untuk mengubah langsung. Perubahan tersimpan otomatis ke database khusus Pimpinan.
                  </span>
                </p>
              </div>
              <span className="font-mono text-xs font-semibold text-teal-300 tabular-nums shrink-0">
                {filteredRows.length} karyawan
              </span>
            </div>

            {/* Mobile Card/Accordion View */}
            {mobileDraftView === 'cards' && (
              <div className="md:hidden divide-y divide-slate-200/80">
                {filteredRows.map(({ index, emp, calc }) => {
                  const isExpanded = Boolean(expandedEmpIds[emp.id]);
                  const isResign =
                    emp.masaKerja.trim().toUpperCase() === 'RESIGN';
                  return (
                    <div
                      key={emp.id}
                      className={
                        isResign
                          ? 'bg-amber-50/70'
                          : 'odd:bg-white even:bg-slate-50/75'
                      }
                    >
                      <button
                        type="button"
                        onClick={() => toggleExpandEmp(emp.id)}
                        aria-expanded={isExpanded}
                        className="w-full px-3.5 py-3 text-left flex items-start justify-between gap-3 active:bg-slate-50 transition-colors"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-bold text-slate-900 truncate">
                            {index}. {emp.nama}
                          </div>
                          <div className="mt-0.5 text-xs text-slate-500 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                            <span className="truncate">{emp.bagian}</span>
                            <span aria-hidden="true">·</span>
                            <span
                              className={
                                isResign
                                  ? 'font-bold text-red-700'
                                  : 'text-slate-500'
                              }
                            >
                              {emp.masaKerja || '-'}
                            </span>
                          </div>
                        </div>

                        <div className="shrink-0 flex items-center gap-2 text-right">
                          <div>
                            <div className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
                              Gaji Bersih
                            </div>
                            <div className="font-mono text-sm font-bold text-emerald-800 tabular-nums">
                              {formatRupiah(calc.gajiBersih)}
                            </div>
                          </div>
                          {isExpanded ? (
                            <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                          )}
                        </div>
                      </button>

                      {/* Quick 3-metric strip */}
                      <div className="px-3.5 pb-3 grid grid-cols-3 gap-2 text-[11px]">
                        <div className="min-w-0">
                          <div className="text-slate-400 truncate">Pokok</div>
                          <div className="font-mono font-semibold text-slate-800 tabular-nums truncate">
                            {fmtNum(emp.gajiPokok)}
                          </div>
                        </div>
                        <div className="min-w-0">
                          <div className="text-slate-400 truncate">Gaji Kotor</div>
                          <div className="font-mono font-semibold text-teal-800 tabular-nums truncate">
                            {fmtNum(calc.gajiKotor)}
                          </div>
                        </div>
                        <div className="min-w-0 text-right">
                          <div className="text-slate-400 truncate">Potongan</div>
                          <div className="font-mono font-semibold text-amber-800 tabular-nums truncate">
                            {fmtNum(calc.totalPotongan)}
                          </div>
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="border-t border-slate-200 bg-slate-50/70 px-3.5 py-3.5 space-y-4">
                          {/* Identitas */}
                          <div className="space-y-2.5">
                            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                              Identitas &amp; Status Kerja
                            </div>
                            <div className="grid grid-cols-2 gap-2.5">
                              <MobileTextField
                                label="Nama Karyawan"
                                value={emp.nama}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { nama: v })
                                }
                                className="col-span-2"
                                inputClassName="font-semibold"
                              />
                              <MobileTextField
                                label="Bagian"
                                value={emp.bagian}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { bagian: v })
                                }
                              />
                              <MobileTextField
                                label="Masa Kerja / Status"
                                value={emp.masaKerja}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { masaKerja: v })
                                }
                                inputClassName={
                                  isResign ? 'font-bold text-red-700' : ''
                                }
                              />
                              <MobileTextField
                                label="Tgl Masuk"
                                value={emp.tglMasuk}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { tglMasuk: v })
                                }
                              />
                              <MobileTextField
                                label="Lepas Training"
                                value={emp.lepasTraining}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { lepasTraining: v })
                                }
                              />
                              <MobileNumField
                                label="Kontrak Ke"
                                value={emp.kontrakKe}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { kontrakKe: v })
                                }
                              />
                              <MobileTextField
                                label="Angsuran BMT Ke"
                                value={emp.angsBmtKe}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { angsBmtKe: v })
                                }
                              />
                              <MobileTextField
                                label="Keterangan Kontrak"
                                value={emp.keteranganKontrak}
                                onChange={(v) =>
                                  updateEmployee(emp.id, {
                                    keteranganKontrak: v,
                                  })
                                }
                                className="col-span-2"
                              />
                            </div>
                          </div>

                          {/* Hitungan Absen & Lembur */}
                          <div className="border-t border-slate-200 pt-3 space-y-2.5">
                            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                              Hitungan Absensi &amp; Lembur
                            </div>
                            <div className="grid grid-cols-3 gap-2">
                              <MobileNumField
                                label="Lembur (Jam)"
                                value={emp.cntLembur}
                                allowDecimal
                                onChange={(v) =>
                                  updateEmployee(emp.id, { cntLembur: v })
                                }
                              />
                              <MobileNumField
                                label="SND"
                                value={emp.cntSnd}
                                allowDecimal
                                onChange={(v) =>
                                  updateEmployee(emp.id, { cntSnd: v })
                                }
                              />
                              <MobileNumField
                                label="SD"
                                value={emp.cntSd}
                                allowDecimal
                                onChange={(v) =>
                                  updateEmployee(emp.id, { cntSd: v })
                                }
                              />
                              <MobileNumField
                                label="Izin"
                                value={emp.cntIzin}
                                allowDecimal
                                onChange={(v) =>
                                  updateEmployee(emp.id, { cntIzin: v })
                                }
                              />
                              <MobileNumField
                                label="Alfa"
                                value={emp.cntAlfa}
                                allowDecimal
                                onChange={(v) =>
                                  updateEmployee(emp.id, { cntAlfa: v })
                                }
                              />
                              <MobileNumField
                                label="Jam Pot."
                                value={emp.cntJam}
                                allowDecimal
                                onChange={(v) =>
                                  updateEmployee(emp.id, { cntJam: v })
                                }
                              />
                            </div>
                          </div>

                          {/* Penghasilan & Tunjangan */}
                          <div className="border-t border-slate-200 pt-3 space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                                Penghasilan &amp; Tunjangan
                              </span>
                              <span className="font-mono text-xs font-bold text-teal-800 tabular-nums">
                                Kotor: {formatRupiah(calc.gajiKotor)}
                              </span>
                            </div>
                            <div className="grid grid-cols-2 gap-2.5">
                              <MobileNumField
                                label="Gaji Pokok"
                                value={emp.gajiPokok}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { gajiPokok: v })
                                }
                              />
                              <MobileNumField
                                label="Lembur (Rp)"
                                value={emp.lemburRp}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { lemburRp: v })
                                }
                              />
                              <MobileNumField
                                label="Tgl Merah (Rp)"
                                value={emp.tglMerahRp}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { tglMerahRp: v })
                                }
                              />
                              <MobileNumField
                                label="Tunj. Penyetaraan"
                                value={emp.tunjPenyetaraan}
                                onChange={(v) =>
                                  updateEmployee(emp.id, {
                                    tunjPenyetaraan: v,
                                  })
                                }
                              />
                              <MobileNumField
                                label="Tunj. Lain"
                                value={emp.tunjLain}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { tunjLain: v })
                                }
                              />
                              <MobileNumField
                                label="Tunj. Ops"
                                value={emp.tunjOps}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { tunjOps: v })
                                }
                              />
                              <MobileNumField
                                label="Tunj. Istri"
                                value={emp.tunjIstri}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { tunjIstri: v })
                                }
                              />
                              <MobileNumField
                                label="Tunj. Anak"
                                value={emp.tunjAnak}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { tunjAnak: v })
                                }
                              />
                              <MobileNumField
                                label="Tunj. Masa Kerja"
                                value={emp.tunjMasaKerja}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { tunjMasaKerja: v })
                                }
                              />
                              <MobileNumField
                                label="Tunj. Keselamatan"
                                value={emp.tunjKslmtn}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { tunjKslmtn: v })
                                }
                              />
                              <MobileNumField
                                label="Tunj. Kasir"
                                value={emp.tunjKasir}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { tunjKasir: v })
                                }
                              />
                              <MobileNumField
                                label="Tunj. Pulsa"
                                value={emp.tunjPulsa}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { tunjPulsa: v })
                                }
                              />
                              <MobileNumField
                                label="Tunj. Komp Mess"
                                value={emp.tunjKompMess}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { tunjKompMess: v })
                                }
                              />
                              <MobileNumField
                                label="Tunj. T4 Tinggal"
                                value={emp.tunjT4Tinggal}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { tunjT4Tinggal: v })
                                }
                              />
                              <MobileNumField
                                label="Tunj. Jamkes"
                                value={emp.tunjJamkes}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { tunjJamkes: v })
                                }
                              />
                            </div>
                          </div>

                          {/* Potongan */}
                          <div className="border-t border-slate-200 pt-3 space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                                Potongan &amp; Saldo
                              </span>
                              <span className="font-mono text-xs font-bold text-amber-800 tabular-nums">
                                Pot: {formatRupiah(calc.totalPotongan)}
                              </span>
                            </div>
                            <div className="grid grid-cols-2 gap-2.5">
                              <MobileNumField
                                label="Infak / IS (2,5%)"
                                value={calc.isPotongan}
                                onChange={(v) =>
                                  updateEmployee(emp.id, {
                                    potIsOverride: v,
                                    isAutoZakat: v > 0,
                                  })
                                }
                              />
                              <MobileNumField
                                label="Pot. Jamkes"
                                value={emp.potJamkes}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { potJamkes: v })
                                }
                              />
                              <MobileNumField
                                label="Pot. Hari"
                                value={emp.potHari}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { potHari: v })
                                }
                              />
                              <MobileNumField
                                label="Pot. Jam"
                                value={emp.potJam}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { potJam: v })
                                }
                              />
                              <MobileNumField
                                label="Pot. Telat"
                                value={emp.potTelat}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { potTelat: v })
                                }
                              />
                              <MobileNumField
                                label="Pot. Sakit"
                                value={emp.potSakit}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { potSakit: v })
                                }
                              />
                              <MobileNumField
                                label="Pot. Ijin"
                                value={emp.potIjin}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { potIjin: v })
                                }
                              />
                              <MobileNumField
                                label="Pot. Alfa"
                                value={emp.potAlfa}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { potAlfa: v })
                                }
                              />
                              <MobileNumField
                                label="Pot. Bon"
                                value={emp.potBon}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { potBon: v })
                                }
                              />
                              <MobileNumField
                                label="Pot. Hutang"
                                value={emp.potHutang}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { potHutang: v })
                                }
                              />
                              <MobileNumField
                                label="Pot. BMT"
                                value={emp.potBmt}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { potBmt: v })
                                }
                              />
                              <MobileNumField
                                label="Pot. BPJS"
                                value={emp.potBpjs}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { potBpjs: v })
                                }
                              />
                              <MobileNumField
                                label="Saldo Hutang Kry"
                                value={emp.saldoHutKry}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { saldoHutKry: v })
                                }
                              />
                            </div>
                          </div>

                          {/* Delete / Collapse Footer */}
                          <div className="border-t border-slate-200 pt-3 flex items-center justify-between gap-2">
                            {confirmDeleteEmpId === emp.id ? (
                              <div className="flex items-center gap-2 w-full">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteEmployee(emp.id)}
                                  className="flex-1 min-h-[42px] px-3 rounded-lg bg-red-600 text-white text-xs font-semibold"
                                >
                                  Konfirmasi Hapus
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteEmpId(null)}
                                  className="min-h-[42px] px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700"
                                >
                                  Batal
                                </button>
                              </div>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteEmpId(emp.id)}
                                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-lg text-xs font-semibold text-red-700 bg-red-50 border border-red-200"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Hapus Karyawan</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => toggleExpandEmp(emp.id)}
                                  className="inline-flex items-center gap-1 min-h-[40px] px-3 rounded-lg text-xs font-semibold text-slate-700 bg-white border border-slate-200"
                                >
                                  <span>Tutup</span>
                                  <ChevronUp className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Mobile Total Footer */}
                <div className="bg-slate-100 px-3.5 py-3 border-t-2 border-slate-300 space-y-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-800">
                    TOTAL ({computedRows.length} Karyawan)
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div>
                      <div className="text-[11px] text-slate-500">Gaji Pokok</div>
                      <div className="font-mono font-semibold text-slate-900 tabular-nums">
                        {formatRupiah(summary.gajiPokok)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500">Gaji Kotor</div>
                      <div className="font-mono font-semibold text-teal-800 tabular-nums">
                        {formatRupiah(summary.gajiKotor)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500">
                        Total Potongan
                      </div>
                      <div className="font-mono font-semibold text-amber-800 tabular-nums">
                        {formatRupiah(summary.totalPotongan)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500">
                        Total Gaji Bersih
                      </div>
                      <div className="font-mono font-bold text-emerald-800 tabular-nums">
                        {formatRupiah(summary.gajiBersih)}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div
              className={`${
                mobileDraftView === 'table' ? 'block' : 'hidden md:block'
              } w-full max-w-full overflow-x-auto`}
            >
              <table className="w-full border-collapse text-[11px]">
                <thead>
                  <tr className="bg-[#1e293b] text-white font-bold uppercase tracking-tight border-b border-slate-700">
                    <th className="md:sticky md:left-0 z-20 bg-[#1e293b] px-2 py-2 text-center border-r border-slate-700 min-w-[36px]">
                      NO
                    </th>
                    <th className="md:sticky md:left-[36px] z-20 bg-[#1e293b] px-2.5 py-2 text-left border-r border-slate-700 min-w-[160px] md:min-w-[200px]">
                      NAMA KARYAWAN
                    </th>
                    <th className="px-2.5 py-2 text-left border-r border-slate-700 min-w-[130px]">
                      BAGIAN
                    </th>
                    {tableDensity === 'full' && (
                      <>
                        <th className="px-2 py-2 text-center border-r border-slate-700 min-w-[92px]">
                          TGL MASUK
                        </th>
                        <th className="px-2 py-2 text-center border-r border-slate-700 min-w-[115px]">
                          LEPAS TRAINING
                        </th>
                        <th className="px-2 py-2 text-left border-r border-slate-700 min-w-[155px]">
                          MASA KERJA
                        </th>
                        <th className="px-2 py-2 text-center border-r border-slate-700 min-w-[68px]">
                          KONTRAK
                        </th>
                        <th className="px-1.5 py-2 text-center border-r border-slate-700">
                          LBR
                        </th>
                        <th className="px-1.5 py-2 text-center border-r border-slate-700">
                          SND
                        </th>
                        <th className="px-1.5 py-2 text-center border-r border-slate-700">
                          SD
                        </th>
                        <th className="px-1.5 py-2 text-center border-r border-slate-700">
                          I
                        </th>
                        <th className="px-1.5 py-2 text-center border-r border-slate-700">
                          A
                        </th>
                        <th className="px-1.5 py-2 text-center border-r border-slate-700">
                          JAM
                        </th>
                      </>
                    )}
                    <th className="px-2 py-2 text-right border-r border-slate-700 min-w-[95px]">
                      GAJI POKOK
                    </th>
                    {tableDensity === 'full' ? (
                      <>
                        <th className="px-2 py-2 text-right border-r border-slate-700">
                          PENYETARAAN
                        </th>
                        <th className="px-2 py-2 text-right border-r border-slate-700">
                          LAIN
                        </th>
                        <th className="px-2 py-2 text-right border-r border-slate-700">
                          OPS
                        </th>
                        <th className="px-2 py-2 text-right border-r border-slate-700">
                          ISTRI
                        </th>
                        <th className="px-2 py-2 text-right border-r border-slate-700">
                          ANAK
                        </th>
                        <th className="px-2 py-2 text-right border-r border-slate-700">
                          MASA KERJA
                        </th>
                        <th className="px-2 py-2 text-right border-r border-slate-700">
                          KSLMTN
                        </th>
                        <th className="px-2 py-2 text-right border-r border-slate-700">
                          KASIR
                        </th>
                        <th className="px-2 py-2 text-right border-r border-slate-700">
                          PULSA
                        </th>
                        <th className="px-2 py-2 text-right border-r border-slate-700">
                          KOMP MESS
                        </th>
                        <th className="px-2 py-2 text-right border-r border-slate-700">
                          T4 TNGGAL
                        </th>
                        <th className="px-2 py-2 text-right border-r border-slate-700">
                          JAMKES
                        </th>
                      </>
                    ) : (
                      <th className="px-2 py-2 text-right border-r border-slate-700 min-w-[100px]">
                        TOTAL TUNJ.
                      </th>
                    )}
                    <th className="px-2 py-2 text-right border-r border-slate-700">
                      LEMBUR
                    </th>
                    {tableDensity === 'full' && (
                      <th className="px-2 py-2 text-right border-r border-slate-700">
                        TGL MERAH
                      </th>
                    )}
                    <th className="px-2 py-2 text-right border-r border-slate-700 bg-emerald-900 text-emerald-100 min-w-[98px]">
                      GAJI KOTOR
                    </th>
                    {tableDensity === 'full' ? (
                      <>
                        <th className="px-2 py-2 text-right border-r border-slate-700">
                          IS (2,5%)
                        </th>
                        <th className="px-2 py-2 text-right border-r border-slate-700">
                          JAMKES
                        </th>
                        <th className="px-2 py-2 text-right border-r border-slate-700">
                          POT HARI
                        </th>
                        <th className="px-2 py-2 text-right border-r border-slate-700">
                          POT JAM
                        </th>
                        <th className="px-2 py-2 text-right border-r border-slate-700">
                          TELAT
                        </th>
                        <th className="px-2 py-2 text-right border-r border-slate-700">
                          SAKIT
                        </th>
                        <th className="px-2 py-2 text-right border-r border-slate-700">
                          IJIN
                        </th>
                        <th className="px-2 py-2 text-right border-r border-slate-700">
                          ALFA
                        </th>
                        <th className="px-2 py-2 text-right border-r border-slate-700">
                          BON
                        </th>
                        <th className="px-2 py-2 text-right border-r border-slate-700">
                          HUTANG
                        </th>
                        <th className="px-2 py-2 text-right border-r border-slate-700">
                          BMT
                        </th>
                        <th className="px-2 py-2 text-right border-r border-slate-700">
                          BPJS
                        </th>
                      </>
                    ) : (
                      <>
                        <th className="px-2 py-2 text-right border-r border-slate-700">
                          IS (2,5%)
                        </th>
                        <th className="px-2 py-2 text-right border-r border-slate-700">
                          BON
                        </th>
                      </>
                    )}
                    <th className="px-2 py-2 text-right border-r border-slate-700 bg-amber-900 text-amber-100 min-w-[95px]">
                      TOTAL POT
                    </th>
                    <th className="px-2 py-2 text-right border-r border-slate-700 bg-emerald-900 text-emerald-100 min-w-[104px]">
                      GAJI BERSIH
                    </th>
                    {tableDensity === 'full' && (
                      <>
                        <th className="px-2 py-2 text-right border-r border-slate-700">
                          SALDO HUT
                        </th>
                        <th className="px-2 py-2 text-center border-r border-slate-700">
                          ANGS BMT
                        </th>
                        <th className="px-2 py-2 text-left border-r border-slate-700 min-w-[125px]">
                          KETERANGAN
                        </th>
                      </>
                    )}
                    <th className="no-print px-2 py-2 text-center">AKSI</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80">
                  {filteredRows.map(({ index, emp, calc }) => {
                    const isResign =
                      emp.masaKerja.trim().toUpperCase() === 'RESIGN';
                    const stickyCellBg = isResign
                      ? 'bg-amber-50 group-hover:bg-amber-100/80'
                      : 'bg-white group-even:bg-slate-50 group-hover:bg-teal-50';
                    return (
                      <tr
                        key={emp.id}
                        className={`group transition-colors ${
                          isResign
                            ? 'bg-amber-50/70 hover:bg-amber-100/60'
                            : 'odd:bg-white even:bg-slate-50/85 hover:bg-teal-50/50'
                        }`}
                      >
                        <td
                          className={`md:sticky md:left-0 z-10 ${stickyCellBg} px-2 py-1 text-center font-mono text-slate-600 border-r border-slate-200 tabular-nums transition-colors`}
                        >
                          {index}
                        </td>
                        <td
                          className={`md:sticky md:left-[36px] z-10 ${stickyCellBg} px-1.5 py-1 border-r border-slate-200 transition-colors`}
                        >
                          <input
                            type="text"
                            value={emp.nama}
                            onChange={(e) =>
                              updateEmployee(emp.id, { nama: e.target.value })
                            }
                            className="w-full px-1.5 py-1 font-semibold text-slate-900 bg-transparent rounded border border-transparent hover:border-slate-300 focus:border-teal-600 focus:bg-white outline-none"
                          />
                        </td>
                        <td className="px-1.5 py-1 border-r border-slate-200">
                          <input
                            type="text"
                            value={emp.bagian}
                            onChange={(e) =>
                              updateEmployee(emp.id, { bagian: e.target.value })
                            }
                            className="w-full px-1.5 py-1 text-slate-700 bg-transparent rounded border border-transparent hover:border-slate-300 focus:border-teal-600 focus:bg-white outline-none"
                          />
                        </td>

                        {tableDensity === 'full' && (
                          <>
                            <td className="px-1 py-1 border-r border-slate-200">
                              <input
                                type="text"
                                value={emp.tglMasuk}
                                onChange={(e) =>
                                  updateEmployee(emp.id, {
                                    tglMasuk: e.target.value,
                                  })
                                }
                                className="w-full px-1 py-1 text-center font-mono text-slate-700 bg-transparent rounded border border-transparent hover:border-slate-300 focus:border-teal-600 focus:bg-white outline-none"
                              />
                            </td>
                            <td className="px-1 py-1 border-r border-slate-200">
                              <input
                                type="text"
                                value={emp.lepasTraining}
                                onChange={(e) =>
                                  updateEmployee(emp.id, {
                                    lepasTraining: e.target.value,
                                  })
                                }
                                className="w-full px-1 py-1 text-center text-slate-700 bg-transparent rounded border border-transparent hover:border-slate-300 focus:border-teal-600 focus:bg-white outline-none"
                              />
                            </td>
                            <td className="px-1 py-1 border-r border-slate-200">
                              <input
                                type="text"
                                value={emp.masaKerja}
                                onChange={(e) =>
                                  updateEmployee(emp.id, {
                                    masaKerja: e.target.value,
                                  })
                                }
                                className={`w-full px-1.5 py-1 bg-transparent rounded border border-transparent hover:border-slate-300 focus:border-teal-600 focus:bg-white outline-none ${
                                  isResign
                                    ? 'font-bold text-red-700'
                                    : 'text-slate-700'
                                }`}
                              />
                            </td>
                            <td className="px-1 py-1 border-r border-slate-200">
                              <NumCell
                                value={emp.kontrakKe}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { kontrakKe: v })
                                }
                                className="min-w-[46px] text-center"
                                placeholder="0"
                              />
                            </td>
                            <td className="px-1 py-1 border-r border-slate-200 text-red-600">
                              <NumCell
                                value={emp.cntLembur}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { cntLembur: v })
                                }
                                className="min-w-[40px] text-center text-red-600 font-semibold"
                              />
                            </td>
                            <td className="px-1 py-1 border-r border-slate-200">
                              <NumCell
                                value={emp.cntSnd}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { cntSnd: v })
                                }
                                className="min-w-[38px] text-center text-red-600 font-semibold"
                              />
                            </td>
                            <td className="px-1 py-1 border-r border-slate-200">
                              <NumCell
                                value={emp.cntSd}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { cntSd: v })
                                }
                                className="min-w-[38px] text-center text-red-600 font-semibold"
                              />
                            </td>
                            <td className="px-1 py-1 border-r border-slate-200">
                              <NumCell
                                value={emp.cntIzin}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { cntIzin: v })
                                }
                                className="min-w-[38px] text-center text-red-600 font-semibold"
                              />
                            </td>
                            <td className="px-1 py-1 border-r border-slate-200">
                              <NumCell
                                value={emp.cntAlfa}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { cntAlfa: v })
                                }
                                className="min-w-[38px] text-center text-red-600 font-semibold"
                              />
                            </td>
                            <td className="px-1 py-1 border-r border-slate-200">
                              <NumCell
                                value={emp.cntJam}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { cntJam: v })
                                }
                                className="min-w-[38px] text-center text-red-600 font-semibold"
                              />
                            </td>
                          </>
                        )}

                        <td className="px-1 py-1 border-r border-slate-200">
                          <NumCell
                            value={emp.gajiPokok}
                            onChange={(v) =>
                              updateEmployee(emp.id, { gajiPokok: v })
                            }
                            className="font-semibold text-slate-900"
                          />
                        </td>

                        {tableDensity === 'full' ? (
                          <>
                            <td className="px-1 py-1 border-r border-slate-200">
                              <NumCell
                                value={emp.tunjPenyetaraan}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { tunjPenyetaraan: v })
                                }
                              />
                            </td>
                            <td className="px-1 py-1 border-r border-slate-200">
                              <NumCell
                                value={emp.tunjLain}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { tunjLain: v })
                                }
                              />
                            </td>
                            <td className="px-1 py-1 border-r border-slate-200">
                              <NumCell
                                value={emp.tunjOps}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { tunjOps: v })
                                }
                              />
                            </td>
                            <td className="px-1 py-1 border-r border-slate-200">
                              <NumCell
                                value={emp.tunjIstri}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { tunjIstri: v })
                                }
                              />
                            </td>
                            <td className="px-1 py-1 border-r border-slate-200">
                              <NumCell
                                value={emp.tunjAnak}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { tunjAnak: v })
                                }
                              />
                            </td>
                            <td className="px-1 py-1 border-r border-slate-200">
                              <NumCell
                                value={emp.tunjMasaKerja}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { tunjMasaKerja: v })
                                }
                              />
                            </td>
                            <td className="px-1 py-1 border-r border-slate-200">
                              <NumCell
                                value={emp.tunjKslmtn}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { tunjKslmtn: v })
                                }
                              />
                            </td>
                            <td className="px-1 py-1 border-r border-slate-200">
                              <NumCell
                                value={emp.tunjKasir}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { tunjKasir: v })
                                }
                              />
                            </td>
                            <td className="px-1 py-1 border-r border-slate-200">
                              <NumCell
                                value={emp.tunjPulsa}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { tunjPulsa: v })
                                }
                              />
                            </td>
                            <td className="px-1 py-1 border-r border-slate-200">
                              <NumCell
                                value={emp.tunjKompMess}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { tunjKompMess: v })
                                }
                              />
                            </td>
                            <td className="px-1 py-1 border-r border-slate-200">
                              <NumCell
                                value={emp.tunjT4Tinggal}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { tunjT4Tinggal: v })
                                }
                              />
                            </td>
                            <td className="px-1 py-1 border-r border-slate-200">
                              <NumCell
                                value={emp.tunjJamkes}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { tunjJamkes: v })
                                }
                              />
                            </td>
                          </>
                        ) : (
                          <td className="px-2 py-1 text-right font-mono tabular-nums text-slate-700 border-r border-slate-200">
                            {fmtNum(calc.totalTunjangan)}
                          </td>
                        )}

                        <td className="px-1 py-1 border-r border-slate-200">
                          <NumCell
                            value={emp.lemburRp}
                            onChange={(v) =>
                              updateEmployee(emp.id, { lemburRp: v })
                            }
                          />
                        </td>

                        {tableDensity === 'full' && (
                          <td className="px-1 py-1 border-r border-slate-200">
                            <NumCell
                              value={emp.tglMerahRp}
                              onChange={(v) =>
                                updateEmployee(emp.id, { tglMerahRp: v })
                              }
                            />
                          </td>
                        )}

                        <td className="px-2 py-1 text-right font-mono font-bold tabular-nums text-slate-900 bg-emerald-50/60 border-r border-slate-200">
                          {fmtNum(calc.gajiKotor)}
                        </td>

                        {tableDensity === 'full' ? (
                          <>
                            <td className="px-1 py-1 border-r border-slate-200">
                              <NumCell
                                value={calc.isPotongan}
                                onChange={(v) =>
                                  updateEmployee(emp.id, {
                                    potIsOverride: v,
                                    isAutoZakat: v > 0,
                                  })
                                }
                              />
                            </td>
                            <td className="px-1 py-1 border-r border-slate-200">
                              <NumCell
                                value={emp.potJamkes}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { potJamkes: v })
                                }
                              />
                            </td>
                            <td className="px-1 py-1 border-r border-slate-200">
                              <NumCell
                                value={emp.potHari}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { potHari: v })
                                }
                              />
                            </td>
                            <td className="px-1 py-1 border-r border-slate-200">
                              <NumCell
                                value={emp.potJam}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { potJam: v })
                                }
                              />
                            </td>
                            <td className="px-1 py-1 border-r border-slate-200">
                              <NumCell
                                value={emp.potTelat}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { potTelat: v })
                                }
                              />
                            </td>
                            <td className="px-1 py-1 border-r border-slate-200">
                              <NumCell
                                value={emp.potSakit}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { potSakit: v })
                                }
                              />
                            </td>
                            <td className="px-1 py-1 border-r border-slate-200">
                              <NumCell
                                value={emp.potIjin}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { potIjin: v })
                                }
                              />
                            </td>
                            <td className="px-1 py-1 border-r border-slate-200">
                              <NumCell
                                value={emp.potAlfa}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { potAlfa: v })
                                }
                              />
                            </td>
                            <td className="px-1 py-1 border-r border-slate-200">
                              <NumCell
                                value={emp.potBon}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { potBon: v })
                                }
                              />
                            </td>
                            <td className="px-1 py-1 border-r border-slate-200">
                              <NumCell
                                value={emp.potHutang}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { potHutang: v })
                                }
                              />
                            </td>
                            <td className="px-1 py-1 border-r border-slate-200">
                              <NumCell
                                value={emp.potBmt}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { potBmt: v })
                                }
                              />
                            </td>
                            <td className="px-1 py-1 border-r border-slate-200">
                              <NumCell
                                value={emp.potBpjs}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { potBpjs: v })
                                }
                              />
                            </td>
                          </>
                        ) : (
                          <>
                            <td className="px-1 py-1 border-r border-slate-200">
                              <NumCell
                                value={calc.isPotongan}
                                onChange={(v) =>
                                  updateEmployee(emp.id, {
                                    potIsOverride: v,
                                    isAutoZakat: v > 0,
                                  })
                                }
                              />
                            </td>
                            <td className="px-1 py-1 border-r border-slate-200">
                              <NumCell
                                value={emp.potBon}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { potBon: v })
                                }
                              />
                            </td>
                          </>
                        )}

                        <td className="px-2 py-1 text-right font-mono font-semibold tabular-nums text-amber-800 bg-amber-50/60 border-r border-slate-200">
                          {fmtNum(calc.totalPotongan)}
                        </td>
                        <td className="px-2 py-1 text-right font-mono font-bold tabular-nums text-slate-950 bg-emerald-100/70 border-r border-slate-200">
                          {fmtNum(calc.gajiBersih)}
                        </td>

                        {tableDensity === 'full' && (
                          <>
                            <td className="px-1 py-1 border-r border-slate-200">
                              <NumCell
                                value={emp.saldoHutKry}
                                onChange={(v) =>
                                  updateEmployee(emp.id, { saldoHutKry: v })
                                }
                              />
                            </td>
                            <td className="px-1 py-1 border-r border-slate-200">
                              <input
                                type="text"
                                value={emp.angsBmtKe}
                                onChange={(e) =>
                                  updateEmployee(emp.id, {
                                    angsBmtKe: e.target.value,
                                  })
                                }
                                placeholder="-"
                                className="w-full min-w-[60px] px-1 py-1 text-center text-slate-700 bg-transparent rounded border border-transparent hover:border-slate-300 focus:border-teal-600 outline-none"
                              />
                            </td>
                            <td className="px-1 py-1 border-r border-slate-200">
                              <input
                                type="text"
                                value={emp.keteranganKontrak}
                                onChange={(e) =>
                                  updateEmployee(emp.id, {
                                    keteranganKontrak: e.target.value,
                                  })
                                }
                                placeholder="-"
                                className="w-full px-1.5 py-1 text-slate-700 bg-transparent rounded border border-transparent hover:border-slate-300 focus:border-teal-600 outline-none"
                              />
                            </td>
                          </>
                        )}

                        <td className="no-print px-2 py-1 text-center whitespace-nowrap">
                          {confirmDeleteEmpId === emp.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleDeleteEmployee(emp.id)}
                                className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[10px] font-semibold"
                              >
                                Hapus
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteEmpId(null)}
                                className="px-1.5 py-0.5 rounded border border-slate-200 text-[10px] text-slate-600"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteEmpId(emp.id)}
                              title="Hapus karyawan dari daftar bulan ini"
                              className="p-1 text-slate-400 hover:text-red-600 rounded transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-800 font-bold text-white border-t-2 border-slate-700 font-mono tabular-nums">
                    <td className="md:sticky md:left-0 z-10 bg-slate-800 px-2 py-2 border-r border-slate-700" />
                    <td className="md:sticky md:left-[36px] z-10 bg-slate-800 px-2.5 py-2 border-r border-slate-700 font-sans">
                      TOTAL ({computedRows.length} Karyawan)
                    </td>
                    <td className="px-2 py-2 border-r border-slate-700" />
                    {tableDensity === 'full' && (
                      <>
                        <td className="px-2 py-2 border-r border-slate-700" />
                        <td className="px-2 py-2 border-r border-slate-700" />
                        <td className="px-2 py-2 border-r border-slate-700" />
                        <td className="px-2 py-2 border-r border-slate-700" />
                        <td className="px-1.5 py-2 text-center text-rose-300 border-r border-slate-700">
                          {summary.cntLembur.toFixed(1)}
                        </td>
                        <td className="px-1.5 py-2 text-center text-rose-300 border-r border-slate-700">
                          {summary.cntSnd.toFixed(1)}
                        </td>
                        <td className="px-1.5 py-2 text-center text-rose-300 border-r border-slate-700">
                          {summary.cntSd || '-'}
                        </td>
                        <td className="px-1.5 py-2 text-center text-rose-300 border-r border-slate-700">
                          {summary.cntIzin.toFixed(1)}
                        </td>
                        <td className="px-1.5 py-2 text-center text-rose-300 border-r border-slate-700">
                          {summary.cntAlfa || '-'}
                        </td>
                        <td className="px-1.5 py-2 text-center text-rose-300 border-r border-slate-700">
                          {summary.cntJam.toFixed(1)}
                        </td>
                      </>
                    )}
                    <td className="px-2 py-2 text-right border-r border-slate-700">
                      {fmtNum(summary.gajiPokok)}
                    </td>
                    {tableDensity === 'full' ? (
                      <>
                        <td className="px-2 py-2 text-right border-r border-slate-700">
                          {fmtNum(summary.tunjPenyetaraan)}
                        </td>
                        <td className="px-2 py-2 text-right border-r border-slate-700">
                          {fmtNum(summary.tunjLain)}
                        </td>
                        <td className="px-2 py-2 text-right border-r border-slate-700">
                          {fmtNum(summary.tunjOps)}
                        </td>
                        <td className="px-2 py-2 text-right border-r border-slate-700">
                          {fmtNum(summary.tunjIstri)}
                        </td>
                        <td className="px-2 py-2 text-right border-r border-slate-700">
                          {fmtNum(summary.tunjAnak)}
                        </td>
                        <td className="px-2 py-2 text-right border-r border-slate-700">
                          {fmtNum(summary.tunjMasaKerja)}
                        </td>
                        <td className="px-2 py-2 text-right border-r border-slate-700">
                          {fmtNum(summary.tunjKslmtn)}
                        </td>
                        <td className="px-2 py-2 text-right border-r border-slate-700">
                          {fmtNum(summary.tunjKasir)}
                        </td>
                        <td className="px-2 py-2 text-right border-r border-slate-700">
                          {fmtNum(summary.tunjPulsa)}
                        </td>
                        <td className="px-2 py-2 text-right border-r border-slate-700">
                          {fmtNum(summary.tunjKompMess)}
                        </td>
                        <td className="px-2 py-2 text-right border-r border-slate-700">
                          {fmtNum(summary.tunjT4Tinggal)}
                        </td>
                        <td className="px-2 py-2 text-right border-r border-slate-700">
                          {fmtNum(summary.tunjJamkes)}
                        </td>
                      </>
                    ) : (
                      <td className="px-2 py-2 text-right border-r border-slate-700">
                        {fmtNum(
                          summary.tunjPenyetaraan +
                            summary.tunjLain +
                            summary.tunjOps +
                            summary.tunjIstri +
                            summary.tunjAnak +
                            summary.tunjMasaKerja +
                            summary.tunjKslmtn +
                            summary.tunjKasir +
                            summary.tunjPulsa +
                            summary.tunjKompMess +
                            summary.tunjT4Tinggal +
                            summary.tunjJamkes
                        )}
                      </td>
                    )}
                    <td className="px-2 py-2 text-right border-r border-slate-700">
                      {fmtNum(summary.lemburRp)}
                    </td>
                    {tableDensity === 'full' && (
                      <td className="px-2 py-2 text-right border-r border-slate-700">
                        {fmtNum(summary.tglMerahRp)}
                      </td>
                    )}
                    <td className="px-2 py-2 text-right bg-emerald-900 text-emerald-300 border-r border-slate-700">
                      {fmtNum(summary.gajiKotor)}
                    </td>
                    {tableDensity === 'full' ? (
                      <>
                        <td className="px-2 py-2 text-right border-r border-slate-700">
                          {fmtNum(summary.isPotongan)}
                        </td>
                        <td className="px-2 py-2 text-right border-r border-slate-700">
                          {fmtNum(summary.potJamkes)}
                        </td>
                        <td className="px-2 py-2 text-right border-r border-slate-700">
                          {fmtNum(summary.potHari)}
                        </td>
                        <td className="px-2 py-2 text-right border-r border-slate-700">
                          {fmtNum(summary.potJam)}
                        </td>
                        <td className="px-2 py-2 text-right border-r border-slate-700">
                          {fmtNum(summary.potTelat)}
                        </td>
                        <td className="px-2 py-2 text-right border-r border-slate-700">
                          {fmtNum(summary.potSakit)}
                        </td>
                        <td className="px-2 py-2 text-right border-r border-slate-700">
                          {fmtNum(summary.potIjin)}
                        </td>
                        <td className="px-2 py-2 text-right border-r border-slate-700">
                          {fmtNum(summary.potAlfa)}
                        </td>
                        <td className="px-2 py-2 text-right border-r border-slate-700">
                          {fmtNum(summary.potBon)}
                        </td>
                        <td className="px-2 py-2 text-right border-r border-slate-700">
                          {fmtNum(summary.potHutang)}
                        </td>
                        <td className="px-2 py-2 text-right border-r border-slate-700">
                          {fmtNum(summary.potBmt)}
                        </td>
                        <td className="px-2 py-2 text-right border-r border-slate-700">
                          {fmtNum(summary.potBpjs)}
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="px-2 py-2 text-right border-r border-slate-700">
                          {fmtNum(summary.isPotongan)}
                        </td>
                        <td className="px-2 py-2 text-right border-r border-slate-700">
                          {fmtNum(summary.potBon)}
                        </td>
                      </>
                    )}
                    <td className="px-2 py-2 text-right bg-amber-900 text-amber-300 border-r border-slate-700">
                      {fmtNum(summary.totalPotongan)}
                    </td>
                    <td className="px-2 py-2 text-right bg-emerald-900 text-emerald-300 border-r border-slate-700">
                      {fmtNum(summary.gajiBersih)}
                    </td>
                    {tableDensity === 'full' && (
                      <>
                        <td className="px-2 py-2 border-r border-slate-700" />
                        <td className="px-2 py-2 border-r border-slate-700" />
                        <td className="px-2 py-2 border-r border-slate-700" />
                      </>
                    )}
                    <td className="no-print px-2 py-2" />
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* Bottom Summary Panels: Jurnal, Jamkes & Rasio Omset */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Jurnal Penggajian */}
            <div className="bg-white border border-slate-300/80 border-t-2 border-t-indigo-600 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4 space-y-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 border-b border-slate-200 pb-2">
                Jurnal Penggajian (Cash &amp; Infak)
              </h4>
              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-600">By Gaji</span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900">
                    {formatRupiah(summary.byGaji)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">By Lembur</span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900">
                    {formatRupiah(summary.byLembur)}
                  </span>
                </div>
                <div className="flex justify-between border-b border-slate-200 pb-1.5">
                  <span className="text-slate-600">Tunjangan Karyawan</span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900">
                    {formatRupiah(summary.tunjanganCash)}
                  </span>
                </div>
                <div className="flex justify-between font-bold text-slate-900">
                  <span>Total Jurnal Bruto</span>
                  <span className="font-mono tabular-nums">
                    {formatRupiah(summary.totalJurnal)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-700">
                  <span>Gaji Bersih Dibayar</span>
                  <span className="font-mono tabular-nums">
                    {formatRupiah(summary.gajiBersih)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-700">
                  <span>Infak Shadaqah (IS 2,5%)</span>
                  <span className="font-mono tabular-nums">
                    {formatRupiah(summary.isPotongan)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-slate-200 pt-1.5 font-semibold">
                  <span className="text-slate-600">Selisih Rekonsiliasi</span>
                  <span className="font-mono tabular-nums text-emerald-700">
                    {formatRupiah(summary.selisihJurnal)}
                  </span>
                </div>
              </div>
            </div>

            {/* Jamkes Summary */}
            <div className="bg-white border border-slate-300/80 border-t-2 border-t-teal-600 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4 space-y-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 border-b border-slate-200 pb-2">
                Rekap Iuran Jamkes
              </h4>
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Jamkes Karyawan (Potongan)</span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900">
                    {formatRupiah(summary.potJamkes)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="pimpinan-holding-jamkes"
                    className="text-slate-600"
                  >
                    Jamkes Holding
                  </label>
                  <input
                    id="pimpinan-holding-jamkes"
                    type="text"
                    inputMode="numeric"
                    value={fmtNum(monthData.jurnalSettings.holdingJamkes)}
                    onChange={(e) =>
                      onUpdateMonthData(monthKey, (prev) => ({
                        ...prev,
                        jurnalSettings: {
                          ...prev.jurnalSettings,
                          holdingJamkes: parseRupiahInput(e.target.value),
                        },
                      }))
                    }
                    className="w-28 sm:w-32 min-h-[38px] px-2 py-1 text-right font-mono font-semibold tabular-nums bg-white border border-slate-300 rounded-md focus:border-teal-600 outline-none"
                  />
                </div>
                <div className="flex items-center justify-between border-t border-slate-200 pt-2 font-bold text-slate-900">
                  <span>Total Setoran Jamkes</span>
                  <span className="font-mono tabular-nums text-teal-700">
                    {formatRupiah(summary.totalJamkesCombined)}
                  </span>
                </div>
              </div>
            </div>

            {/* Rasio Gaji terhadap Omset */}
            <div className="bg-white border border-slate-300/80 border-t-2 border-t-amber-500 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4 space-y-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 border-b border-slate-200 pb-2">
                Rasio Gaji Terhadap Asumsi Omset
              </h4>
              <div className="space-y-2 text-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <input
                    type="text"
                    value={monthData.jurnalSettings.omsetLabel}
                    onChange={(e) =>
                      onUpdateMonthData(monthKey, (prev) => ({
                        ...prev,
                        jurnalSettings: {
                          ...prev.jurnalSettings,
                          omsetLabel: e.target.value,
                        },
                      }))
                    }
                    className="w-full sm:flex-1 min-h-[38px] px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md focus:border-teal-600 outline-none"
                  />
                  <input
                    type="text"
                    inputMode="numeric"
                    value={fmtNum(monthData.jurnalSettings.asumsiOmset)}
                    onChange={(e) =>
                      onUpdateMonthData(monthKey, (prev) => ({
                        ...prev,
                        jurnalSettings: {
                          ...prev.jurnalSettings,
                          asumsiOmset: parseRupiahInput(e.target.value),
                        },
                      }))
                    }
                    className="w-full sm:w-36 min-h-[38px] px-2.5 py-1 text-right font-mono font-bold tabular-nums bg-white border border-slate-300 rounded-md focus:border-teal-600 outline-none"
                  />
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-600">
                    Rata-rata Omset / Hari ({monthData.jurnalSettings.rataRataHari} hr)
                  </span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900">
                    {formatRupiah(summary.rataRataOmset)}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Beban Gaji Pokok + Tunj.</span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900">
                    {summary.pctGaji.toFixed(1).replace('.', ',')}%
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Beban Lembur</span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900">
                    {summary.pctLembur.toFixed(1).replace('.', ',')}%
                  </span>
                </div>

                <div className="flex items-center justify-between border-t border-slate-200 pt-2 font-bold text-slate-900">
                  <span>Total Rasio Beban SDM</span>
                  <span className="font-mono tabular-nums text-amber-700">
                    {summary.pctTotal.toFixed(1).replace('.', ',')}%
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: SLIP GAJI KARYAWAN */}
      {subTab === 'slip' && (
        <div className="space-y-4 min-w-0">
          <div className="no-print bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-3.5 sm:p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
            <div className="space-y-1">
              <label className="block text-[11px] font-semibold text-slate-600">
                Filter Karyawan Slip
              </label>
              <select
                value={selectedSlipEmployeeId}
                onChange={(e) => setSelectedSlipEmployeeId(e.target.value)}
                className="w-full min-h-[42px] sm:min-h-[38px] px-2.5 py-1.5 text-sm sm:text-xs bg-white border border-slate-300 rounded-lg focus:border-teal-600 outline-none"
              >
                <option value="all">
                  Semua Karyawan ({monthData.employees.length} Slip)
                </option>
                {monthData.employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.nama}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-semibold text-slate-600">
                Nama Cabang
              </label>
              <input
                type="text"
                value={monthData.slipMeta.cabang}
                onChange={(e) =>
                  onUpdateMonthData(monthKey, (prev) => ({
                    ...prev,
                    slipMeta: { ...prev.slipMeta, cabang: e.target.value },
                  }))
                }
                className="w-full min-h-[42px] sm:min-h-[38px] px-2.5 py-1.5 text-sm sm:text-xs bg-white border border-slate-300 rounded-lg focus:border-teal-600 outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-semibold text-slate-600">
                Label Bulan Gaji
              </label>
              <input
                type="text"
                value={monthData.slipMeta.gajiBulanLabel}
                onChange={(e) =>
                  onUpdateMonthData(monthKey, (prev) => ({
                    ...prev,
                    slipMeta: {
                      ...prev.slipMeta,
                      gajiBulanLabel: e.target.value,
                    },
                  }))
                }
                className="w-full min-h-[42px] sm:min-h-[38px] px-2.5 py-1.5 text-sm sm:text-xs bg-white border border-slate-300 rounded-lg focus:border-teal-600 outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-semibold text-slate-600">
                Tanggal Pengesahan Slip
              </label>
              <input
                type="text"
                value={monthData.slipMeta.tanggalCetak}
                onChange={(e) =>
                  onUpdateMonthData(monthKey, (prev) => ({
                    ...prev,
                    slipMeta: {
                      ...prev.slipMeta,
                      tanggalCetak: e.target.value,
                    },
                  }))
                }
                className="w-full min-h-[42px] sm:min-h-[38px] px-2.5 py-1.5 text-sm sm:text-xs bg-white border border-slate-300 rounded-lg focus:border-teal-600 outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-semibold text-slate-600">
                Penandatangan ({monthData.slipMeta.jabatanPenandatangan})
              </label>
              <input
                type="text"
                value={monthData.slipMeta.namaPenandatangan}
                onChange={(e) =>
                  onUpdateMonthData(monthKey, (prev) => ({
                    ...prev,
                    slipMeta: {
                      ...prev.slipMeta,
                      namaPenandatangan: e.target.value,
                    },
                  }))
                }
                className="w-full min-h-[42px] sm:min-h-[38px] px-2.5 py-1.5 text-sm sm:text-xs bg-white border border-slate-300 rounded-lg focus:border-teal-600 outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 print:grid-cols-3 print:gap-2">
            {slipRows.map(({ emp, calc }) => {
              const siaTotal = emp.potSakit + emp.potIjin + emp.potAlfa;
              const telatHariJam = emp.potTelat + emp.potHari + emp.potJam;
              const bonHutang = emp.potBon + emp.potHutang;
              const bmtBpjs = emp.potBmt + emp.potBpjs;
              const tunjKeselamatan = emp.tunjKslmtn + emp.tunjKasir;

              return (
                <article
                  key={emp.id}
                  className="bg-white border border-slate-400 text-[11px] leading-snug break-inside-avoid print:text-[9px]"
                >
                  <div className="bg-[#d9ead3] border-b border-slate-400 px-3 py-1.5 text-center font-bold text-slate-950">
                    <div>PENYETAN 234</div>
                    <div>{monthData.slipMeta.cabang}</div>
                  </div>

                  <div className="px-3 py-2 border-b border-slate-300 space-y-0.5 bg-white">
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-700">Nama karyawan</span>
                      <span className="font-bold text-slate-950 text-right">
                        {emp.nama}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-700">Gaji bulan</span>
                      <span className="font-medium text-slate-900">
                        {monthData.slipMeta.gajiBulanLabel}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2 pt-0.5">
                      <span className="font-semibold text-slate-800">
                        Jumlah gaji diterima
                      </span>
                      <span className="font-mono font-bold tabular-nums text-slate-950">
                        {fmtNum(calc.gajiBersih)}
                      </span>
                    </div>
                  </div>

                  <div className="bg-[#e2efda] px-3 py-2 space-y-0.5">
                    <div className="font-bold text-slate-900">Penghasilan</div>
                    <div className="flex justify-between">
                      <span>1. Gaji pokok</span>
                      <span className="font-mono tabular-nums">
                        {fmtNum(emp.gajiPokok)}
                      </span>
                    </div>
                    {emp.tunjOps > 0 && (
                      <div className="flex justify-between">
                        <span>2. Tunj. Oprasional</span>
                        <span className="font-mono tabular-nums">
                          {fmtNum(emp.tunjOps)}
                        </span>
                      </div>
                    )}
                    {emp.tunjIstri > 0 && (
                      <div className="flex justify-between">
                        <span>3. Tunj. Istri</span>
                        <span className="font-mono tabular-nums">
                          {fmtNum(emp.tunjIstri)}
                        </span>
                      </div>
                    )}
                    {emp.tunjAnak > 0 && (
                      <div className="flex justify-between">
                        <span>4. Tunj. Anak</span>
                        <span className="font-mono tabular-nums">
                          {fmtNum(emp.tunjAnak)}
                        </span>
                      </div>
                    )}
                    {emp.tunjMasaKerja > 0 && (
                      <div className="flex justify-between">
                        <span>5. Tunj. Masa Kerja</span>
                        <span className="font-mono tabular-nums">
                          {fmtNum(emp.tunjMasaKerja)}
                        </span>
                      </div>
                    )}
                    {emp.tunjPenyetaraan > 0 && (
                      <div className="flex justify-between">
                        <span>6. Tunj. Penyetaraan</span>
                        <span className="font-mono tabular-nums">
                          {fmtNum(emp.tunjPenyetaraan)}
                        </span>
                      </div>
                    )}
                    {tunjKeselamatan > 0 && (
                      <div className="flex justify-between">
                        <span>7. Tunj. Keselamat. / Kasir</span>
                        <span className="font-mono tabular-nums">
                          {fmtNum(tunjKeselamatan)}
                        </span>
                      </div>
                    )}
                    {emp.tunjKompMess > 0 && (
                      <div className="flex justify-between">
                        <span>8. Tunj. Komp Mes</span>
                        <span className="font-mono tabular-nums">
                          {fmtNum(emp.tunjKompMess)}
                        </span>
                      </div>
                    )}
                    {emp.tunjT4Tinggal > 0 && (
                      <div className="flex justify-between">
                        <span>9. Tunj. Tmpt Tggl</span>
                        <span className="font-mono tabular-nums">
                          {fmtNum(emp.tunjT4Tinggal)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span>10. Lembur</span>
                      <span className="font-mono tabular-nums">
                        {fmtNum(emp.lemburRp)}
                      </span>
                    </div>
                    <div className="flex justify-between text-red-700">
                      <span>11. Lembur Tggl Merah</span>
                      <span className="font-mono tabular-nums">
                        {fmtNum(emp.tglMerahRp)}
                      </span>
                    </div>

                    <div className="flex justify-between font-bold text-slate-950 border-t border-slate-400/70 pt-1 mt-1">
                      <span>Gaji kotor</span>
                      <span className="font-mono tabular-nums">
                        {fmtNum(calc.gajiKotorSlip)}
                      </span>
                    </div>

                    <div className="font-bold text-slate-900 pt-1.5">
                      Potongan
                    </div>
                    <div className="flex justify-between">
                      <span>1. S/I/A</span>
                      <span className="font-mono tabular-nums">
                        {fmtNum(siaTotal)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>2. Telat / Pot. Hari / Jam</span>
                      <span className="font-mono tabular-nums">
                        {fmtNum(telatHariJam)}
                      </span>
                    </div>
                    {calc.isPotongan > 0 && (
                      <div className="flex justify-between">
                        <span>3. Zakat (IS 2,5%)</span>
                        <span className="font-mono tabular-nums">
                          {fmtNum(calc.isPotongan)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span>4. Bon / Hutang</span>
                      <span className="font-mono tabular-nums">
                        {fmtNum(bonHutang)}
                      </span>
                    </div>
                    {bmtBpjs > 0 && (
                      <div className="flex justify-between">
                        <span>5. Pot BMT / BPJS</span>
                        <span className="font-mono tabular-nums">
                          {fmtNum(bmtBpjs)}
                        </span>
                      </div>
                    )}

                    <div className="flex justify-between font-bold text-slate-950 border-t border-slate-400/70 pt-1 mt-1">
                      <span>Total Potongan</span>
                      <span className="font-mono tabular-nums">
                        {fmtNum(calc.totalPotonganSlip)}
                      </span>
                    </div>
                  </div>

                  <div className="bg-[#d9ead3] border-t border-b border-slate-400 px-3 py-1.5 flex justify-between font-bold text-slate-950">
                    <span>Gaji yg diterima</span>
                    <span className="font-mono tabular-nums">
                      {fmtNum(calc.gajiBersih)}
                    </span>
                  </div>

                  <div className="bg-white px-3 py-2 text-center space-y-2">
                    <div className="text-slate-700 font-medium">
                      {monthData.slipMeta.tanggalCetak}
                    </div>
                    <div className="text-slate-600">
                      {monthData.slipMeta.jabatanPenandatangan}
                    </div>
                    <div className="pt-3 font-semibold text-slate-900 border-t border-dotted border-slate-300">
                      {monthData.slipMeta.namaPenandatangan}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* SUB-TAB 3: REKAP ABSEN, LEMBUR & IZIN/SAKIT */}
      {subTab === 'absen' && (
        <div className="space-y-4 sm:space-y-5 min-w-0">
          {/* Status Brush Palette */}
          <div className="no-print bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-3.5 sm:p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800">
                Pilih Status Absen lalu ketuk tanggal di bawah:
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] text-slate-500">
                  Periode: {monthData.absensi.periodLabel} ({monthData.absensi.daysInMonth} hari)
                </span>
                <button
                  type="button"
                  onClick={handleAutoApplyBmKlr}
                  className="inline-flex items-center gap-1.5 min-h-[38px] sm:min-h-0 px-2.5 py-1.5 text-[11px] font-semibold text-teal-800 bg-teal-50 border border-teal-300 hover:bg-teal-100 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Isi BM / KLR Otomatis</span>
                </button>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              {ABSEN_LEGEND.map((item) => {
                const isSelected = activeBrush === item.code;
                return (
                  <button
                    key={item.code || 'HADIR'}
                    type="button"
                    onClick={() => setActiveBrush(item.code)}
                    className={`min-h-[38px] sm:min-h-0 px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold rounded-lg border transition-all whitespace-nowrap ${
                      item.chipClass
                    } ${
                      isSelected
                        ? 'ring-2 ring-slate-900 ring-offset-1'
                        : 'opacity-80 hover:opacity-100'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
              <span className="inline-flex items-center px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold rounded-lg border border-sky-300 bg-sky-100 text-sky-900 whitespace-nowrap">
                Lembur (Jam)
              </span>
            </div>
          </div>

          {/* Mobile Absen View Switcher */}
          <div className="no-print md:hidden grid grid-cols-2 gap-1 p-1 bg-slate-200/80 rounded-lg w-full">
            <button
              type="button"
              onClick={() => setMobileAbsenView('employee')}
              className={`inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                mobileAbsenView === 'employee'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LayoutList className="w-3.5 h-3.5" />
              <span>Per Karyawan</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileAbsenView('matrix')}
              className={`inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                mobileAbsenView === 'matrix'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" />
              <span>Tabel Kalender</span>
            </button>
          </div>

          {/* Monthly Attendance Grid */}
          <div className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl overflow-hidden min-w-0">
            <div className="px-3.5 py-3 sm:px-4 bg-[#1e293b] text-white flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                REKAP ABSEN PENYETAN 234 {monthData.slipMeta.cabang} —{' '}
                {monthData.absensi.periodLabel}
              </h3>
              <span className="text-[11px] text-slate-300">
                Ketuk sel untuk menandai status hari
              </span>
            </div>

            {/* Mobile Per-Employee 7-Column Calendar View */}
            {mobileAbsenView === 'employee' && activeAbsenRow && (
              <div className="md:hidden p-3.5 space-y-3.5">
                {(() => {
                  const { emp } = activeAbsenRow;
                  const empGrid = monthData.absensi.grid[emp.id] ?? {};
                  const jmlKerja = computeAbsenJmlKerja(
                    empGrid,
                    monthData.absensi.daysInMonth
                  );

                  return (
                    <>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          aria-label="Karyawan sebelumnya"
                          disabled={activeAbsenIdx <= 0}
                          onClick={() => {
                            if (activeAbsenIdx > 0) {
                              setSelectedAbsenEmpId(
                                activeAbsenSource[activeAbsenIdx - 1].emp.id
                              );
                            }
                          }}
                          className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 disabled:opacity-40"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <select
                          aria-label="Pilih karyawan absensi"
                          value={emp.id}
                          onChange={(e) => setSelectedAbsenEmpId(e.target.value)}
                          className="flex-1 min-w-0 min-h-[44px] px-3 py-2 text-sm font-semibold text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:border-teal-600 outline-none"
                        >
                          {activeAbsenSource.map((row) => (
                            <option key={row.emp.id} value={row.emp.id}>
                              {row.index}. {row.emp.nama} ({row.emp.bagian})
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          aria-label="Karyawan berikutnya"
                          disabled={
                            activeAbsenIdx < 0 ||
                            activeAbsenIdx >= activeAbsenSource.length - 1
                          }
                          onClick={() => {
                            if (
                              activeAbsenIdx >= 0 &&
                              activeAbsenIdx < activeAbsenSource.length - 1
                            ) {
                              setSelectedAbsenEmpId(
                                activeAbsenSource[activeAbsenIdx + 1].emp.id
                              );
                            }
                          }}
                          className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 disabled:opacity-40"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="grid grid-cols-3 gap-2 pt-1 text-center border-t border-slate-100">
                        <div className="py-1.5">
                          <div className="text-[10px] font-medium uppercase text-slate-400">
                            Jml Kerja
                          </div>
                          <div className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                            {jmlKerja} hr
                          </div>
                        </div>
                        <div className="py-1.5">
                          <div className="text-[10px] font-medium uppercase text-slate-400">
                            Lembur/Jam
                          </div>
                          <div className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                            {formatLemburHours(
                              lemburTotalByEmp.get(emp.nama.trim().toUpperCase()) ??
                                emp.cntLembur
                            )}{' '}
                            jam
                          </div>
                        </div>
                        <label className="py-1 flex flex-col items-center">
                          <span className="text-[10px] font-medium uppercase text-slate-400">
                            Naskot
                          </span>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={emp.naskotCount ? String(emp.naskotCount) : ''}
                            placeholder="-"
                            onChange={(e) =>
                              updateEmployee(emp.id, {
                                naskotCount: parseRupiahInput(e.target.value),
                              })
                            }
                            className="mt-0.5 w-14 min-h-[32px] text-center font-mono text-xs font-bold tabular-nums bg-slate-50 border border-slate-200 focus:border-teal-600 rounded outline-none"
                          />
                        </label>
                      </div>

                      <div className="grid grid-cols-7 gap-1.5">
                        {WEEKDAY_LABELS.map((wk) => (
                          <div
                            key={wk}
                            className="text-center text-[10px] font-semibold uppercase text-slate-500 py-1"
                          >
                            {wk}
                          </div>
                        ))}
                        {Array.from(
                          { length: monthData.absensi.startWeekdayIdx % 7 },
                          (_, i) => (
                            <div key={`pad_${i}`} />
                          )
                        )}
                        {Array.from(
                          { length: monthData.absensi.daysInMonth },
                          (_, i) => {
                            const day = i + 1;
                            const st = empGrid[String(day)] ?? '';
                            const lemburEntry = lemburByEmpDay
                              .get(emp.nama.trim().toUpperCase())
                              ?.get(day);
                            const lemburHours = lemburEntry?.hours ?? 0;
                            const lemburLabel =
                              lemburHours > 0
                                ? formatLemburHours(lemburHours)
                                : '';
                            const hasOnlyLembur = !st && lemburHours > 0;
                            const lemburTitle =
                              lemburHours > 0
                                ? ` · Lembur ${formatLemburHours(lemburHours)} jam${
                                    lemburEntry?.notes.length
                                      ? ` (${lemburEntry.notes.join(', ')})`
                                      : ''
                                  }`
                                : '';
                            return (
                              <button
                                key={day}
                                type="button"
                                onClick={() => handleToggleAbsenCell(emp.id, day)}
                                title={`${emp.nama} · Tgl ${day}: ${getAbsenStatusLabel(st)}${lemburTitle}`}
                                className={`min-h-[48px] rounded-lg border flex flex-col items-center justify-center p-1 transition-colors ${
                                  hasOnlyLembur
                                    ? 'border-sky-300 bg-sky-100 text-sky-900 font-bold'
                                    : `border-slate-200 ${getAbsenCellClass(st)}`
                                }`}
                              >
                                <span className="font-mono text-[11px] font-bold leading-none">
                                  {day}
                                </span>
                                <span className="mt-1 text-[9px] font-bold leading-none truncate max-w-full">
                                  {hasOnlyLembur
                                    ? lemburLabel
                                    : lemburLabel
                                      ? `${st}/${lemburLabel}`
                                      : st || 'H'}
                                </span>
                              </button>
                            );
                          }
                        )}
                      </div>
                    </>
                  );
                })()}
              </div>
            )}

            <div
              className={`${
                mobileAbsenView === 'matrix' ? 'block' : 'hidden md:block'
              } w-full max-w-full overflow-x-auto`}
            >
              <table className="w-full border-collapse text-[10px]">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-300 text-slate-800 font-bold">
                    <th
                      rowSpan={2}
                      className="md:sticky md:left-0 z-20 bg-slate-100 px-2 py-1.5 border-r border-slate-300 min-w-[30px]"
                    >
                      NO
                    </th>
                    <th
                      rowSpan={2}
                      className="md:sticky md:left-[30px] z-20 bg-slate-100 px-2.5 py-1.5 text-left border-r border-slate-300 min-w-[140px] md:min-w-[180px]"
                    >
                      NAMA
                    </th>
                    {Array.from(
                      { length: monthData.absensi.daysInMonth },
                      (_, i) => {
                        const weekday =
                          WEEKDAY_LABELS[
                            (monthData.absensi.startWeekdayIdx + i) % 7
                          ];
                        return (
                          <th
                            key={`wk_${i + 1}`}
                            className="px-1 py-1 text-center border-r border-slate-300 min-w-[28px] font-medium text-slate-600"
                          >
                            {weekday}
                          </th>
                        );
                      }
                    )}
                    <th
                      rowSpan={2}
                      className="px-2 py-1.5 text-center border-r border-slate-300 bg-slate-200/70"
                    >
                      JML
                    </th>
                    <th
                      rowSpan={2}
                      className="px-2 py-1.5 text-center border-r border-slate-300 bg-slate-200/70"
                    >
                      LEMBUR/JAM
                    </th>
                    <th
                      rowSpan={2}
                      className="px-2 py-1.5 text-center bg-slate-200/70"
                    >
                      Naskot
                    </th>
                  </tr>
                  <tr className="bg-slate-50 border-b border-slate-300 text-slate-900 font-mono">
                    {Array.from(
                      { length: monthData.absensi.daysInMonth },
                      (_, i) => (
                        <th
                          key={`dy_${i + 1}`}
                          className="px-1 py-1 text-center border-r border-slate-300"
                        >
                          {i + 1}
                        </th>
                      )
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80">
                  {filteredRows.map(({ index, emp }) => {
                    const empGrid = monthData.absensi.grid[emp.id] ?? {};
                    const jmlKerja = computeAbsenJmlKerja(
                      empGrid,
                      monthData.absensi.daysInMonth
                    );

                    return (
                      <tr
                        key={emp.id}
                        className="group odd:bg-white even:bg-slate-50/85 hover:bg-sky-50/55 transition-colors"
                      >
                        <td className="md:sticky md:left-0 z-10 bg-white group-even:bg-slate-50 group-hover:bg-sky-50 px-2 py-1 text-center font-mono text-slate-600 border-r border-slate-200 tabular-nums transition-colors">
                          {index}
                        </td>
                        <td className="md:sticky md:left-[30px] z-10 bg-white group-even:bg-slate-50 group-hover:bg-sky-50 px-2 py-1 font-medium text-slate-900 border-r border-slate-200 whitespace-nowrap transition-colors">
                          {emp.nama}
                        </td>
                        {Array.from(
                          { length: monthData.absensi.daysInMonth },
                          (_, i) => {
                            const day = i + 1;
                            const st = empGrid[String(day)] ?? '';
                            const empKey = emp.nama.trim().toUpperCase();
                            const lemburEntry = lemburByEmpDay
                              .get(empKey)
                              ?.get(day);
                            const lemburHours = lemburEntry?.hours ?? 0;
                            const lemburLabel =
                              lemburHours > 0
                                ? formatLemburHours(lemburHours)
                                : '';
                            const hasOnlyLembur = !st && lemburHours > 0;
                            const lemburTitle =
                              lemburHours > 0
                                ? ` · Lembur ${formatLemburHours(lemburHours)} jam${
                                    lemburEntry?.notes.length
                                      ? ` (${lemburEntry.notes.join(', ')})`
                                      : ''
                                  }`
                                : '';
                            return (
                              <td
                                key={day}
                                className="p-0 border-r border-slate-200 text-center"
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleToggleAbsenCell(emp.id, day)
                                  }
                                  title={`${emp.nama} · Tgl ${day}: ${getAbsenStatusLabel(st)}${lemburTitle}`}
                                  className={`w-full h-6 px-0.5 text-[9px] leading-none flex flex-col items-center justify-center transition-colors cursor-pointer ${
                                    hasOnlyLembur
                                      ? 'bg-sky-100 text-sky-900 font-bold hover:bg-sky-200/80'
                                      : getAbsenCellClass(st)
                                  }`}
                                >
                                  {hasOnlyLembur ? (
                                    <span className="font-mono">{lemburLabel}</span>
                                  ) : (
                                    <>
                                      {st !== 'OFF' && st && <span>{st}</span>}
                                      {lemburLabel && (
                                        <span className="font-mono text-[8px] leading-none opacity-95">
                                          {lemburLabel}
                                        </span>
                                      )}
                                    </>
                                  )}
                                </button>
                              </td>
                            );
                          }
                        )}
                        <td className="px-2 py-1 text-center font-mono font-bold tabular-nums text-slate-900 border-r border-slate-200">
                          {jmlKerja}
                        </td>
                        <td className="px-2 py-1 text-center font-mono tabular-nums text-slate-800 border-r border-slate-200">
                          {formatLemburHours(
                            lemburTotalByEmp.get(emp.nama.trim().toUpperCase()) ??
                              emp.cntLembur
                          )}
                        </td>
                        <td className="px-1 py-1 text-center">
                          <input
                            type="text"
                            inputMode="numeric"
                            value={emp.naskotCount ? String(emp.naskotCount) : ''}
                            placeholder="-"
                            onChange={(e) =>
                              updateEmployee(emp.id, {
                                naskotCount: parseRupiahInput(e.target.value),
                              })
                            }
                            className="w-10 text-center font-mono tabular-nums bg-transparent border border-transparent hover:border-slate-300 focus:border-teal-600 rounded outline-none"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Detail Tables: Rekap Lembur & Rekap Izin dan Sakit */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 sm:gap-5 min-w-0">
            {/* REKAP LEMBUR */}
            <div className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl overflow-hidden min-w-0">
              <div className="px-3.5 py-3 sm:px-4 bg-[#1e293b] text-white flex items-center justify-between gap-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-white">
                  Rekap Lembur
                </h4>
                <button
                  type="button"
                  onClick={handleAddLemburRow}
                  className="no-print inline-flex items-center gap-1 min-h-[38px] sm:min-h-0 px-3 py-1.5 rounded-md bg-teal-600 hover:bg-teal-500 text-white text-[11px] font-semibold transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Lembur</span>
                </button>
              </div>

              {/* Mobile Lembur Cards */}
              <div className="md:hidden divide-y divide-slate-200/80">
                {monthData.absensi.lemburRows.map((row) => (
                  <div key={row.id} className="p-3.5 space-y-2.5 odd:bg-white even:bg-slate-50/75">
                    <div className="grid grid-cols-2 gap-2.5">
                      <MobileTextField
                        label="Nama Karyawan"
                        value={row.namaKaryawan}
                        onChange={(v) =>
                          handleUpdateLemburRow(row.id, { namaKaryawan: v })
                        }
                        className="col-span-2"
                        inputClassName="font-semibold"
                      />
                      <MobileTextField
                        label="Tanggal"
                        value={row.tanggal}
                        placeholder="dd/mm/yyyy"
                        onChange={(v) =>
                          handleUpdateLemburRow(row.id, { tanggal: v })
                        }
                        inputClassName="font-mono"
                      />
                      <MobileNumField
                        label="Durasi (Jam)"
                        value={row.durasiJam}
                        allowDecimal
                        onChange={(v) =>
                          handleUpdateLemburRow(row.id, { durasiJam: v })
                        }
                      />
                      <MobileTextField
                        label="Jam Mulai"
                        value={row.mulai}
                        onChange={(v) =>
                          handleUpdateLemburRow(row.id, { mulai: v })
                        }
                        inputClassName="font-mono text-center"
                      />
                      <MobileTextField
                        label="Jam Selesai"
                        value={row.selesai}
                        onChange={(v) =>
                          handleUpdateLemburRow(row.id, { selesai: v })
                        }
                        inputClassName="font-mono text-center"
                      />
                    </div>
                    <div className="flex items-end gap-2">
                      <MobileTextField
                        label="Alasan"
                        value={row.alasan}
                        placeholder="Alasan lembur"
                        onChange={(v) =>
                          handleUpdateLemburRow(row.id, { alasan: v })
                        }
                        className="flex-1"
                      />
                      <button
                        type="button"
                        aria-label="Hapus catatan lembur"
                        onClick={() => handleDeleteLemburRow(row.id)}
                        className="min-h-[42px] min-w-[42px] inline-flex items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-700"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
                <div className="bg-slate-800 px-3.5 py-2.5 flex items-center justify-between text-xs font-bold text-white border-t border-slate-700">
                  <span>Total Durasi Lembur</span>
                  <span className="font-mono text-teal-300 tabular-nums">
                    {lemburTotalJam} jam
                  </span>
                </div>
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-300 text-slate-700 text-[11px] font-bold">
                      <th className="px-2.5 py-2 text-left">Tanggal</th>
                      <th className="px-2.5 py-2 text-left">Nama Karyawan</th>
                      <th className="px-2 py-2 text-center">Mulai</th>
                      <th className="px-2 py-2 text-center">Selesai</th>
                      <th className="px-2 py-2 text-right bg-sky-100/50">Durasi (Jam)</th>
                      <th className="px-2.5 py-2 text-left">Alasan</th>
                      <th className="no-print px-2 py-2" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/80">
                    {monthData.absensi.lemburRows.map((row) => (
                      <tr key={row.id} className="odd:bg-white even:bg-slate-50/85 hover:bg-sky-50/55 transition-colors">
                        <td className="px-2 py-1.5">
                          <input
                            type="text"
                            value={row.tanggal}
                            onChange={(e) =>
                              handleUpdateLemburRow(row.id, {
                                tanggal: e.target.value,
                              })
                            }
                            placeholder="dd/mm/yyyy"
                            className="w-24 px-1.5 py-1 font-mono text-[11px] bg-transparent border border-transparent hover:border-slate-300 focus:border-teal-600 rounded outline-none"
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <EmployeeNameAutocomplete
                            value={row.namaKaryawan}
                            suggestions={employeeNameSuggestions}
                            placeholder="Ketik nama..."
                            onChange={(next) =>
                              handleUpdateLemburRow(row.id, {
                                namaKaryawan: next,
                              })
                            }
                            className="w-full min-w-[130px] px-1.5 py-1 text-[11px] font-medium bg-transparent border border-transparent hover:border-slate-300 focus:border-teal-600 focus:bg-white rounded outline-none"
                          />
                        </td>
                        <td className="px-1.5 py-1.5">
                          <input
                            type="text"
                            value={row.mulai}
                            onChange={(e) =>
                              handleUpdateLemburRow(row.id, {
                                mulai: e.target.value,
                              })
                            }
                            className="w-14 px-1 py-1 text-center font-mono text-[11px] bg-transparent border border-transparent hover:border-slate-300 focus:border-teal-600 rounded outline-none"
                          />
                        </td>
                        <td className="px-1.5 py-1.5">
                          <input
                            type="text"
                            value={row.selesai}
                            onChange={(e) =>
                              handleUpdateLemburRow(row.id, {
                                selesai: e.target.value,
                              })
                            }
                            className="w-14 px-1 py-1 text-center font-mono text-[11px] bg-transparent border border-transparent hover:border-slate-300 focus:border-teal-600 rounded outline-none"
                          />
                        </td>
                        <td className="px-1.5 py-1.5">
                          <NumCell
                            value={row.durasiJam}
                            allowDecimal
                            onChange={(v) =>
                              handleUpdateLemburRow(row.id, { durasiJam: v })
                            }
                            className="min-w-[46px] font-semibold"
                            placeholder="0"
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <input
                            type="text"
                            value={row.alasan}
                            onChange={(e) =>
                              handleUpdateLemburRow(row.id, {
                                alasan: e.target.value,
                              })
                            }
                            placeholder="Alasan lembur"
                            className="w-full min-w-[120px] px-1.5 py-1 text-[11px] bg-transparent border border-transparent hover:border-slate-300 focus:border-teal-600 rounded outline-none"
                          />
                        </td>
                        <td className="no-print px-2 py-1.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteLemburRow(row.id)}
                            className="p-1 text-slate-400 hover:text-red-600 rounded"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-800 font-bold text-white border-t border-slate-700">
                      <td colSpan={4} className="px-2.5 py-2">
                        Total Durasi Lembur
                      </td>
                      <td className="px-2 py-2 text-right font-mono text-teal-300 tabular-nums">
                        {lemburTotalJam}
                      </td>
                      <td colSpan={2} className="px-2.5 py-2 text-slate-300 font-normal">
                        jam
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            {/* REKAP IZIN DAN SAKIT */}
            <div className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl overflow-hidden min-w-0">
              <div className="px-3.5 py-3 sm:px-4 bg-[#1e293b] text-white flex items-center justify-between gap-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-white">
                  Rekap Izin dan Sakit
                </h4>
                <button
                  type="button"
                  onClick={handleAddIzinSakitRow}
                  className="no-print inline-flex items-center gap-1 min-h-[38px] sm:min-h-0 px-3 py-1.5 rounded-md bg-teal-600 hover:bg-teal-500 text-white text-[11px] font-semibold transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Catatan</span>
                </button>
              </div>

              {/* Mobile Izin & Sakit Cards */}
              <div className="md:hidden divide-y divide-slate-200/80">
                {displayIzinSakitRows.map((row) => (
                  <div key={row.id} className="p-3.5 space-y-2.5 odd:bg-white even:bg-slate-50/75">
                    <div className="grid grid-cols-2 gap-2.5">
                      <MobileTextField
                        label="Nama Karyawan"
                        value={row.namaKaryawan}
                        onChange={(v) =>
                          handleUpdateIzinSakitRow(row.id, { namaKaryawan: v })
                        }
                        className="col-span-2"
                        inputClassName="font-semibold"
                      />
                      <MobileTextField
                        label="Tanggal"
                        value={row.tanggal}
                        placeholder="dd/mm/yyyy"
                        onChange={(v) =>
                          handleUpdateIzinSakitRow(row.id, { tanggal: v })
                        }
                        className="col-span-2"
                        inputClassName="font-mono"
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <MobileTextField
                        label="Sakit"
                        value={row.sakit}
                        placeholder="-"
                        onChange={(v) =>
                          handleUpdateIzinSakitRow(row.id, { sakit: v })
                        }
                        inputClassName="text-center"
                      />
                      <MobileTextField
                        label="Izin"
                        value={row.izin}
                        placeholder="-"
                        onChange={(v) =>
                          handleUpdateIzinSakitRow(row.id, { izin: v })
                        }
                        inputClassName="text-center"
                      />
                      <MobileTextField
                        label="Alfa"
                        value={row.alfa}
                        placeholder="-"
                        onChange={(v) =>
                          handleUpdateIzinSakitRow(row.id, { alfa: v })
                        }
                        inputClassName="text-center"
                      />
                    </div>
                    <div className="flex items-end gap-2">
                      <MobileTextField
                        label="Alasan"
                        value={row.alasan}
                        placeholder="Alasan sakit/izin"
                        onChange={(v) =>
                          handleUpdateIzinSakitRow(row.id, { alasan: v })
                        }
                        className="flex-1"
                      />
                      <button
                        type="button"
                        aria-label="Hapus catatan izin/sakit"
                        onClick={() => handleDeleteIzinSakitRow(row.id)}
                        className="min-h-[42px] min-w-[42px] inline-flex items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-700"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
                <div className="bg-slate-800 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-white border-t border-slate-700">
                  <span>Total Kejadian</span>
                  <div className="flex items-center gap-3 font-mono text-amber-300 tabular-nums">
                    <span>Sakit: {izinSakitTotals.sakit}</span>
                    <span>Izin: {izinSakitTotals.izin}</span>
                    <span>Alfa: {izinSakitTotals.alfa || '-'}</span>
                  </div>
                </div>
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-300 text-slate-700 text-[11px] font-bold">
                      <th className="px-2.5 py-2 text-left">Tanggal</th>
                      <th className="px-2.5 py-2 text-left">Nama Karyawan</th>
                      <th className="px-2 py-2 text-center bg-amber-100/50">Sakit</th>
                      <th className="px-2 py-2 text-center bg-sky-100/50">Izin</th>
                      <th className="px-2 py-2 text-center bg-rose-100/60">Alfa</th>
                      <th className="px-2.5 py-2 text-left">Alasan</th>
                      <th className="no-print px-2 py-2" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/80">
                    {displayIzinSakitRows.map((row) => (
                      <tr key={row.id} className="odd:bg-white even:bg-slate-50/85 hover:bg-sky-50/55 transition-colors">
                        <td className="px-2 py-1.5">
                          <input
                            type="text"
                            value={row.tanggal}
                            onChange={(e) =>
                              handleUpdateIzinSakitRow(row.id, {
                                tanggal: e.target.value,
                              })
                            }
                            placeholder="dd/mm/yyyy"
                            className="w-24 px-1.5 py-1 font-mono text-[11px] bg-transparent border border-transparent hover:border-slate-300 focus:border-teal-600 rounded outline-none"
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <input
                            type="text"
                            value={row.namaKaryawan}
                            onChange={(e) =>
                              handleUpdateIzinSakitRow(row.id, {
                                namaKaryawan: e.target.value,
                              })
                            }
                            className="w-full min-w-[130px] px-1.5 py-1 text-[11px] font-medium bg-transparent border border-transparent hover:border-slate-300 focus:border-teal-600 rounded outline-none"
                          />
                        </td>
                        <td className="px-1.5 py-1.5">
                          <input
                            type="text"
                            value={row.sakit}
                            onChange={(e) =>
                              handleUpdateIzinSakitRow(row.id, {
                                sakit: e.target.value,
                              })
                            }
                            placeholder="-"
                            className="w-12 px-1 py-1 text-center text-[11px] bg-transparent border border-transparent hover:border-slate-300 focus:border-teal-600 rounded outline-none"
                          />
                        </td>
                        <td className="px-1.5 py-1.5">
                          <input
                            type="text"
                            value={row.izin}
                            onChange={(e) =>
                              handleUpdateIzinSakitRow(row.id, {
                                izin: e.target.value,
                              })
                            }
                            placeholder="-"
                            className="w-12 px-1 py-1 text-center text-[11px] bg-transparent border border-transparent hover:border-slate-300 focus:border-teal-600 rounded outline-none"
                          />
                        </td>
                        <td className="px-1.5 py-1.5">
                          <input
                            type="text"
                            value={row.alfa}
                            onChange={(e) =>
                              handleUpdateIzinSakitRow(row.id, {
                                alfa: e.target.value,
                              })
                            }
                            placeholder="-"
                            className="w-12 px-1 py-1 text-center text-[11px] bg-transparent border border-transparent hover:border-slate-300 focus:border-teal-600 rounded outline-none"
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <input
                            type="text"
                            value={row.alasan}
                            onChange={(e) =>
                              handleUpdateIzinSakitRow(row.id, {
                                alasan: e.target.value,
                              })
                            }
                            placeholder="Alasan sakit/izin"
                            className="w-full min-w-[120px] px-1.5 py-1 text-[11px] bg-transparent border border-transparent hover:border-slate-300 focus:border-teal-600 rounded outline-none"
                          />
                        </td>
                        <td className="no-print px-2 py-1.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteIzinSakitRow(row.id)}
                            className="p-1 text-slate-400 hover:text-red-600 rounded"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-800 font-bold text-white border-t border-slate-700">
                      <td colSpan={2} className="px-2.5 py-2">
                        Total Kejadian
                      </td>
                      <td className="px-2 py-2 text-center font-mono text-amber-300 tabular-nums">
                        {izinSakitTotals.sakit}
                      </td>
                      <td className="px-2 py-2 text-center font-mono text-sky-300 tabular-nums">
                        {izinSakitTotals.izin}
                      </td>
                      <td className="px-2 py-2 text-center font-mono text-rose-300 tabular-nums">
                        {izinSakitTotals.alfa || '-'}
                      </td>
                      <td colSpan={2} className="px-2.5 py-2" />
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 4: JADWAL SIF MINGGUAN */}
      {subTab === 'jadwal_sif' && (
        <PimpinanJadwalSifPanel
          monthKey={monthKey}
          availableMonthKeys={availableMonthKeys}
          monthData={monthData}
          searchQuery={searchTerm}
          onUpdateMonthData={onUpdateMonthData}
          onCreateMonth={onCreateMonth}
          onChangeMonth={onChangeMonth}
          onNotify={(msg) => {
            setSyncMessage(msg);
            window.setTimeout(() => setSyncMessage(null), 4000);
          }}
        />
      )}
    </div>
  );
};

export function createPimpinanMonthFromTemplate(
  monthKey: string,
  prevTemplate?: PimpinanPayrollMonthData
): PimpinanPayrollMonthData {
  return createDefaultPimpinanPayrollMonth(monthKey, prevTemplate);
}
