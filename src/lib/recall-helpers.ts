export type RecallCardType = 'formula' | 'process' | 'trap';

export type RecallSubject =
  | 'Physics'
  | 'Physical & Inorganic'
  | 'Organic'
  | 'Maths'
  | 'Chemistry'
  | 'Other';

export interface RecallChapter {
  id: string;
  title: string;
  order?: number;
  description?: string;
}

export interface RecallCard {
  id: string;
  chapterId: string;
  type: RecallCardType;
  topic?: string;
  prompt: string;
  hint?: string;
  answerHtml: string;
  yaadRakhna?: string;
  sourceMistakeId?: string;
  order?: number;
}

export interface RecallDeck {
  schemaVersion: 'studyhub-recall-v1';
  id?: string;
  title: string;
  subject: string;
  unit?: string;
  version: number;
  mode?: string;
  description?: string;
  chapters: RecallChapter[];
  cards: RecallCard[];
}

export interface RecallCardReviewState {
  reps: number;
  intervalDays: number;
  ease: number;
  lapses: number;
  dueAt: string;
  lastReviewedAt: string;
}

export type RecallCardBucket = 'weak' | 'due' | 'new' | 'scheduled';

export type RecallQueueMode = 'smart' | 'due' | 'new' | 'all';

export type RecallGrade = 'forgot' | 'good' | 'easy';

export interface RecallProgressRecord {
  deckId: string;
  masteredIds: string[];
  forgotIds: string[];
  lastChapterId?: string;
  lastCardId?: string;
  cardStates?: Record<string, RecallCardReviewState>;
  updatedAt: string;
}

export interface RecallValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  stats: {
    chapterCount: number;
    cardCount: number;
    formulaCount: number;
    processCount: number;
    trapCount: number;
  };
}

export interface RecallFilterOptions {
  chapterId: string; // 'All' or chapter.id
  type: 'All' | RecallCardType;
  status: 'All' | 'to-learn' | 'mastered';
}

export interface RecallDeckScheduleStats {
  total: number;
  mastered: number;
  weak: number;
  due: number;
  newCount: number;
  scheduled: number;
  percent: number;
  actionableNow: number;
  avgRetention: number | null; // 0..100 or null when zero cards reviewed
  nextDueAt: string | null;
  nextDueLabel: string | null;
  suggestedSessionSize: number;
}

export interface SmartRecallQueueOptions {
  mode?: RecallQueueMode;
  sessionSize?: number; // 0 means unlimited / all
  nowMs?: number;
  chapterId?: string;
  type?: 'All' | RecallCardType;
  status?: 'All' | 'to-learn' | 'mastered';
  maxReviewShare?: number; // default 0.6 so due reviews don't starve new cards
}

export interface SmartRecallQueueResult {
  queue: RecallCard[];
  bucketByCardId: Record<string, RecallCardBucket>;
  totalMatchingPool: number;
  dueIncluded: number;
  weakIncluded: number;
  newIncluded: number;
  scheduledIncluded: number;
  isEarlyReview: boolean;
}

export const DEFAULT_RECALL_SESSION_SIZE = 20;
export const DEFAULT_CARD_EASE = 2.35;
export const MIN_CARD_EASE = 1.3;
export const MAX_CARD_EASE = 3.0;
export const MAX_INTERVAL_DAYS = 90;
const DAY_MS = 86_400_000;

export const RECALL_SCHEMA_VERSION = 'studyhub-recall-v1' as const;

export const RECALL_SUBJECT_FILTERS = [
  'All',
  'Physics',
  'Physical & Inorganic',
  'Organic',
  'Maths',
] as const;

const CONTROL_CHAR_INFO: Array<{ char: string; code: string; label: string }> = [
  { char: '\u0008', code: '\\u0008', label: 'BS (\\b — e.g. broken \\beta/\\bar/\\binom)' },
  { char: '\u000C', code: '\\u000C', label: 'FF (\\f — e.g. broken \\frac/\\forall)' },
  { char: '\u0009', code: '\\u0009', label: 'TAB (\\t — e.g. broken \\text/\\theta/\\times)' },
  { char: '\u000D', code: '\\u000D', label: 'CR (\\r — e.g. broken \\right/\\rho/\\rightarrow)' },
];

export function detectRecallControlCharacters(
  value: unknown,
): Array<{ code: string; label: string; index: number }> {
  if (typeof value !== 'string' || value.length === 0) return [];
  const hits: Array<{ code: string; label: string; index: number }> = [];
  for (const spec of CONTROL_CHAR_INFO) {
    const idx = value.indexOf(spec.char);
    if (idx !== -1) {
      hits.push({ code: spec.code, label: spec.label, index: idx });
    }
  }
  return hits;
}

export function isRecallDeckObject(obj: unknown): obj is Record<string, unknown> {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false;
  const r = obj as Record<string, unknown>;
  return r.schemaVersion === RECALL_SCHEMA_VERSION || r.mode === 'quick-revise';
}

