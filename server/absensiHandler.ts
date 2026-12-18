import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { cert, getApp, getApps, initializeApp } from 'firebase-admin/app';
import type { App, ServiceAccount } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import type { Firestore } from 'firebase-admin/firestore';

export type RfidShiftName = 'Pagi' | 'Siang' | 'Malam' | 'Non';
export type RfidTapType = 'MASUK' | 'PULANG';
export type RfidTapStatus = 'ONTIME' | 'TERLAMBAT' | 'VIP' | 'PULANG';

export interface RfidShiftCutoffConfig {
  pagiStartHour: number;
  pagiCutoff: string;
  siangStartHour: number;
  siangCutoff: string;
  malamStartHour: number;
  malamCutoff: string;
  malamEndHour: number;
  pulangMinGapMinutes: number;
}

export const DEFAULT_SHIFT_CUTOFF: RfidShiftCutoffConfig = {
  pagiStartHour: 5,
  pagiCutoff: '08:10',
  siangStartHour: 11,
  siangCutoff: '12:10',
  malamStartHour: 13,
  malamCutoff: '14:10',
  malamEndHour: 22,
  pulangMinGapMinutes: 90,
};

const DEFAULT_RFID_PROJECT_ID = 'rfid-8a02b';

interface FirebaseLocalConfig {
  projectId?: string;
  firestoreDatabaseId?: string;
}

let cachedRfidFirestore: Firestore | null = null;

function readMainFirebaseConfig(): FirebaseLocalConfig {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as FirebaseLocalConfig;
      return parsed ?? {};
    }
  } catch {
    // Ignore local file read errors on Vercel / production
  }
  return {};
}

function getMainFirebaseInfo(): { projectId: string; databaseId: string } {
  const localCfg = readMainFirebaseConfig();
  const projectId = (
    process.env.FIREBASE_PROJECT_ID ||
    process.env.VITE_FIREBASE_PROJECT_ID ||
    localCfg.projectId ||
    ''
  ).trim();
  const databaseId = (
    process.env.FIREBASE_FIRESTORE_DATABASE_ID ||
    process.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID ||
    localCfg.firestoreDatabaseId ||
    '(default)'
  ).trim();
  if (!projectId || projectId === 'remixed-project-id') {
    throw new Error('Main Firebase projectId is not configured.');
  }
  return { projectId, databaseId };
}

function getMainAuthApp(): App {
  const { projectId } = getMainFirebaseInfo();
  const existing = getApps().find((a) => a.name === 'main-auth');
  if (existing) return existing;
  return initializeApp({ projectId }, 'main-auth');
}

