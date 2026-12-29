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
  difficulty?: string;
  idealTimeSec?: number;
  expectedTimeSec?: number;
  avgTimeSec?: number;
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
  testData: { examMode?: string; config?: { strictTimer?: boolean } } | null | undefined,
): boolean {
  if (!testData || typeof testData !== 'object') return false;
  if (String(testData.examMode || '').trim().toLowerCase() === 'full-mock') return true;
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

