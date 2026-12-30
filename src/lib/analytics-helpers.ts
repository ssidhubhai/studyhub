export interface PercentileCurvePoint {
  score: number;
  percentile: number;
  crlRank: number;
}

export interface TestAnalyticsConfig {
  examType?: string;
  shiftLabel?: string;
  totalCandidates?: number;
  percentileCurve?: PercentileCurvePoint[];
}

export interface ShiftRankEstimate {
  examType?: string;
  shiftLabel?: string;
  totalCandidates?: number;
  score: number;
  percentile: number;
  crlRank: number;
  formattedPercentile: string;
  formattedRank: string;
  formattedCandidates?: string;
  position: 'below_min' | 'interpolated' | 'above_max' | 'exact';
  minCurveScore: number;
  maxCurveScore: number;
}

export type QuestionDifficulty = 'easy' | 'medium' | 'hard';

export interface EvaluatedQuestionAnalyticsLike {
  id: string;
  num: number;
  section?: string;
  status: string;
  marks?: number;
  timeSpentSec?: number;
  overtime?: boolean;
  chapter?: string;
  chapterName?: string;
  topic?: string;
  subtopic?: string;
  trapNote?: string;
  difficulty?: string;
  idealTimeSec?: number;
  expectedTimeSec?: number;
  avgTimeSec?: number;
  firstVisitAtSec?: number | null;
  marking?: { correct?: number; incorrect?: number; unattempted?: number };
}

export interface ChapterMatrixRow {
  chapter: string;
  total: number;
  correct: number;
  wrong: number;
  unattempted: number;
  score: number;
  maxScore: number;
  accuracy: number;
  avgTimeSec: number;
  easy: number;
  medium: number;
  hard: number;
}

export interface DifficultyBreakdownRow {
  difficulty: QuestionDifficulty;
  label: string;
  total: number;
  correct: number;
  wrong: number;
  unattempted: number;
  score: number;
  maxScore: number;
  accuracy: number;
  avgTimeSec: number;
}

export interface ChapterDifficultyMatrix {
  hasChapters: boolean;
  hasDifficulty: boolean;
  chapters: ChapterMatrixRow[];
  difficulties: DifficultyBreakdownRow[];
}

export type TimeTrapKind = 'slow_wrong' | 'sunk_unattempted' | 'slow_correct';

export interface TimeTrapItem {
  id: string;
  num: number;
  label: string;
  section: string;
  chapter?: string;
  difficulty?: QuestionDifficulty;
  status: string;
  kind: TimeTrapKind;
  kindLabel: string;
  timeSpentSec: number;
  targetSec: number;
  overBySec: number;
  wastedScore: number;
}

export interface ExtendedReportAnalytics {
  hasAny: boolean;
  shiftRank: ShiftRankEstimate | null;
  matrix: ChapterDifficultyMatrix | null;
  timeTraps: TimeTrapItem[];
  totalTimeTrapsSec: number;
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

function computeAttemptAccuracy(correct: number, wrong: number): number {
  const attempted = correct + wrong;
  if (attempted <= 0) return 0;
  return round1((correct / attempted) * 100);
}

export function normalizeDifficulty(raw: unknown): QuestionDifficulty | undefined {
  if (raw === undefined || raw === null) return undefined;
  const s = String(raw).trim().toLowerCase();
  if (!s) return undefined;
  if (s === 'easy' || s === 'e' || s === 'l1' || s === 'basic') return 'easy';
  if (s === 'medium' || s === 'moderate' || s === 'med' || s === 'm' || s === 'l2') return 'medium';
  if (s === 'hard' || s === 'tough' || s === 'difficult' || s === 'h' || s === 'l3') return 'hard';
  return undefined;
}

export function resolveQuestionChapter(q: EvaluatedQuestionAnalyticsLike | null | undefined): string {
  if (!q || typeof q !== 'object') return '';
  return String(q.chapter ?? q.chapterName ?? q.topic ?? '').trim();
}

export function resolveQuestionIdealTimeSec(q: EvaluatedQuestionAnalyticsLike | null | undefined): number | undefined {
  if (!q || typeof q !== 'object') return undefined;
  const raw = q.idealTimeSec ?? q.expectedTimeSec ?? q.avgTimeSec;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return undefined;
  return Math.round(n);
}

/**
 * Normalizes optional top-level `analytics` metadata on a `studyhub-cbt-v1` test file.
 * Returns `null` when absent or when no usable fields exist.
 */
export function normalizeTestAnalytics(raw: unknown): TestAnalyticsConfig | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;

  const examType = typeof obj.examType === 'string' && obj.examType.trim() ? obj.examType.trim() : undefined;
  const shiftLabel = typeof obj.shiftLabel === 'string' && obj.shiftLabel.trim() ? obj.shiftLabel.trim() : undefined;
  const rawTotal = Number(obj.totalCandidates);
  const totalCandidates = Number.isFinite(rawTotal) && rawTotal > 0 ? Math.round(rawTotal) : undefined;

  let percentileCurve: PercentileCurvePoint[] | undefined;
  if (Array.isArray(obj.percentileCurve)) {
    const cleaned: PercentileCurvePoint[] = [];
    for (const pt of obj.percentileCurve) {
      if (!pt || typeof pt !== 'object' || Array.isArray(pt)) continue;
      const p = pt as Record<string, unknown>;
      const score = Number(p.score);
      const percentile = Number(p.percentile);
      const crlRank = Number(p.crlRank);
      if (!Number.isFinite(score) || !Number.isFinite(percentile) || !Number.isFinite(crlRank)) continue;
      if (percentile < 0 || percentile > 100 || crlRank < 1) continue;
      cleaned.push({
        score: round2(score),
        percentile: round2(percentile),
        crlRank: Math.max(1, Math.round(crlRank)),
      });
    }
    if (cleaned.length > 0) {
      // Deduplicate exact scores keeping the last entry and sort ascending by score
      const byScore = new Map<number, PercentileCurvePoint>();
      for (const pt of cleaned) byScore.set(pt.score, pt);
      percentileCurve = Array.from(byScore.values()).sort((a, b) => a.score - b.score);
    }
  }

  if (!examType && !shiftLabel && !totalCandidates && !percentileCurve) return null;

  return {
    ...(examType ? { examType } : {}),
    ...(shiftLabel ? { shiftLabel } : {}),
    ...(totalCandidates ? { totalCandidates } : {}),
    ...(percentileCurve ? { percentileCurve } : {}),
  };
}

/**
 * Computes estimated Shift Percentile & CRL Rank via linear interpolation
 * against `analytics.percentileCurve`. Returns `null` if no curve is available.
 */
export function interpolateShiftPercentile(
  score: number,
  rawAnalytics: TestAnalyticsConfig | null | undefined,
): ShiftRankEstimate | null {
  const analytics = normalizeTestAnalytics(rawAnalytics);
  if (!analytics || !analytics.percentileCurve || analytics.percentileCurve.length === 0) {
    return null;
  }
  const curve = analytics.percentileCurve;
  const numericScore = Number.isFinite(Number(score)) ? Number(score) : 0;
  const minPt = curve[0];
  const maxPt = curve[curve.length - 1];

  let percentile = minPt.percentile;
  let crlRank = minPt.crlRank;
  let position: ShiftRankEstimate['position'] = 'exact';

  if (curve.length === 1) {
    percentile = minPt.percentile;
    crlRank = minPt.crlRank;
    position = numericScore === minPt.score ? 'exact' : (numericScore < minPt.score ? 'below_min' : 'above_max');
  } else if (numericScore <= minPt.score) {
    percentile = minPt.percentile;
    crlRank = minPt.crlRank;
    position = numericScore === minPt.score ? 'exact' : 'below_min';
  } else if (numericScore >= maxPt.score) {
    percentile = maxPt.percentile;
    crlRank = maxPt.crlRank;
    position = numericScore === maxPt.score ? 'exact' : 'above_max';
  } else {
    for (let i = 0; i < curve.length - 1; i++) {
      const a = curve[i];
      const b = curve[i + 1];
      if (numericScore === a.score) {
        percentile = a.percentile;
        crlRank = a.crlRank;
        position = 'exact';
        break;
      }
      if (numericScore === b.score) {
        percentile = b.percentile;
        crlRank = b.crlRank;
        position = 'exact';
        break;
      }
      if (numericScore > a.score && numericScore < b.score) {
        const span = b.score - a.score;
        const t = span > 0 ? (numericScore - a.score) / span : 0;
        percentile = a.percentile + (b.percentile - a.percentile) * t;
        crlRank = a.crlRank + (b.crlRank - a.crlRank) * t;
        position = 'interpolated';
        break;
      }
    }
  }

  const clampedPercentile = round2(Math.max(0, Math.min(100, percentile)));
  const clampedRank = Math.max(1, Math.round(crlRank));
  const fmt = new Intl.NumberFormat('en-IN');

  return {
    ...(analytics.examType ? { examType: analytics.examType } : {}),
    ...(analytics.shiftLabel ? { shiftLabel: analytics.shiftLabel } : {}),
    ...(analytics.totalCandidates ? { totalCandidates: analytics.totalCandidates } : {}),
    score: round2(numericScore),
    percentile: clampedPercentile,
    crlRank: clampedRank,
    formattedPercentile: `${clampedPercentile.toFixed(2)}%ile`,
    formattedRank: `~${fmt.format(clampedRank)}`,
    ...(analytics.totalCandidates ? { formattedCandidates: fmt.format(analytics.totalCandidates) } : {}),
    position,
    minCurveScore: minPt.score,
    maxCurveScore: maxPt.score,
  };
}

/**
 * Aggregates per-chapter and per-difficulty breakdowns strictly when at least one
 * question supplies optional `chapter`/`chapterName`/`topic` or `difficulty`.
 */
export function computeChapterDifficultyMatrix(
  evaluatedQuestions: EvaluatedQuestionAnalyticsLike[],
): ChapterDifficultyMatrix | null {
  const list = Array.isArray(evaluatedQuestions) ? evaluatedQuestions : [];
  if (list.length === 0) return null;

  let hasChapters = false;
  let hasDifficulty = false;

  const chapterMap = new Map<string, ChapterMatrixRow & { timeSum: number }>();
  const diffMap = new Map<QuestionDifficulty, DifficultyBreakdownRow & { timeSum: number }>();

  const diffLabels: Record<QuestionDifficulty, string> = {
    easy: 'Easy',
    medium: 'Medium',
    hard: 'Hard',
  };

  for (const q of list) {
    if (!q || typeof q !== 'object') continue;
    const chapter = resolveQuestionChapter(q);
    const diff = normalizeDifficulty(q.difficulty);
    const marks = Number.isFinite(Number(q.marks)) ? Number(q.marks) : 0;
    const maxQ = Number.isFinite(Number(q.marking?.correct)) ? Number(q.marking?.correct) : 4;
    const tSec = Math.max(0, Math.round(Number(q.timeSpentSec) || 0));
    const isCorrect = q.status === 'correct';
    const isWrong = q.status === 'wrong';
    const isUnattempted = q.status === 'unattempted';
    const isUnverified = q.status === 'unverified';

    if (chapter) {
      hasChapters = true;
      if (!chapterMap.has(chapter)) {
        chapterMap.set(chapter, {
          chapter,
          total: 0,
          correct: 0,
          wrong: 0,
          unattempted: 0,
          score: 0,
          maxScore: 0,
          accuracy: 0,
          avgTimeSec: 0,
          easy: 0,
          medium: 0,
          hard: 0,
          timeSum: 0,
        });
      }
      const row = chapterMap.get(chapter)!;
      row.total++;
      if (!isUnverified) row.maxScore += maxQ;
      row.score += marks;
      row.timeSum += tSec;
      if (isCorrect) row.correct++;
      else if (isWrong) row.wrong++;
      else if (isUnattempted) row.unattempted++;
      if (diff === 'easy') row.easy++;
      else if (diff === 'medium') row.medium++;
      else if (diff === 'hard') row.hard++;
    }

    if (diff) {
      hasDifficulty = true;
      if (!diffMap.has(diff)) {
        diffMap.set(diff, {
          difficulty: diff,
          label: diffLabels[diff],
          total: 0,
          correct: 0,
          wrong: 0,
          unattempted: 0,
          score: 0,
          maxScore: 0,
          accuracy: 0,
          avgTimeSec: 0,
          timeSum: 0,
        });
      }
      const dRow = diffMap.get(diff)!;
      dRow.total++;
      if (!isUnverified) dRow.maxScore += maxQ;
      dRow.score += marks;
      dRow.timeSum += tSec;
      if (isCorrect) dRow.correct++;
      else if (isWrong) dRow.wrong++;
      else if (isUnattempted) dRow.unattempted++;
    }
  }

  if (!hasChapters && !hasDifficulty) return null;

  const chapters: ChapterMatrixRow[] = Array.from(chapterMap.values())
    .map(({ timeSum, ...row }) => ({
      ...row,
      score: round2(row.score),
      maxScore: round2(row.maxScore),
      accuracy: computeAttemptAccuracy(row.correct, row.wrong),
      avgTimeSec: row.total > 0 ? round1(timeSum / row.total) : 0,
    }))
    .sort((a, b) => a.accuracy - b.accuracy || b.total - a.total || a.chapter.localeCompare(b.chapter));

  const order: QuestionDifficulty[] = ['easy', 'medium', 'hard'];
  const difficulties: DifficultyBreakdownRow[] = order
    .filter((k) => diffMap.has(k))
    .map((k) => {
      const { timeSum, ...row } = diffMap.get(k)!;
      return {
        ...row,
        score: round2(row.score),
        maxScore: round2(row.maxScore),
        accuracy: computeAttemptAccuracy(row.correct, row.wrong),
        avgTimeSec: row.total > 0 ? round1(timeSum / row.total) : 0,
      };
    });

  return { hasChapters, hasDifficulty, chapters, difficulties };
}