export function normalizeRecallCardType(raw: unknown): RecallCardType {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'process' || s === 'mechanism' || s === 'steps' || s === 'reaction') return 'process';
  if (s === 'trap' || s === 'exception' || s === 'mistake' || s === 'warning' || s === 'gotcha') {
    return 'trap';
  }
  return 'formula';
}

export function validateRecallDeck(obj: unknown): RecallValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const stats = {
    chapterCount: 0,
    cardCount: 0,
    formulaCount: 0,
    processCount: 0,
    trapCount: 0,
  };

  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return {
      valid: false,
      errors: ['Recall Deck JSON must be a valid object.'],
      warnings,
      stats,
    };
  }

  const deck = obj as Record<string, unknown>;

  if (deck.schemaVersion !== RECALL_SCHEMA_VERSION) {
    errors.push(`schemaVersion must be "${RECALL_SCHEMA_VERSION}" (found ${JSON.stringify(deck.schemaVersion)}).`);
  }

  if (!Array.isArray(deck.chapters) || deck.chapters.length === 0) {
    errors.push('"chapters" must be a non-empty array.');
  }
  if (!Array.isArray(deck.cards) || deck.cards.length === 0) {
    errors.push('"cards" must be a non-empty array.');
  }

  const chapterIds = new Set<string>();
  if (Array.isArray(deck.chapters)) {
    stats.chapterCount = deck.chapters.length;
    deck.chapters.forEach((rawCh, idx) => {
      if (!rawCh || typeof rawCh !== 'object' || Array.isArray(rawCh)) {
        errors.push(`chapters[${idx}] must be an object.`);
        return;
      }
      const ch = rawCh as Record<string, unknown>;
      const chId = String(ch.id || '').trim();
      const chTitle = String(ch.title || ch.name || '').trim();
      if (!chId) {
        errors.push(`chapters[${idx}] is missing a non-empty "id".`);
      } else if (chapterIds.has(chId)) {
        errors.push(`Duplicate chapter id "${chId}" at chapters[${idx}].`);
      } else {
        chapterIds.add(chId);
      }
      if (!chTitle) {
        errors.push(`chapters[${idx}] ("${chId || '?'}") is missing a title.`);
      }
    });
  }

  const cardIds = new Set<string>();
  const textFields: Array<keyof RecallCard> = ['prompt', 'hint', 'answerHtml', 'yaadRakhna'];

  if (Array.isArray(deck.cards)) {
    stats.cardCount = deck.cards.length;
    deck.cards.forEach((rawCard, idx) => {
      if (!rawCard || typeof rawCard !== 'object' || Array.isArray(rawCard)) {
        errors.push(`cards[${idx}] must be an object.`);
        return;
      }
      const card = rawCard as Record<string, unknown>;
      const cardId = String(card.id || '').trim();
      const label = cardId ? `Card "${cardId}"` : `cards[${idx}]`;

      if (!cardId) {
        errors.push(`cards[${idx}] is missing a non-empty "id".`);
      } else if (cardIds.has(cardId)) {
        errors.push(`Duplicate card.id "${cardId}" found at cards[${idx}].`);
      } else {
        cardIds.add(cardId);
      }

      const chapterId = String(card.chapterId || '').trim();
      if (!chapterId) {
        errors.push(`${label} is missing "chapterId".`);
      } else if (chapterIds.size > 0 && !chapterIds.has(chapterId)) {
        errors.push(`${label} references unknown chapterId "${chapterId}".`);
      }

      const prompt = String(card.prompt || '').trim();
      const answerHtml = String(card.answerHtml || '').trim();
      if (!prompt) {
        errors.push(`${label} is missing a non-empty "prompt".`);
      }
      if (!answerHtml) {
        errors.push(`${label} is missing a non-empty "answerHtml".`);
      }

      const type = normalizeRecallCardType(card.type);
      if (type === 'process') stats.processCount++;
      else if (type === 'trap') stats.trapCount++;
      else stats.formulaCount++;

      // Scan prompt, hint, answerHtml, yaadRakhna for corrupted LaTeX control chars
      for (const field of textFields) {
        const val = card[field];
        if (typeof val === 'string') {
          const hits = detectRecallControlCharacters(val);
          for (const hit of hits) {
            errors.push(
              `${label}.${field} contains corrupted control char ${hit.code} (${hit.label}) at offset ${hit.index}. Escape LaTeX backslashes as \\\\ in JSON.`,
            );
          }
        }
      }
    });
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    stats,
  };
}

