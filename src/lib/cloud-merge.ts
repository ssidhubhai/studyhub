import {
  AttemptRecord,
  BookmarkRecord,
  ReaderProgressRecord,
  RevisionVaultItem,
  normalizeBookmarkRecord,
  normalizeReaderProgressRecord,
  normalizeRevisionVaultItem,
  sanitizeAttemptForStorage,
} from './db';

export interface LocalSyncSnapshot {
  attempts: Record<string, AttemptRecord[]>;
  bookmarks: BookmarkRecord[];
  readerProgress: Record<string, ReaderProgressRecord>;
  revisionVault: RevisionVaultItem[];
}

export interface CloudSyncSnapshot {
  attempts: AttemptRecord[];
  bookmarks: BookmarkRecord[];
  readerProgress: ReaderProgressRecord[];
  revisionVault: RevisionVaultItem[];
}

export interface MergeCollectionResult<TState, TItem> {
  merged: TState;
  toWriteLocal: TItem[];
  toPushCloud: TItem[];
}

export interface MergeAllResult {
  attempts: Record<string, AttemptRecord[]>;
  bookmarks: BookmarkRecord[];
  readerProgress: Record<string, ReaderProgressRecord>;
  revisionVault: RevisionVaultItem[];
  toWriteLocal: {
    attempts: AttemptRecord[];
    bookmarks: BookmarkRecord[];
    readerProgress: ReaderProgressRecord[];
    revisionVault: RevisionVaultItem[];
  };
  toPushCloud: {
    attempts: AttemptRecord[];
    bookmarks: BookmarkRecord[];
    readerProgress: ReaderProgressRecord[];
    revisionVault: RevisionVaultItem[];
  };
  localChanged: boolean;
  pushedCount: number;
  pulledCount: number;
}

function parseTimestampMs(value: string | number | undefined | null): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

function flattenAttempts(map: Record<string, AttemptRecord[]> | undefined | null): AttemptRecord[] {
  const out: AttemptRecord[] = [];
  if (!map || typeof map !== 'object') return out;
  for (const [tid, list] of Object.entries(map)) {
    if (!Array.isArray(list)) continue;
    for (const att of list) {
      if (att && att.attemptId) {
        out.push(sanitizeAttemptForStorage({ ...att, testId: att.testId || tid }));
      }
    }
  }
  return out;
}

export function mergeAttemptsForSync(
  localMap: Record<string, AttemptRecord[]>,
  cloudList: AttemptRecord[],
): MergeCollectionResult<Record<string, AttemptRecord[]>, AttemptRecord> {
  const localById = new Map<string, AttemptRecord>();
  for (const att of flattenAttempts(localMap)) {
    localById.set(att.attemptId, att);
  }

  const cloudById = new Map<string, AttemptRecord>();
  for (const raw of cloudList || []) {
    if (raw && raw.attemptId && raw.testId) {
      cloudById.set(String(raw.attemptId), sanitizeAttemptForStorage(raw));
    }
  }

  const allIds = new Set([...localById.keys(), ...cloudById.keys()]);
  const mergedMap: Record<string, AttemptRecord[]> = {};
  const toWriteLocal: AttemptRecord[] = [];
  const toPushCloud: AttemptRecord[] = [];

  for (const id of allIds) {
    const local = localById.get(id);
    const cloud = cloudById.get(id);
    let chosen: AttemptRecord;

    if (local && !cloud) {
      chosen = local;
      toPushCloud.push(local);
    } else if (!local && cloud) {
      chosen = cloud;
      toWriteLocal.push(cloud);
    } else if (local && cloud) {
      const localTs = parseTimestampMs(local.timestamp);
      const cloudTs = parseTimestampMs(cloud.timestamp);
      if (cloudTs > localTs) {
        chosen = cloud;
        toWriteLocal.push(cloud);
      } else if (localTs > cloudTs) {
        chosen = local;
        toPushCloud.push(local);
      } else if ((local.notes || '').length > (cloud.notes || '').length) {
        chosen = local;
        toPushCloud.push(local);
      } else if ((cloud.notes || '').length > (local.notes || '').length) {
        chosen = cloud;
        toWriteLocal.push(cloud);
      } else {
        chosen = local;
      }
    } else {
      continue;
    }

    if (!mergedMap[chosen.testId]) mergedMap[chosen.testId] = [];
    mergedMap[chosen.testId].push(chosen);
  }

  for (const tid of Object.keys(mergedMap)) {
    mergedMap[tid].sort((a, b) => parseTimestampMs(a.timestamp) - parseTimestampMs(b.timestamp));
  }

  return { merged: mergedMap, toWriteLocal, toPushCloud };
}

