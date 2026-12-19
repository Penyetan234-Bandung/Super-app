import { User } from 'firebase/auth';
import { restGetDoc, restListCollection } from './firestoreRest';
import { normalizeAccessRole } from './firestoreSync';
import { callSupabaseDb, getSupabaseStatus } from './supabaseDb';

export interface SupabaseMigrationStats {
  configured: boolean;
  phase: number;
  counts: Record<string, number | null>;
}

export interface MigrationStageResult {
  summary: string;
  details: string[];
}

export async function fetchSupabaseMigrationStats(
  user: User
): Promise<SupabaseMigrationStats> {
  const status = await getSupabaseStatus(true);
  if (!status.configured) {
    return { configured: false, phase: 0, counts: {} };
  }
  const res = await callSupabaseDb<{
    phase: number;
    counts: Record<string, number | null>;
  }>('supabase_stats', {}, user);
  return {
    configured: true,
    phase: typeof res?.phase === 'number' ? res.phase : status.phase,
    counts: res?.counts && typeof res.counts === 'object' ? res.counts : {},
  };
}

/**
 * TAHAP 1 Backfill (Admin):
 * Salin allowed_accounts, monitoring_peralatan, dan monitoring_kebersihan
 * langsung dari Firestore REST ke Supabase.
 */
export async function migrateStage1FromFirestoreToSupabase(
  user: User,
  onProgress?: (msg: string) => void
): Promise<MigrationStageResult> {
  let accountCount = 0;
  let peralatanCount = 0;
  let kebersihanCount = 0;

  onProgress?.('Membaca daftar akun dari Firestore...');
  const accountDocs = await restListCollection(user, '', 'allowed_accounts', 200);
  for (const d of accountDocs) {
    const raw = d.data();
    const email = typeof raw.email === 'string' ? raw.email.trim().toLowerCase() : '';
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) continue;
    await callSupabaseDb(
      'upsert_allowed_account',
      {
        email,
        label: typeof raw.label === 'string' ? raw.label : '',
        role: normalizeAccessRole(raw.role),
        active: raw.active === true,
      },
      user
    );
    accountCount++;
  }

  onProgress?.('Membaca Monitoring Peralatan dari Firestore...');
  const peralatanDocs = await restListCollection(user, '', 'monitoring_peralatan', 36);
  for (const d of peralatanDocs) {
    const raw = d.data();
    const mk = typeof raw.monthKey === 'string' ? raw.monthKey : d.id;
    if (!/^\d{4}-\d{2}$/.test(mk)) continue;
    await callSupabaseDb(
      'save_monitoring_peralatan',
      {
        monthKey: mk,
        daily: raw.daily && typeof raw.daily === 'object' ? raw.daily : {},
        monthly: raw.monthly && typeof raw.monthly === 'object' ? raw.monthly : {},
      },
      user
    );
    peralatanCount++;
  }

  onProgress?.('Membaca Monitoring Kebersihan dari Firestore...');
  const kebersihanDocs = await restListCollection(user, '', 'monitoring_kebersihan', 36);
  for (const d of kebersihanDocs) {
    const raw = d.data();
    const mk = typeof raw.monthKey === 'string' ? raw.monthKey : d.id;
    if (!/^\d{4}-\d{2}$/.test(mk)) continue;
    await callSupabaseDb(
      'save_monitoring_kebersihan',
      {
        monthKey: mk,
        areas: raw.areas && typeof raw.areas === 'object' ? raw.areas : {},
      },
      user
    );
    kebersihanCount++;
  }

  return {
    summary: 'Salin data Tahap 1 ke Supabase selesai.',
    details: [
      `${accountCount} akun tersalin`,
      `${peralatanCount} bulan Monitoring Peralatan`,
      `${kebersihanCount} bulan Monitoring Kebersihan`,
    ],
  };
}

/**
 * TAHAP 2 Backfill (Admin / Operator):
 * Salin shared_belanja, users/{uid}/months, dan users/{uid}/configs ke Supabase
 * bahkan saat SUPABASE_MIGRATION_PHASE masih = 1.
 */