export function normalizeRecallDeck(raw: Record<string, unknown>, fallbackTitle = 'Recall Deck'): RecallDeck {
  const chapters: RecallChapter[] = Array.isArray(raw.chapters)
    ? raw.chapters
        .map((c, idx) => {
          if (!c || typeof c !== 'object') return null;
          const ch = c as Record<string, unknown>;
          const id = String(ch.id || `ch-${idx + 1}`).trim();
          const title = String(ch.title || ch.name || id).trim();
          const out: RecallChapter = { id, title };
          if (Number.isFinite(Number(ch.order))) out.order = Number(ch.order);
          if (typeof ch.description === 'string' && ch.description.trim()) {
            out.description = ch.description.trim();
          }
          return out;
        })
        .filter((c): c is RecallChapter => c !== null)
    : [];

  const cards: RecallCard[] = Array.isArray(raw.cards)
    ? raw.cards
        .map((c, idx) => {
          if (!c || typeof c !== 'object') return null;
          const card = c as Record<string, unknown>;
          const id = String(card.id || `card-${idx + 1}`).trim();
          const chapterId = String(card.chapterId || chapters[0]?.id || 'ch-1').trim();
          const out: RecallCard = {
            id,
            chapterId,
            type: normalizeRecallCardType(card.type),
            prompt: String(card.prompt || '').trim(),
            answerHtml: String(card.answerHtml || '').trim(),
          };
          if (typeof card.topic === 'string' && card.topic.trim()) out.topic = card.topic.trim();
          if (typeof card.hint === 'string' && card.hint.trim()) out.hint = card.hint.trim();
          if (typeof card.yaadRakhna === 'string' && card.yaadRakhna.trim()) {
            out.yaadRakhna = card.yaadRakhna.trim();
          }
          if (typeof card.sourceMistakeId === 'string' && card.sourceMistakeId.trim()) {
            out.sourceMistakeId = card.sourceMistakeId.trim();
          }
          if (Number.isFinite(Number(card.order))) out.order = Number(card.order);
          return out;
        })
        .filter((c): c is RecallCard => c !== null)
    : [];

  const versionNum = Number(raw.version);
  return {
    schemaVersion: RECALL_SCHEMA_VERSION,
    ...(typeof raw.id === 'string' && raw.id.trim() ? { id: raw.id.trim() } : {}),
    title: String(raw.title || raw.unit || fallbackTitle).trim(),
    subject: String(raw.subject || 'Other').trim(),
    ...(typeof raw.unit === 'string' && raw.unit.trim() ? { unit: raw.unit.trim() } : {}),
    version: Number.isFinite(versionNum) && versionNum >= 1 ? Math.floor(versionNum) : 1,
    ...(typeof raw.mode === 'string' && raw.mode.trim() ? { mode: raw.mode.trim() } : {}),
    ...(typeof raw.description === 'string' && raw.description.trim()
      ? { description: raw.description.trim() }
      : {}),
    chapters,
    cards,
  };
}

export function normalizeCardReviewState(raw: unknown): RecallCardReviewState | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const dueAt = typeof r.dueAt === 'string' && r.dueAt.trim() ? r.dueAt.trim() : '';
  const lastReviewedAt =
    typeof r.lastReviewedAt === 'string' && r.lastReviewedAt.trim()
      ? r.lastReviewedAt.trim()
      : dueAt;
  if (!dueAt || !Number.isFinite(Date.parse(dueAt))) return null;

  const rawReps = Number(r.reps);
  const rawInterval = Number(r.intervalDays);
  const rawEase = Number(r.ease);
  const rawLapses = Number(r.lapses);

  return {
    reps: Number.isFinite(rawReps) ? Math.max(0, Math.min(500, Math.floor(rawReps))) : 0,
    intervalDays: Number.isFinite(rawInterval)
      ? Math.max(0, Math.min(MAX_INTERVAL_DAYS, Math.round(rawInterval * 100) / 100))
      : 0,
    ease: Number.isFinite(rawEase)
      ? Math.max(MIN_CARD_EASE, Math.min(MAX_CARD_EASE, Math.round(rawEase * 100) / 100))
      : DEFAULT_CARD_EASE,
    lapses: Number.isFinite(rawLapses) ? Math.max(0, Math.min(500, Math.floor(rawLapses))) : 0,
    dueAt,
    lastReviewedAt: Number.isFinite(Date.parse(lastReviewedAt)) ? lastReviewedAt : dueAt,
  };
}

export function createEmptyRecallProgress(deckId: string): RecallProgressRecord {
  return {
    deckId: String(deckId || '').trim(),
    masteredIds: [],
    forgotIds: [],
    cardStates: {},
    updatedAt: new Date().toISOString(),
  };
}

function clampEase(ease: number): number {
  return Math.max(MIN_CARD_EASE, Math.min(MAX_CARD_EASE, Math.round(ease * 100) / 100));
}

function roundInterval(days: number): number {
  if (days <= 0) return 0;
  if (days < 1) return Math.round(days * 100) / 100;
  return Math.max(1, Math.min(MAX_INTERVAL_DAYS, Math.round(days * 10) / 10));
}

/**
 * Returns the effective spaced-repetition state for a card, gracefully synthesizing
 * fallback state for cards mastered/forgotten before `cardStates` existed.
 */