/**
 * Identifies Time-Trap questions where disproportionate time hurt performance:
 * - `slow_wrong`: Wrong answer after exceeding target time
 * - `sunk_unattempted`: Unattempted after sinking >= max(45s, 45% of target)
 * - `slow_correct`: Correct answer taking >= 1.5x target time
 */
export function computeTimeTrapDiagnostics(
  evaluatedQuestions: EvaluatedQuestionAnalyticsLike[],
  defaultLimitSec = 120,
): TimeTrapItem[] {
  const list = Array.isArray(evaluatedQuestions) ? evaluatedQuestions : [];
  const fallbackTarget = Number.isFinite(Number(defaultLimitSec)) && Number(defaultLimitSec) > 0
    ? Math.round(Number(defaultLimitSec))
    : 120;

  const traps: TimeTrapItem[] = [];

  for (const q of list) {
    if (!q || typeof q !== 'object') continue;
    const tSec = Math.max(0, Math.round(Number(q.timeSpentSec) || 0));
    if (tSec <= 0) continue;

    const ideal = resolveQuestionIdealTimeSec(q);
    const targetSec = ideal || fallbackTarget;
    const chapter = resolveQuestionChapter(q) || undefined;
    const difficulty = normalizeDifficulty(q.difficulty);
    const marks = Number.isFinite(Number(q.marks)) ? Number(q.marks) : 0;

    let kind: TimeTrapKind | null = null;
    let kindLabel = '';
    let overBySec = 0;

    if (q.status === 'wrong' && (Boolean(q.overtime) || tSec > targetSec)) {
      kind = 'slow_wrong';
      kindLabel = 'Wrong & Overtime';
      overBySec = Math.max(1, tSec - targetSec);
    } else if (q.status === 'unattempted' && tSec >= Math.max(45, Math.round(targetSec * 0.45))) {
      kind = 'sunk_unattempted';
      kindLabel = 'Skipped After Sunk Time';
      overBySec = tSec;
    } else if (q.status === 'correct' && tSec >= Math.round(targetSec * 1.5)) {
      kind = 'slow_correct';
      kindLabel = 'Solved Slowly (1.5×+)';
      overBySec = tSec - targetSec;
    }

    if (!kind) continue;

    traps.push({
      id: String(q.id),
      num: q.num,
      label: `Q${q.num}`,
      section: q.section || '',
      ...(chapter ? { chapter } : {}),
      ...(difficulty ? { difficulty } : {}),
      status: q.status,
      kind,
      kindLabel,
      timeSpentSec: tSec,
      targetSec,
      overBySec,
      wastedScore: marks < 0 ? round2(marks) : 0,
    });
  }

  const priorityRank: Record<TimeTrapKind, number> = {
    slow_wrong: 0,
    sunk_unattempted: 1,
    slow_correct: 2,
  };

  traps.sort((a, b) => {
    if (priorityRank[a.kind] !== priorityRank[b.kind]) {
      return priorityRank[a.kind] - priorityRank[b.kind];
    }
    return b.overBySec - a.overBySec || b.timeSpentSec - a.timeSpentSec;
  });

  return traps;
}

/**
 * Computes all Extended Post-Test Analytics strictly under "If Available, Then Serve".
 */
export function computeExtendedReportAnalytics(
  evaluatedQuestions: EvaluatedQuestionAnalyticsLike[],
  testAnalytics: TestAnalyticsConfig | null | undefined,
  score: number,
  defaultLimitSec = 120,
): ExtendedReportAnalytics {
  const shiftRank = interpolateShiftPercentile(score, testAnalytics);
  const matrix = computeChapterDifficultyMatrix(evaluatedQuestions);
  const timeTraps = computeTimeTrapDiagnostics(evaluatedQuestions, defaultLimitSec);
  const totalTimeTrapsSec = timeTraps.reduce((sum, item) => sum + item.overBySec, 0);
  const hasAny = Boolean(shiftRank || matrix || timeTraps.length > 0);
  return {
    hasAny,
    shiftRank,
    matrix,
    timeTraps,
    totalTimeTrapsSec,
  };
}

/* ==========================================================================
   Full-Mock NTA CBT Mode & 5-Section Forensic Analytics Helpers
   ========================================================================== */

export const DEFAULT_CANDIDATE_BASE = 1538468;

export interface CategoryCutoffs {
  UR: number;
  EWS: number;
  OBC_NCL: number;
  SC: number;
  ST: number;
}

export const DEFAULT_JEE_ADVANCED_CUTOFFS: CategoryCutoffs = {
  UR: 93.41,
  EWS: 82.42,
  OBC_NCL: 80.92,
  SC: 63.92,
  ST: 52.02,
};

export const PERCENTILE_MILESTONES: number[] = [90, 95, 97, 98, 99, 99.5, 99.9];

export interface ShiftMetaConfig {
  date: string;
  shift: string;
  difficultyTag?: string;
  candidateBase: number;
  cutoffs: CategoryCutoffs;
  percentileCurve: Array<[number, number]>; // [marks, percentile], sorted descending by marks
}

export interface MilestoneDelta {
  targetPercentile: number;
  marksNeeded: number;
  mcqsEquivalent: number;
  fewerNegativesHint: number;
  summaryText: string;
  alreadyAtTop: boolean;
}

export interface CategoryCutoffStatus {
  category: keyof CategoryCutoffs;
  label: string;
  cutoffPercentile: number;
  passed: boolean;
  gapPercentile: number;
}

export interface ShiftCalibratedScoreboard {
  date?: string;
  shift?: string;
  difficultyTag?: string;
  candidateBase: number;
  score: number;
  maxScore: number;
  percentile: number;
  formattedPercentile: string;
  crlRank: number;
  formattedRank: string;
  formattedCandidates: string;
  position: 'below_min' | 'interpolated' | 'above_max' | 'exact';
  minCurveScore: number;
  maxCurveScore: number;
  milestone: MilestoneDelta;
  cutoffs: CategoryCutoffs;
  cutoffStatuses: CategoryCutoffStatus[];
}

export interface SubjectSectionMatrixRow {
  subject: string;
  sectionLabel: string;
  sectionKind: 'A' | 'B' | 'All';
  total: number;
  correct: number;
  wrong: number;
  unattempted: number;
  dropped: number;
  score: number;
  maxScore: number;
  accuracy: number;
  totalTimeSec: number;
  avgTimeSec: number;
}

export interface SubjectSectionGroup {
  subject: string;
  totalRow: SubjectSectionMatrixRow;
  subRows: SubjectSectionMatrixRow[];
}

export interface FourQuadrantForensics {
  fastCorrect: number;
  slowCorrect: number;
  fastWrong: number;
  slowWrong: number;
  unattempted: number;
  unattemptedTimeBurnSec: number;
  dropped: number;
}

export interface HourlyStaminaBucket {
  hourIndex: 1 | 2 | 3;
  label: string;
  rangeLabel: string;
  attempts: number;
  correct: number;
  wrong: number;
  accuracy: number;
  netMarks: number;
}

export type AnswerSwitchKind = 'R→W' | 'W→R' | 'W→W' | 'R→R';

export interface AnswerSwitchAudit {
  totalSwitched: number;
  rightToWrong: number;
  wrongToRight: number;
  wrongToWrong: number;
  rightToRight: number;
  netMarkImpact: number;
  byQuestionId: Record<string, AnswerSwitchKind>;
}

export interface ForensicDifficultyRow {
  tier: 'easy' | 'moderate' | 'tough';
  label: string;
  total: number;
  correct: number;
  wrong: number;
  unattempted: number;
  dropped: number;
  accuracy: number;
  score: number;
  maxScore: number;
  avgTimeSec: number;
}

export interface ForensicChapterRow {
  chapter: string;
  subject?: string;
  total: number;
  correct: number;
  wrong: number;
  unattempted: number;
  dropped: number;
  score: number;
  maxScore: number;
  marksLost: number;
  accuracy: number;
  avgTimeSec: number;
}

export interface ForensicDifficultyChapter {
  hasDifficulty: boolean;
  hasChapters: boolean;
  difficulties: ForensicDifficultyRow[];
  unattemptedEasyCount: number;
  wrongEasyCount: number;
  chapters: ForensicChapterRow[];
}

export interface ForensicQuestionLike extends EvaluatedQuestionAnalyticsLike {
  pyqTag?: string;
  userAnswer?: string;
  correctAnswer?: string;
  isDropped?: boolean;
  markedForReview?: boolean;
  visitCount?: number;
  answeredAtElapsedSec?: number | null;
  optionHistory?: Array<{ answer: number | string | null; atSec: number }>;
  switchTag?: AnswerSwitchKind | string | null;
  type?: string;
}

export function isFullMockTest(
  testData: {
    examMode?: unknown;
    shiftMeta?: unknown;
    subject?: string;
    config?: { strictTimer?: boolean };
  } | null | undefined,
): boolean {
  if (!testData || typeof testData !== 'object') return false;
  if (String(testData.examMode || '').trim().toLowerCase() === 'full-mock') return true;
  if (Boolean(testData.shiftMeta)) return true;
  if (String(testData.subject || '').trim().toLowerCase() === 'full mock') return true;
  if (testData.config && testData.config.strictTimer === true) return true;
  return false;
}

export function formatDifficultyLabel(raw: unknown): 'Easy' | 'Moderate' | 'Tough' | '' {
  const norm = normalizeDifficulty(raw);
  if (norm === 'easy') return 'Easy';
  if (norm === 'medium') return 'Moderate';
  if (norm === 'hard') return 'Tough';
  return '';
}

