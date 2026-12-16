import {
  PimpinanJadwalSifData,
  PimpinanPayrollEmployee,
  PimpinanPayrollMonthData,
  ShiftCode,
  ShiftDivisionColorKey,
  ShiftDivisionGroup,
  ShiftHighlightColor,
  ShiftLegendDefinition,
  ShiftScheduleCell,
  ShiftScheduleNote,
  ShiftScheduleRosterRow,
} from '../types';
import { formatMonthLabel } from './catalog';
import { ExcelCell, exportRowsToExcel } from '../utils/excel';

export const DEFAULT_SHIFT_DIVISIONS: ShiftDivisionGroup[] = [
  { id: 'div_display', name: 'DISPLAY/CS', colorKey: 'fuchsia' },
  { id: 'div_delivery', name: 'DELIVERY/CS', colorKey: 'pink' },
  { id: 'div_kasir', name: 'KASIR', colorKey: 'cyan' },
  { id: 'div_tongseng', name: 'TONGSENG/BAKARAN', colorKey: 'purple' },
  { id: 'div_steling', name: 'STELING', colorKey: 'peach' },
  { id: 'div_gorengan', name: 'GORENGAN', colorKey: 'olive' },
  { id: 'div_minuman', name: 'MINUMAN', colorKey: 'lavender' },
  { id: 'div_preparation', name: 'PREPARATION', colorKey: 'sky' },
  { id: 'div_sambal', name: 'SAMBAL/CP', colorKey: 'orange' },
  { id: 'div_belanja', name: 'BELANJA', colorKey: 'dark' },
];

export const DEFAULT_SHIFT_DEFINITIONS: ShiftLegendDefinition[] = [
  { code: 'P', title: 'Pagi', hours: '07:45 s/d 16:00' },
  {
    code: 'S',
    title: 'Siang (Split)',
    hours: '12:00 s/d 15:00 (istirahat 3 jam), Masuk Lagi 18:00 s/d 22:00',
  },
  { code: 'M', title: 'Malam', hours: '13:45 s/d 22:00' },
  { code: 'S1', title: 'Siang', hours: '12:00 s/d 20:00' },
];

export const DIVISION_SHORT_LABELS: Record<string, string> = {
  div_display: 'DSP',
  div_delivery: 'DLV',
  div_kasir: 'KSR',
  div_tongseng: 'TGS',
  div_steling: 'STL',
  div_gorengan: 'GOR',
  div_minuman: 'MNM',
  div_preparation: 'PRP',
  div_sambal: 'SMB',
  div_belanja: 'BLJ',
};

export function getDivisionShortLabel(div: ShiftDivisionGroup): string {
  if (DIVISION_SHORT_LABELS[div.id]) return DIVISION_SHORT_LABELS[div.id];
  return div.name.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || 'BAG';
}

export const DIVISION_BANNER_CLASSES: Record<
  ShiftDivisionColorKey,
  { banner: string; cell: string; swatch: string }
> = {
  fuchsia: {
    banner: 'bg-[#f032e6] text-slate-950',
    cell: 'bg-[#f572ee] text-slate-950 font-bold hover:bg-[#f032e6]',
    swatch: 'bg-[#f032e6] border-fuchsia-700',
  },
  pink: {
    banner: 'bg-[#f7a8b8] text-slate-950',
    cell: 'bg-[#f7a8b8] text-slate-950 font-bold hover:bg-[#f28ca1]',
    swatch: 'bg-[#f7a8b8] border-rose-400',
  },
  cyan: {
    banner: 'bg-[#00f0ff] text-slate-950',
    cell: 'bg-[#00f0ff] text-slate-950 font-bold hover:bg-[#00d8e6]',
    swatch: 'bg-[#00f0ff] border-cyan-600',
  },
  purple: {
    banner: 'bg-[#9933ff] text-white',
    cell: 'bg-[#a855f7] text-white font-bold hover:bg-[#9333ea]',
    swatch: 'bg-[#9933ff] border-purple-800',
  },
  peach: {
    banner: 'bg-[#fde5cd] text-slate-950',
    cell: 'bg-[#fde5cd] text-slate-950 font-bold hover:bg-[#fbd3ab]',
    swatch: 'bg-[#fde5cd] border-amber-400',
  },
  olive: {
    banner: 'bg-[#6aa84f] text-slate-950',
    cell: 'bg-[#6aa84f] text-slate-950 font-bold hover:bg-[#5b9443]',
    swatch: 'bg-[#6aa84f] border-emerald-800',
  },
  lavender: {
    banner: 'bg-[#ead1dc] text-slate-950',
    cell: 'bg-[#ead1dc] text-slate-950 font-bold hover:bg-[#dfb9ca]',
    swatch: 'bg-[#ead1dc] border-pink-400',
  },
  sky: {
    banner: 'bg-[#b6d7eb] text-slate-950',
    cell: 'bg-[#b6d7eb] text-slate-950 font-bold hover:bg-[#9bc7e3]',
    swatch: 'bg-[#b6d7eb] border-sky-500',
  },
  orange: {
    banner: 'bg-[#ff9900] text-slate-950',
    cell: 'bg-[#ff9900] text-slate-950 font-bold hover:bg-[#e68a00]',
    swatch: 'bg-[#ff9900] border-orange-700',
  },
  dark: {
    banner: 'bg-[#0f172a] text-white',
    cell: 'bg-[#334155] text-white font-bold hover:bg-[#1e293b]',
    swatch: 'bg-[#0f172a] border-slate-950',
  },
};

