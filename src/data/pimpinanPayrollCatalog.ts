import {
  AbsensiStatusCode,
  PimpinanAbsensiData,
  PimpinanPayrollEmployee,
  PimpinanPayrollMonthData,
  PimpinanPayrollStore,
} from '../types';
import { createDefaultJadwalSifForMonth } from './jadwalSifCatalog';
import { PIMPINAN_PAYROLL_HISTORY_2026 } from './pimpinanPayrollHistory2026';

export interface ComputedEmployeePayroll {
  totalTunjangan: number;
  gajiKotor: number;
  gajiKotorSlip: number;
  isPotongan: number;
  totalPotongan: number;
  totalPotonganSlip: number;
  gajiBersih: number;
}

export function computeEmployeePayroll(
  emp: PimpinanPayrollEmployee
): ComputedEmployeePayroll {
  const totalTunjangan =
    emp.tunjPenyetaraan +
    emp.tunjLain +
    emp.tunjOps +
    emp.tunjIstri +
    emp.tunjAnak +
    emp.tunjMasaKerja +
    emp.tunjKslmtn +
    emp.tunjKasir +
    emp.tunjPulsa +
    emp.tunjKompMess +
    emp.tunjT4Tinggal +
    emp.tunjJamkes;

  const gajiKotor =
    emp.gajiPokok + totalTunjangan + emp.lemburRp + emp.tglMerahRp;

  // On payslip, Jamkes allowance (+tunjJamkes) and Jamkes deduction (-potJamkes)
  // offset each other cleanly when equal, matching the Penyetan 234 slip layout.
  const gajiKotorSlip = gajiKotor - emp.tunjJamkes;

  const zakatBase =
    emp.gajiPokok +
    emp.tunjPenyetaraan +
    emp.tunjLain +
    emp.tunjOps +
    emp.tunjIstri +
    emp.tunjAnak;
  const isPotongan =
    emp.potIsOverride !== null
      ? emp.potIsOverride
      : emp.isAutoZakat
        ? Math.round(zakatBase * 0.025)
        : 0;

  const totalPotongan =
    isPotongan +
    emp.potJamkes +
    emp.potHari +
    emp.potJam +
    emp.potTelat +
    emp.potSakit +
    emp.potIjin +
    emp.potAlfa +
    emp.potBon +
    emp.potHutang +
    emp.potBmt +
    emp.potBpjs;

  const totalPotonganSlip = Math.max(0, totalPotongan - emp.potJamkes);
  const gajiBersih = gajiKotor - totalPotongan;

  return {
    totalTunjangan,
    gajiKotor,
    gajiKotorSlip,
    isPotongan,
    totalPotongan,
    totalPotonganSlip,
    gajiBersih,
  };
}

function makeEmp(
  partial: Partial<PimpinanPayrollEmployee> & {
    id: string;
    nama: string;
    bagian: string;
  }
): PimpinanPayrollEmployee {
  return {
    tglMasuk: '',
    lepasTraining: '',
    masaKerja: '',
    kontrakKe: 0,
    cntLembur: 0,
    cntSnd: 0,
    cntSd: 0,
    cntIzin: 0,
    cntAlfa: 0,
    cntTlt: 0,
    cntJam: 0,
    cntHari: 0,
    gajiPokok: 0,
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
    tunjJamkes: 0,
    lemburRp: 0,
    tglMerahRp: 0,
    isAutoZakat: false,
    potIsOverride: null,
    potJamkes: 0,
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
    ...partial,
  };
}

