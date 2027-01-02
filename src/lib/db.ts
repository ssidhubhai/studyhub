import {
  normalizeMistakeVaultRecord,
  type MistakeVaultRecord,
} from './mistake-vault';

export type { MistakeVaultRecord };

export interface OptionHistoryEntry {
  answer: number | string | null;
  atSec: number;
}

export interface AttemptBreakdownEntry {
  id: string;
  num: number;
  label?: string;
  sectionId?: string;
  section?: string;
  subject?: string;
  type?: string;
  status: 'correct' | 'wrong' | 'unattempted' | 'unverified' | 'dropped' | string;
  userAnswer?: string;
  correctAnswer?: string;
  marks?: number;
  timeSpentSec?: number;
  overtime?: boolean;
  firstVisitAtSec?: number | null;
  visitCount?: number;
  answeredAtElapsedSec?: number | null;
  optionHistory?: OptionHistoryEntry[];
  markedForReview?: boolean;
  isDropped?: boolean;
  switchTag?: string | null;
}

export interface AttemptRecord {
  attemptId: string;
  testId: string;
  attemptNumber: number;
  timestamp: string;
  engine?: string;
  subject?: string;
  examMode?: 'full-mock' | 'chapter-drill' | string;
  isNonStandard?: boolean;
  focusLossCount?: number;
  droppedCount?: number;
  negativeMarksLost?: number;
  redoMode?: boolean;
  redoLabel?: string;
  score: number;
  maxScore: number;
  accuracy: number;
  correct: number;
  wrong: number;
  unattempted: number;
  timeSpentSeconds: number;
  perQuestionLimitSec?: number;
  overtimeCount?: number;
  sectionStats?: unknown[];
  speedQuadrants?: Record<string, number>;
  questionBreakdown?: AttemptBreakdownEntry[];
  notes: string;
}

export interface SessionRecord {
  testId: string;
  engine: 'cbt-v1' | 'legacy' | string;
  attemptNumber: number;
  elapsedSeconds: number;
  paused: boolean;
  updatedAt: string;
  domSnapshot?: {
    scrollX: number;
    scrollY: number;
    fields: unknown[];
  };
  customState?: unknown;
  cbtState?: Record<string, unknown>;
}

export interface BookmarkRecord {
  id: string;
  testId: string;
  testFilename: string;
  testTitle: string;
  subject: string;
  qId: string;
  number: number;
  pyqTag: string;
  questionSnippet?: string;
  createdAt: string;
}

export interface ReaderProgressRecord {
  packId: string;
  lastQuestionIndex: number;
  unlockedIds: string[];
  updatedAt: string;
}

export type VaultSubject = 'Physics' | 'Chemistry' | 'Maths';
export type VaultStatus = 'active' | 'mastered';
export type VaultItemType = 'clip' | 'image' | 'note';

export interface RevisionVaultItem {
  id: string;
  subject: VaultSubject;
  status: VaultStatus;
  type: VaultItemType;
  title?: string;
  htmlContent?: string;
  imageDataUrl?: string;
  sourceLabel?: string;
  createdAt: number;
  updatedAt?: number;
}

export interface RecallCardReviewState {
  reps: number;
  intervalDays: number;
  ease: number;
  lapses: number;
  dueAt: string;
  lastReviewedAt: string;
}

export interface RecallProgressRecord {
  deckId: string;
  masteredIds: string[];
  forgotIds: string[];
  lastChapterId?: string;
  lastCardId?: string;
  cardStates?: Record<string, RecallCardReviewState>;
  updatedAt: string;
}

export interface StudyHubBackupPayload {
  version: number;
  exportedAt: string;
  attempts: Record<string, AttemptRecord[]>;
  sessions: Record<string, SessionRecord>;
  bookmarks: BookmarkRecord[];
  readerProgress: Record<string, ReaderProgressRecord>;
  revisionVault: RevisionVaultItem[];
  recallProgress: Record<string, RecallProgressRecord>;
  mistakeVault: MistakeVaultRecord[];
}

export interface MergeBackupResult {
  attempts: Record<string, AttemptRecord[]>;
  sessions: Record<string, SessionRecord>;
  bookmarks: BookmarkRecord[];
  readerProgress: Record<string, ReaderProgressRecord>;
  revisionVault: RevisionVaultItem[];
  recallProgress: Record<string, RecallProgressRecord>;
  mistakeVault: MistakeVaultRecord[];
  addedAttempts: number;
  addedSessions: number;
  addedBookmarks: number;
  addedReaderProgress: number;
  addedRevisionVault: number;
  addedRecallProgress: number;
  addedMistakeVault: number;
}

export interface FileCacheRecord {
  filename: string;
  version: string;
  data: unknown;
  cachedAt: number;
}

export const DB_NAME = 'studyhub_db';
export const DB_VERSION = 6;
export const STORES = {
  ATTEMPTS: 'attempts',
  SESSIONS: 'sessions',
  BOOKMARKS: 'bookmarks',
  READER_PROGRESS: 'readerProgress',
  REVISION_VAULT: 'revisionVault',
  RECALL_PROGRESS: 'recallProgress',
  FILE_CACHE: 'fileCache',
  MISTAKE_VAULT: 'mistakeVault',
} as const;

const MIGRATION_FLAG_KEY = 'studyhub_idb_migrated_v1';
const LEGACY_ATTEMPTS_KEY = 'studyhub_attempts';
const LEGACY_SESSION_PREFIX = 'studyhub_session_';

