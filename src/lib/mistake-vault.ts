import {
  MISTAKE_TAGS,
  getMistakeTagLabel,
  isRecallEligibleMistakeTag,
  migrateLegacyMistakeTag,
  type MistakeTag,
} from './mistake-tags';
import type { RecallCard, RecallDeck, RecallChapter } from './recall-helpers';
import { RECALL_SCHEMA_VERSION } from './recall-helpers';

export type MistakeStatus = 'due' | 'open' | 'mastered';
export type MistakeAttemptOutcome = 'wrong' | 'unattempted' | 'overtime';

export interface MistakeOptionSnapshot {
  id: string;
  label?: string;
  html: string;
}

export interface MistakeVaultRecord {
  id: string;
  testId: string;
  testTitle: string;
  subject: string;
  chapter: string;
  subtopic: string;
  qId: string;
  number: number;
  questionHtml: string;
  options: MistakeOptionSnapshot[];
  type: 'mcq' | 'numerical' | string;
  userAnswer: string;
  correctAnswer: string;
  correctOptionIndex: number | null;
  acceptedAnswers?: number[];
  acceptedOptionIndices?: number[];
  solutionHtml: string;
  videoUrl: string;
  trapNote: string;
  mistakeTag: MistakeTag;
  attemptOutcome?: MistakeAttemptOutcome;
  personalRule: string;
  intervalDays: number;
  nextDueAt: string;
  status: MistakeStatus;
  inRecallDeck?: boolean;
  attemptId?: string;
  reviewCount?: number;
  lapses?: number;
  lastReviewedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export function getMistakeOutcome(
  entry: Pick<MistakeVaultRecord, 'attemptOutcome' | 'userAnswer'> | null | undefined,
): MistakeAttemptOutcome {
  if (!entry) return 'wrong';
  if (
    entry.attemptOutcome === 'wrong' ||
    entry.attemptOutcome === 'unattempted' ||
    entry.attemptOutcome === 'overtime'
  ) {
    return entry.attemptOutcome;
  }
  const ans = entry.userAnswer;
  if (ans === null || ans === undefined || String(ans).trim() === '') {
    return 'unattempted';
  }
  return 'wrong';
}

export function resolveOutcomeFromQuestionStatus(
  status?: string | null,
  overtime?: boolean,
  userAnswer?: string | null,
): MistakeAttemptOutcome {
  const st = String(status || '').trim().toLowerCase();
  if (st === 'unattempted' || st === 'skipped') return 'unattempted';
  if (st === 'correct' && overtime) return 'overtime';
  if (st === 'wrong') return 'wrong';
  if (userAnswer === null || userAnswer === undefined || String(userAnswer).trim() === '') {
    return 'unattempted';
  }
  return 'wrong';
}

export const MISTAKE_INTERVAL_STEPS = [1, 3, 7, 15] as const;
export const MISTAKE_RECALL_DECK_ID = 'mistake-recall-deck';
export const MISTAKE_VAULT_DAY_MS = 86_400_000;

export function sanitizeVaultIdSegment(raw: unknown, maxLen = 64): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLen);
  return cleaned || 'item';
}

export function buildMistakeVaultId(testId: unknown, qId: unknown): string {
  const tid = sanitizeVaultIdSegment(testId, 80);
  const q = sanitizeVaultIdSegment(qId, 70);
  return `mv_${tid}__${q}`.slice(0, 175);
}

export function normalizeMistakeSubject(raw: unknown, fallback = 'Other'): string {
  const s = String(raw || '').trim().toLowerCase();
  if (s.includes('phys') && !s.includes('physical')) return 'Physics';
  if (s.includes('chem') || s.includes('organic') || s.includes('inorganic') || s.includes('physical')) {
    return 'Chemistry';
  }
  if (s.includes('math')) return 'Maths';
  const clean = String(raw || '').trim();
  if (clean && clean.toLowerCase() !== 'full mock' && clean.toLowerCase() !== 'all') {
    return clean.slice(0, 60);
  }
  return fallback;
}

function stripBase64Images(html: string, maxLen: number): string {
  let out = String(html || '');
  if (/data:image\//i.test(out)) {
    out = out.replace(/data:image\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+/gi, '');
  }
  return out.length > maxLen ? out.slice(0, maxLen) : out;
}

