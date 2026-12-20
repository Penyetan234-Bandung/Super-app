export type CategoryId =
  | 'sayuran'
  | 'daging'
  | 'supplies'
  | 'minuman'
  | 'gudang'
  | 'es_softdrink'
  | 'bumbu'
  | 'biang'
  | 'gas_arang'
  | 'sayuran_karyawan'
  | 'lain_lain';

export type CostGroup = 'bahan_baku_1' | 'bahan_baku_2' | 'gas_arang' | 'supplies' | 'lainnya';

export interface CategoryMeta {
  id: CategoryId;
  title: string;
  rekapTitle: string;
  monthlyTitle: string;
  costGroup: CostGroup;
  columnSide: 'left' | 'right';
  minPrintRows: number;
  allowInlineNameEdit?: boolean;
}

export interface ShoppingItem {
  id: string;
  categoryId: CategoryId;
  name: string;
  unit: string;
  sisa: string;
  beli: string;
  jml: number;
  isCustom?: boolean;
  kasirChecked?: boolean;
  kasirTimbangan?: string;
  kasirNote?: string;
  kasirCheckedBy?: string;
  kasirCheckedAt?: string;
}

export interface ExtraExpenses {
  belanjaSore: number;
  bensin: number;
  parkir: number;
  uangMakan: number;
}

export interface SignOff {
  disusunOleh: string;
  diperiksaOleh: string;
  disetujuiOleh: string;
}

export interface DailyShoppingSheet {
  id: string;
  dateISO: string;
  dateLabel: string;
  items: ShoppingItem[];
  extraExpenses: ExtraExpenses;
  modalBelanja: number;
  signOff: SignOff;
  updatedAt: string;
}

export interface MonthlyItemStockMeta {
  stokAwal: number;
  stokAwalOverride?: number | null;
  pakaiTarget: number;
  stokAkhirOverride?: number | null;
  hargaOverride?: number | null;
  customCategoryId?: CategoryId;
  customName?: string;
  customUnit?: string;
  isCustom?: boolean;
  isDeleted?: boolean;
}

export type MonthlyStockStore = Record<string, Record<string, MonthlyItemStockMeta>>;

export interface KaryawanBumbuRow {
  id: string;
  linkedItemId?: string;
  costGroup: 'bahan_baku_1' | 'bahan_baku_2';
  name: string;
  unit: string;
  qty: number;
  defaultPrice: number;
  priceOverride?: number | null;
}

export interface MenuOrPraktekRow {
  id: string;
  name: string;
  unit: string;
  qty: number;
  price: number;
}

export interface DamagedMaterialRow {
  id: string;
  linkedItemId?: string;
  name: string;
  unit: string;
  qty: number;
  price: number;
  note: string;
}

export interface KaryawanAndRusakMonthData {
  karyawanMess: number;
  karyawanLuarMess: number;
  hariMess: number;
  hariLuarMess: number;
  berasPriceOverride?: number | null;
  gulaPriceOverride?: number | null;
  tehPociPriceOverride?: number | null;
  tehGopekPriceOverride?: number | null;
  bumbuRows: KaryawanBumbuRow[];
  testFoodRows: MenuOrPraktekRow[];
  praktekRows: MenuOrPraktekRow[];
  rusakRows: DamagedMaterialRow[];
}

export type KaryawanAndRusakStore = Record<string, KaryawanAndRusakMonthData>;

export type MatangSambalSectionId = 'matang' | 'sambal' | 'celupan';

export interface MatangSambalRow {
  id: string;
  section: MatangSambalSectionId;
  name: string;
  unit: string;
  stokAwalOverride?: number | null;
  pakai: number | null;
  stokAkhir: number | null;
  price: number;
  note?: string;
}

export interface MatangSambalMonthData {
  rows: MatangSambalRow[];
}

export type MatangSambalStore = Record<string, MatangSambalMonthData>;

export interface PriceListItem {
  id: string;
  name: string;
  unit: string;
  harga: number;
  hargaOverride?: number | null;
  porsi: number | null;
  note: string;
  linkedItemId?: string;
}

export type HppRecipeGroup =
  | 'sayur_tumis'
  | 'pepes_bumbu'
  | 'goreng_bakar'
  | 'balado_capcay'
  | 'sambal_ulek'
  | 'sambal_padang_dadak'
  | 'sambal_pelengkap'
  | 'nasi';

export interface HppIngredientRow {
  id: string;
  name: string;
  unit: string;
  qty: number;
  defaultPrice: number;
  priceOverride?: number | null;
  linkedShoppingItemId?: string;
  linkedRecipeId?: string;
}