const LEGACY_HIGHLIGHT_TO_DIVISION: Record<string, string> = {
  cyan: 'div_kasir',
  green: 'div_gorengan',
  amber: 'div_sambal',
};

export function getEffectiveAssignedDivisionId(
  cell?: ShiftScheduleCell,
  homeDivisionId?: string
): string | undefined {
  if (!cell || !cell.code || cell.code === 'OFF' || cell.code === 'BLK') {
    return undefined;
  }
  const resolved =
    cell.assignedDivisionId ||
    (cell.highlight ? LEGACY_HIGHLIGHT_TO_DIVISION[cell.highlight] : undefined);
  if (!resolved || (homeDivisionId && resolved === homeDivisionId)) {
    return undefined;
  }
  return resolved;
}

export interface ShiftCalendarDay {
  dateISO: string;
  dayNum: number;
  monthNum: number;
  yearNum: number;
  weekdayShort: string;
  inMonth: boolean;
}

export interface ShiftCalendarWeek {
  weekIndex: number;
  label: string;
  rangeLabel: string;
  days: ShiftCalendarDay[];
}

const WEEKDAY_NAMES_MON_FIRST = [
  'Sen',
  'Sel',
  'Rab',
  'Kam',
  'Jum',
  'Sab',
  'Ming',
];

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

function toISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getMonthCalendarWeeks(monthKey: string): ShiftCalendarWeek[] {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  const year = match ? Number(match[1]) : 2026;
  const monthIdx = match ? Number(match[2]) - 1 : 11;

  const firstOfMonth = new Date(year, monthIdx, 1);
  const lastOfMonth = new Date(year, monthIdx + 1, 0);

  // Convert JS getDay() (0=Sun..6=Sat) to Monday-first offset (0=Mon..6=Sun)
  const firstMonOffset = (firstOfMonth.getDay() + 6) % 7;
  const cursor = new Date(year, monthIdx, 1 - firstMonOffset);

  const weeks: ShiftCalendarWeek[] = [];
  let weekIdx = 0;

  while (cursor <= lastOfMonth || weekIdx === 0) {
    const days: ShiftCalendarDay[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(
        cursor.getFullYear(),
        cursor.getMonth(),
        cursor.getDate() + i
      );
      days.push({
        dateISO: toISO(d),
        dayNum: d.getDate(),
        monthNum: d.getMonth() + 1,
        yearNum: d.getFullYear(),
        weekdayShort: WEEKDAY_NAMES_MON_FIRST[i],
        inMonth: d.getMonth() === monthIdx && d.getFullYear() === year,
      });
    }

    const firstDay = days[0];
    const lastDay = days[6];
    const rangeLabel =
      firstDay.monthNum === lastDay.monthNum
        ? `${firstDay.dayNum}–${lastDay.dayNum} ${SHORT_MONTHS[firstDay.monthNum - 1]}`
        : `${firstDay.dayNum} ${SHORT_MONTHS[firstDay.monthNum - 1]}–${lastDay.dayNum} ${SHORT_MONTHS[lastDay.monthNum - 1]}`;

    weeks.push({
      weekIndex: weekIdx,
      label: `Minggu ${weekIdx + 1}`,
      rangeLabel,
      days,
    });

    cursor.setDate(cursor.getDate() + 7);
    weekIdx += 1;
  }

  return weeks;
}

