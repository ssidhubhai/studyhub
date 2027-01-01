import type { AttemptBreakdownEntry, AttemptRecord } from './db';

export type ProgressRangeId = 'today' | '7d' | '30d' | 'all';

export interface ProgressManifestMeta {
  id: string;
  subject?: string;
  title?: string;
  examMode?: string;
  type?: string;
}

export interface ProgressDailyBucket {
  date: string; // YYYY-MM-DD (local calendar day)
  label: string; // e.g., "Dec 31"
  shortDay: string; // e.g., "Wed"
  solved: number;
  correct: number;
  wrong: number;
  unattempted: number;
  accuracy: number;
  timeSec: number;
  testsCount: number;
}

export interface ProgressSubjectRow {
  key: string;
  subject: string;
  isSubRow?: boolean;
  isPastFallback?: boolean;
  solved: number;
  correct: number;
  wrong: number;
  unattempted: number;
  accuracy: number;
  netMarks: number;
  timeSec: number;
  avgTimePerQSec: number;
}

export interface ProgressRangeSummary {
  range: ProgressRangeId;
  solved: number;
  uniqueSolved: number;
  correct: number;
  wrong: number;
  unattempted: number;
  encountered: number;
  accuracy: number;
  timeSec: number;
  attemptsCount: number;
  dailySeries: ProgressDailyBucket[];
  activeDays: ProgressDailyBucket[];
  subjectRows: ProgressSubjectRow[];
}

export interface ProgressTrackerReport {
  todayKey: string;
  todaySolved: number;
  todayCorrect: number;
  todayWrong: number;
  todayUnattempted: number;
  todayEncountered: number;
  todayAccuracy: number;
  todayTimeSec: number;
  totalSolved: number;
  uniqueSolved: number;
  totalCorrect: number;
  totalWrong: number;
  totalUnattempted: number;
  overallAccuracy: number;
  totalTimeSec: number;
  totalAttempts: number;
  last7Days: ProgressDailyBucket[];
  last14Days: ProgressDailyBucket[];
  last30Days: ProgressDailyBucket[];
  allActiveDays: ProgressDailyBucket[];
  subjectRows: ProgressSubjectRow[];
}

type AttemptInput = Record<string, AttemptRecord[]> | AttemptRecord[] | null | undefined;

interface NormalizedSubjectInfo {
  major: 'Physics' | 'Chemistry' | 'Mathematics' | 'Full Mock' | 'Other';
  subLabel?: string;
}