export function sanitizeAttemptForStorage(raw: AttemptRecord): AttemptRecord {
  const stripImg = (val: unknown, maxLen: number): string | undefined => {
    if (val === undefined || val === null) return undefined;
    let str = String(val);
    if (/data:image\//i.test(str)) {
      str = str.replace(/data:image\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+/gi, '[image]');
    }
    return str.length > maxLen ? str.slice(0, maxLen) : str;
  };

  const cleanBreakdown = Array.isArray(raw.questionBreakdown)
    ? raw.questionBreakdown.map((q) => {
        const entry: AttemptBreakdownEntry = {
          id: String(q.id),
          num: Number(q.num) || 0,
          status: q.status,
        };
        if (q.label) entry.label = String(q.label);
        if (q.sectionId) entry.sectionId = String(q.sectionId);
        if (q.section) entry.section = String(q.section);
        if (q.subject) entry.subject = String(q.subject).slice(0, 60);
        if (q.type) entry.type = String(q.type);
        const ua = stripImg(q.userAnswer, 500);
        if (ua !== undefined) entry.userAnswer = ua;
        const ca = stripImg(q.correctAnswer, 500);
        if (ca !== undefined) entry.correctAnswer = ca;
        if (q.marks !== undefined) entry.marks = Number(q.marks);
        if (q.timeSpentSec !== undefined) entry.timeSpentSec = Math.max(0, Math.round(Number(q.timeSpentSec) || 0));
        if (q.overtime !== undefined) entry.overtime = Boolean(q.overtime);
        if (q.firstVisitAtSec !== undefined && q.firstVisitAtSec !== null && Number.isFinite(Number(q.firstVisitAtSec))) {
          entry.firstVisitAtSec = Math.max(0, Math.round(Number(q.firstVisitAtSec)));
        }
        if (q.visitCount !== undefined && Number.isFinite(Number(q.visitCount))) {
          entry.visitCount = Math.max(0, Math.round(Number(q.visitCount)));
        }
        if (q.answeredAtElapsedSec !== undefined && q.answeredAtElapsedSec !== null && Number.isFinite(Number(q.answeredAtElapsedSec))) {
          entry.answeredAtElapsedSec = Math.max(0, Math.round(Number(q.answeredAtElapsedSec)));
        }
        if (Array.isArray(q.optionHistory) && q.optionHistory.length > 0) {
          entry.optionHistory = q.optionHistory
            .filter((h) => h && typeof h === 'object' && Number.isFinite(Number(h.atSec)))
            .slice(-40)
            .map((h) => ({
              answer: h.answer === null || h.answer === undefined ? null : (typeof h.answer === 'number' ? h.answer : String(h.answer).slice(0, 64)),
              atSec: Math.max(0, Math.round(Number(h.atSec))),
            }));
        }
        if (q.markedForReview !== undefined) entry.markedForReview = Boolean(q.markedForReview);
        if (q.isDropped !== undefined) entry.isDropped = Boolean(q.isDropped);
        if (q.switchTag) entry.switchTag = String(q.switchTag).slice(0, 16);
        return entry;
      })
    : undefined;

  return {
    attemptId: String(raw.attemptId),
    testId: String(raw.testId),
    attemptNumber: Math.max(1, Number(raw.attemptNumber) || 1),
    timestamp: raw.timestamp || new Date().toISOString(),
    ...(raw.engine ? { engine: String(raw.engine) } : {}),
    ...(raw.subject ? { subject: String(raw.subject).slice(0, 60) } : {}),
    ...(raw.examMode ? { examMode: String(raw.examMode) } : {}),
    ...(raw.isNonStandard ? { isNonStandard: true } : {}),
    ...(Number.isFinite(Number(raw.focusLossCount)) ? { focusLossCount: Math.max(0, Math.round(Number(raw.focusLossCount))) } : {}),
    ...(Number.isFinite(Number(raw.droppedCount)) ? { droppedCount: Math.max(0, Math.round(Number(raw.droppedCount))) } : {}),
    ...(Number.isFinite(Number(raw.negativeMarksLost)) ? { negativeMarksLost: Math.max(0, Number(raw.negativeMarksLost)) } : {}),
    ...(raw.redoMode ? { redoMode: true } : {}),
    ...(raw.redoLabel ? { redoLabel: String(raw.redoLabel) } : {}),
    score: Number(raw.score) || 0,
    maxScore: Number(raw.maxScore) || 100,
    accuracy: Number(raw.accuracy) || 0,
    correct: Math.max(0, Math.round(Number(raw.correct) || 0)),
    wrong: Math.max(0, Math.round(Number(raw.wrong) || 0)),
    unattempted: Math.max(0, Math.round(Number(raw.unattempted) || 0)),
    timeSpentSeconds: Math.max(0, Math.round(Number(raw.timeSpentSeconds) || 0)),
    ...(Number.isFinite(Number(raw.perQuestionLimitSec))
      ? { perQuestionLimitSec: Number(raw.perQuestionLimitSec) }
      : {}),
    ...(Number.isFinite(Number(raw.overtimeCount))
      ? { overtimeCount: Number(raw.overtimeCount) }
      : {}),
    ...(Array.isArray(raw.sectionStats) && raw.sectionStats.length > 0
      ? { sectionStats: raw.sectionStats }
      : {}),
    ...(raw.speedQuadrants && typeof raw.speedQuadrants === 'object'
      ? { speedQuadrants: raw.speedQuadrants }
      : {}),
    ...(cleanBreakdown && cleanBreakdown.length > 0 ? { questionBreakdown: cleanBreakdown } : {}),
    notes: (stripImg(raw.notes || '', 8000) || '').trim(),
  };
}

export function normalizeBookmarkRecord(raw: unknown): BookmarkRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const testId = String(r.testId || '').trim();
  const qId = String(r.qId || '').trim();
  if (!testId || !qId) return null;
  const id = String(r.id || `${testId}__${qId}`);
  const snippet =
    typeof r.questionSnippet === 'string' && r.questionSnippet.trim()
      ? r.questionSnippet.trim().slice(0, 200)
      : undefined;
  return {
    id,
    testId,
    testFilename: String(r.testFilename || '').trim(),
    testTitle: String(r.testTitle || 'Untitled Test').trim(),
    subject: String(r.subject || 'Other').trim(),
    qId,
    number: Number.isFinite(Number(r.number)) ? Number(r.number) : 1,
    pyqTag: String(r.pyqTag || '').trim(),
    ...(snippet ? { questionSnippet: snippet } : {}),
    createdAt: typeof r.createdAt === 'string' && r.createdAt ? r.createdAt : new Date().toISOString(),
  };
}

export function normalizeReaderProgressRecord(raw: unknown): ReaderProgressRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const packId = String(r.packId || '').trim();
  if (!packId) return null;

  const rawIdx = Number(r.lastQuestionIndex);
  const lastQuestionIndex = Number.isFinite(rawIdx) ? Math.max(0, Math.floor(rawIdx)) : 0;

  const seen = new Set<string>();
  const unlockedIds: string[] = [];
  if (Array.isArray(r.unlockedIds)) {
    for (const id of r.unlockedIds) {
      const clean = String(id ?? '').trim();
      if (clean && !seen.has(clean)) {
        seen.add(clean);
        unlockedIds.push(clean);
      }
    }
  }

  return {
    packId,
    lastQuestionIndex,
    unlockedIds,
    updatedAt: typeof r.updatedAt === 'string' && r.updatedAt ? r.updatedAt : new Date().toISOString(),
  };
}

export function normalizeRevisionVaultItem(raw: unknown): RevisionVaultItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const id = String(r.id || '').trim();
  if (!id) return null;

  const rawSub = String(r.subject || '').trim().toLowerCase();
  const subject: VaultSubject =
    rawSub === 'chemistry' || rawSub === 'organic' || rawSub === 'physical & inorganic' || rawSub === 'inorganic'
      ? 'Chemistry'
      : rawSub === 'maths' || rawSub === 'mathematics' || rawSub === 'math'
        ? 'Maths'
        : 'Physics';

  const status: VaultStatus = String(r.status || '').toLowerCase() === 'mastered' ? 'mastered' : 'active';

  const rawType = String(r.type || '').toLowerCase();
  const type: VaultItemType =
    rawType === 'image' ? 'image' : rawType === 'note' ? 'note' : 'clip';

  const rawCreated = r.createdAt;
  const createdAt =
    typeof rawCreated === 'number' && Number.isFinite(rawCreated)
      ? rawCreated
      : typeof rawCreated === 'string' && rawCreated
        ? Date.parse(rawCreated) || Date.now()
        : Date.now();

  const item: RevisionVaultItem = { id, subject, status, type, createdAt };
  if (typeof r.title === 'string' && r.title.trim()) item.title = r.title.trim().slice(0, 240);
  if (typeof r.htmlContent === 'string' && r.htmlContent.trim()) item.htmlContent = r.htmlContent;
  if (typeof r.imageDataUrl === 'string' && r.imageDataUrl.startsWith('data:image/')) {
    item.imageDataUrl = r.imageDataUrl;
  }
  if (typeof r.sourceLabel === 'string' && r.sourceLabel.trim()) {
    item.sourceLabel = r.sourceLabel.trim().slice(0, 180);
  }
  const rawUpdated = r.updatedAt;
  if (typeof rawUpdated === 'number' && Number.isFinite(rawUpdated) && rawUpdated > 0) {
    item.updatedAt = rawUpdated;
  } else if (typeof rawUpdated === 'string' && rawUpdated) {
    const parsed = Date.parse(rawUpdated);
    if (Number.isFinite(parsed) && parsed > 0) item.updatedAt = parsed;
  }
  return item;
}