export function normalizeMistakeVaultRecord(raw: unknown): MistakeVaultRecord | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const testId = String(r.testId || '').trim().slice(0, 160);
  const qId = String(r.qId || '').trim().slice(0, 120);
  const idRaw = String(r.id || '').trim();
  const id = idRaw && /^[a-zA-Z0-9._-]{1,180}$/.test(idRaw)
    ? idRaw
    : testId && qId
      ? buildMistakeVaultId(testId, qId)
      : '';
  if (!id || (!testId && !qId)) return null;

  const tag = migrateLegacyMistakeTag(r.mistakeTag) || 'concept_gap';
  const createdAt =
    typeof r.createdAt === 'string' && r.createdAt && Number.isFinite(Date.parse(r.createdAt))
      ? r.createdAt
      : new Date().toISOString();
  const updatedAt =
    typeof r.updatedAt === 'string' && r.updatedAt && Number.isFinite(Date.parse(r.updatedAt))
      ? r.updatedAt
      : createdAt;

  const rawInterval = Number(r.intervalDays);
  const intervalDays =
    Number.isFinite(rawInterval) && rawInterval >= 1
      ? Math.min(15, Math.round(rawInterval))
      : 1;

  const rawStatus = String(r.status || 'open').toLowerCase();
  const status: MistakeStatus =
    rawStatus === 'mastered' ? 'mastered' : rawStatus === 'due' ? 'due' : 'open';

  const nextDueAt =
    typeof r.nextDueAt === 'string' && r.nextDueAt && Number.isFinite(Date.parse(r.nextDueAt))
      ? r.nextDueAt
      : new Date(Date.parse(updatedAt) + intervalDays * MISTAKE_VAULT_DAY_MS).toISOString();

  const options: MistakeOptionSnapshot[] = Array.isArray(r.options)
    ? r.options
        .slice(0, 10)
        .filter((o): o is Record<string, unknown> => Boolean(o && typeof o === 'object'))
        .map((o, idx) => ({
          id: String(o.id || String.fromCharCode(65 + idx)).slice(0, 40),
          ...(o.label ? { label: String(o.label).slice(0, 16) } : {}),
          html: stripBase64Images(String(o.html || ''), 6000),
        }))
    : [];

  const rawCorrIdx = r.correctOptionIndex;
  const correctOptionIndex =
    rawCorrIdx !== null && rawCorrIdx !== undefined && Number.isFinite(Number(rawCorrIdx))
      ? Math.max(0, Math.min(9, Math.floor(Number(rawCorrIdx))))
      : null;

  const acceptedAnswers = Array.isArray(r.acceptedAnswers)
    ? r.acceptedAnswers.map(Number).filter(Number.isFinite).slice(0, 10)
    : undefined;
  const acceptedOptionIndices = Array.isArray(r.acceptedOptionIndices)
    ? r.acceptedOptionIndices.map((n) => Math.floor(Number(n))).filter((n) => Number.isFinite(n) && n >= 0).slice(0, 10)
    : undefined;

  const out: MistakeVaultRecord = {
    id,
    testId: testId || 'test',
    testTitle: String(r.testTitle || 'Untitled Test').trim().slice(0, 240),
    subject: normalizeMistakeSubject(r.subject, 'Other'),
    chapter: String(r.chapter || '').trim().slice(0, 120),
    subtopic: String(r.subtopic || '').trim().slice(0, 120),
    qId: qId || 'q',
    number: Number.isFinite(Number(r.number)) ? Math.max(0, Math.min(10000, Math.floor(Number(r.number)))) : 1,
    questionHtml: stripBase64Images(String(r.questionHtml || ''), 16000),
    options,
    type: String(r.type || (options.length > 0 ? 'mcq' : 'numerical')).trim().toLowerCase().slice(0, 24),
    userAnswer: String(r.userAnswer || '').trim().slice(0, 200),
    correctAnswer: String(r.correctAnswer || '').trim().slice(0, 200),
    correctOptionIndex,
    ...(acceptedAnswers && acceptedAnswers.length > 0 ? { acceptedAnswers } : {}),
    ...(acceptedOptionIndices && acceptedOptionIndices.length > 0 ? { acceptedOptionIndices } : {}),
    solutionHtml: stripBase64Images(String(r.solutionHtml || ''), 28000),
    videoUrl: typeof r.videoUrl === 'string' && /^https:\/\//i.test(r.videoUrl.trim())
      ? r.videoUrl.trim().slice(0, 600)
      : '',
    trapNote: String(r.trapNote || '').trim().slice(0, 2000),
    mistakeTag: tag,
    ...(r.attemptOutcome === 'wrong' || r.attemptOutcome === 'unattempted' || r.attemptOutcome === 'overtime'
      ? { attemptOutcome: r.attemptOutcome }
      : {}),
    personalRule: String(r.personalRule || '').trim().slice(0, 400),
    intervalDays,
    nextDueAt,
    status,
    ...(r.inRecallDeck ? { inRecallDeck: true } : {}),
    ...(typeof r.attemptId === 'string' && r.attemptId.trim() ? { attemptId: r.attemptId.trim().slice(0, 140) } : {}),
    ...(Number.isFinite(Number(r.reviewCount)) ? { reviewCount: Math.max(0, Math.min(500, Math.floor(Number(r.reviewCount)))) } : {}),
    ...(Number.isFinite(Number(r.lapses)) ? { lapses: Math.max(0, Math.min(500, Math.floor(Number(r.lapses)))) } : {}),
    ...(typeof r.lastReviewedAt === 'string' && r.lastReviewedAt && Number.isFinite(Date.parse(r.lastReviewedAt))
      ? { lastReviewedAt: r.lastReviewedAt.slice(0, 64) }
      : {}),
    createdAt,
    updatedAt,
  };

  return out;
}

