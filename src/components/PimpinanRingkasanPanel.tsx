import React, { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Clock,
  FileSpreadsheet,
  TrendingUp,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import { formatMonthLabel } from '../data/catalog';
import { computeEmployeePayroll } from '../data/pimpinanPayrollCatalog';
import {
  PimpinanPayrollEmployee,
  PimpinanPayrollStore,
} from '../types';
import { ExcelCell, exportRowsToExcel } from '../utils/excel';
import { formatRupiah } from '../utils/format';

interface PimpinanRingkasanPanelProps {
  allMonthsStore: PimpinanPayrollStore;
  selectedMonthKey: string;
  onSelectMonth: (monthKey: string) => void;
  searchTerm: string;
  onResetSearch: () => void;
}

type RingkasanScope = 'all' | 'selected';
type TurnoverFilter = 'all' | 'masuk' | 'keluar';
type RaiseFilter = 'kenaikan_gaji' | 'lepas_training' | 'tunjangan' | 'all';
type OpsRankingTab = 'lembur' | 'disiplin' | 'kasbon';

interface TurnoverEvent {
  id: string;
  monthKey: string;
  type: 'masuk' | 'keluar';
  subType: string;
  nama: string;
  bagian: string;
  tanggalInfo: string;
  gajiPokok: number;
  keterangan: string;
}

interface SalaryChangeEvent {
  id: string;
  monthKey: string;
  prevMonthKey: string;
  category: 'kenaikan_gaji' | 'lepas_training' | 'tunjangan' | 'penyesuaian_turun';
  categoryLabel: string;
  nama: string;
  bagian: string;
  prevPokok: number;
  currPokok: number;
  diffPokok: number;
  pctPokok: number;
  prevTunj: number;
  currTunj: number;
  diffTunj: number;
  kontrakPrev: number;
  kontrakCurr: number;
}

interface MonthlyMetricRow {
  monthKey: string;
  totalEmployees: number;
  activeEmployees: number;
  masukCount: number;
  keluarCount: number;
  kenaikanMurniCount: number;
  lepasTrainingCount: number;
  lemburJam: number;
  lemburEventsCount: number;
  lemburRp: number;
  tglMerahRp: number;
  totalLemburCost: number;
  sakitCount: number;
  izinCount: number;
  alfaCount: number;
  telatCount: number;
  potDisiplin: number;
  potBon: number;
  gajiPokok: number;
  gajiKotor: number;
  totalPotongan: number;
  gajiBersih: number;
  asumsiOmset: number;
  pctTotal: number;
  naskotTotal: number;
}

interface EmployeeAggregateRow {
  canonName: string;
  nama: string;
  bagian: string;
  monthsCount: number;
  lemburJam: number;
  lemburRp: number;
  tglMerahRp: number;
  totalLemburCost: number;
  sakitCount: number;
  izinCount: number;
  alfaCount: number;
  telatCount: number;
  potDisiplin: number;
  potBon: number;
  potHutang: number;
  latestSaldoHutKry: number;
  latestGajiPokok: number;
  isActiveLatest: boolean;
}

function normalizeName(raw: string): string {
  return (raw || '').trim().replace(/\s+/g, ' ').toUpperCase();
}

function isResignFlagged(emp: PimpinanPayrollEmployee): boolean {
  return /resign|keluar/i.test(emp.masaKerja || '') ||
    /resign|keluar/i.test(emp.keteranganKontrak || '');
}

function getJoinMonthKey(tglMasuk: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec((tglMasuk || '').trim());
  if (!m) return null;
  return `${m[3]}-${m[2]}`;
}

function fmtCompactRp(val: number): string {
  const abs = Math.abs(val);
  if (abs >= 1_000_000_000) {
    return `Rp ${(val / 1_000_000_000).toFixed(2).replace('.', ',')} M`;
  }
  if (abs >= 1_000_000) {
    return `Rp ${(val / 1_000_000).toFixed(1).replace('.', ',')} jt`;
  }
  return formatRupiah(val);
}

export const PimpinanRingkasanPanel: React.FC<PimpinanRingkasanPanelProps> = ({
  allMonthsStore,
  selectedMonthKey,
  onSelectMonth,
  searchTerm,
  onResetSearch,
}) => {
  const [scope, setScope] = useState<RingkasanScope>('all');
  const [turnoverFilter, setTurnoverFilter] = useState<TurnoverFilter>('all');
  const [raiseFilter, setRaiseFilter] = useState<RaiseFilter>('kenaikan_gaji');
  const [opsTab, setOpsTab] = useState<OpsRankingTab>('lembur');

  const sortedMonthKeys = useMemo(
    () => Object.keys(allMonthsStore).sort((a, b) => a.localeCompare(b)),
    [allMonthsStore]
  );

  const analytics = useMemo(() => {
    const monthlyRows: MonthlyMetricRow[] = [];
    const turnoverEvents: TurnoverEvent[] = [];
    const salaryChanges: SalaryChangeEvent[] = [];
    const seenPreviously = new Set<string>();

    for (let i = 0; i < sortedMonthKeys.length; i++) {
      const mk = sortedMonthKeys[i];
      const monthData = allMonthsStore[mk];
      if (!monthData) continue;

      const prevMk = i > 0 ? sortedMonthKeys[i - 1] : null;
      const prevData = prevMk ? allMonthsStore[prevMk] : null;
      const prevMap = new Map<string, PimpinanPayrollEmployee>();
      if (prevData) {
        for (const pe of prevData.employees) {
          prevMap.set(normalizeName(pe.nama), pe);
        }
      }

      const currMap = new Map<string, PimpinanPayrollEmployee>();
      for (const ce of monthData.employees) {
        currMap.set(normalizeName(ce.nama), ce);
      }

      let gajiPokok = 0;
      let lemburRp = 0;
      let tglMerahRp = 0;
      let gajiKotor = 0;
      let totalPotongan = 0;
      let gajiBersih = 0;
      let tunjJamkes = 0;
      let lemburJam = 0;
      let sakitCount = 0;
      let izinCount = 0;
      let alfaCount = 0;
      let telatCount = 0;
      let potDisiplin = 0;
      let potBon = 0;
      let naskotTotal = 0;
      let activeEmployees = 0;

      let masukCount = 0;
      let keluarCount = 0;
      let kenaikanMurniCount = 0;
      let lepasTrainingCount = 0;

      const addedMasukThisMonth = new Set<string>();

      for (const emp of monthData.employees) {
        const canon = normalizeName(emp.nama);
        const calc = computeEmployeePayroll(emp);
        const resignFlag = isResignFlagged(emp);
        if (!resignFlag) activeEmployees += 1;

        gajiPokok += emp.gajiPokok;
        lemburRp += emp.lemburRp;
        tglMerahRp += emp.tglMerahRp;
        gajiKotor += calc.gajiKotor;
        totalPotongan += calc.totalPotongan;
        gajiBersih += calc.gajiBersih;
        tunjJamkes += emp.tunjJamkes;
        lemburJam += emp.cntLembur;
        sakitCount += emp.cntSd + emp.cntSnd;
        izinCount += emp.cntIzin;
        alfaCount += emp.cntAlfa;
        telatCount += emp.cntTlt;
        potDisiplin +=
          emp.potHari +
          emp.potJam +
          emp.potTelat +
          emp.potSakit +
          emp.potIjin +
          emp.potAlfa;
        potBon += emp.potBon;
        naskotTotal += emp.naskotCount || 0;

        // 1. Masuk detection (by tglMasuk in this month OR newly appearing vs prev month)
        const joinMk = getJoinMonthKey(emp.tglMasuk);
        const isNewByTgl = joinMk === mk;
        const isNewByDiff = prevData !== null && !prevMap.has(canon);

        if (isNewByTgl || isNewByDiff) {
          addedMasukThisMonth.add(canon);
          masukCount += 1;
          const isReturning = !isNewByTgl && seenPreviously.has(canon);
          turnoverEvents.push({
            id: `in_${mk}_${canon}`,
            monthKey: mk,
            type: 'masuk',
            subType: isReturning ? 'Aktif Kembali' : 'Karyawan Masuk',
            nama: emp.nama,
            bagian: emp.bagian || '-',
            tanggalInfo: emp.tglMasuk || formatMonthLabel(mk),
            gajiPokok: emp.gajiPokok,
            keterangan: isReturning
              ? 'Kembali tercatat aktif di daftar gaji'
              : emp.tglMasuk
                ? `Tanggal masuk ${emp.tglMasuk}`
                : `Mulai tercatat ${formatMonthLabel(mk)}`,
          });
        }

        // 2. Keluar detection (explicit RESIGN/KELUAR flag in current month)
        if (resignFlag) {
          keluarCount += 1;
          turnoverEvents.push({
            id: `out_flag_${mk}_${canon}`,
            monthKey: mk,
            type: 'keluar',
            subType: /keluar/i.test(emp.masaKerja || '')
              ? 'Keluar'
              : 'Resign',
            nama: emp.nama,
            bagian: emp.bagian || '-',
            tanggalInfo: emp.tglMasuk ? `Masuk ${emp.tglMasuk}` : '-',
            gajiPokok: emp.gajiPokok,
            keterangan:
              emp.keteranganKontrak ||
              `Berhenti di bulan ${formatMonthLabel(mk)}`,
          });
        }

        // 3. Salary change detection vs previous month
        if (prevData && prevMk) {
          const prevEmp = prevMap.get(canon);
          if (prevEmp && !resignFlag) {
            const prevCalc = computeEmployeePayroll(prevEmp);
            const prevTunjExJamkes =
              prevCalc.totalTunjangan - prevEmp.tunjJamkes;
            const currTunjExJamkes = calc.totalTunjangan - emp.tunjJamkes;
            const diffPokok = emp.gajiPokok - prevEmp.gajiPokok;
            const diffTunj = currTunjExJamkes - prevTunjExJamkes;
            const pctPokok =
              prevEmp.gajiPokok > 0
                ? (diffPokok / prevEmp.gajiPokok) * 100
                : 0;

            const prevWasJoinMonth = getJoinMonthKey(prevEmp.tglMasuk) === prevMk;
            const graduatedTraining =
              prevEmp.kontrakKe === 0 && emp.kontrakKe >= 1;

            if (diffPokok > 0) {
              const isTrainingGrad = prevWasJoinMonth || graduatedTraining;
              if (isTrainingGrad) {
                lepasTrainingCount += 1;
              } else {
                kenaikanMurniCount += 1;
              }
              salaryChanges.push({
                id: `sal_${mk}_${canon}`,
                monthKey: mk,
                prevMonthKey: prevMk,
                category: isTrainingGrad ? 'lepas_training' : 'kenaikan_gaji',
                categoryLabel: isTrainingGrad
                  ? 'Lepas Training / Penuh'
                  : 'Kenaikan Gaji',
                nama: emp.nama,
                bagian: emp.bagian || prevEmp.bagian || '-',
                prevPokok: prevEmp.gajiPokok,
                currPokok: emp.gajiPokok,
                diffPokok,
                pctPokok,
                prevTunj: prevTunjExJamkes,
                currTunj: currTunjExJamkes,
                diffTunj,
                kontrakPrev: prevEmp.kontrakKe,
                kontrakCurr: emp.kontrakKe,
              });
            } else if (diffPokok < 0) {
              salaryChanges.push({
                id: `sal_dn_${mk}_${canon}`,
                monthKey: mk,
                prevMonthKey: prevMk,
                category: 'penyesuaian_turun',
                categoryLabel: 'Penyesuaian / Prorata',
                nama: emp.nama,
                bagian: emp.bagian || prevEmp.bagian || '-',
                prevPokok: prevEmp.gajiPokok,
                currPokok: emp.gajiPokok,
                diffPokok,
                pctPokok,
                prevTunj: prevTunjExJamkes,
                currTunj: currTunjExJamkes,
                diffTunj,
                kontrakPrev: prevEmp.kontrakKe,
                kontrakCurr: emp.kontrakKe,
              });
            } else if (diffTunj > 0) {
              salaryChanges.push({
                id: `tunj_${mk}_${canon}`,
                monthKey: mk,
                prevMonthKey: prevMk,
                category: 'tunjangan',
                categoryLabel: 'Kenaikan Tunjangan',
                nama: emp.nama,
                bagian: emp.bagian || prevEmp.bagian || '-',
                prevPokok: prevEmp.gajiPokok,
                currPokok: emp.gajiPokok,
                diffPokok: 0,
                pctPokok: 0,
                prevTunj: prevTunjExJamkes,
                currTunj: currTunjExJamkes,
                diffTunj,
                kontrakPrev: prevEmp.kontrakKe,
                kontrakCurr: emp.kontrakKe,
              });
            }
          }
        }
      }

      // 4. Keluar detection for employees present in prevMk (not flagged RESIGN there) & missing in mk
      if (prevData && prevMk) {
        for (const pe of prevData.employees) {
          const canon = normalizeName(pe.nama);
          if (!currMap.has(canon) && !isResignFlagged(pe)) {
            keluarCount += 1;
            turnoverEvents.push({
              id: `out_abs_${mk}_${canon}`,
              monthKey: mk,
              type: 'keluar',
              subType: 'Tidak Aktif',
              nama: pe.nama,
              bagian: pe.bagian || '-',
              tanggalInfo: pe.tglMasuk ? `Masuk ${pe.tglMasuk}` : '-',
              gajiPokok: pe.gajiPokok,
              keterangan: `Terakhir aktif di ${formatMonthLabel(prevMk)}`,
            });
          }
        }
      }

      for (const emp of monthData.employees) {
        seenPreviously.add(normalizeName(emp.nama));
      }

      const asumsiOmset = monthData.jurnalSettings.asumsiOmset || 0;
      const totalLemburCost = lemburRp + tglMerahRp;
      const gajiPlusPotKasbon =
        gajiKotor - tunjJamkes - lemburRp - tglMerahRp;
      const pctTotal =
        asumsiOmset > 0
          ? ((gajiPlusPotKasbon + totalLemburCost) / asumsiOmset) * 100
          : 0;

      monthlyRows.push({
        monthKey: mk,
        totalEmployees: monthData.employees.length,
        activeEmployees,
        masukCount,
        keluarCount,
        kenaikanMurniCount,
        lepasTrainingCount,
        lemburJam,
        lemburEventsCount: monthData.absensi.lemburRows.length,
        lemburRp,
        tglMerahRp,
        totalLemburCost,
        sakitCount,
        izinCount,
        alfaCount,
        telatCount,
        potDisiplin,
        potBon,
        gajiPokok,
        gajiKotor,
        totalPotongan,
        gajiBersih,
        asumsiOmset,
        pctTotal,
        naskotTotal,
      });
    }

    return { monthlyRows, turnoverEvents, salaryChanges };
  }, [allMonthsStore, sortedMonthKeys]);

  // Scoped subsets (All Months vs Selected Month)
  const scopedMonthKeys = useMemo(
    () =>
      scope === 'all'
        ? sortedMonthKeys
        : sortedMonthKeys.filter((mk) => mk === selectedMonthKey),
    [scope, sortedMonthKeys, selectedMonthKey]
  );

  const scopedMonthlyRows = useMemo(
    () =>
      analytics.monthlyRows.filter((r) => scopedMonthKeys.includes(r.monthKey)),
    [analytics.monthlyRows, scopedMonthKeys]
  );

  const q = searchTerm.trim().toLowerCase();

  const filteredTurnover = useMemo(() => {
    return analytics.turnoverEvents
      .filter((ev) => scopedMonthKeys.includes(ev.monthKey))
      .filter((ev) => turnoverFilter === 'all' || ev.type === turnoverFilter)
      .filter(
        (ev) =>
          !q ||
          ev.nama.toLowerCase().includes(q) ||
          ev.bagian.toLowerCase().includes(q) ||
          ev.keterangan.toLowerCase().includes(q)
      )
      .sort((a, b) => b.monthKey.localeCompare(a.monthKey));
  }, [analytics.turnoverEvents, scopedMonthKeys, turnoverFilter, q]);

  const filteredRaises = useMemo(() => {
    return analytics.salaryChanges
      .filter((ev) => scopedMonthKeys.includes(ev.monthKey))
      .filter((ev) => {
        if (raiseFilter === 'all') return true;
        return ev.category === raiseFilter;
      })
      .filter(
        (ev) =>
          !q ||
          ev.nama.toLowerCase().includes(q) ||
          ev.bagian.toLowerCase().includes(q) ||
          ev.categoryLabel.toLowerCase().includes(q)
      )
      .sort(
        (a, b) =>
          b.monthKey.localeCompare(a.monthKey) || b.diffPokok - a.diffPokok
      );
  }, [analytics.salaryChanges, scopedMonthKeys, raiseFilter, q]);

  // Aggregate per employee across scopedMonthKeys
  const employeeAggregates = useMemo(() => {
    const map = new Map<string, EmployeeAggregateRow>();
    const latestMk = sortedMonthKeys[sortedMonthKeys.length - 1];
    const latestSet = new Set(
      (allMonthsStore[latestMk]?.employees ?? [])
        .filter((e) => !isResignFlagged(e))
        .map((e) => normalizeName(e.nama))
    );

    for (const mk of scopedMonthKeys) {
      const mData = allMonthsStore[mk];
      if (!mData) continue;
      for (const emp of mData.employees) {
        const canon = normalizeName(emp.nama);
        const existing = map.get(canon);
        const potDis =
          emp.potHari +
          emp.potJam +
          emp.potTelat +
          emp.potSakit +
          emp.potIjin +
          emp.potAlfa;
        if (!existing) {
          map.set(canon, {
            canonName: canon,
            nama: emp.nama,
            bagian: emp.bagian || '-',
            monthsCount: 1,
            lemburJam: emp.cntLembur,
            lemburRp: emp.lemburRp,
            tglMerahRp: emp.tglMerahRp,
            totalLemburCost: emp.lemburRp + emp.tglMerahRp,
            sakitCount: emp.cntSd + emp.cntSnd,
            izinCount: emp.cntIzin,
            alfaCount: emp.cntAlfa,
            telatCount: emp.cntTlt,
            potDisiplin: potDis,
            potBon: emp.potBon,
            potHutang: emp.potHutang,
            latestSaldoHutKry: emp.saldoHutKry,
            latestGajiPokok: emp.gajiPokok,
            isActiveLatest: latestSet.has(canon),
          });
        } else {
          existing.nama = emp.nama;
          existing.bagian = emp.bagian || existing.bagian;
          existing.monthsCount += 1;
          existing.lemburJam += emp.cntLembur;
          existing.lemburRp += emp.lemburRp;
          existing.tglMerahRp += emp.tglMerahRp;
          existing.totalLemburCost += emp.lemburRp + emp.tglMerahRp;
          existing.sakitCount += emp.cntSd + emp.cntSnd;
          existing.izinCount += emp.cntIzin;
          existing.alfaCount += emp.cntAlfa;
          existing.telatCount += emp.cntTlt;
          existing.potDisiplin += potDis;
          existing.potBon += emp.potBon;
          existing.potHutang += emp.potHutang;
          existing.latestSaldoHutKry = emp.saldoHutKry;
          existing.latestGajiPokok = emp.gajiPokok;
        }
      }
    }

    const list = Array.from(map.values()).filter(
      (r) =>
        !q ||
        r.nama.toLowerCase().includes(q) ||
        r.bagian.toLowerCase().includes(q)
    );
    return list;
  }, [allMonthsStore, scopedMonthKeys, sortedMonthKeys, q]);

  const rankedOpsRows = useMemo(() => {
    if (opsTab === 'lembur') {
      return [...employeeAggregates]
        .filter((r) => r.lemburJam > 0 || r.totalLemburCost > 0)
        .sort(
          (a, b) =>
            b.totalLemburCost - a.totalLemburCost || b.lemburJam - a.lemburJam
        );
    }
    if (opsTab === 'disiplin') {
      return [...employeeAggregates]
        .filter(
          (r) =>
            r.sakitCount > 0 ||
            r.izinCount > 0 ||
            r.alfaCount > 0 ||
            r.telatCount > 0 ||
            r.potDisiplin > 0
        )
        .sort(
          (a, b) =>
            b.potDisiplin - a.potDisiplin ||
            b.alfaCount +
              b.izinCount +
              b.sakitCount -
              (a.alfaCount + a.izinCount + a.sakitCount)
        );
    }
    return [...employeeAggregates]
      .filter((r) => r.potBon > 0 || r.potHutang > 0 || r.latestSaldoHutKry > 0)
      .sort(
        (a, b) =>
          b.latestSaldoHutKry - a.latestSaldoHutKry || b.potBon - a.potBon
      );
  }, [employeeAggregates, opsTab]);

  // Executive KPI totals across scopedMonthlyRows
  const kpiTotals = useMemo(() => {
    let masuk = 0;
    let keluar = 0;
    let kenaikanMurni = 0;
    let lepasTraining = 0;
    let lemburJam = 0;
    let lemburCost = 0;
    let tglMerahCost = 0;
    let sakit = 0;
    let izin = 0;
    let alfa = 0;
    let telat = 0;
    let potDisiplin = 0;
    let potBon = 0;
    let gajiBersih = 0;
    let naskot = 0;

    for (const r of scopedMonthlyRows) {
      masuk += r.masukCount;
      keluar += r.keluarCount;
      kenaikanMurni += r.kenaikanMurniCount;
      lepasTraining += r.lepasTrainingCount;
      lemburJam += r.lemburJam;
      lemburCost += r.lemburRp;
      tglMerahCost += r.tglMerahRp;
      sakit += r.sakitCount;
      izin += r.izinCount;
      alfa += r.alfaCount;
      telat += r.telatCount;
      potDisiplin += r.potDisiplin;
      potBon += r.potBon;
      gajiBersih += r.gajiBersih;
      naskot += r.naskotTotal;
    }

    const latestRow = scopedMonthlyRows[scopedMonthlyRows.length - 1];
    const raiseAmountMurni = analytics.salaryChanges
      .filter(
        (c) =>
          scopedMonthKeys.includes(c.monthKey) &&
          c.category === 'kenaikan_gaji'
      )
      .reduce((s, c) => s + c.diffPokok, 0);

    const avgHeadcount =
      scopedMonthlyRows.length > 0
        ? scopedMonthlyRows.reduce((s, r) => s + r.activeEmployees, 0) /
          scopedMonthlyRows.length
        : 0;
    const turnoverPct = avgHeadcount > 0 ? (keluar / avgHeadcount) * 100 : 0;

    return {
      masuk,
      keluar,
      netSdm: masuk - keluar,
      latestActive: latestRow?.activeEmployees ?? 0,
      turnoverPct,
      kenaikanMurni,
      lepasTraining,
      raiseAmountMurni,
      lemburJam,
      lemburCost,
      tglMerahCost,
      totalLemburAll: lemburCost + tglMerahCost,
      sakit,
      izin,
      alfa,
      telat,
      potDisiplin,
      potBon,
      gajiBersih,
      naskot,
    };
  }, [scopedMonthlyRows, analytics.salaryChanges, scopedMonthKeys]);

  const maxMonthlyGajiBersih = useMemo(
    () =>
      Math.max(
        1,
        ...analytics.monthlyRows.map((r) => r.gajiBersih)
      ),
    [analytics.monthlyRows]
  );

  const handleExportSummary = () => {
    const trenRows: ExcelCell[][] = [
      ['RINGKASAN EKSEKUTIF RUANG PIMPINAN — PENYETAN 234'],
      [
        'Cakupan',
        scope === 'all'
          ? `${formatMonthLabel(sortedMonthKeys[0])} s/d ${formatMonthLabel(sortedMonthKeys[sortedMonthKeys.length - 1])}`
          : formatMonthLabel(selectedMonthKey),
      ],
      [],
      [
        'Periode',
        'Karyawan Aktif',
        'Masuk',
        'Keluar',
        'Naik Gaji',
        'Lepas Training',
        'Jam Lembur',
        'Upah Lembur (Rp)',
        'Tgl Merah (Rp)',
        'Sakit',
        'Izin',
        'Alfa',
        'Telat',
        'Total Gaji Kotor',
        'Total Potongan',
        'Total Gaji Bersih',
        'Asumsi Omset',
        'Rasio (%)',
      ],
      ...scopedMonthlyRows.map((r) => [
        formatMonthLabel(r.monthKey),
        r.activeEmployees,
        r.masukCount,
        r.keluarCount,
        r.kenaikanMurniCount,
        r.lepasTrainingCount,
        r.lemburJam,
        r.lemburRp,
        r.tglMerahRp,
        r.sakitCount,
        r.izinCount,
        r.alfaCount,
        r.telatCount,
        r.gajiKotor,
        r.totalPotongan,
        r.gajiBersih,
        r.asumsiOmset,
        r.pctTotal > 0 ? Number(r.pctTotal.toFixed(2)) : 0,
      ]),
    ];

    const turnoverSheet: ExcelCell[][] = [
      ['PERGERAKAN KARYAWAN (MASUK & KELUAR)'],
      ['Bulan', 'Jenis', 'Status', 'Nama Karyawan', 'Bagian', 'Info Tanggal', 'Gaji Pokok', 'Keterangan'],
      ...filteredTurnover.map((ev) => [
        formatMonthLabel(ev.monthKey),
        ev.type === 'masuk' ? 'Masuk' : 'Keluar',
        ev.subType,
        ev.nama,
        ev.bagian,
        ev.tanggalInfo,
        ev.gajiPokok,
        ev.keterangan,
      ]),
    ];

    const raiseSheet: ExcelCell[][] = [
      ['RIWAYAT KENAIKAN GAJI & PENYESUAIAN'],
      ['Periode', 'Kategori', 'Nama Karyawan', 'Bagian', 'Pokok Sebelum', 'Pokok Baru', 'Selisih Pokok', 'Selisih Tunjangan'],
      ...filteredRaises.map((ev) => [
        formatMonthLabel(ev.monthKey),
        ev.categoryLabel,
        ev.nama,
        ev.bagian,
        ev.prevPokok,
        ev.currPokok,
        ev.diffPokok,
        ev.diffTunj,
      ]),
    ];

    const opsSheet: ExcelCell[][] = [
      ['REKAP LEMBUR, ABSENSI & BON PER KARYAWAN'],
      ['Nama Karyawan', 'Bagian', 'Jml Bulan', 'Jam Lembur', 'Upah Lembur', 'Tgl Merah', 'Sakit', 'Izin', 'Alfa', 'Telat', 'Pot Disiplin', 'Pot Bon', 'Saldo Hutang Terakhir'],
      ...employeeAggregates.map((r) => [
        r.nama,
        r.bagian,
        r.monthsCount,
        r.lemburJam,
        r.lemburRp,
        r.tglMerahRp,
        r.sakitCount,
        r.izinCount,
        r.alfaCount,
        r.telatCount,
        r.potDisiplin,
        r.potBon,
        r.latestSaldoHutKry,
      ]),
    ];

    exportRowsToExcel(
      `ringkasan-pimpinan-penyetan234-${scope === 'all' ? 'rekap-2026' : selectedMonthKey}.xlsx`,
      [
        { name: 'Tren Bulanan', rows: trenRows },
        { name: 'Keluar Masuk', rows: turnoverSheet },
        { name: 'Kenaikan Gaji', rows: raiseSheet },
        { name: 'Lembur & Disiplin', rows: opsSheet },
      ]
    );
  };

  if (sortedMonthKeys.length === 0) {
    return (
      <div className="bg-white border border-slate-300/80 rounded-xl p-8 text-center space-y-2">
        <p className="text-sm font-semibold text-slate-800">
          Belum ada data penggajian yang tersimpan
        </p>
        <p className="text-xs text-slate-500">
          Tambahkan bulan baru atau buka tab Draft Gaji Karyawan untuk mulai mencatat data.
        </p>
      </div>
    );
  }

  const firstMonthLabel = formatMonthLabel(sortedMonthKeys[0]);
  const lastMonthLabel = formatMonthLabel(
    sortedMonthKeys[sortedMonthKeys.length - 1]
  );

  return (
    <div className="space-y-4 sm:space-y-5 min-w-0">
      {/* Scope & Export Toolbar */}
      <div className="no-print bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <h3 className="text-sm font-bold text-slate-900">
            Ringkasan Eksekutif SDM, Gaji &amp; Lembur
          </h3>
          <p className="text-xs text-slate-500">
            {scope === 'all'
              ? `Akumulasi ${sortedMonthKeys.length} periode (${firstMonthLabel} – ${lastMonthLabel}) · Klik baris bulan pada tabel tren untuk berpindah bulan`
              : `Fokus periode ${formatMonthLabel(selectedMonthKey)} (perbandingan terhadap bulan sebelumnya)`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-200/80 rounded-lg">
            <button
              type="button"
              onClick={() => setScope('all')}
              className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                scope === 'all'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Semua Bulan ({sortedMonthKeys.length})
            </button>
            <button
              type="button"
              onClick={() => setScope('selected')}
              className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                scope === 'selected'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {formatMonthLabel(selectedMonthKey)}
            </button>
          </div>

          <button
            type="button"
            onClick={handleExportSummary}
            className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-300 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Export Ringkasan</span>
          </button>
        </div>
      </div>

      {q && (
        <div className="no-print bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
          <span>
            Menampilkan hasil pencarian untuk <strong className="font-semibold">"{searchTerm}"</strong> pada daftar mutasi, kenaikan gaji, dan rekap karyawan.
          </span>
          <button
            type="button"
            onClick={onResetSearch}
            className="font-semibold text-amber-800 underline hover:text-amber-950 whitespace-nowrap"
          >
            Reset pencarian
          </button>
        </div>
      )}

      {/* Executive Summary KPI Strip (4 columns, single-level cards, tabular numerals) */}
      <section className="grid grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-4">
        <div className="bg-white border border-slate-300/80 border-t-2 border-t-sky-600 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-3.5 sm:p-4 min-w-0">
          <div className="flex items-center justify-between gap-2 text-[11px] sm:text-xs font-semibold text-slate-600">
            <span className="truncate">Keluar / Masuk SDM</span>
            <Users className="w-3.5 h-3.5 text-sky-700 shrink-0" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2 font-mono tabular-nums">
            <span className="text-lg sm:text-xl font-bold text-emerald-700">
              +{kpiTotals.masuk}
            </span>
            <span className="text-slate-300 font-normal">/</span>
            <span className="text-lg sm:text-xl font-bold text-rose-700">
              -{kpiTotals.keluar}
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500 tabular-nums truncate">
            Aktif akhir {kpiTotals.latestActive} org · Turnover{' '}
            {kpiTotals.turnoverPct.toFixed(1).replace('.', ',')}%
          </div>
        </div>

        <div className="bg-white border border-slate-300/80 border-t-2 border-t-emerald-600 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-3.5 sm:p-4 min-w-0">
          <div className="flex items-center justify-between gap-2 text-[11px] sm:text-xs font-semibold text-slate-600">
            <span className="truncate">Kenaikan Gaji Pokok</span>
            <TrendingUp className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
          </div>
          <div className="mt-1.5 font-mono text-lg sm:text-xl font-bold text-emerald-800 tabular-nums">
            {kpiTotals.kenaikanMurni} kali
          </div>
          <div className="mt-1 text-[11px] text-slate-500 tabular-nums truncate">
            +{fmtCompactRp(kpiTotals.raiseAmountMurni)} · {kpiTotals.lepasTraining} lepas training
          </div>
        </div>

        <div className="bg-white border border-slate-300/80 border-t-2 border-t-amber-500 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-3.5 sm:p-4 min-w-0">
          <div className="flex items-center justify-between gap-2 text-[11px] sm:text-xs font-semibold text-slate-600">
            <span className="truncate">Total Lembur &amp; Tgl Merah</span>
            <Clock className="w-3.5 h-3.5 text-amber-700 shrink-0" />
          </div>
          <div className="mt-1.5 font-mono text-base sm:text-xl font-bold text-amber-800 tabular-nums truncate">
            {fmtCompactRp(kpiTotals.totalLemburAll)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 tabular-nums truncate">
            {kpiTotals.lemburJam.toLocaleString('id-ID')} jam lembur · Tgl Merah{' '}
            {fmtCompactRp(kpiTotals.tglMerahCost)}
          </div>
        </div>

        <div className="bg-white border border-slate-300/80 border-t-2 border-t-indigo-600 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-3.5 sm:p-4 min-w-0">
          <div className="flex items-center justify-between gap-2 text-[11px] sm:text-xs font-semibold text-slate-600">
            <span className="truncate">Absensi &amp; Potongan</span>
            <UserMinus className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
          </div>
          <div className="mt-1.5 font-mono text-base sm:text-xl font-bold text-slate-900 tabular-nums">
            {kpiTotals.sakit} S · {kpiTotals.izin} I · {kpiTotals.alfa} A
          </div>
          <div className="mt-1 text-[11px] text-slate-500 tabular-nums truncate">
            Telat {kpiTotals.telat} · Pot. Bon {fmtCompactRp(kpiTotals.potBon)}
          </div>
        </div>
      </section>

      {/* Section 1: Tren Bulanan Penggajian & Pergerakan SDM (Always shows full year curve for context) */}
      <section className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl overflow-hidden min-w-0">
        <div className="px-4 py-3 bg-[#1e293b] text-white flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-white">
              Tren Bulanan Gaji, Lembur &amp; Pergerakan Karyawan
            </h3>
            <p className="text-[11px] text-slate-300 mt-0.5">
              Perbandingan dari {firstMonthLabel} hingga {lastMonthLabel} — klik baris bulan untuk membuka detail bulan tersebut
            </p>
          </div>
          <div className="flex items-center gap-3 text-[11px] text-slate-300">
            <span>Bar: Gaji Bersih</span>
            <span aria-hidden="true">·</span>
            <span>Garis aktif: {formatMonthLabel(selectedMonthKey)}</span>
          </div>
        </div>

        {/* Visual Compact Bar Strip across all months */}
        <div className="px-4 py-3.5 border-b border-slate-200 overflow-x-auto">
          <div className="min-w-[640px] grid gap-2" style={{ gridTemplateColumns: `repeat(${analytics.monthlyRows.length}, minmax(48px, 1fr))` }}>
            {analytics.monthlyRows.map((row) => {
              const isSelected = row.monthKey === selectedMonthKey;
              const pctHeight = Math.max(
                14,
                Math.round((row.gajiBersih / maxMonthlyGajiBersih) * 100)
              );
              const lemburHeight = Math.max(
                4,
                Math.round((row.totalLemburCost / maxMonthlyGajiBersih) * 100)
              );
              return (
                <button
                  key={row.monthKey}
                  type="button"
                  onClick={() => onSelectMonth(row.monthKey)}
                  title={`${formatMonthLabel(row.monthKey)}: Bersih ${formatRupiah(row.gajiBersih)} · Aktif ${row.activeEmployees} · Masuk +${row.masukCount} / Keluar -${row.keluarCount}`}
                  className={`group flex flex-col items-center gap-1.5 p-1.5 rounded-lg transition-colors text-left ${
                    isSelected
                      ? 'bg-teal-50 ring-1 ring-teal-600'
                      : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="text-[10px] font-mono tabular-nums text-slate-500">
                    {row.activeEmployees} org
                  </div>
                  <div className="w-full h-24 flex items-end justify-center gap-1 px-1">
                    <div
                      className={`w-4 rounded-t transition-all ${
                        isSelected
                          ? 'bg-teal-700'
                          : 'bg-slate-700 group-hover:bg-teal-600'
                      }`}
                      style={{ height: `${pctHeight}%` }}
                    />
                    <div
                      className="w-2 rounded-t bg-amber-500"
                      style={{ height: `${lemburHeight}%` }}
                    />
                  </div>
                  <div className="text-center">
                    <div
                      className={`text-[11px] font-semibold whitespace-nowrap ${
                        isSelected ? 'text-teal-800' : 'text-slate-700'
                      }`}
                    >
                      {row.monthKey.slice(5)}/26
                    </div>
                    <div className="text-[10px] font-mono tabular-nums whitespace-nowrap">
                      <span className="text-emerald-700">+{row.masukCount}</span>
                      <span className="text-slate-300">/</span>
                      <span className="text-rose-700">-{row.keluarCount}</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* High-Density Monthly Comparison Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                <th className="py-2.5 px-3 text-left whitespace-nowrap">Bulan</th>
                <th className="py-2.5 px-2.5 text-right whitespace-nowrap">Aktif</th>
                <th className="py-2.5 px-2.5 text-right whitespace-nowrap">Masuk</th>
                <th className="py-2.5 px-2.5 text-right whitespace-nowrap">Keluar</th>
                <th className="py-2.5 px-2.5 text-right whitespace-nowrap">Naik Gaji</th>
                <th className="py-2.5 px-2.5 text-right whitespace-nowrap">Lembur (Jam)</th>
                <th className="py-2.5 px-2.5 text-right whitespace-nowrap">Biaya Lembur &amp; Tgl Merah</th>
                <th className="py-2.5 px-2.5 text-right whitespace-nowrap">S / I / A</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Total Gaji Bersih</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Rasio Omset</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {analytics.monthlyRows.map((r) => {
                const isSelected = r.monthKey === selectedMonthKey;
                return (
                  <tr
                    key={r.monthKey}
                    onClick={() => onSelectMonth(r.monthKey)}
                    className={`cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-teal-50/70'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="py-2.5 px-3 font-semibold text-slate-900 whitespace-nowrap">
                      <span>{formatMonthLabel(r.monthKey)}</span>
                      {isSelected && (
                        <span className="ml-2 text-[10px] font-semibold text-teal-700">
                          · Dipilih
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-slate-800">
                      {r.activeEmployees}
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-mono tabular-nums font-semibold text-emerald-700">
                      {r.masukCount > 0 ? `+${r.masukCount}` : '-'}
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-mono tabular-nums font-semibold text-rose-700">
                      {r.keluarCount > 0 ? `-${r.keluarCount}` : '-'}
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-slate-800">
                      {r.kenaikanMurniCount > 0 ? (
                        <span className="text-emerald-700 font-semibold">
                          {r.kenaikanMurniCount} org
                        </span>
                      ) : r.lepasTrainingCount > 0 ? (
                        <span className="text-slate-500">
                          {r.lepasTrainingCount} trn
                        </span>
                      ) : (
                        '-'
                      )}
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-slate-700">
                      {r.lemburJam > 0 ? `${r.lemburJam} j` : '-'}
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-amber-800 whitespace-nowrap">
                      {r.totalLemburCost > 0
                        ? formatRupiah(r.totalLemburCost)
                        : '-'}
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {r.sakitCount}/{r.izinCount}/{r.alfaCount}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-slate-900 whitespace-nowrap">
                      {formatRupiah(r.gajiBersih)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {r.asumsiOmset > 0
                        ? `${r.pctTotal.toFixed(1).replace('.', ',')}%`
                        : '-'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 2: Two-column balanced grid — Keluar/Masuk & Kenaikan Gaji */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 sm:gap-5 items-stretch">
        {/* Keluar & Masuk Karyawan */}
        <section className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl overflow-hidden flex flex-col min-w-0">
          <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Keluar &amp; Masuk Karyawan
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {kpiTotals.masuk} masuk · {kpiTotals.keluar} keluar / resign
              </p>
            </div>

            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(
                [
                  ['all', 'Semua'],
                  ['masuk', 'Masuk'],
                  ['keluar', 'Keluar'],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setTurnoverFilter(val)}
                  className={`min-h-[32px] px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    turnoverFilter === val
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {filteredTurnover.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 flex-1 flex flex-col items-center justify-center gap-2">
              <p>Tidak ada catatan keluar/masuk karyawan pada filter ini.</p>
              {(q || turnoverFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setTurnoverFilter('all');
                    if (q) onResetSearch();
                  }}
                  className="text-xs font-semibold text-teal-700 hover:underline"
                >
                  Tampilkan semua mutasi
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto max-h-[420px] overflow-y-auto flex-1">
              <table className="w-full text-xs border-collapse">
                <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 z-10">
                  <tr>
                    <th className="py-2 px-3 text-left whitespace-nowrap">Bulan</th>
                    <th className="py-2 px-2.5 text-left whitespace-nowrap">Mutasi</th>
                    <th className="py-2 px-2.5 text-left">Karyawan</th>
                    <th className="py-2 px-3 text-right whitespace-nowrap">Gaji Pokok</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredTurnover.map((ev) => (
                    <tr key={ev.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap font-mono tabular-nums text-[11px]">
                        {ev.monthKey}
                      </td>
                      <td className="py-2.5 px-2.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${
                            ev.type === 'masuk'
                              ? 'text-emerald-700'
                              : 'text-rose-700'
                          }`}
                        >
                          {ev.type === 'masuk' ? (
                            <UserPlus className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <UserMinus className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>{ev.subType}</span>
                        </span>
                      </td>
                      <td className="py-2.5 px-2.5 min-w-[170px]">
                        <div className="font-semibold text-slate-900">
                          {ev.nama}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {ev.bagian} · {ev.keterangan}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                        {formatRupiah(ev.gajiPokok)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Riwayat Kenaikan Gaji & Lepas Training */}
        <section className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl overflow-hidden flex flex-col min-w-0">
          <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Riwayat Kenaikan Gaji &amp; Lepas Training
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Perubahan gaji pokok &amp; tunjangan antar bulan (di luar prorata resign)
              </p>
            </div>

            <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(
                [
                  ['kenaikan_gaji', 'Naik Gaji'],
                  ['lepas_training', 'Lepas Training'],
                  ['tunjangan', 'Tunjangan'],
                  ['all', 'Semua'],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setRaiseFilter(val)}
                  className={`min-h-[32px] px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    raiseFilter === val
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {filteredRaises.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 flex-1 flex flex-col items-center justify-center gap-2">
              <p>
                {scope === 'selected' && selectedMonthKey === sortedMonthKeys[0]
                  ? 'Bulan pertama belum memiliki bulan pembanding sebelumnya.'
                  : 'Tidak ada perubahan gaji pada filter ini.'}
              </p>
              {raiseFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setRaiseFilter('all')}
                  className="text-xs font-semibold text-teal-700 hover:underline"
                >
                  Lihat semua perubahan
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto max-h-[420px] overflow-y-auto flex-1">
              <table className="w-full text-xs border-collapse">
                <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 z-10">
                  <tr>
                    <th className="py-2 px-3 text-left whitespace-nowrap">Bulan</th>
                    <th className="py-2 px-2.5 text-left">Karyawan</th>
                    <th className="py-2 px-2.5 text-right whitespace-nowrap">Gaji Lama → Baru</th>
                    <th className="py-2 px-3 text-right whitespace-nowrap">Selisih</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredRaises.map((ev) => {
                    const isDown = ev.diffPokok < 0;
                    const isTunjOnly = ev.category === 'tunjangan';
                    return (
                      <tr key={ev.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap font-mono tabular-nums text-[11px]">
                          {ev.monthKey}
                        </td>
                        <td className="py-2.5 px-2.5 min-w-[160px]">
                          <div className="font-semibold text-slate-900">
                            {ev.nama}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {ev.bagian} ·{' '}
                            <span
                              className={
                                ev.category === 'kenaikan_gaji'
                                  ? 'text-emerald-700 font-medium'
                                  : ev.category === 'lepas_training'
                                    ? 'text-sky-700 font-medium'
                                    : isDown
                                      ? 'text-amber-700 font-medium'
                                      : 'text-indigo-700 font-medium'
                              }
                            >
                              {ev.categoryLabel}
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {isTunjOnly ? (
                            <span>
                              Tunj: {formatRupiah(ev.prevTunj)} →{' '}
                              {formatRupiah(ev.currTunj)}
                            </span>
                          ) : (
                            <span>
                              {formatRupiah(ev.prevPokok)} →{' '}
                              <strong className="text-slate-900">
                                {formatRupiah(ev.currPokok)}
                              </strong>
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                          {isTunjOnly ? (
                            <span className="inline-flex items-center gap-0.5 font-semibold text-indigo-700">
                              <ArrowUpRight className="w-3.5 h-3.5" />+
                              {formatRupiah(ev.diffTunj)}
                            </span>
                          ) : (
                            <span
                              className={`inline-flex items-center gap-0.5 font-semibold ${
                                isDown ? 'text-amber-700' : 'text-emerald-700'
                              }`}
                            >
                              {isDown ? (
                                <ArrowDownRight className="w-3.5 h-3.5" />
                              ) : (
                                <ArrowUpRight className="w-3.5 h-3.5" />
                              )}
                              {ev.diffPokok > 0 ? '+' : ''}
                              {formatRupiah(ev.diffPokok)} (
                              {ev.pctPokok > 0 ? '+' : ''}
                              {ev.pctPokok.toFixed(1).replace('.', ',')}%)
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Section 3: Rekap Lembur, Kedisiplinan & Kasbon per Karyawan */}
      <section className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl overflow-hidden min-w-0">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2.5">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Rekap Lembur, Absensi &amp; Kasbon Karyawan
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Peringkat berdasarkan beban lembur, catatan sakit/izin/alfa/telat, dan pinjaman/bon
            </p>
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                ['lembur', 'Top Lembur'],
                ['disiplin', 'Absensi & Telat'],
                ['kasbon', 'Bon & Hutang'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setOpsTab(val)}
                className={`min-h-[34px] px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  opsTab === val
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {rankedOpsRows.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            Tidak ada data pada kategori ini untuk periode atau kata kunci pencarian saat ini.
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
            <table className="w-full text-xs border-collapse">
              <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 z-10">
                <tr>
                  <th className="py-2.5 px-3 text-left w-10">#</th>
                  <th className="py-2.5 px-3 text-left">Karyawan</th>
                  <th className="py-2.5 px-2.5 text-right whitespace-nowrap">Bln</th>
                  {opsTab === 'lembur' && (
                    <>
                      <th className="py-2.5 px-2.5 text-right whitespace-nowrap">Jam Lembur</th>
                      <th className="py-2.5 px-2.5 text-right whitespace-nowrap">Upah Lembur</th>
                      <th className="py-2.5 px-2.5 text-right whitespace-nowrap">Lembur Tgl Merah</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">Total Lembur</th>
                    </>
                  )}
                  {opsTab === 'disiplin' && (
                    <>
                      <th className="py-2.5 px-2.5 text-right whitespace-nowrap">Sakit</th>
                      <th className="py-2.5 px-2.5 text-right whitespace-nowrap">Izin</th>
                      <th className="py-2.5 px-2.5 text-right whitespace-nowrap">Alfa</th>
                      <th className="py-2.5 px-2.5 text-right whitespace-nowrap">Telat</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">Total Pot. Disiplin</th>
                    </>
                  )}
                  {opsTab === 'kasbon' && (
                    <>
                      <th className="py-2.5 px-2.5 text-right whitespace-nowrap">Pot. Bon</th>
                      <th className="py-2.5 px-2.5 text-right whitespace-nowrap">Pot. Hutang</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">Saldo Hutang Terakhir</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {rankedOpsRows.map((r, idx) => (
                  <tr key={r.canonName} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-mono tabular-nums text-slate-400">
                      {idx + 1}
                    </td>
                    <td className="py-2.5 px-3 min-w-[180px]">
                      <div className="font-semibold text-slate-900">
                        {r.nama}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {r.bagian} · {r.isActiveLatest ? 'Aktif' : 'Non-aktif'}
                      </div>
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-slate-600">
                      {r.monthsCount}
                    </td>
                    {opsTab === 'lembur' && (
                      <>
                        <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-slate-800">
                          {r.lemburJam} jam
                        </td>
                        <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {formatRupiah(r.lemburRp)}
                        </td>
                        <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {formatRupiah(r.tglMerahRp)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-amber-800 whitespace-nowrap">
                          {formatRupiah(r.totalLemburCost)}
                        </td>
                      </>
                    )}
                    {opsTab === 'disiplin' && (
                      <>
                        <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-slate-800">
                          {r.sakitCount || '-'}
                        </td>
                        <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-slate-800">
                          {r.izinCount || '-'}
                        </td>
                        <td className="py-2.5 px-2.5 text-right font-mono tabular-nums font-semibold text-rose-700">
                          {r.alfaCount || '-'}
                        </td>
                        <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-amber-700">
                          {r.telatCount || '-'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-slate-900 whitespace-nowrap">
                          {formatRupiah(r.potDisiplin)}
                        </td>
                      </>
                    )}
                    {opsTab === 'kasbon' && (
                      <>
                        <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                          {formatRupiah(r.potBon)}
                        </td>
                        <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {formatRupiah(r.potHutang)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-rose-700 whitespace-nowrap">
                          {formatRupiah(r.latestSaldoHutKry)}
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
