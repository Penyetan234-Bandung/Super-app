import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User, onAuthStateChanged, signOut } from 'firebase/auth';
import {
  BarChart3,
  CalendarDays,
  Check,
  ChevronsLeft,
  ClipboardList,
  Copy,
  Crown,
  Download,
  Drumstick,
  Flame,
  Home,
  Layers,
  LogOut,
  Menu,
  Package,
  PackageCheck,
  Printer,
  Receipt,
  RefreshCw,
  RotateCcw,
  Salad,
  ScanLine,
  Search,
  ShieldCheck,
  Sparkles,
  Tags,
  Users,
  UtensilsCrossed,
  WifiOff,
  Wrench,
  X,
} from 'lucide-react';
import { AllowedAccountsManager } from './components/AllowedAccountsManager';
import {
  BahanBakuRusakKaryawan,
  exportKaryawanRusakToExcel,
} from './components/BahanBakuRusakKaryawan';
import {
  DaftarHargaBahanBaku,
  exportDaftarHargaToExcel,
} from './components/DaftarHargaBahanBaku';
import { HistoryView } from './components/HistoryView';
import { HomeDashboard } from './components/HomeDashboard';
import {
  HppLauk,
  exportHppLaukToExcel,
} from './components/HppLauk';
import {
  HppNaskot,
  exportHppNaskotToExcel,
} from './components/HppNaskot';
import {
  HppSambal,
  exportHppSambalToExcel,
} from './components/HppSambal';
import {
  HppSayuran,
  exportHppSayuranToExcel,
} from './components/HppSayuran';
import { MonthlyMonitoring } from './components/MonthlyMonitoring';
import {
  MonitoringKebersihan,
  exportMonitoringKebersihanToExcel,
} from './components/MonitoringKebersihan';
import {
  MonitoringPeralatan,
  exportMonitoringPeralatanToExcel,
} from './components/MonitoringPeralatan';
import {
  MonitoringStok,
  exportMonitoringStokToExcel,
} from './components/MonitoringStok';
import {
  PimpinanDashboard,
  exportPimpinanPayrollToExcel,
} from './components/PimpinanDashboard';
import { PimpinanRfidAbsensi } from './components/PimpinanRfidAbsensi';
import { PrintSheet } from './components/PrintSheet';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SupabaseMigrationPanel } from './components/SupabaseMigrationPanel';
import { RekapPanel } from './components/RekapPanel';
import { ShoppingTable } from './components/ShoppingTable';
import {
  StokAkhirBeliMode,
  StokAkhirBulanan,
} from './components/StokAkhirBulanan';
import {
  StokAkhirMatangSambal,
  exportMatangSambalToExcel,
} from './components/StokAkhirMatangSambal';
import {
  CATEGORIES,
  createBlankSheet,
  formatIndonesianDateLabel,
  formatMonthLabel,
  getTodayISO,
  hydrateSheetCatalog,
} from './data/catalog';
import {
  createInitialDaftarHarga,
  hydrateDaftarHargaItems,
} from './data/daftarHargaCatalog';
import { createInitialHppLaukData } from './data/hppLaukCatalog';
import {
  createInitialHppNaskotPackages,
  hydrateHppNaskotPackages,
} from './data/hppNaskotCatalog';
import { createInitialHppSambalData } from './data/hppSambalCatalog';
import {
  createInitialHppSayuranRecipes,
  hydrateHppSayuranRecipes,
} from './data/hppSayuranCatalog';
import { LoginScreen } from './components/LoginScreen';
import { createDefaultKaryawanAndRusakData } from './data/karyawanCatalog';
import { createDefaultMatangSambalMonthData } from './data/matangSambalCatalog';
import { createEmptyKebersihanMonthData } from './data/monitoringKebersihanCatalog';
import { createEmptyPeralatanMonthData } from './data/monitoringPeralatanCatalog';
import { createDefaultStockMonitoringMonthData } from './data/monitoringStokCatalog';
import {
  createDefaultPimpinanPayrollMonth,
  createInitialPimpinanPayrollStore,
} from './data/pimpinanPayrollCatalog';
import {
  CompactDailySheet,
  compactDailySheet,
  expandCompactSheet,
} from './data/spreadsheetImport';
import {
  auth,
  isFirestoreOfflineError,
  isFirestoreQuotaError,
} from './lib/firebase';
import {
  WorkspaceConfigId,
  checkAccountAccess,
  loadKaryawanWorkspace,
  loadKasirWorkspace,
  loadMonitoringKebersihanStore,
  loadMonitoringPeralatanStore,
  loadOrSeedPimpinanPayrollStore,
  loadOrSeedWorkspace,
  saveConfigToFirestore,
  saveMonitoringKebersihanMonthToFirestore,
  saveMonitoringPeralatanMonthToFirestore,
  saveMonthToFirestore,
  savePimpinanPayrollMonthToFirestore,
  saveSharedBelanjaMonthToFirestore,
} from './services/firestoreSync';
import {
  AccessRole,
  ActiveTab,
  CategoryId,
  DailyShoppingSheet,
  ExtraExpenses,
  HppLaukData,
  HppRecipe,
  HppSambalData,
  ItemFilter,
  KaryawanAndRusakMonthData,
  KaryawanAndRusakStore,
  MatangSambalMonthData,
  MatangSambalStore,
  MonitoringKebersihanMonthData,
  MonitoringKebersihanStore,
  MonitoringPeralatanMonthData,
  MonitoringPeralatanStore,
  MonthlyItemStockMeta,
  MonthlyStockStore,
  NaskotPackage,
  PimpinanPayrollMonthData,
  PimpinanPayrollStore,
  PriceListItem,
  ShoppingItem,
  SignOff,
  StockMonitoringMonthData,
  StockMonitoringStore,
} from './types';
import {
  buildWhatsAppSummary,
  computeSheetTotals,
  exportSheetToExcel,
  formatRupiah,
  parseRupiahInput,
} from './utils/format';
import {
  buildMonthlyReport,
  exportMonthlyToExcel,
  exportStokAkhirToExcel,
  getPreviousMonthKey,
} from './utils/monthly';
import { clearSupabaseStatusCache } from './services/supabaseDb';

const STORAGE_KEY = 'penyetan234_shopping_sheets_v1';
const ACTIVE_ID_KEY = 'penyetan234_active_sheet_id_v1';
const MONTHLY_STOCK_KEY = 'penyetan234_monthly_stock_v1';
const KARYAWAN_RUSAK_KEY = 'penyetan234_karyawan_rusak_v1';
const MATANG_SAMBAL_KEY = 'penyetan234_matang_sambal_v1';
const DAFTAR_HARGA_KEY = 'penyetan234_daftar_harga_v1';
const HPP_SAYURAN_KEY = 'penyetan234_hpp_sayuran_v1';
const HPP_SAMBAL_KEY = 'penyetan234_hpp_sambal_v1';
const HPP_LAUK_KEY = 'penyetan234_hpp_lauk_v1';
const HPP_NASKOT_KEY = 'penyetan234_hpp_naskot_v1';
const MONITORING_STOK_KEY = 'penyetan234_monitoring_stok_v1';
const PIMPINAN_PAYROLL_KEY = 'penyetan234_pimpinan_payroll_v1';
const DEC_2026_PURGE_FLAG = 'penyetan234_dec2026_purged_v1';

function clearOperationalLocalStorage(): void {
  try {
    for (const key of [
      STORAGE_KEY,
      ACTIVE_ID_KEY,
      MONTHLY_STOCK_KEY,
      KARYAWAN_RUSAK_KEY,
      MATANG_SAMBAL_KEY,
      DAFTAR_HARGA_KEY,
      HPP_SAYURAN_KEY,
      HPP_SAMBAL_KEY,
      HPP_LAUK_KEY,
      HPP_NASKOT_KEY,
      MONITORING_STOK_KEY,
      PIMPINAN_PAYROLL_KEY,
    ]) {
      localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage errors
  }
}

function purgeLegacyDecember2026LocalStorageOnce(): void {
  try {
    if (localStorage.getItem(DEC_2026_PURGE_FLAG) === '1') return;

    const rawSheets = localStorage.getItem(STORAGE_KEY);
    if (rawSheets) {
      const parsed = JSON.parse(rawSheets) as DailyShoppingSheet[];
      if (Array.isArray(parsed)) {
        const filtered = parsed.filter(
          (s) => !s?.dateISO?.startsWith('2026-12')
        );
        localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered));
      }
    }

    for (const storeKey of [
      MONTHLY_STOCK_KEY,
      KARYAWAN_RUSAK_KEY,
      MATANG_SAMBAL_KEY,
      MONITORING_STOK_KEY,
    ]) {
      const raw = localStorage.getItem(storeKey);
      if (raw) {
        const obj = JSON.parse(raw) as Record<string, unknown>;
        if (obj && typeof obj === 'object' && '2026-12' in obj) {
          delete obj['2026-12'];
          localStorage.setItem(storeKey, JSON.stringify(obj));
        }
      }
    }

    localStorage.setItem(DEC_2026_PURGE_FLAG, '1');
  } catch {
    // Ignore storage errors
  }
}

function loadInitialState(): {
  sheets: DailyShoppingSheet[];
  activeId: string;
} {
  purgeLegacyDecember2026LocalStorageOnce();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as CompactDailySheet[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        const hydrated = parsed.map(expandCompactSheet);
        const savedActiveId = localStorage.getItem(ACTIVE_ID_KEY);
        const found = hydrated.find((s) => s.id === savedActiveId);
        return {
          sheets: hydrated,
          activeId: found ? found.id : hydrated[0].id,
        };
      }
    }
  } catch {
    // Fall back to lightweight placeholder while cloud workspace loads
  }
  const initial = createBlankSheet(getTodayISO());
  return { sheets: [initial], activeId: initial.id };
}

function loadMonthlyStockStore(): MonthlyStockStore {
  try {
    const raw = localStorage.getItem(MONTHLY_STOCK_KEY);
    if (raw) {
      return JSON.parse(raw) as MonthlyStockStore;
    }
  } catch {
    // Ignore parse error
  }
  return {};
}

function loadKaryawanRusakStore(): KaryawanAndRusakStore {
  try {
    const raw = localStorage.getItem(KARYAWAN_RUSAK_KEY);
    if (raw) {
      return JSON.parse(raw) as KaryawanAndRusakStore;
    }
  } catch {
    // Ignore parse error
  }
  return {};
}

function loadMatangSambalStore(): MatangSambalStore {
  try {
    const raw = localStorage.getItem(MATANG_SAMBAL_KEY);
    if (raw) {
      return JSON.parse(raw) as MatangSambalStore;
    }
  } catch {
    // Ignore parse error
  }
  return {};
}

function loadMonitoringStokStore(): StockMonitoringStore {
  try {
    const raw = localStorage.getItem(MONITORING_STOK_KEY);
    if (raw) {
      return JSON.parse(raw) as StockMonitoringStore;
    }
  } catch {
    // Ignore parse error
  }
  return {};
}

function loadDaftarHarga(): PriceListItem[] {
  try {
    const raw = localStorage.getItem(DAFTAR_HARGA_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PriceListItem[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return hydrateDaftarHargaItems(parsed);
      }
    }
  } catch {
    // Ignore parse error
  }
  return createInitialDaftarHarga();
}

function loadHppSayuranRecipes(): HppRecipe[] {
  try {
    const raw = localStorage.getItem(HPP_SAYURAN_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as HppRecipe[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return hydrateHppSayuranRecipes(parsed);
      }
    }
  } catch {
    // Ignore parse error
  }
  return createInitialHppSayuranRecipes();
}

function loadHppSambalData(): HppSambalData {
  try {
    const raw = localStorage.getItem(HPP_SAMBAL_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as HppSambalData;
      if (parsed && Array.isArray(parsed.recipes) && parsed.recipes.length > 0) {
        return parsed;
      }
    }
  } catch {
    // Ignore parse error
  }
  return createInitialHppSambalData();
}

function loadHppLaukData(): HppLaukData {
  try {
    const raw = localStorage.getItem(HPP_LAUK_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as HppLaukData;
      if (parsed && Array.isArray(parsed.recipes) && parsed.recipes.length > 0) {
        return parsed;
      }
    }
  } catch {
    // Ignore parse error
  }
  return createInitialHppLaukData();
}

function loadHppNaskotPackages(): NaskotPackage[] {
  try {
    const raw = localStorage.getItem(HPP_NASKOT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as NaskotPackage[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return hydrateHppNaskotPackages(parsed);
      }
    }
  } catch {
    // Ignore parse error
  }
  return createInitialHppNaskotPackages();
}

type NavGroupId = 'pimpinan' | 'harian' | 'stok' | 'hpp' | 'arsip';

const NAV_GROUPS: Array<{ id: NavGroupId; title: string }> = [
  { id: 'pimpinan', title: 'Khusus Pimpinan' },
  { id: 'harian', title: 'Harian' },
  { id: 'stok', title: 'Stok & Harga' },
  { id: 'hpp', title: 'HPP Menu' },
  { id: 'arsip', title: 'Cetak & Arsip' },
];

const NAV_ITEMS: Array<{
  id: ActiveTab;
  group: NavGroupId;
  label: string;
  breadcrumb: string;
  Icon: React.FC<{ className?: string }>;
  adminOnly?: boolean;
  pimpinanOnly?: boolean;
}> = [
  {
    id: 'pimpinan_gaji',
    group: 'pimpinan',
    label: 'Ruang Pimpinan',
    breadcrumb: 'Ruang Pimpinan (Gaji, Slip & Absen)',
    Icon: Crown,
    pimpinanOnly: true,
  },
  {
    id: 'pimpinan_absensi_rfid',
    group: 'pimpinan',
    label: 'Absensi RFID',
    breadcrumb: 'Absensi Mesin RFID (Pimpinan)',
    Icon: ScanLine,
    pimpinanOnly: true,
  },
  { id: 'home', group: 'harian', label: 'Beranda', breadcrumb: 'Home', Icon: Home },
  {
    id: 'input',
    group: 'harian',
    label: 'Belanja Harian',
    breadcrumb: 'Belanja Harian',
    Icon: ClipboardList,
  },
  {
    id: 'rekap',
    group: 'harian',
    label: 'Rekap Harian',
    breadcrumb: 'Rekap Harian',
    Icon: Receipt,
  },
  {
    id: 'monthly',
    group: 'stok',
    label: 'Monitoring Bulanan',
    breadcrumb: 'Monitoring Bulanan',
    Icon: BarChart3,
  },
  {
    id: 'stok_akhir',
    group: 'stok',
    label: 'Stok Akhir',
    breadcrumb: 'Stok Akhir Bulanan',
    Icon: PackageCheck,
  },
  {
    id: 'matang_sambal',
    group: 'stok',
    label: 'Stok Matang',
    breadcrumb: 'Stok Akhir Matang & Sambal',
    Icon: UtensilsCrossed,
  },
  {
    id: 'monitoring_stok',
    group: 'stok',
    label: 'Monitoring Stok',
    breadcrumb: 'Monitoring Stok Harian',
    Icon: Layers,
  },
  {
    id: 'monitoring_peralatan',
    group: 'stok',
    label: 'Monitoring Peralatan',
    breadcrumb: 'Monitoring Peralatan (Shift 1 & 2)',
    Icon: Wrench,
  },
  {
    id: 'monitoring_kebersihan',
    group: 'stok',
    label: 'Monitoring Kebersihan',
    breadcrumb: 'Monitoring Kebersihan (Shift 1 & 2)',
    Icon: Sparkles,
  },
  {
    id: 'rusak_karyawan',
    group: 'stok',
    label: 'Rusak & Karyawan',
    breadcrumb: 'Bahan Baku Rusak & Karyawan',
    Icon: Users,
  },
  {
    id: 'daftar_harga',
    group: 'stok',
    label: 'Daftar Harga',
    breadcrumb: 'Daftar Harga Bahan Baku',
    Icon: Tags,
  },
  {
    id: 'hpp_sayuran',
    group: 'hpp',
    label: 'HPP Sayuran',
    breadcrumb: 'HPP Sayuran',
    Icon: Salad,
  },
  {
    id: 'hpp_sambal',
    group: 'hpp',
    label: 'HPP Sambal & Nasi',
    breadcrumb: 'HPP Sambal & Nasi',
    Icon: Flame,
  },
  {
    id: 'hpp_lauk',
    group: 'hpp',
    label: 'HPP Lauk',
    breadcrumb: 'HPP Lauk',
    Icon: Drumstick,
  },
  {
    id: 'hpp_naskot',
    group: 'hpp',
    label: 'HPP Naskot',
    breadcrumb: 'HPP Naskot',
    Icon: Package,
  },
  {
    id: 'print',
    group: 'arsip',
    label: 'Cetak Form',
    breadcrumb: 'Pratinjau Cetak',
    Icon: Printer,
  },
  {
    id: 'history',
    group: 'arsip',
    label: 'Riwayat Harian',
    breadcrumb: 'Riwayat Harian',
    Icon: CalendarDays,
  },
  {
    id: 'akses_akun',
    group: 'arsip',
    label: 'Akun Terpilih',
    breadcrumb: 'Daftar Akun Terpilih',
    Icon: ShieldCheck,
    adminOnly: true,
  },
];

