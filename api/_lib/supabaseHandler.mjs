import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const BOOTSTRAPPED_ADMIN_EMAIL = 'barokah234.hrd@gmail.com';
const DEFAULT_MAIN_PROJECT_ID = 'sustained-calling-xg33w';
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

const VALID_ROLES = new Set(['user', 'admin', 'pimpinan', 'kasir', 'karyawan']);
const VALID_CONFIG_TYPES = new Set([
  'daftar_harga',
  'hpp_sayuran',
  'hpp_sambal',
  'hpp_lauk',
  'hpp_naskot',
  'sync_meta',
]);
const MONTH_KEY_RE = /^\d{4}-\d{2}$/;
const SAFE_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

/** @type {{ certs: Record<string, string>; expiresAtMs: number; fetchedAtMs: number }} */
let cachedGoogleCerts = { certs: {}, expiresAtMs: 0, fetchedAtMs: 0 };

function readMainFirebaseConfig() {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      return JSON.parse(fs.readFileSync(configPath, 'utf-8')) ?? {};
    }
  } catch {
    // Ignore local config read errors in serverless runtime
  }
  return {};
}

function getMainFirebaseProjectId() {
  const localCfg = readMainFirebaseConfig();
  const projectId = String(
    process.env.FIREBASE_PROJECT_ID ||
      process.env.VITE_FIREBASE_PROJECT_ID ||
      localCfg.projectId ||
      DEFAULT_MAIN_PROJECT_ID
  ).trim();
  return projectId && projectId !== 'remixed-project-id'
    ? projectId
    : DEFAULT_MAIN_PROJECT_ID;
}

function isDisallowedHost(hostname) {
  const lower = hostname.trim().toLowerCase();
  if (!lower) return true;
  if (lower === 'localhost' || lower.endsWith('.localhost') || lower.endsWith('.local')) {
    return true;
  }
  if (lower === '169.254.169.254' || lower === '0.0.0.0' || lower === '::1') {
    return true;
  }
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(lower);
  if (ipv4) {
    const a = Number(ipv4[1]);
    const b = Number(ipv4[2]);
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
  }
  return false;
}

function getSupabaseServerConfig() {
  const rawUrl = String(process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const serviceKey = String(
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || ''
  ).trim();
  const rawPhase = Number(process.env.SUPABASE_MIGRATION_PHASE || '1');
  const phase = Number.isFinite(rawPhase)
    ? Math.max(0, Math.min(3, Math.floor(rawPhase)))
    : 1;

  if (!rawUrl || !serviceKey || phase === 0) {
    return { configured: false, url: '', serviceKey: '', phase: 0, keyKind: 'missing' };
  }

  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { configured: false, url: '', serviceKey: '', phase: 0, keyKind: 'invalid_url' };
  }

  if (parsed.protocol !== 'https:' || isDisallowedHost(parsed.hostname)) {
    return { configured: false, url: '', serviceKey: '', phase: 0, keyKind: 'invalid_url' };
  }

  const keyKind = serviceKey.startsWith('sb_publishable_')
    ? 'publishable_wrong'
    : serviceKey.startsWith('sb_secret_')
      ? 'secret'
      : 'legacy_jwt';

  return {
    configured: true,
    url: parsed.origin,
    serviceKey,
    phase,
    keyKind,
  };
}

function normalizeRole(raw) {
  return VALID_ROLES.has(raw) ? raw : 'user';
}

function toAllowedAccountId(email) {
  return String(email || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_')
    .slice(0, 128);
}

function decodeJwtPartJson(part) {
  return JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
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
    throw new Error('Gagal mengambil sertifikat publik Google.');
  }
  const certs = await res.json();
  const cc = res.headers.get('cache-control') || '';
  const match = /max-age=(\d+)/i.exec(cc);
  const maxAgeSec = match ? Number(match[1]) : 3600;
  cachedGoogleCerts = {
    certs: certs && typeof certs === 'object' ? certs : {},
    expiresAtMs: nowMs + Math.max(60, maxAgeSec) * 1000,
    fetchedAtMs: nowMs,
  };
  return cachedGoogleCerts.certs;
}

