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
  getDoc,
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
import { setPersistedCloudSignIn } from './cloud-config';
import {
  MAX_VAULT_IMAGE_BYTES,
  MAX_VAULT_IMAGE_DATA_URL_CHARS,
  estimateDataUrlBytes,
} from './vault-helpers';
import {
  normalizeMistakeVaultRecord,
  type MistakeVaultRecord,
} from './mistake-vault';
import {
  ONBOARDING_PREF_DOC_ID,
  TOUR_VERSION,
  buildOnboardingPreferencePayload,
  getStoredTourSeenVersion,
  markOnboardingTourSeen,
  normalizeOnboardingPreference,
  shouldMirrorOnboardingToCloud,
} from './onboarding-helpers';
import type { CloudAuthSnapshot, CloudDataMergedPayload, CloudSyncStatus } from './cloudSync';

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

// Keep questionSnippet local-only in IndexedDB so existing Firestore rules remain valid.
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
    lastCardId: norm.lastCardId ? norm.lastCardId.slice(0, 120) : undefined,
    cardStates: norm.cardStates && Object.keys(norm.cardStates).length > 0 ? norm.cardStates : undefined,
    updatedAt: norm.updatedAt.slice(0, 64),
    syncedAt: serverTimestamp(),
  });
}

function sanitizeMistakeVaultPayload(
  item: MistakeVaultRecord,
): Record<string, unknown> | null {
  const norm = normalizeMistakeVaultRecord(item);
  if (!norm || !isSafeDocId(norm.id)) return null;
  return stripUndefined({
    id: norm.id,
    testId: norm.testId.slice(0, 160),
    testTitle: norm.testTitle.slice(0, 240),
    subject: norm.subject.slice(0, 60),
    chapter: norm.chapter.slice(0, 120),
    subtopic: norm.subtopic.slice(0, 120),
    qId: norm.qId.slice(0, 120),
    number: Math.max(0, Math.min(10000, norm.number)),
    questionHtml: norm.questionHtml.slice(0, 16000),
    options: norm.options.slice(0, 10),
    type: norm.type.slice(0, 24),
    userAnswer: norm.userAnswer.slice(0, 200),
    correctAnswer: norm.correctAnswer.slice(0, 200),
    correctOptionIndex: norm.correctOptionIndex !== null ? norm.correctOptionIndex : undefined,
    acceptedAnswers: norm.acceptedAnswers && norm.acceptedAnswers.length > 0 ? norm.acceptedAnswers.slice(0, 10) : undefined,
    acceptedOptionIndices: norm.acceptedOptionIndices && norm.acceptedOptionIndices.length > 0 ? norm.acceptedOptionIndices.slice(0, 10) : undefined,
    solutionHtml: norm.solutionHtml.slice(0, 28000),
    videoUrl: norm.videoUrl.slice(0, 600),
    trapNote: norm.trapNote.slice(0, 2000),
    mistakeTag: norm.mistakeTag,
    attemptOutcome: norm.attemptOutcome,
    personalRule: norm.personalRule.slice(0, 400),
    intervalDays: Math.max(1, Math.min(15, Math.round(norm.intervalDays))),
    nextDueAt: norm.nextDueAt.slice(0, 64),
    status: norm.status,
    inRecallDeck: norm.inRecallDeck ? true : undefined,
    attemptId: norm.attemptId ? norm.attemptId.slice(0, 140) : undefined,
    reviewCount: norm.reviewCount !== undefined ? norm.reviewCount : undefined,
    lastReviewedAt: norm.lastReviewedAt ? norm.lastReviewedAt.slice(0, 64) : undefined,
    createdAt: norm.createdAt.slice(0, 64),
    updatedAt: norm.updatedAt.slice(0, 64),
    syncedAt: serverTimestamp(),
  });
}

function toUserSummary(user: User | null) {
  if (!user) return null;
  return {
    uid: user.uid,
    displayName: user.displayName,
    email: user.email,
    photoURL: user.photoURL,
  };
}

let snapshot: CloudAuthSnapshot = {
  enabled: isCloudEnabled,
  ready: !isCloudEnabled,
  user: null,
  status: 'idle',
  lastSyncedAt: null,
  lastMessage: null,
};

let onSnapshotCallback: ((snap: CloudAuthSnapshot) => void) | null = null;
let onDataMergedCallback: ((merged: CloudDataMergedPayload) => void) | null = null;
let unsubscribeAuth: (() => void) | null = null;
let onlineHandler: (() => void) | null = null;
let offlineHandler: (() => void) | null = null;
let initialized = false;
let activeSyncPromise: Promise<boolean> | null = null;