export function getEffectiveCardState(
  progress: RecallProgressRecord | null | undefined,
  cardId: string,
): RecallCardReviewState | null {
  if (!progress || !cardId) return null;
  const stored = progress.cardStates?.[cardId];
  if (stored) {
    const norm = normalizeCardReviewState(stored);
    if (norm) return norm;
  }

  const baseIso =
    typeof progress.updatedAt === 'string' && Number.isFinite(Date.parse(progress.updatedAt))
      ? progress.updatedAt
      : new Date(0).toISOString();
  const baseMs = Date.parse(baseIso);

  if ((progress.forgotIds || []).includes(cardId)) {
    return {
      reps: 0,
      intervalDays: 0,
      ease: Math.max(MIN_CARD_EASE, DEFAULT_CARD_EASE - 0.15),
      lapses: 1,
      dueAt: new Date(baseMs).toISOString(),
      lastReviewedAt: baseIso,
    };
  }
  if ((progress.masteredIds || []).includes(cardId)) {
    return {
      reps: 1,
      intervalDays: 1,
      ease: DEFAULT_CARD_EASE,
      lapses: 0,
      dueAt: new Date(baseMs + DAY_MS).toISOString(),
      lastReviewedAt: baseIso,
    };
  }
  return null;
}

/**
 * Ebbinghaus exponential forgetting curve:
 *   R(t) = exp(-t / S)
 * where S = max(0.25, intervalDays) is stability in days and t is elapsed days.
 */
export function computeRetrievability(
  state: RecallCardReviewState | null | undefined,
  nowMs: number = Date.now(),
): number | null {
  if (!state) return null;
  const lastMs = Date.parse(state.lastReviewedAt);
  if (!Number.isFinite(lastMs)) return null;
  const elapsedDays = Math.max(0, (nowMs - lastMs) / DAY_MS);
  if (state.intervalDays <= 0) {
    // Lapsed / forgotten card has low immediate recall confidence and decays quickly
    return Math.max(0, Math.min(1, 0.35 * Math.exp(-elapsedDays / 0.25)));
  }
  const stability = Math.max(0.25, state.intervalDays);
  return Math.max(0, Math.min(1, Math.exp(-elapsedDays / stability)));
}

export function classifyRecallCard(
  cardId: string,
  progress: RecallProgressRecord | null | undefined,
  nowMs: number = Date.now(),
): RecallCardBucket {
  const state = getEffectiveCardState(progress, cardId);
  if (!state) return 'new';
  const dueMs = Date.parse(state.dueAt);
  const isDue = !Number.isFinite(dueMs) || dueMs <= nowMs;
  const inForgotList = Boolean(progress?.forgotIds?.includes(cardId));
  if (inForgotList || (state.reps === 0 && state.lapses > 0)) return 'weak';
  if (isDue) return state.lapses > 0 ? 'weak' : 'due';
  return 'scheduled';
}

/**
 * Modified SM-2 interval calculator tuned for high-density exam recall.
 */
export function computeNextReviewState(
  prevState: RecallCardReviewState | null | undefined,
  grade: RecallGrade,
  nowIso: string = new Date().toISOString(),
): RecallCardReviewState {
  const nowMs = Number.isFinite(Date.parse(nowIso)) ? Date.parse(nowIso) : Date.now();
  const safeNowIso = new Date(nowMs).toISOString();
  const prevReps = prevState?.reps ?? 0;
  const prevInterval = prevState?.intervalDays ?? 0;
  const prevEase = prevState?.ease ?? DEFAULT_CARD_EASE;
  const prevLapses = prevState?.lapses ?? 0;

  if (grade === 'forgot') {
    return {
      reps: 0,
      intervalDays: 0,
      ease: clampEase(prevEase - 0.2),
      lapses: prevLapses + 1,
      dueAt: safeNowIso,
      lastReviewedAt: safeNowIso,
    };
  }

  if (grade === 'easy') {
    let nextInterval: number;
    if (prevReps === 0) {
      nextInterval = prevLapses > 0 ? 2 : 4;
    } else if (prevReps === 1) {
      nextInterval = Math.max(5, roundInterval(prevInterval * prevEase * 1.35));
    } else {
      nextInterval = Math.min(
        MAX_INTERVAL_DAYS,
        Math.max(prevInterval + 2, roundInterval(prevInterval * prevEase * 1.3)),
      );
    }
    return {
      reps: prevReps + 1,
      intervalDays: roundInterval(nextInterval),
      ease: clampEase(prevEase + 0.15),
      lapses: prevLapses,
      dueAt: new Date(nowMs + roundInterval(nextInterval) * DAY_MS).toISOString(),
      lastReviewedAt: safeNowIso,
    };
  }

  // grade === 'good'
  let nextInterval: number;
  if (prevReps === 0) {
    nextInterval = prevLapses > 0 ? 0.5 : 1;
  } else if (prevReps === 1) {
    nextInterval = prevLapses > 0 ? 2 : 3;
  } else {
    nextInterval = Math.min(
      MAX_INTERVAL_DAYS,
      Math.max(prevInterval + 1, roundInterval(prevInterval * prevEase)),
    );
  }
  const rounded = roundInterval(nextInterval);
  return {
    reps: prevReps + 1,
    intervalDays: rounded,
    ease: clampEase(prevEase + (prevLapses > 0 ? -0.05 : 0.05)),
    lapses: prevLapses,
    dueAt: new Date(nowMs + rounded * DAY_MS).toISOString(),
    lastReviewedAt: safeNowIso,
  };
}