export function getEffectiveMistakeStatus(
  record: Pick<MistakeVaultRecord, 'status' | 'nextDueAt'>,
  nowMs: number = Date.now(),
): MistakeStatus {
  if (record.status === 'mastered') return 'mastered';
  const dueMs = Date.parse(record.nextDueAt);
  if (record.status === 'due' || !Number.isFinite(dueMs) || dueMs <= nowMs) {
    return 'due';
  }
  return 'open';
}

export function getDueMistakes(
  records: MistakeVaultRecord[],
  nowMs: number = Date.now(),
): MistakeVaultRecord[] {
  return (records || [])
    .filter((r) => getEffectiveMistakeStatus(r, nowMs) === 'due')
    .sort((a, b) => Date.parse(a.nextDueAt) - Date.parse(b.nextDueAt));
}

export function estimateMistakeReTestMinutes(dueCount: number): number {
  if (dueCount <= 0) return 0;
  return Math.max(2, Math.round(dueCount * 1.75));
}

/**
 * Spaced-repetition progression: 1 -> 3 -> 7 -> 15 -> mastered.
 * Missing resets back to Day 1.
 */
export function advanceMistakeSchedule(
  record: MistakeVaultRecord,
  solvedCorrectly: boolean,
  nowIso: string = new Date().toISOString(),
): MistakeVaultRecord {
  const nowMs = Number.isFinite(Date.parse(nowIso)) ? Date.parse(nowIso) : Date.now();
  const safeNow = new Date(nowMs).toISOString();
  const reviewCount = (record.reviewCount || 0) + 1;

  if (!solvedCorrectly) {
    return {
      ...record,
      intervalDays: 1,
      status: 'open',
      nextDueAt: new Date(nowMs + 1 * MISTAKE_VAULT_DAY_MS).toISOString(),
      reviewCount,
      lastReviewedAt: safeNow,
      updatedAt: safeNow,
    };
  }

  const cur = Number.isFinite(record.intervalDays) ? record.intervalDays : 1;
  const nextStep = MISTAKE_INTERVAL_STEPS.find((step) => step > cur);
  if (nextStep === undefined) {
    return {
      ...record,
      intervalDays: 15,
      status: 'mastered',
      nextDueAt: new Date(nowMs + 30 * MISTAKE_VAULT_DAY_MS).toISOString(),
      reviewCount,
      lastReviewedAt: safeNow,
      updatedAt: safeNow,
    };
  }

  return {
    ...record,
    intervalDays: nextStep,
    status: 'open',
    nextDueAt: new Date(nowMs + nextStep * MISTAKE_VAULT_DAY_MS).toISOString(),
    reviewCount,
    lastReviewedAt: safeNow,
    updatedAt: safeNow,
  };
}

export type MistakeReTestOutcome = 'correct' | 'wrong' | 'unattempted' | 'skipped';

export interface MistakeReTestOutcomeResult {
  nextRecords: MistakeVaultRecord[];
  updatedRecords: MistakeVaultRecord[];
  advancedCount: number;
  resetCount: number;
  untouchedCount: number;
}

/**
 * Applies partial/full Mistake Re-Test (Mini-CBT) outcomes:
 * - correct: advances 1 -> 3 -> 7 -> 15 -> mastered
 * - wrong: resets interval to Day 1, marks status='due', increments lapses
 * - unattempted / skipped / absent: leaves interval, nextDueAt, status & lapses UNCHANGED
 */
export function applyMistakeReTestOutcome(
  records: MistakeVaultRecord[],
  outcomesById: Record<string, MistakeReTestOutcome>,
  nowIso: string = new Date().toISOString(),
): MistakeReTestOutcomeResult {
  const nowMs = Number.isFinite(Date.parse(nowIso)) ? Date.parse(nowIso) : Date.now();
  const safeNow = new Date(nowMs).toISOString();
  const updatedRecords: MistakeVaultRecord[] = [];
  let advancedCount = 0;
  let resetCount = 0;
  let untouchedCount = 0;

  const nextRecords = (records || []).map((rec) => {
    const outcome = outcomesById[rec.id];
    if (!outcome || outcome === 'unattempted' || outcome === 'skipped') {
      if (outcome) untouchedCount++;
      return rec;
    }

    if (outcome === 'correct') {
      const advanced = advanceMistakeSchedule(rec, true, safeNow);
      updatedRecords.push(advanced);
      advancedCount++;
      return advanced;
    }

    // Wrong in Mistake Re-Test: reset to Day 1, status='due', increment lapses
    const resetRec: MistakeVaultRecord = {
      ...rec,
      intervalDays: 1,
      status: 'due',
      nextDueAt: new Date(nowMs + 1 * MISTAKE_VAULT_DAY_MS).toISOString(),
      reviewCount: (rec.reviewCount || 0) + 1,
      lapses: (rec.lapses || 0) + 1,
      lastReviewedAt: safeNow,
      updatedAt: safeNow,
    };
    updatedRecords.push(resetRec);
    resetCount++;
    return resetRec;
  });

  return {
    nextRecords,
    updatedRecords,
    advancedCount,
    resetCount,
    untouchedCount,
  };
}