function normalizeCardStatesMap(raw: unknown): Record<string, RecallCardReviewState> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: Record<string, RecallCardReviewState> = {};
  let count = 0;
  for (const [cardId, val] of Object.entries(raw as Record<string, unknown>)) {
    if (count >= 2000) break;
    const cleanId = String(cardId || '').trim().slice(0, 120);
    if (!cleanId || !val || typeof val !== 'object' || Array.isArray(val)) continue;
    const s = val as Record<string, unknown>;
    const dueAt = typeof s.dueAt === 'string' && s.dueAt.trim() ? s.dueAt.trim().slice(0, 64) : '';
    const lastReviewedAt =
      typeof s.lastReviewedAt === 'string' && s.lastReviewedAt.trim()
        ? s.lastReviewedAt.trim().slice(0, 64)
        : dueAt;
    if (!dueAt || !Number.isFinite(Date.parse(dueAt))) continue;
    const reps = Number(s.reps);
    const intervalDays = Number(s.intervalDays);
    const ease = Number(s.ease);
    const lapses = Number(s.lapses);
    out[cleanId] = {
      reps: Number.isFinite(reps) ? Math.max(0, Math.min(500, Math.floor(reps))) : 0,
      intervalDays: Number.isFinite(intervalDays)
        ? Math.max(0, Math.min(90, Math.round(intervalDays * 100) / 100))
        : 0,
      ease: Number.isFinite(ease)
        ? Math.max(1.3, Math.min(3.0, Math.round(ease * 100) / 100))
        : 2.35,
      lapses: Number.isFinite(lapses) ? Math.max(0, Math.min(500, Math.floor(lapses))) : 0,
      dueAt,
      lastReviewedAt: Number.isFinite(Date.parse(lastReviewedAt)) ? lastReviewedAt : dueAt,
    };
    count++;
  }
  return count > 0 ? out : undefined;
}

export function normalizeRecallProgressRecord(raw: unknown): RecallProgressRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const deckId = String(r.deckId || '').trim();
  if (!deckId) return null;

  const masteredSet = new Set<string>();
  if (Array.isArray(r.masteredIds)) {
    for (const id of r.masteredIds) {
      const clean = String(id ?? '').trim();
      if (clean) masteredSet.add(clean);
    }
  }

  const forgotSet = new Set<string>();
  if (Array.isArray(r.forgotIds)) {
    for (const id of r.forgotIds) {
      const clean = String(id ?? '').trim();
      if (clean && !masteredSet.has(clean)) forgotSet.add(clean);
    }
  }

  const out: RecallProgressRecord = {
    deckId,
    masteredIds: Array.from(masteredSet),
    forgotIds: Array.from(forgotSet),
    updatedAt: typeof r.updatedAt === 'string' && r.updatedAt ? r.updatedAt : new Date().toISOString(),
  };
  if (typeof r.lastChapterId === 'string' && r.lastChapterId.trim()) {
    out.lastChapterId = r.lastChapterId.trim().slice(0, 120);
  }
  if (typeof r.lastCardId === 'string' && r.lastCardId.trim()) {
    out.lastCardId = r.lastCardId.trim().slice(0, 120);
  }
  const cardStates = normalizeCardStatesMap(r.cardStates);
  if (cardStates) out.cardStates = cardStates;
  return out;
}

export function buildFullBackupPayload(
  attemptsMap: Record<string, AttemptRecord[]>,
  sessionsMap: Record<string, SessionRecord>,
  bookmarksList: BookmarkRecord[] = [],
  readerProgressMap: Record<string, ReaderProgressRecord> = {},
  revisionVaultList: RevisionVaultItem[] = [],
  recallProgressMap: Record<string, RecallProgressRecord> = {},
  mistakeVaultList: MistakeVaultRecord[] = [],
): StudyHubBackupPayload {
  const cleanReaderProgress: Record<string, ReaderProgressRecord> = {};
  if (readerProgressMap && typeof readerProgressMap === 'object') {
    for (const [pid, raw] of Object.entries(readerProgressMap)) {
      const norm = normalizeReaderProgressRecord({ ...(raw || {}), packId: (raw && raw.packId) || pid });
      if (norm) cleanReaderProgress[norm.packId] = norm;
    }
  }
  const cleanVault: RevisionVaultItem[] = [];
  if (Array.isArray(revisionVaultList)) {
    for (const raw of revisionVaultList) {
      const norm = normalizeRevisionVaultItem(raw);
      if (norm) cleanVault.push(norm);
    }
  }
  const cleanRecallProgress: Record<string, RecallProgressRecord> = {};
  if (recallProgressMap && typeof recallProgressMap === 'object') {
    for (const [did, raw] of Object.entries(recallProgressMap)) {
      const norm = normalizeRecallProgressRecord({ ...(raw || {}), deckId: (raw && raw.deckId) || did });
      if (norm) cleanRecallProgress[norm.deckId] = norm;
    }
  }
  const cleanMistakeVault: MistakeVaultRecord[] = [];
  if (Array.isArray(mistakeVaultList)) {
    for (const raw of mistakeVaultList) {
      const norm = normalizeMistakeVaultRecord(raw);
      if (norm) cleanMistakeVault.push(norm);
    }
  }
  return {
    version: 6,
    exportedAt: new Date().toISOString(),
    attempts: attemptsMap || {},
    sessions: sessionsMap || {},
    bookmarks: Array.isArray(bookmarksList) ? bookmarksList : [],
    readerProgress: cleanReaderProgress,
    revisionVault: cleanVault,
    recallProgress: cleanRecallProgress,
    mistakeVault: cleanMistakeVault,
  };
}