function emit() {
  if (onSnapshotCallback) {
    try {
      onSnapshotCallback({ ...snapshot });
    } catch {
      // Ignore subscriber errors
    }
  }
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

export function setRuntimeCallbacks(callbacks: {
  onSnapshot?: ((snap: CloudAuthSnapshot) => void) | null;
  onDataMerged?: ((merged: CloudDataMergedPayload) => void) | null;
}): void {
  if (callbacks.onSnapshot !== undefined) {
    onSnapshotCallback = callbacks.onSnapshot;
  }
  if (callbacks.onDataMerged !== undefined) {
    onDataMergedCallback = callbacks.onDataMerged;
  }
}

export function getRuntimeSnapshot(): CloudAuthSnapshot {
  return { ...snapshot };
}

export function initRuntime(): void {
  if (initialized) return;
  initialized = true;

  if (!isCloudEnabled || !auth) {
    snapshot = { ...snapshot, enabled: false, ready: true };
    emit();
    return;
  }

  onlineHandler = () => {
    if (auth?.currentUser && snapshot.status === 'offline') {
      void syncNowWithCloud();
    }
  };
  offlineHandler = () => {
    if (auth?.currentUser) {
      setStatus('offline', 'Offline — changes stay saved locally.');
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('online', onlineHandler);
    window.addEventListener('offline', offlineHandler);
  }

  unsubscribeAuth = onAuthStateChanged(auth, (user) => {
    const prevUid = snapshot.user?.uid || null;
    setPersistedCloudSignIn(Boolean(user));
    snapshot = {
      ...snapshot,
      enabled: true,
      ready: true,
      user: toUserSummary(user),
      status: 'idle',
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

export function disposeRuntime(): void {
  if (unsubscribeAuth) {
    unsubscribeAuth();
    unsubscribeAuth = null;
  }
  if (typeof window !== 'undefined') {
    if (onlineHandler) {
      window.removeEventListener('online', onlineHandler);
      onlineHandler = null;
    }
    if (offlineHandler) {
      window.removeEventListener('offline', offlineHandler);
      offlineHandler = null;
    }
  }
  initialized = false;
}

export async function signInWithGoogle(): Promise<{ ok: boolean; error?: string }> {
  if (!isCloudEnabled || !auth || !googleProvider) {
    return { ok: false, error: 'Cloud sync is not configured.' };
  }
  initRuntime();
  try {
    const cred = await signInWithPopup(auth, googleProvider);
    if (cred?.user) {
      setPersistedCloudSignIn(true);
    }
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
  setPersistedCloudSignIn(false);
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

export async function pushMistakeVaultItem(item: MistakeVaultRecord): Promise<void> {
  const uid = auth?.currentUser?.uid;
  if (!db || !uid || !item) return;
  const payload = sanitizeMistakeVaultPayload(item);
  if (!payload) return;
  const path = `users/${uid}/mistakeVault/${item.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'mistakeVault', item.id), payload);
    if (snapshot.status === 'offline' || snapshot.status === 'error') {
      setStatus('synced', null);
    }
  } catch (err) {
    handleBackgroundWriteError(err, OperationType.WRITE, path);
  }
}

export async function deleteMistakeVaultItemCloud(id: string): Promise<void> {
  const uid = auth?.currentUser?.uid;
  if (!db || !uid || !isSafeDocId(id)) return;
  const path = `users/${uid}/mistakeVault/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'mistakeVault', id));
  } catch (err) {
    handleBackgroundWriteError(err, OperationType.DELETE, path);
  }
}

export async function pushOnboardingSeen(version: string = TOUR_VERSION): Promise<void> {
  const uid = auth?.currentUser?.uid;
  if (!db || !uid) return;
  const clean = buildOnboardingPreferencePayload(version);
  const path = `users/${uid}/preferences/${ONBOARDING_PREF_DOC_ID}`;
  try {
    await setDoc(doc(db, 'users', uid, 'preferences', ONBOARDING_PREF_DOC_ID), {
      tourSeenVersion: clean.tourSeenVersion,
      updatedAt: clean.updatedAt,
      syncedAt: serverTimestamp(),
    });
  } catch (err) {
    handleBackgroundWriteError(err, OperationType.WRITE, path);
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
      const [
        localAttempts,
        localBookmarks,
        localReaderProgress,
        localVault,
        localRecallProgress,
        localMistakeVault,
      ] = await Promise.all([
        StudyHubDB.getAllAttemptsMap(),
        StudyHubDB.getAllBookmarks(),
        StudyHubDB.getAllReaderProgressMap(),
        StudyHubDB.getAllRevisionVaultItems(),
        StudyHubDB.getAllRecallProgressMap(),
        StudyHubDB.getAllMistakeVaultItems(),
      ]);

      const [attSnap, bmSnap, rpSnap, rvSnap, rcSnap, mvSnap, prefSnap] = await Promise.all([
        getDocs(query(collection(db!, 'users', uid, 'attempts'), limit(SYNC_QUERY_LIMIT))),
        getDocs(query(collection(db!, 'users', uid, 'bookmarks'), limit(SYNC_QUERY_LIMIT))),
        getDocs(query(collection(db!, 'users', uid, 'readerProgress'), limit(SYNC_QUERY_LIMIT))),
        getDocs(query(collection(db!, 'users', uid, 'revisionVault'), limit(SYNC_QUERY_LIMIT))),
        getDocs(query(collection(db!, 'users', uid, 'recallProgress'), limit(SYNC_QUERY_LIMIT))),
        getDocs(query(collection(db!, 'users', uid, 'mistakeVault'), limit(SYNC_QUERY_LIMIT))),
        getDoc(doc(db!, 'users', uid, 'preferences', ONBOARDING_PREF_DOC_ID)).catch(() => null),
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

      const cloudMistakeVault: MistakeVaultRecord[] = mvSnap.docs
        .map((d) => normalizeMistakeVaultRecord(stripSyncedMeta(d.data() as Record<string, unknown>)))
        .filter((m): m is MistakeVaultRecord => m !== null);

      const merged = mergeAllCloudRecords(
        {
          attempts: localAttempts,
          bookmarks: localBookmarks,
          readerProgress: localReaderProgress,
          revisionVault: localVault,
          recallProgress: localRecallProgress,
          mistakeVault: localMistakeVault,
        },
        {
          attempts: cloudAttempts,
          bookmarks: cloudBookmarks,
          readerProgress: cloudReaderProgress,
          revisionVault: cloudVault,
          recallProgress: cloudRecallProgress,
          mistakeVault: cloudMistakeVault,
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
      if (merged.toWriteLocal.mistakeVault.length > 0) {
        await Promise.all(merged.toWriteLocal.mistakeVault.map((mv) => StudyHubDB.putMistakeVaultItem(mv)));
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
      for (const mv of merged.toPushCloud.mistakeVault) {
        const payload = sanitizeMistakeVaultPayload(mv);
        if (payload) {
          pushTasks.push(setDoc(doc(db!, 'users', uid, 'mistakeVault', mv.id), payload));
        }
      }

      const cloudOnboardingPref =
        prefSnap && prefSnap.exists()
          ? normalizeOnboardingPreference(stripSyncedMeta(prefSnap.data() as Record<string, unknown>))
          : null;
      const localTourSeen = getStoredTourSeenVersion();
      const onboardingSyncAction = shouldMirrorOnboardingToCloud(
        localTourSeen,
        cloudOnboardingPref?.tourSeenVersion ?? null,
      );
      let onboardingSeenVersion: string | null = null;
      if (onboardingSyncAction === 'pull' && cloudOnboardingPref) {
        onboardingSeenVersion = markOnboardingTourSeen(undefined, cloudOnboardingPref.tourSeenVersion);
      } else if (onboardingSyncAction === 'push') {
        const cleanPref = buildOnboardingPreferencePayload(TOUR_VERSION);
        pushTasks.push(
          setDoc(doc(db!, 'users', uid, 'preferences', ONBOARDING_PREF_DOC_ID), {
            tourSeenVersion: cleanPref.tourSeenVersion,
            updatedAt: cleanPref.updatedAt,
            syncedAt: serverTimestamp(),
          }).catch(() => undefined),
        );
      }

      if (pushTasks.length > 0) {
        await Promise.all(pushTasks);
      }

      if ((merged.localChanged || onboardingSeenVersion) && onDataMergedCallback) {
        onDataMergedCallback({
          attempts: merged.attempts,
          bookmarks: merged.bookmarks,
          readerProgress: merged.readerProgress,
          revisionVault: merged.revisionVault,
          recallProgress: merged.recallProgress,
          mistakeVault: merged.mistakeVault,
          onboardingSeenVersion,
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