export interface CreateMistakeSnapshotInput {
  testId: string;
  testTitle: string;
  attemptId?: string;
  question: {
    id: string;
    num?: number;
    number?: number;
    section?: string;
    _sourceSubject?: string;
    _sourceTestId?: string;
    _sourceTestTitle?: string;
    _sourceQId?: string;
    chapter?: string;
    subtopic?: string;
    questionHtml?: string;
    options?: Array<{ id: string; label?: string; html: string }>;
    type?: string;
    userAnswer?: string;
    status?: string;
    overtime?: boolean;
    correctAnswer?: string;
    correctOptionIndex?: number | null;
    acceptedAnswers?: number[];
    acceptedOptionIndices?: number[];
    solutionHtml?: string;
    videoUrl?: string;
    youtubeUrl?: string;
    trapNote?: string;
  };
  mistakeTag: MistakeTag;
  attemptOutcome?: MistakeAttemptOutcome;
  personalRule?: string;
  existing?: MistakeVaultRecord | null;
  inRecallDeck?: boolean;
  nowIso?: string;
}

export function buildMistakeSnapshotFromQuestion(input: CreateMistakeSnapshotInput): MistakeVaultRecord {
  const { question, existing } = input;
  const nowIso = input.nowIso || new Date().toISOString();
  const nowMs = Number.isFinite(Date.parse(nowIso)) ? Date.parse(nowIso) : Date.now();
  const resolvedTestId = String(question._sourceTestId || input.testId || 'test').trim();
  const resolvedTestTitle = String(question._sourceTestTitle || input.testTitle || 'Untitled Test').trim();
  const resolvedQId = String(question._sourceQId || question.id || 'q').trim();
  const id = existing?.id || buildMistakeVaultId(resolvedTestId, resolvedQId);
  const subject = normalizeMistakeSubject(question._sourceSubject || question.section, 'Other');
  const normTag = migrateLegacyMistakeTag(input.mistakeTag) || existing?.mistakeTag || 'concept_gap';
  const correctOptIdx =
    question.correctOptionIndex !== undefined && question.correctOptionIndex !== null && Number.isFinite(Number(question.correctOptionIndex))
      ? Number(question.correctOptionIndex)
      : Array.isArray(question.acceptedOptionIndices) && question.acceptedOptionIndices.length > 0
        ? Number(question.acceptedOptionIndices[0])
        : existing?.correctOptionIndex ?? null;

  const base: MistakeVaultRecord = {
    id,
    testId: resolvedTestId,
    testTitle: resolvedTestTitle,
    subject,
    chapter: String(question.chapter || existing?.chapter || '').trim(),
    subtopic: String(question.subtopic || existing?.subtopic || '').trim(),
    qId: resolvedQId,
    number: Number(question.num || question.number || existing?.number || 1),
    questionHtml: String(question.questionHtml || existing?.questionHtml || ''),
    options: Array.isArray(question.options) && question.options.length > 0
      ? question.options.map((o, idx) => ({
          id: String(o.id || String.fromCharCode(65 + idx)),
          label: o.label || String.fromCharCode(65 + idx),
          html: String(o.html || ''),
        }))
      : existing?.options || [],
    type: String(question.type || existing?.type || (Array.isArray(question.options) && question.options.length > 0 ? 'mcq' : 'numerical')),
    userAnswer: String(question.userAnswer ?? existing?.userAnswer ?? ''),
    correctAnswer: String(question.correctAnswer ?? existing?.correctAnswer ?? ''),
    correctOptionIndex: correctOptIdx,
    ...(Array.isArray(question.acceptedAnswers) && question.acceptedAnswers.length > 0
      ? { acceptedAnswers: question.acceptedAnswers }
      : existing?.acceptedAnswers
        ? { acceptedAnswers: existing.acceptedAnswers }
        : {}),
    ...(Array.isArray(question.acceptedOptionIndices) && question.acceptedOptionIndices.length > 0
      ? { acceptedOptionIndices: question.acceptedOptionIndices }
      : existing?.acceptedOptionIndices
        ? { acceptedOptionIndices: existing.acceptedOptionIndices }
        : {}),
    solutionHtml: String(question.solutionHtml || existing?.solutionHtml || ''),
    videoUrl: String(question.videoUrl || question.youtubeUrl || existing?.videoUrl || ''),
    trapNote: String(question.trapNote || existing?.trapNote || ''),
    mistakeTag: normTag,
    attemptOutcome:
      input.attemptOutcome === 'wrong' ||
      input.attemptOutcome === 'unattempted' ||
      input.attemptOutcome === 'overtime'
        ? input.attemptOutcome
        : resolveOutcomeFromQuestionStatus(
            question.status,
            question.overtime,
            question.userAnswer ?? existing?.userAnswer,
          ),
    personalRule:
      input.personalRule !== undefined
        ? String(input.personalRule).trim().slice(0, 400)
        : existing?.personalRule || '',
    intervalDays: existing ? existing.intervalDays : 1,
    nextDueAt: existing ? existing.nextDueAt : new Date(nowMs + 1 * MISTAKE_VAULT_DAY_MS).toISOString(),
    status: existing ? existing.status : 'open',
    ...(input.inRecallDeck !== undefined
      ? (input.inRecallDeck ? { inRecallDeck: true } : {})
      : existing?.inRecallDeck
        ? { inRecallDeck: true }
        : {}),
    ...(input.attemptId || existing?.attemptId
      ? { attemptId: input.attemptId || existing?.attemptId }
      : {}),
    ...(existing?.reviewCount !== undefined ? { reviewCount: existing.reviewCount } : {}),
    ...(existing?.lapses !== undefined ? { lapses: existing.lapses } : {}),
    ...(existing?.lastReviewedAt ? { lastReviewedAt: existing.lastReviewedAt } : {}),
    createdAt: existing?.createdAt || nowIso,
    updatedAt: nowIso,
  };

  return normalizeMistakeVaultRecord(base) || base;
}