const MAJOR_SUBJECT_ORDER = ['Physics', 'Chemistry', 'Mathematics', 'Full Mock (Past)', 'Other'];
const DAY_SHORT_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_SHORT_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function toLocalDateKey(input: string | number | Date | null | undefined): string {
  let d: Date;
  if (input instanceof Date) {
    d = input;
  } else if (typeof input === 'number' || typeof input === 'string') {
    d = new Date(input);
  } else {
    return '';
  }
  if (!Number.isFinite(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatShortDateLabel(dateKey: string): { label: string; shortDay: string } {
  const parts = String(dateKey || '').split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return { label: dateKey, shortDay: '' };
  }
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return {
    label: `${MONTH_SHORT_NAMES[d.getMonth()] || ''} ${d.getDate()}`.trim(),
    shortDay: DAY_SHORT_NAMES[d.getDay()] || '',
  };
}

export function normalizeProgressSubject(raw: unknown): NormalizedSubjectInfo {
  const s = String(raw || '').trim();
  const low = s.toLowerCase();
  if (!low) return { major: 'Other' };
  if (low.includes('full mock') || low === 'full-mock' || low === 'mock' || low.includes('pyp')) {
    return { major: 'Full Mock' };
  }
  if (low.includes('organic') && !low.includes('inorganic') && !low.includes('physical')) {
    return { major: 'Chemistry', subLabel: 'Organic Chemistry' };
  }
  if (low.includes('physical') && low.includes('inorganic')) {
    return { major: 'Chemistry', subLabel: 'Physical & Inorganic' };
  }
  if (low.includes('inorganic')) {
    return { major: 'Chemistry', subLabel: 'Physical & Inorganic' };
  }
  if (low.includes('physical')) {
    return { major: 'Chemistry', subLabel: 'Physical & Inorganic' };
  }
  if (low.includes('chem')) {
    return { major: 'Chemistry' };
  }
  if (low.includes('phys') || low.includes('electro') || low.includes('magnet') || low.includes('optic') || low.includes('kinemat') || low.includes('mechanics') || low.includes('modern')) {
    return { major: 'Physics' };
  }
  if (low.includes('math') || low.includes('calcul') || low.includes('algebra') || low.includes('integr') || low.includes('trigo') || low.includes('vector') || low.includes('matrix') || low.includes('conic') || low.includes('probab')) {
    return { major: 'Mathematics' };
  }
  return { major: 'Other' };
}

function calcAccuracy(correct: number, wrong: number): number {
  const denom = correct + wrong;
  if (denom <= 0) return 0;
  return Math.round((correct / denom) * 1000) / 10;
}

function flattenAttempts(attemptsInput: AttemptInput): AttemptRecord[] {
  if (!attemptsInput) return [];
  if (Array.isArray(attemptsInput)) {
    return attemptsInput.filter((a): a is AttemptRecord => Boolean(a && typeof a === 'object'));
  }
  const out: AttemptRecord[] = [];
  for (const list of Object.values(attemptsInput)) {
    if (!Array.isArray(list)) continue;
    for (const a of list) {
      if (a && typeof a === 'object') out.push(a);
    }
  }
  return out;
}

function buildManifestLookup(manifestItems?: ProgressManifestMeta[] | null): Map<string, ProgressManifestMeta> {
  const map = new Map<string, ProgressManifestMeta>();
  if (!Array.isArray(manifestItems)) return map;
  for (const item of manifestItems) {
    if (item && item.id) {
      map.set(String(item.id), item);
    }
  }
  return map;
}

function getAttemptSubject(
  attempt: AttemptRecord & { subject?: string },
  manifestMap: Map<string, ProgressManifestMeta>,
): string {
  if (typeof attempt.subject === 'string' && attempt.subject.trim()) {
    return attempt.subject.trim();
  }
  const meta = manifestMap.get(String(attempt.testId || ''));
  if (meta?.subject && meta.subject.trim()) {
    return meta.subject.trim();
  }
  if (attempt.examMode === 'full-mock' || meta?.examMode === 'full-mock') {
    return 'Full Mock';
  }
  return '';
}

function resolveBreakdownQuestionSubject(q: AttemptBreakdownEntry): NormalizedSubjectInfo {
  const candidates = [
    q.subject,
    q.section,
    q.sectionId,
  ];
  for (const c of candidates) {
    const norm = normalizeProgressSubject(c);
    if (norm.major === 'Physics' || norm.major === 'Chemistry' || norm.major === 'Mathematics') {
      return norm;
    }
  }
  return { major: 'Other' };
}

function buildContiguousDailySeries(
  byDate: Map<string, ProgressDailyBucket>,
  days: number,
  nowDate: Date,
): ProgressDailyBucket[] {
  const out: ProgressDailyBucket[] = [];
  const base = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate());
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(base);
    d.setDate(base.getDate() - i);
    const key = toLocalDateKey(d);
    const existing = byDate.get(key);
    if (existing) {
      out.push(existing);
    } else {
      const { label, shortDay } = formatShortDateLabel(key);
      out.push({
        date: key,
        label,
        shortDay,
        solved: 0,
        correct: 0,
        wrong: 0,
        unattempted: 0,
        accuracy: 0,
        timeSec: 0,
        testsCount: 0,
      });
    }
  }
  return out;
}

interface SubjectAccum {
  key: string;
  subject: string;
  isSubRow?: boolean;
  isPastFallback?: boolean;
  correct: number;
  wrong: number;
  unattempted: number;
  netMarks: number;
  timeSec: number;
  timedQuestions: number;
}

function ensureAccum(
  map: Map<string, SubjectAccum>,
  key: string,
  subject: string,
  opts?: { isSubRow?: boolean; isPastFallback?: boolean },
): SubjectAccum {
  let acc = map.get(key);
  if (!acc) {
    acc = {
      key,
      subject,
      ...(opts?.isSubRow ? { isSubRow: true } : {}),
      ...(opts?.isPastFallback ? { isPastFallback: true } : {}),
      correct: 0,
      wrong: 0,
      unattempted: 0,
      netMarks: 0,
      timeSec: 0,
      timedQuestions: 0,
    };
    map.set(key, acc);
  }
  return acc;
}