export interface HppRecipe {
  id: string;
  name: string;
  group: HppRecipeGroup;
  gasPct: number;
  yieldPortions: number;
  resultLabel: string;
  ingredients: HppIngredientRow[];
  extraAfterGasRows?: HppIngredientRow[];
  isCustom?: boolean;
}

export interface LalapanItem {
  id: string;
  name: string;
  unit: string;
  qty: number;
  defaultPrice: number;
  priceOverride?: number | null;
  portionsPerUnit: number;
  linkedShoppingItemId?: string;
}

export interface HppSambalData {
  recipes: HppRecipe[];
  lalapanItems: LalapanItem[];
  rata2SambalOverride?: number | null;
}

export type NaskotVariant = 'reguler' | 'hemat';

export type NaskotProtein =
  | 'ayam_boiler'
  | 'ayam_pejantan'
  | 'lele'
  | 'nila'
  | 'bebek'
  | 'lainnya';

export type NaskotCookMethod = 'goreng' | 'bakar' | 'lainnya';

export interface NaskotItemRow {
  id: string;
  name: string;
  unit: string;
  qty: number;
  defaultPrice: number;
  priceOverride?: number | null;
  linkedHppSambalId?: string;
  linkedRawPreGas?: boolean;
  linkedLalapan?: boolean;
  linkedShoppingItemId?: string;
  linkedByNameLookup?: boolean;
  linkedHppLaukId?: string;
  linkedHppBatchGroup?: HppLaukBatchGroup;
  linkedHppSayuranId?: string;
  linkedScaleDivisor?: number;
  hasCustomSource?: boolean;
}

export interface NaskotPackage {
  id: string;
  name: string;
  variant: NaskotVariant;
  protein: NaskotProtein;
  cookMethod: NaskotCookMethod;
  operationalPct: number;
  sellingPrice: number;
  items: NaskotItemRow[];
  isCustom?: boolean;
}

export type HppLaukGroup =
  | 'ayam_rebusan'
  | 'ayam_bebek'
  | 'ikan_seafood'
  | 'jeroan_daging'
  | 'tahu_tempe_telur'
  | 'bumbu_lauk';

export type HppLaukBatchGroup =
  | 'pejantan_bakar'
  | 'pejantan_goreng'
  | 'boiler_bakar'
  | 'boiler_goreng';

export interface HppLaukPostExtraOption {
  id: string;
  label: string;
  defaultPrice: number;
  priceOverride?: number | null;
  linkedRecipeId?: string;
}

export interface HppLaukRecipe {
  id: string;
  name: string;
  group: HppLaukGroup;
  gasPct: number;
  yieldPortions: number;
  resultLabel: string;
  ingredients: HppIngredientRow[];
  postPortionExtras?: HppIngredientRow[];
  altPostPortionExtras?: HppLaukPostExtraOption[];
  secondaryYield?: {
    label: string;
    divisor: number;
  };
  sellingPrice?: number | null;
  batchAverageGroup?: HppLaukBatchGroup;
  isCustom?: boolean;
}

export interface HppLaukData {
  recipes: HppLaukRecipe[];
  olesBakarPerPorsi: number;
  olesGorengPerPorsi: number;
}

export interface StockMonitoringItemRow {
  id: string;
  name: string;
  stokAwal: number | null;
  buat: number | null;
  stokAkhir: number | null;
  plu: number | null;
}

export interface StockMonitoringDayData {
  items: StockMonitoringItemRow[];
  updatedAt: string;
}

export interface StockMonitoringMonthData {
  itemTemplates: Array<{ id: string; name: string }>;
  days: Record<number, StockMonitoringDayData>;
}

export type StockMonitoringStore = Record<string, StockMonitoringMonthData>;

export type AccessRole = 'user' | 'admin' | 'pimpinan' | 'kasir' | 'karyawan';

export type AbsensiStatusCode =
  | ''
  | 'OFF'
  | 'IZIN'
  | 'SD'
  | 'SND'
  | 'ALFA'
  | 'CUTI'
  | 'SO'
  | 'BM'
  | 'KLR';