export interface MistakeVaultStats {
  total: number;
  due: number;
  open: number;
  mastered: number;
  rulesCount: number;
  recallCardsCount: number;
  byTag: Record<MistakeTag, number>;
  bySubject: Record<string, number>;
  byOutcome: Record<MistakeAttemptOutcome, number>;
}

export function computeMistakeVaultStats(
  records: MistakeVaultRecord[],
  nowMs: number = Date.now(),
): MistakeVaultStats {
  const byTag: Record<MistakeTag, number> = {
    calc_silly: 0,
    misread_q: 0,
    formula_forgot: 0,
    concept_gap: 0,
    guess_trap: 0,
    time_ego: 0,
  };
  const bySubject: Record<string, number> = {};
  const byOutcome: Record<MistakeAttemptOutcome, number> = {
    wrong: 0,
    unattempted: 0,
    overtime: 0,
  };
  let due = 0;
  let open = 0;
  let mastered = 0;
  let rulesCount = 0;
  let recallCardsCount = 0;

  for (const r of records || []) {
    const eff = getEffectiveMistakeStatus(r, nowMs);
    if (eff === 'due') due++;
    else if (eff === 'mastered') mastered++;
    else open++;
    byTag[r.mistakeTag] = (byTag[r.mistakeTag] || 0) + 1;
    const sub = normalizeMistakeSubject(r.subject, 'Other');
    bySubject[sub] = (bySubject[sub] || 0) + 1;
    const outcome = getMistakeOutcome(r);
    byOutcome[outcome] = (byOutcome[outcome] || 0) + 1;
    if (r.personalRule && r.personalRule.trim()) rulesCount++;
    if (r.inRecallDeck) recallCardsCount++;
  }

  return {
    total: (records || []).length,
    due,
    open,
    mastered,
    rulesCount,
    recallCardsCount,
    byTag,
    bySubject,
    byOutcome,
  };
}

export interface RulebookEntry {
  key: string;
  rule: string;
  subject: string;
  chapters: string[];
  tags: MistakeTag[];
  frequency: number;
  latestUpdatedAt: string;
  recordIds: string[];
}

export interface RulebookSubjectGroup {
  subject: string;
  entries: RulebookEntry[];
}