const NOVEMBER_2026_EMPLOYEES: PimpinanPayrollEmployee[] = [
  makeEmp({
    id: 'emp_01',
    nama: 'M. SHOLAHUDDIN BUKHORI',
    bagian: 'Pimpinan',
    tglMasuk: '08/12/2025',
    lepasTraining: '02 January 2020',
    masaKerja: '6 Tahun, 10 Bulan, 28 Hari',
    kontrakKe: 82,
    gajiPokok: 3091345,
    tunjOps: 405000,
    tunjMasaKerja: 110000,
    tunjT4Tinggal: 250000,
    tunjJamkes: 100000,
    isAutoZakat: true,
    potIsOverride: 87409,
    potJamkes: 100000,
    potBon: 350000,
  }),
  makeEmp({
    id: 'emp_02',
    nama: 'RIDWAN SAPUTRA',
    bagian: 'Kepala Produksi',
    tglMasuk: '01/12/2015',
    lepasTraining: '01 February 2016',
    masaKerja: '10 Tahun, 9 Bulan, 29 Hari',
    kontrakKe: 129,
    cntLembur: 4,
    gajiPokok: 3091345,
    tunjPenyetaraan: 150000,
    tunjOps: 270000,
    tunjIstri: 284362,
    tunjAnak: 426543,
    tunjKslmtn: 135000,
    tunjKompMess: 150000,
    tunjJamkes: 100000,
    lemburRp: 71476,
    isAutoZakat: true,
    potIsOverride: 105556,
    potJamkes: 100000,
    potBmt: 25000,
  }),
  makeEmp({
    id: 'emp_03',
    nama: 'AULIA',
    bagian: 'Bendahara',
    tglMasuk: '17/01/2016',
    lepasTraining: '06 February 2026',
    masaKerja: '0 Tahun, 9 Bulan, 24 Hari',
    kontrakKe: 9,
    cntLembur: 4,
    gajiPokok: 2700000,
    tunjOps: 200000,
    tunjT4Tinggal: 100000,
    tunjJamkes: 100000,
    lemburRp: 62428,
    isAutoZakat: true,
    potIsOverride: 72500,
    potJamkes: 100000,
  }),
  makeEmp({
    id: 'emp_04',
    nama: 'ENCEP SUPARMAN',
    bagian: 'Belanja',
    tglMasuk: '29/12/2025',
    lepasTraining: '29 March 2026',
    masaKerja: '0 Tahun, 8 Bulan, 1 Hari',
    kontrakKe: 8,
    cntLembur: 1,
    gajiPokok: 2400000,
    tunjOps: 80000,
    tunjKslmtn: 80000,
    tunjKompMess: 150000,
    tunjJamkes: 100000,
    lemburRp: 13873,
    isAutoZakat: true,
    potIsOverride: 62000,
    potJamkes: 100000,
    potBon: 300000,
  }),
  makeEmp({
    id: 'emp_05',
    nama: 'EKO FITRY YANTO',
    bagian: 'Tongseng/Bakaran',
    tglMasuk: '08/12/2025',
    lepasTraining: 'IGA',
    masaKerja: '0 Tahun, 11 Bulan, 22 Hari',
    kontrakKe: 11,
    gajiPokok: 2900000,
    tunjMasaKerja: 115000,
    tunjKslmtn: 85000,
    tunjJamkes: 75000,
    potJamkes: 75000,
  }),
  makeEmp({
    id: 'emp_06',
    nama: 'TEDIANSYAH',
    bagian: 'Prepare/Gorengan',
    tglMasuk: '08/12/2025',
    lepasTraining: '30 Juni 2023',
    masaKerja: '3 Tahun, 5 Bulan, 0 Hari',
    kontrakKe: 41,
    gajiPokok: 2200000,
    tunjPenyetaraan: 50000,
    tunjKslmtn: 80000,
    tunjJamkes: 75000,
    potJamkes: 75000,
    potBon: 500000,
  }),
  makeEmp({
    id: 'emp_07',
    nama: 'RIZAL DENANDA PUTRA',
    bagian: 'Sambal',
    tglMasuk: '08/12/2025',
    lepasTraining: '08 February 2026',
    masaKerja: '0 Tahun, 9 Bulan, 22 Hari',
    kontrakKe: 9,
    gajiPokok: 2000000,
    tunjKslmtn: 80000,
    tunjJamkes: 75000,
    potJamkes: 75000,
    potBon: 700000,
    potBmt: 25000,
  }),
  makeEmp({
    id: 'emp_08',
    nama: 'DESTY FUJI RAHAYU',
    bagian: 'Minuman/Kasir',
    tglMasuk: '29/12/2025',
    lepasTraining: '01 Maret 2026',
    masaKerja: '0 Tahun, 8 Bulan, 29 Hari',
    kontrakKe: 8,
    gajiPokok: 2000000,
    tunjJamkes: 75000,
    potJamkes: 75000,
    potBon: 200000,
  }),
  makeEmp({
    id: 'emp_09',
    nama: 'HASNA NURMARWAH',
    bagian: 'Prepare/Gorengan',
    tglMasuk: '29/12/2025',
    lepasTraining: '01 Maret 2026',
    masaKerja: '0 Tahun, 8 Bulan, 29 Hari',
    kontrakKe: 8,
    gajiPokok: 2000000,
    tunjKslmtn: 80000,
    tunjJamkes: 75000,
    potJamkes: 75000,
    potBon: 10850,
  }),
  makeEmp({
    id: 'emp_10',
    nama: 'TAUFIK KUSHENDI',
    bagian: 'Minuman/Sambal',
    tglMasuk: '29/12/2025',
    lepasTraining: '01 Maret 2026',
    masaKerja: '0 Tahun, 8 Bulan, 29 Hari',
    kontrakKe: 8,
    gajiPokok: 2000000,
    tunjKslmtn: 80000,
    tunjJamkes: 75000,
    potJamkes: 75000,
    potBon: 200000,
  }),
  makeEmp({
    id: 'emp_11',
    nama: 'GIES SYALWA',
    bagian: 'Minuman',
    tglMasuk: '29/12/2025',
    lepasTraining: '01 Maret 2026',
    masaKerja: '0 Tahun, 8 Bulan, 29 Hari',
    kontrakKe: 8,
    cntSnd: 1,
    gajiPokok: 2000000,
    tunjKslmtn: 80000,
    tunjJamkes: 75000,
    potJamkes: 75000,
    potSakit: 40462,
    potBon: 489565,
  }),
  makeEmp({
    id: 'emp_12',
    nama: 'MOCHAMAD FAREZ ALGHIFARI',
    bagian: 'Tongseng/Stelling',
    tglMasuk: '29/12/2025',
    lepasTraining: '01 Maret 2026',
    masaKerja: 'RESIGN',
    kontrakKe: 8,
    cntJam: 1,
    gajiPokok: 933333,
    tunjKslmtn: 37333,
    potJam: 4444,
    potBon: 500000,
  }),
  makeEmp({
    id: 'emp_13',
    nama: 'RADITYA RIZKY SAPUTRA ISKANDAR',
    bagian: 'Prepare',
    tglMasuk: '29/12/2025',
    lepasTraining: '01 Maret 2026',
    masaKerja: '0 Tahun, 8 Bulan, 29 Hari',
    kontrakKe: 8,
    gajiPokok: 2000000,
    tunjKslmtn: 80000,
    tunjJamkes: 75000,
    potJamkes: 75000,
    potBon: 500000,
  }),
  makeEmp({
    id: 'emp_14',
    nama: 'IHSAN NUDIN',
    bagian: 'Gorengan/Stelling',
    tglMasuk: '29/12/2025',
    lepasTraining: '01 Maret 2026',
    masaKerja: '0 Tahun, 8 Bulan, 29 Hari',
    kontrakKe: 8,
    cntLembur: 1,
    gajiPokok: 2000000,
    tunjKslmtn: 80000,
    tunjJamkes: 75000,
    lemburRp: 11561,
    potJamkes: 75000,
    potBon: 500000,
  }),
  makeEmp({
    id: 'emp_15',
    nama: 'ANISA SITI SARAH',
    bagian: 'Tongseng/Bakaran',
    tglMasuk: '08/01/2026',
    lepasTraining: '08 Maret 2026',
    masaKerja: '0 Tahun, 8 Bulan, 22 Hari',
    kontrakKe: 8,
    cntLembur: 3,
    cntSnd: 1,
    gajiPokok: 2000000,
    tunjKslmtn: 80000,
    tunjJamkes: 75000,
    lemburRp: 34682,
    potJamkes: 75000,
    potSakit: 40462,
    potBon: 700000,
  }),
  makeEmp({
    id: 'emp_16',
    nama: 'MELAN JUNIAR',
    bagian: 'Stelling/Gorengan',
    tglMasuk: '18/01/2026',
    lepasTraining: '18 Maret 2026',
    masaKerja: '0 Tahun, 8 Bulan, 12 Hari',
    kontrakKe: 8,
    cntIzin: 1,
    gajiPokok: 2000000,
    tunjKslmtn: 80000,
    tunjJamkes: 75000,
    potJamkes: 75000,
    potIjin: 60694,
    potBon: 250000,
  }),
  makeEmp({
    id: 'emp_17',
    nama: 'CIKA PEBRIANTI ASRI DELIMA',
    bagian: 'Stelling/Gorengan',
    tglMasuk: '02/02/2026',
    lepasTraining: '02 April 2026',
    masaKerja: '0 Tahun, 7 Bulan, 28 Hari',
    kontrakKe: 7,
    gajiPokok: 2000000,
    tunjKslmtn: 80000,
    tunjJamkes: 75000,
    potJamkes: 75000,
    potBon: 500000,
  }),
  makeEmp({
    id: 'emp_18',
    nama: 'WOWO',
    bagian: 'Prepare',
    tglMasuk: '10/02/2026',
    lepasTraining: '10 April 2026',
    masaKerja: '0 Tahun, 7 Bulan, 20 Hari',
    kontrakKe: 7,
    gajiPokok: 2000000,
    tunjKslmtn: 80000,
    tunjJamkes: 75000,
    potJamkes: 75000,
    potBon: 500000,
  }),
  makeEmp({
    id: 'emp_19',
    nama: 'PEBI SRI ASTUTI',
    bagian: 'Kasir',
    tglMasuk: '04/03/2026',
    lepasTraining: '04 Mei 2026',
    masaKerja: '0 Tahun, 6 Bulan, 26 Hari',
    kontrakKe: 6,
    cntLembur: 2,
    gajiPokok: 1800000,
    tunjKasir: 75000,
    tunjJamkes: 75000,
    lemburRp: 20809,
    potJamkes: 75000,
    potBon: 500000,
  }),
  makeEmp({
    id: 'emp_20',
    nama: 'INDAH NOVIANTI',
    bagian: 'Kasir',
    tglMasuk: '26/03/2026',
    lepasTraining: '26 Mei 2026',
    masaKerja: '0 Tahun, 6 Bulan, 4 Hari',
    kontrakKe: 6,
    cntSnd: 2,
    gajiPokok: 1800000,
    tunjKasir: 75000,
    tunjJamkes: 75000,
    potJamkes: 75000,
    potSakit: 72832,
    potBon: 500000,
  }),
  makeEmp({
    id: 'emp_21',
    nama: 'ARDIAN KAPSIN',
    bagian: 'Bija/Gor/Tong/Sam',
    tglMasuk: '27/07/2026',
    lepasTraining: '27 September 2026',
    masaKerja: '0 Tahun, 2 Bulan, 3 Hari',
    kontrakKe: 2,
    gajiPokok: 1800000,
    tunjKslmtn: 80000,
    tunjJamkes: 75000,
    potJamkes: 75000,
    potBon: 500000,
  }),
  makeEmp({
    id: 'emp_22',
    nama: 'ARYA SAPUTRA',
    bagian: 'CS',
    tglMasuk: '08/08/2026',
    lepasTraining: '08 Oktober 2026',
    masaKerja: '0 Tahun, 1 Bulan, 22 Hari',
    kontrakKe: 1,
    cntLembur: 3,
    gajiPokok: 1800000,
    tunjJamkes: 75000,
    lemburRp: 31214,
    potJamkes: 75000,
    potBon: 200000,
  }),
  makeEmp({
    id: 'emp_23',
    nama: 'PICKY',
    bagian: 'Prepare',
    tglMasuk: '01/09/2026',
    lepasTraining: '01 November 2026',
    masaKerja: '0 Tahun, 0 Bulan, 29 Hari',
    kontrakKe: 0,
    gajiPokok: 1800000,
    tunjKslmtn: 80000,
    tunjJamkes: 75000,
    potJamkes: 75000,
  }),
  makeEmp({
    id: 'emp_24',
    nama: 'NAZWA NURALISYA',
    bagian: 'Cs/Display',
    tglMasuk: '15/09/2026',
    lepasTraining: '15 November 2026',
    masaKerja: '0 Tahun, 0 Bulan, 15 Hari',
    kontrakKe: 0,
    gajiPokok: 1753333,
    tunjJamkes: 75000,
    potJamkes: 75000,
  }),
  makeEmp({
    id: 'emp_25',
    nama: 'HENDRA HERMAWAN',
    bagian: 'Sambal',
    tglMasuk: '15/09/2026',
    lepasTraining: '15 November 2026',
    masaKerja: '0 Tahun, 0 Bulan, 15 Hari',
    kontrakKe: 0,
    gajiPokok: 1753333,
    tunjKslmtn: 42667,
    tunjJamkes: 75000,
    potJamkes: 75000,
    potBon: 500000,
  }),
  makeEmp({
    id: 'emp_26',
    nama: 'FAZAR',
    bagian: 'Gorengan/Stelling',
    tglMasuk: '01/11/2026',
    lepasTraining: '01 Januari 2027',
    masaKerja: 'RESIGN',
    kontrakKe: 0,
    cntJam: 2,
    gajiPokok: 963333,
    potJam: 9175,
  }),
  makeEmp({
    id: 'emp_27',
    nama: 'DANI',
    bagian: 'Cs/Delivery',
    tglMasuk: '01/11/2026',
    lepasTraining: '01 Januari 2027',
    masaKerja: 'RESIGN',
    kontrakKe: 0,
    cntJam: 2,
    gajiPokok: 963333,
    potJam: 9175,
  }),
  makeEmp({
    id: 'emp_28',
    nama: 'ZULFIKRI',
    bagian: 'Cs/Delivery',
    tglMasuk: '20/11/2026',
    lepasTraining: '20 Januari 2027',
    masaKerja: '0 Tahun, 0 Bulan, 10 Hari',
    kontrakKe: 0,
    gajiPokok: 623333,
  }),
  makeEmp({
    id: 'emp_29',
    nama: 'AZKA',
    bagian: 'Gorengan/Stelling',
    tglMasuk: '21/11/2026',
    lepasTraining: '21 Januari 2027',
    masaKerja: '0 Tahun, 0 Bulan, 9 Hari',
    kontrakKe: 0,
    gajiPokok: 566667,
  }),
];