export interface PimpinanPayrollEmployee {
  id: string;
  nama: string;
  bagian: string;
  tglMasuk: string;
  lepasTraining: string;
  masaKerja: string;
  kontrakKe: number;
  // Counts / Indikator
  cntLembur: number;
  cntSnd: number;
  cntSd: number;
  cntIzin: number;
  cntAlfa: number;
  cntTlt: number;
  cntJam: number;
  cntHari: number;
  // Penghasilan
  gajiPokok: number;
  tunjPenyetaraan: number;
  tunjLain: number;
  tunjOps: number;
  tunjIstri: number;
  tunjAnak: number;
  tunjMasaKerja: number;
  tunjKslmtn: number;
  tunjKasir: number;
  tunjPulsa: number;
  tunjKompMess: number;
  tunjT4Tinggal: number;
  tunjJamkes: number;
  lemburRp: number;
  tglMerahRp: number;
  // Potongan
  isAutoZakat: boolean;
  potIsOverride: number | null;
  potJamkes: number;
  potHari: number;
  potJam: number;
  potTelat: number;
  potSakit: number;
  potIjin: number;
  potAlfa: number;
  potBon: number;
  potHutang: number;
  potBmt: number;
  potBpjs: number;
  // Saldo & Keterangan
  saldoHutKry: number;
  angsBmtKe: string;
  keteranganKontrak: string;
  naskotCount?: number;
}

export interface PimpinanSlipMeta {
  cabang: string;
  gajiBulanLabel: string;
  tanggalCetak: string;
  jabatanPenandatangan: string;
  namaPenandatangan: string;
}

export interface PimpinanJurnalSettings {
  holdingJamkes: number;
  omsetLabel: string;
  asumsiOmset: number;
  rataRataHari: number;
}

export interface PimpinanLemburRow {
  id: string;
  tanggal: string;
  namaKaryawan: string;
  mulai: string;
  selesai: string;
  durasiJam: number;
  alasan: string;
}

export interface PimpinanIzinSakitRow {
  id: string;
  tanggal: string;
  namaKaryawan: string;
  sakit: string;
  izin: string;
  alfa: string;
  alasan: string;
}

export type ShiftCode = '' | 'P' | 'S' | 'M' | 'S1' | 'OFF' | 'BLK';

export type ShiftHighlightColor = '' | 'cyan' | 'green' | 'amber';

export interface ShiftScheduleCell {
  code: ShiftCode;
  highlight?: ShiftHighlightColor;
  assignedDivisionId?: string;
}

export type ShiftDivisionColorKey =
  | 'fuchsia'
  | 'pink'
  | 'cyan'
  | 'purple'
  | 'peach'
  | 'olive'
  | 'lavender'
  | 'sky'
  | 'orange'
  | 'dark';

export interface ShiftDivisionGroup {
  id: string;
  name: string;
  colorKey: ShiftDivisionColorKey;
}

export interface ShiftScheduleRosterRow {
  id: string;
  employeeId?: string;
  noLabel: string;
  nama: string;
  tglMasuk: string;
  divisionId: string;
}

export interface ShiftScheduleNote {
  id: string;
  weekIndex: number;
  tanggal: string;
  namaKaryawan: string;
  kategori: 'lembur' | 'jam_khusus' | 'backup' | 'lainnya';
  durasiJam: number;
  catatan: string;
}

export interface ShiftLegendDefinition {
  code: 'P' | 'S' | 'M' | 'S1';
  title: string;
  hours: string;
}

export interface PimpinanJadwalSifData {
  divisions: ShiftDivisionGroup[];
  roster: ShiftScheduleRosterRow[];
  cells: Record<string, Record<string, ShiftScheduleCell>>;
  notes: ShiftScheduleNote[];
  shiftDefinitions?: ShiftLegendDefinition[];
}

export interface PimpinanAbsensiData {
  periodLabel: string;
  daysInMonth: number;
  startWeekdayIdx: number; // 0=Min, 1=Sen, ..., 6=Sab
  grid: Record<string, Record<string, AbsensiStatusCode>>;
  lemburRows: PimpinanLemburRow[];
  izinSakitRows: PimpinanIzinSakitRow[];
  jadwalSif?: PimpinanJadwalSifData;
}

export interface PimpinanPayrollMonthData {
  monthKey: string;
  employees: PimpinanPayrollEmployee[];
  slipMeta: PimpinanSlipMeta;
  jurnalSettings: PimpinanJurnalSettings;
  absensi: PimpinanAbsensiData;
}

export type PimpinanPayrollStore = Record<string, PimpinanPayrollMonthData>;

export type RfidShiftName = 'Pagi' | 'Siang' | 'Malam' | 'Non';
export type RfidTapType = 'MASUK' | 'PULANG';
export type RfidTapStatus = 'ONTIME' | 'TERLAMBAT' | 'VIP' | 'PULANG';