function finalizeSubjectRows(
  majorMap: Map<string, SubjectAccum>,
  chemSubMap: Map<string, SubjectAccum>,
): ProgressSubjectRow[] {
  const toRow = (a: SubjectAccum): ProgressSubjectRow => {
    const solved = a.correct + a.wrong;
    const avgDenom = a.timedQuestions > 0 ? a.timedQuestions : solved;
    return {
      key: a.key,
      subject: a.subject,
      ...(a.isSubRow ? { isSubRow: true } : {}),
      ...(a.isPastFallback ? { isPastFallback: true } : {}),
      solved,
      correct: a.correct,
      wrong: a.wrong,
      unattempted: a.unattempted,
      accuracy: calcAccuracy(a.correct, a.wrong),
      netMarks: Math.round(a.netMarks * 100) / 100,
      timeSec: Math.round(a.timeSec),
      avgTimePerQSec: avgDenom > 0 && a.timeSec > 0 ? Math.round((a.timeSec / avgDenom) * 10) / 10 : 0,
    };
  };

  const keys = Array.from(majorMap.keys()).sort((a, b) => {
    const ia = MAJOR_SUBJECT_ORDER.indexOf(a);
    const ib = MAJOR_SUBJECT_ORDER.indexOf(b);
    if (ia >= 0 && ib >= 0) return ia - ib;
    if (ia >= 0) return -1;
    if (ib >= 0) return 1;
    return a.localeCompare(b);
  });

  const rows: ProgressSubjectRow[] = [];
  for (const key of keys) {
    const acc = majorMap.get(key)!;
    const row = toRow(acc);
    if (row.solved === 0 && row.unattempted === 0) continue;
    rows.push(row);
    if (key === 'Chemistry' && chemSubMap.size > 0) {
      const subOrder = ['Organic Chemistry', 'Physical & Inorganic'];
      const subKeys = Array.from(chemSubMap.keys()).sort((a, b) => {
        const ia = subOrder.indexOf(a);
        const ib = subOrder.indexOf(b);
        if (ia >= 0 && ib >= 0) return ia - ib;
        return a.localeCompare(b);
      });
      for (const sk of subKeys) {
        const subRow = toRow(chemSubMap.get(sk)!);
        if (subRow.solved === 0 && subRow.unattempted === 0) continue;
        rows.push(subRow);
      }
    }
  }
  return rows;
}