function formatShortJoinDate(tglMasuk: string): string {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec((tglMasuk || '').trim());
  if (!m) return tglMasuk || '';
  const day = String(Number(m[1]));
  const mon = String(Number(m[2]));
  const yrShort = m[3].slice(2);
  if (Number(m[1]) >= 1 && Number(m[2]) >= 1) {
    return `${day}/${mon}/${yrShort}`;
  }
  return tglMasuk;
}

function shortEmployeeName(fullName: string): string {
  const upper = fullName.trim().toUpperCase();
  if (upper.includes('SHOLAHUDDIN')) return 'SHOLAHUDDIN';
  if (upper.includes('RIDWAN')) return 'RIDWAN';
  if (upper.includes('GIES SYALWA')) return 'SALWA';
  if (upper.includes('ARDIAN')) return 'ARDI';
  if (upper.includes('RADITYA')) return 'RADITIA';
  if (upper.includes('IHSAN')) return 'IHSAN';
  if (upper.includes('PEBI')) return 'PEBI';
  if (upper.includes('INDAH')) return 'INDAH';
  if (upper.includes('FAREZ')) return 'FAREZ';
  const first = upper.split(/\s+/)[0] || upper;
  return first;
}

const KNOWN_STATION_BY_NAME: Record<string, string> = {
  DESTY: 'div_display',
  NAZWA: 'div_display',
  ARYA: 'div_delivery',
  ZULFIKRI: 'div_delivery',
  DANI: 'div_delivery',
  PUPUT: 'div_kasir',
  MUTYA: 'div_kasir',
  PEBI: 'div_kasir',
  INDAH: 'div_kasir',
  EKO: 'div_tongseng',
  ANISA: 'div_tongseng',
  ARDI: 'div_tongseng',
  FAREZ: 'div_tongseng',
  MELAN: 'div_steling',
  CIKA: 'div_steling',
  IHSAN: 'div_gorengan',
  AZKA: 'div_gorengan',
  FAZAR: 'div_gorengan',
  TAUFIK: 'div_minuman',
  SALWA: 'div_minuman',
  HASNA: 'div_minuman',
  RADITIA: 'div_preparation',
  PICKY: 'div_preparation',
  TEDI: 'div_preparation',
  WOWO: 'div_preparation',
  RIZAL: 'div_sambal',
  HENDRA: 'div_sambal',
  ENCEP: 'div_belanja',
};

export function inferDivisionIdForEmployee(
  nama: string,
  bagian: string
): string {
  const short = shortEmployeeName(nama);
  if (KNOWN_STATION_BY_NAME[short]) {
    return KNOWN_STATION_BY_NAME[short];
  }

  const b = (bagian || '').toLowerCase();
  if (b.includes('display') || b === 'cs') return 'div_display';
  if (b.includes('delivery')) return 'div_delivery';
  if (b.includes('kasir')) return 'div_kasir';
  if (b.includes('tongseng') || b.includes('bakaran')) return 'div_tongseng';
  if (b.includes('stel')) return 'div_steling';
  if (b.includes('goreng')) return 'div_gorengan';
  if (b.includes('minum')) return 'div_minuman';
  if (b.includes('prepare') || b.includes('prep')) return 'div_preparation';
  if (b.includes('sambal')) return 'div_sambal';
  if (b.includes('belanja')) return 'div_belanja';
  return 'div_preparation';
}

function shouldExcludeFromFloorShift(emp: PimpinanPayrollEmployee): boolean {
  const role = (emp.bagian || '').trim().toLowerCase();
  if (
    role === 'pimpinan' ||
    role === 'kepala produksi' ||
    role === 'bendahara'
  ) {
    return true;
  }
  const status = `${emp.masaKerja || ''} ${emp.keteranganKontrak || ''}`;
  if (/resign|keluar/i.test(status)) {
    return true;
  }
  return false;
}

