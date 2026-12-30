import type {
  AttemptRecord,
  BookmarkRecord,
  ReaderProgressRecord,
  RecallProgressRecord,
  RevisionVaultItem,
} from './db';
import type { MistakeVaultRecord } from './mistake-vault';
import {
  CLOUD_SIGNED_IN_KEY,
  hasPersistedCloudSignIn,
  isCloudConfigured,
  setPersistedCloudSignIn,
} from './cloud-config';

export { CLOUD_SIGNED_IN_KEY };

export type CloudSyncStatus = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

export interface CloudUserSummary {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
}

export interface CloudAuthSnapshot {
  enabled: boolean;
  ready: boolean;
  user: CloudUserSummary | null;
  status: CloudSyncStatus;
  lastSyncedAt: number | null;
  lastMessage: string | null;
}

export interface CloudDataMergedPayload {
  attempts: Record<string, AttemptRecord[]>;
  bookmarks: BookmarkRecord[];
  readerProgress: Record<string, ReaderProgressRecord>;
  revisionVault: RevisionVaultItem[];
  recallProgress: Record<string, RecallProgressRecord>;
  mistakeVault: MistakeVaultRecord[];
  onboardingSeenVersion?: string | null;
  pulledCount: number;
  pushedCount: number;
}

type SnapshotListener = (snapshot: CloudAuthSnapshot) => void;
type DataMergedListener = (merged: CloudDataMergedPayload) => void;
type CloudRuntimeModule = typeof import('./cloudSyncRuntime');

export const isCloudEnabled = isCloudConfigured();

let snapshot: CloudAuthSnapshot = {
  enabled: isCloudEnabled,
  ready: true,
  user: null,
  status: 'idle',
  lastSyncedAt: null,
  lastMessage: null,
};

const listeners = new Set<SnapshotListener>();
let onDataMergedCallback: DataMergedListener | null = null;
let runtimeModule: CloudRuntimeModule | null = null;
let runtimeLoadPromise: Promise<CloudRuntimeModule | null> | null = null;
let initialized = false;
let idleTimerId: number | null = null;
let idleCallbackId: number | null = null;

function emit() {
  const current = { ...snapshot };
  listeners.forEach((fn) => {
    try {
      fn(current);
    } catch {
      // Ignore subscriber errors
    }
  });
}

function scheduleAfterPaint(task: () => void): void {
  if (typeof window === 'undefined') return;
  const win = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout?: number }) => number;
  };
  if (typeof win.requestIdleCallback === 'function') {
    idleCallbackId = win.requestIdleCallback(
      () => {
        idleCallbackId = null;
        task();
      },
      { timeout: 2500 },
    );
  } else {
    idleTimerId = window.setTimeout(() => {
      idleTimerId = null;
      task();
    }, 0);
  }
}

function cancelScheduledBoot(): void {
  if (typeof window === 'undefined') return;
  const win = window as Window & { cancelIdleCallback?: (id: number) => void };
  if (idleCallbackId !== null && typeof win.cancelIdleCallback === 'function') {
    win.cancelIdleCallback(idleCallbackId);
    idleCallbackId = null;
  }
  if (idleTimerId !== null) {
    window.clearTimeout(idleTimerId);
    idleTimerId = null;
  }
}

async function ensureCloudRuntime(): Promise<CloudRuntimeModule | null> {
  if (!isCloudEnabled) return null;
  if (runtimeModule) return runtimeModule;
  if (runtimeLoadPromise) return runtimeLoadPromise;

  runtimeLoadPromise = import('./cloudSyncRuntime')
    .then((mod) => {
      runtimeModule = mod;
      mod.setRuntimeCallbacks({
        onSnapshot: (nextSnap) => {
          snapshot = { ...nextSnap };
          emit();
        },
        onDataMerged: (merged) => {
          onDataMergedCallback?.(merged);
        },
      });
      mod.initRuntime();
      return mod;
    })
    .catch((err) => {
      runtimeLoadPromise = null;
      snapshot = {
        ...snapshot,
        ready: true,
        status: 'error',
        lastMessage: 'Cloud sync unavailable — local data is safe.',
      };
      emit();
      console.error('Failed to lazy-load cloud sync runtime:', err);
      return null;
    });

  return runtimeLoadPromise;
}

export function getCloudAuthSnapshot(): CloudAuthSnapshot {
  return { ...snapshot };
}

export function subscribeCloudAuth(listener: SnapshotListener): () => void {
  listeners.add(listener);
  listener(getCloudAuthSnapshot());
  return () => {
    listeners.delete(listener);
  };
}

export function setOnCloudDataMerged(cb: DataMergedListener | null): void {
  onDataMergedCallback = cb;
  if (runtimeModule) {
    runtimeModule.setRuntimeCallbacks({ onDataMerged: cb });
  }
}

