import { User } from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  createInitialDaftarHarga,
  hydrateDaftarHargaItems,
} from '../data/daftarHargaCatalog';
import { createInitialHppLaukData } from '../data/hppLaukCatalog';
import {
  createInitialHppNaskotPackages,
  hydrateHppNaskotPackages,
} from '../data/hppNaskotCatalog';
import { createInitialHppSambalData } from '../data/hppSambalCatalog';
import {
  createInitialHppSayuranRecipes,
  hydrateHppSayuranRecipes,
} from '../data/hppSayuranCatalog';
import {
  autoApplyBmKlrToMonth,
  createInitialPimpinanPayrollStore,
} from '../data/pimpinanPayrollCatalog';
import {
  CompactDailySheet,
  compactDailySheet,
  expandCompactSheet,
  getAllImportedMonthKeys,
  getImportedKaryawanRusakStore,
  getImportedMatangSambalStore,
  getImportedMonitoringStokStore,
  getImportedMonthlyStockStore,
  getImportedSheets,
} from '../data/spreadsheetImport';
import {
  OperationType,
  auth,
  clearPreferRestTransport,
  db,
  handleFirestoreError,
  isFirestoreOfflineError,
  markPreferRestTransport,
  shouldPreferRestTransport,
} from '../lib/firebase';
import {
  RestDocSnapshot,
  restCommitWrites,
  restDeleteDoc,
  restGetDoc,
  restListCollection,
  restSetDoc,
  restUpdateDoc,
} from './firestoreRest';
import { callSupabaseDb, isSupabasePhaseActive } from './supabaseDb';
import {
  AccessRole,
  DailyShoppingSheet,
  HppLaukData,
  HppRecipe,
  HppSambalData,
  KaryawanAndRusakMonthData,
  KaryawanAndRusakStore,
  MatangSambalMonthData,
  MatangSambalStore,
  MonitoringKebersihanMonthData,
  MonitoringKebersihanStore,
  MonitoringPeralatanMonthData,
  MonitoringPeralatanStore,
  MonthlyStockStore,
  NaskotPackage,
  PimpinanPayrollMonthData,
  PimpinanPayrollStore,
  PimpinanRfidCard,
  PimpinanRfidConfig,
  PimpinanRfidDeviceKeyEntry,
  PimpinanRfidLog,
  PimpinanRfidShiftCutoff,
  PriceListItem,
  RfidShiftName,
  RfidTapStatus,
  RfidTapType,
  StockMonitoringMonthData,
  StockMonitoringStore,
} from '../types';

export type WorkspaceConfigId =
  | 'daftar_harga'
  | 'hpp_sayuran'
  | 'hpp_sambal'
  | 'hpp_lauk'
  | 'hpp_naskot'
  | 'sync_meta';

export interface LoadedWorkspaceState {
  sheets: DailyShoppingSheet[];
  monthlyStockStore: MonthlyStockStore;
  matangSambalStore: MatangSambalStore;
  karyawanRusakStore: KaryawanAndRusakStore;
  monitoringStokStore: StockMonitoringStore;
  daftarHargaItems: PriceListItem[];
  hppSayuranRecipes: HppRecipe[];
  hppSambalData: HppSambalData;
  hppLaukData: HppLaukData;
  hppNaskotPackages: NaskotPackage[];
  existingMonthDocs: Set<string>;
  existingConfigDocs: Set<string>;
}

export const BOOTSTRAPPED_ADMIN_EMAIL = 'barokah234.hrd@gmail.com';

export interface AllowedAccountRecord {
  id: string;
  email: string;
  label: string;
  role: AccessRole;
  active: boolean;
  addedBy: string;
  createdAtMs: number;
}

export interface AccountAccessResult {
  allowed: boolean;
  role: AccessRole;
  isBootstrappedAdmin: boolean;
  email: string;
}

export function normalizeAccessRole(raw: unknown): AccessRole {
  if (raw === 'admin') return 'admin';
  if (raw === 'pimpinan') return 'pimpinan';
  if (raw === 'kasir') return 'kasir';
  if (raw === 'karyawan') return 'karyawan';
  return 'user';
}

export function toAllowedAccountId(email: string): string {
  return email
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_')
    .slice(0, 128);
}

const SDK_READ_TIMEOUT_MS = 2000;

async function withSdkOrRest<T>(
  sdkFn: () => Promise<T>,
  restFn: (activeUser: User) => Promise<T>,
  userOverride?: User | null,
  fastReadFallback = false
): Promise<T> {
  const activeUser = userOverride ?? auth.currentUser;
  if (shouldPreferRestTransport() && activeUser) {
    try {
      return await restFn(activeUser);
    } catch (restErr) {
      const browserOnline =
        typeof navigator === 'undefined' || navigator.onLine !== false;
      if (isFirestoreOfflineError(restErr) && browserOnline) {
        await clearPreferRestTransport();
        try {
          if (fastReadFallback) {
            const sdkPromise = sdkFn();
            sdkPromise.catch(() => {});
            let timerId: number | undefined;
            const timeoutPromise = new Promise<'__sdk_timeout__'>((resolve) => {
              timerId = window.setTimeout(
                () => resolve('__sdk_timeout__'),
                SDK_READ_TIMEOUT_MS
              );
            });
            const fallbackResult = await Promise.race([
              sdkPromise,
              timeoutPromise,
            ]);
            if (timerId !== undefined) {
              window.clearTimeout(timerId);
            }
            if (fallbackResult !== '__sdk_timeout__') {
              return fallbackResult;
            }
            markPreferRestTransport();
          } else {
            return await sdkFn();
          }
        } catch {
          markPreferRestTransport();
        }
      }
      throw restErr;
    }
  }
  try {
    if (fastReadFallback && activeUser) {
      const sdkPromise = sdkFn();
      sdkPromise.catch(() => {});
      let timerId: number | undefined;
      const timeoutPromise = new Promise<'__sdk_timeout__'>((resolve) => {
        timerId = window.setTimeout(
          () => resolve('__sdk_timeout__'),
          SDK_READ_TIMEOUT_MS
        );
      });
      const result = await Promise.race([sdkPromise, timeoutPromise]);
      if (timerId !== undefined) {
        window.clearTimeout(timerId);
      }
      if (result === '__sdk_timeout__') {
        markPreferRestTransport();
        return restFn(activeUser);
      }
      return result;
    }
    return await sdkFn();
  } catch (err) {
    if (isFirestoreOfflineError(err) && activeUser) {
      markPreferRestTransport();
      return restFn(activeUser);
    }
    throw err;
  }
}

async function sdkGetDocSnapshot(
  ref: ReturnType<typeof doc>
): Promise<RestDocSnapshot> {
  const s = await getDoc(ref);
  return {
    id: s.id,
    exists: () => s.exists(),
    data: () => (s.data() ?? {}) as Record<string, unknown>,
  };
}

export async function checkAccountAccess(
  user: User
): Promise<AccountAccessResult> {
  const email = (user.email || '').trim().toLowerCase();
  if (!email || !user.emailVerified) {
    return {
      allowed: false,
      role: 'user',
      isBootstrappedAdmin: false,
      email,
    };
  }

  if (email === BOOTSTRAPPED_ADMIN_EMAIL) {
    return {
      allowed: true,
      role: 'admin',
      isBootstrappedAdmin: true,
      email,
    };
  }

  if (await isSupabasePhaseActive(1)) {
    try {
      const res = await callSupabaseDb<{
        allowed: boolean;
        role: AccessRole;
        isBootstrappedAdmin: boolean;
        email: string;
      }>('check_account_access', {}, user);
      return {
        allowed: Boolean(res?.allowed),
        role: normalizeAccessRole(res?.role),
        isBootstrappedAdmin: Boolean(res?.isBootstrappedAdmin),
        email: typeof res?.email === 'string' ? res.email : email,
      };
    } catch (supabaseErr) {
      const msg = (
        supabaseErr instanceof Error ? supabaseErr.message : String(supabaseErr ?? '')
      ).toLowerCase();
      const statusCode =
        typeof supabaseErr === 'object' &&
        supabaseErr !== null &&
        'statusCode' in supabaseErr
          ? Number((supabaseErr as { statusCode?: number }).statusCode)
          : 0;
      const canFallbackToFirestore =
        isFirestoreOfflineError(supabaseErr) ||
        msg.includes('aborted') ||
        msg.includes('timeout') ||
        msg.includes('load failed') ||
        msg.includes('tidak valid (http 5') ||
        statusCode >= 500;
      if (!canFallbackToFirestore) {
        throw supabaseErr;
      }
    }
  }

  const accountId = toAllowedAccountId(email);
  if (!accountId) {
    return {
      allowed: false,
      role: 'user',
      isBootstrappedAdmin: false,
      email,
    };
  }

  const accountPath = `allowed_accounts/${accountId}`;
  let snap: RestDocSnapshot;
  try {
    snap = await withSdkOrRest(
      () => sdkGetDocSnapshot(doc(db, 'allowed_accounts', accountId)),
      (u) => restGetDoc(u, accountPath),
      user,
      true
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, accountPath);
  }

  if (!snap.exists()) {
    return {
      allowed: false,
      role: 'user',
      isBootstrappedAdmin: false,
      email,
    };
  }

  const data = snap.data();
  const isEmailMatch =
    typeof data.email === 'string' && data.email.toLowerCase() === email;
  const isActive = data.active === true && isEmailMatch;

  return {
    allowed: isActive,
    role: normalizeAccessRole(data.role),
    isBootstrappedAdmin: false,
    email,
  };
}