async function verifyFirebaseIdToken(idToken, mainProjectId) {
  const parts = String(idToken || '').split('.');
  if (parts.length !== 3) {
    throw new Error('Token autentikasi tidak valid.');
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = decodeJwtPartJson(headerB64);
  const claims = decodeJwtPartJson(payloadB64);

  if (header?.alg !== 'RS256' || typeof header?.kid !== 'string' || !header.kid) {
    throw new Error('Header token autentikasi tidak valid.');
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
    throw new Error('Sesi login tidak valid atau kedaluwarsa.');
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
  if (!verifier.verify(certPem, Buffer.from(sigB64, 'base64url'))) {
    throw new Error('Tanda tangan token tidak valid.');
  }

  return claims;
}

async function supabaseFetchOnce(url, method, headers, body) {
  const res = await fetch(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let parsed = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = text;
    }
  }
  return { res, parsed };
}

/**
 * Execute a PostgREST call against the configured Supabase instance.
 * Only server-controlled table names and encoded parameters are passed.
 */
async function supabaseRest(cfg, method, resourcePath, options = {}) {
  const { query = '', body, prefer = '' } = options;
  const url = `${cfg.url}/rest/v1/${resourcePath}${query ? `?${query}` : ''}`;
  const isOpaqueSb = cfg.serviceKey.startsWith('sb_');
  const baseHeaders = {
    apikey: cfg.serviceKey,
    Accept: 'application/json',
  };
  if (!isOpaqueSb) {
    baseHeaders.Authorization = `Bearer ${cfg.serviceKey}`;
  }
  if (body !== undefined) {
    baseHeaders['Content-Type'] = 'application/json';
  }
  if (prefer) {
    baseHeaders.Prefer = prefer;
  }

  let { res, parsed } = await supabaseFetchOnce(url, method, baseHeaders, body);
  const errCode =
    parsed && typeof parsed === 'object' && 'code' in parsed ? String(parsed.code) : '';

  // Fallback for gateways/proxies where sb_secret_ expects Authorization: Bearer as well.
  if (
    !res.ok &&
    isOpaqueSb &&
    (res.status === 401 || res.status === 403 || errCode === '42501')
  ) {
    const retryHeaders = {
      ...baseHeaders,
      Authorization: `Bearer ${cfg.serviceKey}`,
    };
    const retryResult = await supabaseFetchOnce(url, method, retryHeaders, body);
    if (retryResult.res.ok) {
      res = retryResult.res;
      parsed = retryResult.parsed;
    }
  }

  if (!res.ok) {
    const msg =
      parsed && typeof parsed === 'object' && 'message' in parsed
        ? String(parsed.message)
        : `Supabase HTTP ${res.status}`;
    const err = new Error(msg);
    err.statusCode = res.status;
    err.code =
      parsed && typeof parsed === 'object' && 'code' in parsed
        ? String(parsed.code)
        : '';
    throw err;
  }

  return parsed;
}

async function supabaseCount(cfg, tableName) {
  const url = `${cfg.url}/rest/v1/${tableName}?select=*`;
  const isOpaqueSb = cfg.serviceKey.startsWith('sb_');
  const headers = {
    apikey: cfg.serviceKey,
    Accept: 'application/json',
    Prefer: 'count=exact',
    Range: '0-0',
  };
  if (!isOpaqueSb) {
    headers.Authorization = `Bearer ${cfg.serviceKey}`;
  }
  let res = await fetch(url, { method: 'HEAD', headers });
  if (!res.ok && res.status !== 206 && isOpaqueSb && (res.status === 401 || res.status === 403)) {
    const retryRes = await fetch(url, {
      method: 'HEAD',
      headers: {
        ...headers,
        Authorization: `Bearer ${cfg.serviceKey}`,
      },
    });
    if (retryRes.ok || retryRes.status === 206) {
      res = retryRes;
    }
  }
  if (!res.ok && res.status !== 206) {
    return null;
  }
  const range = res.headers.get('content-range') || '';
  const match = /\/(\d+)$/.exec(range);
  return match ? Number(match[1]) : 0;
}

async function resolveCallerAccess(cfg, claims) {
  const email = typeof claims.email === 'string' ? claims.email.trim().toLowerCase() : '';
  const emailVerified = claims.email_verified === true;
  if (!email || !emailVerified) {
    return { allowed: false, role: 'user', isBootstrappedAdmin: false, email, uid: claims.sub };
  }
  if (email === BOOTSTRAPPED_ADMIN_EMAIL) {
    return { allowed: true, role: 'admin', isBootstrappedAdmin: true, email, uid: claims.sub };
  }
  const accountId = toAllowedAccountId(email);
  if (!accountId) {
    return { allowed: false, role: 'user', isBootstrappedAdmin: false, email, uid: claims.sub };
  }
  const rows = await supabaseRest(cfg, 'GET', 'allowed_accounts', {
    query: `id=eq.${encodeURIComponent(accountId)}&select=id,email,role,active&limit=1`,
  });
  const row = Array.isArray(rows) ? rows[0] : null;
  if (!row || row.active !== true || String(row.email || '').toLowerCase() !== email) {
    return { allowed: false, role: 'user', isBootstrappedAdmin: false, email, uid: claims.sub };
  }
  return {
    allowed: true,
    role: normalizeRole(row.role),
    isBootstrappedAdmin: false,
    email,
    uid: claims.sub,
  };
}

function getHeader(headers, name) {
  if (!headers || typeof headers !== 'object') return '';
  const target = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === target) {
      return Array.isArray(v) ? String(v[0] ?? '') : String(v ?? '');
    }
  }
  return '';
}

function parseBodyObject(body, rawBody) {
  if (body && typeof body === 'object' && !Array.isArray(body)) {
    return body;
  }
  if (typeof rawBody === 'string' && rawBody.trim()) {
    return JSON.parse(rawBody);
  }
  if (typeof body === 'string' && body.trim()) {
    return JSON.parse(body);
  }
  return {};
}

function requireAllowed(access) {
  if (!access.allowed) {
    const err = new Error('Akun belum terdaftar atau dinonaktifkan oleh admin.');
    err.statusCode = 403;
    throw err;
  }
}

