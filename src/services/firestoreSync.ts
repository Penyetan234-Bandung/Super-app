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
import { createInitialDaftarHarga } from '../data/daftarHargaCatalog';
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
  MonthlyStockStore,
  NaskotPackage,
  PimpinanPayrollMonthData,
  PimpinanPayrollStore,
  PriceListItem,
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

function buildMonthPayloadFromState(
  uid: string,
  monthKey: string,
  sheets: DailyShoppingSheet[],
  monthlyStockStore: MonthlyStockStore,
  matangSambalStore: MatangSambalStore,
  karyawanRusakStore: KaryawanAndRusakStore,
  monitoringStokStore: StockMonitoringStore
) {
  const monthSheets = sheets
    .filter((s) => s.dateISO.startsWith(monthKey))
    .slice(0, 35)
    .map(compactDailySheet);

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

  const [, monthDocsList, configDocsList] = await Promise.all([
    ensureUserProfile(user, roleOverride),
    fetchMonths(),
    fetchConfigs(),
  ]);

  const syncMetaDoc = configDocsList.find((d) => d.id === 'sync_meta');

  if (!syncMetaDoc && monthDocsList.length === 0) {
    const { existingMonthDocs, existingConfigDocs } =
      await seedSpreadsheetToFirestore(user);
    return {
      sheets: getImportedSheets(),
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
    existingMonthDocs.add(mk);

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

  let daftarHargaItems = createInitialDaftarHarga();
  let hppSayuranRecipes = createInitialHppSayuranRecipes();
  let hppSambalData = createInitialHppSambalData();
  let hppLaukData = createInitialHppLaukData();
  let hppNaskotPackages = createInitialHppNaskotPackages();
  const existingConfigDocs = new Set<string>();

  for (const d of configDocsList) {
    existingConfigDocs.add(d.id);
    const payload = d.data()?.data as Record<string, unknown> | undefined;
    if (!payload) continue;
    if (d.id === 'daftar_harga' && Array.isArray(payload.items)) {
      daftarHargaItems = payload.items as PriceListItem[];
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
    sheets: allSheets.length > 0 ? allSheets : getImportedSheets(),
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

export async function saveMonthToFirestore(
  uid: string,
  monthKey: string,
  sheets: DailyShoppingSheet[],
  monthlyStockStore: MonthlyStockStore,
  matangSambalStore: MatangSambalStore,
  karyawanRusakStore: KaryawanAndRusakStore,
  monitoringStokStore: StockMonitoringStore,
  existingMonthDocs: Set<string>
): Promise<void> {
  if (!/^\d{4}-\d{2}$/.test(monthKey)) return;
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

  if (existingMonthDocs.has(monthKey)) {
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
      return;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, monthPath);
    }
  }

  try {
    await withSdkOrRest(
      () =>
        setDoc(ref, {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      (u) =>
        restSetDoc(u, monthPath, payload as Record<string, unknown>, [
          'createdAt',
          'updatedAt',
        ])
    );
    existingMonthDocs.add(monthKey);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, monthPath);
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

  if (existingConfigDocs.has(configId)) {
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
      handleFirestoreError(err, OperationType.UPDATE, cfgPath);
    }
  }

  const fullCfgPayload = {
    ownerId: uid,
    configType: configId,
    data: cleanData,
  };
  try {
    await withSdkOrRest(
      () =>
        setDoc(ref, {
          ...fullCfgPayload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      (u) => restSetDoc(u, cfgPath, fullCfgPayload, ['createdAt', 'updatedAt'])
    );
    existingConfigDocs.add(configId);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, cfgPath);
  }
}

export async function loadOrSeedPimpinanPayrollStore(user: User): Promise<{
  store: PimpinanPayrollStore;
  existingDocs: Set<string>;
}> {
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