export interface PimpinanRfidLog {
  id: string;
  uid: string;
  nama: string;
  bagian: string;
  keterangan: string;
  jk: string;
  dateISO: string;
  monthKey: string;
  timeWIB: string;
  timestampMs: number;
  shift: RfidShiftName;
  tapType: RfidTapType;
  status: RfidTapStatus;
  lateMinutes: number;
  isVip: boolean;
  employeeId?: string;
  source: string;
}

export interface PimpinanRfidCard {
  uid: string;
  nama: string;
  bagian: string;
  keterangan: string;
  jk: string;
  isVip: boolean;
  active: boolean;
  shiftOverride: 'AUTO' | 'Pagi' | 'Siang' | 'Malam';
  employeeId?: string;
  lastTapDateISO?: string;
  lastTapTimeWIB?: string;
  lastTapStatus?: RfidTapStatus;
  totalTaps: number;
}

export interface PimpinanRfidDeviceKeyEntry {
  id: string;
  label: string;
  keyHash: string;
  last4: string;
  active: boolean;
  createdAtISO: string;
}

export interface PimpinanRfidShiftCutoff {
  pagiStartHour: number;
  pagiCutoff: string;
  siangStartHour: number;
  siangCutoff: string;
  malamStartHour: number;
  malamCutoff: string;
  malamEndHour: number;
  pulangMinGapMinutes: number;
}

export interface PimpinanRfidFonnteConfig {
  enabled: boolean;
  target: string;
  token?: string;
}

export interface PimpinanRfidConfig {
  id: 'settings';
  shiftConfig: PimpinanRfidShiftCutoff;
  deviceKeys: PimpinanRfidDeviceKeyEntry[];
  fonnteConfig?: PimpinanRfidFonnteConfig;
  updatedByUid: string;
  updatedByEmail: string;
}

export type MonitoringShiftKey = 'shift1' | 'shift2';

export interface PeralatanDayEntry {
  shift1: Record<string, number | null>;
  shift2: Record<string, number | null>;
  petugas1?: string;
  petugas2?: string;
  note1?: string;
  note2?: string;
  updatedAt?: string;
}

export interface PeralatanMonthlyRow {
  stokAwal: number | null;
  stokAkhir: number | null;
  keterangan: string;
}

export interface MonitoringPeralatanMonthData {
  monthKey: string;
  daily: Record<string, PeralatanDayEntry>;
  monthly: Record<string, PeralatanMonthlyRow>;
}

export type MonitoringPeralatanStore = Record<string, MonitoringPeralatanMonthData>;

export type KebersihanAreaId =
  | 'mess'
  | 'mushola'
  | 'toilet'
  | 'kantor'
  | 'area'
  | 'sb'
  | 'sgp'
  | 'tgk'
  | 'jam_ramai';

export type KebersihanBagianGroupId =
  | 'bagian'
  | 'fasilitas';

export type KebersihanBagianId =
  | 'sambal'
  | 'blonk'
  | 'stelling'
  | 'gorengan'
  | 'pantry'
  | 'tongseng'
  | 'kasir'
  | 'area'
  | 'jam_ramai'
  | 'toilet'
  | 'mushola'
  | 'mess'
  | 'kantor';

export interface KebersihanDayEntry {
  s1: string[];
  s2: string[];
  p1?: string;
  p2?: string;
  n1?: string;
  n2?: string;
  updatedAt?: string;
}

export interface KebersihanAreaMonthData {
  days: Record<string, KebersihanDayEntry>;
}

export interface MonitoringKebersihanMonthData {
  monthKey: string;
  areas: Record<string, KebersihanAreaMonthData>;
}

export type MonitoringKebersihanStore = Record<string, MonitoringKebersihanMonthData>;

export type ActiveTab =
  | 'home'
  | 'input'
  | 'rekap'
  | 'monthly'
  | 'stok_akhir'
  | 'matang_sambal'
  | 'monitoring_stok'
  | 'monitoring_peralatan'
  | 'monitoring_kebersihan'
  | 'rusak_karyawan'
  | 'daftar_harga'
  | 'hpp_sayuran'
  | 'hpp_sambal'
  | 'hpp_lauk'
  | 'hpp_naskot'
  | 'print'
  | 'history'
  | 'akses_akun'
  | 'pimpinan_gaji'
  | 'pimpinan_absensi_rfid';
export type ItemFilter =
  | 'all'
  | 'to_buy'
  | 'has_nominal'
  | 'low_stock'
  | 'kasir_pending'
  | 'kasir_checked';

