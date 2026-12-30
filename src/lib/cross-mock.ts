import {
  interpolateShiftMetaPercentile,
  type ShiftMetaConfig,
} from './analytics-helpers';
import type { AttemptRecord } from './db';
import { getMistakeTagLabel, type MistakeTag } from './mistake-tags';
import type { MistakeVaultRecord } from './mistake-vault';

export interface CrossMockTestMeta {
  testId: string;
  title: string;
  shiftMeta?: ShiftMetaConfig | Record<string, unknown> | null;
  analytics?: unknown;
  chapterByQId?: Record<string, string>;
  subtopicByQId?: Record<string, string>;
}

export interface PercentileTrendPoint {
  attemptId: string;
  testId: string;
  title: string;
  shortLabel: string;
  timestamp: string;
  score: number;
  maxScore: number;
  accuracy: number;
  percentile: number | null;
  formattedPercentile: string | null;
  crlRank: number | null;
  negativeMarks: number;
  hour3Accuracy: number | null;
}

export interface SubjectOrderStat {
  sequence: string;
  attempts: number;
  avgScore: number;
  avgAccuracy: number;
  bestScore: number;
}

export interface RecurringBleederItem {
  kind: 'chapter' | 'subtopic' | 'tag';
  key: string;
  label: string;
  losses: number;
  mockCount: number;
}

export interface CrossMockIntelligenceReport {
  mockCount: number;
  trendPoints: PercentileTrendPoint[];
  hasShiftPercentiles: boolean;
  subjectOrders: SubjectOrderStat[];
  bestSubjectOrder: SubjectOrderStat | null;
  recurringBleeders: RecurringBleederItem[];
  hour3Delta: number | null;
  negativeMarksDelta: number | null;
}

function normalizeSectionShort(raw: string | undefined | null): 'Phy' | 'Chem' | 'Maths' | null {
  const s = String(raw || '').toLowerCase();
  if (s.includes('phys') && !s.includes('physical')) return 'Phy';
  if (s.includes('chem') || s.includes('organic') || s.includes('inorganic') || s.includes('physical')) return 'Chem';
  if (s.includes('math')) return 'Maths';
  return null;
}

export function detectSubjectSequence(attempt: AttemptRecord): string | null {
  const bd = Array.isArray(attempt.questionBreakdown) ? attempt.questionBreakdown : [];
  if (bd.length === 0) return null;

  const firstSeen = new Map<'Phy' | 'Chem' | 'Maths', number>();
  for (const q of bd) {
    const sub = normalizeSectionShort(q.section || q.sectionId);
    if (!sub) continue;
    const t =
      q.firstVisitAtSec !== undefined && q.firstVisitAtSec !== null && Number.isFinite(Number(q.firstVisitAtSec))
        ? Number(q.firstVisitAtSec)
        : q.answeredAtElapsedSec !== undefined && q.answeredAtElapsedSec !== null && Number.isFinite(Number(q.answeredAtElapsedSec))
          ? Number(q.answeredAtElapsedSec)
          : null;
    if (t === null) continue;
    const prev = firstSeen.get(sub);
    if (prev === undefined || t < prev) {
      firstSeen.set(sub, t);
    }
  }

  if (firstSeen.size < 2) return null;
  const ordered = Array.from(firstSeen.entries())
    .sort((a, b) => a[1] - b[1])
    .map(([sub]) => sub);
  return ordered.join(' → ');
}

function computeHour3Accuracy(attempt: AttemptRecord): number | null {
  const bd = Array.isArray(attempt.questionBreakdown) ? attempt.questionBreakdown : [];
  let correct = 0;
  let attempted = 0;
  for (const q of bd) {
    const t = q.answeredAtElapsedSec;
    if (t === undefined || t === null || !Number.isFinite(Number(t))) continue;
    if (Number(t) >= 7200) {
      if (q.status === 'correct') {
        correct++;
        attempted++;
      } else if (q.status === 'wrong') {
        attempted++;
      }
    }
  }
  if (attempted === 0) return null;
  return Math.round((correct / attempted) * 100);
}