export async function migrateStage2FromFirestoreToSupabase(
  user: User,
  onProgress?: (msg: string) => void
): Promise<MigrationStageResult> {
  let sharedCount = 0;
  let monthCount = 0;
  let configCount = 0;

  onProgress?.('Membaca Belanja Bersama (shared_belanja) dari Firestore...');
  const sharedDocs = await restListCollection(user, '', 'shared_belanja', 36);
  for (const d of sharedDocs) {
    const raw = d.data();
    const mk = typeof raw.monthKey === 'string' ? raw.monthKey : d.id;
    if (!/^\d{4}-\d{2}$/.test(mk)) continue;
    await callSupabaseDb(
      'backfill_shared_belanja',
      {
        monthKey: mk,
        sheets: Array.isArray(raw.sheets) ? raw.sheets : [],
        sourceOwnerUid: typeof raw.sourceOwnerUid === 'string' ? raw.sourceOwnerUid : user.uid,
      },
      user
    );
    sharedCount++;
  }

  const userParent = `users/${user.uid}`;
  onProgress?.('Membaca data bulanan (months) dari Firestore...');
  const monthDocs = await restListCollection(user, userParent, 'months', 50, {
    fieldPath: 'ownerId',
    stringValue: user.uid,
  });
  for (const d of monthDocs) {
    const raw = d.data();
    const mk = typeof raw.monthKey === 'string' ? raw.monthKey : d.id;
    if (!/^\d{4}-\d{2}$/.test(mk)) continue;
    await callSupabaseDb(
      'backfill_workspace_month',
      {
        monthKey: mk,
        sheets: Array.isArray(raw.sheets) ? raw.sheets : [],
        monthlyStock: raw.monthlyStock && typeof raw.monthlyStock === 'object' ? raw.monthlyStock : {},
        matangSambal: raw.matangSambal ?? null,
        karyawanRusak: raw.karyawanRusak ?? null,
        monitoringStok: raw.monitoringStok ?? null,
      },
      user
    );
    monthCount++;
  }

  onProgress?.('Membaca konfigurasi Harga & HPP (configs) dari Firestore...');
  const validConfigs = new Set([
    'daftar_harga',
    'hpp_sayuran',
    'hpp_sambal',
    'hpp_lauk',
    'hpp_naskot',
    'sync_meta',
  ]);
  const configDocs = await restListCollection(user, userParent, 'configs', 20, {
    fieldPath: 'ownerId',
    stringValue: user.uid,
  });
  for (const d of configDocs) {
    if (!validConfigs.has(d.id)) continue;
    const raw = d.data();
    const payload = raw.data && typeof raw.data === 'object' ? raw.data : {};
    await callSupabaseDb(
      'backfill_workspace_config',
      {
        configType: d.id,
        payload,
      },
      user
    );
    configCount++;
  }

  return {
    summary: 'Salin data Tahap 2 ke Supabase selesai.',
    details: [
      `${sharedCount} bulan Belanja Bersama (Kasir)`,
      `${monthCount} bulan Workspace (Belanja/Stok)`,
      `${configCount} konfigurasi Harga & HPP`,
    ],
  };
}

/**
 * TAHAP 3 Backfill (Pimpinan):
 * Salin pimpinan_payroll, pimpinan_rfid_cards, pimpinan_rfid_logs, dan pimpinan_rfid_config.
 */