export function buildRosterFromEmployees(
  employees: PimpinanPayrollEmployee[],
  divisions: ShiftDivisionGroup[] = DEFAULT_SHIFT_DIVISIONS
): ShiftScheduleRosterRow[] {
  const divOrder = new Map(divisions.map((d, idx) => [d.id, idx]));
  const eligible = employees.filter((e) => !shouldExcludeFromFloorShift(e));

  const mapped = eligible.map((emp) => ({
    emp,
    shortNama: shortEmployeeName(emp.nama),
    divisionId: inferDivisionIdForEmployee(emp.nama, emp.bagian),
  }));

  mapped.sort((a, b) => {
    const da = divOrder.get(a.divisionId) ?? 99;
    const db = divOrder.get(b.divisionId) ?? 99;
    if (da !== db) return da - db;
    return 0;
  });

  let counter = 1;
  return mapped.map((item) => {
    const isBelanja = item.divisionId === 'div_belanja';
    const noLabel = isBelanja ? '' : String(counter++);
    return {
      id: `sr_${item.emp.id}`,
      employeeId: item.emp.id,
      noLabel,
      nama: item.shortNama,
      tglMasuk: formatShortJoinDate(item.emp.tglMasuk),
      divisionId: item.divisionId,
    };
  });
}

function makeDecWeekCells(
  startDay: number,
  sequence: Array<
    | ShiftCode
    | {
        code: ShiftCode;
        highlight?: ShiftHighlightColor;
        assignedDivisionId?: string;
      }
  >
): Record<string, ShiftScheduleCell> {
  const out: Record<string, ShiftScheduleCell> = {};
  for (let i = 0; i < sequence.length; i++) {
    const day = startDay + i;
    const dateISO = `2026-12-${String(day).padStart(2, '0')}`;
    const entry = sequence[i];
    if (typeof entry === 'string') {
      if (entry !== '') out[dateISO] = { code: entry };
    } else if (entry.code !== '') {
      out[dateISO] = {
        code: entry.code,
        ...(entry.highlight ? { highlight: entry.highlight } : {}),
        ...(entry.assignedDivisionId
          ? { assignedDivisionId: entry.assignedDivisionId }
          : {}),
      };
    }
  }
  return out;
}

