import localJsonConfig from 'virtual:firebase-local-config';

export interface FirebaseAppletConfig {
  projectId: string;
  appId: string;
  apiKey: string;
  authDomain: string;
  firestoreDatabaseId: string;
  storageBucket: string;
  messagingSenderId: string;
  measurementId?: string;
  oAuthClientId?: string;
  recaptchaSiteKey?: string;
}

const env = import.meta.env ?? {};

function readConfigField(
  envKey: string,
  fallbackValue: string | undefined
): string {
  const envVal = (env as Record<string, unknown>)[envKey];
  if (typeof envVal === 'string' && envVal.trim().length > 0) {
    return envVal.trim();
  }
  return typeof fallbackValue === 'string' ? fallbackValue.trim() : '';
}

export const firebaseConfig: FirebaseAppletConfig = {
  projectId: readConfigField('VITE_FIREBASE_PROJECT_ID', localJsonConfig.projectId),
  appId: readConfigField('VITE_FIREBASE_APP_ID', localJsonConfig.appId),
  apiKey: readConfigField('VITE_FIREBASE_API_KEY', localJsonConfig.apiKey),
  authDomain: readConfigField('VITE_FIREBASE_AUTH_DOMAIN', localJsonConfig.authDomain),
  firestoreDatabaseId: readConfigField(
    'VITE_FIREBASE_FIRESTORE_DATABASE_ID',
    localJsonConfig.firestoreDatabaseId
  ),
  storageBucket: readConfigField(
    'VITE_FIREBASE_STORAGE_BUCKET',
    localJsonConfig.storageBucket
  ),
  messagingSenderId: readConfigField(
    'VITE_FIREBASE_MESSAGING_SENDER_ID',
    localJsonConfig.messagingSenderId
  ),
  measurementId: readConfigField(
    'VITE_FIREBASE_MEASUREMENT_ID',
    localJsonConfig.measurementId
  ),
  oAuthClientId: readConfigField(
    'VITE_FIREBASE_OAUTH_CLIENT_ID',
    localJsonConfig.oAuthClientId
  ),
  recaptchaSiteKey: readConfigField(
    'VITE_FIREBASE_RECAPTCHA_SITE_KEY',
    localJsonConfig.recaptchaSiteKey
  ),
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.projectId &&
    firebaseConfig.appId &&
    firebaseConfig.firestoreDatabaseId
);