function computeAttemptNegativeMarks(attempt: AttemptRecord): number {
  if (Number.isFinite(Number(attempt.negativeMarksLost)) && Number(attempt.negativeMarksLost) > 0) {
    return Math.round(Number(attempt.negativeMarksLost));
  }
  const bd = Array.isArray(attempt.questionBreakdown) ? attempt.questionBreakdown : [];
  let neg = 0;
  for (const q of bd) {
    if (q.status === 'wrong') {
      const m = Number(q.marks);
      neg += Number.isFinite(m) && m < 0 ? Math.abs(m) : 1;
    }
  }
  return Math.round(neg);
}

export function computeRecurringBleederRadar(
  recentFullMocks: AttemptRecord[],
  mistakeVaultRecords: MistakeVaultRecord[] = [],
  metaByTestId: Record<string, CrossMockTestMeta> = {},
  minLosses = 3,
): RecurringBleederItem[] {
  const lastThree = recentFullMocks
    .slice()
    .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))
    .slice(0, 3);
  if (lastThree.length === 0) return [];

  const attemptIds = new Set(lastThree.map((a) => a.attemptId));
  const testIds = new Set(lastThree.map((a) => a.testId));

  const chapterLoss = new Map<string, { losses: number; mocks: Set<string> }>();
  const subtopicLoss = new Map<string, { losses: number; mocks: Set<string> }>();
  const tagLoss = new Map<MistakeTag, { losses: number; mocks: Set<string> }>();

  const bump = (map: Map<string, { losses: number; mocks: Set<string> }>, key: string, mockKey: string) => {
    const norm = key.trim();
    if (!norm) return;
    const prev = map.get(norm) || { losses: 0, mocks: new Set<string>() };
    prev.losses++;
    prev.mocks.add(mockKey);
    map.set(norm, prev);
  };

  // Count losses from questionBreakdown using test metadata chapter/subtopic maps
  const countedQuestionKeys = new Set<string>();
  for (const att of lastThree) {
    const meta = metaByTestId[att.testId];
    const bd = Array.isArray(att.questionBreakdown) ? att.questionBreakdown : [];
    for (const q of bd) {
      if (q.status !== 'wrong') continue;
      const qKey = `${att.attemptId}::${q.id}`;
      const chapter = meta?.chapterByQId?.[String(q.id)] || '';
      const subtopic = meta?.subtopicByQId?.[String(q.id)] || '';
      if (chapter) {
        bump(chapterLoss, chapter, att.attemptId);
        countedQuestionKeys.add(`${qKey}::ch`);
      }
      if (subtopic) {
        bump(subtopicLoss, subtopic, att.attemptId);
        countedQuestionKeys.add(`${qKey}::st`);
      }
    }
  }

  // Enrich from Mistake Vault snapshots tied to those recent 3 mocks
  for (const rec of mistakeVaultRecords || []) {
    const matchesAttempt = rec.attemptId && attemptIds.has(rec.attemptId);
    const matchesTest = testIds.has(rec.testId);
    if (!matchesAttempt && !matchesTest) continue;
    const mockKey = rec.attemptId || rec.testId;
    const qKey = `${mockKey}::${rec.qId}`;

    if (rec.chapter && !countedQuestionKeys.has(`${qKey}::ch`)) {
      bump(chapterLoss, rec.chapter, mockKey);
    }
    if (rec.subtopic && !countedQuestionKeys.has(`${qKey}::st`)) {
      bump(subtopicLoss, rec.subtopic, mockKey);
    }
    const prevTag = tagLoss.get(rec.mistakeTag) || { losses: 0, mocks: new Set<string>() };
    prevTag.losses++;
    prevTag.mocks.add(mockKey);
    tagLoss.set(rec.mistakeTag, prevTag);
  }

  const flagged: RecurringBleederItem[] = [];
  for (const [label, stats] of chapterLoss.entries()) {
    if (stats.losses >= minLosses) {
      flagged.push({
        kind: 'chapter',
        key: `ch:${label}`,
        label,
        losses: stats.losses,
        mockCount: stats.mocks.size,
      });
    }
  }
  for (const [label, stats] of subtopicLoss.entries()) {
    if (stats.losses >= minLosses) {
      flagged.push({
        kind: 'subtopic',
        key: `st:${label}`,
        label,
        losses: stats.losses,
        mockCount: stats.mocks.size,
      });
    }
  }
  for (const [tag, stats] of tagLoss.entries()) {
    if (stats.losses >= minLosses) {
      flagged.push({
        kind: 'tag',
        key: `tag:${tag}`,
        label: getMistakeTagLabel(tag),
        losses: stats.losses,
        mockCount: stats.mocks.size,
      });
    }
  }

  return flagged.sort((a, b) => b.losses - a.losses || b.mockCount - a.mockCount || a.label.localeCompare(b.label));
}