function createDecember2026SeedJadwalSif(
  employees: PimpinanPayrollEmployee[]
): PimpinanJadwalSifData {
  const findEmpId = (shortName: string): string | undefined => {
    const target = shortName.toUpperCase();
    return employees.find((e) => {
      const upper = e.nama.toUpperCase();
      if (target === 'SALWA') return upper.includes('SYALWA');
      if (target === 'ARDI') return upper.includes('ARDIAN');
      if (target === 'RADITIA') return upper.includes('RADITYA');
      return upper.startsWith(target) || upper.includes(target);
    })?.id;
  };

  const roster: ShiftScheduleRosterRow[] = [
    // DISPLAY/CS
    {
      id: 'sr_dec_desty',
      employeeId: findEmpId('DESTY'),
      noLabel: '1',
      nama: 'DESTY',
      tglMasuk: '29/12/25',
      divisionId: 'div_display',
    },
    {
      id: 'sr_dec_nazwa',
      employeeId: findEmpId('NAZWA'),
      noLabel: '2',
      nama: 'NAZWA',
      tglMasuk: '14/09/26',
      divisionId: 'div_display',
    },
    // DELIVERY/CS
    {
      id: 'sr_dec_arya',
      employeeId: findEmpId('ARYA'),
      noLabel: '3',
      nama: 'ARYA',
      tglMasuk: '8/8/2026',
      divisionId: 'div_delivery',
    },
    {
      id: 'sr_dec_zulfikri',
      employeeId: findEmpId('ZULFIKRI'),
      noLabel: '4',
      nama: 'ZULFIKRI',
      tglMasuk: '20/11/2026',
      divisionId: 'div_delivery',
    },
    // KASIR
    {
      id: 'sr_dec_puput',
      employeeId: findEmpId('PUPUT'),
      noLabel: '5',
      nama: 'PUPUT',
      tglMasuk: '16/12/26',
      divisionId: 'div_kasir',
    },
    {
      id: 'sr_dec_mutya',
      employeeId: findEmpId('MUTYA'),
      noLabel: '6',
      nama: 'MUTYA',
      tglMasuk: '10/5/26',
      divisionId: 'div_kasir',
    },
    // TONGSENG/BAKARAN
    {
      id: 'sr_dec_eko',
      employeeId: findEmpId('EKO'),
      noLabel: '7',
      nama: 'EKO',
      tglMasuk: '8/12/25',
      divisionId: 'div_tongseng',
    },
    {
      id: 'sr_dec_anisa',
      employeeId: findEmpId('ANISA'),
      noLabel: '8',
      nama: 'ANISA',
      tglMasuk: '8/1/26',
      divisionId: 'div_tongseng',
    },
    {
      id: 'sr_dec_ardi',
      employeeId: findEmpId('ARDI'),
      noLabel: '9',
      nama: 'ARDI',
      tglMasuk: '27/7/26',
      divisionId: 'div_tongseng',
    },
    // STELING
    {
      id: 'sr_dec_melan',
      employeeId: findEmpId('MELAN'),
      noLabel: '10',
      nama: 'MELAN',
      tglMasuk: '18/1/26',
      divisionId: 'div_steling',
    },
    {
      id: 'sr_dec_cika',
      employeeId: findEmpId('CIKA'),
      noLabel: '11',
      nama: 'CIKA',
      tglMasuk: '2/2/26',
      divisionId: 'div_steling',
    },
    // GORENGAN
    {
      id: 'sr_dec_ihsan',
      employeeId: findEmpId('IHSAN'),
      noLabel: '12',
      nama: 'IHSAN',
      tglMasuk: '29/12/25',
      divisionId: 'div_gorengan',
    },
    {
      id: 'sr_dec_azka',
      employeeId: findEmpId('AZKA'),
      noLabel: '13',
      nama: 'AZKA',
      tglMasuk: '21/11/2026',
      divisionId: 'div_gorengan',
    },
    // MINUMAN
    {
      id: 'sr_dec_taufik',
      employeeId: findEmpId('TAUFIK'),
      noLabel: '14',
      nama: 'TAUFIK',
      tglMasuk: '29/12/25',
      divisionId: 'div_minuman',
    },
    {
      id: 'sr_dec_salwa',
      employeeId: findEmpId('SALWA'),
      noLabel: '15',
      nama: 'SALWA',
      tglMasuk: '29/12/25',
      divisionId: 'div_minuman',
    },
    {
      id: 'sr_dec_hasna',
      employeeId: findEmpId('HASNA'),
      noLabel: '16',
      nama: 'HASNA',
      tglMasuk: '29/12/25',
      divisionId: 'div_minuman',
    },
    // PREPARATION
    {
      id: 'sr_dec_raditia',
      employeeId: findEmpId('RADITIA'),
      noLabel: '17',
      nama: 'RADITIA',
      tglMasuk: '29/12/25',
      divisionId: 'div_preparation',
    },
    {
      id: 'sr_dec_picky',
      employeeId: findEmpId('PICKY'),
      noLabel: '18',
      nama: 'PICKY',
      tglMasuk: '1/9/2026',
      divisionId: 'div_preparation',
    },
    {
      id: 'sr_dec_tedi',
      employeeId: findEmpId('TEDI'),
      noLabel: '19',
      nama: 'TEDI',
      tglMasuk: '8/12/25',
      divisionId: 'div_preparation',
    },
    {
      id: 'sr_dec_wowo',
      employeeId: findEmpId('WOWO'),
      noLabel: '20',
      nama: 'WOWO',
      tglMasuk: '1/3/26',
      divisionId: 'div_preparation',
    },
    // SAMBAL/CP
    {
      id: 'sr_dec_rizal',
      employeeId: findEmpId('RIZAL'),
      noLabel: '21',
      nama: 'RIZAL',
      tglMasuk: '8/12/25',
      divisionId: 'div_sambal',
    },
    {
      id: 'sr_dec_hendra',
      employeeId: findEmpId('HENDRA'),
      noLabel: '22',
      nama: 'HENDRA',
      tglMasuk: '15/9/26',
      divisionId: 'div_sambal',
    },
    // BELANJA
    {
      id: 'sr_dec_encep',
      employeeId: findEmpId('ENCEP'),
      noLabel: '',
      nama: 'ENCEP',
      tglMasuk: '29/12/25',
      divisionId: 'div_belanja',
    },
  ];

  // Exact cells from user's screenshot: Week 2 (7-13 Des) & Week 3 (14-20 Des)
  const cells: Record<string, Record<string, ShiftScheduleCell>> = {
    sr_dec_desty: makeDecWeekCells(14, ['S1', 'OFF', 'S1', 'S1', 'M', 'M', 'M']),
    sr_dec_nazwa: makeDecWeekCells(14, [
      { code: 'M', assignedDivisionId: 'div_kasir' },
      'S1',
      'OFF',
      'M',
      'S1',
      'S1',
      'S1',
    ]),
    sr_dec_arya: makeDecWeekCells(14, ['P', 'P', 'P', 'P', 'OFF', 'M', 'M']),
    sr_dec_zulfikri: makeDecWeekCells(14, ['M', 'M', 'M', 'OFF', 'P', 'P', 'P']),
    sr_dec_puput: makeDecWeekCells(14, ['OFF', 'OFF', 'M', 'M', 'M', 'M', 'M']),
    sr_dec_mutya: makeDecWeekCells(14, ['P', 'P', 'P', 'P', 'OFF', 'P', 'P']),
    sr_dec_eko: {
      ...makeDecWeekCells(7, ['M', 'M', 'M', 'M', 'M', 'M', 'OFF']),
      ...makeDecWeekCells(14, ['P', 'P', 'P', 'P', 'P', 'P', 'OFF']),
    },
    sr_dec_anisa: {
      ...makeDecWeekCells(7, ['OFF', 'P', 'P', 'P', 'P', 'P', 'P']),
      ...makeDecWeekCells(14, ['OFF', 'M', 'M', 'M', 'M', 'M', 'M']),
    },
    sr_dec_ardi: {
      ...makeDecWeekCells(7, [
        'P',
        'OFF',
        'OFF',
        { code: 'P', assignedDivisionId: 'div_gorengan' },
        { code: 'P', assignedDivisionId: 'div_gorengan' },
        'P',
        'M',
      ]),
      ...makeDecWeekCells(14, [
        'M',
        'BLK',
        'BLK',
        { code: 'M', assignedDivisionId: 'div_gorengan' },
        { code: 'M', assignedDivisionId: 'div_gorengan' },
        'P',
        'P',
      ]),
    },
    sr_dec_melan: {
      ...makeDecWeekCells(7, ['P', 'P', 'P', 'P', 'M', 'M', 'OFF']),
      ...makeDecWeekCells(14, ['M', 'M', 'M', 'M', 'M', 'M', 'OFF']),
    },
    sr_dec_cika: {
      ...makeDecWeekCells(7, ['M', 'M', 'M', 'M', 'OFF', 'P', 'P']),
      ...makeDecWeekCells(14, ['P', 'P', 'P', 'P', 'P', 'OFF', 'M']),
    },
    sr_dec_ihsan: {
      ...makeDecWeekCells(7, ['P', 'P', 'P', 'OFF', 'M', 'M', 'M']),
      ...makeDecWeekCells(14, ['M', 'M', 'M', 'M', 'OFF', 'P', 'P']),
    },
    sr_dec_azka: {
      ...makeDecWeekCells(7, ['M', 'M', 'M', 'M', 'OFF', 'P', 'P']),
      ...makeDecWeekCells(14, ['P', 'P', 'P', 'P', 'OFF', 'M', 'M']),
    },
    sr_dec_taufik: {
      ...makeDecWeekCells(7, ['OFF', 'P', 'P', 'P', 'M', 'M', 'M']),
      ...makeDecWeekCells(14, ['OFF', 'P', 'P', 'P', 'P', 'P', 'P']),
    },
    sr_dec_salwa: {
      ...makeDecWeekCells(7, ['P', 'M', 'OFF', 'P', 'P', 'P', 'P']),
      ...makeDecWeekCells(14, ['P', 'M', 'OFF', 'M', 'M', 'M', 'M']),
    },
    sr_dec_hasna: {
      ...makeDecWeekCells(7, [
        'M',
        { code: 'M', assignedDivisionId: 'div_kasir' },
        'M',
        'OFF',
        'P',
        { code: 'P', assignedDivisionId: 'div_kasir' },
        'M',
      ]),
      ...makeDecWeekCells(14, [
        'M',
        { code: 'M', assignedDivisionId: 'div_kasir' },
        'M',
        'BLK',
        { code: 'P', assignedDivisionId: 'div_kasir' },
        'P',
        'P',
      ]),
    },
    sr_dec_raditia: {
      ...makeDecWeekCells(7, [
        'OFF',
        'P',
        'M',
        'M',
        'M',
        { code: 'P', assignedDivisionId: 'div_sambal' },
        { code: 'P', assignedDivisionId: 'div_sambal' },
      ]),
      ...makeDecWeekCells(14, [
        'OFF',
        'P',
        'P',
        'P',
        { code: 'M', assignedDivisionId: 'div_sambal' },
        { code: 'M', assignedDivisionId: 'div_sambal' },
        { code: 'M', assignedDivisionId: 'div_sambal' },
      ]),
    },
    sr_dec_picky: {
      ...makeDecWeekCells(7, ['P', 'OFF', 'P', 'P', 'P', 'P', 'P']),
      ...makeDecWeekCells(14, ['P', 'OFF', 'P', 'M', 'M', 'M', 'M']),
    },
    sr_dec_tedi: {
      ...makeDecWeekCells(7, ['M', 'M', 'OFF', 'P', 'P', 'P', 'P']),
      ...makeDecWeekCells(14, ['P', 'P', 'OFF', 'P', 'P', 'P', 'P']),
    },
    sr_dec_wowo: {
      ...makeDecWeekCells(7, ['P', 'P', 'P', 'OFF', 'M', 'M', 'M']),
      ...makeDecWeekCells(14, ['M', 'M', 'M', 'OFF', 'P', 'P', 'P']),
    },
    sr_dec_rizal: {
      ...makeDecWeekCells(7, ['P', 'P', 'P', 'P', 'P', 'OFF', 'M']),
      ...makeDecWeekCells(14, ['M', 'M', 'M', 'M', 'OFF', 'P', 'P']),
    },
    sr_dec_hendra: {
      ...makeDecWeekCells(7, ['M', 'M', 'M', 'M', 'M', 'M', 'OFF']),
      ...makeDecWeekCells(14, ['P', 'P', 'P', 'P', 'P', 'M', 'OFF']),
    },
    sr_dec_encep: makeDecWeekCells(14, ['', 'OFF', '', '', '', '', '']),
  };

  const notes: ShiftScheduleNote[] = [
    {
      id: 'sn_dec_w2_1',
      weekIndex: 1,
      tanggal: '11',
      namaKaryawan: 'ENCEP',
      kategori: 'lembur',
      durasiJam: 3,
      catatan: 'lembur 3 jam tgl 11',
    },
    {
      id: 'sn_dec_w2_2',
      weekIndex: 1,
      tanggal: '12',
      namaKaryawan: 'HENDRA',
      kategori: 'lembur',
      durasiJam: 2,
      catatan: 'lembur 2 jam tgl 12',
    },
    {
      id: 'sn_dec_w3_1',
      weekIndex: 2,
      tanggal: '18',
      namaKaryawan: 'NAZWA',
      kategori: 'jam_khusus',
      durasiJam: 0,
      catatan: 'Tgl 18 (10:00-20:00, Istirahat 2 jam)',
    },
    {
      id: 'sn_dec_w3_2',
      weekIndex: 2,
      tanggal: '18',
      namaKaryawan: 'ANISA',
      kategori: 'lembur',
      durasiJam: 2,
      catatan: "tgl 18 Lembur 2 Jam (Backup jum'atan)",
    },
    {
      id: 'sn_dec_w3_3',
      weekIndex: 2,
      tanggal: '18',
      namaKaryawan: 'SALWA',
      kategori: 'lembur',
      durasiJam: 2,
      catatan: "tgl 18 Lembur 2 Jam (Backup jum'atan)",
    },
  ];

  return {
    divisions: DEFAULT_SHIFT_DIVISIONS.map((d) => ({ ...d })),
    roster,
    cells,
    notes,
    shiftDefinitions: DEFAULT_SHIFT_DEFINITIONS.map((s) => ({ ...s })),
  };
}