export function mergeFullBackupPayload(
  existingAttempts: Record<string, AttemptRecord[]>,
  existingSessions: Record<string, SessionRecord>,
  existingBookmarks: BookmarkRecord[],
  incomingRaw: string | Record<string, unknown>,
  existingReaderProgress: Record<string, ReaderProgressRecord> = {},
  existingRevisionVault: RevisionVaultItem[] = [],
  existingRecallProgress: Record<string, RecallProgressRecord> = {},
  existingMistakeVault: MistakeVaultRecord[] = [],
): MergeBackupResult {
  const incoming =
    typeof incomingRaw === 'string' ? (JSON.parse(incomingRaw) as Record<string, unknown>) : incomingRaw;

  if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
    throw new Error('Invalid backup file format.');
  }
  const hasAttempts = incoming.attempts !== undefined;
  const hasSessions = incoming.sessions !== undefined;
  const hasBookmarks = incoming.bookmarks !== undefined;
  const hasReaderProgress = incoming.readerProgress !== undefined;
  const hasRevisionVault = incoming.revisionVault !== undefined;
  const hasRecallProgress = incoming.recallProgress !== undefined;
  const hasMistakeVault = incoming.mistakeVault !== undefined;

  if (
    !hasAttempts &&
    !hasSessions &&
    !hasBookmarks &&
    !hasReaderProgress &&
    !hasRevisionVault &&
    !hasRecallProgress &&
    !hasMistakeVault
  ) {
    throw new Error(
      'Backup JSON must contain "attempts", "sessions", "bookmarks", "readerProgress", "revisionVault", "recallProgress", or "mistakeVault".',
    );
  }

  // Normalize incoming attempts (supports both map { [testId]: Attempt[] } and flat Attempt[])
  const incomingAttemptsMap: Record<string, AttemptRecord[]> = {};
  if (Array.isArray(incoming.attempts)) {
    for (const item of incoming.attempts) {
      if (!item || typeof item !== 'object') continue;
      const att = item as AttemptRecord;
      if (!att.testId || !att.attemptId) continue;
      const tid = String(att.testId);
      if (!incomingAttemptsMap[tid]) incomingAttemptsMap[tid] = [];
      incomingAttemptsMap[tid].push(sanitizeAttemptForStorage(att));
    }
  } else if (incoming.attempts && typeof incoming.attempts === 'object') {
    for (const [tid, list] of Object.entries(incoming.attempts as Record<string, unknown>)) {
      if (!Array.isArray(list)) continue;
      incomingAttemptsMap[tid] = list
        .filter((a): a is AttemptRecord => Boolean(a && typeof a === 'object' && (a as AttemptRecord).attemptId))
        .map((a) => sanitizeAttemptForStorage({ ...a, testId: a.testId || tid }));
    }
  }

  const mergedAttempts: Record<string, AttemptRecord[]> = {};
  const allTestIds = new Set([
    ...Object.keys(existingAttempts || {}),
    ...Object.keys(incomingAttemptsMap),
  ]);

  let addedAttempts = 0;
  for (const testId of allTestIds) {
    const cur = Array.isArray(existingAttempts?.[testId]) ? existingAttempts[testId] : [];
    const inc = Array.isArray(incomingAttemptsMap[testId]) ? incomingAttemptsMap[testId] : [];
    const seen = new Set(cur.map((a) => a.attemptId));
    const combined = cur.slice();

    for (const a of inc) {
      if (a && a.attemptId && !seen.has(a.attemptId)) {
        seen.add(a.attemptId);
        combined.push(a);
        addedAttempts++;
      }
    }

    combined.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
    if (combined.length > 0) mergedAttempts[testId] = combined;
  }

  const mergedSessions: Record<string, SessionRecord> = { ...(existingSessions || {}) };
  let addedSessions = 0;

  const incomingSessionsList: SessionRecord[] = Array.isArray(incoming.sessions)
    ? (incoming.sessions as SessionRecord[])
    : incoming.sessions && typeof incoming.sessions === 'object'
      ? Object.values(incoming.sessions as Record<string, SessionRecord>)
      : [];

  for (const rawSess of incomingSessionsList) {
    if (!rawSess || typeof rawSess !== 'object' || !rawSess.testId) continue;
    const testId = String(rawSess.testId);
    const valid: SessionRecord = {
      ...rawSess,
      testId,
      engine: rawSess.engine === 'cbt-v1' || rawSess.cbtState ? 'cbt-v1' : 'legacy',
      attemptNumber: Math.max(1, Number(rawSess.attemptNumber) || 1),
      elapsedSeconds: Math.max(0, Math.floor(Number(rawSess.elapsedSeconds) || 0)),
      paused: Boolean(rawSess.paused),
      updatedAt: rawSess.updatedAt || new Date().toISOString(),
    };
    const prev = mergedSessions[testId];
    if (!prev || new Date(valid.updatedAt).getTime() > new Date(prev.updatedAt).getTime()) {
      mergedSessions[testId] = valid;
      addedSessions++;
    }
  }

  const bookmarkMap = new Map<string, BookmarkRecord>();
  for (const b of existingBookmarks || []) {
    const norm = normalizeBookmarkRecord(b);
    if (norm) bookmarkMap.set(norm.id, norm);
  }

  let addedBookmarks = 0;
  if (Array.isArray(incoming.bookmarks)) {
    for (const rawB of incoming.bookmarks) {
      const norm = normalizeBookmarkRecord(rawB);
      if (norm && !bookmarkMap.has(norm.id)) {
        bookmarkMap.set(norm.id, norm);
        addedBookmarks++;
      }
    }
  }

  const mergedBookmarks = Array.from(bookmarkMap.values()).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );

  const mergedReaderProgress: Record<string, ReaderProgressRecord> = {};
  if (existingReaderProgress && typeof existingReaderProgress === 'object') {
    for (const [pid, raw] of Object.entries(existingReaderProgress)) {
      const norm = normalizeReaderProgressRecord({ ...(raw || {}), packId: (raw && raw.packId) || pid });
      if (norm) mergedReaderProgress[norm.packId] = norm;
    }
  }

  let addedReaderProgress = 0;
  const incomingReaderEntries: Array<[string, unknown]> = Array.isArray(incoming.readerProgress)
    ? incoming.readerProgress.map((item) => [
        item && typeof item === 'object' ? String((item as Record<string, unknown>).packId || '') : '',
        item,
      ])
    : incoming.readerProgress && typeof incoming.readerProgress === 'object'
      ? Object.entries(incoming.readerProgress as Record<string, unknown>)
      : [];

  for (const [pid, rawRec] of incomingReaderEntries) {
    const incomingNorm = normalizeReaderProgressRecord(
      rawRec && typeof rawRec === 'object'
        ? { ...(rawRec as Record<string, unknown>), packId: (rawRec as Record<string, unknown>).packId || pid }
        : null,
    );
    if (!incomingNorm) continue;

    const prev = mergedReaderProgress[incomingNorm.packId];
    if (!prev) {
      mergedReaderProgress[incomingNorm.packId] = incomingNorm;
      addedReaderProgress++;
      continue;
    }

    const combinedIds = Array.from(new Set([...prev.unlockedIds, ...incomingNorm.unlockedIds]));
    const newUnlockAdded = combinedIds.length > prev.unlockedIds.length;
    const incomingIsNewer =
      new Date(incomingNorm.updatedAt).getTime() > new Date(prev.updatedAt).getTime();

    if (newUnlockAdded || incomingIsNewer) {
      mergedReaderProgress[incomingNorm.packId] = {
        packId: incomingNorm.packId,
        lastQuestionIndex: incomingIsNewer ? incomingNorm.lastQuestionIndex : prev.lastQuestionIndex,
        unlockedIds: combinedIds,
        updatedAt: incomingIsNewer ? incomingNorm.updatedAt : prev.updatedAt,
      };
      addedReaderProgress++;
    }
  }

  const vaultMap = new Map<string, RevisionVaultItem>();
  for (const v of existingRevisionVault || []) {
    const norm = normalizeRevisionVaultItem(v);
    if (norm) vaultMap.set(norm.id, norm);
  }

  let addedRevisionVault = 0;
  if (Array.isArray(incoming.revisionVault)) {
    for (const rawV of incoming.revisionVault) {
      const norm = normalizeRevisionVaultItem(rawV);
      if (norm && !vaultMap.has(norm.id)) {
        vaultMap.set(norm.id, norm);
        addedRevisionVault++;
      }
    }
  }

  const mergedRevisionVault = Array.from(vaultMap.values()).sort(
    (a, b) => (b.createdAt || 0) - (a.createdAt || 0),
  );

  const mergedRecallProgress: Record<string, RecallProgressRecord> = {};
  if (existingRecallProgress && typeof existingRecallProgress === 'object') {
    for (const [did, raw] of Object.entries(existingRecallProgress)) {
      const norm = normalizeRecallProgressRecord({ ...(raw || {}), deckId: (raw && raw.deckId) || did });
      if (norm) mergedRecallProgress[norm.deckId] = norm;
    }
  }

  let addedRecallProgress = 0;
  const incomingRecallEntries: Array<[string, unknown]> = Array.isArray(incoming.recallProgress)
    ? incoming.recallProgress.map((item) => [
        item && typeof item === 'object' ? String((item as Record<string, unknown>).deckId || '') : '',
        item,
      ])
    : incoming.recallProgress && typeof incoming.recallProgress === 'object'
      ? Object.entries(incoming.recallProgress as Record<string, unknown>)
      : [];

  for (const [did, rawRec] of incomingRecallEntries) {
    const incomingNorm = normalizeRecallProgressRecord(
      rawRec && typeof rawRec === 'object'
        ? { ...(rawRec as Record<string, unknown>), deckId: (rawRec as Record<string, unknown>).deckId || did }
        : null,
    );
    if (!incomingNorm) continue;

    const prev = mergedRecallProgress[incomingNorm.deckId];
    if (!prev) {
      mergedRecallProgress[incomingNorm.deckId] = incomingNorm;
      addedRecallProgress++;
      continue;
    }

    const incomingIsNewer =
      new Date(incomingNorm.updatedAt).getTime() > new Date(prev.updatedAt).getTime();
    const masteredUnion = Array.from(new Set([...prev.masteredIds, ...incomingNorm.masteredIds]));
    const forgotPool = incomingIsNewer ? incomingNorm.forgotIds : prev.forgotIds;
    const masteredSet = new Set(masteredUnion);
    const mergedForgot = forgotPool.filter((id) => !masteredSet.has(id));

    // Per-card SM-2 merge: keep whichever record has the newer lastReviewedAt timestamp
    const mergedCardStates: Record<string, RecallCardReviewState> = {};
    const allCardIds = new Set([
      ...Object.keys(prev.cardStates || {}),
      ...Object.keys(incomingNorm.cardStates || {}),
    ]);
    let cardStateAddedOrNewer = false;
    for (const cid of allCardIds) {
      const a = prev.cardStates?.[cid];
      const b = incomingNorm.cardStates?.[cid];
      if (a && !b) {
        mergedCardStates[cid] = a;
      } else if (!a && b) {
        mergedCardStates[cid] = b;
        cardStateAddedOrNewer = true;
      } else if (a && b) {
        const aTs = Date.parse(a.lastReviewedAt || a.dueAt) || 0;
        const bTs = Date.parse(b.lastReviewedAt || b.dueAt) || 0;
        if (bTs > aTs) {
          mergedCardStates[cid] = b;
          cardStateAddedOrNewer = true;
        } else {
          mergedCardStates[cid] = a;
        }
      }
    }

    const winner = incomingIsNewer ? incomingNorm : prev;
    const loser = incomingIsNewer ? prev : incomingNorm;

    if (incomingIsNewer || masteredUnion.length > prev.masteredIds.length || cardStateAddedOrNewer) {
      mergedRecallProgress[incomingNorm.deckId] = {
        deckId: incomingNorm.deckId,
        masteredIds: masteredUnion,
        forgotIds: mergedForgot,
        ...(winner.lastChapterId
          ? { lastChapterId: winner.lastChapterId }
          : loser.lastChapterId
            ? { lastChapterId: loser.lastChapterId }
            : {}),
        ...(winner.lastCardId
          ? { lastCardId: winner.lastCardId }
          : loser.lastCardId
            ? { lastCardId: loser.lastCardId }
            : {}),
        ...(Object.keys(mergedCardStates).length > 0 ? { cardStates: mergedCardStates } : {}),
        updatedAt: winner.updatedAt,
      };
      addedRecallProgress++;
    }
  }

  const mistakeMap = new Map<string, MistakeVaultRecord>();
  for (const m of existingMistakeVault || []) {
    const norm = normalizeMistakeVaultRecord(m);
    if (norm) mistakeMap.set(norm.id, norm);
  }
  let addedMistakeVault = 0;
  if (Array.isArray(incoming.mistakeVault)) {
    for (const rawM of incoming.mistakeVault) {
      const norm = normalizeMistakeVaultRecord(rawM);
      if (!norm) continue;
      const prev = mistakeMap.get(norm.id);
      if (!prev) {
        mistakeMap.set(norm.id, norm);
        addedMistakeVault++;
      } else if (Date.parse(norm.updatedAt) > Date.parse(prev.updatedAt)) {
        mistakeMap.set(norm.id, norm);
        addedMistakeVault++;
      }
    }
  }
  const mergedMistakeVault = Array.from(mistakeMap.values()).sort(
    (a, b) => Date.parse(b.updatedAt || b.createdAt) - Date.parse(a.updatedAt || a.createdAt),
  );

  return {
    attempts: mergedAttempts,
    sessions: mergedSessions,
    bookmarks: mergedBookmarks,
    readerProgress: mergedReaderProgress,
    revisionVault: mergedRevisionVault,
    recallProgress: mergedRecallProgress,
    mistakeVault: mergedMistakeVault,
    addedAttempts,
    addedSessions,
    addedBookmarks,
    addedReaderProgress,
    addedRevisionVault,
    addedRecallProgress,
    addedMistakeVault,
  };
}

function requestToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB request failed'));
  });
}

function txToPromise(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('IndexedDB transaction failed'));
    tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
  });
}

let dbPromise: Promise<IDBDatabase> | null = null;

export function openStudyHubDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB is not supported in this environment.'));
  }

  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = () => {
      const db = req.result;

      if (!db.objectStoreNames.contains(STORES.ATTEMPTS)) {
        const attemptStore = db.createObjectStore(STORES.ATTEMPTS, { keyPath: 'attemptId' });
        attemptStore.createIndex('testId', 'testId', { unique: false });
        attemptStore.createIndex('timestamp', 'timestamp', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORES.SESSIONS)) {
        db.createObjectStore(STORES.SESSIONS, { keyPath: 'testId' });
      }

      if (!db.objectStoreNames.contains(STORES.BOOKMARKS)) {
        const bookmarkStore = db.createObjectStore(STORES.BOOKMARKS, { keyPath: 'id' });
        bookmarkStore.createIndex('testId', 'testId', { unique: false });
        bookmarkStore.createIndex('createdAt', 'createdAt', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORES.READER_PROGRESS)) {
        db.createObjectStore(STORES.READER_PROGRESS, { keyPath: 'packId' });
      }

      if (!db.objectStoreNames.contains(STORES.REVISION_VAULT)) {
        const vaultStore = db.createObjectStore(STORES.REVISION_VAULT, { keyPath: 'id' });
        vaultStore.createIndex('subject', 'subject', { unique: false });
        vaultStore.createIndex('createdAt', 'createdAt', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORES.RECALL_PROGRESS)) {
        db.createObjectStore(STORES.RECALL_PROGRESS, { keyPath: 'deckId' });
      }

      if (!db.objectStoreNames.contains(STORES.FILE_CACHE)) {
        db.createObjectStore(STORES.FILE_CACHE, { keyPath: 'filename' });
      }

      if (!db.objectStoreNames.contains(STORES.MISTAKE_VAULT)) {
        const mvStore = db.createObjectStore(STORES.MISTAKE_VAULT, { keyPath: 'id' });
        mvStore.createIndex('subject', 'subject', { unique: false });
        mvStore.createIndex('mistakeTag', 'mistakeTag', { unique: false });
        mvStore.createIndex('status', 'status', { unique: false });
        mvStore.createIndex('nextDueAt', 'nextDueAt', { unique: false });
      }
    };

    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };

    req.onerror = () => {
      dbPromise = null;
      reject(req.error || new Error('Failed to open IndexedDB.'));
    };
  });

  return dbPromise;
}

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage && typeof navigator.storage.persist === 'function') {
      return await navigator.storage.persist();
    }
  } catch {
    // Ignore storage persistence errors on unsupported browsers
  }
  return false;
}

export async function getAllAttemptsMap(): Promise<Record<string, AttemptRecord[]>> {
  const db = await openStudyHubDb();
  const tx = db.transaction(STORES.ATTEMPTS, 'readonly');
  const store = tx.objectStore(STORES.ATTEMPTS);
  const rows = (await requestToPromise(store.getAll())) as AttemptRecord[];
  await txToPromise(tx);

  const map: Record<string, AttemptRecord[]> = {};
  for (const row of rows || []) {
    if (!row || !row.testId) continue;
    const tid = String(row.testId);
    if (!map[tid]) map[tid] = [];
    map[tid].push(row);
  }
  for (const tid of Object.keys(map)) {
    map[tid].sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
  }
  return map;
}

export async function saveAttempt(attempt: AttemptRecord): Promise<void> {
  const db = await openStudyHubDb();
  const clean = sanitizeAttemptForStorage(attempt);
  const tx = db.transaction(STORES.ATTEMPTS, 'readwrite');
  tx.objectStore(STORES.ATTEMPTS).put(clean);
  await txToPromise(tx);
}

export async function saveAttemptsForTest(testId: string, list: AttemptRecord[]): Promise<void> {
  const db = await openStudyHubDb();
  const tx = db.transaction(STORES.ATTEMPTS, 'readwrite');
  const store = tx.objectStore(STORES.ATTEMPTS);
  for (const att of list || []) {
    store.put(sanitizeAttemptForStorage({ ...att, testId: att.testId || testId }));
  }
  await txToPromise(tx);
}

