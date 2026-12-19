import { User } from 'firebase/auth';
import { auth } from '../lib/firebase';

export interface SupabaseStatus {
  configured: boolean;
  phase: number;
}

const SUPABASE_API_PATH = '/api/db/supabase';
const STATUS_CACHE_TTL_MS = 60_000;

let cachedStatus: { value: SupabaseStatus; fetchedAt: number } | null = null;
let inflightStatusPromise: Promise<SupabaseStatus> | null = null;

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
    try {
      const res = await fetch(SUPABASE_API_PATH, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      });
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
 * Calls the server-side `/api/db/supabase` endpoint with a verified Firebase ID token.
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
  const idToken = await activeUser.getIdToken();
  const res = await fetch(SUPABASE_API_PATH, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ action, data: data ?? {} }),
  });

  let payload: { ok?: boolean; result?: T; error?: string } | null = null;
  try {
    payload = (await res.json()) as { ok?: boolean; result?: T; error?: string };
  } catch {
    throw new Error(`Respons server Supabase tidak valid (HTTP ${res.status}).`);
  }

  if (!res.ok || !payload?.ok) {
    throw new Error(
      payload?.error || `Permintaan database Supabase gagal (HTTP ${res.status}).`
    );
  }

  return payload.result as T;
}