function buildDayRow(
  entries: Record<number, AbsensiStatusCode>
): Record<string, AbsensiStatusCode> {
  const row: Record<string, AbsensiStatusCode> = {};
  for (const [k, v] of Object.entries(entries)) {
    row[String(k)] = v;
  }
  return row;
}

function statusRange(
  from: number,
  to: number,
  code: AbsensiStatusCode
): Record<number, AbsensiStatusCode> {
  const out: Record<number, AbsensiStatusCode> = {};
  for (let d = from; d <= to; d++) {
    out[d] = code;
  }
  return out;
}

const NOVEMBER_2026_ABSENSI: PimpinanAbsensiData = {
  periodLabel: 'Okt-26 / Nov-26',
  daysInMonth: 30,
  startWeekdayIdx: 0, // Ming, Sen, Sel, ...
  grid: {
    emp_01: buildDayRow({ 4: 'CUTI', 5: 'CUTI' }),
    emp_02: buildDayRow({ 8: 'OFF', 9: 'OFF', 10: 'OFF', 23: 'OFF', 25: 'OFF' }),
    emp_03: buildDayRow({ 7: 'OFF', 11: 'OFF', 26: 'OFF' }),
    emp_04: buildDayRow({ 1: 'OFF', 2: 'OFF', 15: 'OFF', 16: 'OFF', 29: 'OFF' }),
    emp_05: buildDayRow({ 5: 'OFF', 10: 'OFF', 17: 'OFF', 24: 'OFF' }),
    emp_06: buildDayRow({ 1: 'OFF', 10: 'OFF', 24: 'OFF' }),
    emp_07: buildDayRow({ 5: 'OFF', 11: 'OFF', 18: 'OFF', 28: 'OFF' }),
    emp_08: buildDayRow({ 3: 'OFF', 13: 'OFF', 21: 'OFF', 25: 'OFF' }),
    emp_09: buildDayRow({ 4: 'OFF', 9: 'OFF', 18: 'OFF', 26: 'OFF' }),
    emp_10: buildDayRow({ 2: 'OFF', 7: 'OFF', 17: 'OFF', 27: 'OFF' }),
    emp_11: buildDayRow({ 1: 'OFF', 8: 'OFF', 15: 'OFF', 21: 'SND', 29: 'OFF' }),
    emp_12: buildDayRow(statusRange(15, 30, 'KLR')),
    emp_13: buildDayRow({ 2: 'OFF', 12: 'OFF', 19: 'OFF', 25: 'OFF' }),
    emp_14: buildDayRow({ 4: 'OFF', 12: 'OFF', 19: 'OFF', 26: 'OFF' }),
    emp_15: buildDayRow({ 9: 'OFF', 16: 'SND', 23: 'OFF' }),
    emp_16: buildDayRow({ 6: 'OFF', 14: 'OFF', 16: 'OFF', 21: 'IZIN', 23: 'OFF' }),
    emp_17: buildDayRow({ 6: 'OFF', 15: 'OFF', 19: 'OFF', 28: 'OFF' }),
    emp_18: buildDayRow({ 6: 'OFF', 11: 'OFF', 16: 'OFF', 23: 'OFF' }),
    emp_19: buildDayRow({ 6: 'OFF', 16: 'OFF', 23: 'OFF', 30: 'OFF' }),
    emp_20: buildDayRow({ 7: 'OFF', 13: 'OFF', 21: 'SND', 22: 'SND', 25: 'OFF' }),
    emp_21: buildDayRow({ 3: 'OFF', 12: 'OFF', 24: 'OFF' }),
    emp_22: buildDayRow({ 6: 'OFF', 12: 'OFF', 24: 'OFF' }),
    emp_23: buildDayRow({ 3: 'OFF', 9: 'OFF', 17: 'OFF', 22: 'OFF' }),
    emp_24: buildDayRow({ 2: 'OFF', 13: 'OFF', 22: 'OFF' }),
    emp_25: buildDayRow({ 8: 'OFF', 15: 'OFF', 21: 'OFF', 27: 'OFF' }),
    emp_26: buildDayRow(statusRange(18, 30, 'KLR')),
    emp_27: buildDayRow(statusRange(18, 30, 'KLR')),
    emp_28: buildDayRow(statusRange(1, 19, 'BM')),
    emp_29: buildDayRow(statusRange(1, 20, 'BM')),
  },
  lemburRows: [
    {
      id: 'lbr_1',
      tanggal: '22/11/2026',
      namaKaryawan: 'ARYA SAPUTRA',
      mulai: '16.00',
      selesai: '18.00',
      durasiJam: 2,
      alasan: 'Backup CS',
    },
    {
      id: 'lbr_2',
      tanggal: '19/11/2026',
      namaKaryawan: 'ENCEP SUPARMAN',
      mulai: '12.00',
      selesai: '13.00',
      durasiJam: 1,
      alasan: 'Delivery',
    },
    {
      id: 'lbr_3',
      tanggal: '18/11/2026',
      namaKaryawan: 'ARYA SAPUTRA',
      mulai: '16.00',
      selesai: '17.00',
      durasiJam: 1,
      alasan: 'Delivery',
    },
    {
      id: 'lbr_4',
      tanggal: '17/11/2026',
      namaKaryawan: 'PEBI SRI ASTUTI',
      mulai: '20.00',
      selesai: '22.00',
      durasiJam: 2,
      alasan: 'Backup Tongseng/kasir',
    },
    {
      id: 'lbr_5',
      tanggal: '14/11/2026',
      namaKaryawan: 'RIDWAN SAPUTRA',
      mulai: '05.00',
      selesai: '08.00',
      durasiJam: 3,
      alasan: 'Naskot Pagi',
    },
    {
      id: 'lbr_6',
      tanggal: '14/11/2026',
      namaKaryawan: 'IHSAN NUDIN',
      mulai: '06.00',
      selesai: '07.00',
      durasiJam: 1,
      alasan: 'Naskot Pagi',
    },
    {
      id: 'lbr_7',
      tanggal: '13/11/2026',
      namaKaryawan: 'ANISA SITI SARAH',
      mulai: '10.00',
      selesai: '13.00',
      durasiJam: 3,
      alasan: 'Backup Jumatan',
    },
    {
      id: 'lbr_8',
      tanggal: '22/11/2026',
      namaKaryawan: 'AULIA',
      mulai: '17.00',
      selesai: '21.00',
      durasiJam: 4,
      alasan: 'Backup Kasir Sakit',
    },
    {
      id: 'lbr_9',
      tanggal: '28/11/2026',
      namaKaryawan: 'RIDWAN SAPUTRA',
      mulai: '06.00',
      selesai: '07.00',
      durasiJam: 1,
      alasan: 'Naskot Pagi',
    },
  ],
  izinSakitRows: [
    {
      id: 'izs_1',
      tanggal: '17/11/2026',
      namaKaryawan: 'ANISA SITI SARAH',
      sakit: 'SND',
      izin: '',
      alfa: '',
      alasan: 'Demam tinggi',
    },
    {
      id: 'izs_2',
      tanggal: '21/11/2026',
      namaKaryawan: 'INDAH NOVIANTI',
      sakit: 'SND',
      izin: '',
      alfa: '',
      alasan: 'GERD',
    },
    {
      id: 'izs_3',
      tanggal: '22/11/2026',
      namaKaryawan: 'GIES SYALWA',
      sakit: 'SND',
      izin: '',
      alfa: '',
      alasan: 'Jatuh Dari Motor',
    },
    {
      id: 'izs_4',
      tanggal: '22/11/2026',
      namaKaryawan: 'INDAH NOVIANTI',
      sakit: 'SND',
      izin: '',
      alfa: '',
      alasan: 'GERD',
    },
    {
      id: 'izs_5',
      tanggal: '22/11/2026',
      namaKaryawan: 'MELAN JUNIAR',
      sakit: '',
      izin: 'Izin',
      alfa: '',
      alasan: 'Jaga Keluarga di RS',
    },
  ],
};

