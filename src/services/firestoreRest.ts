import { User } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const DB_ROOT = `projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents`;
const REST_BASE = `https://firestore.googleapis.com/v1/${DB_ROOT}`;

type FirestoreRestValue =
  | { nullValue: null }
  | { booleanValue: boolean }
  | { integerValue: string }
  | { doubleValue: number }
  | { timestampValue: string }
  | { stringValue: string }
  | { arrayValue: { values?: FirestoreRestValue[] } }
  | { mapValue: { fields?: Record<string, FirestoreRestValue> } };

export interface RestDocSnapshot {
  id: string;
  exists: () => boolean;
  data: () => Record<string, unknown>;
}

function encodeRestValue(value: unknown): FirestoreRestValue {
  if (value === null || value === undefined) {
    return { nullValue: null };
  }
  if (typeof value === 'boolean') {
    return { booleanValue: value };
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      return { doubleValue: 0 };
    }
    if (Number.isInteger(value) && Number.isSafeInteger(value)) {
      return { integerValue: String(value) };
    }
    return { doubleValue: value };
  }
  if (typeof value === 'string') {
    return { stringValue: value };
  }
  if (value instanceof Date) {
    return { timestampValue: value.toISOString() };
  }
  if (typeof value === 'object' && value !== null) {
    const maybeTs = value as {
      toISOString?: () => unknown;
      seconds?: unknown;
      nanoseconds?: unknown;
      toDate?: () => Date;
    };
    if (typeof maybeTs.toISOString === 'function') {
      const iso = maybeTs.toISOString();
      if (typeof iso === 'string' && iso.length > 0) {
        return { timestampValue: iso };
      }
    }
    if (
      typeof maybeTs.seconds === 'number' &&
      typeof maybeTs.nanoseconds === 'number'
    ) {
      const baseIso = new Date(maybeTs.seconds * 1000).toISOString();
      if (maybeTs.nanoseconds > 0) {
        const frac = String(maybeTs.nanoseconds)
          .padStart(9, '0')
          .replace(/0+$/, '');
        return { timestampValue: `${baseIso.slice(0, 19)}.${frac}Z` };
      }
      return { timestampValue: `${baseIso.slice(0, 19)}Z` };
    }
    if (typeof maybeTs.toDate === 'function') {
      const d = maybeTs.toDate();
      if (d instanceof Date && !Number.isNaN(d.getTime())) {
        return { timestampValue: d.toISOString() };
      }
    }
  }
  if (Array.isArray(value)) {
    const encoded = value
      .filter((item) => item !== undefined)
      .map((item) => encodeRestValue(item));
    return encoded.length > 0
      ? { arrayValue: { values: encoded } }
      : { arrayValue: {} };
  }
  if (typeof value === 'object') {
    const fields: Record<string, FirestoreRestValue> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        fields[k] = encodeRestValue(v);
      }
    }
    return Object.keys(fields).length > 0
      ? { mapValue: { fields } }
      : { mapValue: {} };
  }
  return { stringValue: String(value) };
}

function decodeRestValue(value: FirestoreRestValue | undefined): unknown {
  if (!value || typeof value !== 'object') return undefined;
  if ('nullValue' in value) return null;
  if ('booleanValue' in value) return Boolean(value.booleanValue);
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return Number(value.doubleValue);
  if ('stringValue' in value) return value.stringValue;
  if ('timestampValue' in value) {
    const rawTimestamp = value.timestampValue;
    const ms = Date.parse(rawTimestamp);
    return {
      toMillis: () => (Number.isFinite(ms) ? ms : 0),
      toDate: () => new Date(Number.isFinite(ms) ? ms : 0),
      toISOString: () => rawTimestamp,
    };
  }
  if ('arrayValue' in value) {
    return (value.arrayValue?.values ?? []).map((v) => decodeRestValue(v));
  }
  if ('mapValue' in value) {
    const out: Record<string, unknown> = {};
    const fields = value.mapValue?.fields ?? {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = decodeRestValue(v);
    }
    return out;
  }
  return undefined;
}

function encodeFields(
  obj: Record<string, unknown>,
  excludeKeys: Set<string>
): Record<string, FirestoreRestValue> {
  const fields: Record<string, FirestoreRestValue> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (excludeKeys.has(k) || v === undefined) continue;
    fields[k] = encodeRestValue(v);
  }
  return fields;
}

function decodeDocFields(
  fields?: Record<string, FirestoreRestValue>
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!fields) return out;
  for (const [k, v] of Object.entries(fields)) {
    out[k] = decodeRestValue(v);
  }
  return out;
}