function requireRoles(access, allowedRoles) {
  requireAllowed(access);
  if (!allowedRoles.includes(access.role)) {
    const err = new Error('Anda tidak memiliki izin untuk aksi ini.');
    err.statusCode = 403;
    throw err;
  }
}

function assertMonthKey(mk) {
  const clean = String(mk || '').trim();
  if (!MONTH_KEY_RE.test(clean)) {
    const err = new Error('Format bulan tidak valid (harus YYYY-MM).');
    err.statusCode = 400;
    throw err;
  }
  return clean;
}

function assertPhase(cfg, requiredPhase) {
  if (cfg.phase < requiredPhase) {
    const err = new Error(`Fitur ini aktif mulai SUPABASE_MIGRATION_PHASE=${requiredPhase}.`);
    err.statusCode = 409;
    throw err;
  }
}

/**
 * Main handler for `/api/db/supabase`.
 * @param {{ method?: string; body?: unknown; rawBody?: string; headers?: Record<string, unknown> }} params
 */
export async function processSupabaseDbRequest({ method, body, rawBody, headers }) {
  const upperMethod = String(method || 'GET').toUpperCase();
  const cfg = getSupabaseServerConfig();

  // Lightweight status check (never exposes URL, keys, or user info)
  if (upperMethod === 'GET') {
    if (!cfg.configured) {
      return {
        statusCode: 200,
        body: {
          ok: true,
          configured: false,
          phase: 0,
        },
      };
    }
    return {
      statusCode: 200,
      body: {
        ok: true,
        configured: true,
        phase: cfg.phase,
        keyKind: cfg.keyKind,
      },
    };
  }

  if (upperMethod !== 'POST') {
    return {
      statusCode: 405,
      body: { ok: false, error: 'Metode HTTP tidak didukung.' },
    };
  }

  let payload;
  try {
    payload = parseBodyObject(body, rawBody);
  } catch {
    return {
      statusCode: 400,
      body: { ok: false, error: 'Body JSON tidak valid.' },
    };
  }

  const action = typeof payload.action === 'string' ? payload.action.trim() : '';
  if (!action) {
    return {
      statusCode: 400,
      body: { ok: false, error: 'Parameter action wajib diisi.' },
    };
  }

  if (action === 'health') {
    return {
      statusCode: 200,
      body: {
        ok: true,
        configured: cfg.configured,
        phase: cfg.phase,
        ...(cfg.configured ? { keyKind: cfg.keyKind } : {}),
      },
    };
  }

  if (!cfg.configured) {
    return {
      statusCode: 503,
      body: {
        ok: false,
        configured: false,
        error: 'Supabase belum dikonfigurasi di environment server.',
      },
    };
  }

  if (cfg.keyKind === 'publishable_wrong') {
    return {
      statusCode: 503,
      body: {
        ok: false,
        error:
          'SUPABASE_SERVICE_ROLE_KEY masih berisi Publishable key (sb_publishable_...). Ganti dengan Secret key (sb_secret_...) di Vercel Environment Variables lalu Redeploy.',
      },
    };
  }

  // All data actions require a cryptographically verified Firebase ID token
  const authHeader = getHeader(headers, 'authorization');
  const bearerMatch = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  if (!bearerMatch) {
    return {
      statusCode: 401,
      body: { ok: false, error: 'Header Authorization Bearer wajib disertakan.' },
    };
  }

  let claims;
  try {
    claims = await verifyFirebaseIdToken(bearerMatch[1].trim(), getMainFirebaseProjectId());
  } catch (err) {
    return {
      statusCode: 401,
      body: {
        ok: false,
        error: err instanceof Error ? err.message : 'Autentikasi gagal.',
      },
    };
  }

  try {
    const access = await resolveCallerAccess(cfg, claims);
    const data = payload.data && typeof payload.data === 'object' ? payload.data : {};

    switch (action) {
      case 'supabase_stats': {
        requireRoles(access, ['admin', 'pimpinan']);
        const tables =
          access.role === 'admin'
            ? [
                'allowed_accounts',
                'user_profiles',
                'monitoring_peralatan',
                'monitoring_kebersihan',
                'shared_belanja',
                'workspace_months',
                'workspace_configs',
              ]
            : [
                'pimpinan_payroll',
                'pimpinan_rfid_cards',
                'pimpinan_rfid_logs',
                'pimpinan_rfid_config',
              ];
        const counts = {};
        await Promise.all(
          tables.map(async (t) => {
            counts[t] = await supabaseCount(cfg, t);
          })
        );
        return {
          statusCode: 200,
          body: {
            ok: true,
            result: {
              phase: cfg.phase,
              counts,
            },
          },
        };
      }

      // =======================================================================
      // TAHAP 1: Akun, Profil, Monitoring Peralatan & Monitoring Kebersihan
      // =======================================================================
      case 'check_account_access': {
        return {
          statusCode: 200,
          body: {
            ok: true,
            result: {
              allowed: access.allowed,
              role: access.role,
              isBootstrappedAdmin: access.isBootstrappedAdmin,
              email: access.email,
            },
          },
        };
      }

      case 'ensure_user_profile': {
        requireAllowed(access);
        const safeDisplayName = String(data.displayName || claims.name || access.email || 'Operator')
          .trim()
          .slice(0, 120);
        await supabaseRest(cfg, 'POST', 'user_profiles', {
          query: 'on_conflict=uid',
          prefer: 'resolution=merge-duplicates,return=minimal',
          body: {
            uid: access.uid,
            email: access.email,
            display_name: safeDisplayName,
            role: access.role,
          },
        });
        return { statusCode: 200, body: { ok: true } };
      }

      case 'list_allowed_accounts': {
        requireRoles(access, ['admin']);
        const rows = await supabaseRest(cfg, 'GET', 'allowed_accounts', {
          query: 'select=id,email,label,role,active,added_by,created_at&limit=200',
        });
        return {
          statusCode: 200,
          body: { ok: true, result: Array.isArray(rows) ? rows : [] },
        };
      }

      case 'upsert_allowed_account': {
        requireRoles(access, ['admin']);
        const cleanEmail = String(data.email || '').trim().toLowerCase().slice(0, 254);
        if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
          return {
            statusCode: 400,
            body: { ok: false, error: 'Format alamat email tidak valid.' },
          };
        }
        const accountId = toAllowedAccountId(cleanEmail);
        const isRoot = cleanEmail === BOOTSTRAPPED_ADMIN_EMAIL;
        await supabaseRest(cfg, 'POST', 'allowed_accounts', {
          query: 'on_conflict=id',
          prefer: 'resolution=merge-duplicates,return=minimal',
          body: {
            id: accountId,
            email: cleanEmail,
            label: String(data.label || '').trim().slice(0, 120),
            role: isRoot ? 'admin' : normalizeRole(data.role),
            active: isRoot ? true : Boolean(data.active),
            added_by: access.email || BOOTSTRAPPED_ADMIN_EMAIL,
          },
        });
        return { statusCode: 200, body: { ok: true } };
      }

      case 'remove_allowed_account': {
        requireRoles(access, ['admin']);
        const accountId = String(data.accountId || '').trim();
        if (
          !SAFE_ID_RE.test(accountId) ||
          accountId === toAllowedAccountId(BOOTSTRAPPED_ADMIN_EMAIL)
        ) {
          return {
            statusCode: 400,
            body: { ok: false, error: 'Akun admin utama tidak dapat dihapus atau ID tidak valid.' },
          };
        }
        await supabaseRest(cfg, 'DELETE', 'allowed_accounts', {
          query: `id=eq.${encodeURIComponent(accountId)}`,
        });
        return { statusCode: 200, body: { ok: true } };
      }

      case 'load_monitoring_peralatan': {
        requireRoles(access, ['admin', 'pimpinan', 'user', 'karyawan']);
        const rows = await supabaseRest(cfg, 'GET', 'monitoring_peralatan', {
          query: 'select=month_key,daily,monthly&order=month_key.desc&limit=12',
        });
        return {
          statusCode: 200,
          body: { ok: true, result: Array.isArray(rows) ? rows : [] },
        };
      }

      case 'save_monitoring_peralatan': {
        requireRoles(access, ['admin', 'pimpinan', 'user', 'karyawan']);
        const monthKey = assertMonthKey(data.monthKey);
        await supabaseRest(cfg, 'POST', 'monitoring_peralatan', {
          query: 'on_conflict=month_key',
          prefer: 'resolution=merge-duplicates,return=minimal',
          body: {
            month_key: monthKey,
            daily: data.daily && typeof data.daily === 'object' ? data.daily : {},
            monthly: data.monthly && typeof data.monthly === 'object' ? data.monthly : {},
            updated_by_uid: access.uid,
            updated_by_email: access.email,
            updated_by_role: access.role,
          },
        });
        return { statusCode: 200, body: { ok: true } };
      }

      case 'load_monitoring_kebersihan': {
        requireRoles(access, ['admin', 'pimpinan', 'user', 'karyawan']);
        const rows = await supabaseRest(cfg, 'GET', 'monitoring_kebersihan', {
          query: 'select=month_key,areas&order=month_key.desc&limit=12',
        });
        return {
          statusCode: 200,
          body: { ok: true, result: Array.isArray(rows) ? rows : [] },
        };
      }

      case 'save_monitoring_kebersihan': {
        requireRoles(access, ['admin', 'pimpinan', 'user', 'karyawan']);
        const monthKey = assertMonthKey(data.monthKey);
        await supabaseRest(cfg, 'POST', 'monitoring_kebersihan', {
          query: 'on_conflict=month_key',
          prefer: 'resolution=merge-duplicates,return=minimal',
          body: {
            month_key: monthKey,
            areas: data.areas && typeof data.areas === 'object' ? data.areas : {},
            updated_by_uid: access.uid,
            updated_by_email: access.email,
            updated_by_role: access.role,
          },
        });
        return { statusCode: 200, body: { ok: true } };
      }

      // =======================================================================
      // TAHAP 2: Belanja Bersama, Workspace Bulanan & Konfigurasi HPP/Harga
      // =======================================================================
      case 'load_shared_belanja': {
        assertPhase(cfg, 2);
        requireRoles(access, ['admin', 'pimpinan', 'user', 'kasir']);
        const rows = await supabaseRest(cfg, 'GET', 'shared_belanja', {
          query: 'select=month_key,source_owner_uid,sheets&order=month_key.desc&limit=36',
        });
        return {
          statusCode: 200,
          body: { ok: true, result: Array.isArray(rows) ? rows : [] },
        };
      }

      case 'save_shared_belanja': {
        assertPhase(cfg, 2);
        requireRoles(access, ['admin', 'pimpinan', 'user', 'kasir']);
        const monthKey = assertMonthKey(data.monthKey);
        const bodyRow = {
          month_key: monthKey,
          sheets: Array.isArray(data.sheets) ? data.sheets.slice(0, 35) : [],
          updated_by_uid: access.uid,
          updated_by_email: access.email,
          updated_by_role: access.role,
        };
        if (typeof data.sourceOwnerUid === 'string' && SAFE_ID_RE.test(data.sourceOwnerUid)) {
          bodyRow.source_owner_uid = data.sourceOwnerUid;
        }
        await supabaseRest(cfg, 'POST', 'shared_belanja', {
          query: 'on_conflict=month_key',
          prefer: 'resolution=merge-duplicates,return=minimal',
          body: bodyRow,
        });
        return { statusCode: 200, body: { ok: true } };
      }

      case 'load_workspace_months': {
        assertPhase(cfg, 2);
        requireRoles(access, ['admin', 'pimpinan', 'user']);
        const rows = await supabaseRest(cfg, 'GET', 'workspace_months', {
          query: `owner_id=eq.${encodeURIComponent(access.uid)}&select=owner_id,month_key,sheets,monthly_stock,matang_sambal,karyawan_rusak,monitoring_stok&order=month_key.desc&limit=50`,
        });
        return {
          statusCode: 200,
          body: { ok: true, result: Array.isArray(rows) ? rows : [] },
        };
      }

      case 'save_workspace_month': {
        assertPhase(cfg, 2);
        requireRoles(access, ['admin', 'pimpinan', 'user']);
        const monthKey = assertMonthKey(data.monthKey);
        await supabaseRest(cfg, 'POST', 'workspace_months', {
          query: 'on_conflict=owner_id,month_key',
          prefer: 'resolution=merge-duplicates,return=minimal',
          body: {
            owner_id: access.uid,
            month_key: monthKey,
            sheets: Array.isArray(data.sheets) ? data.sheets.slice(0, 35) : [],
            monthly_stock:
              data.monthlyStock && typeof data.monthlyStock === 'object' ? data.monthlyStock : {},
            matang_sambal: data.matangSambal ?? null,
            karyawan_rusak: data.karyawanRusak ?? null,
            monitoring_stok: data.monitoringStok ?? null,
          },
        });
        return { statusCode: 200, body: { ok: true } };
      }

      case 'delete_workspace_month': {
        assertPhase(cfg, 2);
        requireRoles(access, ['admin', 'pimpinan', 'user']);
        const monthKey = assertMonthKey(data.monthKey);
        await supabaseRest(cfg, 'DELETE', 'workspace_months', {
          query: `owner_id=eq.${encodeURIComponent(access.uid)}&month_key=eq.${encodeURIComponent(monthKey)}`,
        });
        return { statusCode: 200, body: { ok: true } };
      }

      case 'load_workspace_configs': {
        assertPhase(cfg, 2);
        requireRoles(access, ['admin', 'pimpinan', 'user']);
        const rows = await supabaseRest(cfg, 'GET', 'workspace_configs', {
          query: `owner_id=eq.${encodeURIComponent(access.uid)}&select=owner_id,config_type,data&limit=20`,
        });
        return {
          statusCode: 200,
          body: { ok: true, result: Array.isArray(rows) ? rows : [] },
        };
      }

      case 'save_workspace_config': {
        assertPhase(cfg, 2);
        requireRoles(access, ['admin', 'pimpinan', 'user']);
        const configType = String(data.configType || '').trim();
        if (!VALID_CONFIG_TYPES.has(configType)) {
          return {
            statusCode: 400,
            body: { ok: false, error: 'Tipe konfigurasi tidak valid.' },
          };
        }
        await supabaseRest(cfg, 'POST', 'workspace_configs', {
          query: 'on_conflict=owner_id,config_type',
          prefer: 'resolution=merge-duplicates,return=minimal',
          body: {
            owner_id: access.uid,
            config_type: configType,
            data: data.payload && typeof data.payload === 'object' ? data.payload : {},
          },
        });
        return { statusCode: 200, body: { ok: true } };
      }

      // =======================================================================
      // TAHAP 3: Ruang Pimpinan (Payroll & RFID)
      // =======================================================================
      case 'load_pimpinan_payroll': {
        assertPhase(cfg, 3);
        requireRoles(access, ['pimpinan']);
        const rows = await supabaseRest(cfg, 'GET', 'pimpinan_payroll', {
          query: 'select=month_key,employees,slip_meta,jurnal_settings,absensi&order=month_key.desc&limit=36',
        });
        return {
          statusCode: 200,
          body: { ok: true, result: Array.isArray(rows) ? rows : [] },
        };
      }

      case 'save_pimpinan_payroll': {
        assertPhase(cfg, 3);
        requireRoles(access, ['pimpinan']);
        const monthKey = assertMonthKey(data.monthKey);
        await supabaseRest(cfg, 'POST', 'pimpinan_payroll', {
          query: 'on_conflict=month_key',
          prefer: 'resolution=merge-duplicates,return=minimal',
          body: {
            month_key: monthKey,
            employees: Array.isArray(data.employees) ? data.employees.slice(0, 100) : [],
            slip_meta: data.slipMeta && typeof data.slipMeta === 'object' ? data.slipMeta : {},
            jurnal_settings:
              data.jurnalSettings && typeof data.jurnalSettings === 'object'
                ? data.jurnalSettings
                : {},
            absensi: data.absensi && typeof data.absensi === 'object' ? data.absensi : {},
            updated_by_uid: access.uid,
            updated_by_email: access.email,
          },
        });
        return { statusCode: 200, body: { ok: true } };
      }

      case 'load_rfid_logs': {
        assertPhase(cfg, 3);
        requireRoles(access, ['pimpinan']);
        const monthKey = assertMonthKey(data.monthKey);
        const rows = await supabaseRest(cfg, 'GET', 'pimpinan_rfid_logs', {
          query: `month_key=eq.${encodeURIComponent(monthKey)}&select=*&order=timestamp_ms.desc&limit=500`,
        });
        return {
          statusCode: 200,
          body: { ok: true, result: Array.isArray(rows) ? rows : [] },
        };
      }

      case 'load_rfid_cards': {
        assertPhase(cfg, 3);
        requireRoles(access, ['pimpinan']);
        const rows = await supabaseRest(cfg, 'GET', 'pimpinan_rfid_cards', {
          query: 'select=*&order=nama.asc&limit=250',
        });
        return {
          statusCode: 200,
          body: { ok: true, result: Array.isArray(rows) ? rows : [] },
        };
      }

      case 'load_rfid_config': {
        assertPhase(cfg, 3);
        requireRoles(access, ['pimpinan']);
        const rows = await supabaseRest(cfg, 'GET', 'pimpinan_rfid_config', {
          query: 'id=eq.settings&select=*&limit=1',
        });
        return {
          statusCode: 200,
          body: { ok: true, result: Array.isArray(rows) && rows[0] ? rows[0] : null },
        };
      }

      case 'save_rfid_config': {
        assertPhase(cfg, 3);
        requireRoles(access, ['pimpinan']);
        await supabaseRest(cfg, 'POST', 'pimpinan_rfid_config', {
          query: 'on_conflict=id',
          prefer: 'resolution=merge-duplicates,return=minimal',
          body: {
            id: 'settings',
            shift_config:
              data.shiftConfig && typeof data.shiftConfig === 'object' ? data.shiftConfig : {},
            device_keys: Array.isArray(data.deviceKeys) ? data.deviceKeys.slice(0, 20) : [],
            fonnte_config:
              data.fonnteConfig && typeof data.fonnteConfig === 'object' ? data.fonnteConfig : {},
            updated_by_uid: access.uid,
            updated_by_email: access.email,
          },
        });
        return { statusCode: 200, body: { ok: true } };
      }

      case 'upsert_rfid_card': {
        assertPhase(cfg, 3);
        requireRoles(access, ['pimpinan']);
        const cleanUid = String(data.uid || '')
          .trim()
          .toUpperCase()
          .replace(/[^A-Z0-9_-]/g, '')
          .slice(0, 64);
        if (!cleanUid) {
          return { statusCode: 400, body: { ok: false, error: 'UID kartu RFID tidak valid.' } };
        }
        const rawOverride = data.shiftOverride;
        const shiftOverride =
          rawOverride === 'Pagi' || rawOverride === 'Siang' || rawOverride === 'Malam'
            ? rawOverride
            : 'AUTO';
        await supabaseRest(cfg, 'POST', 'pimpinan_rfid_cards', {
          query: 'on_conflict=uid',
          prefer: 'resolution=merge-duplicates,return=minimal',
          body: {
            uid: cleanUid,
            nama: String(data.nama || cleanUid).trim().slice(0, 120),
            bagian: String(data.bagian || '').trim().slice(0, 80),
            keterangan: String(data.keterangan || '').trim().slice(0, 120),
            jk: String(data.jk || '').trim().slice(0, 20),
            is_vip: Boolean(data.isVip),
            active: data.active !== false,
            shift_override: shiftOverride,
            employee_id: data.employeeId ? String(data.employeeId).trim().slice(0, 64) : null,
            total_taps: typeof data.totalTaps === 'number' ? Math.max(0, Math.round(data.totalTaps)) : 0,
          },
        });
        return { statusCode: 200, body: { ok: true } };
      }

      case 'delete_rfid_card': {
        assertPhase(cfg, 3);
        requireRoles(access, ['pimpinan']);
        const cleanUid = String(data.uid || '').trim();
        if (!SAFE_ID_RE.test(cleanUid)) {
          return { statusCode: 400, body: { ok: false, error: 'UID kartu tidak valid.' } };
        }
        await supabaseRest(cfg, 'DELETE', 'pimpinan_rfid_cards', {
          query: `uid=eq.${encodeURIComponent(cleanUid)}`,
        });
        return { statusCode: 200, body: { ok: true } };
      }

      case 'delete_rfid_log': {
        assertPhase(cfg, 3);
        requireRoles(access, ['pimpinan']);
        const logId = String(data.logId || '').trim();
        if (!SAFE_ID_RE.test(logId)) {
          return { statusCode: 400, body: { ok: false, error: 'ID log tidak valid.' } };
        }
        await supabaseRest(cfg, 'DELETE', 'pimpinan_rfid_logs', {
          query: `id=eq.${encodeURIComponent(logId)}`,
        });
        return { statusCode: 200, body: { ok: true } };
      }

      // =======================================================================
      // Backfill Pra-Cutover (Bypass assertPhase khusus role admin/pimpinan)
      // Memungkinkan data disalin ke Supabase SEBELUM menaikkan PHASE env var.
      // =======================================================================
      case 'backfill_shared_belanja': {
        requireRoles(access, ['admin', 'pimpinan', 'user']);
        const monthKey = assertMonthKey(data.monthKey);
        const bodyRow = {
          month_key: monthKey,
          sheets: Array.isArray(data.sheets) ? data.sheets.slice(0, 35) : [],
          updated_by_uid: access.uid,
          updated_by_email: access.email,
          updated_by_role: access.role,
        };
        if (typeof data.sourceOwnerUid === 'string' && SAFE_ID_RE.test(data.sourceOwnerUid)) {
          bodyRow.source_owner_uid = data.sourceOwnerUid;
        }
        await supabaseRest(cfg, 'POST', 'shared_belanja', {
          query: 'on_conflict=month_key',
          prefer: 'resolution=merge-duplicates,return=minimal',
          body: bodyRow,
        });
        return { statusCode: 200, body: { ok: true } };
      }

      case 'backfill_workspace_month': {
        requireRoles(access, ['admin', 'pimpinan', 'user']);
        const monthKey = assertMonthKey(data.monthKey);
        await supabaseRest(cfg, 'POST', 'workspace_months', {
          query: 'on_conflict=owner_id,month_key',
          prefer: 'resolution=merge-duplicates,return=minimal',
          body: {
            owner_id: access.uid,
            month_key: monthKey,
            sheets: Array.isArray(data.sheets) ? data.sheets.slice(0, 35) : [],
            monthly_stock:
              data.monthlyStock && typeof data.monthlyStock === 'object' ? data.monthlyStock : {},
            matang_sambal: data.matangSambal ?? null,
            karyawan_rusak: data.karyawanRusak ?? null,
            monitoring_stok: data.monitoringStok ?? null,
          },
        });
        return { statusCode: 200, body: { ok: true } };
      }

      case 'backfill_workspace_config': {
        requireRoles(access, ['admin', 'pimpinan', 'user']);
        const configType = String(data.configType || '').trim();
        if (!VALID_CONFIG_TYPES.has(configType)) {
          return {
            statusCode: 400,
            body: { ok: false, error: 'Tipe konfigurasi tidak valid.' },
          };
        }
        await supabaseRest(cfg, 'POST', 'workspace_configs', {
          query: 'on_conflict=owner_id,config_type',
          prefer: 'resolution=merge-duplicates,return=minimal',
          body: {
            owner_id: access.uid,
            config_type: configType,
            data: data.payload && typeof data.payload === 'object' ? data.payload : {},
          },
        });
        return { statusCode: 200, body: { ok: true } };
      }

      case 'backfill_pimpinan_payroll': {
        requireRoles(access, ['pimpinan']);
        const monthKey = assertMonthKey(data.monthKey);
        await supabaseRest(cfg, 'POST', 'pimpinan_payroll', {
          query: 'on_conflict=month_key',
          prefer: 'resolution=merge-duplicates,return=minimal',
          body: {
            month_key: monthKey,
            employees: Array.isArray(data.employees) ? data.employees.slice(0, 100) : [],
            slip_meta: data.slipMeta && typeof data.slipMeta === 'object' ? data.slipMeta : {},
            jurnal_settings:
              data.jurnalSettings && typeof data.jurnalSettings === 'object'
                ? data.jurnalSettings
                : {},
            absensi: data.absensi && typeof data.absensi === 'object' ? data.absensi : {},
            updated_by_uid: access.uid,
            updated_by_email: access.email,
          },
        });
        return { statusCode: 200, body: { ok: true } };
      }

      case 'backfill_rfid_card': {
        requireRoles(access, ['pimpinan']);
        const cleanUid = String(data.uid || '')
          .trim()
          .toUpperCase()
          .replace(/[^A-Z0-9_-]/g, '')
          .slice(0, 64);
        if (!cleanUid) {
          return { statusCode: 400, body: { ok: false, error: 'UID kartu RFID tidak valid.' } };
        }
        const rawOverride = data.shiftOverride;
        const shiftOverride =
          rawOverride === 'Pagi' || rawOverride === 'Siang' || rawOverride === 'Malam'
            ? rawOverride
            : 'AUTO';
        await supabaseRest(cfg, 'POST', 'pimpinan_rfid_cards', {
          query: 'on_conflict=uid',
          prefer: 'resolution=merge-duplicates,return=minimal',
          body: {
            uid: cleanUid,
            nama: String(data.nama || cleanUid).trim().slice(0, 120),
            bagian: String(data.bagian || '').trim().slice(0, 80),
            keterangan: String(data.keterangan || '').trim().slice(0, 120),
            jk: String(data.jk || '').trim().slice(0, 20),
            is_vip: Boolean(data.isVip),
            active: data.active !== false,
            shift_override: shiftOverride,
            employee_id: data.employeeId ? String(data.employeeId).trim().slice(0, 64) : null,
            last_tap_date_iso:
              typeof data.lastTapDateISO === 'string' ? data.lastTapDateISO.slice(0, 20) : null,
            last_tap_time_wib:
              typeof data.lastTapTimeWIB === 'string' ? data.lastTapTimeWIB.slice(0, 20) : null,
            last_tap_status:
              typeof data.lastTapStatus === 'string' ? data.lastTapStatus.slice(0, 20) : null,
            total_taps: typeof data.totalTaps === 'number' ? Math.max(0, Math.round(data.totalTaps)) : 0,
          },
        });
        return { statusCode: 200, body: { ok: true } };
      }

      case 'backfill_rfid_logs_batch': {
        requireRoles(access, ['pimpinan']);
        const rawRows = Array.isArray(data.rows) ? data.rows.slice(0, 100) : [];
        const cleanRows = [];
        for (const r of rawRows) {
          if (!r || typeof r !== 'object') continue;
          const id = String(r.id || '').trim();
          const uid = String(r.uid || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 64);
          const mk = String(r.monthKey || '').trim();
          if (!SAFE_ID_RE.test(id) || !uid || !MONTH_KEY_RE.test(mk)) continue;
          const shift =
            r.shift === 'Pagi' || r.shift === 'Siang' || r.shift === 'Malam' || r.shift === 'Non'
              ? r.shift
              : 'Non';
          const tapType = r.tapType === 'PULANG' ? 'PULANG' : 'MASUK';
          const status =
            r.status === 'ONTIME' || r.status === 'TERLAMBAT' || r.status === 'VIP' || r.status === 'PULANG'
              ? r.status
              : 'ONTIME';
          cleanRows.push({
            id,
            uid,
            nama: String(r.nama || '-').trim().slice(0, 120),
            bagian: String(r.bagian || '').trim().slice(0, 80),
            keterangan: String(r.keterangan || '').trim().slice(0, 120),
            jk: String(r.jk || '').trim().slice(0, 20),
            date_iso: String(r.dateISO || '').trim().slice(0, 20),
            month_key: mk,
            time_wib: String(r.timeWIB || '00:00:00').trim().slice(0, 20),
            timestamp_ms: Number.isFinite(Number(r.timestampMs)) ? Math.round(Number(r.timestampMs)) : 0,
            shift,
            tap_type: tapType,
            status,
            late_minutes: Number.isFinite(Number(r.lateMinutes)) ? Math.max(0, Math.round(Number(r.lateMinutes))) : 0,
            is_vip: Boolean(r.isVip),
            employee_id: r.employeeId ? String(r.employeeId).trim().slice(0, 64) : null,
            source: String(r.source || 'esp8266_rfid').trim().slice(0, 64),
          });
        }
        if (cleanRows.length > 0) {
          await supabaseRest(cfg, 'POST', 'pimpinan_rfid_logs', {
            query: 'on_conflict=id',
            prefer: 'resolution=merge-duplicates,return=minimal',
            body: cleanRows,
          });
        }
        return { statusCode: 200, body: { ok: true, result: { saved: cleanRows.length } } };
      }

      case 'backfill_rfid_config': {
        requireRoles(access, ['pimpinan']);
        await supabaseRest(cfg, 'POST', 'pimpinan_rfid_config', {
          query: 'on_conflict=id',
          prefer: 'resolution=merge-duplicates,return=minimal',
          body: {
            id: 'settings',
            shift_config:
              data.shiftConfig && typeof data.shiftConfig === 'object' ? data.shiftConfig : {},
            device_keys: Array.isArray(data.deviceKeys) ? data.deviceKeys.slice(0, 20) : [],
            fonnte_config:
              data.fonnteConfig && typeof data.fonnteConfig === 'object' ? data.fonnteConfig : {},
            updated_by_uid: access.uid,
            updated_by_email: access.email,
          },
        });
        return { statusCode: 200, body: { ok: true } };
      }

      default:
        return {
          statusCode: 400,
          body: { ok: false, error: `Aksi tidak dikenal: ${action}` },
        };
    }
  } catch (err) {
    const statusCode =
      typeof err?.statusCode === 'number' && err.statusCode >= 400 && err.statusCode < 600
        ? err.statusCode
        : 500;
    return {
      statusCode,
      body: {
        ok: false,
        error: err instanceof Error ? err.message : 'Gagal mengakses database Supabase.',
      },
    };
  }
}