export function createDefaultJadwalSifForMonth(
  monthKey: string,
  employees: PimpinanPayrollEmployee[]
): PimpinanJadwalSifData {
  if (monthKey === '2026-12') {
    return createDecember2026SeedJadwalSif(employees);
  }
  return {
    divisions: DEFAULT_SHIFT_DIVISIONS.map((d) => ({ ...d })),
    roster: buildRosterFromEmployees(employees, DEFAULT_SHIFT_DIVISIONS),
    cells: {},
    notes: [],
    shiftDefinitions: DEFAULT_SHIFT_DEFINITIONS.map((s) => ({ ...s })),
  };
}

export function ensureJadwalSif(
  monthData: PimpinanPayrollMonthData
): PimpinanJadwalSifData {
  if (monthData.absensi.jadwalSif) {
    return {
      divisions:
        monthData.absensi.jadwalSif.divisions.length > 0
          ? monthData.absensi.jadwalSif.divisions
          : DEFAULT_SHIFT_DIVISIONS,
      roster: monthData.absensi.jadwalSif.roster ?? [],
      cells: monthData.absensi.jadwalSif.cells ?? {},
      notes: monthData.absensi.jadwalSif.notes ?? [],
      shiftDefinitions:
        monthData.absensi.jadwalSif.shiftDefinitions &&
        monthData.absensi.jadwalSif.shiftDefinitions.length > 0
          ? monthData.absensi.jadwalSif.shiftDefinitions
          : DEFAULT_SHIFT_DEFINITIONS,
    };
  }
  return createDefaultJadwalSifForMonth(
    monthData.monthKey,
    monthData.employees
  );
}