async function getAuthHeaders(
  user: User,
  forceRefresh = false
): Promise<Record<string, string>> {
  const token = await user.getIdToken(forceRefresh);
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

function isRetryableNetworkError(err: unknown): boolean {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code).toLowerCase()
      : '';
  const msg = (err instanceof Error ? err.message : String(err ?? '')).toLowerCase();
  return (
    code.includes('network-request-failed') ||
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('network-request-failed') ||
    msg.includes('load failed') ||
    msg.includes('aborted') ||
    msg.includes('timeout')
  );
}

async function fetchRestWithRetry(
  user: User,
  url: string,
  initBuilder: (headers: Record<string, string>) => RequestInit
): Promise<Response> {
  const delays = [0, 350, 900];
  let lastError: unknown;
  let forceRefresh = false;

  for (let attempt = 0; attempt < delays.length; attempt++) {
    if (delays[attempt] > 0) {
      await new Promise((r) => setTimeout(r, delays[attempt]));
    }
    const controller = new AbortController();
    const timeoutId = globalThis.setTimeout(() => controller.abort(), 15000);
    try {
      const headers = await getAuthHeaders(user, forceRefresh);
      const res = await fetch(url, {
        ...initBuilder(headers),
        signal: controller.signal,
      });
      globalThis.clearTimeout(timeoutId);

      if (res.status === 401 && attempt < delays.length - 1) {
        forceRefresh = true;
        continue;
      }
      if (
        (res.status === 502 || res.status === 503 || res.status === 504) &&
        attempt < delays.length - 1
      ) {
        continue;
      }
      return res;
    } catch (err) {
      globalThis.clearTimeout(timeoutId);
      lastError = err;
      if (!isRetryableNetworkError(err) || attempt === delays.length - 1) {
        throw err;
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('Failed to fetch Firestore REST endpoint.');
}

async function parseRestError(res: Response): Promise<Error> {
  let msg = `Firestore REST error (${res.status})`;
  try {
    const raw = (await res.json()) as
      | { error?: { message?: string; status?: string } }
      | Array<{ error?: { message?: string; status?: string } }>;
    const body = Array.isArray(raw) ? raw[0] : raw;
    if (body?.error?.message) {
      msg = body.error.message;
    } else if (body?.error?.status) {
      msg = body.error.status;
    }
  } catch {
    // Keep status fallback
  }
  if (
    res.status === 403 &&
    (msg.startsWith('Firestore REST error') || msg === 'PERMISSION_DENIED')
  ) {
    msg = 'Missing or insufficient permissions.';
  }
  if (res.status === 429 && !msg.toLowerCase().includes('quota')) {
    msg = 'Quota exceeded.';
  }
  return new Error(msg);
}

export async function restGetDoc(
  user: User,
  docPath: string
): Promise<RestDocSnapshot> {
  const url = `${REST_BASE}/${docPath}?key=${encodeURIComponent(firebaseConfig.apiKey)}`;
  const res = await fetchRestWithRetry(user, url, (headers) => ({
    method: 'GET',
    headers,
  }));
  const docId = docPath.split('/').pop() || '';

  if (res.status === 404) {
    return {
      id: docId,
      exists: () => false,
      data: () => ({}),
    };
  }
  if (!res.ok) {
    throw await parseRestError(res);
  }

  const json = (await res.json()) as {
    fields?: Record<string, FirestoreRestValue>;
  };
  const decoded = decodeDocFields(json.fields);
  return {
    id: docId,
    exists: () => true,
    data: () => decoded,
  };
}

export interface RestCommitWriteInput {
  type: 'set' | 'update' | 'delete';
  docPath: string;
  data?: Record<string, unknown>;
  serverTimestampFields?: string[];
}

export async function restCommitWrites(
  user: User,
  writes: RestCommitWriteInput[]
): Promise<void> {
  if (writes.length === 0) return;
  const url = `${REST_BASE}:commit?key=${encodeURIComponent(firebaseConfig.apiKey)}`;

  const formattedWrites = writes.map((w) => {
    const fullName = `${DB_ROOT}/${w.docPath}`;
    if (w.type === 'delete') {
      return { delete: fullName };
    }

    const tsFields = w.serverTimestampFields ?? [];
    const tsSet = new Set(tsFields);
    const rawData = w.data ?? {};
    const fields = encodeFields(rawData, tsSet);
    const updateTransforms = tsFields.map((fieldPath) => ({
      fieldPath,
      setToServerValue: 'REQUEST_TIME',
    }));

    if (w.type === 'update') {
      const fieldPaths = Object.keys(fields);
      return {
        update: {
          name: fullName,
          fields,
        },
        updateMask: {
          fieldPaths,
        },
        currentDocument: { exists: true },
        ...(updateTransforms.length > 0 ? { updateTransforms } : {}),
      };
    }

    return {
      update: {
        name: fullName,
        fields,
      },
      ...(updateTransforms.length > 0 ? { updateTransforms } : {}),
    };
  });

  const payloadBody = JSON.stringify({ writes: formattedWrites });
  const res = await fetchRestWithRetry(user, url, (headers) => ({
    method: 'POST',
    headers,
    body: payloadBody,
  }));

  if (!res.ok) {
    throw await parseRestError(res);
  }
}

export async function restSetDoc(
  user: User,
  docPath: string,
  data: Record<string, unknown>,
  serverTimestampFields: string[] = ['createdAt', 'updatedAt']
): Promise<void> {
  await restCommitWrites(user, [
    { type: 'set', docPath, data, serverTimestampFields },
  ]);
}

export async function restUpdateDoc(
  user: User,
  docPath: string,
  data: Record<string, unknown>,
  serverTimestampFields: string[] = ['updatedAt']
): Promise<void> {
  await restCommitWrites(user, [
    { type: 'update', docPath, data, serverTimestampFields },
  ]);
}

export async function restDeleteDoc(
  user: User,
  docPath: string
): Promise<void> {
  await restCommitWrites(user, [{ type: 'delete', docPath }]);
}

export async function restListCollection(
  user: User,
  parentPath: string,
  collectionId: string,
  limitCount: number,
  whereEquals?: { fieldPath: string; stringValue: string }
): Promise<RestDocSnapshot[]> {
  const parentSegment = parentPath ? `/${parentPath}` : '';
  const url = `${REST_BASE}${parentSegment}:runQuery?key=${encodeURIComponent(firebaseConfig.apiKey)}`;

  const structuredQuery: Record<string, unknown> = {
    from: [{ collectionId }],
    limit: limitCount,
  };

  if (whereEquals) {
    structuredQuery.where = {
      fieldFilter: {
        field: { fieldPath: whereEquals.fieldPath },
        op: 'EQUAL',
        value: { stringValue: whereEquals.stringValue },
      },
    };
  }

  const queryBody = JSON.stringify({ structuredQuery });
  const res = await fetchRestWithRetry(user, url, (headers) => ({
    method: 'POST',
    headers,
    body: queryBody,
  }));

  if (!res.ok) {
    throw await parseRestError(res);
  }

  const rows = (await res.json()) as Array<{
    document?: {
      name: string;
      fields?: Record<string, FirestoreRestValue>;
    };
  }>;

  const docs: RestDocSnapshot[] = [];
  for (const row of rows) {
    if (!row.document) continue;
    const id = row.document.name.split('/').pop() || '';
    const decoded = decodeDocFields(row.document.fields);
    docs.push({
      id,
      exists: () => true,
      data: () => decoded,
    });
  }
  return docs;
}

export type RestReachabilityResult = 'reachable' | 'offline' | 'bad_config';

export async function testFirestoreRestReachable(): Promise<RestReachabilityResult> {
  if (
    !firebaseConfig.projectId ||
    !firebaseConfig.apiKey ||
    !firebaseConfig.firestoreDatabaseId ||
    firebaseConfig.projectId === 'remixed-project-id'
  ) {
    return 'bad_config';
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return 'offline';
  }

  const url = `${REST_BASE}/test/connection?key=${encodeURIComponent(firebaseConfig.apiKey)}`;
  const delays = [0, 450];

  for (let attempt = 0; attempt < delays.length; attempt++) {
    if (delays[attempt] > 0) {
      await new Promise((r) => setTimeout(r, delays[attempt]));
    }
    const controller = new AbortController();
    const timeoutId = globalThis.setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(url, { method: 'GET', signal: controller.signal });
      globalThis.clearTimeout(timeoutId);
      // 200 or 403 PERMISSION_DENIED confirms Firestore database exists and config is valid
      if (res.status === 200 || res.status === 401 || res.status === 403) {
        return 'reachable';
      }
      if (res.status === 400 || res.status === 404) {
        return 'bad_config';
      }
      if (res.status > 0 && res.status < 500) {
        return 'reachable';
      }
    } catch {
      globalThis.clearTimeout(timeoutId);
    }
  }

  return 'offline';
}