export function formatIntervalDays(days: number): string {
  if (!Number.isFinite(days) || days <= 0) return 'Loop now';
  if (days < 1) {
    const hours = Math.max(1, Math.round(days * 24));
    return `+${hours}h`;
  }
  if (days < 30) {
    const rounded = Number.isInteger(days) ? String(days) : days.toFixed(1).replace(/\.0$/, '');
    return `+${rounded}d`;
  }
  const months = Math.round((days / 30) * 10) / 10;
  return `+${Number.isInteger(months) ? months : months.toFixed(1)}mo`;
}

export function formatTimeUntilDue(dueAtIso: string | null | undefined, nowMs: number = Date.now()): string | null {
  if (!dueAtIso) return null;
  const dueMs = Date.parse(dueAtIso);
  if (!Number.isFinite(dueMs)) return null;
  const diffMs = dueMs - nowMs;
  if (diffMs <= 0) return 'Due now';
  const diffHours = diffMs / 3_600_000;
  if (diffHours < 1) return `in ${Math.max(1, Math.round(diffMs / 60_000))}m`;
  if (diffHours < 24) return `in ${Math.round(diffHours)}h`;
  const diffDays = Math.ceil(diffHours / 24);
  if (diffDays === 1) return 'tomorrow';
  return `in ${diffDays}d`;
}

export function previewNextIntervals(
  prevState: RecallCardReviewState | null | undefined,
  nowIso: string = new Date().toISOString(),
): { forgot: string; good: string; easy: string } {
  const goodState = computeNextReviewState(prevState, 'good', nowIso);
  const easyState = computeNextReviewState(prevState, 'easy', nowIso);
  return {
    forgot: 'Loop now',
    good: formatIntervalDays(goodState.intervalDays),
    easy: formatIntervalDays(easyState.intervalDays),
  };
}

export function recordRecallGrade(
  progress: RecallProgressRecord | null | undefined,
  deckId: string,
  cardId: string,
  grade: RecallGrade,
  nowIso: string = new Date().toISOString(),
): RecallProgressRecord {
  const base = progress && progress.deckId === deckId ? progress : createEmptyRecallProgress(deckId);
  const cleanId = String(cardId || '').trim();
  if (!cleanId) return { ...base };

  const prevState = getEffectiveCardState(base, cleanId);
  const nextState = computeNextReviewState(prevState, grade, nowIso);
  const nextStates: Record<string, RecallCardReviewState> = { ...(base.cardStates || {}) };
  nextStates[cleanId] = nextState;

  const mastered = new Set(base.masteredIds || []);
  let forgot = (base.forgotIds || []).filter((id) => id !== cleanId);

  if (grade === 'forgot') {
    mastered.delete(cleanId);
    forgot = Array.from(new Set([...forgot, cleanId]));
  } else {
    mastered.add(cleanId);
  }

  return {
    deckId,
    masteredIds: Array.from(mastered),
    forgotIds: forgot,
    ...(base.lastChapterId ? { lastChapterId: base.lastChapterId } : {}),
    lastCardId: cleanId,
    cardStates: nextStates,
    updatedAt: nowIso,
  };
}

export function markCardMastered(
  progress: RecallProgressRecord | null | undefined,
  deckId: string,
  cardId: string,
  nowIso: string = new Date().toISOString(),
): RecallProgressRecord {
  return recordRecallGrade(progress, deckId, cardId, 'good', nowIso);
}

export function markCardForgot(
  progress: RecallProgressRecord | null | undefined,
  deckId: string,
  cardId: string,
  nowIso: string = new Date().toISOString(),
): RecallProgressRecord {
  return recordRecallGrade(progress, deckId, cardId, 'forgot', nowIso);
}

/**
 * Computes deck-level spaced-repetition health, due counts, estimated retention,
 * and the recommended session size for the Recall Library cards and workspace.
 */