export async function saveAllAttemptsMap(attemptsMap: Record<string, AttemptRecord[]>): Promise<void> {
  const db = await openStudyHubDb();
  const tx = db.transaction(STORES.ATTEMPTS, 'readwrite');
  const store = tx.objectStore(STORES.ATTEMPTS);
  for (const [tid, list] of Object.entries(attemptsMap || {})) {
    for (const att of list || []) {
      if (att && att.attemptId) {
        store.put(sanitizeAttemptForStorage({ ...att, testId: att.testId || tid }));
      }
    }
  }
  await txToPromise(tx);
}

export async function getAllSessionsMap(): Promise<Record<string, SessionRecord>> {
  const db = await openStudyHubDb();
  const tx = db.transaction(STORES.SESSIONS, 'readonly');
  const rows = (await requestToPromise(tx.objectStore(STORES.SESSIONS).getAll())) as SessionRecord[];
  await txToPromise(tx);

  const map: Record<string, SessionRecord> = {};
  for (const row of rows || []) {
    if (row && row.testId) {
      map[String(row.testId)] = row;
    }
  }
  return map;
}

export async function saveSession(session: SessionRecord): Promise<void> {
  if (!session || !session.testId) return;
  const db = await openStudyHubDb();
  const tx = db.transaction(STORES.SESSIONS, 'readwrite');
  tx.objectStore(STORES.SESSIONS).put({ ...session, testId: String(session.testId) });
  await txToPromise(tx);
}

export async function deleteSession(testId: string): Promise<void> {
  if (!testId) return;
  const db = await openStudyHubDb();
  const tx = db.transaction(STORES.SESSIONS, 'readwrite');
  tx.objectStore(STORES.SESSIONS).delete(String(testId));
  await txToPromise(tx);
}