export function compilePersonalRulebook(records: MistakeVaultRecord[]): RulebookSubjectGroup[] {
  const byKey = new Map<string, RulebookEntry>();

  for (const r of records || []) {
    const ruleText = String(r.personalRule || '').trim();
    if (!ruleText) continue;
    const subject = normalizeMistakeSubject(r.subject, 'Other');
    const key = `${subject.toLowerCase()}::${ruleText.toLowerCase().replace(/\s+/g, ' ')}`;
    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, {
        key,
        rule: ruleText,
        subject,
        chapters: r.chapter ? [r.chapter] : [],
        tags: [r.mistakeTag],
        frequency: 1,
        latestUpdatedAt: r.updatedAt || r.createdAt,
        recordIds: [r.id],
      });
    } else {
      prev.frequency++;
      prev.recordIds.push(r.id);
      if (r.chapter && !prev.chapters.includes(r.chapter)) prev.chapters.push(r.chapter);
      if (!prev.tags.includes(r.mistakeTag)) prev.tags.push(r.mistakeTag);
      if (Date.parse(r.updatedAt || r.createdAt) > Date.parse(prev.latestUpdatedAt)) {
        prev.latestUpdatedAt = r.updatedAt || r.createdAt;
      }
    }
  }

  const order = ['Physics', 'Chemistry', 'Maths', 'Other'];
  const groupMap = new Map<string, RulebookEntry[]>();
  for (const entry of byKey.values()) {
    if (!groupMap.has(entry.subject)) groupMap.set(entry.subject, []);
    groupMap.get(entry.subject)!.push(entry);
  }

  const groups: RulebookSubjectGroup[] = [];
  for (const [subject, entries] of groupMap.entries()) {
    entries.sort((a, b) => {
      if (b.frequency !== a.frequency) return b.frequency - a.frequency;
      return Date.parse(b.latestUpdatedAt) - Date.parse(a.latestUpdatedAt);
    });
    groups.push({ subject, entries });
  }

  groups.sort((a, b) => {
    const ia = order.indexOf(a.subject);
    const ib = order.indexOf(b.subject);
    if (ia >= 0 && ib >= 0) return ia - ib;
    if (ia >= 0) return -1;
    if (ib >= 0) return 1;
    return a.subject.localeCompare(b.subject);
  });

  return groups;
}

export function getTopPreFlightRules(records: MistakeVaultRecord[], limit = 5): RulebookEntry[] {
  const flat: RulebookEntry[] = [];
  for (const group of compilePersonalRulebook(records)) {
    flat.push(...group.entries);
  }
  flat.sort((a, b) => {
    if (b.frequency !== a.frequency) return b.frequency - a.frequency;
    return Date.parse(b.latestUpdatedAt) - Date.parse(a.latestUpdatedAt);
  });
  return flat.slice(0, Math.max(1, limit));
}

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildRulebookPrintHtml(groups: RulebookSubjectGroup[]): string {
  const totalRules = groups.reduce((s, g) => s + g.entries.length, 0);
  const dateLabel = new Date().toISOString().slice(0, 10);
  const sections = groups
    .map((g) => {
      const rows = g.entries
        .map((e, idx) => {
          const metaParts: string[] = [];
          if (e.chapters.length > 0) metaParts.push(e.chapters.join(', '));
          metaParts.push(e.tags.map(getMistakeTagLabel).join(' · '));
          if (e.frequency > 1) metaParts.push(`${e.frequency}× repeated`);
          return `<div class="print-q-card" style="border-left-color:#254edb;break-inside:avoid">
            <div class="print-q-head">
              <strong>${idx + 1}. ${escapeHtml(e.rule)}</strong>
            </div>
            <div style="font-size:11px;color:#475569">${escapeHtml(metaParts.join(' · '))}</div>
          </div>`;
        })
        .join('');
      return `<section style="margin-bottom:18px">
        <h2 class="print-section-heading">${escapeHtml(g.subject)} (${g.entries.length})</h2>
        <div class="print-questions-list">${rows}</div>
      </section>`;
    })
    .join('');

  return `<div class="studyhub-print-root">
    <div class="print-report-header">
      <div class="print-header-top">
        <div>
          <div class="print-brand-kicker">Study Hub · Personal Exam-Day Rulebook</div>
          <h1 class="print-title">Never-Repeat Rules</h1>
          <div class="print-subtitle">${totalRules} compiled rule${totalRules === 1 ? '' : 's'} · Exported ${escapeHtml(dateLabel)}</div>
        </div>
      </div>
    </div>
    ${sections}
  </div>`;
}

export function stripHtmlForRecallPrompt(raw: string | undefined | null, maxLen = 220): string {
  const text = String(raw || '')
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#39;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length <= maxLen) return text;
  return text.slice(0, maxLen - 1).trim() + '…';
}

