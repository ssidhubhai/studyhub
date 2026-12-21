import appletConfig from '../../firebase-applet-config.json';

export const CLOUD_SIGNED_IN_KEY = 'studyhub_cloud_signed_in';

export interface ResolvedFirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
  firestoreDatabaseId?: string;
}

function readEnv(key: string): string {
  try {
    const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
    const val = env && env[key];
    return typeof val === 'string' ? val.trim() : '';
  } catch {
    return '';
  }
}

export function resolveFirebaseConfig(): ResolvedFirebaseConfig | null {
  const apiKey = readEnv('VITE_FIREBASE_API_KEY') || String(appletConfig?.apiKey || '').trim();
  const authDomain = readEnv('VITE_FIREBASE_AUTH_DOMAIN') || String(appletConfig?.authDomain || '').trim();
  const projectId = readEnv('VITE_FIREBASE_PROJECT_ID') || String(appletConfig?.projectId || '').trim();
  const storageBucket =
    readEnv('VITE_FIREBASE_STORAGE_BUCKET') || String(appletConfig?.storageBucket || '').trim();
  const messagingSenderId =
    readEnv('VITE_FIREBASE_MESSAGING_SENDER_ID') || String(appletConfig?.messagingSenderId || '').trim();
  const appId = readEnv('VITE_FIREBASE_APP_ID') || String(appletConfig?.appId || '').trim();
  const firestoreDatabaseId =
    readEnv('VITE_FIREBASE_DATABASE_ID') || String(appletConfig?.firestoreDatabaseId || '').trim();

  if (!apiKey || !projectId || !appId || !authDomain) {
    return null;
  }

  return {
    apiKey,
    authDomain,
    projectId,
    storageBucket: storageBucket || undefined,
    messagingSenderId: messagingSenderId || undefined,
    appId,
    firestoreDatabaseId: firestoreDatabaseId || undefined,
  };
}

export function isCloudConfigured(): boolean {
  return resolveFirebaseConfig() !== null;
}

export function hasPersistedCloudSignIn(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(CLOUD_SIGNED_IN_KEY) === '1';
  } catch {
    return false;
  }
}

export function setPersistedCloudSignIn(signedIn: boolean): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (signedIn) {
      localStorage.setItem(CLOUD_SIGNED_IN_KEY, '1');
    } else {
      localStorage.removeItem(CLOUD_SIGNED_IN_KEY);
    }
  } catch {
    // Ignore storage errors (private browsing, quota, etc.)
  }
}