export function mergeBookmarksForSync(
  localList: BookmarkRecord[],
  cloudList: BookmarkRecord[],
): MergeCollectionResult<BookmarkRecord[], BookmarkRecord> {
  const localById = new Map<string, BookmarkRecord>();
  for (const raw of localList || []) {
    const norm = normalizeBookmarkRecord(raw);
    if (norm) localById.set(norm.id, norm);
  }

  const cloudById = new Map<string, BookmarkRecord>();
  for (const raw of cloudList || []) {
    const norm = normalizeBookmarkRecord(raw);
    if (norm) cloudById.set(norm.id, norm);
  }

  const allIds = new Set([...localById.keys(), ...cloudById.keys()]);
  const mergedList: BookmarkRecord[] = [];
  const toWriteLocal: BookmarkRecord[] = [];
  const toPushCloud: BookmarkRecord[] = [];

  for (const id of allIds) {
    const local = localById.get(id);
    const cloud = cloudById.get(id);
    if (local && !cloud) {
      mergedList.push(local);
      toPushCloud.push(local);
    } else if (!local && cloud) {
      mergedList.push(cloud);
      toWriteLocal.push(cloud);
    } else if (local && cloud) {
      const localTs = parseTimestampMs(local.createdAt);
      const cloudTs = parseTimestampMs(cloud.createdAt);
      if (cloudTs > localTs) {
        mergedList.push(cloud);
        toWriteLocal.push(cloud);
      } else if (localTs > cloudTs) {
        mergedList.push(local);
        toPushCloud.push(local);
      } else {
        mergedList.push(local);
      }
    }
  }

  mergedList.sort((a, b) => parseTimestampMs(b.createdAt) - parseTimestampMs(a.createdAt));
  return { merged: mergedList, toWriteLocal, toPushCloud };
}

export function mergeReaderProgressForSync(
  localMap: Record<string, ReaderProgressRecord>,
  cloudList: ReaderProgressRecord[],
): MergeCollectionResult<Record<string, ReaderProgressRecord>, ReaderProgressRecord> {
  const localById = new Map<string, ReaderProgressRecord>();
  if (localMap && typeof localMap === 'object') {
    for (const [pid, raw] of Object.entries(localMap)) {
      const norm = normalizeReaderProgressRecord({ ...(raw || {}), packId: (raw && raw.packId) || pid });
      if (norm) localById.set(norm.packId, norm);
    }
  }

  const cloudById = new Map<string, ReaderProgressRecord>();
  for (const raw of cloudList || []) {
    const norm = normalizeReaderProgressRecord(raw);
    if (norm) cloudById.set(norm.packId, norm);
  }

  const allIds = new Set([...localById.keys(), ...cloudById.keys()]);
  const mergedMap: Record<string, ReaderProgressRecord> = {};
  const toWriteLocal: ReaderProgressRecord[] = [];
  const toPushCloud: ReaderProgressRecord[] = [];

  for (const packId of allIds) {
    const local = localById.get(packId);
    const cloud = cloudById.get(packId);

    if (local && !cloud) {
      mergedMap[packId] = local;
      toPushCloud.push(local);
    } else if (!local && cloud) {
      mergedMap[packId] = cloud;
      toWriteLocal.push(cloud);
    } else if (local && cloud) {
      const localTs = parseTimestampMs(local.updatedAt);
      const cloudTs = parseTimestampMs(cloud.updatedAt);
      const unionIds = Array.from(new Set([...local.unlockedIds, ...cloud.unlockedIds]));
      const cloudNewer = cloudTs > localTs;
      const localNewer = localTs > cloudTs;

      const merged: ReaderProgressRecord = {
        packId,
        lastQuestionIndex: cloudNewer ? cloud.lastQuestionIndex : local.lastQuestionIndex,
        unlockedIds: unionIds,
        updatedAt: cloudNewer ? cloud.updatedAt : local.updatedAt,
      };
      mergedMap[packId] = merged;

      const localNeedsUpdate = cloudNewer || unionIds.length > local.unlockedIds.length;
      const cloudNeedsUpdate = localNewer || unionIds.length > cloud.unlockedIds.length;
      if (localNeedsUpdate) toWriteLocal.push(merged);
      if (cloudNeedsUpdate) toPushCloud.push(merged);
    }
  }

  return { merged: mergedMap, toWriteLocal, toPushCloud };
}