export function buildMistakeRecallCard(record: MistakeVaultRecord): RecallCard {
  const subjectSlug = sanitizeVaultIdSegment(record.subject.toLowerCase(), 32);
  const promptBody = stripHtmlForRecallPrompt(record.questionHtml, 260);
  const topicLabel = [record.chapter, record.subtopic].filter(Boolean).join(' → ') || record.testTitle;
  const prompt = promptBody || `${topicLabel} — Q${record.number}`;

  const parts: string[] = [];
  if (record.correctAnswer) {
    parts.push(`<p><strong>Answer:</strong> ${escapeHtml(record.correctAnswer)}</p>`);
  }
  if (record.solutionHtml && record.solutionHtml.trim()) {
    parts.push(record.solutionHtml);
  }
  if (record.trapNote && record.trapNote.trim()) {
    parts.push(`<p><strong>Exam Trap:</strong> ${escapeHtml(record.trapNote)}</p>`);
  }
  if (parts.length === 0) {
    parts.push(`<p>${escapeHtml(record.personalRule || 'Review this mistake carefully.')}</p>`);
  }

  return {
    id: `mr-${sanitizeVaultIdSegment(record.id, 90)}`,
    chapterId: `mr-ch-${subjectSlug}`,
    type: record.mistakeTag === 'formula_forgot' ? 'formula' : 'trap',
    topic: topicLabel.slice(0, 120),
    prompt,
    ...(record.chapter || record.subtopic ? { hint: `${record.subject} · ${topicLabel}`.slice(0, 140) } : {}),
    answerHtml: parts.join('\n'),
    ...(record.personalRule ? { yaadRakhna: record.personalRule } : {}),
    sourceMistakeId: record.id,
  };
}

export function buildMistakeRecallDeck(records: MistakeVaultRecord[]): RecallDeck {
  const recallRecords = (records || []).filter((r) => Boolean(r && r.inRecallDeck));
  const chaptersMap = new Map<string, RecallChapter>();
  const cards: RecallCard[] = [];
  const seenSourceIds = new Set<string>();
  const seenCardIds = new Set<string>();

  const order = ['Physics', 'Chemistry', 'Maths', 'Other'];
  const sorted = recallRecords.slice().sort((a, b) => {
    const ia = order.indexOf(normalizeMistakeSubject(a.subject, 'Other'));
    const ib = order.indexOf(normalizeMistakeSubject(b.subject, 'Other'));
    if (ia !== ib) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    return Date.parse(b.updatedAt || b.createdAt) - Date.parse(a.updatedAt || a.createdAt);
  });

  for (const r of sorted) {
    if (seenSourceIds.has(r.id)) continue;
    const card = buildMistakeRecallCard(r);
    if (seenCardIds.has(card.id)) continue;
    seenSourceIds.add(r.id);
    seenCardIds.add(card.id);

    const sub = normalizeMistakeSubject(r.subject, 'Other');
    const chId = `mr-ch-${sanitizeVaultIdSegment(sub.toLowerCase(), 32)}`;
    if (!chaptersMap.has(chId)) {
      chaptersMap.set(chId, {
        id: chId,
        title: sub,
        order: order.indexOf(sub) >= 0 ? order.indexOf(sub) : 99,
      });
    }
    cards.push(card);
  }

  return {
    schemaVersion: RECALL_SCHEMA_VERSION,
    id: MISTAKE_RECALL_DECK_ID,
    title: 'Mistake Recall Deck',
    subject: 'All',
    unit: 'From Mistake Vault',
    version: 1,
    description: 'Formulas and concept gaps bridged directly from your Mistake Vault and Post-Mock Debrief.',
    chapters: Array.from(chaptersMap.values()),
    cards,
  };
}

export interface GroupedMistakesNode {
  subject: string;
  count: number;
  chapters: Array<{
    chapter: string;
    count: number;
    subtopics: Array<{
      subtopic: string;
      items: MistakeVaultRecord[];
    }>;
  }>;
}

export function groupMistakesByTaxonomy(records: MistakeVaultRecord[]): GroupedMistakesNode[] {
  const order = ['Physics', 'Chemistry', 'Maths', 'Other'];
  const subMap = new Map<string, Map<string, Map<string, MistakeVaultRecord[]>>>();

  for (const r of records || []) {
    const sub = normalizeMistakeSubject(r.subject, 'Other');
    const ch = (r.chapter || '').trim() || 'General';
    const st = (r.subtopic || '').trim() || 'Core Topic';
    if (!subMap.has(sub)) subMap.set(sub, new Map());
    const chMap = subMap.get(sub)!;
    if (!chMap.has(ch)) chMap.set(ch, new Map());
    const stMap = chMap.get(ch)!;
    if (!stMap.has(st)) stMap.set(st, []);
    stMap.get(st)!.push(r);
  }

  const out: GroupedMistakesNode[] = [];
  for (const [subject, chMap] of subMap.entries()) {
    const chapters: GroupedMistakesNode['chapters'] = [];
    let subTotal = 0;
    for (const [chapter, stMap] of chMap.entries()) {
      const subtopics: GroupedMistakesNode['chapters'][number]['subtopics'] = [];
      let chTotal = 0;
      for (const [subtopic, items] of stMap.entries()) {
        items.sort((a, b) => Date.parse(b.updatedAt || b.createdAt) - Date.parse(a.updatedAt || a.createdAt));
        subtopics.push({ subtopic, items });
        chTotal += items.length;
      }
      subtopics.sort((a, b) => a.subtopic.localeCompare(b.subtopic));
      chapters.push({ chapter, count: chTotal, subtopics });
      subTotal += chTotal;
    }
    chapters.sort((a, b) => b.count - a.count || a.chapter.localeCompare(b.chapter));
    out.push({ subject, count: subTotal, chapters });
  }

  out.sort((a, b) => {
    const ia = order.indexOf(a.subject);
    const ib = order.indexOf(b.subject);
    if (ia >= 0 && ib >= 0) return ia - ib;
    if (ia >= 0) return -1;
    if (ib >= 0) return 1;
    return a.subject.localeCompare(b.subject);
  });

  return out;
}