function aggregateAttempts(
  attempts: Array<AttemptRecord & { subject?: string }>,
  manifestMap: Map<string, ProgressManifestMeta>,
  nowDate: Date,
) {
  const byDate = new Map<string, ProgressDailyBucket>();
  const majorMap = new Map<string, SubjectAccum>();
  const chemSubMap = new Map<string, SubjectAccum>();
  const uniqueSolvedKeys = new Set<string>();

  let totalCorrect = 0;
  let totalWrong = 0;
  let totalUnattempted = 0;
  let totalTimeSec = 0;

  for (const att of attempts) {
    const correct = Math.max(0, Math.round(Number(att.correct) || 0));
    const wrong = Math.max(0, Math.round(Number(att.wrong) || 0));
    const unattempted = Math.max(0, Math.round(Number(att.unattempted) || 0));
    const timeSec = Math.max(0, Math.round(Number(att.timeSpentSeconds) || 0));
    const score = Number.isFinite(Number(att.score)) ? Number(att.score) : 0;

    totalCorrect += correct;
    totalWrong += wrong;
    totalUnattempted += unattempted;
    totalTimeSec += timeSec;

    // Daily bucket grouped by local calendar day from attempt.timestamp
    const dateKey = toLocalDateKey(att.timestamp);
    if (dateKey) {
      let bucket = byDate.get(dateKey);
      if (!bucket) {
        const { label, shortDay } = formatShortDateLabel(dateKey);
        bucket = {
          date: dateKey,
          label,
          shortDay,
          solved: 0,
          correct: 0,
          wrong: 0,
          unattempted: 0,
          accuracy: 0,
          timeSec: 0,
          testsCount: 0,
        };
        byDate.set(dateKey, bucket);
      }
      bucket.correct += correct;
      bucket.wrong += wrong;
      bucket.unattempted += unattempted;
      bucket.solved = bucket.correct + bucket.wrong;
      bucket.accuracy = calcAccuracy(bucket.correct, bucket.wrong);
      bucket.timeSec += timeSec;
      bucket.testsCount += 1;
    }

    // Track unique solved questions where questionBreakdown exists
    const bd = Array.isArray(att.questionBreakdown) ? att.questionBreakdown : [];
    for (const q of bd) {
      if (q && (q.status === 'correct' || q.status === 'wrong')) {
        uniqueSolvedKeys.add(`${att.testId}__${q.id}`);
      }
    }

    // Subject attribution with full backward compatibility
    const rawSub = getAttemptSubject(att, manifestMap);
    const normSub = normalizeProgressSubject(rawSub);
    const isFullMock =
      normSub.major === 'Full Mock' || att.examMode === 'full-mock';

    if (isFullMock) {
      // Split Full Mock by per-question subject / section when available
      const hasSplitSubject =
        bd.length > 0 &&
        bd.some((q) => {
          const qs = resolveBreakdownQuestionSubject(q);
          return qs.major === 'Physics' || qs.major === 'Chemistry' || qs.major === 'Mathematics';
        });

      if (hasSplitSubject) {
        let splitCountedCorrect = 0;
        let splitCountedWrong = 0;
        let splitCountedUnatt = 0;
        for (const q of bd) {
          if (!q) continue;
          const qs = resolveBreakdownQuestionSubject(q);
          const bucketName =
            qs.major === 'Physics' || qs.major === 'Chemistry' || qs.major === 'Mathematics'
              ? qs.major
              : 'Full Mock (Past)';
          const acc = ensureAccum(
            majorMap,
            bucketName,
            bucketName,
            bucketName === 'Full Mock (Past)' ? { isPastFallback: true } : undefined,
          );
          if (q.status === 'correct') {
            acc.correct += 1;
            splitCountedCorrect += 1;
          } else if (q.status === 'wrong') {
            acc.wrong += 1;
            splitCountedWrong += 1;
          } else if (q.status === 'unattempted') {
            acc.unattempted += 1;
            splitCountedUnatt += 1;
          }
          if (Number.isFinite(Number(q.marks))) {
            acc.netMarks += Number(q.marks);
          }
          const qt = Math.max(0, Number(q.timeSpentSec) || 0);
          if (qt > 0) {
            acc.timeSec += qt;
            if (q.status === 'correct' || q.status === 'wrong') {
              acc.timedQuestions += 1;
            }
          } else if (q.status === 'correct' || q.status === 'wrong') {
            acc.timedQuestions += 0;
          }
        }
        // Zero dropped questions: if attempt totals exceed breakdown entries, assign remainder to Full Mock (Past)
        const remC = Math.max(0, correct - splitCountedCorrect);
        const remW = Math.max(0, wrong - splitCountedWrong);
        const remU = Math.max(0, unattempted - splitCountedUnatt);
        if (remC > 0 || remW > 0 || remU > 0) {
          const pastAcc = ensureAccum(majorMap, 'Full Mock (Past)', 'Full Mock (Past)', { isPastFallback: true });
          pastAcc.correct += remC;
          pastAcc.wrong += remW;
          pastAcc.unattempted += remU;
        }
      } else {
        // Older Full Mock missing per-question subject metadata — keep 100% of totals!
        const pastAcc = ensureAccum(majorMap, 'Full Mock (Past)', 'Full Mock (Past)', { isPastFallback: true });
        pastAcc.correct += correct;
        pastAcc.wrong += wrong;
        pastAcc.unattempted += unattempted;
        pastAcc.netMarks += score;
        pastAcc.timeSec += timeSec;
        pastAcc.timedQuestions += correct + wrong;
      }
    } else {
      const targetKey = normSub.major === 'Other' ? 'Other' : normSub.major;
      const acc = ensureAccum(majorMap, targetKey, targetKey);
      acc.correct += correct;
      acc.wrong += wrong;
      acc.unattempted += unattempted;
      acc.netMarks += score;
      acc.timeSec += timeSec;
      acc.timedQuestions += correct + wrong;

      if (targetKey === 'Chemistry' && normSub.subLabel) {
        const subAcc = ensureAccum(chemSubMap, normSub.subLabel, normSub.subLabel, { isSubRow: true });
        subAcc.correct += correct;
        subAcc.wrong += wrong;
        subAcc.unattempted += unattempted;
        subAcc.netMarks += score;
        subAcc.timeSec += timeSec;
        subAcc.timedQuestions += correct + wrong;
      }
    }
  }

  const allActiveDays = Array.from(byDate.values()).sort((a, b) => b.date.localeCompare(a.date));
  const last7Days = buildContiguousDailySeries(byDate, 7, nowDate);
  const last14Days = buildContiguousDailySeries(byDate, 14, nowDate);
  const last30Days = buildContiguousDailySeries(byDate, 30, nowDate);
  const subjectRows = finalizeSubjectRows(majorMap, chemSubMap);

  return {
    totalSolved: totalCorrect + totalWrong,
    uniqueSolved: uniqueSolvedKeys.size > 0 ? uniqueSolvedKeys.size : totalCorrect + totalWrong,
    totalCorrect,
    totalWrong,
    totalUnattempted,
    overallAccuracy: calcAccuracy(totalCorrect, totalWrong),
    totalTimeSec,
    totalAttempts: attempts.length,
    byDate,
    allActiveDays,
    last7Days,
    last14Days,
    last30Days,
    subjectRows,
  };
}