function vaultItemVersionMs(item: RevisionVaultItem): number {
  const upd = parseTimestampMs(item.updatedAt);
  const crt = parseTimestampMs(item.createdAt);
  return Math.max(upd, crt);
}

export function mergeRevisionVaultForSync(
  localList: RevisionVaultItem[],
  cloudList: RevisionVaultItem[],
): MergeCollectionResult<RevisionVaultItem[], RevisionVaultItem> {
  const localById = new Map<string, RevisionVaultItem>();
  for (const raw of localList || []) {
    const norm = normalizeRevisionVaultItem(raw);
    if (norm) localById.set(norm.id, norm);
  }

  const cloudById = new Map<string, RevisionVaultItem>();
  for (const raw of cloudList || []) {
    const norm = normalizeRevisionVaultItem(raw);
    if (norm) cloudById.set(norm.id, norm);
  }

  const allIds = new Set([...localById.keys(), ...cloudById.keys()]);
  const mergedList: RevisionVaultItem[] = [];
  const toWriteLocal: RevisionVaultItem[] = [];
  const toPushCloud: RevisionVaultItem[] = [];

  for (const id of allIds) {
    const local = localById.get(id);
    const cloud = cloudById.get(id);

    if (local && !cloud) {
      mergedList.push(local);
      toPushCloud.push(local);
    } else if (!local && cloud) {
      mergedList.push(cloud);
      toWriteLocal.push(cloud);
    } else if (local && cloud) {
      const localVer = vaultItemVersionMs(local);
      const cloudVer = vaultItemVersionMs(cloud);
      if (cloudVer > localVer) {
        mergedList.push(cloud);
        toWriteLocal.push(cloud);
      } else if (localVer > cloudVer) {
        mergedList.push(local);
        toPushCloud.push(local);
      } else {
        mergedList.push(local);
      }
    }
  }

  mergedList.sort((a, b) => parseTimestampMs(b.createdAt) - parseTimestampMs(a.createdAt));
  return { merged: mergedList, toWriteLocal, toPushCloud };
}

export function mergeAllCloudRecords(
  local: LocalSyncSnapshot,
  cloud: CloudSyncSnapshot,
): MergeAllResult {
  const attRes = mergeAttemptsForSync(local.attempts || {}, cloud.attempts || []);
  const bmRes = mergeBookmarksForSync(local.bookmarks || [], cloud.bookmarks || []);
  const rpRes = mergeReaderProgressForSync(local.readerProgress || {}, cloud.readerProgress || []);
  const rvRes = mergeRevisionVaultForSync(local.revisionVault || [], cloud.revisionVault || []);

  const pulledCount =
    attRes.toWriteLocal.length +
    bmRes.toWriteLocal.length +
    rpRes.toWriteLocal.length +
    rvRes.toWriteLocal.length;

  const pushedCount =
    attRes.toPushCloud.length +
    bmRes.toPushCloud.length +
    rpRes.toPushCloud.length +
    rvRes.toPushCloud.length;

  return {
    attempts: attRes.merged,
    bookmarks: bmRes.merged,
    readerProgress: rpRes.merged,
    revisionVault: rvRes.merged,
    toWriteLocal: {
      attempts: attRes.toWriteLocal,
      bookmarks: bmRes.toWriteLocal,
      readerProgress: rpRes.toWriteLocal,
      revisionVault: rvRes.toWriteLocal,
    },
    toPushCloud: {
      attempts: attRes.toPushCloud,
      bookmarks: bmRes.toPushCloud,
      readerProgress: rpRes.toPushCloud,
      revisionVault: rvRes.toPushCloud,
    },
    localChanged: pulledCount > 0,
    pushedCount,
    pulledCount,
  };
}