export async function listAllowedAccounts(
  adminEmail: string
): Promise<AllowedAccountRecord[]> {
  if (await isSupabasePhaseActive(1)) {
    const rows = await callSupabaseDb<Array<Record<string, unknown>>>(
      'list_allowed_accounts'
    );
    const list: AllowedAccountRecord[] = (Array.isArray(rows) ? rows : []).map((r) => {
      const createdRaw = typeof r.created_at === 'string' ? Date.parse(r.created_at) : 0;
      return {
        id: typeof r.id === 'string' ? r.id : '',
        email: typeof r.email === 'string' ? r.email : '',
        label: typeof r.label === 'string' ? r.label : '',
        role: normalizeAccessRole(r.role),
        active: r.active === true,
        addedBy: typeof r.added_by === 'string' ? r.added_by : '',
        createdAtMs: Number.isFinite(createdRaw) ? createdRaw : 0,
      };
    });
    list.sort((a, b) => {
      if (a.email === BOOTSTRAPPED_ADMIN_EMAIL) return -1;
      if (b.email === BOOTSTRAPPED_ADMIN_EMAIL) return 1;
      return a.email.localeCompare(b.email);
    });
    return list;
  }

  const path = 'allowed_accounts';
  let docsList: Array<{ id: string; data: () => Record<string, unknown> }>;
  try {
    docsList = await withSdkOrRest(
      async () => {
        const snap = await getDocs(query(collection(db, path), limit(100)));
        return snap.docs.map((d) => ({
          id: d.id,
          data: () => d.data() as Record<string, unknown>,
        }));
      },
      (u) => restListCollection(u, '', 'allowed_accounts', 100),
      undefined,
      true
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }

  const records: AllowedAccountRecord[] = docsList.map((d) => {
    const data = d.data();
    const ts = data.createdAt as { toMillis?: () => number } | undefined;
    return {
      id: d.id,
      email: typeof data.email === 'string' ? data.email : '',
      label: typeof data.label === 'string' ? data.label : '',
      role: normalizeAccessRole(data.role),
      active: data.active === true,
      addedBy: typeof data.addedBy === 'string' ? data.addedBy : '',
      createdAtMs: ts && typeof ts.toMillis === 'function' ? ts.toMillis() : 0,
    };
  });

  const normalizedAdmin = adminEmail.trim().toLowerCase();
  const bootId = toAllowedAccountId(BOOTSTRAPPED_ADMIN_EMAIL);
  if (
    normalizedAdmin === BOOTSTRAPPED_ADMIN_EMAIL &&
    !records.some((r) => r.id === bootId || r.email === BOOTSTRAPPED_ADMIN_EMAIL)
  ) {
    const bootPath = `allowed_accounts/${bootId}`;
    const bootRef = doc(db, 'allowed_accounts', bootId);
    const bootPayload = {
      email: BOOTSTRAPPED_ADMIN_EMAIL,
      label: 'Admin Utama (HRD)',
      role: 'admin' as const,
      active: true,
      addedBy: BOOTSTRAPPED_ADMIN_EMAIL,
    };
    try {
      await withSdkOrRest(
        () =>
          setDoc(bootRef, {
            ...bootPayload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
        (u) => restSetDoc(u, bootPath, bootPayload, ['createdAt', 'updatedAt'])
      );
      records.push({
        id: bootId,
        ...bootPayload,
        createdAtMs: Date.now(),
      });
    } catch {
      // Non-critical if offline; admin retains access via email claim
    }
  }

  records.sort((a, b) => {
    if (a.email === BOOTSTRAPPED_ADMIN_EMAIL) return -1;
    if (b.email === BOOTSTRAPPED_ADMIN_EMAIL) return 1;
    return a.email.localeCompare(b.email);
  });

  return records;
}

export async function upsertAllowedAccount(params: {
  email: string;
  label: string;
  role: AccessRole;
  active: boolean;
  addedBy: string;
}): Promise<void> {
  const cleanEmail = params.email.trim().toLowerCase().slice(0, 254);
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error('Format alamat email tidak valid.');
  }
  const accountId = toAllowedAccountId(cleanEmail);
  const path = `allowed_accounts/${accountId}`;
  const ref = doc(db, 'allowed_accounts', accountId);
  const cleanLabel = params.label.trim().slice(0, 120);
  const cleanAddedBy = (params.addedBy || BOOTSTRAPPED_ADMIN_EMAIL)
    .trim()
    .slice(0, 254);
  const targetRole =
    cleanEmail === BOOTSTRAPPED_ADMIN_EMAIL ? 'admin' : params.role;
  const targetActive =
    cleanEmail === BOOTSTRAPPED_ADMIN_EMAIL ? true : params.active;

  if (await isSupabasePhaseActive(1)) {
    await callSupabaseDb('upsert_allowed_account', {
      email: cleanEmail,
      label: cleanLabel,
      role: targetRole,
      active: targetActive,
    });
    return;
  }

  let existingSnap: RestDocSnapshot;
  try {
    existingSnap = await withSdkOrRest(
      () => sdkGetDocSnapshot(ref),
      (u) => restGetDoc(u, path)
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }

  if (existingSnap.exists()) {
    const updatePayload = {
      label: cleanLabel,
      role: targetRole,
      active: targetActive,
      addedBy: cleanAddedBy,
    };
    try {
      await withSdkOrRest(
        () =>
          updateDoc(ref, {
            ...updatePayload,
            updatedAt: serverTimestamp(),
          }),
        (u) => restUpdateDoc(u, path, updatePayload, ['updatedAt'])
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
    return;
  }

  const createPayload = {
    email: cleanEmail,
    label: cleanLabel,
    role: targetRole,
    active: targetActive,
    addedBy: cleanAddedBy,
  };
  try {
    await withSdkOrRest(
      () =>
        setDoc(ref, {
          ...createPayload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      (u) => restSetDoc(u, path, createPayload, ['createdAt', 'updatedAt'])
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function removeAllowedAccount(accountId: string): Promise<void> {
  if (!accountId || accountId === toAllowedAccountId(BOOTSTRAPPED_ADMIN_EMAIL)) {
    throw new Error('Akun admin utama tidak dapat dihapus.');
  }
  if (await isSupabasePhaseActive(1)) {
    await callSupabaseDb('remove_allowed_account', { accountId });
    return;
  }
  const path = `allowed_accounts/${accountId}`;
  try {
    await withSdkOrRest(
      () => deleteDoc(doc(db, 'allowed_accounts', accountId)),
      (u) => restDeleteDoc(u, path)
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

const USER_PROFILE_KEYS = [
  'uid',
  'email',
  'displayName',
  'role',
  'createdAt',
  'updatedAt',
] as const;

function isTimestampLike(val: unknown): boolean {
  if (val instanceof Timestamp) return true;
  return (
    typeof val === 'object' &&
    val !== null &&
    typeof (val as { toDate?: unknown }).toDate === 'function'
  );
}

function toSdkTimestamp(val: unknown): Timestamp | null {
  if (val instanceof Timestamp) return val;
  if (typeof val === 'object' && val !== null) {
    const maybeTs = val as {
      seconds?: unknown;
      nanoseconds?: unknown;
      toDate?: () => Date;
    };
    if (
      typeof maybeTs.seconds === 'number' &&
      typeof maybeTs.nanoseconds === 'number'
    ) {
      return new Timestamp(maybeTs.seconds, maybeTs.nanoseconds);
    }
    if (typeof maybeTs.toDate === 'function') {
      const d = maybeTs.toDate();
      if (d instanceof Date && !Number.isNaN(d.getTime())) {
        return Timestamp.fromDate(d);
      }
    }
  }
  return null;
}

export async function ensureUserProfile(
  user: User,
  roleOverride?: AccessRole
): Promise<void> {
  const userPath = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  const authDisplayName = (user.displayName || '').trim().slice(0, 120);
  const safeEmail = (user.email || '').trim().slice(0, 254);
  const fallbackDisplayName = (authDisplayName || safeEmail || 'Operator')
    .trim()
    .slice(0, 120);

  if (await isSupabasePhaseActive(1)) {
    await callSupabaseDb(
      'ensure_user_profile',
      { displayName: fallbackDisplayName },
      user
    );
    return;
  }

  let snap: RestDocSnapshot;
  try {
    snap = await withSdkOrRest(
      () => sdkGetDocSnapshot(userRef),
      (u) => restGetDoc(u, userPath),
      user,
      true
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, userPath);
  }

  const expectedRole: AccessRole =
    safeEmail.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL ||
    roleOverride === 'admin'
      ? 'admin'
      : roleOverride === 'pimpinan'
        ? 'pimpinan'
        : roleOverride === 'kasir'
          ? 'kasir'
          : roleOverride === 'karyawan'
            ? 'karyawan'
            : 'user';

  if (!snap.exists()) {
    const profilePayload = {
      uid: user.uid,
      email: safeEmail,
      displayName: fallbackDisplayName,
      role: expectedRole,
    };
    try {
      await withSdkOrRest(
        () =>
          setDoc(userRef, {
            ...profilePayload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
        (u) =>
          restSetDoc(u, userPath, profilePayload, ['createdAt', 'updatedAt']),
        user
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, userPath);
    }
  } else {
    const data = snap.data();
    const keys = Object.keys(data);
    const hasExactKeys =
      USER_PROFILE_KEYS.every((k) => keys.includes(k)) &&
      keys.every((k) =>
        (USER_PROFILE_KEYS as readonly string[]).includes(k)
      );
    const hasValidUid = data.uid === user.uid;
    const existingEmail =
      typeof data.email === 'string' ? data.email.trim() : '';
    const hasValidEmail =
      existingEmail.length >= 3 &&
      existingEmail.length <= 254 &&
      existingEmail.toLowerCase() === safeEmail.toLowerCase();
    const existingDisplayName =
      typeof data.displayName === 'string' ? data.displayName.trim() : '';
    const hasValidExistingDisplayName =
      existingDisplayName.length > 0 && existingDisplayName.length <= 120;
    const desiredDisplayName =
      authDisplayName ||
      (hasValidExistingDisplayName ? existingDisplayName : fallbackDisplayName);
    const hasValidCreatedAt = isTimestampLike(data.createdAt);
    const hasValidUpdatedAt = isTimestampLike(data.updatedAt);

    const needsRepair =
      !hasExactKeys ||
      !hasValidUid ||
      !hasValidEmail ||
      !hasValidCreatedAt ||
      !hasValidUpdatedAt;

    const needsDisplayName = data.displayName !== desiredDisplayName;
    const needsRole = data.role !== expectedRole;

    if (needsRepair) {
      const sdkCreatedAt = hasValidCreatedAt
        ? toSdkTimestamp(data.createdAt)
        : null;
      const preserveCreatedAt = hasValidCreatedAt && sdkCreatedAt !== null;
      const repairRestPayload: Record<string, unknown> = {
        uid: user.uid,
        email: hasValidEmail ? existingEmail : safeEmail,
        displayName: desiredDisplayName,
        role: expectedRole,
        ...(preserveCreatedAt ? { createdAt: data.createdAt } : {}),
      };
      const tsFields = preserveCreatedAt
        ? ['updatedAt']
        : ['createdAt', 'updatedAt'];
      try {
        await withSdkOrRest(
          () =>
            setDoc(userRef, {
              uid: user.uid,
              email: hasValidEmail ? existingEmail : safeEmail,
              displayName: desiredDisplayName,
              role: expectedRole,
              createdAt: preserveCreatedAt ? sdkCreatedAt : serverTimestamp(),
              updatedAt: serverTimestamp(),
            }),
          (u) => restSetDoc(u, userPath, repairRestPayload, tsFields),
          user
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, userPath);
      }
    } else if (needsDisplayName || needsRole) {
      const updatePayload = {
        displayName: desiredDisplayName,
        ...(needsRole ? { role: expectedRole } : {}),
      };
      try {
        await withSdkOrRest(
          () =>
            updateDoc(userRef, {
              ...updatePayload,
              updatedAt: serverTimestamp(),
            }),
          (u) => restUpdateDoc(u, userPath, updatePayload, ['updatedAt']),
          user
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, userPath);
      }
    }
  }
}

const MONTHLY_WORKSPACE_KEYS = [
  'ownerId',
  'monthKey',
  'sheets',
  'monthlyStock',
  'matangSambal',
  'karyawanRusak',
  'monitoringStok',
  'createdAt',
  'updatedAt',
] as const;

const MONTHLY_WORKSPACE_REQUIRED_KEYS = [
  'ownerId',
  'monthKey',
  'sheets',
  'monthlyStock',
  'createdAt',
  'updatedAt',
] as const;

const WORKSPACE_CONFIG_KEYS = [
  'ownerId',
  'configType',
  'data',
  'createdAt',
  'updatedAt',
] as const;

const legacyDocCreatedAt = new Map<string, unknown>();

function isPermissionOrNotFoundError(err: unknown): boolean {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code).toLowerCase()
      : '';
  const msg = (err instanceof Error ? err.message : String(err ?? '')).toLowerCase();
  return (
    code.includes('permission-denied') ||
    code.includes('not-found') ||
    msg.includes('missing or insufficient permissions') ||
    msg.includes('permission_denied') ||
    msg.includes('no document to update') ||
    msg.includes('not_found')
  );
}

function hasConformingMonthSchema(
  data: Record<string, unknown>,
  uid: string,
  monthKey: string
): boolean {
  const keys = Object.keys(data);
  const hasRequired = MONTHLY_WORKSPACE_REQUIRED_KEYS.every((k) =>
    keys.includes(k)
  );
  const hasOnlyAllowed = keys.every((k) =>
    (MONTHLY_WORKSPACE_KEYS as readonly string[]).includes(k)
  );
  return (
    hasRequired &&
    hasOnlyAllowed &&
    data.ownerId === uid &&
    data.monthKey === monthKey &&
    isTimestampLike(data.createdAt) &&
    isTimestampLike(data.updatedAt)
  );
}

function hasConformingConfigSchema(
  data: Record<string, unknown>,
  uid: string,
  configId: string
): boolean {
  const keys = Object.keys(data);
  const hasExact =
    WORKSPACE_CONFIG_KEYS.every((k) => keys.includes(k)) &&
    keys.every((k) => (WORKSPACE_CONFIG_KEYS as readonly string[]).includes(k));
  return (
    hasExact &&
    data.ownerId === uid &&
    data.configType === configId &&
    data.data !== null &&
    typeof data.data === 'object' &&
    !Array.isArray(data.data) &&
    isTimestampLike(data.createdAt) &&
    isTimestampLike(data.updatedAt)
  );
}

const existingSharedBelanjaDocs = new Set<string>();

function buildCompactMonthSheets(
  monthKey: string,
  sheets: DailyShoppingSheet[]
): CompactDailySheet[] {
  return [...sheets]
    .filter((s) => s.dateISO.startsWith(monthKey))
    .sort((a, b) => b.dateISO.localeCompare(a.dateISO))
    .slice(0, 35)
    .map((s) => {
      const compact = compactDailySheet(s);
      return {
        ...compact,
        dateISO: compact.dateISO.slice(0, 20),
        items: compact.items.slice(0, 500),
      };
    });
}

function mergeSharedBelanjaIntoSheets(
  baseSheets: DailyShoppingSheet[],
  sharedCompactSheets: CompactDailySheet[]
): DailyShoppingSheet[] {
  if (sharedCompactSheets.length === 0) return baseSheets;
  const byKey = new Map<string, DailyShoppingSheet>();
  for (const s of baseSheets) {
    byKey.set(s.dateISO || s.id, s);
  }
  for (const rawShared of sharedCompactSheets) {
    const shared = expandCompactSheet(rawShared);
    const key = shared.dateISO || shared.id;
    const local = byKey.get(key) ?? baseSheets.find((x) => x.id === shared.id);
    if (!local) {
      byKey.set(key, shared);
      continue;
    }
    const localTime = Date.parse(local.updatedAt || '') || 0;
    const sharedTime = Date.parse(shared.updatedAt || '') || 0;
    if (sharedTime > localTime) {
      byKey.set(key, shared);
      continue;
    }
    // Even if timestamps are equal, preserve any Kasir check/note metadata recorded on shared sheet
    const sharedItemsById = new Map(shared.items.map((i) => [i.id, i]));
    let changed = false;
    const mergedItems = local.items.map((item) => {
      const sItem = sharedItemsById.get(item.id);
      if (!sItem) return item;
      const localHasCheck =
        Boolean(item.kasirChecked) ||
        Boolean(item.kasirTimbangan?.trim()) ||
        Boolean(item.kasirNote?.trim());
      const sharedHasCheck =
        Boolean(sItem.kasirChecked) ||
        Boolean(sItem.kasirTimbangan?.trim()) ||
        Boolean(sItem.kasirNote?.trim());
      if (!localHasCheck && sharedHasCheck) {
        changed = true;
        return {
          ...item,
          kasirChecked: sItem.kasirChecked,
          kasirTimbangan: sItem.kasirTimbangan,
          kasirNote: sItem.kasirNote,
          kasirCheckedBy: sItem.kasirCheckedBy,
          kasirCheckedAt: sItem.kasirCheckedAt,
        };
      }
      return item;
    });
    if (changed) {
      byKey.set(key, { ...local, items: mergedItems });
    }
  }
  return Array.from(byKey.values()).sort((a, b) =>
    b.dateISO.localeCompare(a.dateISO)
  );
}

function buildMonthPayloadFromState(
  uid: string,
  monthKey: string,
  sheets: DailyShoppingSheet[],
  monthlyStockStore: MonthlyStockStore,
  matangSambalStore: MatangSambalStore,
  karyawanRusakStore: KaryawanAndRusakStore,
  monitoringStokStore: StockMonitoringStore
) {
  const monthSheets = buildCompactMonthSheets(monthKey, sheets);

  return stripUndefinedDeep({
    ownerId: uid,
    monthKey,
    sheets: monthSheets,
    monthlyStock: monthlyStockStore[monthKey] ?? {},
    matangSambal: matangSambalStore[monthKey] ?? null,
    karyawanRusak: karyawanRusakStore[monthKey] ?? null,
    monitoringStok: monitoringStokStore[monthKey] ?? null,
  });
}

async function seedSpreadsheetToFirestore(
  user: User
): Promise<{
  existingMonthDocs: Set<string>;
  existingConfigDocs: Set<string>;
}> {
  const uid = user.uid;
  const sheets = getImportedSheets();
  const monthlyStockStore = getImportedMonthlyStockStore();
  const matangSambalStore = getImportedMatangSambalStore();
  const karyawanRusakStore = getImportedKaryawanRusakStore();
  const monitoringStokStore = getImportedMonitoringStokStore();
  const daftarHargaItems = createInitialDaftarHarga();
  const hppSayuranRecipes = createInitialHppSayuranRecipes();
  const hppSambalData = createInitialHppSambalData();
  const hppLaukData = createInitialHppLaukData();
  const hppNaskotPackages = createInitialHppNaskotPackages();

  const monthKeys = getAllImportedMonthKeys();
  const existingMonthDocs = new Set<string>();
  const existingConfigDocs = new Set<string>();

  // Write months in batches of 7 in parallel + master configs in parallel
  const monthChunks: string[][] = [];
  for (let i = 0; i < monthKeys.length; i += 7) {
    monthChunks.push(monthKeys.slice(i, i + 7));
  }

  const monthBatchPromises = monthChunks.map(async (chunk) => {
    const chunkPayloads = chunk.map((mk) => ({
      mk,
      path: `users/${uid}/months/${mk}`,
      payload: buildMonthPayloadFromState(
        uid,
        mk,
        sheets,
        monthlyStockStore,
        matangSambalStore,
        karyawanRusakStore,
        monitoringStokStore
      ),
    }));

    try {
      await withSdkOrRest(
        async () => {
          const batch = writeBatch(db);
          for (const item of chunkPayloads) {
            batch.set(doc(db, 'users', uid, 'months', item.mk), {
              ...item.payload,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          await batch.commit();
        },
        (u) =>
          restCommitWrites(
            u,
            chunkPayloads.map((item) => ({
              type: 'set' as const,
              docPath: item.path,
              data: item.payload as Record<string, unknown>,
              serverTimestampFields: ['createdAt', 'updatedAt'],
            }))
          ),
        user
      );
      for (const item of chunkPayloads) {
        existingMonthDocs.add(item.mk);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}/months`);
    }
  });

  // Write master configs + sync_meta sentinel
  const configEntries: Array<{
    id: WorkspaceConfigId;
    data: Record<string, unknown>;
  }> = [
    { id: 'daftar_harga', data: { items: daftarHargaItems } },
    { id: 'hpp_sayuran', data: { recipes: hppSayuranRecipes } },
    { id: 'hpp_sambal', data: { payload: hppSambalData } },
    { id: 'hpp_lauk', data: { payload: hppLaukData } },
    { id: 'hpp_naskot', data: { packages: hppNaskotPackages } },
    {
      id: 'sync_meta',
      data: {
        spreadsheetImported: true,
        december2026Purged: true,
        monthCount: monthKeys.length,
        sheetCount: sheets.length,
      },
    },
  ];

  const configsPromise = (async () => {
    try {
      await withSdkOrRest(
        async () => {
          const cfgBatch = writeBatch(db);
          for (const cfg of configEntries) {
            const ref = doc(db, 'users', uid, 'configs', cfg.id);
            cfgBatch.set(ref, {
              ownerId: uid,
              configType: cfg.id,
              data: stripUndefinedDeep(cfg.data),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          await cfgBatch.commit();
        },
        (u) =>
          restCommitWrites(
            u,
            configEntries.map((cfg) => ({
              type: 'set' as const,
              docPath: `users/${uid}/configs/${cfg.id}`,
              data: {
                ownerId: uid,
                configType: cfg.id,
                data: stripUndefinedDeep(cfg.data),
              },
              serverTimestampFields: ['createdAt', 'updatedAt'],
            }))
          ),
        user
      );
      for (const cfg of configEntries) {
        existingConfigDocs.add(cfg.id);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}/configs`);
    }
  })();

  await Promise.all([...monthBatchPromises, configsPromise]);

  return { existingMonthDocs, existingConfigDocs };
}

export async function loadOrSeedWorkspace(
  user: User,
  roleOverride?: AccessRole
): Promise<LoadedWorkspaceState> {
  const uid = user.uid;

  if (await isSupabasePhaseActive(2)) {
    const [, monthRowsRaw, configRowsRaw, sharedRowsRaw] = await Promise.all([
      ensureUserProfile(user, roleOverride),
      callSupabaseDb<Array<Record<string, unknown>>>('load_workspace_months', {}, user),
      callSupabaseDb<Array<Record<string, unknown>>>('load_workspace_configs', {}, user),
      callSupabaseDb<Array<Record<string, unknown>>>('load_shared_belanja', {}, user).catch(
        () => [] as Array<Record<string, unknown>>
      ),
    ]);

    const sharedCompactSheets: CompactDailySheet[] = [];
    for (const sd of Array.isArray(sharedRowsRaw) ? sharedRowsRaw : []) {
      const smk = typeof sd.month_key === 'string' ? sd.month_key : '';
      if (/^\d{4}-\d{2}$/.test(smk)) existingSharedBelanjaDocs.add(smk);
      if (Array.isArray(sd.sheets)) {
        for (const cs of sd.sheets as CompactDailySheet[]) {
          sharedCompactSheets.push(cs);
        }
      }
    }

    const monthRows = Array.isArray(monthRowsRaw) ? monthRowsRaw : [];
    const configRows = Array.isArray(configRowsRaw) ? configRowsRaw : [];
    const existingMonthDocs = new Set<string>();
    const existingConfigDocs = new Set<string>();

    const allSheets: DailyShoppingSheet[] = [];
    const monthlyStockStore: MonthlyStockStore = {};
    const matangSambalStore: MatangSambalStore = {};
    const karyawanRusakStore: KaryawanAndRusakStore = {};
    const monitoringStokStore: StockMonitoringStore = {};

    if (monthRows.length === 0 && !configRows.some((c) => c.config_type === 'sync_meta')) {
      const seededSheets = mergeSharedBelanjaIntoSheets(
        getImportedSheets(),
        sharedCompactSheets
      );
      return {
        sheets: seededSheets,
        monthlyStockStore: getImportedMonthlyStockStore(),
        matangSambalStore: getImportedMatangSambalStore(),
        karyawanRusakStore: getImportedKaryawanRusakStore(),
        monitoringStokStore: getImportedMonitoringStokStore(),
        daftarHargaItems: createInitialDaftarHarga(),
        hppSayuranRecipes: createInitialHppSayuranRecipes(),
        hppSambalData: createInitialHppSambalData(),
        hppLaukData: createInitialHppLaukData(),
        hppNaskotPackages: createInitialHppNaskotPackages(),
        existingMonthDocs,
        existingConfigDocs,
      };
    }

    for (const row of monthRows) {
      const mk = typeof row.month_key === 'string' ? row.month_key : '';
      if (!/^\d{4}-\d{2}$/.test(mk)) continue;
      existingMonthDocs.add(mk);
      if (Array.isArray(row.sheets)) {
        for (const cs of row.sheets as CompactDailySheet[]) {
          allSheets.push(expandCompactSheet(cs));
        }
      }
      if (row.monthly_stock && typeof row.monthly_stock === 'object') {
        monthlyStockStore[mk] = row.monthly_stock as MonthlyStockStore[string];
      }
      if (row.matang_sambal && typeof row.matang_sambal === 'object') {
        matangSambalStore[mk] = row.matang_sambal as MatangSambalMonthData;
      }
      if (row.karyawan_rusak && typeof row.karyawan_rusak === 'object') {
        karyawanRusakStore[mk] = row.karyawan_rusak as KaryawanAndRusakMonthData;
      }
      if (row.monitoring_stok && typeof row.monitoring_stok === 'object') {
        monitoringStokStore[mk] = row.monitoring_stok as StockMonitoringMonthData;
      }
    }

    allSheets.sort((a, b) => b.dateISO.localeCompare(a.dateISO));
    const baseSheets = allSheets.length > 0 ? allSheets : getImportedSheets();
    const mergedSheets = mergeSharedBelanjaIntoSheets(baseSheets, sharedCompactSheets);

    let daftarHargaItems = createInitialDaftarHarga();
    let hppSayuranRecipes = createInitialHppSayuranRecipes();
    let hppSambalData = createInitialHppSambalData();
    let hppLaukData = createInitialHppLaukData();
    let hppNaskotPackages = createInitialHppNaskotPackages();

    for (const cfg of configRows) {
      const cfgType = typeof cfg.config_type === 'string' ? cfg.config_type : '';
      const payload = cfg.data as Record<string, unknown> | undefined;
      if (cfgType) existingConfigDocs.add(cfgType);
      if (!payload) continue;
      if (cfgType === 'daftar_harga' && Array.isArray(payload.items)) {
        daftarHargaItems = hydrateDaftarHargaItems(
          payload.items as PriceListItem[]
        );
      } else if (cfgType === 'hpp_sayuran' && Array.isArray(payload.recipes)) {
        hppSayuranRecipes = hydrateHppSayuranRecipes(payload.recipes as HppRecipe[]);
      } else if (cfgType === 'hpp_sambal' && payload.payload) {
        hppSambalData = payload.payload as HppSambalData;
      } else if (cfgType === 'hpp_lauk' && payload.payload) {
        hppLaukData = payload.payload as HppLaukData;
      } else if (cfgType === 'hpp_naskot' && Array.isArray(payload.packages)) {
        hppNaskotPackages = hydrateHppNaskotPackages(payload.packages as NaskotPackage[]);
      }
    }

    return {
      sheets: mergedSheets,
      monthlyStockStore,
      matangSambalStore,
      karyawanRusakStore,
      monitoringStokStore,
      daftarHargaItems,
      hppSayuranRecipes,
      hppSambalData,
      hppLaukData,
      hppNaskotPackages,
      existingMonthDocs,
      existingConfigDocs,
    };
  }

  const userParent = `users/${uid}`;
  const monthsPath = `users/${uid}/months`;
  const configsPath = `users/${uid}/configs`;
  const syncMetaPath = `users/${uid}/configs/sync_meta`;

  // Run profile sync, months list, and configs list (which includes sync_meta) in parallel
  const fetchMonths = async () => {
    try {
      return await withSdkOrRest(
        async () => {
          const mq = query(
            collection(db, monthsPath),
            where('ownerId', '==', uid),
            limit(50)
          );
          const snap = await getDocs(mq);
          return snap.docs.map((d) => ({
            id: d.id,
            data: () => d.data() as Record<string, unknown>,
          }));
        },
        (u) =>
          restListCollection(u, userParent, 'months', 50, {
            fieldPath: 'ownerId',
            stringValue: uid,
          }),
        user,
        true
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, monthsPath);
    }
  };

  const fetchConfigs = async () => {
    try {
      return await withSdkOrRest(
        async () => {
          const cq = query(
            collection(db, configsPath),
            where('ownerId', '==', uid),
            limit(20)
          );
          const snap = await getDocs(cq);
          return snap.docs.map((d) => ({
            id: d.id,
            data: () => d.data() as Record<string, unknown>,
          }));
        },
        (u) =>
          restListCollection(u, userParent, 'configs', 20, {
            fieldPath: 'ownerId',
            stringValue: uid,
          }),
        user,
        true
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, configsPath);
    }
  };

  const fetchSharedBelanja = async () => {
    try {
      return await withSdkOrRest(
        async () => {
          const sq = query(collection(db, 'shared_belanja'), limit(36));
          const snap = await getDocs(sq);
          return snap.docs.map((d) => ({
            id: d.id,
            data: () => d.data() as Record<string, unknown>,
          }));
        },
        (u) => restListCollection(u, '', 'shared_belanja', 36),
        user,
        true
      );
    } catch {
      return [] as Array<{ id: string; data: () => Record<string, unknown> }>;
    }
  };

  const [, monthDocsList, configDocsList, sharedBelanjaDocsList] =
    await Promise.all([
      ensureUserProfile(user, roleOverride),
      fetchMonths(),
      fetchConfigs(),
      fetchSharedBelanja(),
    ]);

  const sharedCompactSheets: CompactDailySheet[] = [];
  for (const sd of sharedBelanjaDocsList) {
    const sData = sd.data();
    const smk = (typeof sData.monthKey === 'string' ? sData.monthKey : sd.id) as string;
    if (/^\d{4}-\d{2}$/.test(smk)) {
      existingSharedBelanjaDocs.add(smk);
    }
    if (Array.isArray(sData.sheets)) {
      for (const cs of sData.sheets as CompactDailySheet[]) {
        sharedCompactSheets.push(cs);
      }
    }
  }

  const syncMetaDoc = configDocsList.find((d) => d.id === 'sync_meta');

  if (!syncMetaDoc && monthDocsList.length === 0) {
    const { existingMonthDocs, existingConfigDocs } =
      await seedSpreadsheetToFirestore(user);
    const seededSheets = mergeSharedBelanjaIntoSheets(
      getImportedSheets(),
      sharedCompactSheets
    );
    const latestSeedMonths = Array.from(
      new Set(seededSheets.map((s) => s.dateISO.slice(0, 7)).filter((m) => /^\d{4}-\d{2}$/.test(m)))
    )
      .sort((a, b) => b.localeCompare(a))
      .slice(0, 2);
    for (const mk of latestSeedMonths) {
      if (!existingSharedBelanjaDocs.has(mk)) {
        await saveSharedBelanjaMonthToFirestore(
          user,
          roleOverride ?? 'user',
          mk,
          seededSheets,
          existingSharedBelanjaDocs,
          uid
        ).catch(() => {});
      }
    }
    return {
      sheets: seededSheets,
      monthlyStockStore: getImportedMonthlyStockStore(),
      matangSambalStore: getImportedMatangSambalStore(),
      karyawanRusakStore: getImportedKaryawanRusakStore(),
      monitoringStokStore: getImportedMonitoringStokStore(),
      daftarHargaItems: createInitialDaftarHarga(),
      hppSayuranRecipes: createInitialHppSayuranRecipes(),
      hppSambalData: createInitialHppSambalData(),
      hppLaukData: createInitialHppLaukData(),
      hppNaskotPackages: createInitialHppNaskotPackages(),
      existingMonthDocs,
      existingConfigDocs,
    };
  }

  const syncData = (syncMetaDoc?.data()?.data ?? {}) as Record<string, unknown>;
  const needsDec2026Purge = Boolean(syncMetaDoc) && syncData.december2026Purged !== true;

  const allSheets: DailyShoppingSheet[] = [];
  const monthlyStockStore: MonthlyStockStore = {};
  const matangSambalStore: MatangSambalStore = {};
  const karyawanRusakStore: KaryawanAndRusakStore = {};
  const monitoringStokStore: StockMonitoringStore = {};
  const existingMonthDocs = new Set<string>();
  const purgePromises: Promise<void>[] = [];

  for (const d of monthDocsList) {
    const data = d.data();
    const mk = (typeof data.monthKey === 'string' ? data.monthKey : d.id) as string;
    if (needsDec2026Purge && mk === '2026-12') {
      const decPath = `users/${uid}/months/${d.id}`;
      purgePromises.push(
        withSdkOrRest(
          () => deleteDoc(doc(db, 'users', uid, 'months', d.id)),
          (u) => restDeleteDoc(u, decPath),
          user
        ).catch((err) => {
          handleFirestoreError(err, OperationType.DELETE, decPath);
        })
      );
      continue;
    }
    const monthDocPath = `users/${uid}/months/${d.id}`;
    if (d.id === mk && hasConformingMonthSchema(data, uid, mk)) {
      legacyDocCreatedAt.delete(monthDocPath);
      existingMonthDocs.add(mk);
    } else if (d.id === mk) {
      if (isTimestampLike(data.createdAt)) {
        legacyDocCreatedAt.set(monthDocPath, data.createdAt);
      } else {
        legacyDocCreatedAt.delete(monthDocPath);
      }
    }

    if (Array.isArray(data.sheets)) {
      for (const cs of data.sheets as CompactDailySheet[]) {
        allSheets.push(expandCompactSheet(cs));
      }
    }
    if (data.monthlyStock && typeof data.monthlyStock === 'object') {
      monthlyStockStore[mk] = data.monthlyStock as MonthlyStockStore[string];
    }
    if (data.matangSambal && typeof data.matangSambal === 'object') {
      matangSambalStore[mk] = data.matangSambal as MatangSambalMonthData;
    }
    if (data.karyawanRusak && typeof data.karyawanRusak === 'object') {
      karyawanRusakStore[mk] = data.karyawanRusak as KaryawanAndRusakMonthData;
    }
    if (data.monitoringStok && typeof data.monitoringStok === 'object') {
      monitoringStokStore[mk] = data.monitoringStok as StockMonitoringMonthData;
    }
  }

  if (needsDec2026Purge) {
    const purgedData = stripUndefinedDeep({
      ...syncData,
      december2026Purged: true,
    });
    purgePromises.push(
      withSdkOrRest(
        () =>
          updateDoc(doc(db, 'users', uid, 'configs', 'sync_meta'), {
            data: purgedData,
            updatedAt: serverTimestamp(),
          }),
        (u) =>
          restUpdateDoc(u, syncMetaPath, { data: purgedData }, ['updatedAt']),
        user
      ).catch((err) => {
        handleFirestoreError(err, OperationType.UPDATE, syncMetaPath);
      })
    );
  }

  if (purgePromises.length > 0) {
    await Promise.all(purgePromises);
  }

  allSheets.sort((a, b) => b.dateISO.localeCompare(a.dateISO));
  const baseSheets = allSheets.length > 0 ? allSheets : getImportedSheets();
  const mergedSheets = mergeSharedBelanjaIntoSheets(
    baseSheets,
    sharedCompactSheets
  );

  // Ensure the latest 2 active months are published to /shared_belanja so Kasir sees up-to-date lists immediately
  const latestMonthsToPublish = Array.from(
    new Set(
      mergedSheets
        .map((s) => s.dateISO.slice(0, 7))
        .filter((m) => /^\d{4}-\d{2}$/.test(m))
    )
  )
    .sort((a, b) => b.localeCompare(a))
    .slice(0, 2);
  for (const mk of latestMonthsToPublish) {
    if (!existingSharedBelanjaDocs.has(mk)) {
      await saveSharedBelanjaMonthToFirestore(
        user,
        roleOverride ?? 'user',
        mk,
        mergedSheets,
        existingSharedBelanjaDocs,
        uid
      ).catch(() => {});
    }
  }

  let daftarHargaItems = createInitialDaftarHarga();
  let hppSayuranRecipes = createInitialHppSayuranRecipes();
  let hppSambalData = createInitialHppSambalData();
  let hppLaukData = createInitialHppLaukData();
  let hppNaskotPackages = createInitialHppNaskotPackages();
  const existingConfigDocs = new Set<string>();

  for (const d of configDocsList) {
    const cfgRaw = d.data();
    const cfgPath = `users/${uid}/configs/${d.id}`;
    if (hasConformingConfigSchema(cfgRaw, uid, d.id)) {
      legacyDocCreatedAt.delete(cfgPath);
      existingConfigDocs.add(d.id);
    } else if (isTimestampLike(cfgRaw.createdAt)) {
      legacyDocCreatedAt.set(cfgPath, cfgRaw.createdAt);
    } else {
      legacyDocCreatedAt.delete(cfgPath);
    }
    const payload = cfgRaw?.data as Record<string, unknown> | undefined;
    if (!payload) continue;
    if (d.id === 'daftar_harga' && Array.isArray(payload.items)) {
      daftarHargaItems = hydrateDaftarHargaItems(
        payload.items as PriceListItem[]
      );
    } else if (d.id === 'hpp_sayuran' && Array.isArray(payload.recipes)) {
      hppSayuranRecipes = hydrateHppSayuranRecipes(
        payload.recipes as HppRecipe[]
      );
    } else if (d.id === 'hpp_sambal' && payload.payload) {
      hppSambalData = payload.payload as HppSambalData;
    } else if (d.id === 'hpp_lauk' && payload.payload) {
      hppLaukData = payload.payload as HppLaukData;
    } else if (d.id === 'hpp_naskot' && Array.isArray(payload.packages)) {
      hppNaskotPackages = hydrateHppNaskotPackages(
        payload.packages as NaskotPackage[]
      );
    }
  }

  return {
    sheets: mergedSheets,
    monthlyStockStore,
    matangSambalStore,
    karyawanRusakStore,
    monitoringStokStore,
    daftarHargaItems,
    hppSayuranRecipes,
    hppSambalData,
    hppLaukData,
    hppNaskotPackages,
    existingMonthDocs,
    existingConfigDocs,
  };
}

export async function loadKasirWorkspace(user: User): Promise<{
  sheets: DailyShoppingSheet[];
  existingSharedDocs: Set<string>;
}> {
  if (await isSupabasePhaseActive(2)) {
    const [, rowsRaw] = await Promise.all([
      ensureUserProfile(user, 'kasir'),
      callSupabaseDb<Array<Record<string, unknown>>>('load_shared_belanja', {}, user),
    ]);
    const existingSharedDocs = new Set<string>();
    const allSheets: DailyShoppingSheet[] = [];
    for (const row of Array.isArray(rowsRaw) ? rowsRaw : []) {
      const mk = typeof row.month_key === 'string' ? row.month_key : '';
      if (/^\d{4}-\d{2}$/.test(mk)) {
        existingSharedDocs.add(mk);
        existingSharedBelanjaDocs.add(mk);
      }
      if (Array.isArray(row.sheets)) {
        for (const cs of row.sheets as CompactDailySheet[]) {
          allSheets.push(expandCompactSheet(cs));
        }
      }
    }
    allSheets.sort((a, b) => b.dateISO.localeCompare(a.dateISO));
    return {
      sheets: allSheets.length > 0 ? allSheets : getImportedSheets(),
      existingSharedDocs,
    };
  }

  const path = 'shared_belanja';
  const fetchShared = async () => {
    try {
      return await withSdkOrRest(
        async () => {
          const sq = query(collection(db, path), limit(36));
          const snap = await getDocs(sq);
          return snap.docs.map((d) => ({
            id: d.id,
            data: () => d.data() as Record<string, unknown>,
          }));
        },
        (u) => restListCollection(u, '', path, 36),
        user,
        true
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  };

  const [, docsList] = await Promise.all([
    ensureUserProfile(user, 'kasir'),
    fetchShared(),
  ]);

  const existingSharedDocs = new Set<string>();
  const allSheets: DailyShoppingSheet[] = [];

  for (const d of docsList) {
    const data = d.data();
    const mk = (typeof data.monthKey === 'string' ? data.monthKey : d.id) as string;
    if (/^\d{4}-\d{2}$/.test(mk)) {
      existingSharedDocs.add(mk);
      existingSharedBelanjaDocs.add(mk);
    }
    if (Array.isArray(data.sheets)) {
      for (const cs of data.sheets as CompactDailySheet[]) {
        allSheets.push(expandCompactSheet(cs));
      }
    }
  }

  allSheets.sort((a, b) => b.dateISO.localeCompare(a.dateISO));
  return {
    sheets: allSheets.length > 0 ? allSheets : getImportedSheets(),
    existingSharedDocs,
  };
}

export async function saveSharedBelanjaMonthToFirestore(
  user: User,
  role: AccessRole,
  monthKey: string,
  sheets: DailyShoppingSheet[],
  existingSharedDocs: Set<string> = existingSharedBelanjaDocs,
  sourceOwnerUid?: string
): Promise<void> {
  if (!/^\d{4}-\d{2}$/.test(monthKey)) return;
  if (await isSupabasePhaseActive(2)) {
    const compactSheets = stripUndefinedDeep(
      buildCompactMonthSheets(monthKey, sheets)
    );
    await callSupabaseDb(
      'save_shared_belanja',
      {
        monthKey,
        sheets: compactSheets,
        ...(sourceOwnerUid ? { sourceOwnerUid } : {}),
      },
      user
    );
    existingSharedDocs.add(monthKey);
    existingSharedBelanjaDocs.add(monthKey);
    return;
  }
  const docPath = `shared_belanja/${monthKey}`;
  const ref = doc(db, 'shared_belanja', monthKey);
  const safeEmail = (user.email || '').trim().toLowerCase().slice(0, 254);
  const compactSheets = stripUndefinedDeep(
    buildCompactMonthSheets(monthKey, sheets)
  );

  const updatePayload = stripUndefinedDeep({
    ...(sourceOwnerUid ? { sourceOwnerUid } : {}),
    updatedByUid: user.uid,
    updatedByEmail: safeEmail,
    updatedByRole: role,
    sheets: compactSheets,
  });

  let triedUpdate = false;
  if (existingSharedDocs.has(monthKey)) {
    triedUpdate = true;
    try {
      await withSdkOrRest(
        () =>
          updateDoc(ref, {
            ...updatePayload,
            updatedAt: serverTimestamp(),
          }),
        (u) => restUpdateDoc(u, docPath, updatePayload, ['updatedAt']),
        user
      );
      return;
    } catch (err) {
      if (!isPermissionOrNotFoundError(err)) {
        handleFirestoreError(err, OperationType.UPDATE, docPath);
      }
      existingSharedDocs.delete(monthKey);
      existingSharedBelanjaDocs.delete(monthKey);
    }
  }

  let existingSnap: RestDocSnapshot | null = null;
  try {
    existingSnap = await withSdkOrRest(
      () => sdkGetDocSnapshot(ref),
      (u) => restGetDoc(u, docPath),
      user,
      true
    );
  } catch {
    existingSnap = null;
  }

  const docAlreadyExists = Boolean(existingSnap?.exists());
  const existingData = docAlreadyExists ? existingSnap!.data() : {};

  if (docAlreadyExists && !triedUpdate) {
    const requiredKeys = [
      'monthKey',
      'updatedByUid',
      'updatedByEmail',
      'updatedByRole',
      'sheets',
      'createdAt',
      'updatedAt',
    ];
    const hasConformingShared =
      requiredKeys.every((k) => k in existingData) &&
      existingData.monthKey === monthKey &&
      isTimestampLike(existingData.createdAt);

    if (hasConformingShared) {
      try {
        await withSdkOrRest(
          () =>
            updateDoc(ref, {
              ...updatePayload,
              updatedAt: serverTimestamp(),
            }),
          (u) => restUpdateDoc(u, docPath, updatePayload, ['updatedAt']),
          user
        );
        existingSharedDocs.add(monthKey);
        existingSharedBelanjaDocs.add(monthKey);
        return;
      } catch (err) {
        if (!isPermissionOrNotFoundError(err)) {
          handleFirestoreError(err, OperationType.UPDATE, docPath);
        }
      }
    }
  }

  const preservedCreatedAt =
    docAlreadyExists && isTimestampLike(existingData.createdAt)
      ? existingData.createdAt
      : null;
  const sdkCreatedAt = preservedCreatedAt
    ? toSdkTimestamp(preservedCreatedAt)
    : null;
  const keepCreatedAt = preservedCreatedAt !== null && sdkCreatedAt !== null;

  const resolvedSourceOwnerUid =
    sourceOwnerUid ??
    (typeof existingData.sourceOwnerUid === 'string' &&
    existingData.sourceOwnerUid.length > 0
      ? existingData.sourceOwnerUid.slice(0, 128)
      : undefined);

  const createPayload = stripUndefinedDeep({
    monthKey,
    ...(resolvedSourceOwnerUid ? { sourceOwnerUid: resolvedSourceOwnerUid } : {}),
    updatedByUid: user.uid,
    updatedByEmail: safeEmail,
    updatedByRole: role,
    sheets: compactSheets,
  });

  const restData: Record<string, unknown> = {
    ...(createPayload as Record<string, unknown>),
    ...(keepCreatedAt ? { createdAt: preservedCreatedAt } : {}),
  };
  const restTsFields = keepCreatedAt
    ? ['updatedAt']
    : ['createdAt', 'updatedAt'];

  try {
    await withSdkOrRest(
      () =>
        setDoc(ref, {
          ...createPayload,
          createdAt: keepCreatedAt ? sdkCreatedAt : serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      (u) => restSetDoc(u, docPath, restData, restTsFields),
      user
    );
    existingSharedDocs.add(monthKey);
    existingSharedBelanjaDocs.add(monthKey);
  } catch (err) {
    handleFirestoreError(
      err,
      docAlreadyExists || triedUpdate
        ? OperationType.UPDATE
        : OperationType.CREATE,
      docPath
    );
  }
}

async function resolvePreservedCreatedAt(
  docPath: string,
  ref: ReturnType<typeof doc>
): Promise<unknown | null> {
  const cached = legacyDocCreatedAt.get(docPath);
  if (isTimestampLike(cached)) {
    return cached;
  }
  try {
    const snap = await withSdkOrRest(
      () => sdkGetDocSnapshot(ref),
      (u) => restGetDoc(u, docPath)
    );
    if (snap.exists()) {
      const existingCreatedAt = snap.data().createdAt;
      if (isTimestampLike(existingCreatedAt)) {
        return existingCreatedAt;
      }
    }
  } catch {
    // Fallback to serverTimestamp() if document does not exist or cannot be read
  }
  return null;
}

export async function saveMonthToFirestore(
  uid: string,
  monthKey: string,
  sheets: DailyShoppingSheet[],
  monthlyStockStore: MonthlyStockStore,
  matangSambalStore: MatangSambalStore,
  karyawanRusakStore: KaryawanAndRusakStore,
  monitoringStokStore: StockMonitoringStore,
  existingMonthDocs: Set<string>,
  actorRole: AccessRole = 'user'
): Promise<void> {
  if (!/^\d{4}-\d{2}$/.test(monthKey)) return;
  if (await isSupabasePhaseActive(2)) {
    const payload = buildMonthPayloadFromState(
      uid,
      monthKey,
      sheets,
      monthlyStockStore,
      matangSambalStore,
      karyawanRusakStore,
      monitoringStokStore
    );
    await callSupabaseDb('save_workspace_month', {
      monthKey,
      sheets: payload.sheets,
      monthlyStock: payload.monthlyStock,
      matangSambal: payload.matangSambal,
      karyawanRusak: payload.karyawanRusak,
      monitoringStok: payload.monitoringStok,
    });
    existingMonthDocs.add(monthKey);
    const activeUser = auth.currentUser;
    if (activeUser && activeUser.uid === uid && actorRole !== 'kasir') {
      await saveSharedBelanjaMonthToFirestore(
        activeUser,
        actorRole,
        monthKey,
        sheets,
        existingSharedBelanjaDocs,
        uid
      );
    }
    return;
  }
  const monthPath = `users/${uid}/months/${monthKey}`;
  const ref = doc(db, 'users', uid, 'months', monthKey);
  const payload = buildMonthPayloadFromState(
    uid,
    monthKey,
    sheets,
    monthlyStockStore,
    matangSambalStore,
    karyawanRusakStore,
    monitoringStokStore
  );

  let wasUpdateAttempt = false;
  let savedMonth = false;

  if (existingMonthDocs.has(monthKey)) {
    wasUpdateAttempt = true;
    const updatePayload = {
      sheets: payload.sheets,
      monthlyStock: payload.monthlyStock,
      matangSambal: payload.matangSambal,
      karyawanRusak: payload.karyawanRusak,
      monitoringStok: payload.monitoringStok,
    };
    try {
      await withSdkOrRest(
        () =>
          updateDoc(ref, {
            ...updatePayload,
            updatedAt: serverTimestamp(),
          }),
        (u) => restUpdateDoc(u, monthPath, updatePayload, ['updatedAt'])
      );
      savedMonth = true;
    } catch (err) {
      if (!isPermissionOrNotFoundError(err)) {
        handleFirestoreError(err, OperationType.UPDATE, monthPath);
      }
      existingMonthDocs.delete(monthKey);
    }
  }

  if (!savedMonth) {
    const preservedCreatedAt = await resolvePreservedCreatedAt(monthPath, ref);
    const sdkCreatedAt = preservedCreatedAt
      ? toSdkTimestamp(preservedCreatedAt)
      : null;
    const keepCreatedAt = preservedCreatedAt !== null && sdkCreatedAt !== null;
    const restData: Record<string, unknown> = {
      ...(payload as Record<string, unknown>),
      ...(keepCreatedAt ? { createdAt: preservedCreatedAt } : {}),
    };
    const restTsFields = keepCreatedAt
      ? ['updatedAt']
      : ['createdAt', 'updatedAt'];

    try {
      await withSdkOrRest(
        () =>
          setDoc(ref, {
            ...payload,
            createdAt: keepCreatedAt ? sdkCreatedAt : serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
        (u) => restSetDoc(u, monthPath, restData, restTsFields)
      );
      legacyDocCreatedAt.delete(monthPath);
      existingMonthDocs.add(monthKey);
    } catch (err) {
      handleFirestoreError(
        err,
        wasUpdateAttempt ? OperationType.UPDATE : OperationType.CREATE,
        monthPath
      );
    }
  }

  const activeUser = auth.currentUser;
  if (activeUser && activeUser.uid === uid && actorRole !== 'kasir') {
    await saveSharedBelanjaMonthToFirestore(
      activeUser,
      actorRole,
      monthKey,
      sheets,
      existingSharedBelanjaDocs,
      uid
    );
  }
}

export async function saveConfigToFirestore(
  uid: string,
  configId: WorkspaceConfigId,
  data: Record<string, unknown>,
  existingConfigDocs: Set<string>
): Promise<void> {
  const cfgPath = `users/${uid}/configs/${configId}`;
  const ref = doc(db, 'users', uid, 'configs', configId);
  const cleanData = stripUndefinedDeep(data);

  if (await isSupabasePhaseActive(2)) {
    await callSupabaseDb('save_workspace_config', {
      configType: configId,
      payload: cleanData,
    });
    existingConfigDocs.add(configId);
    return;
  }

  let wasUpdateAttempt = false;

  if (existingConfigDocs.has(configId)) {
    wasUpdateAttempt = true;
    try {
      await withSdkOrRest(
        () =>
          updateDoc(ref, {
            data: cleanData,
            updatedAt: serverTimestamp(),
          }),
        (u) => restUpdateDoc(u, cfgPath, { data: cleanData }, ['updatedAt'])
      );
      return;
    } catch (err) {
      if (!isPermissionOrNotFoundError(err)) {
        handleFirestoreError(err, OperationType.UPDATE, cfgPath);
      }
      existingConfigDocs.delete(configId);
    }
  }

  const fullCfgPayload = {
    ownerId: uid,
    configType: configId,
    data: cleanData,
  };
  const preservedCreatedAt = await resolvePreservedCreatedAt(cfgPath, ref);
  const sdkCreatedAt = preservedCreatedAt
    ? toSdkTimestamp(preservedCreatedAt)
    : null;
  const keepCreatedAt = preservedCreatedAt !== null && sdkCreatedAt !== null;
  const restData: Record<string, unknown> = {
    ...fullCfgPayload,
    ...(keepCreatedAt ? { createdAt: preservedCreatedAt } : {}),
  };
  const restTsFields = keepCreatedAt
    ? ['updatedAt']
    : ['createdAt', 'updatedAt'];

  try {
    await withSdkOrRest(
      () =>
        setDoc(ref, {
          ...fullCfgPayload,
          createdAt: keepCreatedAt ? sdkCreatedAt : serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      (u) => restSetDoc(u, cfgPath, restData, restTsFields)
    );
    legacyDocCreatedAt.delete(cfgPath);
    existingConfigDocs.add(configId);
  } catch (err) {
    handleFirestoreError(
      err,
      wasUpdateAttempt ? OperationType.UPDATE : OperationType.CREATE,
      cfgPath
    );
  }
}

export async function loadOrSeedPimpinanPayrollStore(user: User): Promise<{
  store: PimpinanPayrollStore;
  existingDocs: Set<string>;
}> {
  if (await isSupabasePhaseActive(3)) {
    const rowsRaw = await callSupabaseDb<Array<Record<string, unknown>>>(
      'load_pimpinan_payroll',
      {},
      user
    );
    const store: PimpinanPayrollStore = {};
    const existingDocs = new Set<string>();
    for (const data of Array.isArray(rowsRaw) ? rowsRaw : []) {
      const mk = typeof data.month_key === 'string' ? data.month_key : '';
      if (!/^\d{4}-\d{2}$/.test(mk)) continue;
      existingDocs.add(mk);
      store[mk] = {
        monthKey: mk,
        employees: Array.isArray(data.employees)
          ? (data.employees as PimpinanPayrollMonthData['employees'])
          : [],
        slipMeta: (data.slip_meta as PimpinanPayrollMonthData['slipMeta']) ?? {
          cabang: 'CABANG BANDUNG',
          gajiBulanLabel: mk,
          tanggalCetak: 'Bandung, 1 Desember 2026',
          jabatanPenandatangan: 'Bendahara',
          namaPenandatangan: 'Aulia',
        },
        jurnalSettings:
          (data.jurnal_settings as PimpinanPayrollMonthData['jurnalSettings']) ?? {
            holdingJamkes: 50000,
            omsetLabel: 'Asumsi Omset',
            asumsiOmset: 0,
            rataRataHari: 30,
          },
        absensi: (data.absensi as PimpinanPayrollMonthData['absensi']) ?? {
          periodLabel: mk,
          daysInMonth: 30,
          startWeekdayIdx: 0,
          grid: {},
          lemburRows: [],
          izinSakitRows: [],
        },
      };
    }
    const seeded = createInitialPimpinanPayrollStore();
    for (const monthData of Object.values(seeded)) {
      if (!existingDocs.has(monthData.monthKey)) {
        await savePimpinanPayrollMonthToFirestore(user, monthData, existingDocs);
        store[monthData.monthKey] = monthData;
      }
    }
    return { store, existingDocs };
  }

  const path = 'pimpinan_payroll';
  let docsList: Array<{ id: string; data: () => Record<string, unknown> }>;
  try {
    docsList = await withSdkOrRest(
      async () => {
        const q = query(collection(db, path), limit(36));
        const snap = await getDocs(q);
        return snap.docs.map((d) => ({
          id: d.id,
          data: () => d.data() as Record<string, unknown>,
        }));
      },
      (u) => restListCollection(u, '', path, 36),
      user,
      true
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }

  const store: PimpinanPayrollStore = {};
  const existingDocs = new Set<string>();

  for (const d of docsList) {
    const data = d.data();
    const mk =
      typeof data.monthKey === 'string' ? data.monthKey : d.id;
    if (!/^\d{4}-\d{2}$/.test(mk)) continue;
    existingDocs.add(mk);
    store[mk] = {
      monthKey: mk,
      employees: Array.isArray(data.employees)
        ? (data.employees as PimpinanPayrollMonthData['employees'])
        : [],
      slipMeta: (data.slipMeta as PimpinanPayrollMonthData['slipMeta']) ?? {
        cabang: 'CABANG BANDUNG',
        gajiBulanLabel: mk,
        tanggalCetak: 'Bandung, 1 Desember 2026',
        jabatanPenandatangan: 'Bendahara',
        namaPenandatangan: 'Aulia',
      },
      jurnalSettings:
        (data.jurnalSettings as PimpinanPayrollMonthData['jurnalSettings']) ?? {
          holdingJamkes: 50000,
          omsetLabel: 'Asumsi Omset',
          asumsiOmset: 0,
          rataRataHari: 30,
        },
      absensi: (data.absensi as PimpinanPayrollMonthData['absensi']) ?? {
        periodLabel: mk,
        daysInMonth: 30,
        startWeekdayIdx: 0,
        grid: {},
        lemburRows: [],
        izinSakitRows: [],
      },
    };
  }

  const seeded = createInitialPimpinanPayrollStore();
  for (const monthData of Object.values(seeded)) {
    if (!existingDocs.has(monthData.monthKey)) {
      await savePimpinanPayrollMonthToFirestore(user, monthData, existingDocs);
      store[monthData.monthKey] = monthData;
    }
  }

  for (const mk of Object.keys(store)) {
    const upgraded = autoApplyBmKlrToMonth(store[mk], true);
    if (upgraded.changed) {
      store[mk] = upgraded.data;
      await savePimpinanPayrollMonthToFirestore(
        user,
        upgraded.data,
        existingDocs
      );
    }
  }

  return { store, existingDocs };
}

export async function savePimpinanPayrollMonthToFirestore(
  user: User,
  monthData: PimpinanPayrollMonthData,
  existingDocs: Set<string>
): Promise<void> {
  if (!/^\d{4}-\d{2}$/.test(monthData.monthKey)) return;
  if (await isSupabasePhaseActive(3)) {
    const clean = stripUndefinedDeep({
      monthKey: monthData.monthKey,
      employees: monthData.employees.slice(0, 100),
      slipMeta: monthData.slipMeta,
      jurnalSettings: monthData.jurnalSettings,
      absensi: monthData.absensi,
    });
    await callSupabaseDb('save_pimpinan_payroll', clean, user);
    existingDocs.add(monthData.monthKey);
    return;
  }
  const docPath = `pimpinan_payroll/${monthData.monthKey}`;
  const ref = doc(db, 'pimpinan_payroll', monthData.monthKey);
  const safeEmail = (user.email || '').trim().toLowerCase().slice(0, 254);

  const basePayload = stripUndefinedDeep({
    monthKey: monthData.monthKey,
    updatedByUid: user.uid,
    updatedByEmail: safeEmail,
    employees: monthData.employees.slice(0, 100),
    slipMeta: monthData.slipMeta,
    jurnalSettings: monthData.jurnalSettings,
    absensi: monthData.absensi,
  });

  if (existingDocs.has(monthData.monthKey)) {
    const updatePayload = {
      updatedByUid: basePayload.updatedByUid,
      updatedByEmail: basePayload.updatedByEmail,
      employees: basePayload.employees,
      slipMeta: basePayload.slipMeta,
      jurnalSettings: basePayload.jurnalSettings,
      absensi: basePayload.absensi,
    };
    try {
      await withSdkOrRest(
        () =>
          updateDoc(ref, {
            ...updatePayload,
            updatedAt: serverTimestamp(),
          }),
        (u) => restUpdateDoc(u, docPath, updatePayload, ['updatedAt']),
        user
      );
      return;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, docPath);
    }
  }

  try {
    await withSdkOrRest(
      () =>
        setDoc(ref, {
          ...basePayload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      (u) =>
        restSetDoc(u, docPath, basePayload as Record<string, unknown>, [
          'createdAt',
          'updatedAt',
        ]),
      user
    );
    existingDocs.add(monthData.monthKey);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, docPath);
  }
}

export const DEFAULT_RFID_SHIFT_CUTOFF: PimpinanRfidShiftCutoff = {
  pagiStartHour: 5,
  pagiCutoff: '08:10',
  siangStartHour: 11,
  siangCutoff: '12:10',
  malamStartHour: 13,
  malamCutoff: '14:10',
  malamEndHour: 22,
  pulangMinGapMinutes: 90,
};

function normalizeRfidShiftName(raw: unknown): RfidShiftName {
  if (raw === 'Pagi' || raw === 'Siang' || raw === 'Malam' || raw === 'Non') {
    return raw;
  }
  return 'Non';
}

function normalizeRfidTapType(raw: unknown): RfidTapType {
  return raw === 'PULANG' ? 'PULANG' : 'MASUK';
}

function normalizeRfidTapStatus(raw: unknown): RfidTapStatus {
  if (
    raw === 'ONTIME' ||
    raw === 'TERLAMBAT' ||
    raw === 'VIP' ||
    raw === 'PULANG'
  ) {
    return raw;
  }
  return 'ONTIME';
}

export async function sha256HexClient(plainText: string): Promise<string> {
  const data = new TextEncoder().encode(plainText);
  const hashBuf = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function loadPimpinanRfidLogsByMonth(
  user: User,
  monthKey: string
): Promise<PimpinanRfidLog[]> {
  if (await isSupabasePhaseActive(3)) {
    const rowsRaw = await callSupabaseDb<Array<Record<string, unknown>>>(
      'load_rfid_logs',
      { monthKey },
      user
    );
    return (Array.isArray(rowsRaw) ? rowsRaw : []).map((d) => ({
      id: typeof d.id === 'string' ? d.id : '',
      uid: typeof d.uid === 'string' ? d.uid : '',
      nama: typeof d.nama === 'string' ? d.nama : '-',
      bagian: typeof d.bagian === 'string' ? d.bagian : '',
      keterangan: typeof d.keterangan === 'string' ? d.keterangan : '',
      jk: typeof d.jk === 'string' ? d.jk : '',
      dateISO: typeof d.date_iso === 'string' ? d.date_iso : '',
      monthKey: typeof d.month_key === 'string' ? d.month_key : monthKey,
      timeWIB: typeof d.time_wib === 'string' ? d.time_wib : '00:00:00',
      timestampMs: typeof d.timestamp_ms === 'number' ? d.timestamp_ms : Number(d.timestamp_ms || 0),
      shift: normalizeRfidShiftName(d.shift),
      tapType: normalizeRfidTapType(d.tap_type),
      status: normalizeRfidTapStatus(d.status),
      lateMinutes: typeof d.late_minutes === 'number' ? d.late_minutes : 0,
      isVip: Boolean(d.is_vip),
      employeeId: typeof d.employee_id === 'string' && d.employee_id ? d.employee_id : undefined,
      source: typeof d.source === 'string' && d.source ? d.source : 'esp8266_rfid',
    }));
  }

  const path = 'pimpinan_rfid_logs';
  let docsList: Array<{ id: string; data: () => Record<string, unknown> }>;
  try {
    docsList = await withSdkOrRest(
      async () => {
        const q = query(
          collection(db, path),
          where('monthKey', '==', monthKey),
          limit(500)
        );
        const snap = await getDocs(q);
        return snap.docs.map((d) => ({
          id: d.id,
          data: () => d.data() as Record<string, unknown>,
        }));
      },
      (u) =>
        restListCollection(u, '', path, 500, {
          fieldPath: 'monthKey',
          stringValue: monthKey,
        }),
      user,
      true
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }

  const logs: PimpinanRfidLog[] = docsList.map((d) => {
    const data = d.data();
    return {
      id: typeof data.id === 'string' && data.id ? data.id : d.id,
      uid: typeof data.uid === 'string' ? data.uid : '',
      nama: typeof data.nama === 'string' ? data.nama : '-',
      bagian: typeof data.bagian === 'string' ? data.bagian : '',
      keterangan: typeof data.keterangan === 'string' ? data.keterangan : '',
      jk: typeof data.jk === 'string' ? data.jk : '',
      dateISO: typeof data.dateISO === 'string' ? data.dateISO : '',
      monthKey: typeof data.monthKey === 'string' ? data.monthKey : monthKey,
      timeWIB: typeof data.timeWIB === 'string' ? data.timeWIB : '00:00:00',
      timestampMs:
        typeof data.timestampMs === 'number' ? data.timestampMs : 0,
      shift: normalizeRfidShiftName(data.shift),
      tapType: normalizeRfidTapType(data.tapType),
      status: normalizeRfidTapStatus(data.status),
      lateMinutes:
        typeof data.lateMinutes === 'number' ? data.lateMinutes : 0,
      isVip: Boolean(data.isVip),
      employeeId:
        typeof data.employeeId === 'string' && data.employeeId
          ? data.employeeId
          : undefined,
      source:
        typeof data.source === 'string' && data.source
          ? data.source
          : 'esp8266_rfid',
    };
  });

  logs.sort((a, b) => b.timestampMs - a.timestampMs);
  return logs;
}

export async function loadPimpinanRfidCards(
  user: User
): Promise<PimpinanRfidCard[]> {
  if (await isSupabasePhaseActive(3)) {
    const rowsRaw = await callSupabaseDb<Array<Record<string, unknown>>>(
      'load_rfid_cards',
      {},
      user
    );
    return (Array.isArray(rowsRaw) ? rowsRaw : []).map((d) => {
      const rawShift = d.shift_override;
      const shiftOverride: PimpinanRfidCard['shiftOverride'] =
        rawShift === 'Pagi' || rawShift === 'Siang' || rawShift === 'Malam'
          ? rawShift
          : 'AUTO';
      return {
        uid: typeof d.uid === 'string' ? d.uid : '',
        nama: typeof d.nama === 'string' ? d.nama : '-',
        bagian: typeof d.bagian === 'string' ? d.bagian : '',
        keterangan: typeof d.keterangan === 'string' ? d.keterangan : '',
        jk: typeof d.jk === 'string' ? d.jk : '',
        isVip: Boolean(d.is_vip),
        active: d.active !== false,
        shiftOverride,
        employeeId: typeof d.employee_id === 'string' && d.employee_id ? d.employee_id : undefined,
        lastTapDateISO: typeof d.last_tap_date_iso === 'string' ? d.last_tap_date_iso : undefined,
        lastTapTimeWIB: typeof d.last_tap_time_wib === 'string' ? d.last_tap_time_wib : undefined,
        lastTapStatus: typeof d.last_tap_status === 'string' ? normalizeRfidTapStatus(d.last_tap_status) : undefined,
        totalTaps: typeof d.total_taps === 'number' ? d.total_taps : 0,
      };
    });
  }

  const path = 'pimpinan_rfid_cards';
  let docsList: Array<{ id: string; data: () => Record<string, unknown> }>;
  try {
    docsList = await withSdkOrRest(
      async () => {
        const q = query(collection(db, path), limit(250));
        const snap = await getDocs(q);
        return snap.docs.map((d) => ({
          id: d.id,
          data: () => d.data() as Record<string, unknown>,
        }));
      },
      (u) => restListCollection(u, '', path, 250),
      user,
      true
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }

  const cards: PimpinanRfidCard[] = docsList.map((d) => {
    const data = d.data();
    const rawShift = data.shiftOverride;
    const shiftOverride: PimpinanRfidCard['shiftOverride'] =
      rawShift === 'Pagi' || rawShift === 'Siang' || rawShift === 'Malam'
        ? rawShift
        : 'AUTO';
    return {
      uid: typeof data.uid === 'string' && data.uid ? data.uid : d.id,
      nama: typeof data.nama === 'string' ? data.nama : '-',
      bagian: typeof data.bagian === 'string' ? data.bagian : '',
      keterangan: typeof data.keterangan === 'string' ? data.keterangan : '',
      jk: typeof data.jk === 'string' ? data.jk : '',
      isVip: Boolean(data.isVip),
      active: data.active !== false,
      shiftOverride,
      employeeId:
        typeof data.employeeId === 'string' && data.employeeId
          ? data.employeeId
          : undefined,
      lastTapDateISO:
        typeof data.lastTapDateISO === 'string'
          ? data.lastTapDateISO
          : undefined,
      lastTapTimeWIB:
        typeof data.lastTapTimeWIB === 'string'
          ? data.lastTapTimeWIB
          : undefined,
      lastTapStatus:
        typeof data.lastTapStatus === 'string'
          ? normalizeRfidTapStatus(data.lastTapStatus)
          : undefined,
      totalTaps: typeof data.totalTaps === 'number' ? data.totalTaps : 0,
    };
  });

  cards.sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
  return cards;
}

export async function loadPimpinanRfidConfig(user: User): Promise<{
  config: PimpinanRfidConfig;
  exists: boolean;
}> {
  if (await isSupabasePhaseActive(3)) {
    const row = await callSupabaseDb<Record<string, unknown> | null>(
      'load_rfid_config',
      {},
      user
    );
    if (!row) {
      return {
        exists: false,
        config: {
          id: 'settings',
          shiftConfig: { ...DEFAULT_RFID_SHIFT_CUTOFF },
          deviceKeys: [],
          fonnteConfig: { enabled: true, target: '', token: '' },
          updatedByUid: user.uid,
          updatedByEmail: (user.email || '').toLowerCase(),
        },
      };
    }
    const rawShift = (row.shift_config ?? {}) as Partial<PimpinanRfidShiftCutoff>;
    const rawKeys = Array.isArray(row.device_keys)
      ? (row.device_keys as PimpinanRfidDeviceKeyEntry[])
      : [];
    const rawFonnte = (row.fonnte_config ?? {}) as {
      enabled?: unknown;
      target?: unknown;
      token?: unknown;
    };
    return {
      exists: true,
      config: {
        id: 'settings',
        shiftConfig: {
          ...DEFAULT_RFID_SHIFT_CUTOFF,
          ...rawShift,
        },
        deviceKeys: rawKeys.filter(
          (k) => Boolean(k) && typeof k.id === 'string' && typeof k.keyHash === 'string' && k.keyHash.length === 64
        ),
        fonnteConfig: {
          enabled: typeof rawFonnte.enabled === 'boolean' ? rawFonnte.enabled : true,
          target: typeof rawFonnte.target === 'string' ? rawFonnte.target : '',
          token: typeof rawFonnte.token === 'string' ? rawFonnte.token : '',
        },
        updatedByUid: typeof row.updated_by_uid === 'string' ? row.updated_by_uid : user.uid,
        updatedByEmail: typeof row.updated_by_email === 'string' ? row.updated_by_email : (user.email || '').toLowerCase(),
      },
    };
  }

  const path = 'pimpinan_rfid_config/settings';
  const ref = doc(db, 'pimpinan_rfid_config', 'settings');
  let snap: RestDocSnapshot;
  try {
    snap = await withSdkOrRest(
      () => sdkGetDocSnapshot(ref),
      (u) => restGetDoc(u, path),
      user,
      true
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }

  if (!snap.exists()) {
    return {
      exists: false,
      config: {
        id: 'settings',
        shiftConfig: { ...DEFAULT_RFID_SHIFT_CUTOFF },
        deviceKeys: [],
        fonnteConfig: { enabled: true, target: '', token: '' },
        updatedByUid: user.uid,
        updatedByEmail: (user.email || '').toLowerCase(),
      },
    };
  }

  const data = snap.data();
  const rawShift = (data.shiftConfig ?? {}) as Partial<PimpinanRfidShiftCutoff>;
  const rawKeys = Array.isArray(data.deviceKeys)
    ? (data.deviceKeys as PimpinanRfidDeviceKeyEntry[])
    : [];
  const rawFonnte = (data.fonnteConfig ?? {}) as {
    enabled?: unknown;
    target?: unknown;
    token?: unknown;
  };

  return {
    exists: true,
    config: {
      id: 'settings',
      shiftConfig: {
        pagiStartHour:
          typeof rawShift.pagiStartHour === 'number'
            ? rawShift.pagiStartHour
            : DEFAULT_RFID_SHIFT_CUTOFF.pagiStartHour,
        pagiCutoff:
          typeof rawShift.pagiCutoff === 'string'
            ? rawShift.pagiCutoff
            : DEFAULT_RFID_SHIFT_CUTOFF.pagiCutoff,
        siangStartHour:
          typeof rawShift.siangStartHour === 'number'
            ? rawShift.siangStartHour
            : DEFAULT_RFID_SHIFT_CUTOFF.siangStartHour,
        siangCutoff:
          typeof rawShift.siangCutoff === 'string'
            ? rawShift.siangCutoff
            : DEFAULT_RFID_SHIFT_CUTOFF.siangCutoff,
        malamStartHour:
          typeof rawShift.malamStartHour === 'number'
            ? rawShift.malamStartHour
            : DEFAULT_RFID_SHIFT_CUTOFF.malamStartHour,
        malamCutoff:
          typeof rawShift.malamCutoff === 'string'
            ? rawShift.malamCutoff
            : DEFAULT_RFID_SHIFT_CUTOFF.malamCutoff,
        malamEndHour:
          typeof rawShift.malamEndHour === 'number'
            ? rawShift.malamEndHour
            : DEFAULT_RFID_SHIFT_CUTOFF.malamEndHour,
        pulangMinGapMinutes:
          typeof rawShift.pulangMinGapMinutes === 'number'
            ? rawShift.pulangMinGapMinutes
            : DEFAULT_RFID_SHIFT_CUTOFF.pulangMinGapMinutes,
      },
      deviceKeys: rawKeys.filter(
        (k) =>
          Boolean(k) &&
          typeof k.id === 'string' &&
          typeof k.keyHash === 'string' &&
          k.keyHash.length === 64
      ),
      fonnteConfig: {
        enabled:
          typeof rawFonnte.enabled === 'boolean' ? rawFonnte.enabled : true,
        target: typeof rawFonnte.target === 'string' ? rawFonnte.target : '',
        token: typeof rawFonnte.token === 'string' ? rawFonnte.token : '',
      },
      updatedByUid:
        typeof data.updatedByUid === 'string' ? data.updatedByUid : user.uid,
      updatedByEmail:
        typeof data.updatedByEmail === 'string'
          ? data.updatedByEmail
          : (user.email || '').toLowerCase(),
    },
  };
}

export async function savePimpinanRfidConfigToFirestore(
  user: User,
  config: PimpinanRfidConfig,
  existsHint: boolean
): Promise<void> {
  const path = 'pimpinan_rfid_config/settings';
  const ref = doc(db, 'pimpinan_rfid_config', 'settings');
  const safeEmail = (user.email || '').trim().toLowerCase().slice(0, 254);
  const cleanDeviceKeys = config.deviceKeys.slice(0, 20).map((k) => ({
    id: k.id.slice(0, 64),
    label: k.label.slice(0, 80),
    keyHash: k.keyHash.slice(0, 64),
    last4: k.last4.slice(0, 8),
    active: Boolean(k.active),
    createdAtISO: k.createdAtISO.slice(0, 40),
  }));

  const cleanFonnteTarget = (config.fonnteConfig?.target || '')
    .trim()
    .replace(/[^0-9a-zA-Z@.,_+\-]/g, '')
    .slice(0, 120);
  const cleanFonnteToken = (config.fonnteConfig?.token || '').trim().slice(0, 256);

  const updatePayload = stripUndefinedDeep({
    shiftConfig: config.shiftConfig,
    deviceKeys: cleanDeviceKeys,
    fonnteConfig: {
      enabled: config.fonnteConfig?.enabled !== false,
      target: cleanFonnteTarget,
      ...(cleanFonnteToken ? { token: cleanFonnteToken } : {}),
    },
    updatedByUid: user.uid,
    updatedByEmail: safeEmail,
  });

  if (await isSupabasePhaseActive(3)) {
    await callSupabaseDb(
      'save_rfid_config',
      {
        shiftConfig: config.shiftConfig,
        deviceKeys: cleanDeviceKeys,
        fonnteConfig: updatePayload.fonnteConfig,
      },
      user
    );
    return;
  }

  let docExists = existsHint;
  if (!docExists) {
    try {
      const snap = await withSdkOrRest(
        () => sdkGetDocSnapshot(ref),
        (u) => restGetDoc(u, path),
        user,
        true
      );
      docExists = snap.exists();
    } catch {
      docExists = false;
    }
  }

  if (docExists) {
    try {
      await withSdkOrRest(
        () =>
          updateDoc(ref, {
            ...updatePayload,
            updatedAt: serverTimestamp(),
          }),
        (u) => restUpdateDoc(u, path, updatePayload, ['updatedAt']),
        user
      );
      return;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  }

  const createPayload = stripUndefinedDeep({
    id: 'settings',
    ...updatePayload,
  });
  try {
    await withSdkOrRest(
      () =>
        setDoc(ref, {
          ...createPayload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      (u) =>
        restSetDoc(u, path, createPayload as Record<string, unknown>, [
          'createdAt',
          'updatedAt',
        ]),
      user
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function upsertPimpinanRfidCardToFirestore(
  user: User,
  card: PimpinanRfidCard
): Promise<PimpinanRfidCard> {
  const cleanUid = card.uid.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 64);
  if (!cleanUid) {
    throw new Error('UID kartu RFID tidak valid.');
  }
  const path = `pimpinan_rfid_cards/${cleanUid}`;
  const ref = doc(db, 'pimpinan_rfid_cards', cleanUid);

  let existingSnap: RestDocSnapshot | null = null;
  try {
    existingSnap = await withSdkOrRest(
      () => sdkGetDocSnapshot(ref),
      (u) => restGetDoc(u, path),
      user,
      true
    );
  } catch {
    existingSnap = null;
  }

  const cleanCard: PimpinanRfidCard = {
    uid: cleanUid,
    nama: card.nama.trim().slice(0, 120) || cleanUid,
    bagian: card.bagian.trim().slice(0, 80),
    keterangan: card.keterangan.trim().slice(0, 120),
    jk: card.jk.trim().slice(0, 20),
    isVip: Boolean(card.isVip),
    active: card.active !== false,
    shiftOverride: card.shiftOverride || 'AUTO',
    employeeId: card.employeeId?.trim().slice(0, 64) || undefined,
    totalTaps: typeof card.totalTaps === 'number' ? card.totalTaps : 0,
    lastTapDateISO: card.lastTapDateISO,
    lastTapTimeWIB: card.lastTapTimeWIB,
    lastTapStatus: card.lastTapStatus,
  };

  if (await isSupabasePhaseActive(3)) {
    await callSupabaseDb('upsert_rfid_card', cleanCard as unknown as Record<string, unknown>, user);
    return cleanCard;
  }

  if (existingSnap?.exists()) {
    const updatePayload = stripUndefinedDeep({
      nama: cleanCard.nama,
      bagian: cleanCard.bagian,
      keterangan: cleanCard.keterangan,
      jk: cleanCard.jk,
      isVip: cleanCard.isVip,
      active: cleanCard.active,
      shiftOverride: cleanCard.shiftOverride,
      employeeId: cleanCard.employeeId ?? null,
      totalTaps: cleanCard.totalTaps,
    });
    try {
      await withSdkOrRest(
        () =>
          updateDoc(ref, {
            ...updatePayload,
            updatedAt: serverTimestamp(),
          }),
        (u) => restUpdateDoc(u, path, updatePayload, ['updatedAt']),
        user
      );
      return cleanCard;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  }

  const createPayload = stripUndefinedDeep({
    uid: cleanCard.uid,
    nama: cleanCard.nama,
    bagian: cleanCard.bagian,
    keterangan: cleanCard.keterangan,
    jk: cleanCard.jk,
    isVip: cleanCard.isVip,
    active: cleanCard.active,
    shiftOverride: cleanCard.shiftOverride,
    ...(cleanCard.employeeId ? { employeeId: cleanCard.employeeId } : {}),
    totalTaps: cleanCard.totalTaps,
  });

  try {
    await withSdkOrRest(
      () =>
        setDoc(ref, {
          ...createPayload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      (u) =>
        restSetDoc(u, path, createPayload as Record<string, unknown>, [
          'createdAt',
          'updatedAt',
        ]),
      user
    );
    return cleanCard;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deletePimpinanRfidCardFromFirestore(
  user: User,
  uid: string
): Promise<void> {
  if (await isSupabasePhaseActive(3)) {
    await callSupabaseDb('delete_rfid_card', { uid }, user);
    return;
  }
  const path = `pimpinan_rfid_cards/${uid}`;
  try {
    await withSdkOrRest(
      () => deleteDoc(doc(db, 'pimpinan_rfid_cards', uid)),
      (u) => restDeleteDoc(u, path),
      user
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function deletePimpinanRfidLogFromFirestore(
  user: User,
  logId: string
): Promise<void> {
  if (await isSupabasePhaseActive(3)) {
    await callSupabaseDb('delete_rfid_log', { logId }, user);
    return;
  }
  const path = `pimpinan_rfid_logs/${logId}`;
  try {
    await withSdkOrRest(
      () => deleteDoc(doc(db, 'pimpinan_rfid_logs', logId)),
      (u) => restDeleteDoc(u, path),
      user
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

function getJakartaClockPartsClient(nowMs: number): {
  dateISO: string;
  monthKey: string;
  timeWIB: string;
  hour: number;
  minute: number;
} {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const parts = formatter.formatToParts(new Date(nowMs));
  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }
  const year = map.year || '2026';
  const month = map.month || '01';
  const day = map.day || '01';
  const rawHour = Number(map.hour ?? '0');
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number(map.minute ?? '0');
  const second = Number(map.second ?? '0');
  return {
    dateISO: `${year}-${month}-${day}`,
    monthKey: `${year}-${month}`,
    timeWIB: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:${String(second).padStart(2, '0')}`,
    hour,
    minute,
  };
}

function parseCutoffMinutesClient(hhmm: string, fallbackMinutes: number): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return fallbackMinutes;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (!Number.isFinite(h) || !Number.isFinite(min) || h < 0 || h > 23 || min < 0 || min > 59) {
    return fallbackMinutes;
  }
  return h * 60 + min;
}

export async function recordPimpinanRfidTapClient(
  user: User,
  params: {
    uid: string;
    nama: string;
    bagian?: string;
    keterangan?: string;
    jk?: string;
    shiftConfig: PimpinanRfidShiftCutoff;
  }
): Promise<PimpinanRfidLog> {
  const cleanUid = params.uid
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 64);
  if (!cleanUid) {
    throw new Error('UID kartu RFID wajib diisi.');
  }
  const cleanNama = params.nama.trim().slice(0, 120);
  if (!cleanNama) {
    throw new Error('Nama karyawan wajib diisi.');
  }

  const cleanBagian = (params.bagian || '').trim().slice(0, 80);
  const cleanKet = (params.keterangan || '').trim().slice(0, 120);
  const cleanJk = (params.jk || '').trim().slice(0, 20);
  const shiftConfig = params.shiftConfig;

  const nowMs = Date.now();
  const { dateISO, monthKey, timeWIB, hour, minute } = getJakartaClockPartsClient(nowMs);
  const currentMinOfDay = hour * 60 + minute;

  const cardPath = `pimpinan_rfid_cards/${cleanUid}`;
  const cardRef = doc(db, 'pimpinan_rfid_cards', cleanUid);
  let cardSnap: RestDocSnapshot | null = null;
  try {
    cardSnap = await withSdkOrRest(
      () => sdkGetDocSnapshot(cardRef),
      (u) => restGetDoc(u, cardPath),
      user,
      true
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, cardPath);
  }

  const cardData = cardSnap?.exists() ? cardSnap.data() : undefined;
  if (cardData && cardData.active === false) {
    throw new Error('Kartu RFID sedang dinonaktifkan oleh Pimpinan.');
  }

  const resolvedNama =
    typeof cardData?.nama === 'string' && cardData.nama.trim().length > 0
      ? cardData.nama.trim().slice(0, 120)
      : cleanNama;
  const resolvedBagian =
    typeof cardData?.bagian === 'string' && cardData.bagian.trim().length > 0
      ? cardData.bagian.trim().slice(0, 80)
      : cleanBagian;
  const resolvedKeterangan =
    typeof cardData?.keterangan === 'string' && cardData.keterangan.trim().length > 0
      ? cardData.keterangan.trim().slice(0, 120)
      : cleanKet;
  const resolvedJk =
    typeof cardData?.jk === 'string' && cardData.jk.trim().length > 0
      ? cardData.jk.trim().slice(0, 20)
      : cleanJk;
  const resolvedEmployeeId =
    typeof cardData?.employeeId === 'string' && cardData.employeeId.trim().length > 0
      ? cardData.employeeId.trim().slice(0, 64)
      : undefined;

  const isVip =
    Boolean(cardData?.isVip) ||
    resolvedKeterangan.toUpperCase().includes('VIP');

  const logsPath = 'pimpinan_rfid_logs';
  let todayDocs: Array<{ id: string; data: () => Record<string, unknown> }> = [];
  try {
    todayDocs = await withSdkOrRest(
      async () => {
        const q = query(
          collection(db, logsPath),
          where('dateISO', '==', dateISO),
          limit(500)
        );
        const snap = await getDocs(q);
        return snap.docs.map((d) => ({
          id: d.id,
          data: () => d.data() as Record<string, unknown>,
        }));
      },
      (u) =>
        restListCollection(u, '', logsPath, 500, {
          fieldPath: 'dateISO',
          stringValue: dateISO,
        }),
      user,
      true
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, logsPath);
  }

  const sameCardTapsToday = todayDocs
    .map((d) => d.data())
    .filter((d) => d.uid === cleanUid && typeof d.timestampMs === 'number')
    .sort((a, b) => (a.timestampMs as number) - (b.timestampMs as number));

  let tapType: RfidTapType = 'MASUK';
  if (sameCardTapsToday.length > 0) {
    const firstTapMs = sameCardTapsToday[0].timestampMs as number;
    const gapMinutes = (nowMs - firstTapMs) / 60000;
    if (gapMinutes >= shiftConfig.pulangMinGapMinutes) {
      tapType = 'PULANG';
    }
  }

  let shift: RfidShiftName = 'Non';
  const shiftOverride = cardData?.shiftOverride;
  if (
    shiftOverride === 'Pagi' ||
    shiftOverride === 'Siang' ||
    shiftOverride === 'Malam'
  ) {
    shift = shiftOverride;
  } else if (hour >= shiftConfig.pagiStartHour && hour < shiftConfig.siangStartHour) {
    shift = 'Pagi';
  } else if (hour >= shiftConfig.siangStartHour && hour < shiftConfig.malamStartHour) {
    shift = 'Siang';
  } else if (hour >= shiftConfig.malamStartHour && hour <= shiftConfig.malamEndHour) {
    shift = 'Malam';
  }

  let status: RfidTapStatus = 'ONTIME';
  let lateMinutes = 0;

  if (tapType === 'PULANG') {
    status = 'PULANG';
  } else if (isVip) {
    status = 'VIP';
  } else if (shift === 'Pagi') {
    const cutoff = parseCutoffMinutesClient(shiftConfig.pagiCutoff, 8 * 60 + 10);
    if (currentMinOfDay > cutoff) {
      status = 'TERLAMBAT';
      lateMinutes = currentMinOfDay - cutoff;
    }
  } else if (shift === 'Siang') {
    const cutoff = parseCutoffMinutesClient(shiftConfig.siangCutoff, 12 * 60 + 10);
    if (currentMinOfDay > cutoff) {
      status = 'TERLAMBAT';
      lateMinutes = currentMinOfDay - cutoff;
    }
  } else if (shift === 'Malam') {
    const cutoff = parseCutoffMinutesClient(shiftConfig.malamCutoff, 14 * 60 + 10);
    if (currentMinOfDay > cutoff) {
      status = 'TERLAMBAT';
      lateMinutes = currentMinOfDay - cutoff;
    }
  }

  const logId = `${dateISO}_${cleanUid}_${nowMs}`;
  const logEntry: PimpinanRfidLog = {
    id: logId,
    uid: cleanUid,
    nama: resolvedNama,
    bagian: resolvedBagian,
    keterangan: resolvedKeterangan,
    jk: resolvedJk,
    dateISO,
    monthKey,
    timeWIB,
    timestampMs: nowMs,
    shift,
    tapType,
    status,
    lateMinutes,
    isVip,
    ...(resolvedEmployeeId ? { employeeId: resolvedEmployeeId } : {}),
    source: 'pimpinan_web',
  };

  const logDocPath = `pimpinan_rfid_logs/${logId}`;
  const logPayload = stripUndefinedDeep({ ...logEntry });
  try {
    await withSdkOrRest(
      () =>
        setDoc(doc(db, 'pimpinan_rfid_logs', logId), {
          ...logPayload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      (u) =>
        restSetDoc(u, logDocPath, logPayload as Record<string, unknown>, [
          'createdAt',
          'updatedAt',
        ]),
      user
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, logDocPath);
  }

  if (cardSnap?.exists()) {
    const prevTaps =
      typeof cardData?.totalTaps === 'number' ? cardData.totalTaps : 0;
    const cardUpdatePayload = stripUndefinedDeep({
      lastTapDateISO: dateISO,
      lastTapTimeWIB: timeWIB,
      lastTapStatus: status,
      totalTaps: prevTaps + 1,
    });
    try {
      await withSdkOrRest(
        () =>
          updateDoc(cardRef, {
            ...cardUpdatePayload,
            updatedAt: serverTimestamp(),
          }),
        (u) => restUpdateDoc(u, cardPath, cardUpdatePayload, ['updatedAt']),
        user
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, cardPath);
    }
  } else {
    const cardCreatePayload = stripUndefinedDeep({
      uid: cleanUid,
      nama: resolvedNama,
      bagian: resolvedBagian,
      keterangan: resolvedKeterangan,
      jk: resolvedJk,
      isVip,
      active: true,
      shiftOverride: 'AUTO',
      lastTapDateISO: dateISO,
      lastTapTimeWIB: timeWIB,
      lastTapStatus: status,
      totalTaps: 1,
    });
    try {
      await withSdkOrRest(
        () =>
          setDoc(cardRef, {
            ...cardCreatePayload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
        (u) =>
          restSetDoc(u, cardPath, cardCreatePayload as Record<string, unknown>, [
            'createdAt',
            'updatedAt',
          ]),
        user
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, cardPath);
    }
  }

  return logEntry;
}

const existingPeralatanDocsCache = new Set<string>();
const existingKebersihanDocsCache = new Set<string>();

function sanitizePeralatanMonthDoc(
  monthKey: string,
  raw: Record<string, unknown>
): MonitoringPeralatanMonthData {
  const dailyOut: MonitoringPeralatanMonthData['daily'] = {};
  const rawDaily =
    raw.daily && typeof raw.daily === 'object'
      ? (raw.daily as Record<string, unknown>)
      : {};
  for (const [dayKey, val] of Object.entries(rawDaily)) {
    if (!/^\d{1,2}$/.test(dayKey) || !val || typeof val !== 'object') continue;
    const entry = val as Record<string, unknown>;
    const cleanShift = (src: unknown): Record<string, number | null> => {
      const out: Record<string, number | null> = {};
      if (src && typeof src === 'object') {
        for (const [itemId, n] of Object.entries(src as Record<string, unknown>)) {
          if (n === null || n === undefined || n === '') continue;
          const num = Number(n);
          if (Number.isFinite(num) && num >= 0) {
            out[itemId] = Math.round(num);
          }
        }
      }
      return out;
    };
    dailyOut[dayKey] = {
      shift1: cleanShift(entry.shift1),
      shift2: cleanShift(entry.shift2),
      ...(typeof entry.petugas1 === 'string' && entry.petugas1.trim()
        ? { petugas1: entry.petugas1.trim().slice(0, 80) }
        : {}),
      ...(typeof entry.petugas2 === 'string' && entry.petugas2.trim()
        ? { petugas2: entry.petugas2.trim().slice(0, 80) }
        : {}),
      ...(typeof entry.note1 === 'string' && entry.note1.trim()
        ? { note1: entry.note1.trim().slice(0, 200) }
        : {}),
      ...(typeof entry.note2 === 'string' && entry.note2.trim()
        ? { note2: entry.note2.trim().slice(0, 200) }
        : {}),
      ...(typeof entry.updatedAt === 'string' ? { updatedAt: entry.updatedAt } : {}),
    };
  }

  const monthlyOut: MonitoringPeralatanMonthData['monthly'] = {};
  const rawMonthly =
    raw.monthly && typeof raw.monthly === 'object'
      ? (raw.monthly as Record<string, unknown>)
      : {};
  for (const [itemId, val] of Object.entries(rawMonthly)) {
    if (!val || typeof val !== 'object') continue;
    const row = val as Record<string, unknown>;
    const sa =
      row.stokAwal !== null && row.stokAwal !== undefined && Number.isFinite(Number(row.stokAwal))
        ? Math.max(0, Math.round(Number(row.stokAwal)))
        : null;
    const sk =
      row.stokAkhir !== null && row.stokAkhir !== undefined && Number.isFinite(Number(row.stokAkhir))
        ? Math.max(0, Math.round(Number(row.stokAkhir)))
        : null;
    const ket = typeof row.keterangan === 'string' ? row.keterangan.slice(0, 240) : '';
    monthlyOut[itemId] = { stokAwal: sa, stokAkhir: sk, keterangan: ket };
  }

  return {
    monthKey,
    daily: dailyOut,
    monthly: monthlyOut,
  };
}

function sanitizeKebersihanMonthDoc(
  monthKey: string,
  raw: Record<string, unknown>
): MonitoringKebersihanMonthData {
  const areasOut: MonitoringKebersihanMonthData['areas'] = {};
  const rawAreas =
    raw.areas && typeof raw.areas === 'object'
      ? (raw.areas as Record<string, unknown>)
      : {};
  for (const [areaId, areaVal] of Object.entries(rawAreas)) {
    if (!areaVal || typeof areaVal !== 'object') continue;
    const rawDays = (areaVal as Record<string, unknown>).days;
    const daysOut: MonitoringKebersihanMonthData['areas'][string]['days'] = {};
    if (rawDays && typeof rawDays === 'object') {
      for (const [dayKey, dayVal] of Object.entries(rawDays as Record<string, unknown>)) {
        if (!/^\d{1,2}$/.test(dayKey) || !dayVal || typeof dayVal !== 'object') continue;
        const d = dayVal as Record<string, unknown>;
        const s1 = Array.isArray(d.s1)
          ? Array.from(new Set(d.s1.map((x) => String(x)).filter(Boolean))).slice(0, 50)
          : [];
        const s2 = Array.isArray(d.s2)
          ? Array.from(new Set(d.s2.map((x) => String(x)).filter(Boolean))).slice(0, 50)
          : [];
        daysOut[dayKey] = {
          s1,
          s2,
          ...(typeof d.p1 === 'string' && d.p1.trim()
            ? { p1: d.p1.trim().slice(0, 80) }
            : {}),
          ...(typeof d.p2 === 'string' && d.p2.trim()
            ? { p2: d.p2.trim().slice(0, 80) }
            : {}),
          ...(typeof d.n1 === 'string' && d.n1.trim()
            ? { n1: d.n1.trim().slice(0, 200) }
            : {}),
          ...(typeof d.n2 === 'string' && d.n2.trim()
            ? { n2: d.n2.trim().slice(0, 200) }
            : {}),
          ...(typeof d.updatedAt === 'string' ? { updatedAt: d.updatedAt } : {}),
        };
      }
    }
    areasOut[areaId] = { days: daysOut };
  }

  return {
    monthKey,
    areas: areasOut,
  };
}

export async function loadMonitoringPeralatanStore(user: User): Promise<{
  store: MonitoringPeralatanStore;
  existingDocs: Set<string>;
}> {
  if (await isSupabasePhaseActive(1)) {
    const rowsRaw = await callSupabaseDb<Array<Record<string, unknown>>>(
      'load_monitoring_peralatan',
      {},
      user
    );
    const store: MonitoringPeralatanStore = {};
    const existingDocs = new Set<string>();
    for (const row of Array.isArray(rowsRaw) ? rowsRaw : []) {
      const mk = typeof row.month_key === 'string' ? row.month_key : '';
      if (!/^\d{4}-\d{2}$/.test(mk)) continue;
      existingDocs.add(mk);
      existingPeralatanDocsCache.add(mk);
      store[mk] = sanitizePeralatanMonthDoc(mk, row);
    }
    return { store, existingDocs };
  }

  const path = 'monitoring_peralatan';
  let docsList: Array<{ id: string; data: () => Record<string, unknown> }> = [];
  try {
    docsList = await withSdkOrRest(
      async () => {
        const q = query(collection(db, path), limit(12));
        const snap = await getDocs(q);
        return snap.docs.map((d) => ({
          id: d.id,
          data: () => d.data() as Record<string, unknown>,
        }));
      },
      (u) => restListCollection(u, '', path, 12),
      user,
      true
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }

  const store: MonitoringPeralatanStore = {};
  const existingDocs = new Set<string>();
  for (const d of docsList) {
    const data = d.data();
    const mk = typeof data.monthKey === 'string' ? data.monthKey : d.id;
    if (!/^\d{4}-\d{2}$/.test(mk)) continue;
    existingDocs.add(mk);
    existingPeralatanDocsCache.add(mk);
    store[mk] = sanitizePeralatanMonthDoc(mk, data);
  }
  return { store, existingDocs };
}

export async function saveMonitoringPeralatanMonthToFirestore(
  user: User,
  role: AccessRole,
  monthData: MonitoringPeralatanMonthData,
  existingDocs: Set<string> = existingPeralatanDocsCache
): Promise<void> {
  const monthKey = monthData.monthKey;
  if (!/^\d{4}-\d{2}$/.test(monthKey)) return;
  const docPath = `monitoring_peralatan/${monthKey}`;
  const ref = doc(db, 'monitoring_peralatan', monthKey);
  const safeEmail = (user.email || '').trim().toLowerCase().slice(0, 254);

  const sanitized = sanitizePeralatanMonthDoc(monthKey, {
    daily: monthData.daily,
    monthly: monthData.monthly,
  });

  if (await isSupabasePhaseActive(1)) {
    await callSupabaseDb(
      'save_monitoring_peralatan',
      {
        monthKey,
        daily: sanitized.daily,
        monthly: sanitized.monthly,
      },
      user
    );
    existingDocs.add(monthKey);
    existingPeralatanDocsCache.add(monthKey);
    return;
  }

  const updatePayload = stripUndefinedDeep({
    updatedByUid: user.uid,
    updatedByEmail: safeEmail,
    updatedByRole: role,
    daily: sanitized.daily,
    monthly: sanitized.monthly,
  });

  let triedUpdate = false;
  if (existingDocs.has(monthKey)) {
    triedUpdate = true;
    try {
      await withSdkOrRest(
        () =>
          updateDoc(ref, {
            ...updatePayload,
            updatedAt: serverTimestamp(),
          }),
        (u) => restUpdateDoc(u, docPath, updatePayload, ['updatedAt']),
        user
      );
      return;
    } catch (err) {
      if (!isPermissionOrNotFoundError(err)) {
        handleFirestoreError(err, OperationType.UPDATE, docPath);
      }
      existingDocs.delete(monthKey);
      existingPeralatanDocsCache.delete(monthKey);
    }
  }

  let snap: RestDocSnapshot | null = null;
  try {
    snap = await withSdkOrRest(
      () => sdkGetDocSnapshot(ref),
      (u) => restGetDoc(u, docPath),
      user,
      true
    );
  } catch {
    snap = null;
  }

  if (snap?.exists() && !triedUpdate) {
    try {
      await withSdkOrRest(
        () =>
          updateDoc(ref, {
            ...updatePayload,
            updatedAt: serverTimestamp(),
          }),
        (u) => restUpdateDoc(u, docPath, updatePayload, ['updatedAt']),
        user
      );
      existingDocs.add(monthKey);
      existingPeralatanDocsCache.add(monthKey);
      return;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, docPath);
    }
  }

  const createPayload = stripUndefinedDeep({
    monthKey,
    ...updatePayload,
  });
  try {
    await withSdkOrRest(
      () =>
        setDoc(ref, {
          ...createPayload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      (u) =>
        restSetDoc(u, docPath, createPayload, ['createdAt', 'updatedAt']),
      user
    );
    existingDocs.add(monthKey);
    existingPeralatanDocsCache.add(monthKey);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, docPath);
  }
}

export async function loadMonitoringKebersihanStore(user: User): Promise<{
  store: MonitoringKebersihanStore;
  existingDocs: Set<string>;
}> {
  if (await isSupabasePhaseActive(1)) {
    const rowsRaw = await callSupabaseDb<Array<Record<string, unknown>>>(
      'load_monitoring_kebersihan',
      {},
      user
    );
    const store: MonitoringKebersihanStore = {};
    const existingDocs = new Set<string>();
    for (const row of Array.isArray(rowsRaw) ? rowsRaw : []) {
      const mk = typeof row.month_key === 'string' ? row.month_key : '';
      if (!/^\d{4}-\d{2}$/.test(mk)) continue;
      existingDocs.add(mk);
      existingKebersihanDocsCache.add(mk);
      store[mk] = sanitizeKebersihanMonthDoc(mk, row);
    }
    return { store, existingDocs };
  }

  const path = 'monitoring_kebersihan';
  let docsList: Array<{ id: string; data: () => Record<string, unknown> }> = [];
  try {
    docsList = await withSdkOrRest(
      async () => {
        const q = query(collection(db, path), limit(12));
        const snap = await getDocs(q);
        return snap.docs.map((d) => ({
          id: d.id,
          data: () => d.data() as Record<string, unknown>,
        }));
      },
      (u) => restListCollection(u, '', path, 12),
      user,
      true
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }

  const store: MonitoringKebersihanStore = {};
  const existingDocs = new Set<string>();
  for (const d of docsList) {
    const data = d.data();
    const mk = typeof data.monthKey === 'string' ? data.monthKey : d.id;
    if (!/^\d{4}-\d{2}$/.test(mk)) continue;
    existingDocs.add(mk);
    existingKebersihanDocsCache.add(mk);
    store[mk] = sanitizeKebersihanMonthDoc(mk, data);
  }
  return { store, existingDocs };
}

export async function saveMonitoringKebersihanMonthToFirestore(
  user: User,
  role: AccessRole,
  monthData: MonitoringKebersihanMonthData,
  existingDocs: Set<string> = existingKebersihanDocsCache
): Promise<void> {
  const monthKey = monthData.monthKey;
  if (!/^\d{4}-\d{2}$/.test(monthKey)) return;
  const docPath = `monitoring_kebersihan/${monthKey}`;
  const ref = doc(db, 'monitoring_kebersihan', monthKey);
  const safeEmail = (user.email || '').trim().toLowerCase().slice(0, 254);

  const sanitized = sanitizeKebersihanMonthDoc(monthKey, {
    areas: monthData.areas,
  });

  if (await isSupabasePhaseActive(1)) {
    await callSupabaseDb(
      'save_monitoring_kebersihan',
      {
        monthKey,
        areas: sanitized.areas,
      },
      user
    );
    existingDocs.add(monthKey);
    existingKebersihanDocsCache.add(monthKey);
    return;
  }

  const updatePayload = stripUndefinedDeep({
    updatedByUid: user.uid,
    updatedByEmail: safeEmail,
    updatedByRole: role,
    areas: sanitized.areas,
  });

  let triedUpdate = false;
  if (existingDocs.has(monthKey)) {
    triedUpdate = true;
    try {
      await withSdkOrRest(
        () =>
          updateDoc(ref, {
            ...updatePayload,
            updatedAt: serverTimestamp(),
          }),
        (u) => restUpdateDoc(u, docPath, updatePayload, ['updatedAt']),
        user
      );
      return;
    } catch (err) {
      if (!isPermissionOrNotFoundError(err)) {
        handleFirestoreError(err, OperationType.UPDATE, docPath);
      }
      existingDocs.delete(monthKey);
      existingKebersihanDocsCache.delete(monthKey);
    }
  }

  let snap: RestDocSnapshot | null = null;
  try {
    snap = await withSdkOrRest(
      () => sdkGetDocSnapshot(ref),
      (u) => restGetDoc(u, docPath),
      user,
      true
    );
  } catch {
    snap = null;
  }

  if (snap?.exists() && !triedUpdate) {
    try {
      await withSdkOrRest(
        () =>
          updateDoc(ref, {
            ...updatePayload,
            updatedAt: serverTimestamp(),
          }),
        (u) => restUpdateDoc(u, docPath, updatePayload, ['updatedAt']),
        user
      );
      existingDocs.add(monthKey);
      existingKebersihanDocsCache.add(monthKey);
      return;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, docPath);
    }
  }

  const createPayload = stripUndefinedDeep({
    monthKey,
    ...updatePayload,
  });
  try {
    await withSdkOrRest(
      () =>
        setDoc(ref, {
          ...createPayload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      (u) =>
        restSetDoc(u, docPath, createPayload, ['createdAt', 'updatedAt']),
      user
    );
    existingDocs.add(monthKey);
    existingKebersihanDocsCache.add(monthKey);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, docPath);
  }
}

export async function loadKaryawanWorkspace(user: User): Promise<{
  peralatanStore: MonitoringPeralatanStore;
  peralatanExistingDocs: Set<string>;
  kebersihanStore: MonitoringKebersihanStore;
  kebersihanExistingDocs: Set<string>;
}> {
  const [, peralatan, kebersihan] = await Promise.all([
    ensureUserProfile(user, 'karyawan'),
    loadMonitoringPeralatanStore(user),
    loadMonitoringKebersihanStore(user),
  ]);
  return {
    peralatanStore: peralatan.store,
    peralatanExistingDocs: peralatan.existingDocs,
    kebersihanStore: kebersihan.store,
    kebersihanExistingDocs: kebersihan.existingDocs,
  };
}