export function groupMistakesByTag(
  records: MistakeVaultRecord[],
): Array<{ tag: MistakeTag; label: string; items: MistakeVaultRecord[] }> {
  const byTag = new Map<MistakeTag, MistakeVaultRecord[]>();
  for (const t of MISTAKE_TAGS) byTag.set(t.id, []);
  for (const r of records || []) {
    const list = byTag.get(r.mistakeTag) || [];
    list.push(r);
    byTag.set(r.mistakeTag, list);
  }
  return MISTAKE_TAGS.map((t) => ({
    tag: t.id,
    label: t.label,
    items: (byTag.get(t.id) || []).sort(
      (a, b) => Date.parse(b.updatedAt || b.createdAt) - Date.parse(a.updatedAt || a.createdAt),
    ),
  })).filter((g) => g.items.length > 0);
}

export interface DebriefSessionRecord {
  attemptId: string;
  queueQIds: string[];
  completedQIds: string[];
  skippedQIds: string[];
  currentIndex: number;
  updatedAt: string;
}

export const DEBRIEF_SESSION_STORAGE_PREFIX = 'studyhub_debrief_session_v1::';

export function getDebriefSessionStorageKey(attemptId: string): string {
  return `${DEBRIEF_SESSION_STORAGE_PREFIX}${String(attemptId || '').trim()}`;
}

export function normalizeDebriefSession(raw: unknown): DebriefSessionRecord | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const attemptId = String(r.attemptId || '').trim();
  if (!attemptId) return null;
  const uniq = (arr: unknown): string[] => {
    if (!Array.isArray(arr)) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of arr) {
      const s = String(item ?? '').trim();
      if (s && !seen.has(s)) {
        seen.add(s);
        out.push(s);
      }
    }
    return out;
  };
  const queueQIds = uniq(r.queueQIds);
  const completedQIds = uniq(r.completedQIds);
  const skippedQIds = uniq(r.skippedQIds);
  const rawIdx = Number(r.currentIndex);
  const currentIndex = Number.isFinite(rawIdx) ? Math.max(0, Math.floor(rawIdx)) : 0;
  return {
    attemptId,
    queueQIds,
    completedQIds,
    skippedQIds,
    currentIndex: queueQIds.length > 0 ? Math.min(currentIndex, queueQIds.length - 1) : 0,
    updatedAt: typeof r.updatedAt === 'string' && r.updatedAt ? r.updatedAt : new Date().toISOString(),
  };
}

export function loadDebriefSession(attemptId: string): DebriefSessionRecord | null {
  if (!attemptId || typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(getDebriefSessionStorageKey(attemptId));
    if (!raw) return null;
    return normalizeDebriefSession(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function saveDebriefSession(session: DebriefSessionRecord): DebriefSessionRecord {
  const norm = normalizeDebriefSession(session) || session;
  try {
    if (typeof localStorage !== 'undefined' && norm.attemptId) {
      localStorage.setItem(getDebriefSessionStorageKey(norm.attemptId), JSON.stringify(norm));
    }
  } catch {
    // Ignore storage quota errors
  }
  return norm;
}

export function clearDebriefSession(attemptId: string): void {
  if (!attemptId || typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(getDebriefSessionStorageKey(attemptId));
  } catch {
    // Ignore
  }
}

export function getDebriefRemainingCount(
  session: DebriefSessionRecord | null | undefined,
  queueQIds: string[],
): number {
  if (!session || queueQIds.length === 0) return queueQIds.length;
  const completedSet = new Set(session.completedQIds || []);
  return queueQIds.filter((qid) => !completedSet.has(String(qid))).length;
}

export function getNextDebriefCardIndex(
  session: DebriefSessionRecord | null | undefined,
  queueQIds: string[],
): number {
  if (!session || queueQIds.length === 0) return 0;
  const completedSet = new Set(session.completedQIds || []);
  const curId = queueQIds[session.currentIndex];
  if (curId && !completedSet.has(String(curId))) {
    return session.currentIndex;
  }
  const firstUncompleted = queueQIds.findIndex((qid) => !completedSet.has(String(qid)));
  return firstUncompleted >= 0 ? firstUncompleted : 0;
}

export { isRecallEligibleMistakeTag, getMistakeTagLabel };