function clonePimpinanMonth(
  data: PimpinanPayrollMonthData
): PimpinanPayrollMonthData {
  return {
    monthKey: data.monthKey,
    employees: data.employees.map((e) => ({ ...e })),
    slipMeta: { ...data.slipMeta },
    jurnalSettings: { ...data.jurnalSettings },
    absensi: {
      ...data.absensi,
      grid: Object.fromEntries(
        Object.entries(data.absensi.grid).map(([k, v]) => [k, { ...v }])
      ),
      lemburRows: data.absensi.lemburRows.map((r) => ({ ...r })),
      izinSakitRows: data.absensi.izinSakitRows.map((r) => ({ ...r })),
    },
  };
}

export function createInitialPimpinanPayrollStore(): PimpinanPayrollStore {
  const store: PimpinanPayrollStore = {};
  for (const [mk, monthData] of Object.entries(PIMPINAN_PAYROLL_HISTORY_2026)) {
    store[mk] = clonePimpinanMonth(monthData);
  }
  store['2026-11'] = {
    monthKey: '2026-11',
    employees: NOVEMBER_2026_EMPLOYEES.map((e) => ({ ...e })),
    slipMeta: {
      cabang: 'CABANG BANDUNG',
      gajiBulanLabel: 'November-26',
      tanggalCetak: 'Bandung, 1 Desember 2026',
      jabatanPenandatangan: 'Bendahara',
      namaPenandatangan: 'Aulia',
    },
    jurnalSettings: {
      holdingJamkes: 50000,
      omsetLabel: 'Asumsi Omset Agustus',
      asumsiOmset: 442045387,
      rataRataHari: 31,
    },
    absensi: {
      ...NOVEMBER_2026_ABSENSI,
      grid: Object.fromEntries(
        Object.entries(NOVEMBER_2026_ABSENSI.grid).map(([k, v]) => [
          k,
          { ...v },
        ])
      ),
      lemburRows: NOVEMBER_2026_ABSENSI.lemburRows.map((r) => ({ ...r })),
      izinSakitRows: NOVEMBER_2026_ABSENSI.izinSakitRows.map((r) => ({ ...r })),
    },
  };
  return store;
}