export function normalizeShiftMeta(raw: unknown, fallbackAnalytics?: unknown): ShiftMetaConfig | null {
  let curvePairs: Array<[number, number]> = [];
  let date = '';
  let shift = '';
  let difficultyTag: string | undefined;
  let candidateBase = DEFAULT_CANDIDATE_BASE;
  let cutoffs: CategoryCutoffs = { ...DEFAULT_JEE_ADVANCED_CUTOFFS };

  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const obj = raw as Record<string, unknown>;
    if (typeof obj.date === 'string') date = obj.date.trim();
    if (typeof obj.shift === 'string') shift = obj.shift.trim();
    if (typeof obj.difficultyTag === 'string' && obj.difficultyTag.trim()) {
      difficultyTag = obj.difficultyTag.trim();
    }
    const baseNum = Number(obj.candidateBase);
    if (Number.isFinite(baseNum) && baseNum > 0) candidateBase = Math.round(baseNum);

    if (obj.cutoffs && typeof obj.cutoffs === 'object' && !Array.isArray(obj.cutoffs)) {
      const c = obj.cutoffs as Record<string, unknown>;
      const pick = (k: keyof CategoryCutoffs, alt?: string) => {
        const v = Number(c[k] !== undefined ? c[k] : (alt ? c[alt] : undefined));
        return Number.isFinite(v) && v >= 0 && v <= 100 ? round2(v) : DEFAULT_JEE_ADVANCED_CUTOFFS[k];
      };
      cutoffs = {
        UR: pick('UR'),
        EWS: pick('EWS'),
        OBC_NCL: pick('OBC_NCL', 'OBC-NCL'),
        SC: pick('SC'),
        ST: pick('ST'),
      };
    }

    if (Array.isArray(obj.percentileCurve)) {
      for (const entry of obj.percentileCurve) {
        if (Array.isArray(entry) && entry.length >= 2) {
          const m = Number(entry[0]);
          const p = Number(entry[1]);
          if (Number.isFinite(m) && Number.isFinite(p) && p >= 0 && p <= 100) {
            curvePairs.push([round2(m), round2(p)]);
          }
        } else if (entry && typeof entry === 'object') {
          const e = entry as Record<string, unknown>;
          const m = Number(e.score !== undefined ? e.score : e.marks);
          const p = Number(e.percentile);
          if (Number.isFinite(m) && Number.isFinite(p) && p >= 0 && p <= 100) {
            curvePairs.push([round2(m), round2(p)]);
          }
        }
      }
    }
  }

  // Fallback to legacy analytics.percentileCurve object format
  if (curvePairs.length === 0 && fallbackAnalytics && typeof fallbackAnalytics === 'object' && !Array.isArray(fallbackAnalytics)) {
    const legacy = normalizeTestAnalytics(fallbackAnalytics);
    if (legacy && legacy.percentileCurve && legacy.percentileCurve.length > 0) {
      curvePairs = legacy.percentileCurve.map((pt) => [pt.score, pt.percentile]);
      if (!shift && legacy.shiftLabel) shift = legacy.shiftLabel;
      if (!date && legacy.examType) date = legacy.examType;
      if (legacy.totalCandidates && candidateBase === DEFAULT_CANDIDATE_BASE) {
        candidateBase = legacy.totalCandidates;
      }
    } else {
      const fObj = fallbackAnalytics as Record<string, unknown>;
      if (!shift && typeof fObj.shiftLabel === 'string' && fObj.shiftLabel.trim()) shift = fObj.shiftLabel.trim();
      if (!date && typeof fObj.examType === 'string' && fObj.examType.trim()) date = fObj.examType.trim();
      const rawTotal = Number(fObj.totalCandidates);
      if (Number.isFinite(rawTotal) && rawTotal > 0 && candidateBase === DEFAULT_CANDIDATE_BASE) {
        candidateBase = Math.round(rawTotal);
      }
      if (Array.isArray(fObj.percentileCurve)) {
        for (const entry of fObj.percentileCurve) {
          if (Array.isArray(entry) && entry.length >= 2) {
            const m = Number(entry[0]);
            const p = Number(entry[1]);
            if (Number.isFinite(m) && Number.isFinite(p) && p >= 0 && p <= 100) {
              curvePairs.push([round2(m), round2(p)]);
            }
          } else if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
            const e = entry as Record<string, unknown>;
            const m = Number(e.score !== undefined ? e.score : e.marks);
            const p = Number(e.percentile);
            if (Number.isFinite(m) && Number.isFinite(p) && p >= 0 && p <= 100) {
              curvePairs.push([round2(m), round2(p)]);
            }
          }
        }
      }
    }
  }

  if (curvePairs.length === 0 && !date && !shift && !difficultyTag) return null;

  // Deduplicate by score and sort DESCENDING by marks (NTA shift curves)
  const byScore = new Map<number, [number, number]>();
  for (const pair of curvePairs) {
    byScore.set(pair[0], pair);
  }
  const sortedDesc = Array.from(byScore.values()).sort((a, b) => b[0] - a[0]);

  if (sortedDesc.length === 0) return null;

  return {
    date,
    shift,
    ...(difficultyTag ? { difficultyTag } : {}),
    candidateBase,
    cutoffs,
    percentileCurve: sortedDesc,
  };
}

export function estimateCrlRankFromPercentile(
  percentile: number,
  candidateBase = DEFAULT_CANDIDATE_BASE,
): number {
  const safeBase = Number.isFinite(Number(candidateBase)) && Number(candidateBase) > 0
    ? Number(candidateBase)
    : DEFAULT_CANDIDATE_BASE;
  const safeP = Math.max(0, Math.min(100, Number(percentile) || 0));
  return Math.max(1, Math.round(((100 - safeP) / 100) * safeBase));
}

function findMarksForPercentile(curveDesc: Array<[number, number]>, targetPct: number): number | null {
  if (!curveDesc.length) return null;
  const maxPt = curveDesc[0];
  const minPt = curveDesc[curveDesc.length - 1];
  if (targetPct > maxPt[1]) return null;
  if (targetPct <= minPt[1]) return minPt[0];
  // curveDesc is sorted descending by marks (and normally descending by percentile)
  for (let i = 0; i < curveDesc.length - 1; i++) {
    const hi = curveDesc[i];
    const lo = curveDesc[i + 1];
    if (targetPct <= hi[1] && targetPct >= lo[1]) {
      const span = hi[1] - lo[1];
      if (span <= 0) return hi[0];
      const t = (targetPct - lo[1]) / span;
      return lo[0] + (hi[0] - lo[0]) * t;
    }
  }
  return null;
}

export function interpolateShiftMetaPercentile(
  score: number,
  maxScore: number,
  rawShiftMeta: ShiftMetaConfig | Record<string, unknown> | null | undefined,
  fallbackAnalytics?: unknown,
): ShiftCalibratedScoreboard | null {
  const meta = normalizeShiftMeta(rawShiftMeta, fallbackAnalytics);
  if (!meta || meta.percentileCurve.length === 0) return null;

  const curveDesc = meta.percentileCurve;
  const numericScore = Number.isFinite(Number(score)) ? Number(score) : 0;
  const maxPt = curveDesc[0]; // highest marks
  const minPt = curveDesc[curveDesc.length - 1]; // lowest marks

  let percentile = minPt[1];
  let position: ShiftCalibratedScoreboard['position'] = 'exact';

  if (curveDesc.length === 1) {
    percentile = maxPt[1];
    position = numericScore === maxPt[0] ? 'exact' : (numericScore > maxPt[0] ? 'above_max' : 'below_min');
  } else if (numericScore >= maxPt[0]) {
    percentile = maxPt[1];
    position = numericScore === maxPt[0] ? 'exact' : 'above_max';
  } else if (numericScore <= minPt[0]) {
    percentile = minPt[1];
    position = numericScore === minPt[0] ? 'exact' : 'below_min';
  } else {
    for (let i = 0; i < curveDesc.length - 1; i++) {
      const hi = curveDesc[i];
      const lo = curveDesc[i + 1];
      if (numericScore === hi[0]) {
        percentile = hi[1];
        position = 'exact';
        break;
      }
      if (numericScore === lo[0]) {
        percentile = lo[1];
        position = 'exact';
        break;
      }
      if (numericScore < hi[0] && numericScore > lo[0]) {
        const span = hi[0] - lo[0];
        const t = span > 0 ? (numericScore - lo[0]) / span : 0;
        percentile = lo[1] + (hi[1] - lo[1]) * t;
        position = 'interpolated';
        break;
      }
    }
  }

  const clampedPct = round2(Math.max(0, Math.min(100, percentile)));
  const crlRank = estimateCrlRankFromPercentile(clampedPct, meta.candidateBase);
  const fmt = new Intl.NumberFormat('en-IN');

  // Next Milestone Delta
  let milestone: MilestoneDelta = {
    targetPercentile: 99.9,
    marksNeeded: 0,
    mcqsEquivalent: 0,
    fewerNegativesHint: 0,
    summaryText: 'Top benchmark bracket reached (99.9%+ile)',
    alreadyAtTop: true,
  };
  const nextBracket = PERCENTILE_MILESTONES.find((m) => m > clampedPct);
  if (nextBracket !== undefined) {
    const reqMarks = findMarksForPercentile(curveDesc, nextBracket);
    if (reqMarks !== null && reqMarks > numericScore) {
      const marksNeeded = Math.max(1, Math.ceil(reqMarks - numericScore));
      const mcqsEquivalent = Math.floor(marksNeeded / 4);
      const rem = marksNeeded % 4;
      const parts: string[] = [];
      if (mcqsEquivalent > 0) parts.push(`${mcqsEquivalent} MCQ${mcqsEquivalent === 1 ? '' : 's'}`);
      if (rem > 0) parts.push(`${rem} fewer negative${rem === 1 ? '' : 's'}`);
      const breakdownStr = parts.length > 0 ? ` (${parts.join(' + ')})` : '';
      milestone = {
        targetPercentile: nextBracket,
        marksNeeded,
        mcqsEquivalent,
        fewerNegativesHint: rem,
        summaryText: `+${marksNeeded} marks${breakdownStr} to cross ${nextBracket.toFixed(1)}%ile`,
        alreadyAtTop: false,
      };
    } else if (reqMarks === null) {
      milestone = {
        targetPercentile: nextBracket,
        marksNeeded: Math.max(0, Math.ceil(maxPt[0] - numericScore)),
        mcqsEquivalent: 0,
        fewerNegativesHint: 0,
        summaryText: `Above top curve data point (${maxPt[0]} marks → ${maxPt[1].toFixed(2)}%ile)`,
        alreadyAtTop: false,
      };
    }
  }

  const catLabels: Array<[keyof CategoryCutoffs, string]> = [
    ['UR', 'UR'],
    ['EWS', 'EWS'],
    ['OBC_NCL', 'OBC-NCL'],
    ['SC', 'SC'],
    ['ST', 'ST'],
  ];
  const cutoffStatuses: CategoryCutoffStatus[] = catLabels.map(([category, label]) => {
    const cutoffPercentile = meta.cutoffs[category];
    const gap = round2(clampedPct - cutoffPercentile);
    return {
      category,
      label,
      cutoffPercentile,
      passed: clampedPct >= cutoffPercentile,
      gapPercentile: gap,
    };
  });

  return {
    ...(meta.date ? { date: meta.date } : {}),
    ...(meta.shift ? { shift: meta.shift } : {}),
    ...(meta.difficultyTag ? { difficultyTag: meta.difficultyTag } : {}),
    candidateBase: meta.candidateBase,
    score: round2(numericScore),
    maxScore: round2(maxScore),
    percentile: clampedPct,
    formattedPercentile: `${clampedPct.toFixed(2)}%ile`,
    crlRank,
    formattedRank: `~${fmt.format(crlRank)}`,
    formattedCandidates: fmt.format(meta.candidateBase),
    position,
    minCurveScore: minPt[0],
    maxCurveScore: maxPt[0],
    milestone,
    cutoffs: meta.cutoffs,
    cutoffStatuses,
  };
}

function inferSubjectBucket(sectionName: string | undefined): string {
  const s = String(sectionName || '').toLowerCase();
  if (/phys|electro|magnet|optic|kinemat|thermo|gravitat|mechanics|modern/.test(s)) return 'Physics';
  if (/chem|organic|inorganic|mole|bond|equilibrium|kinetics|acid|periodic/.test(s)) return 'Chemistry';
  if (/math|calcul|integr|algebra|vector|matrix|trigo|probab|conic|coord/.test(s)) return 'Mathematics';
  return String(sectionName || 'General').trim() || 'General';
}

export function computeSubjectSectionMatrix(
  evaluatedQuestions: ForensicQuestionLike[],
): SubjectSectionGroup[] {
  const list = Array.isArray(evaluatedQuestions) ? evaluatedQuestions : [];
  if (list.length === 0) return [];

  const subjectOrder = ['Physics', 'Chemistry', 'Mathematics'];
  const groups = new Map<string, { all: ForensicQuestionLike[]; secA: ForensicQuestionLike[]; secB: ForensicQuestionLike[] }>();

  for (const q of list) {
    const subj = inferSubjectBucket(q.section);
    if (!groups.has(subj)) groups.set(subj, { all: [], secA: [], secB: [] });
    const g = groups.get(subj)!;
    g.all.push(q);
    if (String(q.type || '').toLowerCase() === 'numerical') g.secB.push(q);
    else g.secA.push(q);
  }

  const summarize = (subject: string, sectionLabel: string, sectionKind: 'A' | 'B' | 'All', qs: ForensicQuestionLike[]): SubjectSectionMatrixRow => {
    let correct = 0;
    let wrong = 0;
    let unattempted = 0;
    let dropped = 0;
    let score = 0;
    let maxScore = 0;
    let totalTimeSec = 0;
    for (const q of qs) {
      const m = Number.isFinite(Number(q.marks)) ? Number(q.marks) : 0;
      const maxQ = Number.isFinite(Number(q.marking?.correct)) ? Number(q.marking?.correct) : 4;
      score += m;
      totalTimeSec += Math.max(0, Math.round(Number(q.timeSpentSec) || 0));
      if (q.status === 'dropped' || q.isDropped) {
        dropped++;
        maxScore += maxQ;
      } else if (q.status === 'correct') {
        correct++;
        maxScore += maxQ;
      } else if (q.status === 'wrong') {
        wrong++;
        maxScore += maxQ;
      } else if (q.status !== 'unverified') {
        unattempted++;
        maxScore += maxQ;
      }
    }
    return {
      subject,
      sectionLabel,
      sectionKind,
      total: qs.length,
      correct,
      wrong,
      unattempted,
      dropped,
      score: round2(score),
      maxScore: round2(maxScore),
      accuracy: computeAttemptAccuracy(correct, wrong),
      totalTimeSec,
      avgTimeSec: qs.length > 0 ? round1(totalTimeSec / qs.length) : 0,
    };
  };

  const orderedSubjects = Array.from(groups.keys()).sort((a, b) => {
    const ia = subjectOrder.indexOf(a);
    const ib = subjectOrder.indexOf(b);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.localeCompare(b);
  });

  return orderedSubjects.map((subj) => {
    const g = groups.get(subj)!;
    const subRows: SubjectSectionMatrixRow[] = [];
    if (g.secA.length > 0 && g.secB.length > 0) {
      subRows.push(summarize(subj, 'Section A (MCQ)', 'A', g.secA));
      subRows.push(summarize(subj, 'Section B (Numerical)', 'B', g.secB));
    }
    return {
      subject: subj,
      totalRow: summarize(subj, 'Total', 'All', g.all),
      subRows,
    };
  });
}

