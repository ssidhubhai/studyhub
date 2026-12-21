import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import {
  AttemptRecord,
  BookmarkRecord,
  ReaderProgressRecord,
  RecallProgressRecord,
  RevisionVaultItem,
  StudyHubDB,
  normalizeBookmarkRecord,
  normalizeReaderProgressRecord,
  normalizeRecallProgressRecord,
  normalizeRevisionVaultItem,
  sanitizeAttemptForStorage,
} from './db';
import {
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  isCloudEnabled,
  isQuotaOrOfflineError,
  testConnection,
} from './firebase';
import { mergeAllCloudRecords } from './cloud-merge';
import {
  MAX_VAULT_IMAGE_BYTES,
  MAX_VAULT_IMAGE_DATA_URL_CHARS,
  estimateDataUrlBytes,
} from './vault-helpers';

export type CloudSyncStatus = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

export interface CloudAuthSnapshot {
  enabled: boolean;
  ready: boolean;
  user: User | null;
  status: CloudSyncStatus;
  lastSyncedAt: number | null;
  lastMessage: string | null;
}

const SYNC_QUERY_LIMIT = 500;
const VALID_DOC_ID_RE = /^[a-zA-Z0-9._-]{1,180}$/;

function isSafeDocId(id: string | undefined | null): id is string {
  return typeof id === 'string' && VALID_DOC_ID_RE.test(id);
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

function stripSyncedMeta<T extends Record<string, unknown>>(data: T): T {
  const copy: Record<string, unknown> = { ...data };
  delete copy.syncedAt;
  return copy as T;
}

function sanitizeAttemptPayload(attempt: AttemptRecord): Record<string, unknown> {
  const clean = sanitizeAttemptForStorage(attempt);
  return stripUndefined({
    attemptId: clean.attemptId,
    testId: clean.testId,
    attemptNumber: clean.attemptNumber,
    timestamp: clean.timestamp,
    engine: clean.engine,
    redoMode: clean.redoMode,
    redoLabel: clean.redoLabel,
    score: clean.score,
    maxScore: clean.maxScore,
    accuracy: clean.accuracy,
    correct: clean.correct,
    wrong: clean.wrong,
    unattempted: clean.unattempted,
    timeSpentSeconds: clean.timeSpentSeconds,
    perQuestionLimitSec: clean.perQuestionLimitSec,
    overtimeCount: clean.overtimeCount,
    sectionStats: Array.isArray(clean.sectionStats) ? clean.sectionStats.slice(0, 30) : undefined,
    speedQuadrants: clean.speedQuadrants,
    questionBreakdown: Array.isArray(clean.questionBreakdown)
      ? clean.questionBreakdown.slice(0, 500)
      : undefined,
    notes: (clean.notes || '').slice(0, 8000),
    syncedAt: serverTimestamp(),
  });
}

function sanitizeBookmarkPayload(bookmark: BookmarkRecord): Record<string, unknown> | null {
  const norm = normalizeBookmarkRecord(bookmark);
  if (!norm || !isSafeDocId(norm.id)) return null;
  return {
    id: norm.id,
    testId: norm.testId.slice(0, 180),
    testFilename: norm.testFilename.slice(0, 240),
    testTitle: norm.testTitle.slice(0, 300),
    subject: norm.subject.slice(0, 80),
    qId: norm.qId.slice(0, 120),
    number: Math.max(0, Math.min(10000, Number(norm.number) || 0)),
    pyqTag: norm.pyqTag.slice(0, 160),
    createdAt: norm.createdAt.slice(0, 64),
    syncedAt: serverTimestamp(),
  };
}

function sanitizeReaderProgressPayload(
  progress: ReaderProgressRecord,
): Record<string, unknown> | null {
  const norm = normalizeReaderProgressRecord(progress);
  if (!norm || !isSafeDocId(norm.packId)) return null;
  return {
    packId: norm.packId,
    lastQuestionIndex: Math.max(0, Math.min(10000, norm.lastQuestionIndex)),
    unlockedIds: norm.unlockedIds.slice(0, 2000),
    updatedAt: norm.updatedAt.slice(0, 64),
    syncedAt: serverTimestamp(),
  };
}

function sanitizeVaultPayload(item: RevisionVaultItem): {
  payload: Record<string, unknown> | null;
  skippedOversizedImage: boolean;
} {
  const norm = normalizeRevisionVaultItem(item);
  if (!norm || !isSafeDocId(norm.id)) {
    return { payload: null, skippedOversizedImage: false };
  }

  let imageDataUrl = norm.imageDataUrl;
  let skippedOversizedImage = false;
  if (imageDataUrl) {
    const validPrefix = /^data:image\/(webp|jpeg|png|gif);base64,[A-Za-z0-9+/=]+$/.test(imageDataUrl);
    const bytes = estimateDataUrlBytes(imageDataUrl);
    if (!validPrefix || bytes > MAX_VAULT_IMAGE_BYTES || imageDataUrl.length > MAX_VAULT_IMAGE_DATA_URL_CHARS) {
      imageDataUrl = undefined;
      skippedOversizedImage = true;
    }
  }

  const payload = stripUndefined({
    id: norm.id,
    subject: norm.subject,
    status: norm.status,
    type: norm.type,
    title: norm.title ? norm.title.slice(0, 240) : undefined,
    htmlContent: norm.htmlContent ? norm.htmlContent.slice(0, 60000) : undefined,
    imageDataUrl,
    sourceLabel: norm.sourceLabel ? norm.sourceLabel.slice(0, 180) : undefined,
    createdAt: norm.createdAt > 0 ? norm.createdAt : Date.now(),
    updatedAt: norm.updatedAt && norm.updatedAt > 0 ? norm.updatedAt : undefined,
    syncedAt: serverTimestamp(),
  });

  return { payload, skippedOversizedImage };
}

function sanitizeRecallProgressPayload(
  progress: RecallProgressRecord,
): Record<string, unknown> | null {
  const norm = normalizeRecallProgressRecord(progress);
  if (!norm || !isSafeDocId(norm.deckId)) return null;
  return stripUndefined({
    deckId: norm.deckId,
    masteredIds: norm.masteredIds.slice(0, 2000),
    forgotIds: norm.forgotIds.slice(0, 2000),
    lastChapterId: norm.lastChapterId ? norm.lastChapterId.slice(0, 120) : undefined,
    updatedAt: norm.updatedAt.slice(0, 64),
    syncedAt: serverTimestamp(),
  });
}

type SnapshotListener = (snapshot: CloudAuthSnapshot) => void;
type DataMergedListener = (merged: {
  attempts: Record<string, AttemptRecord[]>;
  bookmarks: BookmarkRecord[];
  readerProgress: Record<string, ReaderProgressRecord>;
  revisionVault: RevisionVaultItem[];
  recallProgress: Record<string, RecallProgressRecord>;
  pulledCount: number;
  pushedCount: number;
}) => void;

let snapshot: CloudAuthSnapshot = {
  enabled: isCloudEnabled,
  ready: !isCloudEnabled,
  user: null,
  status: 'idle',
  lastSyncedAt: null,
  lastMessage: null,
};

const listeners = new Set<SnapshotListener>();
let onDataMergedCallback: DataMergedListener | null = null;
let unsubscribeAuth: (() => void) | null = null;
let initialized = false;
let activeSyncPromise: Promise<boolean> | null = null;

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

function setStatus(status: CloudSyncStatus, lastMessage: string | null = null) {
  snapshot = {
    ...snapshot,
    status,
    lastMessage,
    ...(status === 'synced' ? { lastSyncedAt: Date.now() } : {}),
  };
  emit();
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
}

export function initCloudSync(): void {
  if (initialized) return;
  initialized = true;

  if (!isCloudEnabled || !auth) {
    snapshot = { ...snapshot, enabled: false, ready: true };
    emit();
    return;
  }

  const handleOnline = () => {
    if (auth?.currentUser && snapshot.status === 'offline') {
      void syncNowWithCloud();
    }
  };
  const handleOffline = () => {
    if (auth?.currentUser) {
      setStatus('offline', 'Offline — changes stay saved locally.');
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
  }

  unsubscribeAuth = onAuthStateChanged(auth, (user) => {
    const prevUid = snapshot.user?.uid || null;
    snapshot = {
      ...snapshot,
      enabled: true,
      ready: true,
      user: user || null,
      status: user ? 'idle' : 'idle',
      lastMessage: null,
    };
    emit();

    if (user && user.uid !== prevUid) {
      void testConnection().then((ok) => {
        if (!ok && auth?.currentUser?.uid === user.uid) {
          setStatus('offline', 'Offline — using local data.');
        }
      });
      void syncNowWithCloud();
    }
  });
}

export function disposeCloudSync(): void {
  if (unsubscribeAuth) {
    unsubscribeAuth();
    unsubscribeAuth = null;
  }
  initialized = false;
}

export async function signInWithGoogle(): Promise<{ ok: boolean; error?: string }> {
  if (!isCloudEnabled || !auth || !googleProvider) {
    return { ok: false, error: 'Cloud sync is not configured.' };
  }
  try {
    await signInWithPopup(auth, googleProvider);
    return { ok: true };
  } catch (err) {
    const code = String((err as { code?: string })?.code || '');
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return { ok: false };
    }
    if (code === 'auth/network-request-failed') {
      setStatus('offline', 'No internet connection.');
      return { ok: false, error: 'Could not reach Google Sign-In. Check your connection.' };
    }
    return {
      ok: false,
      error: (err instanceof Error && err.message) || 'Google Sign-In failed.',
    };
  }
}

export async function signOutCloud(): Promise<void> {
  if (!auth) return;
  try {
    await signOut(auth);
  } catch {
    // Ignore sign-out errors
  } finally {
    snapshot = {
      ...snapshot,
      user: null,
      status: 'idle',
      lastMessage: null,
    };
    emit();
  }
}

function handleBackgroundWriteError(error: unknown, op: OperationType, path: string): void {
  const kind = isQuotaOrOfflineError(error);
  if (kind === 'offline') {
    setStatus('offline', 'Offline — saved locally.');
    return;
  }
  if (kind === 'quota') {
    setStatus('error', 'Cloud quota reached — saved locally.');
    return;
  }
  handleFirestoreError(error, op, path, { silentIfOffline: true });
  setStatus('error', 'Sync paused — saved locally.');
}

export async function pushAttempt(attempt: AttemptRecord): Promise<void> {
  const uid = auth?.currentUser?.uid;
  if (!db || !uid || !attempt || !isSafeDocId(attempt.attemptId)) return;
  const path = `users/${uid}/attempts/${attempt.attemptId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'attempts', attempt.attemptId), sanitizeAttemptPayload(attempt));
    if (snapshot.status === 'offline' || snapshot.status === 'error') {
      setStatus('synced', null);
    }
  } catch (err) {
    handleBackgroundWriteError(err, OperationType.WRITE, path);
  }
}

export async function pushAttemptsBatch(list: AttemptRecord[]): Promise<void> {
  if (!auth?.currentUser?.uid || !Array.isArray(list) || list.length === 0) return;
  for (const att of list) {
    await pushAttempt(att);
  }
}

export async function pushBookmark(bookmark: BookmarkRecord): Promise<void> {
  const uid = auth?.currentUser?.uid;
  if (!db || !uid || !bookmark) return;
  const payload = sanitizeBookmarkPayload(bookmark);
  if (!payload) return;
  const path = `users/${uid}/bookmarks/${bookmark.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'bookmarks', bookmark.id), payload);
    if (snapshot.status === 'offline' || snapshot.status === 'error') {
      setStatus('synced', null);
    }
  } catch (err) {
    handleBackgroundWriteError(err, OperationType.WRITE, path);
  }
}