type AccessStatus = 'idle' | 'checking' | 'allowed' | 'denied' | 'error';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [verificationTick, setVerificationTick] = useState(0);
  const [accessStatus, setAccessStatus] = useState<AccessStatus>('idle');
  const [accessRole, setAccessRole] = useState<AccessRole>('user');
  const [accessErrorMsg, setAccessErrorMsg] = useState<string | null>(null);
  const [accessIsQuotaError, setAccessIsQuotaError] = useState(false);
  const [accessCheckTick, setAccessCheckTick] = useState(0);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [cloudOffline, setCloudOffline] = useState(false);
  const [retryCloudSyncTick, setRetryCloudSyncTick] = useState(0);
  const [asyncError, setAsyncError] = useState<Error | null>(null);

  if (asyncError) {
    throw asyncError;
  }

  const initialState = useMemo(() => loadInitialState(), []);
  const [sheets, setSheets] = useState<DailyShoppingSheet[]>(initialState.sheets);
  const [activeSheetId, setActiveSheetId] = useState<string>(initialState.activeId);
  const [monthlyStockStore, setMonthlyStockStore] = useState<MonthlyStockStore>(
    () => loadMonthlyStockStore()
  );
  const [karyawanRusakStore, setKaryawanRusakStore] =
    useState<KaryawanAndRusakStore>(() => loadKaryawanRusakStore());
  const [matangSambalStore, setMatangSambalStore] =
    useState<MatangSambalStore>(() => loadMatangSambalStore());
  const [monitoringStokStore, setMonitoringStokStore] =
    useState<StockMonitoringStore>(() => loadMonitoringStokStore());
  const [daftarHargaItems, setDaftarHargaItems] = useState<PriceListItem[]>(
    () => loadDaftarHarga()
  );
  const [hppSayuranRecipes, setHppSayuranRecipes] = useState<HppRecipe[]>(() =>
    loadHppSayuranRecipes()
  );
  const [hppSambalData, setHppSambalData] = useState<HppSambalData>(() =>
    loadHppSambalData()
  );
  const [hppLaukData, setHppLaukData] = useState<HppLaukData>(() =>
    loadHppLaukData()
  );
  const [hppNaskotPackages, setHppNaskotPackages] = useState<NaskotPackage[]>(
    () => loadHppNaskotPackages()
  );
  const [pimpinanPayrollStore, setPimpinanPayrollStore] =
    useState<PimpinanPayrollStore>({});
  const [pimpinanMonthKey, setPimpinanMonthKey] = useState<string>('2026-11');

  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [selectedCategory, setSelectedCategory] = useState<CategoryId | 'all'>(
    'sayuran'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [itemFilter, setItemFilter] = useState<ItemFilter>('all');

  const [copiedWA, setCopiedWA] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [editingModal, setEditingModal] = useState(false);

  const activeSheet = useMemo(() => {
    return sheets.find((s) => s.id === activeSheetId) ?? sheets[0];
  }, [sheets, activeSheetId]);

  const [monthKey, setMonthKey] = useState<string>(() =>
    activeSheet.dateISO.slice(0, 7)
  );
  const [stokAkhirBeliMode, setStokAkhirBeliMode] =
    useState<StokAkhirBeliMode>('avg');

  const isCloudHydratedRef = useRef(false);
  const existingMonthDocsRef = useRef<Set<string>>(new Set());
  const existingConfigDocsRef = useRef<Set<string>>(new Set());
  const existingSharedDocsRef = useRef<Set<string>>(new Set());
  const dirtyMonthsRef = useRef<Set<string>>(new Set());
  const dirtyConfigsRef = useRef<Set<WorkspaceConfigId>>(new Set());
  const syncTimerRef = useRef<number | null>(null);
  const existingPimpinanDocsRef = useRef<Set<string>>(new Set());
  const dirtyPimpinanMonthsRef = useRef<Set<string>>(new Set());
  const pimpinanSyncTimerRef = useRef<number | null>(null);
  const pimpinanStoreRef = useRef<PimpinanPayrollStore>(pimpinanPayrollStore);
  pimpinanStoreRef.current = pimpinanPayrollStore;
  const [kasirRefreshing, setKasirRefreshing] = useState(false);

  const [peralatanStore, setPeralatanStore] =
    useState<MonitoringPeralatanStore>({});
  const [kebersihanStore, setKebersihanStore] =
    useState<MonitoringKebersihanStore>({});
  const [monitoringMonthKey, setMonitoringMonthKey] = useState<string>(() =>
    getTodayISO().slice(0, 7)
  );
  const [monitoringRefreshing, setMonitoringRefreshing] = useState(false);
  const [monitoringSaving, setMonitoringSaving] = useState(false);
  const [peralatanDirty, setPeralatanDirty] = useState(false);
  const [kebersihanDirty, setKebersihanDirty] = useState(false);
  const [peralatanLastSavedAt, setPeralatanLastSavedAt] = useState<string | null>(null);
  const [kebersihanLastSavedAt, setKebersihanLastSavedAt] = useState<string | null>(null);
  const existingPeralatanDocsRef = useRef<Set<string>>(new Set());
  const existingKebersihanDocsRef = useRef<Set<string>>(new Set());
  const monitoringLoadedRef = useRef(false);
  const dirtyPeralatanMonthsRef = useRef<Set<string>>(new Set());
  const dirtyKebersihanMonthsRef = useRef<Set<string>>(new Set());
  const peralatanSyncTimerRef = useRef<number | null>(null);
  const kebersihanSyncTimerRef = useRef<number | null>(null);
  const peralatanStoreRef = useRef<MonitoringPeralatanStore>(peralatanStore);
  peralatanStoreRef.current = peralatanStore;
  const kebersihanStoreRef = useRef<MonitoringKebersihanStore>(kebersihanStore);
  kebersihanStoreRef.current = kebersihanStore;

  const stateRef = useRef({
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
  });

  stateRef.current = {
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
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        isCloudHydratedRef.current = false;
        setAccessStatus('idle');
        setAccessRole('user');
        setAccessErrorMsg(null);
        setCloudOffline(false);
        setPimpinanPayrollStore({});
        existingMonthDocsRef.current = new Set();
        existingConfigDocsRef.current = new Set();
        existingSharedDocsRef.current = new Set();
        dirtyMonthsRef.current = new Set();
        dirtyConfigsRef.current = new Set();
        existingPimpinanDocsRef.current = new Set();
        dirtyPimpinanMonthsRef.current = new Set();
        existingPeralatanDocsRef.current = new Set();
        existingKebersihanDocsRef.current = new Set();
        monitoringLoadedRef.current = false;
        dirtyPeralatanMonthsRef.current = new Set();
        dirtyKebersihanMonthsRef.current = new Set();
        setPeralatanDirty(false);
        setKebersihanDirty(false);
        setPeralatanLastSavedAt(null);
        setKebersihanLastSavedAt(null);
        setAccessIsQuotaError(false);
      }
    });
    return unsubscribe;
  }, []);

  const uid = user?.uid ?? null;
  const isEmailVerified = Boolean(user?.emailVerified);

  const handleSignOut = useCallback(async () => {
    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
      syncTimerRef.current = null;
    }
    if (pimpinanSyncTimerRef.current !== null) {
      window.clearTimeout(pimpinanSyncTimerRef.current);
      pimpinanSyncTimerRef.current = null;
    }
    if (peralatanSyncTimerRef.current !== null) {
      window.clearTimeout(peralatanSyncTimerRef.current);
      peralatanSyncTimerRef.current = null;
    }
    if (kebersihanSyncTimerRef.current !== null) {
      window.clearTimeout(kebersihanSyncTimerRef.current);
      kebersihanSyncTimerRef.current = null;
    }
    isCloudHydratedRef.current = false;
    dirtyMonthsRef.current.clear();
    dirtyConfigsRef.current.clear();
    dirtyPimpinanMonthsRef.current.clear();
    dirtyPeralatanMonthsRef.current.clear();
    dirtyKebersihanMonthsRef.current.clear();
    existingSharedDocsRef.current = new Set();
    existingPimpinanDocsRef.current = new Set();
    existingPeralatanDocsRef.current = new Set();
    existingKebersihanDocsRef.current = new Set();
    monitoringLoadedRef.current = false;
    setPimpinanPayrollStore({});
    setPeralatanStore({});
    setKebersihanStore({});
    setPeralatanDirty(false);
    setKebersihanDirty(false);
    setPeralatanLastSavedAt(null);
    setKebersihanLastSavedAt(null);
    clearOperationalLocalStorage();
    setAccessStatus('idle');
    setAccessRole('user');
    setAccessErrorMsg(null);
    setAccessIsQuotaError(false);
    setCloudOffline(false);
    setActiveTab('home');
    await signOut(auth);
  }, []);

  const handleVerifiedRefresh = useCallback(async (): Promise<boolean> => {
    const current = auth.currentUser;
    if (!current) return false;
    await current.reload();
    if (current.emailVerified) {
      await current.getIdToken(true);
      setUser(current);
      setVerificationTick((t) => t + 1);
      return true;
    }
    return false;
  }, []);

  useEffect(() => {
    if (!authReady || !uid || !user || !isEmailVerified) return;
    let cancelled = false;
    setAccessStatus('checking');
    setAccessErrorMsg(null);
    setAccessIsQuotaError(false);

    checkAccountAccess(user)
      .then((res) => {
        if (cancelled) return;
        if (res.allowed) {
          setAccessRole(res.role);
          setAccessStatus('allowed');
        } else {
          isCloudHydratedRef.current = false;
          clearOperationalLocalStorage();
          setPimpinanPayrollStore({});
          setAccessRole('user');
          setAccessStatus('denied');
        }
      })
      .catch((err) => {
        if (cancelled) return;
        isCloudHydratedRef.current = false;
        setPimpinanPayrollStore({});
        setAccessRole('user');
        setAccessStatus('error');
        const quotaHit = isFirestoreQuotaError(err);
        setAccessIsQuotaError(quotaHit);
        let detail = '';
        if (err instanceof Error && err.message) {
          try {
            const parsed = JSON.parse(err.message) as { error?: string };
            detail = typeof parsed.error === 'string' ? parsed.error : err.message;
          } catch {
            detail = err.message;
          }
        }
        setAccessErrorMsg(
          quotaHit
            ? 'Kuota harian database Firestore telah habis (batas free tier). Kuota direset otomatis setiap hari tengah malam waktu Pacific (±15.00 WIB). Anda bisa menunggu reset harian atau mengaktifkan billing pada proyek Firebase melalui tombol di bawah.'
            : isFirestoreOfflineError(err)
              ? 'Server database belum merespons saat memverifikasi izin akun Anda. Periksa koneksi internet lalu coba lagi.'
              : detail
                ? `Gagal memverifikasi hak akses akun Anda (${detail.slice(0, 120)}). Silakan coba lagi.`
                : 'Gagal memverifikasi hak akses akun Anda. Silakan coba lagi.'
        );
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, uid, user, isEmailVerified, verificationTick, accessCheckTick]);

  useEffect(() => {
    if (accessStatus !== 'error' || !uid || !isEmailVerified) return;
    const onOnline = () => {
      clearSupabaseStatusCache();
      setAccessCheckTick((t) => t + 1);
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [accessStatus, uid, isEmailVerified]);

  useEffect(() => {
    if (accessRole === 'kasir' && activeTab !== 'input') {
      setActiveTab('input');
    }
    if (
      accessRole === 'karyawan' &&
      activeTab !== 'monitoring_peralatan' &&
      activeTab !== 'monitoring_kebersihan'
    ) {
      setActiveTab('monitoring_kebersihan');
    }
    if (
      accessRole !== 'pimpinan' &&
      (activeTab === 'pimpinan_gaji' || activeTab === 'pimpinan_absensi_rfid')
    ) {
      setActiveTab('home');
    }
    if (accessRole !== 'admin' && activeTab === 'akses_akun') {
      setActiveTab('home');
    }
  }, [accessRole, activeTab]);

  useEffect(() => {
    if (
      !authReady ||
      !uid ||
      !user ||
      !isEmailVerified ||
      accessStatus !== 'allowed'
    ) {
      return;
    }
    let cancelled = false;
    isCloudHydratedRef.current = false;
    setWorkspaceLoading(true);

    if (accessRole === 'kasir') {
      loadKasirWorkspace(user)
        .then((kasirLoaded) => {
          if (cancelled) return;
          existingMonthDocsRef.current = new Set();
          existingConfigDocsRef.current = new Set();
          existingSharedDocsRef.current = kasirLoaded.existingSharedDocs;
          existingPimpinanDocsRef.current = new Set();
          setPimpinanPayrollStore({});
          setSheets(kasirLoaded.sheets);
          const savedId = localStorage.getItem(ACTIVE_ID_KEY);
          const matchingSheet = kasirLoaded.sheets.find((s) => s.id === savedId);
          const nextActive = matchingSheet ?? kasirLoaded.sheets[0];
          if (nextActive) {
            setActiveSheetId(nextActive.id);
            setMonthKey(nextActive.dateISO.slice(0, 7));
          }
          setSelectedCategory('all');
          setItemFilter('to_buy');
          setActiveTab('input');
          isCloudHydratedRef.current = true;
          setCloudOffline(false);
          setWorkspaceLoading(false);
        })
        .catch((err) => {
          if (cancelled) return;
          setWorkspaceLoading(false);
          if (isFirestoreOfflineError(err)) {
            setCloudOffline(true);
            return;
          }
          setAsyncError(err instanceof Error ? err : new Error(String(err)));
        });

      return () => {
        cancelled = true;
      };
    }

    if (accessRole === 'karyawan') {
      loadKaryawanWorkspace(user)
        .then((karyawanLoaded) => {
          if (cancelled) return;
          existingMonthDocsRef.current = new Set();
          existingConfigDocsRef.current = new Set();
          existingSharedDocsRef.current = new Set();
          existingPimpinanDocsRef.current = new Set();
          existingPeralatanDocsRef.current = karyawanLoaded.peralatanExistingDocs;
          existingKebersihanDocsRef.current = karyawanLoaded.kebersihanExistingDocs;
          monitoringLoadedRef.current = true;
          setPimpinanPayrollStore({});
          setPeralatanStore(karyawanLoaded.peralatanStore);
          setKebersihanStore(karyawanLoaded.kebersihanStore);
          setActiveTab((prev) =>
            prev === 'monitoring_peralatan' || prev === 'monitoring_kebersihan'
              ? prev
              : 'monitoring_kebersihan'
          );
          isCloudHydratedRef.current = true;
          setCloudOffline(false);
          setWorkspaceLoading(false);
        })
        .catch((err) => {
          if (cancelled) return;
          setWorkspaceLoading(false);
          if (isFirestoreOfflineError(err)) {
            setCloudOffline(true);
            return;
          }
          setAsyncError(err instanceof Error ? err : new Error(String(err)));
        });

      return () => {
        cancelled = true;
      };
    }

    const workspacePromise = loadOrSeedWorkspace(user, accessRole);
    const pimpinanPromise =
      accessRole === 'pimpinan'
        ? loadOrSeedPimpinanPayrollStore(user)
        : Promise.resolve(null);

    // Lazy-load monitoring_peralatan & monitoring_kebersihan only when those tabs are opened
    Promise.all([workspacePromise, pimpinanPromise])
      .then(([loaded, pimpinanLoaded]) => {
        if (cancelled) return;
        existingMonthDocsRef.current = loaded.existingMonthDocs;
        existingConfigDocsRef.current = loaded.existingConfigDocs;
        setSheets(loaded.sheets);
        const savedId = localStorage.getItem(ACTIVE_ID_KEY);
        const matchingSheet = loaded.sheets.find((s) => s.id === savedId);
        const nextActive = matchingSheet ?? loaded.sheets[0];
        if (nextActive) {
          setActiveSheetId(nextActive.id);
          setMonthKey(nextActive.dateISO.slice(0, 7));
        }
        setMonthlyStockStore(loaded.monthlyStockStore);
        setMatangSambalStore(loaded.matangSambalStore);
        setKaryawanRusakStore(loaded.karyawanRusakStore);
        setMonitoringStokStore(loaded.monitoringStokStore);
        setDaftarHargaItems(hydrateDaftarHargaItems(loaded.daftarHargaItems));
        setHppSayuranRecipes(loaded.hppSayuranRecipes);
        setHppSambalData(loaded.hppSambalData);
        setHppLaukData(loaded.hppLaukData);
        setHppNaskotPackages(loaded.hppNaskotPackages);

        if (accessRole === 'pimpinan' && pimpinanLoaded) {
          existingPimpinanDocsRef.current = pimpinanLoaded.existingDocs;
          setPimpinanPayrollStore(pimpinanLoaded.store);
          const sortedMonths = Object.keys(pimpinanLoaded.store).sort((a, b) =>
            b.localeCompare(a)
          );
          if (sortedMonths.length > 0) {
            setPimpinanMonthKey(sortedMonths[0]);
          }
          try {
            localStorage.setItem(
              PIMPINAN_PAYROLL_KEY,
              JSON.stringify(pimpinanLoaded.store)
            );
          } catch {
            // Ignore storage quota errors
          }
          setActiveTab((prev) => (prev === 'home' ? 'pimpinan_gaji' : prev));
        } else {
          existingPimpinanDocsRef.current = new Set();
          setPimpinanPayrollStore({});
          try {
            localStorage.removeItem(PIMPINAN_PAYROLL_KEY);
          } catch {
            // Ignore storage errors
          }
        }

        isCloudHydratedRef.current = true;
        setCloudOffline(false);
        setWorkspaceLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setWorkspaceLoading(false);
        if (isFirestoreOfflineError(err)) {
          setCloudOffline(true);
          return;
        }
        setAsyncError(err instanceof Error ? err : new Error(String(err)));
      });

    return () => {
      cancelled = true;
    };
  }, [
    authReady,
    uid,
    user,
    isEmailVerified,
    accessStatus,
    accessRole,
    verificationTick,
    retryCloudSyncTick,
  ]);

  const handleRefreshKasirSheets = useCallback(async () => {
    if (!user || accessRole !== 'kasir') return;
    setKasirRefreshing(true);
    try {
      const kasirLoaded = await loadKasirWorkspace(user);
      existingSharedDocsRef.current = kasirLoaded.existingSharedDocs;
      setSheets(kasirLoaded.sheets);
      const keepActive =
        kasirLoaded.sheets.find((s) => s.id === activeSheetId) ??
        kasirLoaded.sheets.find((s) => s.dateISO === activeSheet.dateISO) ??
        kasirLoaded.sheets[0];
      if (keepActive) {
        setActiveSheetId(keepActive.id);
        setMonthKey(keepActive.dateISO.slice(0, 7));
      }
      setCloudOffline(false);
    } catch (err) {
      if (isFirestoreOfflineError(err)) {
        setCloudOffline(true);
      } else {
        setAsyncError(err instanceof Error ? err : new Error(String(err)));
      }
    } finally {
      setKasirRefreshing(false);
    }
  }, [user, accessRole, activeSheetId, activeSheet.dateISO]);

  const scheduleCloudSync = useCallback(() => {
    if (!uid || !isCloudHydratedRef.current) return;
    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
    }
    syncTimerRef.current = window.setTimeout(async () => {
      syncTimerRef.current = null;
      const monthsToSave = Array.from(dirtyMonthsRef.current);
      const configsToSave = Array.from(dirtyConfigsRef.current);
      dirtyMonthsRef.current.clear();
      dirtyConfigsRef.current.clear();

      const snap = stateRef.current;
      try {
        if (accessRole === 'karyawan') {
          return;
        }
        if (accessRole === 'kasir') {
          if (!user) return;
          for (const mk of monthsToSave) {
            await saveSharedBelanjaMonthToFirestore(
              user,
              'kasir',
              mk,
              snap.sheets,
              existingSharedDocsRef.current
            );
          }
          setCloudOffline(false);
          return;
        }

        for (const mk of monthsToSave) {
          await saveMonthToFirestore(
            uid,
            mk,
            snap.sheets,
            snap.monthlyStockStore,
            snap.matangSambalStore,
            snap.karyawanRusakStore,
            snap.monitoringStokStore,
            existingMonthDocsRef.current,
            accessRole
          );
        }
        for (const cfgId of configsToSave) {
          if (cfgId === 'daftar_harga') {
            await saveConfigToFirestore(
              uid,
              cfgId,
              { items: snap.daftarHargaItems },
              existingConfigDocsRef.current
            );
          } else if (cfgId === 'hpp_sayuran') {
            await saveConfigToFirestore(
              uid,
              cfgId,
              { recipes: snap.hppSayuranRecipes },
              existingConfigDocsRef.current
            );
          } else if (cfgId === 'hpp_sambal') {
            await saveConfigToFirestore(
              uid,
              cfgId,
              { payload: snap.hppSambalData },
              existingConfigDocsRef.current
            );
          } else if (cfgId === 'hpp_lauk') {
            await saveConfigToFirestore(
              uid,
              cfgId,
              { payload: snap.hppLaukData },
              existingConfigDocsRef.current
            );
          } else if (cfgId === 'hpp_naskot') {
            await saveConfigToFirestore(
              uid,
              cfgId,
              { packages: snap.hppNaskotPackages },
              existingConfigDocsRef.current
            );
          }
        }
        setCloudOffline(false);
      } catch (err) {
        if (isFirestoreOfflineError(err)) {
          for (const mk of monthsToSave) {
            dirtyMonthsRef.current.add(mk);
          }
          for (const cfgId of configsToSave) {
            dirtyConfigsRef.current.add(cfgId);
          }
          setCloudOffline(true);
          return;
        }
        setAsyncError(err instanceof Error ? err : new Error(String(err)));
      }
    }, 1500);
  }, [uid, user, accessRole]);

  const schedulePeralatanSync = useCallback(() => {
    if (!user || accessRole === 'kasir' || !isCloudHydratedRef.current) return;
    if (peralatanSyncTimerRef.current !== null) {
      window.clearTimeout(peralatanSyncTimerRef.current);
    }
    peralatanSyncTimerRef.current = window.setTimeout(async () => {
      peralatanSyncTimerRef.current = null;
      const monthsToSave = Array.from(dirtyPeralatanMonthsRef.current);
      if (monthsToSave.length === 0) return;
      dirtyPeralatanMonthsRef.current.clear();
      const storeSnap = peralatanStoreRef.current;
      setMonitoringSaving(true);
      try {
        for (const mk of monthsToSave) {
          const data = storeSnap[mk];
          if (!data) continue;
          await saveMonitoringPeralatanMonthToFirestore(
            user,
            accessRole,
            data,
            existingPeralatanDocsRef.current
          );
        }
        setPeralatanLastSavedAt(new Date().toISOString());
        setPeralatanDirty(dirtyPeralatanMonthsRef.current.size > 0);
        setCloudOffline(false);
      } catch (err) {
        for (const mk of monthsToSave) {
          dirtyPeralatanMonthsRef.current.add(mk);
        }
        setPeralatanDirty(true);
        if (isFirestoreOfflineError(err)) {
          setCloudOffline(true);
          return;
        }
        setAsyncError(err instanceof Error ? err : new Error(String(err)));
      } finally {
        setMonitoringSaving(false);
      }
    }, 1500);
  }, [user, accessRole]);

  const scheduleKebersihanSync = useCallback(() => {
    if (!user || accessRole === 'kasir' || !isCloudHydratedRef.current) return;
    if (kebersihanSyncTimerRef.current !== null) {
      window.clearTimeout(kebersihanSyncTimerRef.current);
    }
    kebersihanSyncTimerRef.current = window.setTimeout(async () => {
      kebersihanSyncTimerRef.current = null;
      const monthsToSave = Array.from(dirtyKebersihanMonthsRef.current);
      if (monthsToSave.length === 0) return;
      dirtyKebersihanMonthsRef.current.clear();
      const storeSnap = kebersihanStoreRef.current;
      setMonitoringSaving(true);
      try {
        for (const mk of monthsToSave) {
          const data = storeSnap[mk];
          if (!data) continue;
          await saveMonitoringKebersihanMonthToFirestore(
            user,
            accessRole,
            data,
            existingKebersihanDocsRef.current
          );
        }
        setKebersihanLastSavedAt(new Date().toISOString());
        setKebersihanDirty(dirtyKebersihanMonthsRef.current.size > 0);
        setCloudOffline(false);
      } catch (err) {
        for (const mk of monthsToSave) {
          dirtyKebersihanMonthsRef.current.add(mk);
        }
        setKebersihanDirty(true);
        if (isFirestoreOfflineError(err)) {
          setCloudOffline(true);
          return;
        }
        setAsyncError(err instanceof Error ? err : new Error(String(err)));
      } finally {
        setMonitoringSaving(false);
      }
    }, 1500);
  }, [user, accessRole]);

  const handleSavePeralatanNow = useCallback(async (): Promise<boolean> => {
    if (!user || accessRole === 'kasir' || !isCloudHydratedRef.current) {
      return false;
    }
    if (peralatanSyncTimerRef.current !== null) {
      window.clearTimeout(peralatanSyncTimerRef.current);
      peralatanSyncTimerRef.current = null;
    }
    const monthsToSave = Array.from(dirtyPeralatanMonthsRef.current);
    if (!monthsToSave.includes(monitoringMonthKey)) {
      monthsToSave.push(monitoringMonthKey);
    }
    dirtyPeralatanMonthsRef.current.clear();
    const storeSnap = peralatanStoreRef.current;
    setMonitoringSaving(true);
    try {
      for (const mk of monthsToSave) {
        const data = storeSnap[mk] ?? createEmptyPeralatanMonthData(mk);
        await saveMonitoringPeralatanMonthToFirestore(
          user,
          accessRole,
          data,
          existingPeralatanDocsRef.current
        );
      }
      setPeralatanLastSavedAt(new Date().toISOString());
      setPeralatanDirty(dirtyPeralatanMonthsRef.current.size > 0);
      setCloudOffline(false);
      return true;
    } catch (err) {
      for (const mk of monthsToSave) {
        dirtyPeralatanMonthsRef.current.add(mk);
      }
      setPeralatanDirty(true);
      if (isFirestoreOfflineError(err)) {
        setCloudOffline(true);
        return false;
      }
      setAsyncError(err instanceof Error ? err : new Error(String(err)));
      return false;
    } finally {
      setMonitoringSaving(false);
    }
  }, [user, accessRole, monitoringMonthKey]);

  const handleSaveKebersihanNow = useCallback(async (): Promise<boolean> => {
    if (!user || accessRole === 'kasir' || !isCloudHydratedRef.current) {
      return false;
    }
    if (kebersihanSyncTimerRef.current !== null) {
      window.clearTimeout(kebersihanSyncTimerRef.current);
      kebersihanSyncTimerRef.current = null;
    }
    const monthsToSave = Array.from(dirtyKebersihanMonthsRef.current);
    if (!monthsToSave.includes(monitoringMonthKey)) {
      monthsToSave.push(monitoringMonthKey);
    }
    dirtyKebersihanMonthsRef.current.clear();
    const storeSnap = kebersihanStoreRef.current;
    setMonitoringSaving(true);
    try {
      for (const mk of monthsToSave) {
        const data = storeSnap[mk] ?? createEmptyKebersihanMonthData(mk);
        await saveMonitoringKebersihanMonthToFirestore(
          user,
          accessRole,
          data,
          existingKebersihanDocsRef.current
        );
      }
      setKebersihanLastSavedAt(new Date().toISOString());
      setKebersihanDirty(dirtyKebersihanMonthsRef.current.size > 0);
      setCloudOffline(false);
      return true;
    } catch (err) {
      for (const mk of monthsToSave) {
        dirtyKebersihanMonthsRef.current.add(mk);
      }
      setKebersihanDirty(true);
      if (isFirestoreOfflineError(err)) {
        setCloudOffline(true);
        return false;
      }
      setAsyncError(err instanceof Error ? err : new Error(String(err)));
      return false;
    } finally {
      setMonitoringSaving(false);
    }
  }, [user, accessRole, monitoringMonthKey]);

  const handleUpdatePeralatanMonth = useCallback(
    (next: MonitoringPeralatanMonthData) => {
      peralatanStoreRef.current = {
        ...peralatanStoreRef.current,
        [next.monthKey]: next,
      };
      setPeralatanStore((prev) => ({
        ...prev,
        [next.monthKey]: next,
      }));
      dirtyPeralatanMonthsRef.current.add(next.monthKey);
      setPeralatanDirty(true);
      schedulePeralatanSync();
    },
    [schedulePeralatanSync]
  );

  const handleUpdateKebersihanMonth = useCallback(
    (next: MonitoringKebersihanMonthData) => {
      kebersihanStoreRef.current = {
        ...kebersihanStoreRef.current,
        [next.monthKey]: next,
      };
      setKebersihanStore((prev) => ({
        ...prev,
        [next.monthKey]: next,
      }));
      dirtyKebersihanMonthsRef.current.add(next.monthKey);
      setKebersihanDirty(true);
      scheduleKebersihanSync();
    },
    [scheduleKebersihanSync]
  );

  const handleRefreshMonitoring = useCallback(async () => {
    if (!user || accessRole === 'kasir') return;
    setMonitoringRefreshing(true);
    try {
      const [peralatanLoaded, kebersihanLoaded] = await Promise.all([
        loadMonitoringPeralatanStore(user),
        loadMonitoringKebersihanStore(user),
      ]);
      existingPeralatanDocsRef.current = peralatanLoaded.existingDocs;
      existingKebersihanDocsRef.current = kebersihanLoaded.existingDocs;
      monitoringLoadedRef.current = true;
      setPeralatanStore((prev) => {
        if (dirtyPeralatanMonthsRef.current.size === 0) {
          return peralatanLoaded.store;
        }
        const merged = { ...peralatanLoaded.store };
        for (const mk of dirtyPeralatanMonthsRef.current) {
          if (prev[mk]) merged[mk] = prev[mk];
        }
        return merged;
      });
      setKebersihanStore((prev) => {
        if (dirtyKebersihanMonthsRef.current.size === 0) {
          return kebersihanLoaded.store;
        }
        const merged = { ...kebersihanLoaded.store };
        for (const mk of dirtyKebersihanMonthsRef.current) {
          if (prev[mk]) merged[mk] = prev[mk];
        }
        return merged;
      });
      setCloudOffline(false);
    } catch (err) {
      monitoringLoadedRef.current = false;
      if (isFirestoreOfflineError(err)) {
        setCloudOffline(true);
      } else {
        setAsyncError(err instanceof Error ? err : new Error(String(err)));
      }
    } finally {
      setMonitoringRefreshing(false);
    }
  }, [user, accessRole]);

  useEffect(() => {
    const onMonitoringTab =
      activeTab === 'monitoring_peralatan' ||
      activeTab === 'monitoring_kebersihan';
    if (!onMonitoringTab) {
      if (
        accessRole !== 'karyawan' &&
        dirtyPeralatanMonthsRef.current.size === 0 &&
        dirtyKebersihanMonthsRef.current.size === 0
      ) {
        monitoringLoadedRef.current = false;
      }
      return;
    }
    if (
      !user ||
      accessStatus !== 'allowed' ||
      accessRole === 'kasir' ||
      accessRole === 'karyawan' ||
      monitoringLoadedRef.current
    ) {
      return;
    }
    monitoringLoadedRef.current = true;
    void handleRefreshMonitoring();
  }, [user, accessStatus, accessRole, activeTab, handleRefreshMonitoring]);

  const activePeralatanMonthData = useMemo(
    () =>
      peralatanStore[monitoringMonthKey] ??
      createEmptyPeralatanMonthData(monitoringMonthKey),
    [peralatanStore, monitoringMonthKey]
  );

  const activeKebersihanMonthData = useMemo(
    () =>
      kebersihanStore[monitoringMonthKey] ??
      createEmptyKebersihanMonthData(monitoringMonthKey),
    [kebersihanStore, monitoringMonthKey]
  );

  const schedulePimpinanSync = useCallback(() => {
    if (
      !user ||
      accessRole !== 'pimpinan' ||
      !isCloudHydratedRef.current
    ) {
      return;
    }
    if (pimpinanSyncTimerRef.current !== null) {
      window.clearTimeout(pimpinanSyncTimerRef.current);
    }
    pimpinanSyncTimerRef.current = window.setTimeout(async () => {
      pimpinanSyncTimerRef.current = null;
      const monthsToSave = Array.from(dirtyPimpinanMonthsRef.current);
      dirtyPimpinanMonthsRef.current.clear();
      const storeSnap = pimpinanStoreRef.current;

      try {
        for (const mk of monthsToSave) {
          const monthData = storeSnap[mk];
          if (!monthData) continue;
          await savePimpinanPayrollMonthToFirestore(
            user,
            monthData,
            existingPimpinanDocsRef.current
          );
        }
        setCloudOffline(false);
      } catch (err) {
        if (isFirestoreOfflineError(err)) {
          for (const mk of monthsToSave) {
            dirtyPimpinanMonthsRef.current.add(mk);
          }
          setCloudOffline(true);
          return;
        }
        setAsyncError(err instanceof Error ? err : new Error(String(err)));
      }
    }, 1200);
  }, [user, accessRole]);

  const handleRetryCloudSync = useCallback(() => {
    if (!uid || !isEmailVerified) return;
    setCloudOffline(false);
    if (!isCloudHydratedRef.current) {
      setRetryCloudSyncTick((t) => t + 1);
    } else {
      scheduleCloudSync();
      if (accessRole === 'pimpinan') {
        schedulePimpinanSync();
      }
      if (dirtyPeralatanMonthsRef.current.size > 0) {
        schedulePeralatanSync();
      }
      if (dirtyKebersihanMonthsRef.current.size > 0) {
        scheduleKebersihanSync();
      }
      if (
        !monitoringLoadedRef.current &&
        (activeTab === 'monitoring_peralatan' ||
          activeTab === 'monitoring_kebersihan')
      ) {
        monitoringLoadedRef.current = true;
        void handleRefreshMonitoring();
      }
    }
  }, [
    uid,
    isEmailVerified,
    accessRole,
    activeTab,
    scheduleCloudSync,
    schedulePimpinanSync,
    schedulePeralatanSync,
    scheduleKebersihanSync,
    handleRefreshMonitoring,
  ]);

  useEffect(() => {
    if (!cloudOffline || !uid || !isEmailVerified) return;
    const onOnline = () => {
      handleRetryCloudSync();
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [cloudOffline, uid, isEmailVerified, handleRetryCloudSync]);

  useEffect(() => {
    return () => {
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
      }
      if (pimpinanSyncTimerRef.current !== null) {
        window.clearTimeout(pimpinanSyncTimerRef.current);
      }
    };
  }, []);

  const markMonthDirty = useCallback(
    (mk: string) => {
      if (!mk || !isCloudHydratedRef.current) return;
      dirtyMonthsRef.current.add(mk.slice(0, 7));
      scheduleCloudSync();
    },
    [scheduleCloudSync]
  );

  const markConfigDirty = useCallback(
    (cfgId: WorkspaceConfigId) => {
      if (!isCloudHydratedRef.current) return;
      dirtyConfigsRef.current.add(cfgId);
      scheduleCloudSync();
    },
    [scheduleCloudSync]
  );

  const markPimpinanMonthDirty = useCallback(
    (mk: string) => {
      if (
        !mk ||
        accessRole !== 'pimpinan' ||
        !isCloudHydratedRef.current
      ) {
        return;
      }
      dirtyPimpinanMonthsRef.current.add(mk.slice(0, 7));
      schedulePimpinanSync();
    },
    [accessRole, schedulePimpinanSync]
  );

  useEffect(() => {
    if (
      accessStatus !== 'allowed' ||
      accessRole !== 'pimpinan' ||
      !isCloudHydratedRef.current
    ) {
      return;
    }
    try {
      localStorage.setItem(
        PIMPINAN_PAYROLL_KEY,
        JSON.stringify(pimpinanPayrollStore)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [pimpinanPayrollStore, accessStatus, accessRole]);

  const availablePimpinanMonths = useMemo(() => {
    const keys = new Set(Object.keys(pimpinanPayrollStore));
    if (keys.size === 0) {
      for (const mk of Object.keys(createInitialPimpinanPayrollStore())) {
        keys.add(mk);
      }
    }
    if (pimpinanMonthKey) keys.add(pimpinanMonthKey);
    return Array.from(keys).sort((a, b) => b.localeCompare(a));
  }, [pimpinanPayrollStore, pimpinanMonthKey]);

  const activePimpinanMonthData = useMemo(() => {
    if (pimpinanPayrollStore[pimpinanMonthKey]) {
      return pimpinanPayrollStore[pimpinanMonthKey];
    }
    const seed = createInitialPimpinanPayrollStore();
    return (
      seed[pimpinanMonthKey] ??
      createDefaultPimpinanPayrollMonth(pimpinanMonthKey)
    );
  }, [pimpinanPayrollStore, pimpinanMonthKey]);

  const handleUpdatePimpinanMonthData = useCallback(
    (
      targetMonth: string,
      updater: (prev: PimpinanPayrollMonthData) => PimpinanPayrollMonthData
    ) => {
      if (accessRole !== 'pimpinan') return;
      setPimpinanPayrollStore((prev) => {
        const seed = createInitialPimpinanPayrollStore();
        const current =
          prev[targetMonth] ??
          seed[targetMonth] ??
          createDefaultPimpinanPayrollMonth(targetMonth);
        return {
          ...prev,
          [targetMonth]: updater(current),
        };
      });
      markPimpinanMonthDirty(targetMonth);
    },
    [accessRole, markPimpinanMonthDirty]
  );

  const handleCreatePimpinanMonth = useCallback(
    (newMonthKey: string) => {
      if (accessRole !== 'pimpinan' || !/^\d{4}-\d{2}$/.test(newMonthKey)) {
        return;
      }
      setPimpinanPayrollStore((prev) => {
        if (prev[newMonthKey]) return prev;
        const latestKey = Object.keys(prev).sort((a, b) =>
          b.localeCompare(a)
        )[0];
        const template = latestKey ? prev[latestKey] : undefined;
        return {
          ...prev,
          [newMonthKey]: createDefaultPimpinanPayrollMonth(
            newMonthKey,
            template
          ),
        };
      });
      setPimpinanMonthKey(newMonthKey);
      markPimpinanMonthDirty(newMonthKey);
    },
    [accessRole, markPimpinanMonthDirty]
  );

  useEffect(() => {
    if (
      accessStatus !== 'allowed' ||
      accessRole === 'karyawan' ||
      !isCloudHydratedRef.current
    )
      return;
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(sheets.map(compactDailySheet))
      );
      localStorage.setItem(ACTIVE_ID_KEY, activeSheetId);
    } catch {
      // Ignore storage quota errors
    }
  }, [sheets, activeSheetId, accessStatus, accessRole]);

  useEffect(() => {
    if (
      accessStatus !== 'allowed' ||
      accessRole === 'kasir' ||
      accessRole === 'karyawan' ||
      !isCloudHydratedRef.current
    )
      return;
    try {
      localStorage.setItem(
        MONTHLY_STOCK_KEY,
        JSON.stringify(monthlyStockStore)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [monthlyStockStore, accessStatus, accessRole]);

  useEffect(() => {
    if (
      accessStatus !== 'allowed' ||
      accessRole === 'kasir' ||
      accessRole === 'karyawan' ||
      !isCloudHydratedRef.current
    )
      return;
    try {
      localStorage.setItem(
        KARYAWAN_RUSAK_KEY,
        JSON.stringify(karyawanRusakStore)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [karyawanRusakStore, accessStatus, accessRole]);

  const activeKaryawanRusakData = useMemo(
    () =>
      karyawanRusakStore[monthKey] ??
      createDefaultKaryawanAndRusakData(monthKey),
    [karyawanRusakStore, monthKey]
  );

  const handleUpdateKaryawanRusakData = (
    targetMonth: string,
    updater: (prev: KaryawanAndRusakMonthData) => KaryawanAndRusakMonthData
  ) => {
    setKaryawanRusakStore((prev) => {
      const current =
        prev[targetMonth] ?? createDefaultKaryawanAndRusakData(targetMonth);
      return {
        ...prev,
        [targetMonth]: updater(current),
      };
    });
    markMonthDirty(targetMonth);
  };

  useEffect(() => {
    if (
      accessStatus !== 'allowed' ||
      accessRole === 'kasir' ||
      accessRole === 'karyawan' ||
      !isCloudHydratedRef.current
    )
      return;
    try {
      localStorage.setItem(
        MATANG_SAMBAL_KEY,
        JSON.stringify(matangSambalStore)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [matangSambalStore, accessStatus, accessRole]);

  useEffect(() => {
    if (
      accessStatus !== 'allowed' ||
      accessRole === 'kasir' ||
      accessRole === 'karyawan' ||
      !isCloudHydratedRef.current
    )
      return;
    try {
      localStorage.setItem(
        DAFTAR_HARGA_KEY,
        JSON.stringify(daftarHargaItems)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [daftarHargaItems, accessStatus, accessRole]);

  useEffect(() => {
    if (
      accessStatus !== 'allowed' ||
      accessRole === 'kasir' ||
      accessRole === 'karyawan' ||
      !isCloudHydratedRef.current
    )
      return;
    try {
      localStorage.setItem(HPP_SAYURAN_KEY, JSON.stringify(hppSayuranRecipes));
    } catch {
      // Ignore storage quota errors
    }
  }, [hppSayuranRecipes, accessStatus, accessRole]);

  useEffect(() => {
    if (
      accessStatus !== 'allowed' ||
      accessRole === 'kasir' ||
      accessRole === 'karyawan' ||
      !isCloudHydratedRef.current
    )
      return;
    try {
      localStorage.setItem(HPP_SAMBAL_KEY, JSON.stringify(hppSambalData));
    } catch {
      // Ignore storage quota errors
    }
  }, [hppSambalData, accessStatus, accessRole]);

  useEffect(() => {
    if (
      accessStatus !== 'allowed' ||
      accessRole === 'kasir' ||
      accessRole === 'karyawan' ||
      !isCloudHydratedRef.current
    )
      return;
    try {
      localStorage.setItem(HPP_LAUK_KEY, JSON.stringify(hppLaukData));
    } catch {
      // Ignore storage quota errors
    }
  }, [hppLaukData, accessStatus, accessRole]);

  useEffect(() => {
    if (
      accessStatus !== 'allowed' ||
      accessRole === 'kasir' ||
      accessRole === 'karyawan' ||
      !isCloudHydratedRef.current
    )
      return;
    try {
      localStorage.setItem(HPP_NASKOT_KEY, JSON.stringify(hppNaskotPackages));
    } catch {
      // Ignore storage quota errors
    }
  }, [hppNaskotPackages, accessStatus, accessRole]);

  const activeMatangSambalData = useMemo(() => {
    if (matangSambalStore[monthKey]) {
      return matangSambalStore[monthKey];
    }
    const prevKey = getPreviousMonthKey(monthKey);
    return createDefaultMatangSambalMonthData(
      prevKey ? matangSambalStore[prevKey] : undefined
    );
  }, [matangSambalStore, monthKey]);

  const handleUpdateMatangSambalData = (
    targetMonth: string,
    updater: (prev: MatangSambalMonthData) => MatangSambalMonthData
  ) => {
    setMatangSambalStore((prev) => {
      const prevKey = getPreviousMonthKey(targetMonth);
      const current =
        prev[targetMonth] ??
        createDefaultMatangSambalMonthData(
          prevKey ? prev[prevKey] : undefined
        );
      return {
        ...prev,
        [targetMonth]: updater(current),
      };
    });
    markMonthDirty(targetMonth);
  };

  useEffect(() => {
    if (
      accessStatus !== 'allowed' ||
      accessRole === 'kasir' ||
      accessRole === 'karyawan' ||
      !isCloudHydratedRef.current
    )
      return;
    try {
      localStorage.setItem(
        MONITORING_STOK_KEY,
        JSON.stringify(monitoringStokStore)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [monitoringStokStore, accessStatus, accessRole]);

  const prevMonitoringStokData = useMemo(() => {
    const prevKey = getPreviousMonthKey(monthKey);
    return prevKey ? monitoringStokStore[prevKey] : undefined;
  }, [monitoringStokStore, monthKey]);

  const activeMonitoringStokData = useMemo(() => {
    if (monitoringStokStore[monthKey]) {
      return monitoringStokStore[monthKey];
    }
    return createDefaultStockMonitoringMonthData(prevMonitoringStokData);
  }, [monitoringStokStore, monthKey, prevMonitoringStokData]);

  const handleUpdateMonitoringStokData = (
    targetMonth: string,
    updater: (prev: StockMonitoringMonthData) => StockMonitoringMonthData
  ) => {
    setMonitoringStokStore((prev) => {
      const prevKey = getPreviousMonthKey(targetMonth);
      const prevData = prevKey ? prev[prevKey] : undefined;
      const current =
        prev[targetMonth] ?? createDefaultStockMonitoringMonthData(prevData);
      return {
        ...prev,
        [targetMonth]: updater(current),
      };
    });
    markMonthDirty(targetMonth);
  };

  const handleUpdateDaftarHarga: React.Dispatch<
    React.SetStateAction<PriceListItem[]>
  > = (next) => {
    setDaftarHargaItems(next);
    markConfigDirty('daftar_harga');
  };

  const handleUpdateHppSayuran: React.Dispatch<
    React.SetStateAction<HppRecipe[]>
  > = (next) => {
    setHppSayuranRecipes(next);
    markConfigDirty('hpp_sayuran');
  };

  const handleUpdateHppSambal: React.Dispatch<
    React.SetStateAction<HppSambalData>
  > = (next) => {
    setHppSambalData(next);
    markConfigDirty('hpp_sambal');
  };

  const handleUpdateHppLauk: React.Dispatch<
    React.SetStateAction<HppLaukData>
  > = (next) => {
    setHppLaukData(next);
    markConfigDirty('hpp_lauk');
  };

  const handleUpdateHppNaskot: React.Dispatch<
    React.SetStateAction<NaskotPackage[]>
  > = (next) => {
    setHppNaskotPackages(next);
    markConfigDirty('hpp_naskot');
  };

  const totals = useMemo(() => computeSheetTotals(activeSheet), [activeSheet]);

  const updateActiveSheet = (
    updater: (prev: DailyShoppingSheet) => DailyShoppingSheet
  ) => {
    setSheets((prevSheets) =>
      prevSheets.map((s) =>
        s.id === activeSheet.id
          ? { ...updater(s), updatedAt: new Date().toISOString() }
          : s
      )
    );
    markMonthDirty(activeSheet.dateISO.slice(0, 7));
  };

  const handleUpdateItem = (itemId: string, patch: Partial<ShoppingItem>) => {
    updateActiveSheet((sheet) => ({
      ...sheet,
      items: sheet.items.map((item) =>
        item.id === itemId ? { ...item, ...patch } : item
      ),
    }));
  };

  const handleAddItem = (
    categoryId: CategoryId,
    name: string,
    unit: string
  ) => {
    const newItem: ShoppingItem = {
      id: `${categoryId}_custom_${Date.now()}`,
      categoryId,
      name,
      unit,
      sisa: '',
      beli: '',
      jml: 0,
      isCustom: true,
    };
    updateActiveSheet((sheet) => ({
      ...sheet,
      items: [...sheet.items, newItem],
    }));
  };

  const handleRemoveItem = (itemId: string) => {
    updateActiveSheet((sheet) => ({
      ...sheet,
      items: sheet.items.filter((item) => item.id !== itemId),
    }));
  };

  const handleUpdateDate = (newDateISO: string) => {
    if (!newDateISO) return;
    const oldMonth = activeSheet.dateISO.slice(0, 7);
    const newMonth = newDateISO.slice(0, 7);
    setMonthKey(newMonth);
    updateActiveSheet((sheet) => ({
      ...sheet,
      dateISO: newDateISO,
      dateLabel: formatIndonesianDateLabel(newDateISO),
    }));
    if (oldMonth !== newMonth) {
      markMonthDirty(oldMonth);
      markMonthDirty(newMonth);
    }
  };

  const handleUpdateExtra = (patch: Partial<ExtraExpenses>) => {
    updateActiveSheet((sheet) => ({
      ...sheet,
      extraExpenses: { ...sheet.extraExpenses, ...patch },
    }));
  };

  const handleUpdateModal = (modalBelanja: number) => {
    updateActiveSheet((sheet) => ({
      ...sheet,
      modalBelanja,
    }));
  };

  const handleUpdateSignOff = (patch: Partial<SignOff>) => {
    updateActiveSheet((sheet) => ({
      ...sheet,
      signOff: { ...sheet.signOff, ...patch },
    }));
  };

  const handleResetSheetValues = () => {
    updateActiveSheet((sheet) => ({
      ...sheet,
      items: sheet.items.map((item) => ({
        ...item,
        sisa: '',
        beli: '',
        jml: 0,
      })),
      extraExpenses: {
        belanjaSore: 0,
        bensin: 0,
        parkir: 0,
        uangMakan: 0,
      },
      modalBelanja: 0,
    }));
    setConfirmReset(false);
  };

  const handleCopyWhatsApp = async () => {
    const summary = buildWhatsAppSummary(activeSheet);
    try {
      await navigator.clipboard.writeText(summary);
      setCopiedWA(true);
      window.setTimeout(() => setCopiedWA(false), 2000);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = summary;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopiedWA(true);
      window.setTimeout(() => setCopiedWA(false), 2000);
    }
  };

  const appendMonthCustomItems = (
    sheet: DailyShoppingSheet,
    store: MonthlyStockStore
  ): DailyShoppingSheet => {
    const monthMeta = store[sheet.dateISO.slice(0, 7)];
    if (!monthMeta) return sheet;
    const existingIds = new Set(sheet.items.map((i) => i.id));
    const extras: ShoppingItem[] = [];
    for (const [itemId, meta] of Object.entries(monthMeta)) {
      if (meta.isDeleted || !meta.customCategoryId || !meta.customName?.trim()) {
        continue;
      }
      if (!existingIds.has(itemId)) {
        extras.push({
          id: itemId,
          categoryId: meta.customCategoryId,
          name: meta.customName.trim(),
          unit: meta.customUnit?.trim() || 'pcs',
          sisa: '',
          beli: '',
          jml: 0,
          isCustom: true,
        });
      }
    }
    if (extras.length === 0) return sheet;
    return {
      ...sheet,
      items: [...sheet.items, ...extras],
    };
  };

  const handleCreateNewSheet = () => {
    const today = getTodayISO();
    const fresh = appendMonthCustomItems(
      createBlankSheet(today),
      monthlyStockStore
    );
    setSheets((prev) => [fresh, ...prev]);
    setActiveSheetId(fresh.id);
    setMonthKey(today.slice(0, 7));
    setActiveTab('input');
    markMonthDirty(today.slice(0, 7));
  };

  const handleDuplicateSheet = (source: DailyShoppingSheet) => {
    const today = getTodayISO();
    const copy: DailyShoppingSheet = {
      ...source,
      id: `sheet_${today}_${Date.now()}`,
      dateISO: today,
      dateLabel: formatIndonesianDateLabel(today),
      items: source.items.map((item) => ({ ...item })),
      extraExpenses: { ...source.extraExpenses },
      signOff: { ...source.signOff },
      updatedAt: new Date().toISOString(),
    };
    setSheets((prev) => [copy, ...prev]);
    setActiveSheetId(copy.id);
    setMonthKey(today.slice(0, 7));
    setActiveTab('input');
    markMonthDirty(today.slice(0, 7));
  };

  const handleDeleteSheet = (id: string) => {
    const target = sheets.find((s) => s.id === id);
    setSheets((prev) => {
      const next = prev.filter((s) => s.id !== id);
      if (next.length === 0) {
        const fresh = createBlankSheet(getTodayISO());
        setActiveSheetId(fresh.id);
        return [fresh];
      }
      if (id === activeSheetId) {
        setActiveSheetId(next[0].id);
      }
      return next;
    });
    if (target) {
      markMonthDirty(target.dateISO.slice(0, 7));
    }
  };

  const handleUpdateMonthlyStockMeta = (
    targetMonth: string,
    itemId: string,
    patch: Partial<MonthlyItemStockMeta>
  ) => {
    setMonthlyStockStore((prev) => {
      const monthMap = prev[targetMonth] ?? {};
      const current = monthMap[itemId] ?? {
        stokAwal: 0,
        pakaiTarget: 0,
        stokAkhirOverride: null,
        hargaOverride: null,
      };
      return {
        ...prev,
        [targetMonth]: {
          ...monthMap,
          [itemId]: { ...current, ...patch },
        },
      };
    });
    markMonthDirty(targetMonth);
  };

  const handleResetManualStokAwal = (targetMonth: string) => {
    setMonthlyStockStore((prev) => {
      const monthMap = { ...(prev[targetMonth] ?? {}) };
      for (const itemId of Object.keys(monthMap)) {
        monthMap[itemId] = {
          ...monthMap[itemId],
          stokAwalOverride: null,
        };
      }
      return {
        ...prev,
        [targetMonth]: monthMap,
      };
    });
    markMonthDirty(targetMonth);
  };

  const handleUpdateDailyCellFromMonthly = (
    dateISO: string,
    itemId: string,
    categoryId: CategoryId,
    name: string,
    unit: string,
    patch: { beli?: string; jml?: number }
  ) => {
    setSheets((prev) => {
      const existingIdx = prev.findIndex((s) => s.dateISO === dateISO);
      if (existingIdx !== -1) {
        return prev.map((sheet, idx) => {
          if (idx !== existingIdx) return sheet;
          const hasItem = sheet.items.some((i) => i.id === itemId);
          const nextItems = hasItem
            ? sheet.items.map((i) =>
                i.id === itemId ? { ...i, ...patch } : i
              )
            : [
                ...sheet.items,
                {
                  id: itemId,
                  categoryId,
                  name,
                  unit,
                  sisa: '',
                  beli: patch.beli ?? '',
                  jml: patch.jml ?? 0,
                  isCustom: true,
                },
              ];
          return {
            ...sheet,
            items: nextItems,
            updatedAt: new Date().toISOString(),
          };
        });
      }

      const newSheet = createBlankSheet(dateISO);
      const hasItem = newSheet.items.some((i) => i.id === itemId);
      newSheet.items = hasItem
        ? newSheet.items.map((i) => (i.id === itemId ? { ...i, ...patch } : i))
        : [
            ...newSheet.items,
            {
              id: itemId,
              categoryId,
              name,
              unit,
              sisa: '',
              beli: patch.beli ?? '',
              jml: patch.jml ?? 0,
              isCustom: true,
            },
          ];
      return [newSheet, ...prev];
    });
    markMonthDirty(dateISO.slice(0, 7));
  };

  const handleAddMonthlyItem = (
    targetMonth: string,
    payload: {
      categoryId: CategoryId;
      name: string;
      unit: string;
      stokAwal?: number;
      pakaiTarget?: number;
      hargaSatuan?: number;
    }
  ) => {
    const cleanName = payload.name.trim();
    const cleanUnit = payload.unit.trim() || 'pcs';
    if (!cleanName) return;

    const itemId = `${payload.categoryId}_custom_${Date.now()}`;

    setMonthlyStockStore((prev) => {
      const monthMap = prev[targetMonth] ?? {};
      return {
        ...prev,
        [targetMonth]: {
          ...monthMap,
          [itemId]: {
            stokAwal: 0,
            stokAwalOverride:
              payload.stokAwal !== undefined && payload.stokAwal > 0
                ? payload.stokAwal
                : null,
            pakaiTarget:
              payload.pakaiTarget !== undefined && payload.pakaiTarget > 0
                ? payload.pakaiTarget
                : 0,
            stokAkhirOverride: null,
            hargaOverride:
              payload.hargaSatuan !== undefined && payload.hargaSatuan > 0
                ? payload.hargaSatuan
                : null,
            customCategoryId: payload.categoryId,
            customName: cleanName,
            customUnit: cleanUnit,
            isCustom: true,
          },
        },
      };
    });

    setSheets((prev) =>
      prev.map((sheet) => {
        if (!sheet.dateISO.startsWith(targetMonth)) return sheet;
        if (sheet.items.some((i) => i.id === itemId)) return sheet;
        return {
          ...sheet,
          items: [
            ...sheet.items,
            {
              id: itemId,
              categoryId: payload.categoryId,
              name: cleanName,
              unit: cleanUnit,
              sisa: '',
              beli: '',
              jml: 0,
              isCustom: true,
            },
          ],
          updatedAt: new Date().toISOString(),
        };
      })
    );
    markMonthDirty(targetMonth);
  };

  const handleRemoveMonthlyItem = (targetMonth: string, itemId: string) => {
    setMonthlyStockStore((prev) => {
      const monthMap = { ...(prev[targetMonth] ?? {}) };
      const existing = monthMap[itemId];
      monthMap[itemId] = {
        ...(existing ?? { stokAwal: 0, pakaiTarget: 0 }),
        isDeleted: true,
      };
      return {
        ...prev,
        [targetMonth]: monthMap,
      };
    });

    setSheets((prev) =>
      prev.map((sheet) => {
        if (!sheet.dateISO.startsWith(targetMonth)) return sheet;
        const nextItems = sheet.items.filter((i) => i.id !== itemId);
        if (nextItems.length === sheet.items.length) return sheet;
        return {
          ...sheet,
          items: nextItems,
          updatedAt: new Date().toISOString(),
        };
      })
    );
    markMonthDirty(targetMonth);
  };

  const handleOpenDailySheetByDate = (dateISO: string) => {
    const existing = sheets.find((s) => s.dateISO === dateISO);
    if (existing) {
      setActiveSheetId(existing.id);
    } else {
      const fresh = appendMonthCustomItems(
        createBlankSheet(dateISO),
        monthlyStockStore
      );
      setSheets((prev) => [fresh, ...prev]);
      setActiveSheetId(fresh.id);
      markMonthDirty(dateISO.slice(0, 7));
    }
    setActiveTab('input');
  };

  const handleExportPrimaryExcel = () => {
    if (activeTab === 'monthly') {
      const report = buildMonthlyReport(monthKey, sheets, monthlyStockStore);
      exportMonthlyToExcel(report);
    } else if (activeTab === 'stok_akhir') {
      const report = buildMonthlyReport(monthKey, sheets, monthlyStockStore);
      exportStokAkhirToExcel(report, stokAkhirBeliMode);
    } else if (activeTab === 'rusak_karyawan') {
      exportKaryawanRusakToExcel(
        monthKey,
        sheets,
        monthlyStockStore,
        activeKaryawanRusakData
      );
    } else if (activeTab === 'matang_sambal') {
      exportMatangSambalToExcel(
        monthKey,
        matangSambalStore,
        activeMatangSambalData
      );
    } else if (activeTab === 'monitoring_stok') {
      exportMonitoringStokToExcel(
        monthKey,
        activeMonitoringStokData,
        prevMonitoringStokData
      );
    } else if (activeTab === 'daftar_harga') {
      exportDaftarHargaToExcel(
        daftarHargaItems,
        monthKey,
        sheets,
        monthlyStockStore
      );
    } else if (activeTab === 'hpp_sayuran') {
      exportHppSayuranToExcel(
        hppSayuranRecipes,
        monthKey,
        sheets,
        monthlyStockStore,
        true,
        daftarHargaItems,
        hppLaukData,
        hppSambalData
      );
    } else if (activeTab === 'hpp_sambal') {
      exportHppSambalToExcel(
        hppSambalData,
        monthKey,
        sheets,
        monthlyStockStore,
        true,
        daftarHargaItems
      );
    } else if (activeTab === 'hpp_lauk') {
      exportHppLaukToExcel(
        hppLaukData,
        hppSambalData,
        monthKey,
        sheets,
        monthlyStockStore,
        true,
        daftarHargaItems
      );
    } else if (activeTab === 'hpp_naskot') {
      exportHppNaskotToExcel(
        hppNaskotPackages,
        hppSambalData,
        monthKey,
        sheets,
        monthlyStockStore,
        true,
        daftarHargaItems,
        hppLaukData,
        hppSayuranRecipes
      );
    } else if (activeTab === 'monitoring_peralatan') {
      exportMonitoringPeralatanToExcel(activePeralatanMonthData);
    } else if (activeTab === 'monitoring_kebersihan') {
      exportMonitoringKebersihanToExcel(activeKebersihanMonthData);
    } else if (activeTab === 'pimpinan_gaji' && accessRole === 'pimpinan') {
      exportPimpinanPayrollToExcel(activePimpinanMonthData);
    } else {
      exportSheetToExcel(activeSheet);
    }
  };

  const handleDownloadJsonBackup = () => {
    const backup = {
      exportedAt: new Date().toISOString(),
      exportedBy: user?.email ?? '',
      role: accessRole,
      data: {
        penyetan234_shopping_sheets_v1: sheets.map(compactDailySheet),
        penyetan234_monthly_stock_v1: monthlyStockStore,
        penyetan234_karyawan_rusak_v1: karyawanRusakStore,
        penyetan234_matang_sambal_v1: matangSambalStore,
        penyetan234_monitoring_stok_v1: monitoringStokStore,
        penyetan234_daftar_harga_v1: daftarHargaItems,
        penyetan234_hpp_sayuran_v1: hppSayuranRecipes,
        penyetan234_hpp_sambal_v1: hppSambalData,
        penyetan234_hpp_lauk_v1: hppLaukData,
        penyetan234_hpp_naskot_v1: hppNaskotPackages,
        penyetan234_pimpinan_payroll_v1:
          accessRole === 'pimpinan' ? pimpinanPayrollStore : null,
      },
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `penyetan234_backup_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const filteredCategories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      return CATEGORIES;
    }
    if (selectedCategory === 'all') {
      return CATEGORIES;
    }
    return CATEGORIES.filter((c) => c.id === selectedCategory);
  }, [selectedCategory, searchQuery]);

  const filterItem = (item: ShoppingItem): boolean => {
    const q = searchQuery.trim().toLowerCase();
    if (q && !item.name.toLowerCase().includes(q)) {
      return false;
    }
    if (itemFilter === 'to_buy') {
      return item.beli.trim() !== '' && item.beli.trim() !== '0';
    }
    if (itemFilter === 'kasir_pending') {
      const bought =
        (item.beli.trim() !== '' && item.beli.trim() !== '0') || item.jml > 0;
      return bought && !item.kasirChecked;
    }
    if (itemFilter === 'kasir_checked') {
      return Boolean(item.kasirChecked);
    }
    if (itemFilter === 'has_nominal') {
      return item.jml > 0;
    }
    if (itemFilter === 'low_stock') {
      const s = item.sisa.trim().toLowerCase();
      return item.name.trim() !== '' && (s === '' || s === '0' || s === 'habis');
    }
    return true;
  };

  const kasirStats = useMemo(() => {
    const boughtItems = activeSheet.items.filter(
      (i) => (i.beli.trim() !== '' && i.beli.trim() !== '0') || i.jml > 0
    );
    const checkedItems = activeSheet.items.filter((i) => Boolean(i.kasirChecked));
    const notedItems = activeSheet.items.filter((i) =>
      Boolean(i.kasirTimbangan?.trim())
    );
    return {
      boughtCount: boughtItems.length,
      checkedCount: checkedItems.length,
      pendingCount: boughtItems.filter((i) => !i.kasirChecked).length,
      notedCount: notedItems.length,
    };
  }, [activeSheet]);

  const activeNavMeta =
    NAV_ITEMS.find((n) => n.id === activeTab) ?? NAV_ITEMS[0];

  const isDeficit = totals.sisaModal < 0;
  const isSurplus = totals.sisaModal > 0;

  const isCheckingAccess =
    Boolean(user && user.emailVerified) &&
    (accessStatus === 'idle' || accessStatus === 'checking');

  if (
    !authReady ||
    isCheckingAccess ||
    (user && accessStatus === 'allowed' && workspaceLoading)
  ) {
    return (
      <div className="min-h-screen bg-[#f4f6f9] flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-xl px-6 py-5 text-center space-y-2 max-w-sm w-full">
          <div className="w-7 h-7 border-2 border-teal-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-semibold text-slate-900">
            {isCheckingAccess
              ? 'Memeriksa izin akun terpilih...'
              : workspaceLoading
                ? 'Memuat data Penyetan 234...'
                : 'Memeriksa sesi login...'}
          </p>
          <p className="text-xs text-slate-500">
            {isCheckingAccess
              ? 'Memastikan akun Anda terdaftar dalam daftar akses resmi.'
              : 'Menyiapkan data belanja, stok akhir, dan HPP menu.'}
          </p>
        </div>
      </div>
    );
  }

  if (!user || !user.emailVerified || accessStatus !== 'allowed') {
    return (
      <LoginScreen
        pendingVerificationUser={user && !user.emailVerified ? user : null}
        deniedUser={
          user && user.emailVerified && accessStatus === 'denied' ? user : null
        }
        accessErrorMsg={
          user && user.emailVerified && accessStatus === 'error'
            ? accessErrorMsg
            : null
        }
        isQuotaError={
          user && user.emailVerified && accessStatus === 'error'
            ? accessIsQuotaError
            : false
        }
        onVerifiedRefresh={handleVerifiedRefresh}
        onRetryAccessCheck={() => {
          clearSupabaseStatusCache();
          setAccessCheckTick((t) => t + 1);
        }}
        onClearCachedAndSignOut={handleSignOut}
      />
    );
  }

  const kasirActorLabel = user.displayName || user.email || 'Kasir';

  if (accessRole === 'kasir') {
    const sortedKasirSheets = [...sheets].sort((a, b) =>
      b.dateISO.localeCompare(a.dateISO)
    );
    const kasirVisibleCategories = filteredCategories.filter((cat) => {
      const matching = activeSheet.items
        .filter((i) => i.categoryId === cat.id)
        .filter(filterItem);
      if (itemFilter === 'all' && searchQuery.trim() === '') return true;
      return matching.length > 0;
    });

    return (
      <div className="min-h-screen w-full max-w-full overflow-x-clip bg-[#e8eef5] text-slate-900 flex flex-col">
        {/* Top Bar Khusus Kasir (Halaman Lain Terkunci) */}
        <header className="no-print sticky top-0 z-30 h-14 bg-white/95 backdrop-blur border-b border-slate-300/80 shadow-[0_1px_2px_rgba(15,23,42,0.05)] px-3 sm:px-5 lg:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#0f172a] text-white flex items-center justify-center shrink-0">
              <ClipboardList className="w-4 h-4 text-sky-300" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-slate-900 truncate">
                  Penyetan 234
                </span>
                <span className="px-1.5 py-0.5 rounded bg-sky-50 text-sky-800 border border-sky-200 text-[10px] font-bold uppercase tracking-wide shrink-0">
                  Kasir
                </span>
              </div>
              <p className="text-[11px] text-slate-500 truncate hidden sm:block">
                Pemeriksaan Ulang Timbangan &amp; Jumlah Belanja Harian
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <select
              aria-label="Pilih tanggal belanja"
              value={activeSheet.id}
              onChange={(e) => {
                const target = sheets.find((s) => s.id === e.target.value);
                if (target) {
                  setActiveSheetId(target.id);
                  setMonthKey(target.dateISO.slice(0, 7));
                }
              }}
              className="hidden md:block min-h-[36px] max-w-[200px] px-2.5 py-1 text-xs font-semibold text-slate-800 bg-slate-50 border border-slate-300 rounded-lg focus:border-teal-600 focus:bg-white outline-none"
            >
              {sortedKasirSheets.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.dateLabel || s.dateISO}
                </option>
              ))}
            </select>

            <PWAInstallButton compact />

            <button
              type="button"
              onClick={() => void handleRefreshKasirSheets()}
              disabled={kasirRefreshing}
              className="inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${kasirRefreshing ? 'animate-spin' : ''}`}
              />
              <span className="hidden sm:inline">Muat Ulang</span>
            </button>

            <div className="hidden lg:flex flex-col items-end px-2 border-l border-slate-200">
              <span className="text-xs font-semibold text-slate-800 max-w-[160px] truncate">
                {kasirActorLabel}
              </span>
              <span className="text-[10px] text-slate-500 max-w-[160px] truncate">
                {user.email}
              </span>
            </div>

            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Keluar</span>
            </button>
          </div>
        </header>

        <main className="no-print flex-1 min-w-0 p-3 sm:p-4 lg:p-6 max-w-[1440px] w-full mx-auto space-y-5">
          {cloudOffline && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-900">
              <div className="flex items-start sm:items-center gap-2.5">
                <WifiOff className="w-4 h-4 text-amber-700 shrink-0 mt-0.5 sm:mt-0" />
                <p className="text-xs leading-relaxed">
                  <span className="font-semibold">Koneksi Cloud Tertunda:</span>{' '}
                  Hasil pengecekan akan disinkronkan otomatis begitu koneksi internet kembali stabil.
                </p>
              </div>
              <button
                type="button"
                onClick={handleRetryCloudSync}
                className="inline-flex items-center justify-center gap-1.5 min-h-[34px] px-3 py-1.5 text-xs font-semibold text-amber-900 bg-white border border-amber-300 hover:bg-amber-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Sambungkan Ulang</span>
              </button>
            </div>
          )}

          <div className="flex flex-col lg:flex-row gap-5 items-start">
            {/* Kasir Sub-Sidebar */}
            <div className="w-full lg:w-64 shrink-0 space-y-4">
              <div className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4 space-y-2.5">
                <label
                  htmlFor="kasir-sheet-select"
                  className="block text-xs font-semibold text-slate-600"
                >
                  Tanggal Belanja
                </label>
                <select
                  id="kasir-sheet-select"
                  value={activeSheet.id}
                  onChange={(e) => {
                    const target = sheets.find((s) => s.id === e.target.value);
                    if (target) {
                      setActiveSheetId(target.id);
                      setMonthKey(target.dateISO.slice(0, 7));
                    }
                  }}
                  className="w-full min-h-[38px] px-2.5 py-1.5 text-xs font-semibold text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:border-teal-600 focus:bg-white outline-none"
                >
                  {sortedKasirSheets.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.dateLabel || s.dateISO}
                    </option>
                  ))}
                </select>
                <div className="text-[11px] text-slate-500 flex items-center justify-between gap-2 pt-0.5">
                  <span>Disusun oleh: {activeSheet.signOff.disusunOleh || '-'}</span>
                </div>
              </div>

              <div className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl overflow-hidden">
                <div className="px-4 py-2.5 bg-[#1e293b] text-white">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-slate-100">
                    Kategori Barang
                  </h2>
                </div>
                <div className="divide-y divide-slate-200/70">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCategory('all');
                      setSearchQuery('');
                    }}
                    className={`w-full px-4 py-2.5 text-left flex items-center justify-between gap-2 text-xs transition-colors ${
                      selectedCategory === 'all' && !searchQuery
                        ? 'bg-teal-600/10 text-teal-900 font-bold'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span>Semua Kategori</span>
                    <span className="font-mono tabular-nums text-slate-500">
                      {kasirStats.checkedCount}/{kasirStats.boughtCount} cek
                    </span>
                  </button>

                  {CATEGORIES.map((cat) => {
                    const catItems = activeSheet.items.filter(
                      (i) => i.categoryId === cat.id
                    );
                    const boughtInCat = catItems.filter(
                      (i) =>
                        (i.beli.trim() !== '' && i.beli.trim() !== '0') ||
                        i.jml > 0
                    ).length;
                    const checkedInCat = catItems.filter((i) =>
                      Boolean(i.kasirChecked)
                    ).length;
                    const isActive = selectedCategory === cat.id && !searchQuery;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          setSelectedCategory(cat.id);
                          setSearchQuery('');
                        }}
                        className={`w-full px-4 py-2.5 text-left transition-colors ${
                          isActive
                            ? 'bg-teal-50/80 text-teal-900'
                            : 'text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-xs truncate ${
                              isActive ? 'font-semibold' : 'font-medium'
                            }`}
                          >
                            {cat.rekapTitle}
                          </span>
                          <span className="font-mono text-[11px] tabular-nums text-slate-500 shrink-0">
                            {checkedInCat}/{boughtInCat}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4 space-y-2.5">
                <label
                  htmlFor="kasir-signoff-input"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Diperiksa oleh Kasir
                </label>
                <input
                  id="kasir-signoff-input"
                  type="text"
                  maxLength={100}
                  value={activeSheet.signOff.diperiksaOleh}
                  onChange={(e) =>
                    handleUpdateSignOff({ diperiksaOleh: e.target.value })
                  }
                  placeholder="Ketik nama kasir pemeriksa..."
                  className="w-full min-h-[38px] px-3 py-1.5 text-xs font-medium text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:border-teal-600 focus:bg-white outline-none"
                />
                <button
                  type="button"
                  onClick={() =>
                    handleUpdateSignOff({ diperiksaOleh: kasirActorLabel })
                  }
                  className="w-full min-h-[34px] px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 transition-colors"
                >
                  Isi Nama Saya
                </button>
              </div>
            </div>

            {/* Kasir Verification Area */}
            <div className="flex-1 min-w-0 w-full space-y-5">
              <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-300/80 border-t-2 border-t-sky-600 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4">
                  <div className="text-xs font-semibold text-slate-600">
                    Barang Dibeli
                  </div>
                  <div className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                    {kasirStats.boughtCount} item
                  </div>
                  <div className="mt-1 text-xs text-slate-500 tabular-nums">
                    {kasirStats.pendingCount} item belum dicentang sesuai
                  </div>
                </div>

                <div className="bg-white border border-slate-300/80 border-t-2 border-t-emerald-600 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4">
                  <div className="text-xs font-semibold text-slate-600">
                    Sudah Dicek Kasir
                  </div>
                  <div className="mt-1 font-mono text-xl font-bold text-emerald-700 tabular-nums">
                    {kasirStats.checkedCount} item
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    Timbangan &amp; jumlah ditandai sesuai
                  </div>
                </div>

                <div className="bg-white border border-slate-300/80 border-t-2 border-t-indigo-600 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4">
                  <div className="text-xs font-semibold text-slate-600">
                    Catatan Timbangan
                  </div>
                  <div className="mt-1 font-mono text-xl font-bold text-indigo-900 tabular-nums">
                    {kasirStats.notedCount} baris
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    Tersimpan &amp; tampil ke Admin/Operator
                  </div>
                </div>

                <div className="bg-white border border-slate-300/80 border-t-2 border-t-teal-600 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4">
                  <div className="text-xs font-semibold text-slate-600">
                    Total Belanja Barang
                  </div>
                  <div className="mt-1 font-mono text-xl font-bold text-teal-800 tabular-nums">
                    {formatRupiah(totals.itemsTotal)}
                  </div>
                  <div className="mt-1 text-xs text-slate-500 tabular-nums">
                    Otomatis diperbarui jika qty/Rp diubah
                  </div>
                </div>
              </section>

              {/* Search & Kasir Filter Bar */}
              <div className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-3 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari nama barang untuk dicek timbangannya..."
                    className="w-full min-h-[38px] pl-9 pr-8 py-1.5 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:border-teal-600 focus:bg-white outline-none transition-colors"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Hapus pencarian"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1 p-1 bg-slate-200/80 rounded-lg overflow-x-auto">
                  {(
                    [
                      { id: 'to_buy', label: 'Barang Dibeli' },
                      { id: 'kasir_pending', label: 'Belum Dicek' },
                      { id: 'kasir_checked', label: 'Sudah Sesuai' },
                      { id: 'all', label: 'Semua' },
                    ] as Array<{ id: ItemFilter; label: string }>
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setItemFilter(f.id)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        itemFilter === f.id
                          ? 'bg-white text-slate-900 shadow-xs font-semibold'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-6">
                {kasirVisibleCategories.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-xl py-12 px-6 text-center space-y-3">
                    <p className="text-sm text-slate-600">
                      {searchQuery.trim() !== ''
                        ? `Barang "${searchQuery}" tidak ditemukan pada filter saat ini.`
                        : itemFilter === 'to_buy'
                          ? 'Belum ada item belanja yang diisi pembeli pada tanggal ini.'
                          : itemFilter === 'kasir_pending'
                            ? 'Semua item belanja pada tanggal ini sudah dicek sesuai.'
                            : 'Tidak ada item pada filter ini.'}
                    </p>
                    <div className="flex items-center justify-center gap-2">
                      {searchQuery.trim() !== '' && (
                        <button
                          type="button"
                          onClick={() => setSearchQuery('')}
                          className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                        >
                          Hapus Pencarian
                        </button>
                      )}
                      {itemFilter !== 'all' && (
                        <button
                          type="button"
                          onClick={() => setItemFilter('all')}
                          className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors"
                        >
                          Tampilkan Semua Barang
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  kasirVisibleCategories.map((category) => {
                    const categoryItems = activeSheet.items
                      .filter((item) => item.categoryId === category.id)
                      .filter(filterItem);
                    return (
                      <ShoppingTable
                        key={category.id}
                        category={category}
                        items={categoryItems}
                        onUpdateItem={handleUpdateItem}
                        onAddItem={handleAddItem}
                        onRemoveItem={handleRemoveItem}
                        kasirMode={true}
                        kasirActorName={kasirActorLabel}
                      />
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </main>
      </div>
    );
  }

  if (accessRole === 'karyawan') {
    const karyawanActorLabel = user.displayName || user.email || 'Karyawan';
    return (
      <div className="min-h-screen w-full max-w-full overflow-x-clip bg-[#e8eef5] text-slate-900 flex flex-col">
        {/* Top Bar Khusus Karyawan (Halaman Lain Terkunci) */}
        <header className="no-print sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-300/80 shadow-[0_1px_2px_rgba(15,23,42,0.05)] px-3 sm:px-5 lg:px-6">
          <div className="h-14 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[#0f172a] text-white flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4 text-emerald-300" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-slate-900 truncate">
                    Penyetan 234
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold uppercase tracking-wide shrink-0">
                    Karyawan
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 truncate hidden sm:block">
                  Monitoring Kebersihan &amp; Monitoring Peralatan (Shift 1 &amp; 2)
                </p>
              </div>
            </div>

            <div className="hidden md:flex items-center gap-1 bg-slate-100 border border-slate-200 rounded-lg p-0.5 shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab('monitoring_kebersihan')}
                className={`inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-md text-xs font-bold transition-colors whitespace-nowrap ${
                  activeTab === 'monitoring_kebersihan'
                    ? 'bg-teal-700 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Monitoring Kebersihan</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('monitoring_peralatan')}
                className={`inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-md text-xs font-bold transition-colors whitespace-nowrap ${
                  activeTab === 'monitoring_peralatan'
                    ? 'bg-teal-700 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Wrench className="w-3.5 h-3.5" />
                <span>Monitoring Peralatan</span>
              </button>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <PWAInstallButton compact />

              <div className="hidden lg:flex flex-col items-end px-2 border-l border-slate-200">
                <span className="text-xs font-semibold text-slate-800 max-w-[160px] truncate">
                  {karyawanActorLabel}
                </span>
                <span className="text-[10px] text-slate-500 max-w-[160px] truncate">
                  {user.email}
                </span>
              </div>

              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Keluar</span>
              </button>
            </div>
          </div>

          {/* Mobile Page Switcher */}
          <div className="md:hidden grid grid-cols-2 gap-1.5 pb-2.5">
            <button
              type="button"
              onClick={() => setActiveTab('monitoring_kebersihan')}
              className={`inline-flex items-center justify-center gap-1.5 min-h-[38px] px-2 rounded-lg text-xs font-bold transition-colors ${
                activeTab === 'monitoring_kebersihan'
                  ? 'bg-teal-700 text-white'
                  : 'bg-slate-100 text-slate-700'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Kebersihan</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('monitoring_peralatan')}
              className={`inline-flex items-center justify-center gap-1.5 min-h-[38px] px-2 rounded-lg text-xs font-bold transition-colors ${
                activeTab === 'monitoring_peralatan'
                  ? 'bg-teal-700 text-white'
                  : 'bg-slate-100 text-slate-700'
              }`}
            >
              <Wrench className="w-3.5 h-3.5" />
              <span>Peralatan</span>
            </button>
          </div>
        </header>

        <main className="no-print flex-1 min-w-0 p-3 sm:p-4 lg:p-6 max-w-[1440px] w-full mx-auto space-y-4">
          {cloudOffline && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-900">
              <div className="flex items-start sm:items-center gap-2.5">
                <WifiOff className="w-4 h-4 text-amber-700 shrink-0 mt-0.5 sm:mt-0" />
                <p className="text-xs leading-relaxed">
                  <span className="font-semibold">Koneksi Cloud Tertunda:</span>{' '}
                  Perubahan monitoring akan disinkronkan otomatis saat koneksi stabil.
                </p>
              </div>
              <button
                type="button"
                onClick={handleRetryCloudSync}
                className="inline-flex items-center justify-center gap-1.5 min-h-[34px] px-3 py-1.5 text-xs font-semibold text-amber-900 bg-white border border-amber-300 hover:bg-amber-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Sambungkan Ulang</span>
              </button>
            </div>
          )}

          {activeTab === 'monitoring_peralatan' ? (
            <MonitoringPeralatan
              monthKey={monitoringMonthKey}
              onChangeMonth={setMonitoringMonthKey}
              monthData={activePeralatanMonthData}
              onUpdateMonthData={handleUpdatePeralatanMonth}
              actorName={karyawanActorLabel}
              onRefresh={() => void handleRefreshMonitoring()}
              onSaveNow={handleSavePeralatanNow}
              hasUnsavedChanges={peralatanDirty}
              lastSavedAt={peralatanLastSavedAt}
              refreshing={monitoringRefreshing}
              saving={monitoringSaving}
            />
          ) : (
            <MonitoringKebersihan
              monthKey={monitoringMonthKey}
              onChangeMonth={setMonitoringMonthKey}
              monthData={activeKebersihanMonthData}
              onUpdateMonthData={handleUpdateKebersihanMonth}
              actorName={karyawanActorLabel}
              onRefresh={() => void handleRefreshMonitoring()}
              onSaveNow={handleSaveKebersihanNow}
              hasUnsavedChanges={kebersihanDirty}
              lastSavedAt={kebersihanLastSavedAt}
              refreshing={monitoringRefreshing}
              saving={monitoringSaving}
            />
          )}
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-[#e8eef5] text-slate-900">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          className="no-print fixed inset-0 z-40 bg-slate-950/50 lg:hidden"
        />
      )}

      {/* Left Dark Slate Sidebar */}
      <aside
        className={`no-print fixed inset-y-0 left-0 z-50 w-[272px] lg:w-[256px] bg-[#0f172a] border-r border-slate-800 text-slate-300 flex flex-col transition-transform duration-200 ${
          mobileMenuOpen
            ? 'translate-x-0'
            : sidebarOpen
              ? '-translate-x-full lg:translate-x-0'
              : '-translate-x-full'
        }`}
      >
        {/* Sidebar Brand Top */}
        <div className="h-12 px-4 flex items-center justify-between border-b border-slate-800 shrink-0">
          <button
            type="button"
            onClick={() => {
              setActiveTab('home');
              setMobileMenuOpen(false);
            }}
            className="text-sm font-bold tracking-tight text-white truncate"
          >
            PENYETAN 234
          </button>
          <button
            type="button"
            onClick={() => {
              setSidebarOpen(false);
              setMobileMenuOpen(false);
            }}
            title="Sembunyikan menu"
            className="p-2 -mr-1 text-slate-400 hover:text-white rounded-md transition-colors"
          >
            <ChevronsLeft className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Grouped Vertical Navigation */}
        <nav
          aria-label="Menu utama"
          className="sidebar-scroll flex-1 min-h-0 px-3 py-2.5 overflow-y-auto space-y-3"
        >
          {NAV_GROUPS.map((group) => {
            const groupItems = NAV_ITEMS.filter(
              (item) =>
                item.group === group.id &&
                (!item.adminOnly || accessRole === 'admin') &&
                (!item.pimpinanOnly || accessRole === 'pimpinan')
            );
            if (groupItems.length === 0) return null;
            return (
              <div key={group.id} className="space-y-1">
                <div className="px-2.5 pt-0.5 pb-0.5 text-[11px] leading-4 font-semibold uppercase tracking-wider text-slate-400">
                  {group.title}
                </div>
                {groupItems.map(({ id, label, Icon }) => {
                  const isActive = activeTab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        if (
                          id === 'monthly' ||
                          id === 'stok_akhir' ||
                          id === 'matang_sambal' ||
                          id === 'monitoring_stok' ||
                          id === 'rusak_karyawan' ||
                          id === 'daftar_harga' ||
                          id === 'hpp_sayuran' ||
                          id === 'hpp_sambal' ||
                          id === 'hpp_lauk' ||
                          id === 'hpp_naskot'
                        ) {
                          setMonthKey(activeSheet.dateISO.slice(0, 7));
                        }
                        setActiveTab(id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full min-h-[42px] lg:min-h-[36px] px-3 py-2 lg:py-1.5 rounded-lg flex items-center gap-3 text-left text-[14px] lg:text-[13.5px] leading-5 transition-colors ${
                        isActive
                          ? 'bg-teal-600 text-white font-semibold shadow-sm'
                          : 'text-slate-200 hover:bg-slate-800/90 hover:text-white'
                      }`}
                    >
                      <Icon className="w-[18px] h-[18px] lg:w-4 lg:h-4 shrink-0" />
                      <span className="truncate whitespace-nowrap">
                        {label}
                      </span>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </nav>

        {/* Signed-in Operator Footer */}
        <div className="px-3 py-2.5 border-t border-slate-800 space-y-2 shrink-0 bg-[#0b1220]/80">
          <div className="px-0.5">
            <div className="flex items-center justify-between gap-2">
              <span
                title={
                  user.displayName ||
                  (accessRole === 'pimpinan'
                    ? 'Pimpinan'
                    : accessRole === 'admin'
                      ? 'Admin'
                      : 'Operator')
                }
                className="text-xs leading-4 font-semibold text-white truncate"
              >
                {user.displayName ||
                  (accessRole === 'pimpinan'
                    ? 'Pimpinan'
                    : accessRole === 'admin'
                      ? 'Admin'
                      : 'Operator')}
              </span>
              <span
                className={`text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded shrink-0 ${
                  accessRole === 'pimpinan'
                    ? 'bg-amber-500/20 text-amber-300'
                    : accessRole === 'admin'
                      ? 'bg-teal-500/20 text-teal-300'
                      : 'bg-slate-800 text-slate-300'
                }`}
              >
                {accessRole === 'pimpinan'
                  ? 'Pimpinan'
                  : accessRole === 'admin'
                    ? 'Admin'
                    : 'Operator'}
              </span>
            </div>
            <div
              title={user.email ?? undefined}
              className="text-[11px] leading-tight text-slate-400 truncate mt-0.5"
            >
              {user.email}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleDownloadJsonBackup}
              className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-800 flex items-center justify-center gap-1.5 text-xs font-medium text-teal-300 hover:text-teal-200 transition-colors whitespace-nowrap"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>Backup</span>
            </button>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-800 flex items-center justify-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white transition-colors whitespace-nowrap"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span>Keluar</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Right Workspace Column */}
      <div
        className={`min-w-0 w-full min-h-screen flex flex-col print:pl-0 transition-[padding] duration-200 ${
          sidebarOpen ? 'lg:pl-[256px]' : 'lg:pl-0'
        }`}
      >
        {/* Top Bar */}
        <header className="no-print sticky top-0 z-30 h-14 bg-white/95 backdrop-blur border-b border-slate-300/80 shadow-[0_1px_2px_rgba(15,23,42,0.05)] px-3 sm:px-4 lg:px-6 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => {
                if (window.innerWidth < 1024) {
                  setMobileMenuOpen((v) => !v);
                } else {
                  setSidebarOpen((v) => !v);
                }
              }}
              aria-label="Toggle menu samping"
              className="min-h-[40px] min-w-[40px] sm:min-h-[36px] sm:min-w-[36px] inline-flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm min-w-0 truncate">
              <button
                type="button"
                onClick={() => setActiveTab('home')}
                className="text-slate-400 hover:text-slate-700 font-medium whitespace-nowrap shrink-0"
              >
                Penyetan 234
              </button>
              <span className="text-slate-300 shrink-0">/</span>
              <span className="font-semibold text-slate-900 whitespace-nowrap truncate">
                {activeNavMeta.breadcrumb}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <input
              type="date"
              value={activeSheet.dateISO}
              onChange={(e) => handleUpdateDate(e.target.value)}
              aria-label="Tanggal aktif"
              className="hidden sm:block min-h-[36px] px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg focus:border-teal-600 focus:bg-white outline-none"
            />

            <PWAInstallButton compact />

            <button
              type="button"
              onClick={() => window.print()}
              aria-label="Cetak"
              className="inline-flex items-center justify-center gap-1.5 min-h-[38px] min-w-[38px] sm:min-h-[36px] sm:px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Cetak</span>
            </button>

            <button
              type="button"
              onClick={handleExportPrimaryExcel}
              className="inline-flex items-center justify-center gap-1.5 min-h-[38px] sm:min-h-[36px] px-2.5 sm:px-3.5 py-1.5 text-xs font-semibold text-white bg-[#1e293b] hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Export Excel</span>
              <span className="sm:hidden">Excel</span>
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main
          className={`${
            activeTab === 'pimpinan_gaji' && accessRole === 'pimpinan'
              ? ''
              : 'no-print '
          }flex-1 min-w-0 p-3 sm:p-4 lg:p-6 max-w-[1440px] w-full mx-auto`}
        >
          {cloudOffline && (
            <div className="no-print mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-900">
              <div className="flex items-start sm:items-center gap-2.5">
                <WifiOff className="w-4 h-4 text-amber-700 shrink-0 mt-0.5 sm:mt-0" />
                <p className="text-xs leading-relaxed">
                  <span className="font-semibold">Koneksi Cloud Tertunda:</span>{' '}
                  Server database belum merespons. Anda tetap dapat melihat dan mencatat data di perangkat ini, lalu sambungkan ulang saat internet stabil.
                </p>
              </div>
              <button
                type="button"
                onClick={handleRetryCloudSync}
                className="inline-flex items-center justify-center gap-1.5 min-h-[34px] px-3 py-1.5 text-xs font-semibold text-amber-900 bg-white border border-amber-300 hover:bg-amber-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Sambungkan Ulang</span>
              </button>
            </div>
          )}
          {activeTab === 'home' && (
            <HomeDashboard
              activeSheet={activeSheet}
              sheets={sheets}
              monthlyStockStore={monthlyStockStore}
              matangSambalStore={matangSambalStore}
              karyawanRusakStore={karyawanRusakStore}
              monitoringStokStore={monitoringStokStore}
              daftarHargaItems={daftarHargaItems}
              hppSayuranRecipes={hppSayuranRecipes}
              hppSambalData={hppSambalData}
              hppLaukData={hppLaukData}
              hppNaskotPackages={hppNaskotPackages}
              onSelectSheet={(sheetId) => setActiveSheetId(sheetId)}
              onOpenDate={handleOpenDailySheetByDate}
              onNavigate={(tab, targetMonthKey) => {
                if (
                  tab === 'monthly' ||
                  tab === 'stok_akhir' ||
                  tab === 'matang_sambal' ||
                  tab === 'monitoring_stok' ||
                  tab === 'rusak_karyawan' ||
                  tab === 'daftar_harga' ||
                  tab === 'hpp_sayuran' ||
                  tab === 'hpp_sambal' ||
                  tab === 'hpp_lauk' ||
                  tab === 'hpp_naskot'
                ) {
                  setMonthKey(targetMonthKey || activeSheet.dateISO.slice(0, 7));
                }
                setActiveTab(tab);
              }}
            />
          )}

          {activeTab === 'input' && (
            <div className="flex flex-col lg:flex-row gap-5 items-start">
              {/* Category Sub-Sidebar for Fast Entry */}
              <div className="w-full lg:w-64 shrink-0 space-y-4">
                <div className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4">
                  <label
                    htmlFor="sheet-date-input"
                    className="block text-xs font-semibold text-slate-600 mb-1.5"
                  >
                    Hari, Tanggal Belanja
                  </label>
                  <input
                    id="sheet-date-input"
                    type="date"
                    value={activeSheet.dateISO}
                    onChange={(e) => handleUpdateDate(e.target.value)}
                    className="w-full min-h-[38px] px-3 py-1.5 text-sm font-medium text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:border-teal-600 focus:bg-white outline-none"
                  />
                  <p className="mt-2 text-xs font-medium text-slate-700">
                    {activeSheet.dateLabel || activeSheet.dateISO}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setMonthKey(activeSheet.dateISO.slice(0, 7));
                      setActiveTab('monthly');
                    }}
                    className="mt-2 text-xs font-semibold text-teal-700 hover:underline text-left"
                  >
                    Masuk ke Monitoring{' '}
                    {formatMonthLabel(activeSheet.dateISO.slice(0, 7))} →
                  </button>
                </div>

                <div className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl overflow-hidden">
                  <div className="px-4 py-2.5 bg-[#1e293b] text-white">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-100">
                      Kategori Barang
                    </h2>
                  </div>
                  <div className="divide-y divide-slate-200/70">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCategory('all');
                        setSearchQuery('');
                      }}
                      className={`w-full px-4 py-2.5 text-left flex items-center justify-between gap-2 text-xs transition-colors ${
                        selectedCategory === 'all' && !searchQuery
                          ? 'bg-teal-600/10 text-teal-900 font-bold'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span>Semua Kategori</span>
                      <span className="font-mono tabular-nums text-slate-500">
                        {totals.totalItemsToBuy} beli
                      </span>
                    </button>

                    {CATEGORIES.map((cat) => {
                      const counts = totals.categoryCounts[cat.id];
                      const sub = totals.categoryTotals[cat.id];
                      const isActive =
                        selectedCategory === cat.id && !searchQuery;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => {
                            setSelectedCategory(cat.id);
                            setSearchQuery('');
                          }}
                          className={`w-full px-4 py-2.5 text-left transition-colors ${
                            isActive
                              ? 'bg-teal-50/80 text-teal-900'
                              : 'text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`text-xs truncate ${
                                isActive ? 'font-semibold' : 'font-medium'
                              }`}
                            >
                              {cat.rekapTitle}
                            </span>
                            <span className="font-mono text-[11px] tabular-nums text-slate-500 shrink-0">
                              {counts.toBuy}/{counts.total}
                            </span>
                          </div>
                          {sub > 0 && (
                            <div className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500">
                              {formatRupiah(sub)}
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-3 space-y-2">
                  <button
                    type="button"
                    onClick={handleCopyWhatsApp}
                    className="w-full inline-flex items-center justify-center gap-2 min-h-[38px] px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors whitespace-nowrap"
                  >
                    {copiedWA ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-teal-700" />
                        Ringkasan Tersalin
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Salin Ringkasan WA
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => exportSheetToExcel(activeSheet)}
                    className="w-full inline-flex items-center justify-center gap-2 min-h-[38px] px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Ekspor Excel Harian
                  </button>

                  {confirmReset ? (
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={handleResetSheetValues}
                        className="flex-1 min-h-[36px] px-2.5 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors whitespace-nowrap"
                      >
                        Yakin Reset?
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmReset(false)}
                        className="min-h-[36px] px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
                      >
                        Batal
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmReset(true)}
                      className="w-full inline-flex items-center justify-center gap-2 min-h-[38px] px-3 py-2 text-xs font-medium text-slate-600 hover:text-red-700 hover:bg-red-50/60 border border-slate-200 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Reset Isian Hari Ini
                    </button>
                  )}
                </div>
              </div>

              {/* Daily Shopping Tables */}
              <div className="flex-1 min-w-0 w-full space-y-5">
                <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                  <div className="bg-white border border-slate-300/80 border-t-2 border-t-teal-600 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4">
                    <div className="text-xs font-semibold text-slate-600">
                      Total Belanja
                    </div>
                    <div className="mt-1 font-mono text-xl font-bold text-teal-800 tabular-nums">
                      {formatRupiah(totals.totalBelanja)}
                    </div>
                    <div className="mt-1 text-xs text-slate-500 tabular-nums">
                      Barang {formatRupiah(totals.itemsTotal)} · Lain{' '}
                      {formatRupiah(totals.extraTotal)}
                    </div>
                  </div>

                  <div className="bg-white border border-slate-300/80 border-t-2 border-t-indigo-600 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-600">
                        Modal Belanja
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditingModal((v) => !v)}
                        className="text-xs font-semibold text-indigo-700 hover:underline"
                      >
                        {editingModal ? 'Selesai' : 'Ubah'}
                      </button>
                    </div>
                    {editingModal ? (
                      <div className="mt-1 relative flex items-center">
                        <span className="pointer-events-none absolute left-2.5 text-xs font-mono text-slate-400">
                          Rp
                        </span>
                        <input
                          type="text"
                          inputMode="numeric"
                          autoFocus
                          value={
                            activeSheet.modalBelanja === 0
                              ? ''
                              : String(activeSheet.modalBelanja)
                          }
                          onBlur={() => setEditingModal(false)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') setEditingModal(false);
                          }}
                          onChange={(e) =>
                            handleUpdateModal(parseRupiahInput(e.target.value))
                          }
                          placeholder="0"
                          className="w-full min-h-[36px] pl-8 pr-2.5 py-1 font-mono text-base font-bold tabular-nums bg-indigo-50/50 border border-indigo-500 rounded-lg outline-none"
                        />
                      </div>
                    ) : (
                      <div
                        onClick={() => setEditingModal(true)}
                        className="mt-1 font-mono text-xl font-bold text-indigo-900 tabular-nums cursor-pointer"
                      >
                        {formatRupiah(activeSheet.modalBelanja)}
                      </div>
                    )}
                    <div className="mt-1 text-xs text-slate-500">
                      Klik nominal untuk mengubah modal
                    </div>
                  </div>

                  <div
                    className={`bg-white border border-slate-300/80 border-t-2 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4 ${
                      isDeficit
                        ? 'border-t-rose-600'
                        : isSurplus
                        ? 'border-t-emerald-600'
                        : 'border-t-slate-400'
                    }`}
                  >
                    <div className="text-xs font-semibold text-slate-600">
                      Sisa Modal
                    </div>
                    <div
                      className={`mt-1 font-mono text-xl font-bold tabular-nums ${
                        isDeficit
                          ? 'text-rose-700'
                          : isSurplus
                          ? 'text-emerald-700'
                          : 'text-slate-900'
                      }`}
                    >
                      {formatRupiah(totals.sisaModal)}
                    </div>
                    <div
                      className={`mt-1 text-xs font-medium ${
                        isDeficit
                          ? 'text-rose-700'
                          : isSurplus
                          ? 'text-emerald-700'
                          : 'text-slate-500'
                      }`}
                    >
                      {isDeficit
                        ? 'Kurang / melebihi modal'
                        : isSurplus
                        ? 'Sisa kembali kas'
                        : 'Seimbang / belum ada modal'}
                    </div>
                  </div>

                  <div className="bg-white border border-slate-300/80 border-t-2 border-t-amber-500 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-4">
                    <div className="text-xs font-semibold text-slate-600">
                      Item Dibeli
                    </div>
                    <div className="mt-1 font-mono text-xl font-bold text-amber-900 tabular-nums">
                      {totals.totalItemsToBuy}
                    </div>
                    <div className="mt-1 text-xs text-slate-500 tabular-nums">
                      {totals.totalItemsPriced} item sudah diisi nominal
                    </div>
                  </div>
                </section>

                {/* Search & Filter Toolbar */}
                <div className="bg-white border border-slate-300/80 shadow-[0_1px_3px_rgba(15,23,42,0.06)] rounded-xl p-3 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Cari nama barang di semua kategori (mis. Cabe, Lele, Beras, Bumbu)..."
                      className="w-full min-h-[38px] pl-9 pr-8 py-1.5 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:border-teal-600 focus:bg-white outline-none transition-colors"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="Hapus pencarian"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1 p-1 bg-slate-200/80 rounded-lg overflow-x-auto">
                    {(
                      [
                        { id: 'all', label: 'Semua' },
                        { id: 'to_buy', label: 'Perlu Beli' },
                        { id: 'has_nominal', label: 'Ada Nominal' },
                        { id: 'low_stock', label: 'Sisa Kosong' },
                      ] as Array<{ id: ItemFilter; label: string }>
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setItemFilter(f.id)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                          itemFilter === f.id
                            ? 'bg-white text-slate-900 shadow-xs font-semibold'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Category Tables */}
                <div className="space-y-6">
                  {filteredCategories.map((category) => {
                    const categoryItems = activeSheet.items
                      .filter((item) => item.categoryId === category.id)
                      .filter(filterItem);

                    if (
                      searchQuery.trim() !== '' &&
                      categoryItems.length === 0
                    ) {
                      return null;
                    }

                    return (
                      <ShoppingTable
                        key={category.id}
                        category={category}
                        items={categoryItems}
                        onUpdateItem={handleUpdateItem}
                        onAddItem={handleAddItem}
                        onRemoveItem={handleRemoveItem}
                      />
                    );
                  })}

                  {searchQuery.trim() !== '' &&
                    filteredCategories.every(
                      (c) =>
                        activeSheet.items
                          .filter((i) => i.categoryId === c.id)
                          .filter(filterItem).length === 0
                    ) && (
                      <div className="bg-white border border-slate-200 rounded-xl py-12 px-6 text-center">
                        <p className="text-sm text-slate-600">
                          Barang "{searchQuery}" tidak ditemukan di daftar.
                        </p>
                        <button
                          type="button"
                          onClick={() => setSearchQuery('')}
                          className="mt-3 px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                        >
                          Tampilkan Semua Barang
                        </button>
                      </div>
                    )}
                </div>

                <div className="flex flex-wrap justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMonthKey(activeSheet.dateISO.slice(0, 7));
                      setActiveTab('monthly');
                    }}
                    className="px-4 py-2.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                  >
                    Lihat Monitoring Bulanan
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('rekap')}
                    className="px-5 py-2.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors whitespace-nowrap"
                  >
                    Buka Rekap Harian & Pengesahan
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'rekap' && (
            <RekapPanel
              sheet={activeSheet}
              onUpdateExtra={handleUpdateExtra}
              onUpdateModal={handleUpdateModal}
              onUpdateSignOff={handleUpdateSignOff}
            />
          )}

          {activeTab === 'monthly' && (
            <MonthlyMonitoring
              monthKey={monthKey}
              onChangeMonth={setMonthKey}
              sheets={sheets}
              monthlyStockStore={monthlyStockStore}
              onUpdateStockMeta={handleUpdateMonthlyStockMeta}
              onUpdateDailyCell={handleUpdateDailyCellFromMonthly}
              onOpenDailySheet={handleOpenDailySheetByDate}
              onAddItem={handleAddMonthlyItem}
              onRemoveItem={handleRemoveMonthlyItem}
            />
          )}

          {activeTab === 'stok_akhir' && (
            <StokAkhirBulanan
              monthKey={monthKey}
              onChangeMonth={setMonthKey}
              sheets={sheets}
              monthlyStockStore={monthlyStockStore}
              beliMode={stokAkhirBeliMode}
              onChangeBeliMode={setStokAkhirBeliMode}
              onUpdateStockMeta={handleUpdateMonthlyStockMeta}
              onResetManualStokAwal={handleResetManualStokAwal}
            />
          )}

          {activeTab === 'matang_sambal' && (
            <StokAkhirMatangSambal
              monthKey={monthKey}
              onChangeMonth={setMonthKey}
              store={matangSambalStore}
              monthData={activeMatangSambalData}
              onUpdateMonthData={handleUpdateMatangSambalData}
            />
          )}

          {activeTab === 'monitoring_stok' && (
            <MonitoringStok
              monthKey={monthKey}
              onChangeMonth={setMonthKey}
              monthData={activeMonitoringStokData}
              prevMonthData={prevMonitoringStokData}
              onUpdateMonthData={handleUpdateMonitoringStokData}
            />
          )}

          {activeTab === 'monitoring_peralatan' && (
            <MonitoringPeralatan
              monthKey={monitoringMonthKey}
              onChangeMonth={setMonitoringMonthKey}
              monthData={activePeralatanMonthData}
              onUpdateMonthData={handleUpdatePeralatanMonth}
              actorName={
                user.displayName ||
                user.email ||
                (accessRole === 'pimpinan'
                  ? 'Pimpinan'
                  : accessRole === 'admin'
                    ? 'Admin'
                    : 'Operator')
              }
              onRefresh={() => void handleRefreshMonitoring()}
              onSaveNow={handleSavePeralatanNow}
              hasUnsavedChanges={peralatanDirty}
              lastSavedAt={peralatanLastSavedAt}
              refreshing={monitoringRefreshing}
              saving={monitoringSaving}
            />
          )}

          {activeTab === 'monitoring_kebersihan' && (
            <MonitoringKebersihan
              monthKey={monitoringMonthKey}
              onChangeMonth={setMonitoringMonthKey}
              monthData={activeKebersihanMonthData}
              onUpdateMonthData={handleUpdateKebersihanMonth}
              actorName={
                user.displayName ||
                user.email ||
                (accessRole === 'pimpinan'
                  ? 'Pimpinan'
                  : accessRole === 'admin'
                    ? 'Admin'
                    : 'Operator')
              }
              onRefresh={() => void handleRefreshMonitoring()}
              onSaveNow={handleSaveKebersihanNow}
              hasUnsavedChanges={kebersihanDirty}
              lastSavedAt={kebersihanLastSavedAt}
              refreshing={monitoringRefreshing}
              saving={monitoringSaving}
              isPimpinan={accessRole === 'pimpinan'}
            />
          )}

          {activeTab === 'rusak_karyawan' && (
            <BahanBakuRusakKaryawan
              monthKey={monthKey}
              onChangeMonth={setMonthKey}
              sheets={sheets}
              monthlyStockStore={monthlyStockStore}
              monthData={activeKaryawanRusakData}
              onUpdateMonthData={handleUpdateKaryawanRusakData}
            />
          )}

          {activeTab === 'daftar_harga' && (
            <DaftarHargaBahanBaku
              monthKey={monthKey}
              onChangeMonth={setMonthKey}
              sheets={sheets}
              monthlyStockStore={monthlyStockStore}
              items={daftarHargaItems}
              onUpdateItems={handleUpdateDaftarHarga}
            />
          )}

          {activeTab === 'hpp_sayuran' && (
            <HppSayuran
              monthKey={monthKey}
              onChangeMonth={setMonthKey}
              sheets={sheets}
              monthlyStockStore={monthlyStockStore}
              daftarHargaItems={daftarHargaItems}
              hppLaukData={hppLaukData}
              hppSambalData={hppSambalData}
              recipes={hppSayuranRecipes}
              onUpdateRecipes={handleUpdateHppSayuran}
            />
          )}

          {activeTab === 'hpp_sambal' && (
            <HppSambal
              monthKey={monthKey}
              onChangeMonth={setMonthKey}
              sheets={sheets}
              monthlyStockStore={monthlyStockStore}
              daftarHargaItems={daftarHargaItems}
              data={hppSambalData}
              onUpdateData={handleUpdateHppSambal}
            />
          )}

          {activeTab === 'hpp_lauk' && (
            <HppLauk
              monthKey={monthKey}
              onChangeMonth={setMonthKey}
              sheets={sheets}
              monthlyStockStore={monthlyStockStore}
              daftarHargaItems={daftarHargaItems}
              hppSambalData={hppSambalData}
              data={hppLaukData}
              onUpdateData={handleUpdateHppLauk}
            />
          )}

          {activeTab === 'hpp_naskot' && (
            <HppNaskot
              monthKey={monthKey}
              onChangeMonth={setMonthKey}
              sheets={sheets}
              monthlyStockStore={monthlyStockStore}
              daftarHargaItems={daftarHargaItems}
              hppSambalData={hppSambalData}
              hppLaukData={hppLaukData}
              hppSayuranRecipes={hppSayuranRecipes}
              packages={hppNaskotPackages}
              onUpdatePackages={handleUpdateHppNaskot}
            />
          )}

          {activeTab === 'print' && (
            <div className="space-y-4">
              <div className="bg-white border border-slate-200 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Pratinjau Formulir Resmi Penyetan 234
                  </h2>
                  <p className="text-xs text-slate-500">
                    Tata letak dua kolom sesuai formulir kertas A4/F4.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Cetak / Simpan PDF
                </button>
              </div>
              <PrintSheet sheet={activeSheet} />
            </div>
          )}

          {activeTab === 'history' && (
            <HistoryView
              sheets={sheets}
              activeSheetId={activeSheet.id}
              onSelectSheet={(id) => {
                setActiveSheetId(id);
                setActiveTab('input');
              }}
              onCreateNewSheet={handleCreateNewSheet}
              onDuplicateSheet={handleDuplicateSheet}
              onDeleteSheet={handleDeleteSheet}
            />
          )}

          {activeTab === 'akses_akun' && accessRole === 'admin' && (
            <AllowedAccountsManager currentUserEmail={user.email || ''} />
          )}

          {activeTab === 'pimpinan_gaji' && accessRole === 'pimpinan' && (
            <div className="space-y-4">
              <PimpinanDashboard
                monthKey={pimpinanMonthKey}
                availableMonthKeys={availablePimpinanMonths}
                onChangeMonth={setPimpinanMonthKey}
                monthData={activePimpinanMonthData}
                allMonthsStore={
                  Object.keys(pimpinanPayrollStore).length > 0
                    ? pimpinanPayrollStore
                    : createInitialPimpinanPayrollStore()
                }
                onUpdateMonthData={handleUpdatePimpinanMonthData}
                onCreateMonth={handleCreatePimpinanMonth}
              />
              <SupabaseMigrationPanel user={user} mode="pimpinan" />
            </div>
          )}

          {activeTab === 'pimpinan_absensi_rfid' && accessRole === 'pimpinan' && (
            <PimpinanRfidAbsensi
              user={user}
              defaultMonthKey={pimpinanMonthKey}
              payrollEmployees={activePimpinanMonthData.employees}
            />
          )}
        </main>
      </div>

      {/* Dedicated Print Target so Printing Works from Daily/Operational Tabs */}
      {!(
        (activeTab === 'pimpinan_gaji' ||
          activeTab === 'pimpinan_absensi_rfid') &&
        accessRole === 'pimpinan'
      ) && (
        <div className="hidden print:block print-only-container">
          <PrintSheet sheet={activeSheet} />
        </div>
      )}
    </div>
  );
}