export function computeFourQuadrantForensics(
  evaluatedQuestions: ForensicQuestionLike[],
  defaultLimitSec = 120,
): FourQuadrantForensics {
  const fallback = Number.isFinite(Number(defaultLimitSec)) && Number(defaultLimitSec) > 0 ? Number(defaultLimitSec) : 120;
  let fastCorrect = 0;
  let slowCorrect = 0;
  let fastWrong = 0;
  let slowWrong = 0;
  let unattempted = 0;
  let unattemptedTimeBurnSec = 0;
  let dropped = 0;

  for (const q of evaluatedQuestions || []) {
    const tSec = Math.max(0, Math.round(Number(q.timeSpentSec) || 0));
    const ideal = resolveQuestionIdealTimeSec(q) || fallback;
    const isSlow = tSec > ideal;
    if (q.status === 'dropped' || q.isDropped) {
      dropped++;
    } else if (q.status === 'correct') {
      if (isSlow) slowCorrect++;
      else fastCorrect++;
    } else if (q.status === 'wrong') {
      if (isSlow) slowWrong++;
      else fastWrong++;
    } else if (q.status === 'unattempted') {
      unattempted++;
      unattemptedTimeBurnSec += tSec;
    }
  }

  return {
    fastCorrect,
    slowCorrect,
    fastWrong,
    slowWrong,
    unattempted,
    unattemptedTimeBurnSec,
    dropped,
  };
}

export function computeHourlyStaminaSplit(
  evaluatedQuestions: ForensicQuestionLike[],
): HourlyStaminaBucket[] | null {
  const withTimestamp = (evaluatedQuestions || []).filter(
    (q) => q.answeredAtElapsedSec !== undefined && q.answeredAtElapsedSec !== null && Number.isFinite(Number(q.answeredAtElapsedSec)),
  );
  if (withTimestamp.length === 0) return null;

  const buckets: HourlyStaminaBucket[] = [
    { hourIndex: 1, label: 'Hour 1', rangeLabel: '0–60 min', attempts: 0, correct: 0, wrong: 0, accuracy: 0, netMarks: 0 },
    { hourIndex: 2, label: 'Hour 2', rangeLabel: '60–120 min', attempts: 0, correct: 0, wrong: 0, accuracy: 0, netMarks: 0 },
    { hourIndex: 3, label: 'Hour 3', rangeLabel: '120–180 min', attempts: 0, correct: 0, wrong: 0, accuracy: 0, netMarks: 0 },
  ];

  for (const q of withTimestamp) {
    if (q.status !== 'correct' && q.status !== 'wrong') continue;
    const sec = Math.max(0, Number(q.answeredAtElapsedSec));
    const idx = sec < 3600 ? 0 : (sec < 7200 ? 1 : 2);
    const b = buckets[idx];
    b.attempts++;
    if (q.status === 'correct') b.correct++;
    else if (q.status === 'wrong') b.wrong++;
    b.netMarks += Number.isFinite(Number(q.marks)) ? Number(q.marks) : 0;
  }

  return buckets.map((b) => ({
    ...b,
    netMarks: round2(b.netMarks),
    accuracy: computeAttemptAccuracy(b.correct, b.wrong),
  }));
}

export function computeAnswerSwitchAudit(
  evaluatedQuestions: ForensicQuestionLike[],
  isAnswerCorrectFn?: (q: ForensicQuestionLike, answer: string) => boolean,
): AnswerSwitchAudit {
  let rightToWrong = 0;
  let wrongToRight = 0;
  let wrongToWrong = 0;
  let rightToRight = 0;
  let netMarkImpact = 0;
  const byQuestionId: Record<string, AnswerSwitchKind> = {};

  for (const q of evaluatedQuestions || []) {
    const hist = Array.isArray(q.optionHistory)
      ? q.optionHistory.filter((h) => h && h.answer !== null && h.answer !== undefined && String(h.answer).trim() !== '')
      : [];
    if (hist.length < 2) continue;
    const firstAns = String(hist[0].answer).trim();
    const lastAns = String(hist[hist.length - 1].answer).trim();
    if (firstAns.toLowerCase() === lastAns.toLowerCase()) continue;
    if (q.status === 'dropped' || q.isDropped || q.status === 'unverified') continue;

    const checker = isAnswerCorrectFn || ((item, ans) => String(item.correctAnswer || '').trim().toLowerCase() === ans.toLowerCase());
    const firstRight = Boolean(checker(q, firstAns));
    const lastRight = q.status === 'correct' ? true : (q.status === 'wrong' ? false : Boolean(checker(q, lastAns)));

    const pos = Number.isFinite(Number(q.marking?.correct)) ? Number(q.marking?.correct) : 4;
    const neg = Number.isFinite(Number(q.marking?.incorrect)) ? Number(q.marking?.incorrect) : -1;

    if (firstRight && !lastRight) {
      rightToWrong++;
      netMarkImpact += (neg - pos); // typically -5
      byQuestionId[String(q.id)] = 'R→W';
    } else if (!firstRight && lastRight) {
      wrongToRight++;
      netMarkImpact += (pos - neg); // typically +5
      byQuestionId[String(q.id)] = 'W→R';
    } else if (!firstRight && !lastRight) {
      wrongToWrong++;
      byQuestionId[String(q.id)] = 'W→W';
    } else {
      rightToRight++;
      byQuestionId[String(q.id)] = 'R→R';
    }
  }

  return {
    totalSwitched: rightToWrong + wrongToRight + wrongToWrong + rightToRight,
    rightToWrong,
    wrongToRight,
    wrongToWrong,
    rightToRight,
    netMarkImpact: round2(netMarkImpact),
    byQuestionId,
  };
}

export function computeForensicDifficultyChapter(
  evaluatedQuestions: ForensicQuestionLike[],
): ForensicDifficultyChapter | null {
  const list = Array.isArray(evaluatedQuestions) ? evaluatedQuestions : [];
  if (list.length === 0) return null;

  let hasDifficulty = false;
  let hasChapters = false;
  let unattemptedEasyCount = 0;
  let wrongEasyCount = 0;

  const diffMap = new Map<'easy' | 'moderate' | 'tough', ForensicDifficultyRow & { timeSum: number }>();
  const chMap = new Map<string, ForensicChapterRow & { timeSum: number }>();

  const labelMap = { easy: 'Easy', moderate: 'Moderate', tough: 'Tough' } as const;

  for (const q of list) {
    const norm = normalizeDifficulty(q.difficulty);
    const tier: 'easy' | 'moderate' | 'tough' | null =
      norm === 'easy' ? 'easy' : (norm === 'medium' ? 'moderate' : (norm === 'hard' ? 'tough' : null));
    const chapter = resolveQuestionChapter(q);
    const m = Number.isFinite(Number(q.marks)) ? Number(q.marks) : 0;
    const maxQ = Number.isFinite(Number(q.marking?.correct)) ? Number(q.marking?.correct) : 4;
    const tSec = Math.max(0, Math.round(Number(q.timeSpentSec) || 0));
    const isDropped = q.status === 'dropped' || Boolean(q.isDropped);

    if (tier) {
      hasDifficulty = true;
      if (tier === 'easy' && q.status === 'unattempted') unattemptedEasyCount++;
      if (tier === 'easy' && q.status === 'wrong') wrongEasyCount++;
      if (!diffMap.has(tier)) {
        diffMap.set(tier, {
          tier,
          label: labelMap[tier],
          total: 0,
          correct: 0,
          wrong: 0,
          unattempted: 0,
          dropped: 0,
          accuracy: 0,
          score: 0,
          maxScore: 0,
          avgTimeSec: 0,
          timeSum: 0,
        });
      }
      const d = diffMap.get(tier)!;
      d.total++;
      d.score += m;
      if (q.status !== 'unverified') d.maxScore += maxQ;
      d.timeSum += tSec;
      if (isDropped) d.dropped++;
      else if (q.status === 'correct') d.correct++;
      else if (q.status === 'wrong') d.wrong++;
      else if (q.status === 'unattempted') d.unattempted++;
    }

    if (chapter) {
      hasChapters = true;
      if (!chMap.has(chapter)) {
        chMap.set(chapter, {
          chapter,
          subject: inferSubjectBucket(q.section),
          total: 0,
          correct: 0,
          wrong: 0,
          unattempted: 0,
          dropped: 0,
          score: 0,
          maxScore: 0,
          marksLost: 0,
          accuracy: 0,
          avgTimeSec: 0,
          timeSum: 0,
        });
      }
      const c = chMap.get(chapter)!;
      c.total++;
      c.score += m;
      if (q.status !== 'unverified') c.maxScore += maxQ;
      c.timeSum += tSec;
      if (isDropped) c.dropped++;
      else if (q.status === 'correct') c.correct++;
      else if (q.status === 'wrong') c.wrong++;
      else if (q.status === 'unattempted') c.unattempted++;
    }
  }

  if (!hasDifficulty && !hasChapters) return null;

  const difficulties: ForensicDifficultyRow[] = (['easy', 'moderate', 'tough'] as const)
    .filter((k) => diffMap.has(k))
    .map((k) => {
      const { timeSum, ...row } = diffMap.get(k)!;
      return {
        ...row,
        score: round2(row.score),
        maxScore: round2(row.maxScore),
        accuracy: computeAttemptAccuracy(row.correct, row.wrong),
        avgTimeSec: row.total > 0 ? round1(timeSum / row.total) : 0,
      };
    });

  const chapters: ForensicChapterRow[] = Array.from(chMap.values())
    .map(({ timeSum, ...row }) => {
      const score = round2(row.score);
      const maxScore = round2(row.maxScore);
      return {
        ...row,
        score,
        maxScore,
        marksLost: round2(Math.max(0, maxScore - score)),
        accuracy: computeAttemptAccuracy(row.correct, row.wrong),
        avgTimeSec: row.total > 0 ? round1(timeSum / row.total) : 0,
      };
    })
    .sort((a, b) => b.marksLost - a.marksLost || a.accuracy - b.accuracy || a.chapter.localeCompare(b.chapter));

  return {
    hasDifficulty,
    hasChapters,
    difficulties,
    unattemptedEasyCount,
    wrongEasyCount,
    chapters,
  };
}

export function buildMistakeLogMarkdown(
  meta: { title: string; date?: string; score?: number; maxScore?: number; percentile?: string; crlRank?: string },
  evaluatedQuestions: ForensicQuestionLike[],
  defaultLimitSec = 120,
): string {
  const fallback = Number.isFinite(Number(defaultLimitSec)) && Number(defaultLimitSec) > 0 ? Number(defaultLimitSec) : 120;
  const flagged = (evaluatedQuestions || []).filter((q) => {
    const tSec = Math.max(0, Number(q.timeSpentSec) || 0);
    const ideal = resolveQuestionIdealTimeSec(q) || fallback;
    return q.status === 'wrong' || (tSec > ideal * 1.5);
  });

  const lines: string[] = [
    `# Mistake & Overtime Revision Log — ${meta.title}`,
    '',
    `- **Date:** ${meta.date || new Date().toISOString().slice(0, 10)}`,
    ...(meta.score !== undefined && meta.maxScore !== undefined ? [`- **Score:** ${meta.score} / ${meta.maxScore}`] : []),
    ...(meta.percentile ? [`- **Estimated Percentile:** ${meta.percentile}`] : []),
    ...(meta.crlRank ? [`- **Estimated CRL Rank:** ${meta.crlRank}`] : []),
    `- **Flagged Questions:** ${flagged.length} (Wrong + Overtime >1.5× ideal)`,
    '',
    '| Q# | Subject / Section | Chapter | Difficulty | Status | Your Time vs Ideal | Switch | Marks | Key Takeaway |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
  ];

  for (const q of flagged) {
    const tSec = Math.max(0, Math.round(Number(q.timeSpentSec) || 0));
    const ideal = resolveQuestionIdealTimeSec(q) || fallback;
    const ch = resolveQuestionChapter(q) || '—';
    const diff = formatDifficultyLabel(q.difficulty) || '—';
    const sw = q.switchTag || '—';
    const marks = q.marks !== undefined ? (q.marks > 0 ? `+${q.marks}` : String(q.marks)) : '0';
    const statusLabel = q.status === 'wrong' ? 'Wrong' : (q.status === 'correct' ? 'Correct (Slow)' : (q.status === 'unattempted' ? 'Skipped (Slow)' : q.status));
    lines.push(`| Q${q.num} | ${q.section || '—'} | ${ch} | ${diff} | ${statusLabel} | ${tSec}s / ${ideal}s | ${sw} | ${marks} |  |`);
  }

  if (flagged.length === 0) {
    lines.push('| — | — | — | — | No Wrong or Overtime (>1.5×) questions! | — | — | — |  |');
  }

  return lines.join('\n') + '\n';
}