export function computeCrossMockIntelligence(
  fullMockAttempts: AttemptRecord[],
  metaByTestId: Record<string, CrossMockTestMeta> = {},
  mistakeVaultRecords: MistakeVaultRecord[] = [],
): CrossMockIntelligenceReport {
  const sorted = (fullMockAttempts || [])
    .filter((a) => a && !a.redoMode)
    .slice()
    .sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));

  const trendPoints: PercentileTrendPoint[] = sorted.map((att, idx) => {
    const meta = metaByTestId[att.testId];
    const sb = meta?.shiftMeta
      ? interpolateShiftMetaPercentile(att.score, att.maxScore, meta.shiftMeta, meta.analytics as never)
      : null;
    const rawTitle = meta?.title || att.testId;
    const dateStr = att.timestamp ? String(att.timestamp).slice(5, 10) : `M${idx + 1}`;
    return {
      attemptId: att.attemptId,
      testId: att.testId,
      title: rawTitle,
      shortLabel: `M${idx + 1} (${dateStr})`,
      timestamp: att.timestamp,
      score: att.score,
      maxScore: att.maxScore,
      accuracy: att.accuracy,
      percentile: sb ? sb.percentile : null,
      formattedPercentile: sb ? sb.formattedPercentile : null,
      crlRank: sb ? sb.crlRank : null,
      negativeMarks: computeAttemptNegativeMarks(att),
      hour3Accuracy: computeHour3Accuracy(att),
    };
  });

  const hasShiftPercentiles = trendPoints.filter((p) => p.percentile !== null).length >= 2;

  // Best Subject-Order Finder (unlocks at >= 3 mocks)
  const subjectOrders: SubjectOrderStat[] = [];
  if (sorted.length >= 3) {
    const seqMap = new Map<string, { scores: number[]; accs: number[] }>();
    for (const att of sorted) {
      const seq = detectSubjectSequence(att);
      if (!seq) continue;
      const cur = seqMap.get(seq) || { scores: [], accs: [] };
      cur.scores.push(att.score);
      cur.accs.push(att.accuracy);
      seqMap.set(seq, cur);
    }
    for (const [sequence, vals] of seqMap.entries()) {
      const avgScore = Math.round((vals.scores.reduce((a, b) => a + b, 0) / vals.scores.length) * 10) / 10;
      const avgAccuracy = Math.round((vals.accs.reduce((a, b) => a + b, 0) / vals.accs.length) * 10) / 10;
      subjectOrders.push({
        sequence,
        attempts: vals.scores.length,
        avgScore,
        avgAccuracy,
        bestScore: Math.max(...vals.scores),
      });
    }
    subjectOrders.sort((a, b) => b.avgScore - a.avgScore || b.avgAccuracy - a.avgAccuracy);
  }

  const recurringBleeders = computeRecurringBleederRadar(sorted, mistakeVaultRecords, metaByTestId, 3);

  const hour3Valid = trendPoints.filter((p) => p.hour3Accuracy !== null);
  const hour3Delta =
    hour3Valid.length >= 2
      ? Math.round((hour3Valid[hour3Valid.length - 1].hour3Accuracy! - hour3Valid[0].hour3Accuracy!) * 10) / 10
      : null;

  const negativeMarksDelta =
    trendPoints.length >= 2
      ? trendPoints[trendPoints.length - 1].negativeMarks - trendPoints[0].negativeMarks
      : null;

  return {
    mockCount: sorted.length,
    trendPoints,
    hasShiftPercentiles,
    subjectOrders,
    bestSubjectOrder: subjectOrders[0] || null,
    recurringBleeders,
    hour3Delta,
    negativeMarksDelta,
  };
}
