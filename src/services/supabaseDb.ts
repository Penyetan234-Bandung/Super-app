import { User } from 'firebase/auth';
import { auth } from '../lib/firebase';

export interface SupabaseStatus {
  configured: boolean;
  phase: number;
}

const SUPABASE_API_PATH = '/api/db/supabase';
const STATUS_CACHE_TTL_MS = 60_000;
const STATUS_FETCH_TIMEOUT_MS = 6_000;
const CALL_FETCH_TIMEOUT_MS = 12_000;

let cachedStatus: { value: SupabaseStatus; fetchedAt: number } | null = null;
let inflightStatusPromise: Promise<SupabaseStatus> | null = null;

function isTransientNetworkError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err ?? '')).toLowerCase();
  return (
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network-request-failed') ||
    msg.includes('load failed') ||
    msg.includes('aborted') ||
    msg.includes('timeout')
  );
}

/**
 * Checks whether the server-side Supabase migration gateway is configured
 * and which migration phase (0=disabled, 1=Tahap 1, 2=Tahap 1+2, 3=All) is active.
 */
export async function getSupabaseStatus(forceRefresh = false): Promise<SupabaseStatus> {
  const now = Date.now();
  if (
    !forceRefresh &&
    cachedStatus &&
    now - cachedStatus.fetchedAt < STATUS_CACHE_TTL_MS
  ) {
    return cachedStatus.value;
  }
  if (!forceRefresh && inflightStatusPromise) {
    return inflightStatusPromise;
  }

  inflightStatusPromise = (async () => {
    const controller = new AbortController();
    const timeoutId = globalThis.setTimeout(
      () => controller.abort(),
      STATUS_FETCH_TIMEOUT_MS
    );
    try {
      const res = await fetch(SUPABASE_API_PATH, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        cache: 'no-store',
        signal: controller.signal,
      });
      globalThis.clearTimeout(timeoutId);
      if (!res.ok) {
        return { configured: false, phase: 0 };
      }
      const data = (await res.json()) as {
        ok?: boolean;
        configured?: boolean;
        phase?: number;
      };
      const value: SupabaseStatus = {
        configured: Boolean(data?.ok && data?.configured),
        phase:
          typeof data?.phase === 'number' && Number.isFinite(data.phase)
            ? Math.max(0, Math.min(3, Math.floor(data.phase)))
            : 0,
      };
      cachedStatus = { value, fetchedAt: Date.now() };
      return value;
    } catch {
      globalThis.clearTimeout(timeoutId);
      return { configured: false, phase: 0 };
    } finally {
      inflightStatusPromise = null;
    }
  })();

  return inflightStatusPromise;
}

export async function isSupabasePhaseActive(requiredPhase: 1 | 2 | 3): Promise<boolean> {
  const status = await getSupabaseStatus();
  return status.configured && status.phase >= requiredPhase;
}

export function clearSupabaseStatusCache(): void {
  cachedStatus = null;
}

/**
 * Calls the server-side `/api/db/supabase` endpoint with a verified Firebase ID token,
 * automatic retry on transient mobile/restart network glitches, and timeout protection.
 */
export async function callSupabaseDb<T = unknown>(
  action: string,
  data?: Record<string, unknown>,
  userOverride?: User | null
): Promise<T> {
  const activeUser = userOverride ?? auth.currentUser;
  if (!activeUser) {
    throw new Error('Sesi login belum aktif. Silakan masuk terlebih dahulu.');
  }

  const delays = [0, 400, 1000];
  let forceTokenRefresh = false;
  let lastError: unknown;

  for (let attempt = 0; attempt < delays.length; attempt += 1) {
    if (delays[attempt] > 0) {
      await new Promise((resolve) => globalThis.setTimeout(resolve, delays[attempt]));
    }

    const controller = new AbortController();
    const timeoutId = globalThis.setTimeout(
      () => controller.abort(),
      CALL_FETCH_TIMEOUT_MS
    );

    try {
      const idToken = await activeUser.getIdToken(forceTokenRefresh);
      const res = await fetch(SUPABASE_API_PATH, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ action, data: data ?? {} }),
        signal: controller.signal,
      });
      globalThis.clearTimeout(timeoutId);

      if (res.status === 401 && attempt < delays.length - 1 && !forceTokenRefresh) {
        forceTokenRefresh = true;
        continue;
      }

      if (
        (res.status === 502 || res.status === 503 || res.status === 504) &&
        attempt < delays.length - 1
      ) {
        continue;
      }

      let payload: { ok?: boolean; result?: T; error?: string } | null = null;
      try {
        payload = (await res.json()) as { ok?: boolean; result?: T; error?: string };
      } catch {
        throw new Error(`Respons server Supabase tidak valid (HTTP ${res.status}).`);
      }

      if (!res.ok || !payload?.ok) {
        const err = new Error(
          payload?.error || `Permintaan database Supabase gagal (HTTP ${res.status}).`
        );
        (err as Error & { statusCode?: number }).statusCode = res.status;
        throw err;
      }

      return payload.result as T;
    } catch (err) {
      globalThis.clearTimeout(timeoutId);
      lastError = err;
      if (!isTransientNetworkError(err) || attempt === delays.length - 1) {
        throw err;
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('Failed to fetch Supabase endpoint.');
}