/* ==========================================================================
   Post-Test Performance Report Overhaul: Pure Analytics & Forensics Engines
   ========================================================================== */

export type NegativeMarkCategory = 'wild_guess' | 'execution_slip' | 'ego_trap';

export interface RecoverableMarksBreakdown {
  total: number;
  wrongEasyModMarks: number;
  wrongEasyModCount: number;
  unattemptedEasyMarks: number;
  unattemptedEasyCount: number;
  hasDifficultyData: boolean;
}

export interface NegativeMarkItem {
  id: string;
  num: number;
  section: string;
  chapter?: string;
  subtopic?: string;
  difficulty?: QuestionDifficulty;
  timeSpentSec: number;
  idealTimeSec: number;
  marks: number;
  category: NegativeMarkCategory;
}

export interface NegativeMarkBucket {
  category: NegativeMarkCategory;
  label: string;
  ruleLabel: string;
  count: number;
  marksLost: number;
  swingMarks: number;
  questions: NegativeMarkItem[];
}

export interface NegativeMarkClassifierResult {
  totalWrong: number;
  totalNegativeMarksLost: number;
  wildGuesses: NegativeMarkBucket;
  executionSlips: NegativeMarkBucket;
  egoTraps: NegativeMarkBucket;
  byQuestionId: Record<string, NegativeMarkCategory>;
}

export interface WhatIfToggles {
  fixSillyPct: number; // 0..100
  dropWildGuesses: boolean;
  captureUnattemptedEasyPct: number; // 0..100
}

export interface WhatIfSimulationResult {
  baseScore: number;
  projectedScore: number;
  maxScore: number;
  scoreDelta: number;
  sillyRecoveredMarks: number;
  sillyEligibleCount: number;
  wildGuessRecoveredMarks: number;
  wildGuessEligibleCount: number;
  unattemptedEasyRecoveredMarks: number;
  unattemptedEasyEligibleCount: number;
  baseScoreboard: ShiftCalibratedScoreboard | null;
  projectedScoreboard: ShiftCalibratedScoreboard | null;
  percentileDelta: number | null;
  crlRanksRecovered: number | null;
  deltaSummary: string;
}

export interface PrescriptionMove {
  id: 'fastest_15' | 'bleed_cause' | 'bleeder_topic';
  label: string;
  headline: string;
  detail: string;
  metricBadge: string;
  actionFilter?: string;
}

export interface SubjectDifficultyCell {
  subject: string;
  tier: 'easy' | 'moderate' | 'tough';
  total: number;
  correct: number;
  wrong: number;
  unattempted: number;
  accuracy: number;
  netMarks: number;
}

export interface SubjectDifficultyHeatmap {
  hasAny: boolean;
  subjects: string[];
  tiers: Array<{ tier: 'easy' | 'moderate' | 'tough'; label: string }>;
  rows: Array<{ subject: string; cells: Record<'easy' | 'moderate' | 'tough', SubjectDifficultyCell> }>;
}

export type ChapterActionBucketId = 'bleeders' | 'unclaimed_gold' | 'time_sinks' | 'strongholds';

export interface SubtopicActionRow {
  subtopic: string;
  total: number;
  correct: number;
  wrong: number;
  unattempted: number;
  score: number;
  maxScore: number;
  accuracy: number;
  avgTimeSec: number;
  unattemptedEasyMod: number;
}

export interface ChapterActionRow {
  chapter: string;
  subject: string;
  total: number;
  correct: number;
  wrong: number;
  unattempted: number;
  score: number;
  maxScore: number;
  marksLost: number;
  accuracy: number;
  avgTimeSec: number;
  avgIdealTimeSec: number;
  unattemptedEasyMod: number;
  buckets: ChapterActionBucketId[];
  hasSubtopics: boolean;
  subtopics: SubtopicActionRow[];
}

export interface ChapterActionBucketsResult {
  hasChapters: boolean;
  hasSubtopics: boolean;
  bleeders: ChapterActionRow[];
  unclaimedGold: ChapterActionRow[];
  timeSinks: ChapterActionRow[];
  strongholds: ChapterActionRow[];
  allChapters: ChapterActionRow[];
}

export interface QuestionSelectionIQResult {
  score: number; // 0..100
  label: 'Elite Selector' | 'Disciplined' | 'Developing' | 'Needs Triage';
  summary: string;
  hasDifficultyData: boolean;
  easyCaptureRate: number;
  toughTrapShare: number;
  orderBonus: number | null;
}

export interface RoundStrategyReplayResult {
  hasVisitData: boolean;
  hasFirstVisitTimestamps: boolean;
  totalVisited: number;
  revisitedCount: number;
  multiVisitPct: number;
  subjectOrder: string[];
  subjectSwitches: number;
  strategyType: 'Two-Round Sweep' | 'Linear Deep-Dive' | 'Mixed Switching';
  summary: string;
}

export interface TiltStreak {
  index: number;
  startSec: number;
  endSec: number;
  length: number;
  marksLost: number;
  swingLost: number;
  questions: Array<{
    id: string;
    num: number;
    section: string;
    chapter?: string;
    answeredAtElapsedSec: number;
    marks: number;
    timeSpentSec: number;
  }>;
}

export interface TiltDominoResult {
  hasTimestamps: boolean;
  streaks: TiltStreak[];
  totalTiltQuestions: number;
  totalTiltMarksLost: number;
  tiltQuestionIds: string[];
}

export interface TimelineBlock {
  subject: string;
  startSec: number;
  endSec: number;
  durationSec: number;
  questionCount: number;
  wrongCount: number;
}

export interface TimelineWrongMarker {
  id: string;
  num: number;
  atSec: number;
  subject: string;
  marks: number;
}

export interface SunkCostQuestion {
  id: string;
  num: number;
  section: string;
  subject: string;
  chapter?: string;
  subtopic?: string;
  difficulty?: QuestionDifficulty;
  status: string;
  marks: number;
  timeSpentSec: number;
  idealTimeSec: number;
}

export interface AttemptTimelineResult {
  hasTimelineData: boolean;
  totalDurationSec: number;
  blocks: TimelineBlock[];
  wrongMarkers: TimelineWrongMarker[];
  topSunkCost: SunkCostQuestion[];
}

export function resolveQuestionSubtopic(q: EvaluatedQuestionAnalyticsLike | null | undefined): string {
  if (!q || typeof q !== 'object') return '';
  return String(q.subtopic ?? '').trim();
}

export function computeNetNegatives(evaluatedQuestions: EvaluatedQuestionAnalyticsLike[]): number {
  let neg = 0;
  for (const q of evaluatedQuestions || []) {
    if (!q || q.status !== 'wrong') continue;
    const m = Number(q.marks);
    if (Number.isFinite(m) && m < 0) neg += m;
  }
  return round2(neg);
}

export function computeRecoverableMarks(
  evaluatedQuestions: EvaluatedQuestionAnalyticsLike[],
): RecoverableMarksBreakdown {
  let hasDifficultyData = false;
  let wrongEasyModMarks = 0;
  let wrongEasyModCount = 0;
  let unattemptedEasyMarks = 0;
  let unattemptedEasyCount = 0;

  for (const q of evaluatedQuestions || []) {
    if (!q || typeof q !== 'object') continue;
    const diff = normalizeDifficulty(q.difficulty);
    if (!diff) continue;
    hasDifficultyData = true;
    const pos = Number.isFinite(Number(q.marking?.correct)) ? Number(q.marking?.correct) : 4;
    const neg = Number.isFinite(Number(q.marks)) && Number(q.marks) < 0
      ? Number(q.marks)
      : (Number.isFinite(Number(q.marking?.incorrect)) ? Number(q.marking?.incorrect) : -1);

    if (q.status === 'wrong' && (diff === 'easy' || diff === 'medium')) {
      wrongEasyModCount++;
      wrongEasyModMarks += Math.max(0, pos - neg);
    } else if (q.status === 'unattempted' && diff === 'easy') {
      unattemptedEasyCount++;
      unattemptedEasyMarks += Math.max(0, pos);
    }
  }

  return {
    total: round2(wrongEasyModMarks + unattemptedEasyMarks),
    wrongEasyModMarks: round2(wrongEasyModMarks),
    wrongEasyModCount,
    unattemptedEasyMarks: round2(unattemptedEasyMarks),
    unattemptedEasyCount,
    hasDifficultyData,
  };
}

export function computeNegativeMarkClassifier(
  evaluatedQuestions: ForensicQuestionLike[],
  defaultLimitSec = 120,
): NegativeMarkClassifierResult {
  const fallback = Number.isFinite(Number(defaultLimitSec)) && Number(defaultLimitSec) > 0
    ? Number(defaultLimitSec)
    : 120;

  const wild: NegativeMarkItem[] = [];
  const slips: NegativeMarkItem[] = [];
  const ego: NegativeMarkItem[] = [];
  const byQuestionId: Record<string, NegativeMarkCategory> = {};
  let totalNegativeMarksLost = 0;

  for (const q of evaluatedQuestions || []) {
    if (!q || q.status !== 'wrong') continue;
    const tSec = Math.max(0, Math.round(Number(q.timeSpentSec) || 0));
    const ideal = resolveQuestionIdealTimeSec(q) || fallback;
    const egoThreshold = ideal * 1.5;
    const marks = Number.isFinite(Number(q.marks)) ? Number(q.marks) : -1;
    if (marks < 0) totalNegativeMarksLost += Math.abs(marks);

    let category: NegativeMarkCategory = 'execution_slip';
    if (tSec < 25) {
      category = 'wild_guess';
    } else if (tSec > egoThreshold) {
      category = 'ego_trap';
    }

    const item: NegativeMarkItem = {
      id: String(q.id),
      num: Number(q.num) || 0,
      section: q.section || '',
      ...(resolveQuestionChapter(q) ? { chapter: resolveQuestionChapter(q) } : {}),
      ...(resolveQuestionSubtopic(q) ? { subtopic: resolveQuestionSubtopic(q) } : {}),
      ...(normalizeDifficulty(q.difficulty) ? { difficulty: normalizeDifficulty(q.difficulty) } : {}),
      timeSpentSec: tSec,
      idealTimeSec: ideal,
      marks: round2(marks),
      category,
    };

    byQuestionId[item.id] = category;
    if (category === 'wild_guess') wild.push(item);
    else if (category === 'ego_trap') ego.push(item);
    else slips.push(item);
  }

  const summarizeBucket = (
    category: NegativeMarkCategory,
    label: string,
    ruleLabel: string,
    items: NegativeMarkItem[],
  ): NegativeMarkBucket => {
    const marksLost = round2(items.reduce((sum, it) => sum + Math.max(0, -it.marks), 0));
    const swingMarks = round2(items.reduce((sum, it) => sum + (4 + Math.max(0, -it.marks)), 0));
    return {
      category,
      label,
      ruleLabel,
      count: items.length,
      marksLost,
      swingMarks,
      questions: items.sort((a, b) => b.timeSpentSec - a.timeSpentSec),
    };
  };

  return {
    totalWrong: wild.length + slips.length + ego.length,
    totalNegativeMarksLost: round2(totalNegativeMarksLost),
    wildGuesses: summarizeBucket('wild_guess', 'Wild Guesses', '< 25s wrong', wild),
    executionSlips: summarizeBucket('execution_slip', 'Execution Slips', '25s – 1.5× ideal', slips),
    egoTraps: summarizeBucket('ego_trap', 'Ego Traps', '> 1.5× ideal wrong', ego),
    byQuestionId,
  };
}