export function computeDeckScheduleStats(
  cards: RecallCard[],
  progress: RecallProgressRecord | null | undefined,
  nowMs: number = Date.now(),
): RecallDeckScheduleStats {
  const uniqueCards: RecallCard[] = [];
  const seen = new Set<string>();
  for (const card of cards || []) {
    if (card && card.id && !seen.has(card.id)) {
      seen.add(card.id);
      uniqueCards.push(card);
    }
  }

  const total = uniqueCards.length;
  let mastered = 0;
  let weak = 0;
  let due = 0;
  let newCount = 0;
  let scheduled = 0;
  let retentionSum = 0;
  let reviewedCount = 0;
  let earliestFutureDueMs: number | null = null;

  const masteredSet = new Set(progress?.masteredIds || []);

  for (const card of uniqueCards) {
    const state = getEffectiveCardState(progress, card.id);
    const bucket = classifyRecallCard(card.id, progress, nowMs);

    if (masteredSet.has(card.id) && bucket !== 'weak') {
      mastered++;
    }
    if (bucket === 'weak') weak++;
    else if (bucket === 'due') due++;
    else if (bucket === 'scheduled') scheduled++;
    else newCount++;

    if (state) {
      const r = computeRetrievability(state, nowMs);
      if (r !== null) {
        retentionSum += r;
        reviewedCount++;
      }
      const dueMs = Date.parse(state.dueAt);
      if (bucket === 'scheduled' && Number.isFinite(dueMs) && dueMs > nowMs) {
        if (earliestFutureDueMs === null || dueMs < earliestFutureDueMs) {
          earliestFutureDueMs = dueMs;
        }
      }
    }
  }

  const actionableNow = weak + due + newCount;
  const percent = total > 0 ? Math.round((mastered / total) * 100) : 0;
  const avgRetention =
    reviewedCount > 0 ? Math.round((retentionSum / reviewedCount) * 100) : null;
  const nextDueAt =
    earliestFutureDueMs !== null ? new Date(earliestFutureDueMs).toISOString() : null;
  const nextDueLabel =
    actionableNow > 0 ? null : formatTimeUntilDue(nextDueAt, nowMs);
  const suggestedSessionSize =
    actionableNow > 0
      ? Math.min(DEFAULT_RECALL_SESSION_SIZE, actionableNow)
      : Math.min(DEFAULT_RECALL_SESSION_SIZE, total);

  return {
    total,
    mastered,
    weak,
    due,
    newCount,
    scheduled,
    percent,
    actionableNow,
    avgRetention,
    nextDueAt,
    nextDueLabel,
    suggestedSessionSize,
  };
}

/**
 * Mathematically orders cards for an optimal bite-sized revision session:
 *   1. Weak / lapsed cards (highest lapses, lowest retrievability R(t))
 *   2. Overdue reviews (lowest retrievability R(t) first)
 *   3. Unseen new cards in logical chapter progression order (continuing after lastCardId)
 *   4. Only if nothing is due/new (or mode === 'all'), scheduled cards sorted earliest-due first.
 */
