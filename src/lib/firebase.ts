import { getApps, initializeApp } from 'firebase/app';
import {
  Auth,
  GoogleAuthProvider,
  User,
  createUserWithEmailAndPassword,
  getAuth,
  inMemoryPersistence,
  initializeAuth,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  disableNetwork,
  doc,
  enableNetwork,
  getDocFromServer,
  initializeFirestore,
  setLogLevel,
} from 'firebase/firestore';
import { firebaseConfig } from './firebaseConfig';
import { testFirestoreRestReachable } from '../services/firestoreRest';

const app =
  getApps().find((a) => a.name === '[DEFAULT]') ?? initializeApp(firebaseConfig);

export const db = initializeFirestore(
  app,
  {
    experimentalForceLongPolling: true,
    ignoreUndefinedProperties: true,
  },
  firebaseConfig.firestoreDatabaseId || '(default)'
);
export const auth = getAuth(app);
auth.languageCode = 'id';
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

const PREFER_REST_STORAGE_KEY = 'penyetan234_prefer_rest_ts_v1';
const PREFER_REST_TTL_MS = 12 * 60 * 60 * 1000;

function readCachedPreferRest(): boolean {
  try {
    const raw = window.localStorage.getItem(PREFER_REST_STORAGE_KEY);
    if (!raw) return false;
    const ts = Number(raw);
    if (Number.isFinite(ts) && Date.now() - ts < PREFER_REST_TTL_MS) {
      return true;
    }
    window.localStorage.removeItem(PREFER_REST_STORAGE_KEY);
  } catch {
    // Ignore storage access errors
  }
  return false;
}

let preferRestTransport = readCachedPreferRest();

if (preferRestTransport) {
  setLogLevel('silent');
  void disableNetwork(db).catch(() => {});
}

export function shouldPreferRestTransport(): boolean {
  return preferRestTransport;
}

export function markPreferRestTransport(): void {
  try {
    window.localStorage.setItem(PREFER_REST_STORAGE_KEY, String(Date.now()));
  } catch {
    // Ignore storage access errors
  }
  if (preferRestTransport) return;
  preferRestTransport = true;
  setLogLevel('silent');
  void disableNetwork(db).catch(() => {});
}

export async function clearPreferRestTransport(): Promise<void> {
  try {
    window.localStorage.removeItem(PREFER_REST_STORAGE_KEY);
  } catch {
    // Ignore storage access errors
  }
  preferRestTransport = false;
  setLogLevel('silent');
  await enableNetwork(db).catch(() => {});
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  if (!isFirestoreOfflineError(error)) {
    console.error('Firestore Error: ', JSON.stringify(errInfo));
  }
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  // Keep Firestore SDK internal background logs silent; structured errors are surfaced via handleFirestoreError.
  setLogLevel('silent');
  try {
    const probePromise = getDocFromServer(doc(db, 'test', 'connection'));
    probePromise.catch(() => {});

    const raceResult = await Promise.race<'sdk' | 'timeout'>([
      probePromise.then(
        () => 'sdk',
        (err) => {
          throw err;
        }
      ),
      new Promise<'timeout'>((resolve) =>
        window.setTimeout(() => resolve('timeout'), 2000)
      ),
    ]);

    if (raceResult === 'timeout') {
      const restStatus = await testFirestoreRestReachable();
      if (restStatus === 'reachable') {
        markPreferRestTransport();
      } else if (restStatus === 'bad_config') {
        console.error('Please check your Firebase configuration.');
      }
      return;
    }
  } catch (error) {
    if (shouldPreferRestTransport()) {
      const restStatus = await testFirestoreRestReachable();
      if (restStatus === 'bad_config') {
        console.error('Please check your Firebase configuration.');
      }
      return;
    }
    if (isFirestoreOfflineError(error)) {
      const restStatus = await testFirestoreRestReachable();
      if (restStatus === 'reachable') {
        markPreferRestTransport();
      } else if (restStatus === 'bad_config') {
        console.error('Please check your Firebase configuration.');
      }
    }
  }
}

void testConnection();