function getDaysInYearMonth(monthKey: string): {
  daysInMonth: number;
  startWeekdayIdx: number;
  slipMonthLabel: string;
  slipDateLabel: string;
} {
  const [yStr, mStr] = monthKey.split('-');
  const year = Number(yStr) || 2026;
  const month = Number(mStr) || 11;
  const daysInMonth = new Date(year, month, 0).getDate();
  const startWeekdayIdx = new Date(year, month - 1, 1).getDay();

  const monthNames = [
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
  const mName = monthNames[(month - 1) % 12] || 'Bulan';
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear = month === 12 ? year + 1 : year;
  const nextMName = monthNames[(nextMonth - 1) % 12] || 'Bulan';

  return {
    daysInMonth,
    startWeekdayIdx,
    slipMonthLabel: `${mName}-${String(year).slice(-2)}`,
    slipDateLabel: `Bandung, 1 ${nextMName} ${nextYear}`,
  };
}

export function createDefaultPimpinanPayrollMonth(
  monthKey: string,
  template?: PimpinanPayrollMonthData
): PimpinanPayrollMonthData {
  if (!template) {
    const seeded = createInitialPimpinanPayrollStore();
    if (seeded[monthKey]) {
      return seeded[monthKey];
    }
  }
  const meta = getDaysInYearMonth(monthKey);
  const baseEmployees = (template?.employees ?? NOVEMBER_2026_EMPLOYEES)
    .filter((e) => e.masaKerja.trim().toUpperCase() !== 'RESIGN')
    .map((e) => ({
      ...e,
      cntLembur: 0,
      cntSnd: 0,
      cntSd: 0,
      cntIzin: 0,
      cntAlfa: 0,
      cntTlt: 0,
      cntJam: 0,
      cntHari: 0,
      lemburRp: 0,
      tglMerahRp: 0,
      potIsOverride: null,
      potHari: 0,
      potJam: 0,
      potTelat: 0,
      potSakit: 0,
      potIjin: 0,
      potAlfa: 0,
      potBon: 0,
      naskotCount: 0,
    }));

  return {
    monthKey,
    employees: baseEmployees,
    slipMeta: {
      cabang: template?.slipMeta.cabang ?? 'CABANG BANDUNG',
      gajiBulanLabel: meta.slipMonthLabel,
      tanggalCetak: meta.slipDateLabel,
      jabatanPenandatangan:
        template?.slipMeta.jabatanPenandatangan ?? 'Bendahara',
      namaPenandatangan: template?.slipMeta.namaPenandatangan ?? 'Aulia',
    },
    jurnalSettings: {
      holdingJamkes: template?.jurnalSettings.holdingJamkes ?? 50000,
      omsetLabel: template?.jurnalSettings.omsetLabel ?? 'Asumsi Omset Bulan Ini',
      asumsiOmset: template?.jurnalSettings.asumsiOmset ?? 0,
      rataRataHari: meta.daysInMonth,
    },
    absensi: {
      periodLabel: meta.slipMonthLabel,
      daysInMonth: meta.daysInMonth,
      startWeekdayIdx: meta.startWeekdayIdx,
      grid: {},
      lemburRows: [],
      izinSakitRows: [],
      jadwalSif: createDefaultJadwalSifForMonth(monthKey, baseEmployees),
    },
  };
}

export function autoApplyBmKlrToMonth(
  monthData: PimpinanPayrollMonthData,
  onlyIfUnset = false
): { data: PimpinanPayrollMonthData; changed: boolean } {
  const days = monthData.absensi.daysInMonth;
  if (onlyIfUnset) {
    for (const empRow of Object.values(monthData.absensi.grid)) {
      for (const code of Object.values(empRow)) {
        if (code === 'BM' || code === 'KLR') {
          return { data: monthData, changed: false };
        }
      }
    }
  }

  let changed = false;
  const nextGrid: Record<string, Record<string, AbsensiStatusCode>> = {
    ...monthData.absensi.grid,
  };

  for (const emp of monthData.employees) {
    const origRow = monthData.absensi.grid[emp.id] ?? {};
    const empRow: Record<string, AbsensiStatusCode> = { ...origRow };
    let rowChanged = false;

    const jm = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec((emp.tglMasuk || '').trim());
    const joinDay =
      jm && `${jm[3]}-${jm[2]}` === monthData.monthKey ? Number(jm[1]) : 0;
    const isResign =
      /resign|keluar/i.test(emp.masaKerja || '') ||
      /resign|keluar/i.test(emp.keteranganKontrak || '');

    // 1. Mid-month joiner: mark days 1..(joinDay - 1) as BM
    if (joinDay > 1) {
      let cleanBeforeJoin = true;
      for (let d = 1; d < joinDay && d <= days; d++) {
        const cur = empRow[String(d)] ?? '';
        if (onlyIfUnset) {
          if (cur !== '' && cur !== 'OFF') {
            cleanBeforeJoin = false;
            break;
          }
        } else if (cur !== '' && cur !== 'OFF' && cur !== 'BM') {
          cleanBeforeJoin = false;
          break;
        }
      }
      if (cleanBeforeJoin) {
        for (let d = 1; d < joinDay && d <= days; d++) {
          const cur = empRow[String(d)] ?? '';
          if (onlyIfUnset ? cur === 'OFF' : cur === '' || cur === 'OFF') {
            empRow[String(d)] = 'BM';
            rowChanged = true;
          }
        }
      }
    }

    // 2. Trailing OFF run for resigners or long trailing OFF (>= 5/10 days) -> KLR
    let trailStart = days + 1;
    for (let d = days; d >= 1; d--) {
      const cur = empRow[String(d)] ?? '';
      if (cur === 'OFF') {
        trailStart = d;
      } else {
        break;
      }
    }
    const trailLen = days - trailStart + 1;
    const minTrail = onlyIfUnset ? (isResign ? 1 : 10) : isResign ? 1 : 5;
    if (trailLen >= minTrail) {
      for (let d = trailStart; d <= days; d++) {
        if (empRow[String(d)] !== 'KLR') {
          empRow[String(d)] = 'KLR';
          rowChanged = true;
        }
      }
    }

    if (rowChanged) {
      nextGrid[emp.id] = empRow;
      changed = true;
    }
  }

  if (!changed) {
    return { data: monthData, changed: false };
  }

  return {
    changed: true,
    data: {
      ...monthData,
      absensi: {
        ...monthData.absensi,
        grid: nextGrid,
      },
    },
  };
}