export async function getAllBookmarks(): Promise<BookmarkRecord[]> {
  const db = await openStudyHubDb();
  const tx = db.transaction(STORES.BOOKMARKS, 'readonly');
  const rows = (await requestToPromise(tx.objectStore(STORES.BOOKMARKS).getAll())) as BookmarkRecord[];
  await txToPromise(tx);

  return (rows || [])
    .map(normalizeBookmarkRecord)
    .filter((b): b is BookmarkRecord => b !== null)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export async function putBookmark(bookmark: BookmarkRecord): Promise<BookmarkRecord> {
  const norm = normalizeBookmarkRecord(bookmark);
  if (!norm) throw new Error('Invalid bookmark record.');
  const db = await openStudyHubDb();
  const tx = db.transaction(STORES.BOOKMARKS, 'readwrite');
  tx.objectStore(STORES.BOOKMARKS).put(norm);
  await txToPromise(tx);
  return norm;
}

export async function removeBookmark(id: string): Promise<void> {
  if (!id) return;
  const db = await openStudyHubDb();
  const tx = db.transaction(STORES.BOOKMARKS, 'readwrite');
  tx.objectStore(STORES.BOOKMARKS).delete(String(id));
  await txToPromise(tx);
}

export async function getAllReaderProgressMap(): Promise<Record<string, ReaderProgressRecord>> {
  const db = await openStudyHubDb();
  const tx = db.transaction(STORES.READER_PROGRESS, 'readonly');
  const rows = (await requestToPromise(tx.objectStore(STORES.READER_PROGRESS).getAll())) as ReaderProgressRecord[];
  await txToPromise(tx);

  const map: Record<string, ReaderProgressRecord> = {};
  for (const row of rows || []) {
    const norm = normalizeReaderProgressRecord(row);
    if (norm) map[norm.packId] = norm;
  }
  return map;
}

export async function getReaderProgress(packId: string): Promise<ReaderProgressRecord | null> {
  if (!packId) return null;
  const db = await openStudyHubDb();
  const tx = db.transaction(STORES.READER_PROGRESS, 'readonly');
  const row = (await requestToPromise(tx.objectStore(STORES.READER_PROGRESS).get(String(packId)))) as
    | ReaderProgressRecord
    | undefined;
  await txToPromise(tx);
  return normalizeReaderProgressRecord(row);
}

export async function saveReaderProgress(progress: ReaderProgressRecord): Promise<ReaderProgressRecord> {
  const norm = normalizeReaderProgressRecord(progress);
  if (!norm) throw new Error('Invalid reader progress record.');
  const db = await openStudyHubDb();
  const tx = db.transaction(STORES.READER_PROGRESS, 'readwrite');
  tx.objectStore(STORES.READER_PROGRESS).put(norm);
  await txToPromise(tx);
  return norm;
}

export async function clearReaderProgress(packId: string): Promise<void> {
  if (!packId) return;
  const db = await openStudyHubDb();
  const tx = db.transaction(STORES.READER_PROGRESS, 'readwrite');
  tx.objectStore(STORES.READER_PROGRESS).delete(String(packId));
  await txToPromise(tx);
}

export async function getAllRevisionVaultItems(): Promise<RevisionVaultItem[]> {
  const db = await openStudyHubDb();
  const tx = db.transaction(STORES.REVISION_VAULT, 'readonly');
  const rows = (await requestToPromise(tx.objectStore(STORES.REVISION_VAULT).getAll())) as RevisionVaultItem[];
  await txToPromise(tx);

  return (rows || [])
    .map(normalizeRevisionVaultItem)
    .filter((v): v is RevisionVaultItem => v !== null)
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

export async function putRevisionVaultItem(item: RevisionVaultItem): Promise<RevisionVaultItem> {
  const norm = normalizeRevisionVaultItem(item);
  if (!norm) throw new Error('Invalid Quick Revise item.');
  const db = await openStudyHubDb();
  const tx = db.transaction(STORES.REVISION_VAULT, 'readwrite');
  tx.objectStore(STORES.REVISION_VAULT).put(norm);
  await txToPromise(tx);
  return norm;
}

export async function updateRevisionVaultItemStatus(
  id: string,
  status: VaultStatus,
): Promise<RevisionVaultItem | null> {
  if (!id) return null;
  const db = await openStudyHubDb();
  const tx = db.transaction(STORES.REVISION_VAULT, 'readwrite');
  const store = tx.objectStore(STORES.REVISION_VAULT);
  const existing = (await requestToPromise(store.get(String(id)))) as RevisionVaultItem | undefined;
  if (!existing) {
    await txToPromise(tx);
    return null;
  }
  const updated: RevisionVaultItem = {
    ...existing,
    status: status === 'mastered' ? 'mastered' : 'active',
    updatedAt: Date.now(),
  };
  store.put(updated);
  await txToPromise(tx);
  return updated;
}

export async function updateRevisionVaultItemTitle(
  id: string,
  title: string,
): Promise<RevisionVaultItem | null> {
  if (!id) return null;
  const db = await openStudyHubDb();
  const tx = db.transaction(STORES.REVISION_VAULT, 'readwrite');
  const store = tx.objectStore(STORES.REVISION_VAULT);
  const existing = (await requestToPromise(store.get(String(id)))) as RevisionVaultItem | undefined;
  if (!existing) {
    await txToPromise(tx);
    return null;
  }
  const cleanTitle = String(title || '').trim().slice(0, 240);
  const updated: RevisionVaultItem = {
    ...existing,
    updatedAt: Date.now(),
  };
  if (cleanTitle) {
    updated.title = cleanTitle;
  } else {
    delete updated.title;
  }
  store.put(updated);
  await txToPromise(tx);
  return updated;
}

export async function deleteRevisionVaultItem(id: string): Promise<void> {
  if (!id) return;
  const db = await openStudyHubDb();
  const tx = db.transaction(STORES.REVISION_VAULT, 'readwrite');
  tx.objectStore(STORES.REVISION_VAULT).delete(String(id));
  await txToPromise(tx);
}

export async function getAllRecallProgressMap(): Promise<Record<string, RecallProgressRecord>> {
  const db = await openStudyHubDb();
  const tx = db.transaction(STORES.RECALL_PROGRESS, 'readonly');
  const rows = (await requestToPromise(
    tx.objectStore(STORES.RECALL_PROGRESS).getAll(),
  )) as RecallProgressRecord[];
  await txToPromise(tx);

  const map: Record<string, RecallProgressRecord> = {};
  for (const row of rows || []) {
    const norm = normalizeRecallProgressRecord(row);
    if (norm) map[norm.deckId] = norm;
  }
  return map;
}

export async function getRecallProgress(deckId: string): Promise<RecallProgressRecord | null> {
  if (!deckId) return null;
  const db = await openStudyHubDb();
  const tx = db.transaction(STORES.RECALL_PROGRESS, 'readonly');
  const row = (await requestToPromise(tx.objectStore(STORES.RECALL_PROGRESS).get(String(deckId)))) as
    | RecallProgressRecord
    | undefined;
  await txToPromise(tx);
  return normalizeRecallProgressRecord(row);
}

export async function saveRecallProgress(progress: RecallProgressRecord): Promise<RecallProgressRecord> {
  const norm = normalizeRecallProgressRecord(progress);
  if (!norm) throw new Error('Invalid recall progress record.');
  const db = await openStudyHubDb();
  const tx = db.transaction(STORES.RECALL_PROGRESS, 'readwrite');
  tx.objectStore(STORES.RECALL_PROGRESS).put(norm);
  await txToPromise(tx);
  return norm;
}

export async function clearRecallProgress(deckId: string): Promise<void> {
  if (!deckId) return;
  const db = await openStudyHubDb();
  const tx = db.transaction(STORES.RECALL_PROGRESS, 'readwrite');
  tx.objectStore(STORES.RECALL_PROGRESS).delete(String(deckId));
  await txToPromise(tx);
}

export async function getCachedFile(filename: string): Promise<FileCacheRecord | null> {
  const key = String(filename || '').trim();
  if (!key) return null;
  try {
    const db = await openStudyHubDb();
    if (!db.objectStoreNames.contains(STORES.FILE_CACHE)) return null;
    const tx = db.transaction(STORES.FILE_CACHE, 'readonly');
    const row = (await requestToPromise(
      tx.objectStore(STORES.FILE_CACHE).get(key),
    )) as FileCacheRecord | undefined;
    await txToPromise(tx);
    if (!row || typeof row !== 'object' || row.filename === undefined) return null;
    return row;
  } catch {
    return null;
  }
}

export async function putCachedFile(record: FileCacheRecord): Promise<void> {
  const key = String(record?.filename || '').trim();
  if (!key) return;
  try {
    const db = await openStudyHubDb();
    if (!db.objectStoreNames.contains(STORES.FILE_CACHE)) return;
    const tx = db.transaction(STORES.FILE_CACHE, 'readwrite');
    tx.objectStore(STORES.FILE_CACHE).put({
      filename: key,
      version: String(record.version || '1'),
      data: record.data,
      cachedAt: Number(record.cachedAt) || Date.now(),
    });
    await txToPromise(tx);
  } catch {
    // Gracefully ignore storage quota or private-mode cache errors
  }
}

export async function deleteCachedFile(filename: string): Promise<void> {
  const key = String(filename || '').trim();
  if (!key) return;
  try {
    const db = await openStudyHubDb();
    if (!db.objectStoreNames.contains(STORES.FILE_CACHE)) return;
    const tx = db.transaction(STORES.FILE_CACHE, 'readwrite');
    tx.objectStore(STORES.FILE_CACHE).delete(key);
    await txToPromise(tx);
  } catch {
    // Ignore cache delete errors
  }
}

export async function clearFileCache(): Promise<void> {
  try {
    const db = await openStudyHubDb();
    if (!db.objectStoreNames.contains(STORES.FILE_CACHE)) return;
    const tx = db.transaction(STORES.FILE_CACHE, 'readwrite');
    tx.objectStore(STORES.FILE_CACHE).clear();
    await txToPromise(tx);
  } catch {
    // Ignore cache clear errors
  }
}

export async function getAllMistakeVaultItems(): Promise<MistakeVaultRecord[]> {
  const db = await openStudyHubDb();
  if (!db.objectStoreNames.contains(STORES.MISTAKE_VAULT)) return [];
  const tx = db.transaction(STORES.MISTAKE_VAULT, 'readonly');
  const rows = (await requestToPromise(tx.objectStore(STORES.MISTAKE_VAULT).getAll())) as MistakeVaultRecord[];
  await txToPromise(tx);
  return (rows || [])
    .map(normalizeMistakeVaultRecord)
    .filter((m): m is MistakeVaultRecord => m !== null)
    .sort((a, b) => Date.parse(b.updatedAt || b.createdAt) - Date.parse(a.updatedAt || a.createdAt));
}

export async function putMistakeVaultItem(item: MistakeVaultRecord): Promise<MistakeVaultRecord> {
  const norm = normalizeMistakeVaultRecord(item);
  if (!norm) throw new Error('Invalid Mistake Vault item.');
  const db = await openStudyHubDb();
  const tx = db.transaction(STORES.MISTAKE_VAULT, 'readwrite');
  tx.objectStore(STORES.MISTAKE_VAULT).put(norm);
  await txToPromise(tx);
  return norm;
}

export async function deleteMistakeVaultItem(id: string): Promise<void> {
  if (!id) return;
  const db = await openStudyHubDb();
  if (!db.objectStoreNames.contains(STORES.MISTAKE_VAULT)) return;
  const tx = db.transaction(STORES.MISTAKE_VAULT, 'readwrite');
  tx.objectStore(STORES.MISTAKE_VAULT).delete(String(id));
  await txToPromise(tx);
}

export async function clearAllStores(): Promise<void> {
  const db = await openStudyHubDb();
  const storesToClear = [
    STORES.ATTEMPTS,
    STORES.SESSIONS,
    STORES.BOOKMARKS,
    STORES.READER_PROGRESS,
    STORES.REVISION_VAULT,
    STORES.RECALL_PROGRESS,
    ...(db.objectStoreNames.contains(STORES.MISTAKE_VAULT) ? [STORES.MISTAKE_VAULT] : []),
  ];
  const tx = db.transaction(storesToClear, 'readwrite');
  for (const name of storesToClear) {
    tx.objectStore(name).clear();
  }
  await txToPromise(tx);

  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(LEGACY_ATTEMPTS_KEY);
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith(LEGACY_SESSION_PREFIX)) keysToRemove.push(key);
      }
      keysToRemove.forEach((k) => localStorage.removeItem(k));
    }
  } catch {
    // Ignore localStorage cleanup errors
  }
}