export function computeWhatIfSimulation(params: {
  baseScore: number;
  maxScore: number;
  questions: ForensicQuestionLike[];
  shiftMeta?: ShiftMetaConfig | Record<string, unknown> | null;
  fallbackAnalytics?: unknown;
  defaultLimitSec?: number;
  mistakeTagByQuestionId?: Record<string, string>;
  toggles: WhatIfToggles;
}): WhatIfSimulationResult {
  const {
    baseScore,
    maxScore,
    questions,
    shiftMeta,
    fallbackAnalytics,
    defaultLimitSec = 120,
    mistakeTagByQuestionId = {},
    toggles,
  } = params;

  const list = Array.isArray(questions) ? questions : [];
  const fallback = Number.isFinite(Number(defaultLimitSec)) && Number(defaultLimitSec) > 0 ? Number(defaultLimitSec) : 120;
  const fixSillyRatio = Math.max(0, Math.min(100, Number(toggles.fixSillyPct) || 0)) / 100;
  const captureEasyRatio = Math.max(0, Math.min(100, Number(toggles.captureUnattemptedEasyPct) || 0)) / 100;
  const dropWild = Boolean(toggles.dropWildGuesses);

  const wildGuessIds = new Set<string>();
  let wildGuessPotential = 0;
  const sillyCandidates: Array<{ id: string; swing: number }> = [];
  let unattemptedEasyPotential = 0;
  let unattemptedEasyEligibleCount = 0;

  // Check whether user manually tagged any silly mistakes
  const hasTaggedSilly = list.some((q) => q.status === 'wrong' && mistakeTagByQuestionId[String(q.id)] === 'silly');

  for (const q of list) {
    if (!q) continue;
    const pos = Number.isFinite(Number(q.marking?.correct)) ? Number(q.marking?.correct) : 4;
    const neg = Number.isFinite(Number(q.marks)) && Number(q.marks) < 0
      ? Number(q.marks)
      : (Number.isFinite(Number(q.marking?.incorrect)) ? Number(q.marking?.incorrect) : -1);
    const tSec = Math.max(0, Math.round(Number(q.timeSpentSec) || 0));
    const ideal = resolveQuestionIdealTimeSec(q) || fallback;
    const diff = normalizeDifficulty(q.difficulty);
    const id = String(q.id);

    if (q.status === 'wrong') {
      if (tSec < 25) {
        wildGuessIds.add(id);
        wildGuessPotential += Math.max(0, -neg);
      }
      const isTaggedSilly = mistakeTagByQuestionId[id] === 'silly';
      const isInferredSlip = !hasTaggedSilly && tSec >= 25 && tSec <= ideal * 1.5 && (!diff || diff === 'easy' || diff === 'medium');
      if (isTaggedSilly || isInferredSlip) {
        // Avoid double-counting if this question is already dropped as a wild guess
        const alreadyRecovered = dropWild && wildGuessIds.has(id) ? Math.max(0, -neg) : 0;
        const swing = Math.max(0, (pos - neg) - alreadyRecovered);
        sillyCandidates.push({ id, swing });
      }
    } else if (q.status === 'unattempted' && diff === 'easy') {
      unattemptedEasyEligibleCount++;
      unattemptedEasyPotential += Math.max(0, pos);
    }
  }

  const wildGuessRecoveredMarks = dropWild ? round2(wildGuessPotential) : 0;
  const sillyPotentialTotal = sillyCandidates.reduce((s, c) => s + c.swing, 0);
  const sillyRecoveredMarks = round2(sillyPotentialTotal * fixSillyRatio);
  const unattemptedEasyRecoveredMarks = round2(unattemptedEasyPotential * captureEasyRatio);

  const safeBase = Number.isFinite(Number(baseScore)) ? Number(baseScore) : 0;
  const safeMax = Number.isFinite(Number(maxScore)) && Number(maxScore) > 0 ? Number(maxScore) : Math.max(safeBase, 100);
  const rawProjected = safeBase + wildGuessRecoveredMarks + sillyRecoveredMarks + unattemptedEasyRecoveredMarks;
  const projectedScore = round2(Math.min(safeMax, Math.max(safeBase, rawProjected)));
  const scoreDelta = round2(projectedScore - safeBase);

  const baseScoreboard = interpolateShiftMetaPercentile(safeBase, safeMax, shiftMeta, fallbackAnalytics);
  const projectedScoreboard = baseScoreboard
    ? interpolateShiftMetaPercentile(projectedScore, safeMax, shiftMeta, fallbackAnalytics)
    : null;

  let percentileDelta: number | null = null;
  let crlRanksRecovered: number | null = null;
  if (baseScoreboard && projectedScoreboard) {
    percentileDelta = round2(projectedScoreboard.percentile - baseScoreboard.percentile);
    crlRanksRecovered = Math.max(0, baseScoreboard.crlRank - projectedScoreboard.crlRank);
  }

  const fmt = new Intl.NumberFormat('en-IN');
  const deltaSummary = scoreDelta <= 0
    ? 'Toggle a lever to simulate your recoverable score & rank.'
    : (crlRanksRecovered !== null && crlRanksRecovered > 0
      ? `+${scoreDelta} marks · +${fmt.format(crlRanksRecovered)} CRL ranks recovered`
      : `+${scoreDelta} marks recovered`);

  return {
    baseScore: round2(safeBase),
    projectedScore,
    maxScore: round2(safeMax),
    scoreDelta,
    sillyRecoveredMarks,
    sillyEligibleCount: sillyCandidates.length,
    wildGuessRecoveredMarks,
    wildGuessEligibleCount: wildGuessIds.size,
    unattemptedEasyRecoveredMarks,
    unattemptedEasyEligibleCount,
    baseScoreboard,
    projectedScoreboard,
    percentileDelta,
    crlRanksRecovered,
    deltaSummary,
  };
}

export function computeSubjectDifficultyHeatmap(
  evaluatedQuestions: ForensicQuestionLike[],
): SubjectDifficultyHeatmap {
  const subjects = ['Physics', 'Chemistry', 'Mathematics'];
  const tiers: Array<{ tier: 'easy' | 'moderate' | 'tough'; label: string }> = [
    { tier: 'easy', label: 'Easy' },
    { tier: 'moderate', label: 'Moderate' },
    { tier: 'tough', label: 'Tough' },
  ];

  const hasDiff = (evaluatedQuestions || []).some((q) => Boolean(normalizeDifficulty(q?.difficulty)));
  if (!hasDiff) {
    return { hasAny: false, subjects, tiers, rows: [] };
  }

  const map = new Map<string, Record<'easy' | 'moderate' | 'tough', SubjectDifficultyCell>>();
  const ensureRow = (subj: string) => {
    if (!map.has(subj)) {
      map.set(subj, {
        easy: { subject: subj, tier: 'easy', total: 0, correct: 0, wrong: 0, unattempted: 0, accuracy: 0, netMarks: 0 },
        moderate: { subject: subj, tier: 'moderate', total: 0, correct: 0, wrong: 0, unattempted: 0, accuracy: 0, netMarks: 0 },
        tough: { subject: subj, tier: 'tough', total: 0, correct: 0, wrong: 0, unattempted: 0, accuracy: 0, netMarks: 0 },
      });
    }
    return map.get(subj)!;
  };

  for (const q of evaluatedQuestions || []) {
    const norm = normalizeDifficulty(q?.difficulty);
    if (!norm) continue;
    const tier: 'easy' | 'moderate' | 'tough' = norm === 'easy' ? 'easy' : (norm === 'medium' ? 'moderate' : 'tough');
    const subj = inferSubjectBucket(q.section);
    const cell = ensureRow(subj)[tier];
    cell.total++;
    cell.netMarks += Number.isFinite(Number(q.marks)) ? Number(q.marks) : 0;
    if (q.status === 'correct') cell.correct++;
    else if (q.status === 'wrong') cell.wrong++;
    else if (q.status === 'unattempted') cell.unattempted++;
  }

  const presentSubjects = Array.from(map.keys()).sort((a, b) => {
    const ia = subjects.indexOf(a);
    const ib = subjects.indexOf(b);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.localeCompare(b);
  });

  const rows = presentSubjects.map((subject) => {
    const cells = map.get(subject)!;
    for (const { tier } of tiers) {
      cells[tier].accuracy = computeAttemptAccuracy(cells[tier].correct, cells[tier].wrong);
      cells[tier].netMarks = round2(cells[tier].netMarks);
    }
    return { subject, cells };
  });

  return { hasAny: rows.length > 0, subjects: presentSubjects, tiers, rows };
}

export function computeChapterActionBuckets(
  evaluatedQuestions: ForensicQuestionLike[],
  defaultLimitSec = 120,
): ChapterActionBucketsResult {
  const fallback = Number.isFinite(Number(defaultLimitSec)) && Number(defaultLimitSec) > 0
    ? Number(defaultLimitSec)
    : 120;

  interface ChAccum {
    chapter: string;
    subject: string;
    total: number;
    correct: number;
    wrong: number;
    unattempted: number;
    score: number;
    maxScore: number;
    timeSum: number;
    idealSum: number;
    unattemptedEasyMod: number;
    subMap: Map<string, SubtopicActionRow & { timeSum: number }>;
  }

  const chMap = new Map<string, ChAccum>();
  let hasSubtopicsGlobal = false;

  for (const q of evaluatedQuestions || []) {
    const chapter = resolveQuestionChapter(q);
    if (!chapter) continue;
    const subtopic = resolveQuestionSubtopic(q);
    const subj = inferSubjectBucket(q.section);
    const diff = normalizeDifficulty(q.difficulty);
    const m = Number.isFinite(Number(q.marks)) ? Number(q.marks) : 0;
    const maxQ = Number.isFinite(Number(q.marking?.correct)) ? Number(q.marking?.correct) : 4;
    const tSec = Math.max(0, Math.round(Number(q.timeSpentSec) || 0));
    const ideal = resolveQuestionIdealTimeSec(q) || fallback;

    if (!chMap.has(chapter)) {
      chMap.set(chapter, {
        chapter,
        subject: subj,
        total: 0,
        correct: 0,
        wrong: 0,
        unattempted: 0,
        score: 0,
        maxScore: 0,
        timeSum: 0,
        idealSum: 0,
        unattemptedEasyMod: 0,
        subMap: new Map(),
      });
    }
    const c = chMap.get(chapter)!;
    c.total++;
    c.score += m;
    if (q.status !== 'unverified') c.maxScore += maxQ;
    c.timeSum += tSec;
    c.idealSum += ideal;
    if (q.status === 'correct') c.correct++;
    else if (q.status === 'wrong') c.wrong++;
    else if (q.status === 'unattempted') {
      c.unattempted++;
      if (diff === 'easy' || diff === 'medium') c.unattemptedEasyMod++;
    }

    if (subtopic) {
      hasSubtopicsGlobal = true;
      if (!c.subMap.has(subtopic)) {
        c.subMap.set(subtopic, {
          subtopic,
          total: 0,
          correct: 0,
          wrong: 0,
          unattempted: 0,
          score: 0,
          maxScore: 0,
          accuracy: 0,
          avgTimeSec: 0,
          unattemptedEasyMod: 0,
          timeSum: 0,
        });
      }
      const s = c.subMap.get(subtopic)!;
      s.total++;
      s.score += m;
      if (q.status !== 'unverified') s.maxScore += maxQ;
      s.timeSum += tSec;
      if (q.status === 'correct') s.correct++;
      else if (q.status === 'wrong') s.wrong++;
      else if (q.status === 'unattempted') {
        s.unattempted++;
        if (diff === 'easy' || diff === 'medium') s.unattemptedEasyMod++;
      }
    }
  }

  if (chMap.size === 0) {
    return {
      hasChapters: false,
      hasSubtopics: false,
      bleeders: [],
      unclaimedGold: [],
      timeSinks: [],
      strongholds: [],
      allChapters: [],
    };
  }

  const allChapters: ChapterActionRow[] = Array.from(chMap.values()).map((c) => {
    const score = round2(c.score);
    const maxScore = round2(c.maxScore);
    const accuracy = computeAttemptAccuracy(c.correct, c.wrong);
    const avgTimeSec = c.total > 0 ? round1(c.timeSum / c.total) : 0;
    const avgIdealTimeSec = c.total > 0 ? round1(c.idealSum / c.total) : fallback;
    const attempted = c.correct + c.wrong;
    const buckets: ChapterActionBucketId[] = [];

    if ((attempted > 0 && (score <= 0 || accuracy < 50))) buckets.push('bleeders');
    if (c.unattemptedEasyMod > 0) buckets.push('unclaimed_gold');
    if (avgTimeSec > avgIdealTimeSec * 1.5) buckets.push('time_sinks');
    if (attempted > 0 && accuracy >= 80 && avgTimeSec <= avgIdealTimeSec * 1.5) buckets.push('strongholds');

    const subtopics: SubtopicActionRow[] = Array.from(c.subMap.values())
      .map(({ timeSum, ...s }) => ({
        ...s,
        score: round2(s.score),
        maxScore: round2(s.maxScore),
        accuracy: computeAttemptAccuracy(s.correct, s.wrong),
        avgTimeSec: s.total > 0 ? round1(timeSum / s.total) : 0,
      }))
      .sort((a, b) => (b.maxScore - b.score) - (a.maxScore - a.score) || a.accuracy - b.accuracy);

    return {
      chapter: c.chapter,
      subject: c.subject,
      total: c.total,
      correct: c.correct,
      wrong: c.wrong,
      unattempted: c.unattempted,
      score,
      maxScore,
      marksLost: round2(Math.max(0, maxScore - score)),
      accuracy,
      avgTimeSec,
      avgIdealTimeSec,
      unattemptedEasyMod: c.unattemptedEasyMod,
      buckets,
      hasSubtopics: subtopics.length > 0,
      subtopics,
    };
  });

  const bleeders = allChapters.filter((r) => r.buckets.includes('bleeders')).sort((a, b) => b.marksLost - a.marksLost || a.score - b.score);
  const unclaimedGold = allChapters.filter((r) => r.buckets.includes('unclaimed_gold')).sort((a, b) => b.unattemptedEasyMod - a.unattemptedEasyMod || b.marksLost - a.marksLost);
  const timeSinks = allChapters.filter((r) => r.buckets.includes('time_sinks')).sort((a, b) => (b.avgTimeSec / Math.max(1, b.avgIdealTimeSec)) - (a.avgTimeSec / Math.max(1, a.avgIdealTimeSec)));
  const strongholds = allChapters.filter((r) => r.buckets.includes('strongholds')).sort((a, b) => b.score - a.score || b.accuracy - a.accuracy);

  return {
    hasChapters: true,
    hasSubtopics: hasSubtopicsGlobal,
    bleeders,
    unclaimedGold,
    timeSinks,
    strongholds,
    allChapters: allChapters.sort((a, b) => b.marksLost - a.marksLost),
  };
}

