import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const DEFAULT_SHIFT_CUTOFF = {
  pagiStartHour: 5,
  pagiCutoff: '08:10',
  siangStartHour: 11,
  siangCutoff: '12:10',
  malamStartHour: 13,
  malamCutoff: '14:10',
  malamEndHour: 22,
  pulangMinGapMinutes: 90,
};

const DEFAULT_MAIN_PROJECT_ID = 'sustained-calling-xg33w';
const DEFAULT_MAIN_DATABASE_ID =
  'ai-studio-penyetan234super-27876079-832e-48b9-9567-32951596abf9';
const DEFAULT_RFID_PROJECT_ID = 'rfid-8a02b';

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

/** @type {{ certs: Record<string, string>; expiresAtMs: number; fetchedAtMs: number }} */
let cachedGoogleCerts = { certs: {}, expiresAtMs: 0, fetchedAtMs: 0 };

/** @type {{ cacheKey: string; accessToken: string; expiresAtMs: number } | null} */
let cachedServiceToken = null;

function readMainFirebaseConfig() {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
      return parsed ?? {};
    }
  } catch {
    // Ignore local file read errors on Vercel / production
  }
  return {};
}

function getMainFirebaseInfo() {
  const localCfg = readMainFirebaseConfig();
  const projectId = String(
    process.env.FIREBASE_PROJECT_ID ||
      process.env.VITE_FIREBASE_PROJECT_ID ||
      localCfg.projectId ||
      DEFAULT_MAIN_PROJECT_ID
  ).trim();
  const databaseId = String(
    process.env.FIREBASE_FIRESTORE_DATABASE_ID ||
      process.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID ||
      localCfg.firestoreDatabaseId ||
      DEFAULT_MAIN_DATABASE_ID
  ).trim();
  return {
    projectId:
      projectId && projectId !== 'remixed-project-id'
        ? projectId
        : DEFAULT_MAIN_PROJECT_ID,
    databaseId:
      databaseId && databaseId !== 'remixed-firestore-database-id'
        ? databaseId
        : DEFAULT_MAIN_DATABASE_ID,
  };
}

function parseServiceAccountJson(rawInput) {
  let raw = String(rawInput || '').trim();
  if (!raw) return null;
  if (
    (raw.startsWith("'") && raw.endsWith("'")) ||
    (raw.startsWith('"') && raw.endsWith('"') && raw.slice(1, -1).trim().startsWith('{'))
  ) {
    raw = raw.slice(1, -1).trim();
  }
  let parsed = null;
  try {
    parsed = JSON.parse(raw);
  } catch {
    const escapedNewlines = raw.replace(/\r?\n/g, '\\n');
    try {
      parsed = JSON.parse(escapedNewlines);
    } catch {
      throw new Error(
        'Format JSON pada env RFID_FIREBASE_SERVICE_ACCOUNT_JSON tidak valid. Salin ulang isi utuh file .json dari Firebase Console.'
      );
    }
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Env RFID_FIREBASE_SERVICE_ACCOUNT_JSON bukan objek JSON yang valid.');
  }
  if (typeof parsed.private_key === 'string') {
    parsed.private_key = parsed.private_key.replace(/\\n/g, '\n');
  }
  return parsed;
}

function base64UrlEncode(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(String(input), 'utf8');
  return buf.toString('base64url');
}

function decodeJwtPartJson(part) {
  const jsonStr = Buffer.from(part, 'base64url').toString('utf8');
  return JSON.parse(jsonStr);
}

async function fetchGooglePublicCerts(forceRefresh = false) {
  const nowMs = Date.now();
  if (
    !forceRefresh &&
    cachedGoogleCerts.expiresAtMs > nowMs &&
    Object.keys(cachedGoogleCerts.certs).length > 0
  ) {
    return cachedGoogleCerts.certs;
  }

  const res = await fetch(GOOGLE_CERTS_URL);
  if (!res.ok) {
    throw new Error(`Gagal mengambil sertifikat publik Google (HTTP ${res.status}).`);
  }
  const certs = await res.json();
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = /max-age=(\d+)/i.exec(cacheControl);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  cachedGoogleCerts = {
    certs: certs && typeof certs === 'object' ? certs : {},
    expiresAtMs: nowMs + Math.max(60, maxAgeSec) * 1000,
    fetchedAtMs: nowMs,
  };
  return cachedGoogleCerts.certs;
}