export function buildSmartRecallQueue(
  cards: RecallCard[],
  progress: RecallProgressRecord | null | undefined,
  options?: SmartRecallQueueOptions,
): SmartRecallQueueResult {
  const mode: RecallQueueMode = options?.mode ?? 'smart';
  const nowMs = options?.nowMs ?? Date.now();
  const rawSize = options?.sessionSize;
  const sessionSize =
    rawSize === undefined ? DEFAULT_RECALL_SESSION_SIZE : Math.max(0, Math.floor(rawSize));
  const maxReviewShare = Math.max(0.2, Math.min(1, options?.maxReviewShare ?? 0.6));

  const masteredSet = new Set(progress?.masteredIds || []);
  const matchingPool = filterRecallCards(cards || [], masteredSet, {
    chapterId: options?.chapterId ?? 'All',
    type: options?.type ?? 'All',
    status: options?.status ?? 'All',
  });

  const bucketByCardId: Record<string, RecallCardBucket> = {};
  const weakList: Array<{ card: RecallCard; ret: number; lapses: number; idx: number }> = [];
  const dueList: Array<{ card: RecallCard; ret: number; dueMs: number; idx: number }> = [];
  const newList: Array<{ card: RecallCard; idx: number }> = [];
  const scheduledList: Array<{ card: RecallCard; dueMs: number; idx: number }> = [];

  matchingPool.forEach((card, idx) => {
    const bucket = classifyRecallCard(card.id, progress, nowMs);
    bucketByCardId[card.id] = bucket;
    const state = getEffectiveCardState(progress, card.id);

    if (bucket === 'weak') {
      weakList.push({
        card,
        ret: computeRetrievability(state, nowMs) ?? 0,
        lapses: state?.lapses ?? 1,
        idx,
      });
    } else if (bucket === 'due') {
      dueList.push({
        card,
        ret: computeRetrievability(state, nowMs) ?? 0,
        dueMs: state ? Date.parse(state.dueAt) || 0 : 0,
        idx,
      });
    } else if (bucket === 'new') {
      newList.push({ card, idx });
    } else {
      scheduledList.push({
        card,
        dueMs: state ? Date.parse(state.dueAt) || Number.MAX_SAFE_INTEGER : Number.MAX_SAFE_INTEGER,
        idx,
      });
    }
  });

  // Sort weak cards: chronic lapses first, then lowest estimated retention R(t)
  weakList.sort((a, b) => {
    if (b.lapses !== a.lapses) return b.lapses - a.lapses;
    if (a.ret !== b.ret) return a.ret - b.ret;
    return a.idx - b.idx;
  });

  // Sort overdue cards: lowest retrievability R(t) first (closest to forgetting!)
  dueList.sort((a, b) => {
    if (a.ret !== b.ret) return a.ret - b.ret;
    if (a.dueMs !== b.dueMs) return a.dueMs - b.dueMs;
    return a.idx - b.idx;
  });

  // Sort scheduled cards: earliest-due first (for early review)
  scheduledList.sort((a, b) => {
    if (a.dueMs !== b.dueMs) return a.dueMs - b.dueMs;
    return a.idx - b.idx;
  });

  // Keep new cards in natural sequence order, optionally continuing after lastCardId
  // so reopening mid-chapter doesn't jump back to card #1 if earlier cards were skipped.
  const orderedNew = newList.map((entry) => entry.card);
  let orderedNewRotated = orderedNew;
  if (progress?.lastCardId && orderedNew.length > 1) {
    const lastPoolIdx = matchingPool.findIndex((c) => c.id === progress.lastCardId);
    if (lastPoolIdx >= 0) {
      const after = newList.filter((entry) => entry.idx > lastPoolIdx).map((e) => e.card);
      const before = newList.filter((entry) => entry.idx < lastPoolIdx).map((e) => e.card);
      if (after.length > 0) {
        orderedNewRotated = [...after, ...before];
      }
    }
  }

  let selected: RecallCard[] = [];
  let isEarlyReview = false;

  if (mode === 'all') {
    selected = matchingPool.slice();
    if (sessionSize > 0 && selected.length > sessionSize) {
      selected = selected.slice(0, sessionSize);
    }
  } else if (mode === 'due') {
    const reviewPool = [...weakList.map((e) => e.card), ...dueList.map((e) => e.card)];
    selected = sessionSize > 0 ? reviewPool.slice(0, sessionSize) : reviewPool;
  } else if (mode === 'new') {
    selected = sessionSize > 0 ? orderedNewRotated.slice(0, sessionSize) : orderedNewRotated;
  } else {
    // 'smart' — mathematically balanced mix of Weak/Due + New (zero not-due mastered clutter)
    const reviewPool = [...weakList.map((e) => e.card), ...dueList.map((e) => e.card)];
    if (reviewPool.length === 0 && orderedNewRotated.length === 0) {
      // Every card is scheduled for later! Offer earliest-due cards for optional early review.
      isEarlyReview = scheduledList.length > 0;
      const earlyPool = scheduledList.map((e) => e.card);
      selected = sessionSize > 0 ? earlyPool.slice(0, sessionSize) : earlyPool;
    } else if (sessionSize === 0) {
      selected = [...reviewPool, ...orderedNewRotated];
    } else {
      const maxReviews =
        orderedNewRotated.length > 0
          ? Math.min(reviewPool.length, Math.max(1, Math.round(sessionSize * maxReviewShare)))
          : reviewPool.length;
      const pickedReviews = reviewPool.slice(0, Math.min(sessionSize, maxReviews));
      const remainingSlots = Math.max(0, sessionSize - pickedReviews.length);
      const pickedNew = orderedNewRotated.slice(0, remainingSlots);
      selected = [...pickedReviews, ...pickedNew];

      // If new cards ran out and we still have slots & extra reviews, top up with reviews
      if (selected.length < sessionSize && reviewPool.length > pickedReviews.length) {
        selected.push(
          ...reviewPool.slice(pickedReviews.length, pickedReviews.length + (sessionSize - selected.length)),
        );
      }
    }
  }

  let weakIncluded = 0;
  let dueIncluded = 0;
  let newIncluded = 0;
  let scheduledIncluded = 0;
  for (const card of selected) {
    const b = bucketByCardId[card.id];
    if (b === 'weak') weakIncluded++;
    else if (b === 'due') dueIncluded++;
    else if (b === 'new') newIncluded++;
    else scheduledIncluded++;
  }

  return {
    queue: selected,
    bucketByCardId,
    totalMatchingPool: matchingPool.length,
    dueIncluded,
    weakIncluded,
    newIncluded,
    scheduledIncluded,
    isEarlyReview,
  };
}

/**
 * Re-inserts the card at `currentIndex` 3–5 spots ahead in the active session queue
 * so the student encounters forgotten formulas/processes again soon.
 */
export function requeueForgotCard<T>(
  queue: T[],
  currentIndex: number,
  options?: { minGap?: number; maxGap?: number; gap?: number },
): T[] {
  if (!Array.isArray(queue) || queue.length === 0) return [];
  if (currentIndex < 0 || currentIndex >= queue.length) return queue.slice();

  const card = queue[currentIndex];
  const minGap = Math.max(1, options?.minGap ?? 3);
  const maxGap = Math.max(minGap, options?.maxGap ?? 5);
  const chosenGap =
    options?.gap !== undefined
      ? Math.max(minGap, Math.min(maxGap, Math.round(options.gap)))
      : minGap + Math.floor(Math.random() * (maxGap - minGap + 1));

  const next = queue.slice();
  const insertAt = Math.min(next.length, currentIndex + 1 + chosenGap);
  next.splice(insertAt, 0, card);
  return next;
}