export function computeQuestionSelectionIQ(
  evaluatedQuestions: ForensicQuestionLike[],
  defaultLimitSec = 120,
): QuestionSelectionIQResult {
  const list = Array.isArray(evaluatedQuestions) ? evaluatedQuestions : [];
  const fallback = Number.isFinite(Number(defaultLimitSec)) && Number(defaultLimitSec) > 0 ? Number(defaultLimitSec) : 120;
  if (list.length === 0) {
    return {
      score: 50,
      label: 'Developing',
      summary: 'No questions evaluated.',
      hasDifficultyData: false,
      easyCaptureRate: 0,
      toughTrapShare: 0,
      orderBonus: null,
    };
  }

  let easyTotal = 0;
  let easyCorrect = 0;
  let easyAttempted = 0;
  let modTotal = 0;
  let modAttempted = 0;
  let toughTrapTime = 0;
  let totalTime = 0;
  let hasDifficultyData = false;
  let earlyEasyCount = 0;
  let earlyToughTrapCount = 0;
  let hasFirstVisit = false;

  const firstVisits = list
    .filter((q) => q.firstVisitAtSec !== undefined && q.firstVisitAtSec !== null && Number.isFinite(Number(q.firstVisitAtSec)))
    .map((q) => Number(q.firstVisitAtSec));
  const maxVisitSec = firstVisits.length > 0 ? Math.max(...firstVisits, 1) : 1;

  for (const q of list) {
    const tSec = Math.max(0, Number(q.timeSpentSec) || 0);
    const ideal = resolveQuestionIdealTimeSec(q) || fallback;
    const diff = normalizeDifficulty(q.difficulty);
    totalTime += tSec;
    const isAttempted = q.status === 'correct' || q.status === 'wrong';

    if (diff) hasDifficultyData = true;
    if (diff === 'easy') {
      easyTotal++;
      if (isAttempted) easyAttempted++;
      if (q.status === 'correct') easyCorrect++;
    } else if (diff === 'medium') {
      modTotal++;
      if (isAttempted) modAttempted++;
    } else if (diff === 'hard') {
      if (q.status !== 'correct' && tSec > ideal) {
        toughTrapTime += tSec;
      }
    } else if (!hasDifficultyData && q.status !== 'correct' && tSec > ideal * 1.5) {
      toughTrapTime += tSec;
    }

    if (q.firstVisitAtSec !== undefined && q.firstVisitAtSec !== null && Number.isFinite(Number(q.firstVisitAtSec))) {
      hasFirstVisit = true;
      const inFirstHalf = Number(q.firstVisitAtSec) <= maxVisitSec * 0.55;
      if (inFirstHalf && diff === 'easy') earlyEasyCount++;
      if (inFirstHalf && diff === 'hard' && tSec > ideal * 1.5 && q.status !== 'correct') earlyToughTrapCount++;
    }
  }

  let easyCaptureRate = 0;
  let modCaptureRate = 0;
  const toughTrapShare = totalTime > 0 ? Math.min(1, toughTrapTime / totalTime) : 0;

  let rawScore = 60;
  if (hasDifficultyData && (easyTotal > 0 || modTotal > 0)) {
    easyCaptureRate = easyTotal > 0 ? easyCorrect / easyTotal : (modAttempted / Math.max(1, modTotal));
    const easyAttRate = easyTotal > 0 ? easyAttempted / easyTotal : 0.7;
    modCaptureRate = modTotal > 0 ? modAttempted / modTotal : 0.7;
    // Weighted: 45 pts Easy capture accuracy, 25 pts Easy/Mod attempt coverage, 30 pts avoiding tough time-traps
    rawScore = easyCaptureRate * 45 + ((easyAttRate * 0.6 + modCaptureRate * 0.4) * 25) + ((1 - Math.min(1, toughTrapShare * 2.2)) * 30);
  } else {
    // Fallback without difficulty tags: reward high accuracy and penalize sunk time traps (>1.5× ideal)
    const correctCount = list.filter((q) => q.status === 'correct').length;
    const wrongCount = list.filter((q) => q.status === 'wrong').length;
    const acc = correctCount + wrongCount > 0 ? correctCount / (correctCount + wrongCount) : 0;
    const trapCount = list.filter((q) => q.status !== 'correct' && (Number(q.timeSpentSec) || 0) > (resolveQuestionIdealTimeSec(q) || fallback) * 1.5).length;
    const trapPenalty = Math.min(35, (trapCount / Math.max(1, list.length)) * 120);
    rawScore = acc * 65 + (35 - trapPenalty);
    easyCaptureRate = acc;
  }

  let orderBonus: number | null = null;
  if (hasFirstVisit && hasDifficultyData) {
    orderBonus = (earlyEasyCount > 0 ? 5 : 0) - Math.min(12, earlyToughTrapCount * 4);
    rawScore += orderBonus;
  }

  const score = Math.max(0, Math.min(100, Math.round(rawScore)));
  const label: QuestionSelectionIQResult['label'] =
    score >= 82 ? 'Elite Selector' : (score >= 65 ? 'Disciplined' : (score >= 45 ? 'Developing' : 'Needs Triage'));

  const summary = hasDifficultyData
    ? `Captured ${Math.round(easyCaptureRate * 100)}% of Easy Qs with ${Math.round(toughTrapShare * 100)}% of time spent on Tough traps.`
    : `Balanced attempt discipline with ${Math.round(toughTrapShare * 100)}% of time in >1.5× ideal traps.`;

  return {
    score,
    label,
    summary,
    hasDifficultyData,
    easyCaptureRate: round1(easyCaptureRate * 100),
    toughTrapShare: round1(toughTrapShare * 100),
    orderBonus,
  };
}

export function computeRoundStrategyReplay(
  evaluatedQuestions: ForensicQuestionLike[],
): RoundStrategyReplayResult {
  const list = Array.isArray(evaluatedQuestions) ? evaluatedQuestions : [];
  const visitedQs = list.filter((q) => (Number(q.visitCount) || 0) > 0 || (Number(q.timeSpentSec) || 0) > 0);
  const withVisitCount = list.filter((q) => Number.isFinite(Number(q.visitCount)) && Number(q.visitCount) > 0);
  const hasVisitData = withVisitCount.length > 0;
  const revisitedCount = withVisitCount.filter((q) => Number(q.visitCount) >= 2).length;
  const multiVisitPct = withVisitCount.length > 0 ? round1((revisitedCount / withVisitCount.length) * 100) : 0;

  const timed = list
    .filter((q) => q.firstVisitAtSec !== undefined && q.firstVisitAtSec !== null && Number.isFinite(Number(q.firstVisitAtSec)))
    .slice()
    .sort((a, b) => Number(a.firstVisitAtSec) - Number(b.firstVisitAtSec));

  const hasFirstVisitTimestamps = timed.length >= 2;
  const subjectOrder: string[] = [];
  let subjectSwitches = 0;

  const seq = hasFirstVisitTimestamps ? timed : visitedQs;
  for (const q of seq) {
    const subj = inferSubjectBucket(q.section);
    if (subjectOrder.length === 0 || subjectOrder[subjectOrder.length - 1] !== subj) {
      if (subjectOrder.length > 0) subjectSwitches++;
      subjectOrder.push(subj);
    }
  }

  let strategyType: RoundStrategyReplayResult['strategyType'] = 'Linear Deep-Dive';
  let summary = 'Solved sequentially with minimal revisits.';

  if (multiVisitPct >= 25) {
    strategyType = 'Two-Round Sweep';
    summary = `${multiVisitPct}% of questions revisited across multiple passes — solid round-based triage.`;
  } else if (subjectSwitches >= 4) {
    strategyType = 'Mixed Switching';
    summary = `Switched subjects ${subjectSwitches} times with ${multiVisitPct}% revisits — watch context-switch overhead.`;
  } else {
    strategyType = 'Linear Deep-Dive';
    summary = `${multiVisitPct}% revisits with ${subjectSwitches} subject switches — consider a fast Round-1 sweep to grab Easy Qs first.`;
  }

  return {
    hasVisitData,
    hasFirstVisitTimestamps,
    totalVisited: visitedQs.length,
    revisitedCount,
    multiVisitPct,
    subjectOrder: subjectOrder.slice(0, 12),
    subjectSwitches,
    strategyType,
    summary,
  };
}

export function computeTiltDominoStreaks(
  evaluatedQuestions: ForensicQuestionLike[],
): TiltDominoResult {
  const chronological = (evaluatedQuestions || [])
    .filter((q) => q && q.answeredAtElapsedSec !== undefined && q.answeredAtElapsedSec !== null && Number.isFinite(Number(q.answeredAtElapsedSec)))
    .filter((q) => q.status === 'correct' || q.status === 'wrong')
    .slice()
    .sort((a, b) => Number(a.answeredAtElapsedSec) - Number(b.answeredAtElapsedSec) || (Number(a.num) || 0) - (Number(b.num) || 0));

  if (chronological.length === 0) {
    return {
      hasTimestamps: false,
      streaks: [],
      totalTiltQuestions: 0,
      totalTiltMarksLost: 0,
      tiltQuestionIds: [],
    };
  }

  const streaks: TiltStreak[] = [];
  let run: ForensicQuestionLike[] = [];

  const flushRun = () => {
    // 1 wrong answer immediately followed by 2+ consecutive wrong answers => length >= 3
    if (run.length >= 3) {
      const marksLost = round2(run.reduce((sum, q) => sum + (Number(q.marks) < 0 ? Math.abs(Number(q.marks)) : 0), 0));
      const swingLost = round2(run.reduce((sum, q) => {
        const pos = Number.isFinite(Number(q.marking?.correct)) ? Number(q.marking?.correct) : 4;
        const neg = Number.isFinite(Number(q.marks)) && Number(q.marks) < 0 ? Math.abs(Number(q.marks)) : 1;
        return sum + pos + neg;
      }, 0));
      streaks.push({
        index: streaks.length + 1,
        startSec: Math.max(0, Math.round(Number(run[0].answeredAtElapsedSec) || 0)),
        endSec: Math.max(0, Math.round(Number(run[run.length - 1].answeredAtElapsedSec) || 0)),
        length: run.length,
        marksLost,
        swingLost,
        questions: run.map((q) => ({
          id: String(q.id),
          num: Number(q.num) || 0,
          section: q.section || '',
          ...(resolveQuestionChapter(q) ? { chapter: resolveQuestionChapter(q) } : {}),
          answeredAtElapsedSec: Math.max(0, Math.round(Number(q.answeredAtElapsedSec) || 0)),
          marks: Number.isFinite(Number(q.marks)) ? Number(q.marks) : -1,
          timeSpentSec: Math.max(0, Math.round(Number(q.timeSpentSec) || 0)),
        })),
      });
    }
    run = [];
  };

  for (const q of chronological) {
    if (q.status === 'wrong') {
      run.push(q);
    } else {
      flushRun();
    }
  }
  flushRun();

  const tiltQuestionIds = streaks.flatMap((s) => s.questions.map((q) => q.id));
  const totalTiltMarksLost = round2(streaks.reduce((sum, s) => sum + s.marksLost, 0));

  return {
    hasTimestamps: true,
    streaks,
    totalTiltQuestions: tiltQuestionIds.length,
    totalTiltMarksLost,
    tiltQuestionIds,
  };
}