export async function deleteBookmarkCloud(id: string): Promise<void> {
  const uid = auth?.currentUser?.uid;
  if (!db || !uid || !isSafeDocId(id)) return;
  const path = `users/${uid}/bookmarks/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'bookmarks', id));
  } catch (err) {
    handleBackgroundWriteError(err, OperationType.DELETE, path);
  }
}

export async function pushReaderProgress(progress: ReaderProgressRecord): Promise<void> {
  const uid = auth?.currentUser?.uid;
  if (!db || !uid || !progress) return;
  const payload = sanitizeReaderProgressPayload(progress);
  if (!payload) return;
  const path = `users/${uid}/readerProgress/${progress.packId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'readerProgress', progress.packId), payload);
    if (snapshot.status === 'offline' || snapshot.status === 'error') {
      setStatus('synced', null);
    }
  } catch (err) {
    handleBackgroundWriteError(err, OperationType.WRITE, path);
  }
}

export async function deleteReaderProgressCloud(packId: string): Promise<void> {
  const uid = auth?.currentUser?.uid;
  if (!db || !uid || !isSafeDocId(packId)) return;
  const path = `users/${uid}/readerProgress/${packId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'readerProgress', packId));
  } catch (err) {
    handleBackgroundWriteError(err, OperationType.DELETE, path);
  }
}

export async function pushRevisionVaultItem(item: RevisionVaultItem): Promise<void> {
  const uid = auth?.currentUser?.uid;
  if (!db || !uid || !item) return;
  const { payload } = sanitizeVaultPayload(item);
  if (!payload) return;
  const path = `users/${uid}/revisionVault/${item.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'revisionVault', item.id), payload);
    if (snapshot.status === 'offline' || snapshot.status === 'error') {
      setStatus('synced', null);
    }
  } catch (err) {
    handleBackgroundWriteError(err, OperationType.WRITE, path);
  }
}

