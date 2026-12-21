import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type Auth } from 'firebase/auth';
import { getFirestore, doc, getDocFromServer, type Firestore } from 'firebase/firestore';
import appletConfig from '../../firebase-applet-config.json';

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
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: Array<{
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }>;
  };
}

interface ResolvedFirebaseConfig {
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

function resolveFirebaseConfig(): ResolvedFirebaseConfig | null {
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

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;
let googleProvider: GoogleAuthProvider | null = null;
let isCloudEnabled = false;

const resolvedConfig = resolveFirebaseConfig();

if (resolvedConfig) {
  try {
    app =
      getApps().length > 0
        ? getApps()[0]
        : initializeApp({
            apiKey: resolvedConfig.apiKey,
            authDomain: resolvedConfig.authDomain,
            projectId: resolvedConfig.projectId,
            storageBucket: resolvedConfig.storageBucket,
            messagingSenderId: resolvedConfig.messagingSenderId,
            appId: resolvedConfig.appId,
          });

    auth = getAuth(app);
    db = resolvedConfig.firestoreDatabaseId
      ? getFirestore(app, resolvedConfig.firestoreDatabaseId)
      : getFirestore(app);
    googleProvider = new GoogleAuthProvider();
    googleProvider.setCustomParameters({ prompt: 'select_account' });
    isCloudEnabled = true;
  } catch {
    app = null;
    auth = null;
    db = null;
    googleProvider = null;
    isCloudEnabled = false;
  }
}

export function buildFirestoreErrorInfo(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): FirestoreErrorInfo {
  const user = auth?.currentUser;
  return {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: user?.uid,
      email: user?.email,
      emailVerified: user?.emailVerified,
      isAnonymous: user?.isAnonymous,
      tenantId: user?.tenantId,
      providerInfo:
        user?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) || [],
    },
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
  options?: { rethrow?: boolean; silentIfOffline?: boolean },
): FirestoreErrorInfo {
  const errInfo = buildFirestoreErrorInfo(error, operationType, path);
  const code = String((error as { code?: string })?.code || '');
  const isOffline =
    code === 'unavailable' ||
    code === 'failed-precondition' ||
    errInfo.error.toLowerCase().includes('offline') ||
    errInfo.error.toLowerCase().includes('network');

  if (!options?.silentIfOffline || !isOffline) {
    console.error('Firestore Error:', JSON.stringify(errInfo));
  }
  if (options?.rethrow) {
    throw new Error(JSON.stringify(errInfo));
  }
  return errInfo;
}

export function isQuotaOrOfflineError(error: unknown): 'offline' | 'quota' | 'permission' | 'other' {
  const code = String((error as { code?: string })?.code || '').toLowerCase();
  const msg = String(error instanceof Error ? error.message : error || '').toLowerCase();
  if (code === 'unavailable' || msg.includes('offline') || msg.includes('network') || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
    return 'offline';
  }
  if (code === 'resource-exhausted' || msg.includes('quota')) {
    return 'quota';
  }
  if (code === 'permission-denied' || msg.includes('permission')) {
    return 'permission';
  }
  return 'other';
}

export async function testConnection(): Promise<boolean> {
  if (!db || !isCloudEnabled) return false;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    const kind = isQuotaOrOfflineError(error);
    if (kind === 'offline') {
      return false;
    }
    // Unauthenticated/default-deny permission errors on probe doc mean server is reachable.
    return kind === 'permission';
  }
}

export { app, auth, db, googleProvider, isCloudEnabled };