export const FIREBASE_CONSOLE_UPGRADE_URL = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/firestore/databases/${firebaseConfig.firestoreDatabaseId}/data?openUpgradeDialog=true`;

export function isFirestoreOfflineError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  let target = raw;
  try {
    const parsed = JSON.parse(raw) as { error?: string };
    if (parsed && typeof parsed.error === 'string') {
      target = parsed.error;
    }
  } catch {
    // Use raw message
  }
  const lower = target.toLowerCase();
  return (
    lower.includes('client is offline') ||
    lower.includes('could not reach cloud firestore') ||
    lower.includes('backend didn\'t respond') ||
    lower.includes('unavailable') ||
    lower.includes('network-request-failed') ||
    lower.includes('failed to fetch')
  );
}

export function isFirestoreQuotaError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  let target = raw;
  try {
    const parsed = JSON.parse(raw) as { error?: string };
    if (parsed && typeof parsed.error === 'string') {
      target = parsed.error;
    }
  } catch {
    // Use raw message
  }
  const lower = target.toLowerCase();
  return (
    lower.includes('quota limit exceeded') ||
    lower.includes('quota exceeded') ||
    lower.includes('resource-exhausted') ||
    lower.includes('resource_exhausted')
  );
}

let secondaryProvisioningAuth: Auth | null = null;

function getProvisioningAuth(): Auth {
  if (secondaryProvisioningAuth) return secondaryProvisioningAuth;
  const existing = getApps().find((a) => a.name === 'admin-provisioning');
  if (existing) {
    secondaryProvisioningAuth = getAuth(existing);
    secondaryProvisioningAuth.languageCode = 'id';
    return secondaryProvisioningAuth;
  }
  const secondaryApp = initializeApp(firebaseConfig, 'admin-provisioning');
  secondaryProvisioningAuth = initializeAuth(secondaryApp, {
    persistence: inMemoryPersistence,
  });
  secondaryProvisioningAuth.languageCode = 'id';
  return secondaryProvisioningAuth;
}

export function formatVerificationSendError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: string }).code)
      : '';
  switch (code) {
    case 'auth/too-many-requests':
      return 'Terlalu banyak permintaan pengiriman email verifikasi dalam waktu singkat. Tunggu beberapa menit sebelum mencoba lagi.';
    case 'auth/quota-exceeded':
      return 'Kuota pengiriman email verifikasi harian Firebase telah habis. Coba lagi besok atau atur SMTP kustom di Firebase Console.';
    case 'auth/network-request-failed':
      return 'Koneksi internet bermasalah saat mengirim email verifikasi.';
    case 'auth/unauthorized-continue-uri':
    case 'auth/invalid-continue-uri':
      return 'Domain redirect belum terdaftar di Authorized Domains Firebase Console.';
    default: {
      const msg = err instanceof Error ? err.message : String(err ?? '');
      return msg ? `Gagal mengirim email verifikasi (${code || msg}).` : 'Gagal mengirim email verifikasi.';
    }
  }
}

export async function sendVerificationEmailSafe(
  targetUser: User
): Promise<{ sent: boolean; errorMessage?: string }> {
  try {
    await sendEmailVerification(targetUser, {
      url: window.location.origin,
    });
    return { sent: true };
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: string }).code)
        : '';
    if (
      code === 'auth/unauthorized-continue-uri' ||
      code === 'auth/invalid-continue-uri' ||
      code === 'auth/missing-continue-uri'
    ) {
      try {
        await sendEmailVerification(targetUser);
        return { sent: true };
      } catch (fallbackErr) {
        return {
          sent: false,
          errorMessage: formatVerificationSendError(fallbackErr),
        };
      }
    }
    return {
      sent: false,
      errorMessage: formatVerificationSendError(err),
    };
  }
}

export type ProvisionAccountResult =
  | {
      status: 'created';
      verificationSent: boolean;
      verificationError?: string;
    }
  | {
      status: 'already_exists_verified';
      verificationSent: false;
    }
  | {
      status: 'already_exists_unverified';
      verificationSent: boolean;
      verificationError?: string;
    }
  | {
      status: 'already_exists_different_auth';
      verificationSent: false;
    };

export async function provisionEmailPasswordUser(params: {
  email: string;
  password: string;
  displayName?: string;
}): Promise<ProvisionAccountResult> {
  const secAuth = getProvisioningAuth();
  try {
    const cred = await createUserWithEmailAndPassword(
      secAuth,
      params.email,
      params.password
    );
    if (params.displayName?.trim()) {
      await updateProfile(cred.user, {
        displayName: params.displayName.trim().slice(0, 120),
      }).catch(() => {});
    }
    const sendRes = await sendVerificationEmailSafe(cred.user);
    return {
      status: 'created',
      verificationSent: sendRes.sent,
      verificationError: sendRes.errorMessage,
    };
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: string }).code)
        : '';
    if (code === 'auth/email-already-in-use') {
      try {
        const signInCred = await signInWithEmailAndPassword(
          secAuth,
          params.email,
          params.password
        );
        if (signInCred.user.emailVerified) {
          return { status: 'already_exists_verified', verificationSent: false };
        }
        const sendRes = await sendVerificationEmailSafe(signInCred.user);
        return {
          status: 'already_exists_unverified',
          verificationSent: sendRes.sent,
          verificationError: sendRes.errorMessage,
        };
      } catch {
        return {
          status: 'already_exists_different_auth',
          verificationSent: false,
        };
      }
    }
    throw err;
  } finally {
    await signOut(secAuth).catch(() => {});
  }
}