async function verifyMainFirebaseIdToken(idToken, mainProjectId) {
  const parts = String(idToken || '').split('.');
  if (parts.length !== 3) {
    throw new Error('Token JWT tidak valid.');
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = decodeJwtPartJson(headerB64);
  const claims = decodeJwtPartJson(payloadB64);

  if (header?.alg !== 'RS256' || typeof header?.kid !== 'string' || !header.kid) {
    throw new Error('Algoritma atau key ID token tidak valid.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const expectedIss = `https://securetoken.google.com/${mainProjectId}`;
  if (
    claims?.aud !== mainProjectId ||
    claims?.iss !== expectedIss ||
    typeof claims?.sub !== 'string' ||
    !claims.sub ||
    claims.sub.length > 128 ||
    typeof claims?.exp !== 'number' ||
    claims.exp <= nowSec ||
    typeof claims?.iat !== 'number' ||
    claims.iat > nowSec + 300
  ) {
    throw new Error('Klaim token autentikasi tidak valid atau kedaluwarsa.');
  }

  let certs = await fetchGooglePublicCerts(false);
  let certPem = certs[header.kid];
  if (!certPem && Date.now() - cachedGoogleCerts.fetchedAtMs > 60_000) {
    certs = await fetchGooglePublicCerts(true);
    certPem = certs[header.kid];
  }
  if (!certPem) {
    throw new Error('Kunci penandatangan token tidak ditemukan.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const sigBuf = Buffer.from(sigB64, 'base64url');
  if (!verifier.verify(certPem, sigBuf)) {
    throw new Error('Tanda tangan token autentikasi tidak valid.');
  }

  return claims;
}

async function fetchMetadataServerToken() {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 1500);
  try {
    const res = await fetch(
      'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token',
      {
        headers: { 'Metadata-Flavor': 'Google' },
        signal: controller.signal,
      }
    );
    clearTimeout(timeoutId);
    if (!res.ok) return null;
    const data = await res.json();
    if (typeof data?.access_token === 'string' && data.access_token) {
      return {
        accessToken: data.access_token,
        expiresInSec: typeof data.expires_in === 'number' ? data.expires_in : 1800,
      };
    }
    return null;
  } catch {
    clearTimeout(timeoutId);
    return null;
  }
}

async function exchangeServiceAccountAccessToken(sa) {
  if (typeof sa.client_email !== 'string' || typeof sa.private_key !== 'string') {
    throw new Error(
      'Isi RFID_FIREBASE_SERVICE_ACCOUNT_JSON tidak lengkap (harus memuat client_email dan private_key).'
    );
  }
  const tokenUri =
    typeof sa.token_uri === 'string' && sa.token_uri.trim()
      ? sa.token_uri.trim()
      : 'https://oauth2.googleapis.com/token';

  const nowSec = Math.floor(Date.now() / 1000);
  const headerB64 = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payloadB64 = base64UrlEncode(
    JSON.stringify({
      iss: sa.client_email,
      sub: sa.client_email,
      aud: tokenUri,
      scope: 'https://www.googleapis.com/auth/datastore',
      iat: nowSec,
      exp: nowSec + 3600,
    })
  );

  const signingInput = `${headerB64}.${payloadB64}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  signer.end();
  const signatureB64 = signer.sign(sa.private_key).toString('base64url');
  const assertion = `${signingInput}.${signatureB64}`;

  const body = new URLSearchParams({
    grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
    assertion,
  }).toString();

  const res = await fetch(tokenUri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  if (!res.ok || !json?.access_token) {
    const detail = json?.error_description || json?.error || text.slice(0, 180);
    throw new Error(`Gagal otorisasi service account RFID: ${detail}`);
  }
  return {
    accessToken: String(json.access_token),
    expiresInSec: typeof json.expires_in === 'number' ? json.expires_in : 3600,
  };
}

async function getRfidFirestoreContext() {
  const saJson = String(
    process.env.RFID_FIREBASE_SERVICE_ACCOUNT_JSON ||
      process.env.FIREBASE_SERVICE_ACCOUNT_JSON ||
      ''
  ).trim();

  const parsedSa = saJson ? parseServiceAccountJson(saJson) : null;
  const saProjectId =
    parsedSa && typeof parsedSa.project_id === 'string'
      ? parsedSa.project_id.trim()
      : '';

  const projectId = String(
    process.env.RFID_FIREBASE_PROJECT_ID || saProjectId || DEFAULT_RFID_PROJECT_ID
  ).trim();

  const databaseId = String(
    process.env.RFID_FIREBASE_DATABASE_ID || '(default)'
  ).trim();

  const cacheKey = `${projectId}:${databaseId}:${parsedSa?.client_email || 'metadata'}`;
  const nowMs = Date.now();

  let accessToken = '';
  if (
    cachedServiceToken &&
    cachedServiceToken.cacheKey === cacheKey &&
    cachedServiceToken.expiresAtMs > nowMs + 120_000
  ) {
    accessToken = cachedServiceToken.accessToken;
  } else if (parsedSa) {
    const tokenRes = await exchangeServiceAccountAccessToken(parsedSa);
    cachedServiceToken = {
      cacheKey,
      accessToken: tokenRes.accessToken,
      expiresAtMs: nowMs + tokenRes.expiresInSec * 1000,
    };
    accessToken = tokenRes.accessToken;
  } else {
    const metaRes = await fetchMetadataServerToken();
    if (!metaRes) {
      throw new Error(
        'Env RFID_FIREBASE_SERVICE_ACCOUNT_JSON belum terbaca di server. Pastikan sudah diisi pada Environment Variables (Production & Preview) lalu lakukan Redeploy.'
      );
    }
    cachedServiceToken = {
      cacheKey,
      accessToken: metaRes.accessToken,
      expiresAtMs: nowMs + metaRes.expiresInSec * 1000,
    };
    accessToken = metaRes.accessToken;
  }

  const docNamePrefix = `projects/${projectId}/databases/${databaseId}/documents`;
  const baseUrl = `https://firestore.googleapis.com/v1/${docNamePrefix}`;
  return { projectId, databaseId, accessToken, docNamePrefix, baseUrl };
}

function toFirestoreValue(val) {
  if (val === null || val === undefined) {
    return { nullValue: null };
  }
  if (typeof val === 'boolean') {
    return { booleanValue: val };
  }
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return { integerValue: '0' };
    return Number.isInteger(val)
      ? { integerValue: String(val) }
      : { doubleValue: val };
  }
  if (typeof val === 'string') {
    return { stringValue: val };
  }
  if (Array.isArray(val)) {
    return {
      arrayValue: {
        values: val.map((item) => toFirestoreValue(item)),
      },
    };
  }
  if (typeof val === 'object') {
    return {
      mapValue: {
        fields: toFirestoreFields(val),
      },
    };
  }
  return { stringValue: String(val) };
}

function toFirestoreFields(obj) {
  /** @type {Record<string, unknown>} */
  const fields = {};
  for (const [k, v] of Object.entries(obj || {})) {
    if (v === undefined) continue;
    fields[k] = toFirestoreValue(v);
  }
  return fields;
}

function fromFirestoreValue(fv) {
  if (!fv || typeof fv !== 'object') return null;
  if ('stringValue' in fv) return fv.stringValue;
  if ('booleanValue' in fv) return fv.booleanValue;
  if ('integerValue' in fv) return Number(fv.integerValue);
  if ('doubleValue' in fv) return Number(fv.doubleValue);
  if ('timestampValue' in fv) return fv.timestampValue;
  if ('nullValue' in fv) return null;
  if ('arrayValue' in fv) {
    const vals = fv.arrayValue?.values;
    return Array.isArray(vals) ? vals.map(fromFirestoreValue) : [];
  }
  if ('mapValue' in fv) {
    return fromFirestoreFields(fv.mapValue?.fields || {});
  }
  return null;
}

function fromFirestoreFields(fields) {
  /** @type {Record<string, unknown>} */
  const out = {};
  if (!fields || typeof fields !== 'object') return out;
  for (const [k, fv] of Object.entries(fields)) {
    out[k] = fromFirestoreValue(fv);
  }
  return out;
}

function extractFirestoreRestError(statusCode, rawText) {
  try {
    const parsed = JSON.parse(rawText);
    const errObj = Array.isArray(parsed) ? parsed[0]?.error : parsed?.error;
    const msg = errObj?.message || rawText;
    const status = errObj?.status || '';
    return `${statusCode} ${status}: ${msg}`.trim();
  } catch {
    return `HTTP ${statusCode}: ${rawText.slice(0, 200)}`;
  }
}

async function firestoreGetDoc(ctx, collection, docId) {
  const url = `${ctx.baseUrl}/${collection}/${encodeURIComponent(docId)}`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${ctx.accessToken}` },
  });
  if (res.status === 404) {
    const text = await res.text();
    if (text.includes('does not exist') && text.includes('database')) {
      throw new Error(extractFirestoreRestError(res.status, text));
    }
    return { exists: false, data: {} };
  }
  const text = await res.text();
  if (!res.ok) {
    throw new Error(extractFirestoreRestError(res.status, text));
  }
  const doc = JSON.parse(text);
  return {
    exists: true,
    data: fromFirestoreFields(doc.fields || {}),
  };
}

async function firestoreListDocs(ctx, collection, pageSize = 250) {
  const url = `${ctx.baseUrl}/${collection}?pageSize=${pageSize}`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${ctx.accessToken}` },
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(extractFirestoreRestError(res.status, text));
  }
  const json = JSON.parse(text);
  const documents = Array.isArray(json?.documents) ? json.documents : [];
  return documents.map((doc) => ({
    id: String(doc.name || '').split('/').pop() || '',
    data: fromFirestoreFields(doc.fields || {}),
  }));
}

async function firestoreRunEqQuery(ctx, collection, fieldPath, stringValue, limit = 500) {
  const url = `${ctx.baseUrl}:runQuery`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${ctx.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: collection }],
        where: {
          fieldFilter: {
            field: { fieldPath },
            op: 'EQUAL',
            value: { stringValue },
          },
        },
        limit,
      },
    }),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(extractFirestoreRestError(res.status, text));
  }
  const rows = JSON.parse(text);
  if (!Array.isArray(rows)) return [];
  return rows
    .filter((r) => Boolean(r?.document))
    .map((r) => ({
      id: String(r.document.name || '').split('/').pop() || '',
      data: fromFirestoreFields(r.document.fields || {}),
    }));
}