export function buildJadwalSifExcelRows(
  monthData: PimpinanPayrollMonthData,
  weekFilter: number | 'all' = 'all'
): ExcelCell[][] {
  const jadwal = ensureJadwalSif(monthData);
  const weeks = getMonthCalendarWeeks(monthData.monthKey);
  const targetWeeks =
    weekFilter === 'all'
      ? weeks
      : weeks.filter((w) => w.weekIndex === weekFilter);

  const rows: ExcelCell[][] = [
    ['JADWAL SIF KARYAWAN — PENYETAN 234'],
    ['Bulan', formatMonthLabel(monthData.monthKey)],
    [],
  ];

  for (const wk of targetWeeks) {
    rows.push([
      `${wk.label} (${wk.rangeLabel})`,
      '',
      '',
      ...wk.days.map((d) => `${d.weekdayShort} ${d.dayNum}`),
    ]);
    rows.push([
      'No',
      'NAMA',
      'Tgl Masuk',
      ...wk.days.map((d) => d.dayNum),
    ]);

    for (const div of jadwal.divisions) {
      const divRoster = jadwal.roster.filter((r) => r.divisionId === div.id);
      if (divRoster.length === 0) continue;
      rows.push([div.name]);
      for (const r of divRoster) {
        const empCells = jadwal.cells[r.id] ?? {};
        rows.push([
          r.noLabel,
          r.nama,
          r.tglMasuk,
          ...wk.days.map((d) => {
            const c = empCells[d.dateISO];
            if (!c || !c.code) return '';
            if (c.code === 'OFF') return 'OFF';
            if (c.code === 'BLK') return '-';
            const assignedDivId = getEffectiveAssignedDivisionId(
              c,
              r.divisionId
            );
            if (assignedDivId) {
              const targetDiv = jadwal.divisions.find(
                (dv) => dv.id === assignedDivId
              );
              if (targetDiv) return `${c.code} (${targetDiv.name})`;
            }
            return c.code;
          }),
        ]);
      }
    }

    const wkNotes = jadwal.notes.filter((n) => n.weekIndex === wk.weekIndex);
    if (wkNotes.length > 0) {
      rows.push([]);
      rows.push(['Catatan Jadwal & Lembur']);
      for (const n of wkNotes) {
        rows.push([
          n.tanggal ? `Tgl ${n.tanggal}` : '-',
          n.namaKaryawan,
          n.durasiJam > 0 ? `${n.durasiJam} jam` : '-',
          n.catatan,
        ]);
      }
    }
    rows.push([]);
  }

  const defs = jadwal.shiftDefinitions ?? DEFAULT_SHIFT_DEFINITIONS;
  rows.push(['KETERANGAN SHIFT']);
  for (const def of defs) {
    rows.push([def.code, `${def.title} — ${def.hours}`]);
  }
  rows.push(['OFF', 'Merah (Libur)']);
  rows.push(['BLK', 'Hitam (Non-Aktif / Tidak Sif)']);
  rows.push([
    'Warna Sel',
    'Karyawan bertugas di luar bagian normalnya (sesuai warna bagian tujuan)',
  ]);

  return rows;
}

export function exportJadwalSifToExcel(
  monthData: PimpinanPayrollMonthData,
  weekFilter: number | 'all' = 'all'
): void {
  const rows = buildJadwalSifExcelRows(monthData, weekFilter);
  const suffix =
    weekFilter === 'all' ? 'full' : `minggu-${Number(weekFilter) + 1}`;
  exportRowsToExcel(
    `jadwal-sif-penyetan234-${monthData.monthKey}-${suffix}.xlsx`,
    [{ name: 'Jadwal Sif', rows }]
  );
}