export async function deleteRevisionVaultItemCloud(id: string): Promise<void> {
  const uid = auth?.currentUser?.uid;
  if (!db || !uid || !isSafeDocId(id)) return;
  const path = `users/${uid}/revisionVault/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'revisionVault', id));
  } catch (err) {
    handleBackgroundWriteError(err, OperationType.DELETE, path);
  }
}

export async function pushRecallProgress(progress: RecallProgressRecord): Promise<void> {
  const uid = auth?.currentUser?.uid;
  if (!db || !uid || !progress) return;
  const payload = sanitizeRecallProgressPayload(progress);
  if (!payload) return;
  const path = `users/${uid}/recallProgress/${progress.deckId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'recallProgress', progress.deckId), payload);
    if (snapshot.status === 'offline' || snapshot.status === 'error') {
      setStatus('synced', null);
    }
  } catch (err) {
    handleBackgroundWriteError(err, OperationType.WRITE, path);
  }
}

export async function deleteRecallProgressCloud(deckId: string): Promise<void> {
  const uid = auth?.currentUser?.uid;
  if (!db || !uid || !isSafeDocId(deckId)) return;
  const path = `users/${uid}/recallProgress/${deckId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'recallProgress', deckId));
  } catch (err) {
    handleBackgroundWriteError(err, OperationType.DELETE, path);
  }
}

export async function syncNowWithCloud(): Promise<boolean> {
  const user = auth?.currentUser;
  if (!db || !user) return false;
  if (activeSyncPromise) return activeSyncPromise;

  activeSyncPromise = (async () => {
    const uid = user.uid;
    setStatus('syncing', 'Syncing...');

    try {
      const [localAttempts, localBookmarks, localReaderProgress, localVault, localRecallProgress] =
        await Promise.all([
          StudyHubDB.getAllAttemptsMap(),
          StudyHubDB.getAllBookmarks(),
          StudyHubDB.getAllReaderProgressMap(),
          StudyHubDB.getAllRevisionVaultItems(),
          StudyHubDB.getAllRecallProgressMap(),
        ]);

      const [attSnap, bmSnap, rpSnap, rvSnap, rcSnap] = await Promise.all([
        getDocs(query(collection(db!, 'users', uid, 'attempts'), limit(SYNC_QUERY_LIMIT))),
        getDocs(query(collection(db!, 'users', uid, 'bookmarks'), limit(SYNC_QUERY_LIMIT))),
        getDocs(query(collection(db!, 'users', uid, 'readerProgress'), limit(SYNC_QUERY_LIMIT))),
        getDocs(query(collection(db!, 'users', uid, 'revisionVault'), limit(SYNC_QUERY_LIMIT))),
        getDocs(query(collection(db!, 'users', uid, 'recallProgress'), limit(SYNC_QUERY_LIMIT))),
      ]);

      const cloudAttempts: AttemptRecord[] = attSnap.docs
        .map((d) => sanitizeAttemptForStorage(stripSyncedMeta(d.data() as Record<string, unknown>) as unknown as AttemptRecord))
        .filter((a) => Boolean(a.attemptId && a.testId));

      const cloudBookmarks: BookmarkRecord[] = bmSnap.docs
        .map((d) => normalizeBookmarkRecord(stripSyncedMeta(d.data() as Record<string, unknown>)))
        .filter((b): b is BookmarkRecord => b !== null);

      const cloudReaderProgress: ReaderProgressRecord[] = rpSnap.docs
        .map((d) => normalizeReaderProgressRecord(stripSyncedMeta(d.data() as Record<string, unknown>)))
        .filter((r): r is ReaderProgressRecord => r !== null);

      const cloudVault: RevisionVaultItem[] = rvSnap.docs
        .map((d) => normalizeRevisionVaultItem(stripSyncedMeta(d.data() as Record<string, unknown>)))
        .filter((v): v is RevisionVaultItem => v !== null);

      const cloudRecallProgress: RecallProgressRecord[] = rcSnap.docs
        .map((d) => normalizeRecallProgressRecord(stripSyncedMeta(d.data() as Record<string, unknown>)))
        .filter((r): r is RecallProgressRecord => r !== null);

      const merged = mergeAllCloudRecords(
        {
          attempts: localAttempts,
          bookmarks: localBookmarks,
          readerProgress: localReaderProgress,
          revisionVault: localVault,
          recallProgress: localRecallProgress,
        },
        {
          attempts: cloudAttempts,
          bookmarks: cloudBookmarks,
          readerProgress: cloudReaderProgress,
          revisionVault: cloudVault,
          recallProgress: cloudRecallProgress,
        },
      );

      // Write newer cloud records into local IndexedDB
      if (merged.toWriteLocal.attempts.length > 0) {
        await Promise.all(merged.toWriteLocal.attempts.map((a) => StudyHubDB.saveAttempt(a)));
      }
      if (merged.toWriteLocal.bookmarks.length > 0) {
        await Promise.all(merged.toWriteLocal.bookmarks.map((b) => StudyHubDB.putBookmark(b)));
      }
      if (merged.toWriteLocal.readerProgress.length > 0) {
        await Promise.all(merged.toWriteLocal.readerProgress.map((r) => StudyHubDB.saveReaderProgress(r)));
      }
      if (merged.toWriteLocal.revisionVault.length > 0) {
        await Promise.all(merged.toWriteLocal.revisionVault.map((v) => StudyHubDB.putRevisionVaultItem(v)));
      }
      if (merged.toWriteLocal.recallProgress.length > 0) {
        await Promise.all(merged.toWriteLocal.recallProgress.map((rc) => StudyHubDB.saveRecallProgress(rc)));
      }

      // Push local-only / newer records to Firestore (skipping active sessions & test .json files)
      const pushTasks: Array<Promise<void>> = [];
      for (const a of merged.toPushCloud.attempts) {
        if (isSafeDocId(a.attemptId)) {
          pushTasks.push(
            setDoc(doc(db!, 'users', uid, 'attempts', a.attemptId), sanitizeAttemptPayload(a)),
          );
        }
      }
      for (const b of merged.toPushCloud.bookmarks) {
        const payload = sanitizeBookmarkPayload(b);
        if (payload) {
          pushTasks.push(setDoc(doc(db!, 'users', uid, 'bookmarks', b.id), payload));
        }
      }
      for (const r of merged.toPushCloud.readerProgress) {
        const payload = sanitizeReaderProgressPayload(r);
        if (payload) {
          pushTasks.push(setDoc(doc(db!, 'users', uid, 'readerProgress', r.packId), payload));
        }
      }
      for (const v of merged.toPushCloud.revisionVault) {
        const { payload } = sanitizeVaultPayload(v);
        if (payload) {
          pushTasks.push(setDoc(doc(db!, 'users', uid, 'revisionVault', v.id), payload));
        }
      }
      for (const rc of merged.toPushCloud.recallProgress) {
        const payload = sanitizeRecallProgressPayload(rc);
        if (payload) {
          pushTasks.push(setDoc(doc(db!, 'users', uid, 'recallProgress', rc.deckId), payload));
        }
      }

      if (pushTasks.length > 0) {
        await Promise.all(pushTasks);
      }

      if (merged.localChanged && onDataMergedCallback) {
        onDataMergedCallback({
          attempts: merged.attempts,
          bookmarks: merged.bookmarks,
          readerProgress: merged.readerProgress,
          revisionVault: merged.revisionVault,
          recallProgress: merged.recallProgress,
          pulledCount: merged.pulledCount,
          pushedCount: merged.pushedCount,
        });
      }

      setStatus('synced', null);
      return true;
    } catch (err) {
      const kind = isQuotaOrOfflineError(err);
      if (kind === 'offline') {
        setStatus('offline', 'Offline — changes stay saved locally.');
      } else if (kind === 'quota') {
        setStatus('error', 'Cloud quota limit reached — local data is safe.');
      } else {
        handleFirestoreError(err, OperationType.LIST, `users/${uid}`, { silentIfOffline: true });
        setStatus('error', 'Sync failed — local data is safe.');
      }
      return false;
    } finally {
      activeSyncPromise = null;
    }
  })();

  return activeSyncPromise;
}

export const StudyHubCloud = {
  isCloudEnabled,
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
  setOnCloudDataMerged,
  getCloudAuthSnapshot,
  subscribeCloudAuth,
};