export function initCloudSync(): void {
  if (initialized) return;
  initialized = true;

  if (!isCloudEnabled) {
    snapshot = { ...snapshot, enabled: false, ready: true };
    emit();
    return;
  }

  // Always keep Dashboard ready immediately; never block first paint.
  snapshot = { ...snapshot, enabled: true, ready: true };
  emit();

  // Only lazy-load Firebase SDK on startup when user was previously signed in,
  // and only after the initial Dashboard UI has painted.
  if (hasPersistedCloudSignIn()) {
    scheduleAfterPaint(() => {
      void ensureCloudRuntime();
    });
  }
}

export function disposeCloudSync(): void {
  cancelScheduledBoot();
  if (runtimeModule) {
    runtimeModule.disposeRuntime();
  }
  initialized = false;
}

export async function signInWithGoogle(): Promise<{ ok: boolean; error?: string }> {
  if (!isCloudEnabled) {
    return { ok: false, error: 'Cloud sync is not configured.' };
  }
  cancelScheduledBoot();
  const runtime = await ensureCloudRuntime();
  if (!runtime) {
    return { ok: false, error: 'Could not load cloud sign-in. Check your connection.' };
  }
  const result = await runtime.signInWithGoogle();
  if (result.ok) {
    setPersistedCloudSignIn(true);
  }
  return result;
}

export async function signOutCloud(): Promise<void> {
  cancelScheduledBoot();
  setPersistedCloudSignIn(false);
  if (runtimeModule) {
    await runtimeModule.signOutCloud();
    return;
  }
  snapshot = {
    ...snapshot,
    user: null,
    status: 'idle',
    lastMessage: null,
  };
  emit();
}

export async function syncNowWithCloud(): Promise<boolean> {
  if (!runtimeModule) return false;
  return runtimeModule.syncNowWithCloud();
}

export async function pushAttempt(attempt: AttemptRecord): Promise<void> {
  if (!runtimeModule) return;
  return runtimeModule.pushAttempt(attempt);
}

export async function pushAttemptsBatch(list: AttemptRecord[]): Promise<void> {
  if (!runtimeModule) return;
  return runtimeModule.pushAttemptsBatch(list);
}

export async function pushBookmark(bookmark: BookmarkRecord): Promise<void> {
  if (!runtimeModule) return;
  return runtimeModule.pushBookmark(bookmark);
}

export async function deleteBookmarkCloud(id: string): Promise<void> {
  if (!runtimeModule) return;
  return runtimeModule.deleteBookmarkCloud(id);
}

export async function pushReaderProgress(progress: ReaderProgressRecord): Promise<void> {
  if (!runtimeModule) return;
  return runtimeModule.pushReaderProgress(progress);
}

export async function deleteReaderProgressCloud(packId: string): Promise<void> {
  if (!runtimeModule) return;
  return runtimeModule.deleteReaderProgressCloud(packId);
}

export async function pushRevisionVaultItem(item: RevisionVaultItem): Promise<void> {
  if (!runtimeModule) return;
  return runtimeModule.pushRevisionVaultItem(item);
}

export async function deleteRevisionVaultItemCloud(id: string): Promise<void> {
  if (!runtimeModule) return;
  return runtimeModule.deleteRevisionVaultItemCloud(id);
}

export async function pushRecallProgress(progress: RecallProgressRecord): Promise<void> {
  if (!runtimeModule) return;
  return runtimeModule.pushRecallProgress(progress);
}

export async function deleteRecallProgressCloud(deckId: string): Promise<void> {
  if (!runtimeModule) return;
  return runtimeModule.deleteRecallProgressCloud(deckId);
}

export async function pushMistakeVaultItem(item: MistakeVaultRecord): Promise<void> {
  if (!runtimeModule) return;
  return runtimeModule.pushMistakeVaultItem(item);
}

export async function deleteMistakeVaultItemCloud(id: string): Promise<void> {
  if (!runtimeModule) return;
  return runtimeModule.deleteMistakeVaultItemCloud(id);
}

export async function pushOnboardingSeen(version: string): Promise<void> {
  if (!runtimeModule) return;
  return runtimeModule.pushOnboardingSeen(version);
}

export const StudyHubCloud = {
  isCloudEnabled,
  CLOUD_SIGNED_IN_KEY,
  initCloudSync,
  disposeCloudSync,
  signInWithGoogle,
  signOutCloud,
  syncNowWithCloud,
  pushAttempt,
  pushAttemptsBatch,
  pushBookmark,
  deleteBookmarkCloud,
  pushReaderProgress,
  deleteReaderProgressCloud,
  pushRevisionVaultItem,
  deleteRevisionVaultItemCloud,
  pushRecallProgress,
  deleteRecallProgressCloud,
  pushMistakeVaultItem,
  deleteMistakeVaultItemCloud,
  pushOnboardingSeen,
  setOnCloudDataMerged,
  getCloudAuthSnapshot,
  subscribeCloudAuth,
};