function getRfidFirestore(): Firestore {
  if (cachedRfidFirestore) return cachedRfidFirestore;

  const saJson = (
    process.env.RFID_FIREBASE_SERVICE_ACCOUNT_JSON ||
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON ||
    ''
  ).trim();

  let parsedSa: ServiceAccount | null = null;
  if (saJson) {
    parsedSa = JSON.parse(saJson) as ServiceAccount;
  }

  const saProjectId =
    parsedSa && typeof (parsedSa as { project_id?: unknown }).project_id === 'string'
      ? String((parsedSa as { project_id?: string }).project_id).trim()
      : '';

  const projectId = (
    process.env.RFID_FIREBASE_PROJECT_ID ||
    saProjectId ||
    DEFAULT_RFID_PROJECT_ID
  ).trim();

  const databaseId = (
    process.env.RFID_FIREBASE_DATABASE_ID ||
    '(default)'
  ).trim();

  if (!projectId) {
    throw new Error('RFID Firebase projectId is not configured.');
  }

  let app = getApps().find((a) => a.name === 'rfid-backend');
  if (!app) {
    if (parsedSa) {
      app = initializeApp(
        {
          credential: cert(parsedSa),
          projectId,
        },
        'rfid-backend'
      );
    } else {
      app = initializeApp({ projectId }, 'rfid-backend');
    }
  }

  cachedRfidFirestore =
    databaseId && databaseId !== '(default)'
      ? getFirestore(app, databaseId)
      : getFirestore(app);
  return cachedRfidFirestore;
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function timingSafeHashMatch(candidateHashHex: string, targetHashHex: string): boolean {
  if (!/^[0-9a-f]{64}$/i.test(candidateHashHex) || !/^[0-9a-f]{64}$/i.test(targetHashHex)) {
    return false;
  }
  const a = Buffer.from(candidateHashHex.toLowerCase(), 'hex');
  const b = Buffer.from(targetHashHex.toLowerCase(), 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function sanitizeCardUid(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 64);
}

function sanitizeString(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function sanitizeFonnteTarget(raw: string): string {
  return raw
    .trim()
    .replace(/[^0-9a-zA-Z@.,_+\-]/g, '')
    .slice(0, 120);
}

function parseCutoffMinutes(hhmm: string, fallbackMinutes: number): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return fallbackMinutes;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (!Number.isFinite(h) || !Number.isFinite(min) || h < 0 || h > 23 || min < 0 || min > 59) {
    return fallbackMinutes;
  }
  return h * 60 + min;
}

function getJakartaClockParts(nowMs: number): {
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
    if (p.type !== 'literal') {
      map[p.type] = p.value;
    }
  }
  const year = map.year || '2026';
  const month = map.month || '01';
  const day = map.day || '01';
  const rawHour = Number(map.hour ?? '0');
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number(map.minute ?? '0');
  const second = Number(map.second ?? '0');
  const dateISO = `${year}-${month}-${day}`;
  const monthKey = `${year}-${month}`;
  const timeWIB = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:${String(second).padStart(2, '0')}`;
  return { dateISO, monthKey, timeWIB, hour, minute };
}

function toAllowedAccountIdServer(email: string): string {
  return email
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_')
    .slice(0, 128);
}

interface ResolvedFonnteSettings {
  enabled: boolean;
  token: string;
  target: string;
}

function buildFonnteAttendanceMessage(params: {
  nama: string;
  bagian: string;
  keterangan: string;
  uid: string;
  dateISO: string;
  timeWIB: string;
  shift: RfidShiftName;
  tapType: RfidTapType;
  status: RfidTapStatus;
  lateMinutes: number;
}): string {
  const header =
    params.status === 'TERLAMBAT'
      ? '⚠️ *ABSENSI TERLAMBAT — PENYETAN 234*'
      : params.status === 'VIP'
        ? '⭐ *ABSENSI VIP — PENYETAN 234*'
        : params.status === 'PULANG'
          ? '🏠 *ABSENSI PULANG — PENYETAN 234*'
          : '✅ *ABSENSI MASUK — PENYETAN 234*';

  const statusText =
    params.status === 'TERLAMBAT'
      ? `TERLAMBAT (+${params.lateMinutes} menit)`
      : params.status === 'VIP'
        ? 'VIP (Bebas Terlambat)'
        : params.status === 'PULANG'
          ? 'PULANG'
          : 'TEPAT WAKTU';

  const lines = [
    header,
    `Nama : ${params.nama}`,
    `Bagian : ${params.bagian || '-'}`,
    `Shift : ${params.shift}`,
    `Tipe : ${params.tapType}`,
    `Waktu : ${params.timeWIB} WIB (${params.dateISO})`,
    `Status : ${statusText}`,
    `Kartu : ${params.uid}`,
  ];
  if (params.keterangan) {
    lines.push(`Ket : ${params.keterangan}`);
  }
  return lines.join('\n');
}

async function sendFonnteNotification(
  settings: ResolvedFonnteSettings,
  message: string
): Promise<{ sent: boolean; status: 'sent' | 'skipped' | 'failed'; reason?: string }> {
  if (!settings.enabled) {
    return { sent: false, status: 'skipped', reason: 'disabled' };
  }
  if (!settings.token || !settings.target) {
    return { sent: false, status: 'skipped', reason: 'missing_credentials' };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 4500);
  try {
    const body = new URLSearchParams({
      target: settings.target,
      message,
    }).toString();

    const response = await fetch('https://api.fonnte.com/send', {
      method: 'POST',
      headers: {
        Authorization: settings.token,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body,
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    const rawText = await response.text();
    let parsed: { status?: unknown; reason?: unknown; detail?: unknown } | null = null;
    try {
      parsed = JSON.parse(rawText) as {
        status?: unknown;
        reason?: unknown;
        detail?: unknown;
      };
    } catch {
      parsed = null;
    }

    if (response.ok && parsed?.status === true) {
      return { sent: true, status: 'sent' };
    }

    const rawReason =
      typeof parsed?.reason === 'string'
        ? parsed.reason
        : typeof parsed?.detail === 'string'
          ? parsed.detail
          : `HTTP ${response.status}`;
    const safeReason = rawReason.replace(/terlambat/gi, 'late').slice(0, 140);
    return { sent: false, status: 'failed', reason: safeReason };
  } catch (err) {
    clearTimeout(timeoutId);
    const msg = err instanceof Error ? err.message : 'network_error';
    return {
      sent: false,
      status: 'failed',
      reason: msg.replace(/terlambat/gi, 'late').slice(0, 140),
    };
  }
}

export interface AbsensiApiRequest {
  method?: string;
  body?: unknown;
  rawBody?: string;
  headers?: Record<string, string | string[] | undefined>;
}

export interface AbsensiApiResponse {
  statusCode: number;
  body: Record<string, unknown>;
}

function parseRequestBody(req: AbsensiApiRequest): {
  data: Record<string, unknown> | null;
  error?: { statusCode: number; message: string };
} {
  if (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) {
    return { data: req.body as Record<string, unknown> };
  }
  const raw =
    typeof req.body === 'string' && req.body.trim().length > 0
      ? req.body
      : typeof req.rawBody === 'string' && req.rawBody.trim().length > 0
        ? req.rawBody
        : '';

  if (!raw) {
    return { data: null, error: { statusCode: 400, message: 'Body JSON tidak ditemukan.' } };
  }
  if (raw.length > 16384) {
    return { data: null, error: { statusCode: 413, message: 'Payload terlalu besar.' } };
  }
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return { data: parsed as Record<string, unknown> };
    }
    return { data: null, error: { statusCode: 400, message: 'Format JSON tidak valid.' } };
  } catch {
    return { data: null, error: { statusCode: 400, message: 'Format JSON tidak valid.' } };
  }
}

interface LoadedRfidSettings {
  exists: boolean;
  shiftConfig: RfidShiftCutoffConfig;
  deviceKeys: Array<{
    id: string;
    label: string;
    keyHash: string;
    last4: string;
    active: boolean;
    createdAtISO: string;
  }>;
  fonnteConfig: {
    enabled: boolean;
    target: string;
    token: string;
  };
  updatedByUid: string;
  updatedByEmail: string;
}

async function readRfidConfigDoc(db: Firestore): Promise<LoadedRfidSettings> {
  const cfgSnap = await db.collection('pimpinan_rfid_config').doc('settings').get();
  if (!cfgSnap.exists) {
    return {
      exists: false,
      shiftConfig: { ...DEFAULT_SHIFT_CUTOFF },
      deviceKeys: [],
      fonnteConfig: { enabled: true, target: '', token: '' },
      updatedByUid: '',
      updatedByEmail: '',
    };
  }
  const cfgData = cfgSnap.data() ?? {};
  const sc = (cfgData.shiftConfig ?? {}) as Partial<RfidShiftCutoffConfig>;
  const rawKeys = Array.isArray(cfgData.deviceKeys) ? cfgData.deviceKeys : [];
  const rawFonnte = (cfgData.fonnteConfig ?? {}) as {
    enabled?: unknown;
    target?: unknown;
    token?: unknown;
  };

  return {
    exists: true,
    shiftConfig: {
      pagiStartHour:
        typeof sc.pagiStartHour === 'number' ? sc.pagiStartHour : DEFAULT_SHIFT_CUTOFF.pagiStartHour,
      pagiCutoff:
        typeof sc.pagiCutoff === 'string' ? sc.pagiCutoff : DEFAULT_SHIFT_CUTOFF.pagiCutoff,
      siangStartHour:
        typeof sc.siangStartHour === 'number' ? sc.siangStartHour : DEFAULT_SHIFT_CUTOFF.siangStartHour,
      siangCutoff:
        typeof sc.siangCutoff === 'string' ? sc.siangCutoff : DEFAULT_SHIFT_CUTOFF.siangCutoff,
      malamStartHour:
        typeof sc.malamStartHour === 'number' ? sc.malamStartHour : DEFAULT_SHIFT_CUTOFF.malamStartHour,
      malamCutoff:
        typeof sc.malamCutoff === 'string' ? sc.malamCutoff : DEFAULT_SHIFT_CUTOFF.malamCutoff,
      malamEndHour:
        typeof sc.malamEndHour === 'number' ? sc.malamEndHour : DEFAULT_SHIFT_CUTOFF.malamEndHour,
      pulangMinGapMinutes:
        typeof sc.pulangMinGapMinutes === 'number'
          ? sc.pulangMinGapMinutes
          : DEFAULT_SHIFT_CUTOFF.pulangMinGapMinutes,
    },
    deviceKeys: rawKeys
      .filter(
        (entry): entry is Record<string, unknown> =>
          Boolean(entry) &&
          typeof entry === 'object' &&
          typeof (entry as { id?: unknown }).id === 'string' &&
          typeof (entry as { keyHash?: unknown }).keyHash === 'string' &&
          (entry as { keyHash: string }).keyHash.length === 64
      )
      .map((entry) => ({
        id: String(entry.id).slice(0, 64),
        label: typeof entry.label === 'string' ? entry.label.slice(0, 80) : 'Mesin RFID',
        keyHash: String(entry.keyHash),
        last4: typeof entry.last4 === 'string' ? entry.last4.slice(0, 8) : '****',
        active: entry.active !== false,
        createdAtISO:
          typeof entry.createdAtISO === 'string'
            ? entry.createdAtISO
            : new Date().toISOString(),
      })),
    fonnteConfig: {
      enabled: typeof rawFonnte.enabled === 'boolean' ? rawFonnte.enabled : true,
      target:
        typeof rawFonnte.target === 'string' ? sanitizeFonnteTarget(rawFonnte.target) : '',
      token:
        typeof rawFonnte.token === 'string' ? rawFonnte.token.trim().slice(0, 256) : '',
    },
    updatedByUid: typeof cfgData.updatedByUid === 'string' ? cfgData.updatedByUid : '',
    updatedByEmail:
      typeof cfgData.updatedByEmail === 'string' ? cfgData.updatedByEmail : '',
  };
}

async function recordRfidTapToFirestore(params: {
  db: Firestore;
  cfg: LoadedRfidSettings;
  uid: string;
  nama: string;
  bagian: string;
  keterangan: string;
  jk: string;
  source: string;
}): Promise<
  | { ok: false; statusCode: number; error: string }
  | {
      ok: true;
      logId: string;
      uid: string;
      nama: string;
      shift: RfidShiftName;
      tapType: RfidTapType;
      status: RfidTapStatus;
      lateMinutes: number;
      dateISO: string;
      timeWIB: string;
      lcdMessage: string;
      whatsappSent: boolean;
      whatsappStatus: 'sent' | 'skipped' | 'failed';
      whatsappReason?: string;
    }
> {
  const { db, cfg, uid, nama, bagian, keterangan, jk, source } = params;
  const shiftConfig = cfg.shiftConfig;

  const nowMs = Date.now();
  const { dateISO, monthKey, timeWIB, hour, minute } = getJakartaClockParts(nowMs);
  const currentMinOfDay = hour * 60 + minute;

  const cardRef = db.collection('pimpinan_rfid_cards').doc(uid);
  const cardSnap = await cardRef.get();
  const cardData = cardSnap.exists ? cardSnap.data() : undefined;

  if (cardData && cardData.active === false) {
    return {
      ok: false,
      statusCode: 403,
      error: 'Kartu RFID sedang dinonaktifkan oleh Pimpinan.',
    };
  }

  const resolvedNama =
    typeof cardData?.nama === 'string' && cardData.nama.trim().length > 0
      ? cardData.nama.trim().slice(0, 120)
      : nama;
  const resolvedBagian =
    typeof cardData?.bagian === 'string' && cardData.bagian.trim().length > 0
      ? cardData.bagian.trim().slice(0, 80)
      : bagian;
  const resolvedKeterangan =
    typeof cardData?.keterangan === 'string' && cardData.keterangan.trim().length > 0
      ? cardData.keterangan.trim().slice(0, 120)
      : keterangan;
  const resolvedJk =
    typeof cardData?.jk === 'string' && cardData.jk.trim().length > 0
      ? cardData.jk.trim().slice(0, 20)
      : jk;
  const resolvedEmployeeId =
    typeof cardData?.employeeId === 'string' && cardData.employeeId.trim().length > 0
      ? cardData.employeeId.trim().slice(0, 64)
      : '';

  const isVip =
    Boolean(cardData?.isVip) ||
    resolvedKeterangan.toUpperCase().includes('VIP');

  const todaySnap = await db
    .collection('pimpinan_rfid_logs')
    .where('dateISO', '==', dateISO)
    .get();
  const sameCardTapsToday = todaySnap.docs
    .map((d) => d.data())
    .filter((d) => d.uid === uid && typeof d.timestampMs === 'number')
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
    lateMinutes = 0;
  } else if (isVip) {
    status = 'VIP';
    lateMinutes = 0;
  } else if (shift === 'Pagi') {
    const cutoff = parseCutoffMinutes(shiftConfig.pagiCutoff, 8 * 60 + 10);
    if (currentMinOfDay > cutoff) {
      status = 'TERLAMBAT';
      lateMinutes = currentMinOfDay - cutoff;
    }
  } else if (shift === 'Siang') {
    const cutoff = parseCutoffMinutes(shiftConfig.siangCutoff, 12 * 60 + 10);
    if (currentMinOfDay > cutoff) {
      status = 'TERLAMBAT';
      lateMinutes = currentMinOfDay - cutoff;
    }
  } else if (shift === 'Malam') {
    const cutoff = parseCutoffMinutes(shiftConfig.malamCutoff, 14 * 60 + 10);
    if (currentMinOfDay > cutoff) {
      status = 'TERLAMBAT';
      lateMinutes = currentMinOfDay - cutoff;
    }
  }

  const logId = `${dateISO}_${uid}_${nowMs}`;
  const logDoc: Record<string, unknown> = {
    id: logId,
    uid,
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
    source,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  };
  if (resolvedEmployeeId) {
    logDoc.employeeId = resolvedEmployeeId;
  }

  await db.collection('pimpinan_rfid_logs').doc(logId).set(logDoc);

  if (cardSnap.exists) {
    await cardRef.update({
      lastTapDateISO: dateISO,
      lastTapTimeWIB: timeWIB,
      lastTapStatus: status,
      totalTaps: FieldValue.increment(1),
      updatedAt: FieldValue.serverTimestamp(),
    });
  } else {
    await cardRef.set({
      uid,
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
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
  }

  const fonnteSettings: ResolvedFonnteSettings = {
    enabled: cfg.fonnteConfig.enabled,
    token: (process.env.FONNTE_TOKEN || cfg.fonnteConfig.token || '').trim(),
    target: sanitizeFonnteTarget(
      process.env.FONNTE_TARGET || cfg.fonnteConfig.target || ''
    ),
  };

  const whatsappResult = await sendFonnteNotification(
    fonnteSettings,
    buildFonnteAttendanceMessage({
      nama: resolvedNama,
      bagian: resolvedBagian,
      keterangan: resolvedKeterangan,
      uid,
      dateISO,
      timeWIB,
      shift,
      tapType,
      status,
      lateMinutes,
    })
  );

  // ESP8266 checks `response.indexOf("TERLAMBAT") >= 0` for late buzzer/LCD.
  const lcdMessage =
    status === 'TERLAMBAT'
      ? `TERLAMBAT ${lateMinutes} MENIT`
      : status === 'PULANG'
        ? 'ABSEN PULANG SUKSES'
        : 'ABSEN SUKSES';

  return {
    ok: true,
    logId,
    uid,
    nama: resolvedNama,
    shift,
    tapType,
    status,
    lateMinutes,
    dateISO,
    timeWIB,
    lcdMessage,
    whatsappSent: whatsappResult.sent,
    whatsappStatus: whatsappResult.status,
    ...(whatsappResult.reason ? { whatsappReason: whatsappResult.reason } : {}),
  };
}

function formatRfidAdminError(err: unknown): string {
  const msg = err instanceof Error ? err.message : 'Gagal mengakses database RFID.';
  if (msg.includes('NOT_FOUND') || msg.includes('does not exist')) {
    return 'Database Firestore di proyek rfid-8a02b belum dibuat. Buka Firebase Console (rfid-8a02b) -> Firestore Database -> Create database.';
  }
  if (msg.includes('PERMISSION_DENIED') || msg.includes('Could not load the default credentials')) {
    return 'Server belum punya akses ke proyek rfid-8a02b. Di Vercel isi env RFID_FIREBASE_SERVICE_ACCOUNT_JSON dari proyek rfid-8a02b (Generate new private key) dan Redeploy.';
  }
  return msg;
}

export async function processRfidAbsensiRequest(
  req: AbsensiApiRequest
): Promise<AbsensiApiResponse> {
  if ((req.method || '').toUpperCase() !== 'POST') {
    return {
      statusCode: 405,
      body: { ok: false, error: 'Method not allowed. Use POST.' },
    };
  }

  const parsed = parseRequestBody(req);
  if (!parsed.data) {
    return {
      statusCode: parsed.error?.statusCode ?? 400,
      body: { ok: false, error: parsed.error?.message ?? 'Body JSON tidak valid.' },
    };
  }

  const body = parsed.data;
  const headerApiKey =
    typeof req.headers?.['x-device-key'] === 'string'
      ? req.headers['x-device-key']
      : '';
  const apiKey = sanitizeString(body.api_key ?? headerApiKey, 128);
  const uid = sanitizeCardUid(sanitizeString(body.uid, 64));
  const nama = sanitizeString(body.nama, 120);
  const bagian = sanitizeString(body.bagian, 80);
  const keterangan = sanitizeString(body.keterangan, 120);
  const jk = sanitizeString(body.jk, 20);

  if (!apiKey) {
    return {
      statusCode: 401,
      body: { ok: false, error: 'api_key wajib diisi.' },
    };
  }
  if (!uid || !nama) {
    return {
      statusCode: 400,
      body: { ok: false, error: 'uid dan nama kartu RFID wajib diisi.' },
    };
  }

  let db: Firestore;
  try {
    db = getRfidFirestore();
  } catch (err) {
    return {
      statusCode: 500,
      body: { ok: false, error: formatRfidAdminError(err) },
    };
  }

  let cfg: LoadedRfidSettings;
  try {
    cfg = await readRfidConfigDoc(db);
  } catch (err) {
    return {
      statusCode: 500,
      body: { ok: false, error: formatRfidAdminError(err) },
    };
  }

  const incomingHash = sha256Hex(apiKey);
  const envKeysRaw = (process.env.RFID_DEVICE_KEY || '').trim();
  const envKeyHashes = envKeysRaw
    ? envKeysRaw
        .split(',')
        .map((k) => k.trim())
        .filter((k) => k.length > 0)
        .map((k) => sha256Hex(k))
    : [];
  const firestoreHashes = cfg.deviceKeys
    .filter((k) => k.active !== false)
    .map((k) => k.keyHash);
  const allAuthorizedHashes = [...envKeyHashes, ...firestoreHashes];

  const isAuthorized = allAuthorizedHashes.some((hash) =>
    timingSafeHashMatch(incomingHash, hash)
  );
  if (!isAuthorized) {
    return {
      statusCode: 401,
      body: {
        ok: false,
        error: 'Device key tidak cocok. Daftarkan Device Key di menu Pimpinan atau env RFID_DEVICE_KEY.',
      },
    };
  }

  try {
    const tapResult = await recordRfidTapToFirestore({
      db,
      cfg,
      uid,
      nama,
      bagian,
      keterangan,
      jk,
      source: 'esp8266_rfid',
    });

    if (!tapResult.ok) {
      return {
        statusCode: tapResult.statusCode,
        body: { ok: false, error: tapResult.error },
      };
    }

    return {
      statusCode: 200,
      body: {
        ok: true,
        id: tapResult.logId,
        uid: tapResult.uid,
        nama: tapResult.nama,
        shift: tapResult.shift,
        tapType: tapResult.tapType,
        status: tapResult.status,
        lateMinutes: tapResult.lateMinutes,
        dateISO: tapResult.dateISO,
        timeWIB: tapResult.timeWIB,
        message: tapResult.lcdMessage,
        whatsappSent: tapResult.whatsappSent,
        whatsappStatus: tapResult.whatsappStatus,
        ...(tapResult.whatsappReason ? { whatsappReason: tapResult.whatsappReason } : {}),
      },
    };
  } catch (err) {
    return {
      statusCode: 500,
      body: { ok: false, error: formatRfidAdminError(err) },
    };
  }
}

async function verifyPimpinanCaller(
  headers: Record<string, string | string[] | undefined> | undefined
): Promise<
  | { ok: true; uid: string; email: string }
  | { ok: false; statusCode: number; error: string }
> {
  const rawAuth =
    typeof headers?.authorization === 'string'
      ? headers.authorization
      : Array.isArray(headers?.authorization)
        ? headers.authorization[0] || ''
        : '';
  const match = /^Bearer\s+(.+)$/i.exec(rawAuth.trim());
  const idToken = match ? match[1].trim() : '';
  if (!idToken) {
    return {
      ok: false,
      statusCode: 401,
      error: 'Token autentikasi Firebase wajib disertakan.',
    };
  }

  let uid = '';
  let email = '';
  try {
    const mainAuthApp = getMainAuthApp();
    // verifyIdToken(token) without checkRevoked needs no IAM and works on Starter Tier
    const decoded = await getAuth(mainAuthApp).verifyIdToken(idToken);
    if (decoded.email_verified !== true || typeof decoded.email !== 'string') {
      return {
        ok: false,
        statusCode: 403,
        error: 'Email akun belum terverifikasi.',
      };
    }
    uid = decoded.uid;
    email = decoded.email.trim().toLowerCase();
  } catch {
    return {
      ok: false,
      statusCode: 401,
      error: 'Token autentikasi Firebase tidak valid atau kedaluwarsa.',
    };
  }

  // Verify caller's own allowed_accounts document on main project using their own ID token
  const { projectId, databaseId } = getMainFirebaseInfo();
  const accountId = toAllowedAccountIdServer(email);
  const restUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(databaseId)}/documents/allowed_accounts/${encodeURIComponent(accountId)}`;
  try {
    const res = await fetch(restUrl, {
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });
    if (!res.ok) {
      return {
        ok: false,
        statusCode: 403,
        error: 'Akses khusus akun Pimpinan yang aktif.',
      };
    }
    const docJson = (await res.json()) as {
      fields?: Record<
        string,
        { stringValue?: string; booleanValue?: boolean } | undefined
      >;
    };
    const isActive = docJson.fields?.active?.booleanValue === true;
    const roleVal = docJson.fields?.role?.stringValue || '';
    const docEmail = (docJson.fields?.email?.stringValue || '').toLowerCase();
    if (!isActive || roleVal !== 'pimpinan' || docEmail !== email) {
      return {
        ok: false,
        statusCode: 403,
        error: 'Akses menu Absensi RFID dibatasi khusus untuk role Pimpinan.',
      };
    }
  } catch {
    return {
      ok: false,
      statusCode: 500,
      error: 'Gagal memverifikasi role Pimpinan akun Anda.',
    };
  }

  return { ok: true, uid, email };
}

export async function processRfidManageRequest(
  req: AbsensiApiRequest
): Promise<AbsensiApiResponse> {
  if ((req.method || '').toUpperCase() !== 'POST') {
    return {
      statusCode: 405,
      body: { ok: false, error: 'Method not allowed. Use POST.' },
    };
  }

  const caller = await verifyPimpinanCaller(req.headers);
  if (!caller.ok) {
    return {
      statusCode: caller.statusCode,
      body: { ok: false, error: caller.error },
    };
  }

  const parsed = parseRequestBody(req);
  if (!parsed.data) {
    return {
      statusCode: parsed.error?.statusCode ?? 400,
      body: { ok: false, error: parsed.error?.message ?? 'Body JSON tidak valid.' },
    };
  }

  let db: Firestore;
  try {
    db = getRfidFirestore();
  } catch (err) {
    return {
      statusCode: 500,
      body: { ok: false, error: formatRfidAdminError(err) },
    };
  }

  const body = parsed.data;
  const action = sanitizeString(body.action, 40);

  try {
    if (action === 'loadAll') {
      const monthKey = /^\d{4}-\d{2}$/.test(String(body.monthKey || ''))
        ? String(body.monthKey)
        : getJakartaClockParts(Date.now()).monthKey;

      const [logsSnap, cardsSnap, cfg] = await Promise.all([
        db
          .collection('pimpinan_rfid_logs')
          .where('monthKey', '==', monthKey)
          .limit(500)
          .get(),
        db.collection('pimpinan_rfid_cards').limit(250).get(),
        readRfidConfigDoc(db),
      ]);

      const logs = logsSnap.docs
        .map((d) => {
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
            timestampMs: typeof data.timestampMs === 'number' ? data.timestampMs : 0,
            shift: data.shift === 'Pagi' || data.shift === 'Siang' || data.shift === 'Malam' ? data.shift : 'Non',
            tapType: data.tapType === 'PULANG' ? 'PULANG' : 'MASUK',
            status:
              data.status === 'TERLAMBAT' || data.status === 'VIP' || data.status === 'PULANG'
                ? data.status
                : 'ONTIME',
            lateMinutes: typeof data.lateMinutes === 'number' ? data.lateMinutes : 0,
            isVip: Boolean(data.isVip),
            ...(typeof data.employeeId === 'string' && data.employeeId
              ? { employeeId: data.employeeId }
              : {}),
            source: typeof data.source === 'string' && data.source ? data.source : 'esp8266_rfid',
          };
        })
        .sort((a, b) => b.timestampMs - a.timestampMs);

      const cards = cardsSnap.docs
        .map((d) => {
          const data = d.data();
          const rawShift = data.shiftOverride;
          const shiftOverride =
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
            ...(typeof data.employeeId === 'string' && data.employeeId
              ? { employeeId: data.employeeId }
              : {}),
            ...(typeof data.lastTapDateISO === 'string'
              ? { lastTapDateISO: data.lastTapDateISO }
              : {}),
            ...(typeof data.lastTapTimeWIB === 'string'
              ? { lastTapTimeWIB: data.lastTapTimeWIB }
              : {}),
            ...(typeof data.lastTapStatus === 'string'
              ? { lastTapStatus: data.lastTapStatus }
              : {}),
            totalTaps: typeof data.totalTaps === 'number' ? data.totalTaps : 0,
          };
        })
        .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));

      return {
        statusCode: 200,
        body: {
          ok: true,
          logs,
          cards,
          exists: cfg.exists,
          config: {
            id: 'settings',
            shiftConfig: cfg.shiftConfig,
            deviceKeys: cfg.deviceKeys,
            fonnteConfig: cfg.fonnteConfig,
            updatedByUid: cfg.updatedByUid || caller.uid,
            updatedByEmail: cfg.updatedByEmail || caller.email,
          },
        },
      };
    }

    if (action === 'saveConfig') {
      const rawCfg = (body.config ?? {}) as Record<string, unknown>;
      const sc = (rawCfg.shiftConfig ?? {}) as Partial<RfidShiftCutoffConfig>;
      const rawKeys = Array.isArray(rawCfg.deviceKeys) ? rawCfg.deviceKeys : [];
      const rawFonnte = (rawCfg.fonnteConfig ?? {}) as {
        enabled?: unknown;
        target?: unknown;
        token?: unknown;
      };

      const cleanKeys = rawKeys
        .slice(0, 20)
        .filter(
          (k): k is Record<string, unknown> =>
            Boolean(k) &&
            typeof k === 'object' &&
            typeof (k as { id?: unknown }).id === 'string' &&
            typeof (k as { keyHash?: unknown }).keyHash === 'string' &&
            (k as { keyHash: string }).keyHash.length === 64
        )
        .map((k) => ({
          id: String(k.id).slice(0, 64),
          label: typeof k.label === 'string' ? k.label.slice(0, 80) : 'Mesin RFID',
          keyHash: String(k.keyHash),
          last4: typeof k.last4 === 'string' ? k.last4.slice(0, 8) : '****',
          active: k.active !== false,
          createdAtISO:
            typeof k.createdAtISO === 'string'
              ? k.createdAtISO.slice(0, 40)
              : new Date().toISOString(),
        }));

      const cleanTarget =
        typeof rawFonnte.target === 'string' ? sanitizeFonnteTarget(rawFonnte.target) : '';
      const cleanToken =
        typeof rawFonnte.token === 'string' ? rawFonnte.token.trim().slice(0, 256) : '';

      const ref = db.collection('pimpinan_rfid_config').doc('settings');
      const existingSnap = await ref.get();

      const payload: Record<string, unknown> = {
        id: 'settings',
        shiftConfig: {
          pagiStartHour:
            typeof sc.pagiStartHour === 'number'
              ? sc.pagiStartHour
              : DEFAULT_SHIFT_CUTOFF.pagiStartHour,
          pagiCutoff:
            typeof sc.pagiCutoff === 'string'
              ? sc.pagiCutoff
              : DEFAULT_SHIFT_CUTOFF.pagiCutoff,
          siangStartHour:
            typeof sc.siangStartHour === 'number'
              ? sc.siangStartHour
              : DEFAULT_SHIFT_CUTOFF.siangStartHour,
          siangCutoff:
            typeof sc.siangCutoff === 'string'
              ? sc.siangCutoff
              : DEFAULT_SHIFT_CUTOFF.siangCutoff,
          malamStartHour:
            typeof sc.malamStartHour === 'number'
              ? sc.malamStartHour
              : DEFAULT_SHIFT_CUTOFF.malamStartHour,
          malamCutoff:
            typeof sc.malamCutoff === 'string'
              ? sc.malamCutoff
              : DEFAULT_SHIFT_CUTOFF.malamCutoff,
          malamEndHour:
            typeof sc.malamEndHour === 'number'
              ? sc.malamEndHour
              : DEFAULT_SHIFT_CUTOFF.malamEndHour,
          pulangMinGapMinutes:
            typeof sc.pulangMinGapMinutes === 'number'
              ? sc.pulangMinGapMinutes
              : DEFAULT_SHIFT_CUTOFF.pulangMinGapMinutes,
        },
        deviceKeys: cleanKeys,
        fonnteConfig: {
          enabled: rawFonnte.enabled !== false,
          target: cleanTarget,
          ...(cleanToken ? { token: cleanToken } : {}),
        },
        updatedByUid: caller.uid,
        updatedByEmail: caller.email,
        updatedAt: FieldValue.serverTimestamp(),
        ...(!existingSnap.exists ? { createdAt: FieldValue.serverTimestamp() } : {}),
      };

      await ref.set(payload, { merge: true });
      return { statusCode: 200, body: { ok: true } };
    }

    if (action === 'upsertCard') {
      const rawCard = (body.card ?? {}) as Record<string, unknown>;
      const cleanUid = sanitizeCardUid(String(rawCard.uid || ''));
      if (!cleanUid) {
        return { statusCode: 400, body: { ok: false, error: 'UID kartu RFID tidak valid.' } };
      }
      const ref = db.collection('pimpinan_rfid_cards').doc(cleanUid);
      const existingSnap = await ref.get();

      const shiftOverride =
        rawCard.shiftOverride === 'Pagi' ||
        rawCard.shiftOverride === 'Siang' ||
        rawCard.shiftOverride === 'Malam'
          ? rawCard.shiftOverride
          : 'AUTO';

      const cleanCard = {
        uid: cleanUid,
        nama: sanitizeString(rawCard.nama, 120) || cleanUid,
        bagian: sanitizeString(rawCard.bagian, 80),
        keterangan: sanitizeString(rawCard.keterangan, 120),
        jk: sanitizeString(rawCard.jk, 20),
        isVip: Boolean(rawCard.isVip),
        active: rawCard.active !== false,
        shiftOverride,
        ...(typeof rawCard.employeeId === 'string' && rawCard.employeeId.trim()
          ? { employeeId: rawCard.employeeId.trim().slice(0, 64) }
          : {}),
        totalTaps: typeof rawCard.totalTaps === 'number' ? rawCard.totalTaps : 0,
        ...(typeof rawCard.lastTapDateISO === 'string'
          ? { lastTapDateISO: rawCard.lastTapDateISO }
          : {}),
        ...(typeof rawCard.lastTapTimeWIB === 'string'
          ? { lastTapTimeWIB: rawCard.lastTapTimeWIB }
          : {}),
        ...(typeof rawCard.lastTapStatus === 'string'
          ? { lastTapStatus: rawCard.lastTapStatus }
          : {}),
      };

      await ref.set(
        {
          ...cleanCard,
          ...(rawCard.employeeId ? {} : { employeeId: FieldValue.delete() }),
          updatedAt: FieldValue.serverTimestamp(),
          ...(!existingSnap.exists ? { createdAt: FieldValue.serverTimestamp() } : {}),
        },
        { merge: true }
      );
      return { statusCode: 200, body: { ok: true, card: cleanCard } };
    }

    if (action === 'deleteCard') {
      const cleanUid = sanitizeCardUid(String(body.uid || ''));
      if (!cleanUid) {
        return { statusCode: 400, body: { ok: false, error: 'UID kartu tidak valid.' } };
      }
      await db.collection('pimpinan_rfid_cards').doc(cleanUid).delete();
      return { statusCode: 200, body: { ok: true } };
    }

    if (action === 'deleteLog') {
      const logId = sanitizeString(body.logId, 128);
      if (!logId || !/^[a-zA-Z0-9_-]+$/.test(logId)) {
        return { statusCode: 400, body: { ok: false, error: 'ID log tidak valid.' } };
      }
      await db.collection('pimpinan_rfid_logs').doc(logId).delete();
      return { statusCode: 200, body: { ok: true } };
    }

    if (action === 'simulateTap') {
      const uid = sanitizeCardUid(sanitizeString(body.uid, 64)) || 'TEST001';
      const nama = sanitizeString(body.nama, 120) || 'Uji Coba Mesin';
      const bagian = sanitizeString(body.bagian, 80);
      const keterangan = sanitizeString(body.keterangan, 120) || 'Simulasi Pimpinan';
      const jk = sanitizeString(body.jk, 20) || 'L';

      const cfg = await readRfidConfigDoc(db);
      const tapResult = await recordRfidTapToFirestore({
        db,
        cfg,
        uid,
        nama,
        bagian,
        keterangan,
        jk,
        source: 'pimpinan_web',
      });

      if (!tapResult.ok) {
        return {
          statusCode: tapResult.statusCode,
          body: { ok: false, error: tapResult.error },
        };
      }

      return {
        statusCode: 200,
        body: {
          ok: true,
          id: tapResult.logId,
          uid: tapResult.uid,
          nama: tapResult.nama,
          shift: tapResult.shift,
          tapType: tapResult.tapType,
          status: tapResult.status,
          lateMinutes: tapResult.lateMinutes,
          dateISO: tapResult.dateISO,
          timeWIB: tapResult.timeWIB,
          message: tapResult.lcdMessage,
          whatsappSent: tapResult.whatsappSent,
          whatsappStatus: tapResult.whatsappStatus,
          ...(tapResult.whatsappReason ? { whatsappReason: tapResult.whatsappReason } : {}),
        },
      };
    }

    return {
      statusCode: 400,
      body: { ok: false, error: 'Action RFID tidak dikenali.' },
    };
  } catch (err) {
    return {
      statusCode: 500,
      body: { ok: false, error: formatRfidAdminError(err) },
    };
  }
}