export function computeStudentProgress(
  attemptsInput: AttemptInput,
  manifestItems?: ProgressManifestMeta[] | null,
  options?: { now?: Date | number | string },
): ProgressTrackerReport {
  const nowDate =
    options?.now instanceof Date
      ? options.now
      : options?.now !== undefined
        ? new Date(options.now)
        : new Date();
  const safeNow = Number.isFinite(nowDate.getTime()) ? nowDate : new Date();
  const todayKey = toLocalDateKey(safeNow);

  const attempts = flattenAttempts(attemptsInput);
  const manifestMap = buildManifestLookup(manifestItems);
  const agg = aggregateAttempts(attempts, manifestMap, safeNow);
  const todayBucket = agg.byDate.get(todayKey);

  return {
    todayKey,
    todaySolved: todayBucket ? todayBucket.solved : 0,
    todayCorrect: todayBucket ? todayBucket.correct : 0,
    todayWrong: todayBucket ? todayBucket.wrong : 0,
    todayUnattempted: todayBucket ? todayBucket.unattempted : 0,
    todayEncountered: todayBucket
      ? todayBucket.correct + todayBucket.wrong + todayBucket.unattempted
      : 0,
    todayAccuracy: todayBucket ? todayBucket.accuracy : 0,
    todayTimeSec: todayBucket ? todayBucket.timeSec : 0,
    totalSolved: agg.totalSolved,
    uniqueSolved: agg.uniqueSolved,
    totalCorrect: agg.totalCorrect,
    totalWrong: agg.totalWrong,
    totalUnattempted: agg.totalUnattempted,
    overallAccuracy: agg.overallAccuracy,
    totalTimeSec: agg.totalTimeSec,
    totalAttempts: agg.totalAttempts,
    last7Days: agg.last7Days,
    last14Days: agg.last14Days,
    last30Days: agg.last30Days,
    allActiveDays: agg.allActiveDays,
    subjectRows: agg.subjectRows,
  };
}

export function computeProgressRangeSummary(
  attemptsInput: AttemptInput,
  manifestItems: ProgressManifestMeta[] | null | undefined,
  range: ProgressRangeId,
  options?: { now?: Date | number | string },
): ProgressRangeSummary {
  const nowDate =
    options?.now instanceof Date
      ? options.now
      : options?.now !== undefined
        ? new Date(options.now)
        : new Date();
  const safeNow = Number.isFinite(nowDate.getTime()) ? nowDate : new Date();
  const todayKey = toLocalDateKey(safeNow);

  const dayStart = new Date(safeNow.getFullYear(), safeNow.getMonth(), safeNow.getDate());
  let cutoffKey = '';
  if (range === 'today') {
    cutoffKey = todayKey;
  } else if (range === '7d') {
    const d = new Date(dayStart);
    d.setDate(dayStart.getDate() - 6);
    cutoffKey = toLocalDateKey(d);
  } else if (range === '30d') {
    const d = new Date(dayStart);
    d.setDate(dayStart.getDate() - 29);
    cutoffKey = toLocalDateKey(d);
  }

  const allAttempts = flattenAttempts(attemptsInput);
  const filtered =
    range === 'all'
      ? allAttempts
      : allAttempts.filter((att) => {
          const k = toLocalDateKey(att.timestamp);
          return k && k >= cutoffKey && k <= todayKey;
        });

  const manifestMap = buildManifestLookup(manifestItems);
  const agg = aggregateAttempts(filtered, manifestMap, safeNow);

  const dailySeries =
    range === 'today'
      ? buildContiguousDailySeries(agg.byDate, 1, safeNow)
      : range === '7d'
        ? agg.last7Days
        : range === '30d'
          ? agg.last30Days
          : agg.allActiveDays.slice().reverse().slice(-30);

  return {
    range,
    solved: agg.totalSolved,
    uniqueSolved: agg.uniqueSolved,
    correct: agg.totalCorrect,
    wrong: agg.totalWrong,
    unattempted: agg.totalUnattempted,
    encountered: agg.totalCorrect + agg.totalWrong + agg.totalUnattempted,
    accuracy: agg.overallAccuracy,
    timeSec: agg.totalTimeSec,
    attemptsCount: agg.totalAttempts,
    dailySeries,
    activeDays: agg.allActiveDays,
    subjectRows: agg.subjectRows,
  };
}

export function formatTrackerDuration(sec: number): string {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  if (s === 0) return '0m';
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) return m > 0 ? `${h}h ${m}m` : `${h}h`;
  if (m > 0) return rem > 0 && m < 10 ? `${m}m ${rem}s` : `${m}m`;
  return `${rem}s`;
}