export function computeAttemptTimelineStrip(
  evaluatedQuestions: ForensicQuestionLike[],
  totalDurationSec = 10800,
  defaultLimitSec = 120,
): AttemptTimelineResult {
  const list = Array.isArray(evaluatedQuestions) ? evaluatedQuestions : [];
  const fallback = Number.isFinite(Number(defaultLimitSec)) && Number(defaultLimitSec) > 0 ? Number(defaultLimitSec) : 120;

  const topSunkCost: SunkCostQuestion[] = list
    .filter((q) => q && (q.status === 'wrong' || q.status === 'unattempted') && (Number(q.timeSpentSec) || 0) > 0)
    .map((q) => ({
      id: String(q.id),
      num: Number(q.num) || 0,
      section: q.section || '',
      subject: inferSubjectBucket(q.section),
      ...(resolveQuestionChapter(q) ? { chapter: resolveQuestionChapter(q) } : {}),
      ...(resolveQuestionSubtopic(q) ? { subtopic: resolveQuestionSubtopic(q) } : {}),
      ...(normalizeDifficulty(q.difficulty) ? { difficulty: normalizeDifficulty(q.difficulty) } : {}),
      status: q.status,
      marks: Number.isFinite(Number(q.marks)) ? Number(q.marks) : 0,
      timeSpentSec: Math.max(0, Math.round(Number(q.timeSpentSec) || 0)),
      idealTimeSec: resolveQuestionIdealTimeSec(q) || fallback,
    }))
    .sort((a, b) => b.timeSpentSec - a.timeSpentSec || a.marks - b.marks)
    .slice(0, 5);

  const events = list
    .filter((q) => {
      const hasFirst = q.firstVisitAtSec !== undefined && q.firstVisitAtSec !== null && Number.isFinite(Number(q.firstVisitAtSec));
      const hasAns = q.answeredAtElapsedSec !== undefined && q.answeredAtElapsedSec !== null && Number.isFinite(Number(q.answeredAtElapsedSec));
      return hasFirst || hasAns;
    })
    .map((q) => {
      const atSec = Math.max(0, Math.round(Number(
        q.answeredAtElapsedSec !== undefined && q.answeredAtElapsedSec !== null
          ? q.answeredAtElapsedSec
          : q.firstVisitAtSec,
      ) || 0));
      return { q, atSec, subject: inferSubjectBucket(q.section) };
    })
    .sort((a, b) => a.atSec - b.atSec);

  const maxEventSec = events.length > 0 ? events[events.length - 1].atSec : 0;
  const effectiveDuration = Math.max(
    Number.isFinite(Number(totalDurationSec)) && Number(totalDurationSec) > 0 ? Number(totalDurationSec) : 10800,
    maxEventSec,
    60,
  );

  const blocks: TimelineBlock[] = [];
  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    const startSec = i === 0 ? 0 : events[i - 1].atSec;
    const endSec = i === events.length - 1 ? Math.max(ev.atSec, Math.min(effectiveDuration, ev.atSec + 120)) : ev.atSec;
    const last = blocks[blocks.length - 1];
    if (last && last.subject === ev.subject) {
      last.endSec = Math.max(last.endSec, endSec);
      last.durationSec = Math.max(0, last.endSec - last.startSec);
      last.questionCount++;
      if (ev.q.status === 'wrong') last.wrongCount++;
    } else {
      blocks.push({
        subject: ev.subject,
        startSec,
        endSec: Math.max(startSec + 1, endSec),
        durationSec: Math.max(1, endSec - startSec),
        questionCount: 1,
        wrongCount: ev.q.status === 'wrong' ? 1 : 0,
      });
    }
  }

  const wrongMarkers: TimelineWrongMarker[] = events
    .filter((ev) => ev.q.status === 'wrong')
    .map((ev) => ({
      id: String(ev.q.id),
      num: Number(ev.q.num) || 0,
      atSec: ev.atSec,
      subject: ev.subject,
      marks: Number.isFinite(Number(ev.q.marks)) ? Number(ev.q.marks) : -1,
    }));

  return {
    hasTimelineData: events.length > 0,
    totalDurationSec: Math.round(effectiveDuration),
    blocks,
    wrongMarkers,
    topSunkCost,
  };
}

export function computePostMockPrescription(
  evaluatedQuestions: ForensicQuestionLike[],
  defaultLimitSec = 120,
): PrescriptionMove[] {
  const list = Array.isArray(evaluatedQuestions) ? evaluatedQuestions : [];
  const fallback = Number.isFinite(Number(defaultLimitSec)) && Number(defaultLimitSec) > 0 ? Number(defaultLimitSec) : 120;

  // 1. Fastest +15 Marks
  const unattEasy = list.filter((q) => q.status === 'unattempted' && normalizeDifficulty(q.difficulty) === 'easy');
  const toughBurnQs = list.filter((q) => normalizeDifficulty(q.difficulty) === 'hard' && q.status !== 'correct');
  const toughBurnMin = Math.round(toughBurnQs.reduce((s, q) => s + (Number(q.timeSpentSec) || 0), 0) / 60);
  const overtimeWrongQs = list.filter((q) => q.status !== 'correct' && (Number(q.timeSpentSec) || 0) > (resolveQuestionIdealTimeSec(q) || fallback) * 1.5);
  const overtimeBurnMin = Math.round(overtimeWrongQs.reduce((s, q) => s + (Number(q.timeSpentSec) || 0), 0) / 60);

  const easyGain = unattEasy.length * 4;
  const fastestMove: PrescriptionMove = unattEasy.length > 0
    ? {
        id: 'fastest_15',
        label: '1. Fastest +15 Marks',
        headline: `${unattEasy.length} unattempted Easy Q${unattEasy.length === 1 ? '' : 's'} left on the table`,
        detail: toughBurnMin > 0
          ? `Worth +${easyGain} marks while ${toughBurnMin}m was burned on Tough non-scoring Qs.`
          : `Worth +${easyGain} marks — sweep Easy questions before grinding Tough ones.`,
        metricBadge: `+${easyGain} pts`,
        actionFilter: 'unattempted-easy',
      }
    : {
        id: 'fastest_15',
        label: '1. Fastest +15 Marks',
        headline: overtimeWrongQs.length > 0
          ? `Cut ${overtimeBurnMin}m spent on ${overtimeWrongQs.length} slow traps`
          : 'Clean Easy-question coverage across the paper',
        detail: overtimeWrongQs.length > 0
          ? 'Re-allocate >1.5× ideal time from dead ends to checkable MCQs and numericals.'
          : 'Next gains come from trimming negative marks on attempted questions.',
        metricBadge: overtimeWrongQs.length > 0 ? `${overtimeBurnMin}m freed` : 'On track',
        actionFilter: overtimeWrongQs.length > 0 ? 'time-traps' : 'wrong',
      };

  // 2. #1 Bleed Cause
  const hourly = computeHourlyStaminaSplit(list);
  const negClass = computeNegativeMarkClassifier(list, fallback);
  const swAudit = computeAnswerSwitchAudit(list);
  const tilt = computeTiltDominoStreaks(list);

  const causes: Array<{ weight: number; headline: string; detail: string; badge: string; filter: string }> = [];
  if (hourly && hourly[0].attempts >= 2 && hourly[2].attempts >= 2 && (hourly[0].accuracy - hourly[2].accuracy) >= 15) {
    const drop = round1(hourly[0].accuracy - hourly[2].accuracy);
    causes.push({
      weight: drop + hourly[2].wrong * 4,
      headline: `Hour-3 fatigue drop (-${drop}% accuracy)`,
      detail: `Accuracy slid from ${hourly[0].accuracy}% in Hour 1 to ${hourly[2].accuracy}% in Hour 3.`,
      badge: `-${drop}% acc`,
      filter: 'wrong',
    });
  }
  if (negClass.egoTraps.count > 0) {
    causes.push({
      weight: negClass.egoTraps.swingMarks + 2,
      headline: `Ego Traps (${negClass.egoTraps.count} wrong after >1.5× ideal time)`,
      detail: `Cost -${negClass.egoTraps.marksLost} negative marks (up to ${negClass.egoTraps.swingMarks} swing).`,
      badge: `-${negClass.egoTraps.marksLost} neg`,
      filter: 'time-traps',
    });
  }
  if (negClass.wildGuesses.count > 0) {
    causes.push({
      weight: negClass.wildGuesses.swingMarks + 1,
      headline: `Negative-mark spike (${negClass.wildGuesses.count} wild guesses <25s)`,
      detail: `Rushed attempts leaked -${negClass.wildGuesses.marksLost} marks without enough solving time.`,
      badge: `-${negClass.wildGuesses.marksLost} neg`,
      filter: 'wrong',
    });
  }
  if (tilt.streaks.length > 0) {
    causes.push({
      weight: tilt.totalTiltMarksLost * 6 + tilt.totalTiltQuestions * 2,
      headline: `Tilt domino streak (${tilt.totalTiltQuestions} consecutive wrongs)`,
      detail: `${tilt.streaks.length} wrong-answer cascade${tilt.streaks.length === 1 ? '' : 's'} leaked -${tilt.totalTiltMarksLost} marks.`,
      badge: `${tilt.streaks.length} streak${tilt.streaks.length === 1 ? '' : 's'}`,
      filter: 'tilt',
    });
  }
  if (swAudit.rightToWrong > 0) {
    causes.push({
      weight: swAudit.rightToWrong * 5,
      headline: `Second-guessing (${swAudit.rightToWrong} R→W switches)`,
      detail: `Switched away from your correct first pick, costing ${swAudit.rightToWrong * -5} marks.`,
      badge: `${swAudit.rightToWrong * -5} pts`,
      filter: 'switched-rw',
    });
  }
  if (negClass.executionSlips.count > 0) {
    causes.push({
      weight: negClass.executionSlips.marksLost * 4,
      headline: `Execution slips (${negClass.executionSlips.count} wrong in ideal window)`,
      detail: `Cost -${negClass.executionSlips.marksLost} marks — audit sign flips, unit errors, and misreads.`,
      badge: `-${negClass.executionSlips.marksLost} neg`,
      filter: 'wrong',
    });
  }
  causes.sort((a, b) => b.weight - a.weight);
  const topCause = causes[0];
  const bleedMove: PrescriptionMove = topCause
    ? {
        id: 'bleed_cause',
        label: '2. #1 Bleed Cause',
        headline: topCause.headline,
        detail: topCause.detail,
        metricBadge: topCause.badge,
        actionFilter: topCause.filter,
      }
    : {
        id: 'bleed_cause',
        label: '2. #1 Bleed Cause',
        headline: 'Zero negative marks leaked',
        detail: 'Execution remained calm with no major bleeding pattern detected.',
        metricBadge: 'Clean',
        actionFilter: 'all',
      };

  // 3. Top Bleeder Subtopic / Chapter (fallback to section)
  const lossMap = new Map<string, { label: string; lost: number; wrong: number; unatt: number }>();
  for (const q of list) {
    const ch = resolveQuestionChapter(q);
    const sub = resolveQuestionSubtopic(q);
    const key = ch ? (sub ? `${ch} → ${sub}` : ch) : (q.section || 'General');
    const maxQ = Number.isFinite(Number(q.marking?.correct)) ? Number(q.marking?.correct) : 4;
    const m = Number.isFinite(Number(q.marks)) ? Number(q.marks) : 0;
    const lost = q.status === 'unverified' || q.status === 'dropped' ? 0 : Math.max(0, maxQ - m);
    if (!lossMap.has(key)) lossMap.set(key, { label: key, lost: 0, wrong: 0, unatt: 0 });
    const entry = lossMap.get(key)!;
    entry.lost += lost;
    if (q.status === 'wrong') entry.wrong++;
    else if (q.status === 'unattempted') entry.unatt++;
  }
  const topBleeder = Array.from(lossMap.values()).sort((a, b) => b.lost - a.lost || b.wrong - a.wrong)[0];
  const topicMove: PrescriptionMove = topBleeder && topBleeder.lost > 0
    ? {
        id: 'bleeder_topic',
        label: '3. Top Bleeder Topic',
        headline: topBleeder.label,
        detail: `Cost ${round2(topBleeder.lost)} potential marks (${topBleeder.wrong} wrong · ${topBleeder.unatt} skipped).`,
        metricBadge: `-${round2(topBleeder.lost)} pts`,
        actionFilter: 'wrong',
      }
    : {
        id: 'bleeder_topic',
        label: '3. Top Bleeder Topic',
        headline: 'Full retention across topics',
        detail: 'No significant chapter-level mark leakage found in this attempt.',
        metricBadge: '0 lost',
        actionFilter: 'all',
      };

  return [fastestMove, bleedMove, topicMove];
}

export function buildDebriefPriorityIds(
  evaluatedQuestions: ForensicQuestionLike[],
  defaultLimitSec = 120,
): string[] {
  const list = Array.isArray(evaluatedQuestions) ? evaluatedQuestions : [];
  const fallback = Number.isFinite(Number(defaultLimitSec)) && Number(defaultLimitSec) > 0 ? Number(defaultLimitSec) : 120;
  const tiltIds = new Set(computeTiltDominoStreaks(list).tiltQuestionIds);
  const scored: Array<{ id: string; priority: number }> = [];

  for (const q of list) {
    if (!q) continue;
    const id = String(q.id);
    const diff = normalizeDifficulty(q.difficulty);
    const tSec = Math.max(0, Number(q.timeSpentSec) || 0);
    const ideal = resolveQuestionIdealTimeSec(q) || fallback;
    let priority = 0;

    if (q.status === 'wrong' && (diff === 'easy' || diff === 'medium')) priority += 100;
    else if (q.status === 'wrong') priority += 70;
    if (q.switchTag === 'R→W') priority += 35;
    if (tiltIds.has(id)) priority += 30;
    if (q.status === 'unattempted' && diff === 'easy') priority += 65;
    if (tSec > ideal * 1.5 && q.status !== 'correct') priority += 25;

    if (priority > 0) scored.push({ id, priority });
  }

  return scored.sort((a, b) => b.priority - a.priority).map((s) => s.id);
}