export function filterRecallCards(
  cards: RecallCard[],
  masteredIds: string[] | Set<string>,
  filters: RecallFilterOptions,
): RecallCard[] {
  if (!Array.isArray(cards)) return [];
  const masteredSet = masteredIds instanceof Set ? masteredIds : new Set(masteredIds || []);
  return cards.filter((card) => {
    if (!card) return false;
    if (filters.chapterId !== 'All' && card.chapterId !== filters.chapterId) return false;
    if (filters.type !== 'All' && card.type !== filters.type) return false;
    if (filters.status === 'mastered' && !masteredSet.has(card.id)) return false;
    if (filters.status === 'to-learn' && masteredSet.has(card.id)) return false;
    return true;
  });
}

export function computeDeckMastery(
  cards: RecallCard[],
  progress: RecallProgressRecord | null | undefined,
): { mastered: number; forgot: number; total: number; percent: number } {
  const validIds = new Set((cards || []).map((c) => c.id));
  const total = validIds.size;
  let mastered = 0;
  let forgot = 0;
  const masteredSet = new Set<string>();
  for (const id of progress?.masteredIds || []) {
    if (validIds.has(id) && !masteredSet.has(id)) {
      masteredSet.add(id);
      mastered++;
    }
  }
  const forgotSet = new Set<string>();
  for (const id of progress?.forgotIds || []) {
    if (validIds.has(id) && !masteredSet.has(id) && !forgotSet.has(id)) {
      forgotSet.add(id);
      forgot++;
    }
  }
  const percent = total > 0 ? Math.round((mastered / total) * 100) : 0;
  return { mastered, forgot, total, percent };
}

export function getNextSequentialCardId(cards: Array<{ id: string }>): string {
  const existing = new Set((cards || []).map((c) => String(c.id || '').trim()));
  let bestPrefix = 'c';
  let bestPad = 0;
  let maxNum = 0;

  for (const rawId of existing) {
    const match = rawId.match(/^(.*?)(\d+)$/);
    if (!match) continue;
    const prefix = match[1];
    const numStr = match[2];
    const num = Number(numStr);
    if (!Number.isFinite(num)) continue;
    if (num >= maxNum) {
      maxNum = num;
      bestPrefix = prefix || 'c';
      bestPad = numStr.startsWith('0') ? numStr.length : bestPad;
    }
  }

  let candidateNum = maxNum + 1;
  while (true) {
    const numPart = bestPad > 0 ? String(candidateNum).padStart(bestPad, '0') : String(candidateNum);
    const candidate = `${bestPrefix}${numPart}`;
    if (!existing.has(candidate)) return candidate;
    candidateNum++;
  }
}

export function matchesRecallSubjectFilter(
  deckSubject: string | undefined | null,
  filter: string,
): boolean {
  if (!filter || filter === 'All') return true;
  const sub = String(deckSubject || '').trim().toLowerCase();
  const f = filter.trim().toLowerCase();
  if (sub === f) return true;
  if (f === 'physical & inorganic') {
    return (
      sub === 'physical & inorganic' ||
      sub === 'physical chemistry' ||
      sub === 'inorganic' ||
      sub === 'chemistry'
    );
  }
  if (f === 'organic') {
    return sub === 'organic' || sub === 'organic chemistry';
  }
  if (f === 'maths') {
    return sub === 'maths' || sub === 'mathematics' || sub === 'math';
  }
  return sub === f;
}

export interface RecallBrowseFilters {
  query?: string;
  chapterId?: string;
  type?: 'All' | RecallCardType;
  bucket?: 'All' | RecallCardBucket;
}

function stripTagsForSearch(raw: string | undefined | null): string {
  return String(raw || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function searchRecallCards(
  cards: RecallCard[],
  chapters: RecallChapter[],
  progress: RecallProgressRecord | null | undefined,
  filters: RecallBrowseFilters,
  nowMs: number = Date.now(),
): RecallCard[] {
  if (!Array.isArray(cards) || cards.length === 0) return [];
  const chapterTitleMap = new Map<string, string>();
  for (const ch of chapters || []) {
    if (ch && ch.id) {
      chapterTitleMap.set(ch.id, String(ch.title || '').toLowerCase());
    }
  }
  const q = String(filters.query || '').trim().toLowerCase();
  const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
  const chapterId = filters.chapterId || 'All';
  const type = filters.type || 'All';
  const bucketFilter = filters.bucket || 'All';

  return cards.filter((card) => {
    if (!card) return false;
    if (chapterId !== 'All' && card.chapterId !== chapterId) return false;
    if (type !== 'All' && card.type !== type) return false;
    if (bucketFilter !== 'All') {
      const b = classifyRecallCard(card.id, progress, nowMs);
      if (b !== bucketFilter) return false;
    }
    if (tokens.length > 0) {
      const chTitle = chapterTitleMap.get(card.chapterId) || '';
      const haystack = [
        card.id,
        card.topic || '',
        card.prompt || '',
        card.hint || '',
        card.yaadRakhna || '',
        stripTagsForSearch(card.answerHtml),
        chTitle,
      ]
        .join(' ')
        .toLowerCase();
      for (const tok of tokens) {
        if (!haystack.includes(tok)) return false;
      }
    }
    return true;
  });
}