export async function migrateStage3FromFirestoreToSupabase(
  user: User,
  onProgress?: (msg: string) => void
): Promise<MigrationStageResult> {
  let payrollCount = 0;
  let cardCount = 0;
  let logCount = 0;
  let configSaved = false;

  onProgress?.('Membaca data Payroll Pimpinan dari Firestore...');
  const payrollDocs = await restListCollection(user, '', 'pimpinan_payroll', 36);
  for (const d of payrollDocs) {
    const raw = d.data();
    const mk = typeof raw.monthKey === 'string' ? raw.monthKey : d.id;
    if (!/^\d{4}-\d{2}$/.test(mk)) continue;
    await callSupabaseDb(
      'backfill_pimpinan_payroll',
      {
        monthKey: mk,
        employees: Array.isArray(raw.employees) ? raw.employees : [],
        slipMeta: raw.slipMeta && typeof raw.slipMeta === 'object' ? raw.slipMeta : {},
        jurnalSettings:
          raw.jurnalSettings && typeof raw.jurnalSettings === 'object' ? raw.jurnalSettings : {},
        absensi: raw.absensi && typeof raw.absensi === 'object' ? raw.absensi : {},
      },
      user
    );
    payrollCount++;
  }

  onProgress?.('Membaca daftar kartu RFID dari Firestore...');
  const cardDocs = await restListCollection(user, '', 'pimpinan_rfid_cards', 250);
  for (const d of cardDocs) {
    const raw = d.data();
    await callSupabaseDb(
      'backfill_rfid_card',
      {
        uid: typeof raw.uid === 'string' && raw.uid ? raw.uid : d.id,
        nama: raw.nama,
        bagian: raw.bagian,
        keterangan: raw.keterangan,
        jk: raw.jk,
        isVip: raw.isVip,
        active: raw.active,
        shiftOverride: raw.shiftOverride,
        employeeId: raw.employeeId,
        lastTapDateISO: raw.lastTapDateISO,
        lastTapTimeWIB: raw.lastTapTimeWIB,
        lastTapStatus: raw.lastTapStatus,
        totalTaps: raw.totalTaps,
      },
      user
    );
    cardCount++;
  }

  onProgress?.('Membaca riwayat log RFID dari Firestore...');
  const logDocs = await restListCollection(user, '', 'pimpinan_rfid_logs', 500);
  const formattedLogs = logDocs.map((d) => {
    const raw = d.data();
    return {
      id: typeof raw.id === 'string' && raw.id ? raw.id : d.id,
      uid: raw.uid,
      nama: raw.nama,
      bagian: raw.bagian,
      keterangan: raw.keterangan,
      jk: raw.jk,
      dateISO: raw.dateISO,
      monthKey: raw.monthKey,
      timeWIB: raw.timeWIB,
      timestampMs: raw.timestampMs,
      shift: raw.shift,
      tapType: raw.tapType,
      status: raw.status,
      lateMinutes: raw.lateMinutes,
      isVip: raw.isVip,
      employeeId: raw.employeeId,
      source: raw.source,
    };
  });
  for (let i = 0; i < formattedLogs.length; i += 100) {
    const batch = formattedLogs.slice(i, i + 100);
    const res = await callSupabaseDb<{ saved?: number }>(
      'backfill_rfid_logs_batch',
      { rows: batch },
      user
    );
    logCount += typeof res?.saved === 'number' ? res.saved : batch.length;
  }

  onProgress?.('Membaca konfigurasi RFID dari Firestore...');
  const cfgSnap = await restGetDoc(user, 'pimpinan_rfid_config/settings');
  if (cfgSnap.exists()) {
    const raw = cfgSnap.data();
    await callSupabaseDb(
      'backfill_rfid_config',
      {
        shiftConfig: raw.shiftConfig && typeof raw.shiftConfig === 'object' ? raw.shiftConfig : {},
        deviceKeys: Array.isArray(raw.deviceKeys) ? raw.deviceKeys : [],
        fonnteConfig: raw.fonnteConfig && typeof raw.fonnteConfig === 'object' ? raw.fonnteConfig : {},
      },
      user
    );
    configSaved = true;
  }

  return {
    summary: 'Salin data Tahap 3 ke Supabase selesai.',
    details: [
      `${payrollCount} bulan Payroll Pimpinan`,
      `${cardCount} kartu RFID`,
      `${logCount} log tap RFID`,
      configSaved ? 'Konfigurasi RFID tersalin' : 'Tidak ada konfigurasi RFID di Firestore',
    ],
  };
}