export async function migrateLegacyLocalStorage(): Promise<{
  migratedAttempts: number;
  migratedSessions: number;
}> {
  if (typeof localStorage === 'undefined') {
    return { migratedAttempts: 0, migratedSessions: 0 };
  }

  let alreadyMigrated = false;
  try {
    alreadyMigrated = localStorage.getItem(MIGRATION_FLAG_KEY) === '1';
  } catch {
    alreadyMigrated = false;
  }

  let legacyAttemptsRaw: string | null = null;
  const legacySessionEntries: Array<{ key: string; value: string }> = [];

  try {
    legacyAttemptsRaw = localStorage.getItem(LEGACY_ATTEMPTS_KEY);
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(LEGACY_SESSION_PREFIX)) {
        const val = localStorage.getItem(k);
        if (val) legacySessionEntries.push({ key: k, value: val });
      }
    }
  } catch {
    return { migratedAttempts: 0, migratedSessions: 0 };
  }

  if (alreadyMigrated && !legacyAttemptsRaw && legacySessionEntries.length === 0) {
    return { migratedAttempts: 0, migratedSessions: 0 };
  }

  const [existingAttemptsMap, existingSessionsMap] = await Promise.all([
    getAllAttemptsMap(),
    getAllSessionsMap(),
  ]);

  const existingAttemptIds = new Set<string>();
  for (const arr of Object.values(existingAttemptsMap)) {
    for (const a of arr) {
      if (a && a.attemptId) existingAttemptIds.add(a.attemptId);
    }
  }

  const attemptsToInsert: AttemptRecord[] = [];
  if (legacyAttemptsRaw) {
    try {
      const parsed = JSON.parse(legacyAttemptsRaw) as Record<string, unknown>;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        for (const [tid, list] of Object.entries(parsed)) {
          if (!Array.isArray(list)) continue;
          for (const rawAtt of list) {
            if (!rawAtt || typeof rawAtt !== 'object') continue;
            const att = rawAtt as AttemptRecord;
            if (!att.attemptId || existingAttemptIds.has(att.attemptId)) continue;
            existingAttemptIds.add(att.attemptId);
            attemptsToInsert.push(sanitizeAttemptForStorage({ ...att, testId: att.testId || tid }));
          }
        }
      }
    } catch {
      // Malformed legacy attempts JSON
    }
  }

  const sessionsToInsert: SessionRecord[] = [];
  for (const entry of legacySessionEntries) {
    try {
      const parsed = JSON.parse(entry.value) as SessionRecord;
      if (!parsed || typeof parsed !== 'object' || !parsed.testId) continue;
      const tid = String(parsed.testId);
      const existing = existingSessionsMap[tid];
      if (!existing) {
        sessionsToInsert.push({ ...parsed, testId: tid });
        existingSessionsMap[tid] = parsed;
      }
    } catch {
      // Ignore malformed session entry
    }
  }

  if (attemptsToInsert.length > 0 || sessionsToInsert.length > 0) {
    const db = await openStudyHubDb();
    const storesToOpen: string[] = [];
    if (attemptsToInsert.length > 0) storesToOpen.push(STORES.ATTEMPTS);
    if (sessionsToInsert.length > 0) storesToOpen.push(STORES.SESSIONS);

    const tx = db.transaction(storesToOpen, 'readwrite');
    if (attemptsToInsert.length > 0) {
      const aStore = tx.objectStore(STORES.ATTEMPTS);
      for (const a of attemptsToInsert) aStore.put(a);
    }
    if (sessionsToInsert.length > 0) {
      const sStore = tx.objectStore(STORES.SESSIONS);
      for (const s of sessionsToInsert) sStore.put(s);
    }
    await txToPromise(tx);
  }

  try {
    localStorage.setItem(MIGRATION_FLAG_KEY, '1');
    // Remove legacy keys only after safe commit to IDB so history is preserved in IDB without duplicate re-reads
    if (legacyAttemptsRaw) localStorage.removeItem(LEGACY_ATTEMPTS_KEY);
    for (const entry of legacySessionEntries) {
      localStorage.removeItem(entry.key);
    }
  } catch {
    // Ignore localStorage cleanup errors
  }

  return {
    migratedAttempts: attemptsToInsert.length,
    migratedSessions: sessionsToInsert.length,
  };
}

export async function initStudyHubDB(): Promise<{
  attempts: Record<string, AttemptRecord[]>;
  sessions: Record<string, SessionRecord>;
  bookmarks: BookmarkRecord[];
  readerProgress: Record<string, ReaderProgressRecord>;
  revisionVault: RevisionVaultItem[];
  recallProgress: Record<string, RecallProgressRecord>;
  mistakeVault: MistakeVaultRecord[];
  migration: { migratedAttempts: number; migratedSessions: number };
}> {
  await openStudyHubDb();
  requestPersistentStorage();
  const migration = await migrateLegacyLocalStorage();
  const [attempts, sessions, bookmarks, readerProgress, revisionVault, recallProgress, mistakeVault] =
    await Promise.all([
      getAllAttemptsMap(),
      getAllSessionsMap(),
      getAllBookmarks(),
      getAllReaderProgressMap(),
      getAllRevisionVaultItems(),
      getAllRecallProgressMap(),
      getAllMistakeVaultItems(),
    ]);
  return { attempts, sessions, bookmarks, readerProgress, revisionVault, recallProgress, mistakeVault, migration };
}

export async function replaceMergedBackupInDb(merged: MergeBackupResult): Promise<void> {
  const db = await openStudyHubDb();
  const stores = [
    STORES.ATTEMPTS,
    STORES.SESSIONS,
    STORES.BOOKMARKS,
    STORES.READER_PROGRESS,
    STORES.REVISION_VAULT,
    STORES.RECALL_PROGRESS,
    ...(db.objectStoreNames.contains(STORES.MISTAKE_VAULT) ? [STORES.MISTAKE_VAULT] : []),
  ];
  const tx = db.transaction(stores, 'readwrite');
  const aStore = tx.objectStore(STORES.ATTEMPTS);
  const sStore = tx.objectStore(STORES.SESSIONS);
  const bStore = tx.objectStore(STORES.BOOKMARKS);
  const rStore = tx.objectStore(STORES.READER_PROGRESS);
  const vStore = tx.objectStore(STORES.REVISION_VAULT);
  const rcStore = tx.objectStore(STORES.RECALL_PROGRESS);
  const mvStore = db.objectStoreNames.contains(STORES.MISTAKE_VAULT)
    ? tx.objectStore(STORES.MISTAKE_VAULT)
    : null;

  for (const [tid, list] of Object.entries(merged.attempts)) {
    for (const att of list) {
      aStore.put(sanitizeAttemptForStorage({ ...att, testId: att.testId || tid }));
    }
  }
  for (const sess of Object.values(merged.sessions)) {
    sStore.put(sess);
  }
  for (const bm of merged.bookmarks) {
    const norm = normalizeBookmarkRecord(bm);
    if (norm) bStore.put(norm);
  }
  for (const rp of Object.values(merged.readerProgress || {})) {
    const norm = normalizeReaderProgressRecord(rp);
    if (norm) rStore.put(norm);
  }
  for (const rv of merged.revisionVault || []) {
    const norm = normalizeRevisionVaultItem(rv);
    if (norm) vStore.put(norm);
  }
  for (const rc of Object.values(merged.recallProgress || {})) {
    const norm = normalizeRecallProgressRecord(rc);
    if (norm) rcStore.put(norm);
  }
  if (mvStore) {
    for (const mv of merged.mistakeVault || []) {
      const norm = normalizeMistakeVaultRecord(mv);
      if (norm) mvStore.put(norm);
    }
  }
  await txToPromise(tx);
}

export const StudyHubDB = {
  DB_NAME,
  DB_VERSION,
  STORES,
  openStudyHubDb,
  requestPersistentStorage,
  initStudyHubDB,
  migrateLegacyLocalStorage,
  getAllAttemptsMap,
  saveAttempt,
  saveAttemptsForTest,
  saveAllAttemptsMap,
  getAllSessionsMap,
  saveSession,
  deleteSession,
  getAllBookmarks,
  putBookmark,
  removeBookmark,
  getAllReaderProgressMap,
  getReaderProgress,
  saveReaderProgress,
  clearReaderProgress,
  getAllRevisionVaultItems,
  putRevisionVaultItem,
  updateRevisionVaultItemStatus,
  updateRevisionVaultItemTitle,
  deleteRevisionVaultItem,
  getAllRecallProgressMap,
  getRecallProgress,
  saveRecallProgress,
  clearRecallProgress,
  getAllMistakeVaultItems,
  putMistakeVaultItem,
  deleteMistakeVaultItem,
  getCachedFile,
  putCachedFile,
  deleteCachedFile,
  clearFileCache,
  clearAllStores,
  buildFullBackupPayload,
  mergeFullBackupPayload,
  replaceMergedBackupInDb,
  sanitizeAttemptForStorage,
  normalizeBookmarkRecord,
  normalizeReaderProgressRecord,
  normalizeRevisionVaultItem,
  normalizeRecallProgressRecord,
  normalizeMistakeVaultRecord,
};