async function firestoreCommitWrite(ctx, write) {
  const url = `${ctx.baseUrl}:commit`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${ctx.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ writes: [write] }),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(extractFirestoreRestError(res.status, text));
  }
}

async function firestoreDeleteDoc(ctx, collection, docId) {
  const url = `${ctx.baseUrl}/${collection}/${encodeURIComponent(docId)}`;
  const res = await fetch(url, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${ctx.accessToken}` },
  });
  if (res.status === 404) return;
  const text = await res.text();
  if (!res.ok) {
    throw new Error(extractFirestoreRestError(res.status, text));
  }
}

function sha256Hex(value) {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function timingSafeHashMatch(candidateHashHex, targetHashHex) {
  if (
    !/^[0-9a-f]{64}$/i.test(candidateHashHex) ||
    !/^[0-9a-f]{64}$/i.test(targetHashHex)
  ) {
    return false;
  }
  const a = Buffer.from(candidateHashHex.toLowerCase(), 'hex');
  const b = Buffer.from(targetHashHex.toLowerCase(), 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function sanitizeCardUid(raw) {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 64);
}

function sanitizeString(val, maxLen) {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function sanitizeFonnteTarget(raw) {
  return raw
    .trim()
    .replace(/[^0-9a-zA-Z@.,_+\-]/g, '')
    .slice(0, 120);
}

function parseCutoffMinutes(hhmm, fallbackMinutes) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '').trim());
  if (!m) return fallbackMinutes;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (
    !Number.isFinite(h) ||
    !Number.isFinite(min) ||
    h < 0 ||
    h > 23 ||
    min < 0 ||
    min > 59
  ) {
    return fallbackMinutes;
  }
  return h * 60 + min;
}

function getJakartaClockParts(nowMs) {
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
  /** @type {Record<string, string>} */
  const map = {};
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

function toAllowedAccountIdServer(email) {
  return email
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_')
    .slice(0, 128);
}

function buildFonnteAttendanceMessage(params) {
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

async function sendFonnteNotification(settings, message) {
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
    let parsed = null;
    try {
      parsed = JSON.parse(rawText);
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

function parseRequestBody(req) {
  if (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) {
    return { data: req.body };
  }
  const raw =
    typeof req.body === 'string' && req.body.trim().length > 0
      ? req.body
      : typeof req.rawBody === 'string' && req.rawBody.trim().length > 0
        ? req.rawBody
        : '';

  if (!raw) {
    return {
      data: null,
      error: { statusCode: 400, message: 'Body JSON tidak ditemukan.' },
    };
  }
  if (raw.length > 16384) {
    return {
      data: null,
      error: { statusCode: 413, message: 'Payload terlalu besar.' },
    };
  }
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return { data: parsed };
    }
    return {
      data: null,
      error: { statusCode: 400, message: 'Format JSON tidak valid.' },
    };
  } catch {
    return {
      data: null,
      error: { statusCode: 400, message: 'Format JSON tidak valid.' },
    };
  }
}

async function readRfidConfigDoc(ctx) {
  const cfgSnap = await firestoreGetDoc(ctx, 'pimpinan_rfid_config', 'settings');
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
  const cfgData = cfgSnap.data ?? {};
  const sc = cfgData.shiftConfig ?? {};
  const rawKeys = Array.isArray(cfgData.deviceKeys) ? cfgData.deviceKeys : [];
  const rawFonnte = cfgData.fonnteConfig ?? {};

  return {
    exists: true,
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
    deviceKeys: rawKeys
      .filter(
        (entry) =>
          Boolean(entry) &&
          typeof entry === 'object' &&
          typeof entry.id === 'string' &&
          typeof entry.keyHash === 'string' &&
          entry.keyHash.length === 64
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

async function recordRfidTapToFirestore(params) {
  const { ctx, cfg, uid, nama, bagian, keterangan, jk, source } = params;
  const shiftConfig = cfg.shiftConfig;

  const nowMs = Date.now();
  const { dateISO, monthKey, timeWIB, hour, minute } = getJakartaClockParts(nowMs);
  const currentMinOfDay = hour * 60 + minute;

  const cardSnap = await firestoreGetDoc(ctx, 'pimpinan_rfid_cards', uid);
  const cardData = cardSnap.exists ? cardSnap.data : undefined;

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

  const todayRows = await firestoreRunEqQuery(
    ctx,
    'pimpinan_rfid_logs',
    'dateISO',
    dateISO,
    500
  );
  const sameCardTapsToday = todayRows
    .map((d) => d.data)
    .filter((d) => d.uid === uid && typeof d.timestampMs === 'number')
    .sort((a, b) => a.timestampMs - b.timestampMs);

  let tapType = 'MASUK';
  if (sameCardTapsToday.length > 0) {
    const firstTapMs = sameCardTapsToday[0].timestampMs;
    const gapMinutes = (nowMs - firstTapMs) / 60000;
    if (gapMinutes >= shiftConfig.pulangMinGapMinutes) {
      tapType = 'PULANG';
    }
  }

  let shift = 'Non';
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

  let status = 'ONTIME';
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
  /** @type {Record<string, unknown>} */
  const logDoc = {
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
  };
  if (resolvedEmployeeId) {
    logDoc.employeeId = resolvedEmployeeId;
  }

  await firestoreCommitWrite(ctx, {
    update: {
      name: `${ctx.docNamePrefix}/pimpinan_rfid_logs/${encodeURIComponent(logId)}`,
      fields: toFirestoreFields(logDoc),
    },
    updateTransforms: [
      { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
      { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
    ],
  });

  if (cardSnap.exists) {
    await firestoreCommitWrite(ctx, {
      update: {
        name: `${ctx.docNamePrefix}/pimpinan_rfid_cards/${encodeURIComponent(uid)}`,
        fields: toFirestoreFields({
          lastTapDateISO: dateISO,
          lastTapTimeWIB: timeWIB,
          lastTapStatus: status,
        }),
      },
      updateMask: {
        fieldPaths: ['lastTapDateISO', 'lastTapTimeWIB', 'lastTapStatus'],
      },
      updateTransforms: [
        { fieldPath: 'totalTaps', increment: { integerValue: '1' } },
        { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
      ],
    });
  } else {
    await firestoreCommitWrite(ctx, {
      update: {
        name: `${ctx.docNamePrefix}/pimpinan_rfid_cards/${encodeURIComponent(uid)}`,
        fields: toFirestoreFields({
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
        }),
      },
      updateTransforms: [
        { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
        { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
      ],
    });
  }

  const fonnteSettings = {
    enabled: cfg.fonnteConfig.enabled,
    token: String(process.env.FONNTE_TOKEN || cfg.fonnteConfig.token || '').trim(),
    target: sanitizeFonnteTarget(
      String(process.env.FONNTE_TARGET || cfg.fonnteConfig.target || '')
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

function formatRfidAdminError(err) {
  const msg = err instanceof Error ? err.message : 'Gagal mengakses database RFID.';
  if (msg.includes('NOT_FOUND') || msg.includes('does not exist')) {
    return 'Database Firestore di proyek rfid-8a02b belum dibuat. Buka Firebase Console (rfid-8a02b) -> Firestore Database -> Create database.';
  }
  if (msg.includes('Could not load the default credentials')) {
    return 'Env RFID_FIREBASE_SERVICE_ACCOUNT_JSON belum terbaca di server. Pastikan sudah diisi pada Environment Variables (Production & Preview) lalu lakukan Redeploy.';
  }
  if (msg.includes('PERMISSION_DENIED')) {
    return 'Service account belum memiliki izin Firestore (Cloud Datastore User) di proyek rfid-8a02b, atau env RFID_FIREBASE_SERVICE_ACCOUNT_JSON berasal dari proyek berbeda.';
  }
  return msg;
}

/**
 * @param {{ method?: string; body?: unknown; rawBody?: string; headers?: Record<string, string | string[] | undefined> }} req
 * @returns {Promise<{ statusCode: number; body: Record<string, unknown> }>}
 */
export async function processRfidAbsensiRequest(req) {
  try {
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

    const ctx = await getRfidFirestoreContext();
    const cfg = await readRfidConfigDoc(ctx);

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
          error:
            'Device key tidak cocok. Daftarkan Device Key di menu Pimpinan atau env RFID_DEVICE_KEY.',
        },
      };
    }

    const tapResult = await recordRfidTapToFirestore({
      ctx,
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
        statusCode: tapResult.statusCode ?? 403,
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

async function verifyPimpinanCaller(headers) {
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

  const { projectId, databaseId } = getMainFirebaseInfo();
  let uid = '';
  let email = '';
  try {
    const decoded = await verifyMainFirebaseIdToken(idToken, projectId);
    if (decoded.email_verified !== true || typeof decoded.email !== 'string') {
      return {
        ok: false,
        statusCode: 403,
        error: 'Email akun belum terverifikasi.',
      };
    }
    uid = decoded.sub;
    email = decoded.email.trim().toLowerCase();
  } catch {
    return {
      ok: false,
      statusCode: 401,
      error: 'Token autentikasi Firebase tidak valid atau kedaluwarsa.',
    };
  }

  try {
    const accountId = toAllowedAccountIdServer(email);
    const restUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(databaseId)}/documents/allowed_accounts/${encodeURIComponent(accountId)}`;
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
    const docJson = await res.json();
    const isActive = docJson?.fields?.active?.booleanValue === true;
    const roleVal = docJson?.fields?.role?.stringValue || '';
    const docEmail = String(docJson?.fields?.email?.stringValue || '').toLowerCase();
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

/**
 * @param {{ method?: string; body?: unknown; rawBody?: string; headers?: Record<string, string | string[] | undefined> }} req
 * @returns {Promise<{ statusCode: number; body: Record<string, unknown> }>}
 */
export async function processRfidManageRequest(req) {
  try {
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

    const ctx = await getRfidFirestoreContext();
    const body = parsed.data;
    const action = sanitizeString(body.action, 40);

    if (action === 'loadAll') {
      const monthKey = /^\d{4}-\d{2}$/.test(String(body.monthKey || ''))
        ? String(body.monthKey)
        : getJakartaClockParts(Date.now()).monthKey;

      const [logRows, cardRows, cfg] = await Promise.all([
        firestoreRunEqQuery(ctx, 'pimpinan_rfid_logs', 'monthKey', monthKey, 500),
        firestoreListDocs(ctx, 'pimpinan_rfid_cards', 250),
        readRfidConfigDoc(ctx),
      ]);

      const logs = logRows
        .map((d) => {
          const data = d.data;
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
            shift:
              data.shift === 'Pagi' || data.shift === 'Siang' || data.shift === 'Malam'
                ? data.shift
                : 'Non',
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
            source:
              typeof data.source === 'string' && data.source
                ? data.source
                : 'esp8266_rfid',
          };
        })
        .sort((a, b) => b.timestampMs - a.timestampMs);

      const cards = cardRows
        .map((d) => {
          const data = d.data;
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
      const rawCfg = body.config ?? {};
      const sc = rawCfg.shiftConfig ?? {};
      const rawKeys = Array.isArray(rawCfg.deviceKeys) ? rawCfg.deviceKeys : [];
      const rawFonnte = rawCfg.fonnteConfig ?? {};

      const cleanKeys = rawKeys
        .slice(0, 20)
        .filter(
          (k) =>
            Boolean(k) &&
            typeof k === 'object' &&
            typeof k.id === 'string' &&
            typeof k.keyHash === 'string' &&
            k.keyHash.length === 64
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

      const existingSnap = await firestoreGetDoc(ctx, 'pimpinan_rfid_config', 'settings');

      const payload = {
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
      };

      const fieldPaths = [
        'id',
        'shiftConfig',
        'deviceKeys',
        'fonnteConfig.enabled',
        'fonnteConfig.target',
        ...(cleanToken ? ['fonnteConfig.token'] : []),
        'updatedByUid',
        'updatedByEmail',
      ];
      const updateTransforms = [
        { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
        ...(!existingSnap.exists
          ? [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }]
          : []),
      ];

      await firestoreCommitWrite(ctx, {
        update: {
          name: `${ctx.docNamePrefix}/pimpinan_rfid_config/settings`,
          fields: toFirestoreFields(payload),
        },
        updateMask: { fieldPaths },
        updateTransforms,
      });

      return { statusCode: 200, body: { ok: true } };
    }

    if (action === 'upsertCard') {
      const rawCard = body.card ?? {};
      const cleanUid = sanitizeCardUid(String(rawCard.uid || ''));
      if (!cleanUid) {
        return {
          statusCode: 400,
          body: { ok: false, error: 'UID kartu RFID tidak valid.' },
        };
      }
      const existingSnap = await firestoreGetDoc(ctx, 'pimpinan_rfid_cards', cleanUid);

      const shiftOverride =
        rawCard.shiftOverride === 'Pagi' ||
        rawCard.shiftOverride === 'Siang' ||
        rawCard.shiftOverride === 'Malam'
          ? rawCard.shiftOverride
          : 'AUTO';

      const employeeId =
        typeof rawCard.employeeId === 'string' && rawCard.employeeId.trim()
          ? rawCard.employeeId.trim().slice(0, 64)
          : '';

      const cleanCard = {
        uid: cleanUid,
        nama: sanitizeString(rawCard.nama, 120) || cleanUid,
        bagian: sanitizeString(rawCard.bagian, 80),
        keterangan: sanitizeString(rawCard.keterangan, 120),
        jk: sanitizeString(rawCard.jk, 20),
        isVip: Boolean(rawCard.isVip),
        active: rawCard.active !== false,
        shiftOverride,
        ...(employeeId ? { employeeId } : {}),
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

      const fieldPaths = [
        'uid',
        'nama',
        'bagian',
        'keterangan',
        'jk',
        'isVip',
        'active',
        'shiftOverride',
        'employeeId',
        'totalTaps',
        ...(typeof rawCard.lastTapDateISO === 'string' ? ['lastTapDateISO'] : []),
        ...(typeof rawCard.lastTapTimeWIB === 'string' ? ['lastTapTimeWIB'] : []),
        ...(typeof rawCard.lastTapStatus === 'string' ? ['lastTapStatus'] : []),
      ];
      const updateTransforms = [
        { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
        ...(!existingSnap.exists
          ? [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }]
          : []),
      ];

      await firestoreCommitWrite(ctx, {
        update: {
          name: `${ctx.docNamePrefix}/pimpinan_rfid_cards/${encodeURIComponent(cleanUid)}`,
          fields: toFirestoreFields(cleanCard),
        },
        updateMask: { fieldPaths },
        updateTransforms,
      });

      return { statusCode: 200, body: { ok: true, card: cleanCard } };
    }

    if (action === 'deleteCard') {
      const cleanUid = sanitizeCardUid(String(body.uid || ''));
      if (!cleanUid) {
        return {
          statusCode: 400,
          body: { ok: false, error: 'UID kartu tidak valid.' },
        };
      }
      await firestoreDeleteDoc(ctx, 'pimpinan_rfid_cards', cleanUid);
      return { statusCode: 200, body: { ok: true } };
    }

    if (action === 'deleteLog') {
      const logId = sanitizeString(body.logId, 128);
      if (!logId || !/^[a-zA-Z0-9_-]+$/.test(logId)) {
        return {
          statusCode: 400,
          body: { ok: false, error: 'ID log tidak valid.' },
        };
      }
      await firestoreDeleteDoc(ctx, 'pimpinan_rfid_logs', logId);
      return { statusCode: 200, body: { ok: true } };
    }

    if (action === 'simulateTap') {
      const uid = sanitizeCardUid(sanitizeString(body.uid, 64)) || 'TEST001';
      const nama = sanitizeString(body.nama, 120) || 'Uji Coba Mesin';
      const bagian = sanitizeString(body.bagian, 80);
      const keterangan = sanitizeString(body.keterangan, 120) || 'Simulasi Pimpinan';
      const jk = sanitizeString(body.jk, 20) || 'L';

      const cfg = await readRfidConfigDoc(ctx);
      const tapResult = await recordRfidTapToFirestore({
        ctx,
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
          statusCode: tapResult.statusCode ?? 403,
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
