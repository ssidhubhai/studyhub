import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  FileDown,
  GitCompare,
  Play,
  RotateCcw,
  Zap,
} from 'lucide-react';
import type { RevisionVaultItem } from '../lib/db';
import type { MistakeTag } from '../lib/mistake-tags';
import {
  buildMistakeVaultId,
  getDebriefRemainingCount,
  loadDebriefSession,
  type DebriefSessionRecord,
  type MistakeVaultRecord,
} from '../lib/mistake-vault';
import {
  buildDebriefPriorityIds,
  computeAnswerSwitchAudit,
  computeAttemptTimelineStrip,
  computeChapterActionBuckets,
  computeHourlyStaminaSplit,
  computeNegativeMarkClassifier,
  computeNetNegatives,
  computePostMockPrescription,
  computeQuestionSelectionIQ,
  computeRecoverableMarks,
  computeRoundStrategyReplay,
  computeSubjectDifficultyHeatmap,
  computeSubjectSectionMatrix,
  computeTiltDominoStreaks,
  computeWhatIfSimulation,
  interpolateShiftMetaPercentile,
  isFullMockTest,
  type ForensicQuestionLike,
  type WhatIfToggles,
} from '../lib/analytics-helpers';
import { formatClock } from '../lib/render-utils';
import type { SolutionQuestionData } from './SolutionCard';
import { ReportSolutionsList } from './ReportSolutionsList';
import { VerdictTab } from './report/VerdictTab';
import { MatrixTab } from './report/MatrixTab';
import { ForensicsTab } from './report/ForensicsTab';
import { ReviewTab } from './report/ReviewTab';
import { DebriefPlayer } from './DebriefPlayer';

function formatCompactDuration(totalSec: number): string {
  const safe = Math.max(0, Math.round(Number(totalSec) || 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) return `${hrs}h ${mins}m ${secs}s`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

type ReportTabId = 'verdict' | 'matrix' | 'forensics' | 'review';

export interface PerformanceReportProps {
  testId?: string;
  testTitle: string;
  testSubject: string;
  attemptMetaText: string;
  subtitleText: string;
  attemptId: string;
  score: number;
  maxScore: number;
  accuracy: number;
  correct: number;
  wrong: number;
  unattempted: number;
  timeSpentSeconds: number;
  totalDurationSec?: number;
  perQuestionLimitSec: number;
  isVirtual: boolean;
  isFullMock?: boolean;
  isNonStandard?: boolean;
  focusLossCount?: number;
  canCompare: boolean;
  wrongSkippedCount: number;
  wrongOnlyCount: number;
  shiftMeta?: unknown;
  analytics?: unknown;
  questions: SolutionQuestionData[];
  starredIds: string[];
  mistakeTagByQuestionId: Record<string, MistakeTag>;
  mistakeVaultRecords?: MistakeVaultRecord[];
  notesValue: string;
  scrollRoot: HTMLElement | null;
  onBack: () => void;
  onSavePdf?: () => void;
  onReattempt: () => void;
  onRedoWrongSkipped?: () => void;
  onRedoWrongOnly?: () => void;
  onCompare?: () => void;
  onSaveNotes: (notes: string) => void;
  onToggleStar: (question: SolutionQuestionData) => void;
  onToggleMistakeTag: (question: SolutionQuestionData, tag: MistakeTag) => void;
  onSaveMistakeRecord?: (record: MistakeVaultRecord) => Promise<void> | void;
  onSendToRecall?: (record: MistakeVaultRecord) => Promise<void> | void;
  onSendQuestionToRecall?: (question: SolutionQuestionData, tag: MistakeTag) => Promise<void> | void;
  initialDebriefSession?: DebriefSessionRecord | null;
  onDebriefSessionChange?: (session: DebriefSessionRecord | null) => void;
  onOpenMistakeVault?: () => void;
  onSaveConcept?: (item: RevisionVaultItem) => Promise<void> | void;
  onExportMistakeLog?: () => void;
  onDiagramClick?: (target: HTMLElement) => void;
}

const DEBRIEF_DURATION_SEC = 15 * 60;

export const PerformanceReport: React.FC<PerformanceReportProps> = ({
  testId = '',
  testTitle,
  testSubject,
  attemptMetaText,
  subtitleText,
  attemptId,
  score,
  maxScore,
  accuracy,
  correct,
  wrong,
  unattempted,
  timeSpentSeconds,
  totalDurationSec,
  perQuestionLimitSec,
  isVirtual,
  isFullMock,
  isNonStandard = false,
  focusLossCount = 0,
  canCompare,
  wrongSkippedCount,
  wrongOnlyCount,
  shiftMeta,
  analytics,
  questions,
  starredIds,
  mistakeTagByQuestionId,
  mistakeVaultRecords = [],
  notesValue,
  scrollRoot,
  onBack,
  onSavePdf,
  onReattempt,
  onRedoWrongSkipped,
  onRedoWrongOnly,
  onCompare,
  onSaveNotes,
  onToggleStar,
  onToggleMistakeTag,
  onSaveMistakeRecord,
  onSendToRecall,
  onSendQuestionToRecall,
  initialDebriefSession,
  onDebriefSessionChange,
  onOpenMistakeVault,
  onSaveConcept,
  onExportMistakeLog,
  onDiagramClick,
}) => {
  const [activeTab, setActiveTab] = useState<ReportTabId>('verdict');
  const [reviewFilter, setReviewFilter] = useState<string>('all');
  const [practiceFilter, setPracticeFilter] = useState<string>('all');
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [chapterFilter, setChapterFilter] = useState<string>('');
  const [notesDraft, setNotesDraft] = useState<string>(notesValue || '');
  const [whatIfToggles, setWhatIfToggles] = useState<WhatIfToggles>({
    fixSillyPct: 0,
    dropWildGuesses: false,
    captureUnattemptedEasyPct: 0,
  });

  // 15-Min Debrief Player overlay state
  const [debriefActive, setDebriefActive] = useState<boolean>(false);
  const [debriefPaused, setDebriefPaused] = useState<boolean>(false);
  const [debriefRemainingSec, setDebriefRemainingSec] = useState<number>(DEBRIEF_DURATION_SEC);
  const [debriefOverlayOpen, setDebriefOverlayOpen] = useState<boolean>(false);
  const [debriefSession, setDebriefSession] = useState<DebriefSessionRecord | null>(
    () => initialDebriefSession ?? loadDebriefSession(attemptId),
  );

  useEffect(() => {
    setNotesDraft(notesValue || '');
  }, [attemptId, notesValue]);

  useEffect(() => {
    setActiveTab('verdict');
    setReviewFilter('all');
    setPracticeFilter('all');
    setSubjectFilter('all');
    setChapterFilter('');
    setDebriefActive(false);
    setDebriefPaused(false);
    setDebriefOverlayOpen(false);
    setDebriefRemainingSec(DEBRIEF_DURATION_SEC);
    setDebriefSession(initialDebriefSession ?? loadDebriefSession(attemptId));
    setWhatIfToggles({ fixSillyPct: 0, dropWildGuesses: false, captureUnattemptedEasyPct: 0 });
  }, [attemptId, initialDebriefSession]);

  useEffect(() => {
    if (!debriefActive || debriefPaused || debriefRemainingSec <= 0) return;
    const id = window.setInterval(() => {
      setDebriefRemainingSec((prev) => {
        if (prev <= 1) {
          setDebriefPaused(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [debriefActive, debriefPaused, debriefRemainingSec]);

  const effectiveIsFullMock = useMemo(() => {
    if (isVirtual) return false;
    if (typeof isFullMock === 'boolean') return isFullMock;
    return isFullMockTest({ shiftMeta, subject: testSubject });
  }, [isVirtual, isFullMock, shiftMeta, testSubject]);

  const forensicQs = questions as unknown as ForensicQuestionLike[];

  const practiceStats = useMemo(() => {
    const totalQ = questions.length;
    const avgSec = totalQ > 0 ? Math.round((Number(timeSpentSeconds) || 0) / totalQ) : 0;
    const starredSet = new Set(starredIds);
    let starred = 0;
    let wrongCnt = 0;
    let unattemptedCnt = 0;
    let correctCnt = 0;
    for (const q of questions) {
      if (q.status === 'correct') correctCnt++;
      else if (q.status === 'wrong') wrongCnt++;
      else if (q.status === 'unattempted') unattemptedCnt++;
      if (starredSet.has(String(q.id)) || starredSet.has(`${q._sourceTestId || ''}__${q._sourceQId || q.id}`)) {
        starred++;
      }
    }
    return {
      totalQ,
      avgSec,
      correctCnt,
      wrongCnt,
      unattemptedCnt,
      starred,
    };
  }, [questions, starredIds, timeSpentSeconds]);

  const practiceFilteredQuestions = useMemo(() => {
    const starredSet = new Set(starredIds);
    return questions.filter((q) => {
      if (practiceFilter === 'wrong') return q.status === 'wrong';
      if (practiceFilter === 'unattempted') return q.status === 'unattempted';
      if (practiceFilter === 'correct') return q.status === 'correct';
      if (practiceFilter === 'starred') {
        return starredSet.has(String(q.id)) || starredSet.has(`${q._sourceTestId || ''}__${q._sourceQId || q.id}`);
      }
      return true;
    });
  }, [questions, starredIds, practiceFilter]);

  const scoreboard = useMemo(
    () =>
      interpolateShiftMetaPercentile(
        score,
        maxScore,
        shiftMeta as never,
        analytics as never,
      ),
    [score, maxScore, shiftMeta, analytics],
  );

  const netNegatives = useMemo(() => computeNetNegatives(forensicQs), [forensicQs]);
  const recoverable = useMemo(() => computeRecoverableMarks(forensicQs), [forensicQs]);
  const negativeClassifier = useMemo(
    () => computeNegativeMarkClassifier(forensicQs, perQuestionLimitSec),
    [forensicQs, perQuestionLimitSec],
  );
  const heatmap = useMemo(() => computeSubjectDifficultyHeatmap(forensicQs), [forensicQs]);
  const subjectMatrix = useMemo(
    () => computeSubjectSectionMatrix(forensicQs),
    [forensicQs],
  );
  const chapterBuckets = useMemo(
    () => computeChapterActionBuckets(forensicQs, perQuestionLimitSec),
    [forensicQs, perQuestionLimitSec],
  );
  const selectionIQ = useMemo(
    () => computeQuestionSelectionIQ(forensicQs, perQuestionLimitSec),
    [forensicQs, perQuestionLimitSec],
  );
  const strategyReplay = useMemo(() => computeRoundStrategyReplay(forensicQs), [forensicQs]);
  const tiltDetector = useMemo(() => computeTiltDominoStreaks(forensicQs), [forensicQs]);
  const timeline = useMemo(
    () =>
      computeAttemptTimelineStrip(
        forensicQs,
        Math.max(timeSpentSeconds || 0, totalDurationSec || 0),
        perQuestionLimitSec,
      ),
    [forensicQs, timeSpentSeconds, totalDurationSec, perQuestionLimitSec],
  );
  const hourlyStamina = useMemo(() => computeHourlyStaminaSplit(forensicQs), [forensicQs]);
  const switchAudit = useMemo(() => computeAnswerSwitchAudit(forensicQs), [forensicQs]);
  const prescription = useMemo(
    () => computePostMockPrescription(forensicQs, perQuestionLimitSec),
    [forensicQs, perQuestionLimitSec],
  );
  const debriefPriorityIds = useMemo(
    () => buildDebriefPriorityIds(forensicQs, perQuestionLimitSec),
    [forensicQs, perQuestionLimitSec],
  );

  const whatIfResult = useMemo(
    () =>
      computeWhatIfSimulation({
        baseScore: score,
        maxScore,
        questions: forensicQs,
        defaultLimitSec: perQuestionLimitSec,
        mistakeTagByQuestionId,
        toggles: whatIfToggles,
        shiftMeta: shiftMeta as never,
        fallbackAnalytics: analytics as never,
      }),
    [score, maxScore, forensicQs, perQuestionLimitSec, mistakeTagByQuestionId, whatIfToggles, shiftMeta, analytics],
  );

  const jumpToReview = (filterId: string) => {
    setChapterFilter('');
    setSubjectFilter('all');
    setReviewFilter(filterId || 'all');
    setActiveTab('review');
  };

  const jumpToChapter = (chapter: string) => {
    setReviewFilter('all');
    setSubjectFilter('all');
    setChapterFilter(chapter);
    setActiveTab('review');
  };

  const existingByQuestionId = useMemo(() => {
    const map: Record<string, MistakeVaultRecord> = {};
    const byId = new Map(mistakeVaultRecords.map((r) => [r.id, r]));
    for (const q of questions) {
      const mvId = buildMistakeVaultId(q._sourceTestId || testId, q._sourceQId || q.id);
      const found = byId.get(mvId);
      if (found) map[String(q.id)] = found;
    }
    return map;
  }, [mistakeVaultRecords, questions, testId]);

  const inRecallDeckByQuestionId = useMemo(() => {
    const map: Record<string, boolean> = {};
    for (const [qid, rec] of Object.entries(existingByQuestionId)) {
      if (rec.inRecallDeck) map[qid] = true;
    }
    return map;
  }, [existingByQuestionId]);

  const debriefQueueQuestions = useMemo(() => {
    if (debriefPriorityIds.length === 0) return [];
    const ordered = debriefPriorityIds
      .map((id) => questions.find((q) => String(q.id) === id))
      .filter((q): q is SolutionQuestionData => Boolean(q));
    return ordered;
  }, [questions, debriefPriorityIds]);

  const debriefQueueIds = useMemo(
    () => debriefQueueQuestions.map((q) => String(q.id)),
    [debriefQueueQuestions],
  );
  const debriefRemainingCount = useMemo(
    () => getDebriefRemainingCount(debriefSession, debriefQueueIds),
    [debriefSession, debriefQueueIds],
  );
  const canResumeDebrief = Boolean(
    debriefQueueQuestions.length > 0 &&
      debriefSession &&
      (debriefSession.completedQIds.length > 0 || debriefSession.skippedQIds.length > 0) &&
      debriefRemainingCount > 0,
  );

  const handleStartDebrief = () => {
    if (debriefQueueQuestions.length === 0) return;
    if (onSaveMistakeRecord) {
      setDebriefOverlayOpen(true);
      return;
    }
    setDebriefActive(true);
    setDebriefPaused(false);
    setDebriefRemainingSec(DEBRIEF_DURATION_SEC);
    setChapterFilter('');
    setSubjectFilter('all');
    setReviewFilter(debriefPriorityIds.length > 0 ? 'debrief' : 'wrong');
    setActiveTab('review');
  };

  const hasCurve = Boolean(scoreboard);
  const kpiItems: Array<{ id: string; label: string; value: string; tone?: string; title?: string }> = [
    { id: 'score', label: 'Score / Max', value: `${score} / ${maxScore}`, tone: 'is-primary' },
    {
      id: 'percentile',
      label: '2026 Shift %ile',
      value: hasCurve ? scoreboard!.formattedPercentile : '—',
      tone: hasCurve ? 'is-accent' : 'is-muted',
      title: hasCurve ? undefined : 'No shift percentile curve attached to this test',
    },
    {
      id: 'crl',
      label: 'Est. CRL',
      value: hasCurve ? scoreboard!.formattedRank : '—',
      tone: hasCurve ? 'is-accent' : 'is-muted',
      title: hasCurve ? undefined : 'Estimated when shiftMeta.percentileCurve is available',
    },
    { id: 'accuracy', label: 'Accuracy', value: `${accuracy}%` },
    {
      id: 'negatives',
      label: 'Net Negatives',
      value: netNegatives < 0 ? String(netNegatives) : '0',
      tone: netNegatives < 0 ? 'is-danger' : 'is-success',
    },
    {
      id: 'recoverable',
      label: 'Recoverable Marks',
      value: recoverable.hasDifficultyData ? `+${recoverable.total}` : '—',
      tone: recoverable.hasDifficultyData && recoverable.total > 0 ? 'is-gold' : 'is-muted',
      title: recoverable.hasDifficultyData
        ? `Wrong Easy/Mod: +${recoverable.wrongEasyModMarks} · Unattempted Easy: +${recoverable.unattemptedEasyMarks}`
        : 'Requires difficulty tags on questions',
    },
  ];

  const tabs: Array<{ id: ReportTabId; label: string; shortLabel: string }> = [
    { id: 'verdict', label: 'Verdict & What-If', shortLabel: 'Verdict' },
    { id: 'matrix', label: 'Subject & Chapter Matrix', shortLabel: 'Matrix' },
    { id: 'forensics', label: 'Execution Forensics', shortLabel: 'Forensics' },
    { id: 'review', label: `Deep Review (${questions.length})`, shortLabel: 'Review' },
  ];

  if (!effectiveIsFullMock) {
    const practicePills = [
      { id: 'all', label: 'All', count: questions.length },
      { id: 'wrong', label: 'Wrong', count: practiceStats.wrongCnt },
      { id: 'unattempted', label: 'Unattempted', count: practiceStats.unattemptedCnt },
      { id: 'correct', label: 'Correct', count: practiceStats.correctCnt },
      { id: 'starred', label: 'Starred', count: practiceStats.starred },
    ];

    return (
      <div className="pr-shell pr-shell-practice" data-testid="performance-report-shell">
        <div className="pr-topbar-actions">
          <div className="pr-topbar-left">
            <button type="button" className="btn btn-sm" onClick={onBack}>
              <ArrowLeft size={14} aria-hidden="true" />
              <span>Back</span>
            </button>
            <div className="pr-title-block">
              <div className="pr-meta-line">
                <span>{attemptMetaText}</span>
                {isNonStandard || focusLossCount > 0 ? (
                  <span
                    className={`cbt-integrity-badge ${isNonStandard ? 'is-nonstandard' : 'is-standard'}`}
                    style={{ marginLeft: 8 }}
                    data-testid="report-integrity-badge"
                  >
                    {isNonStandard ? 'Interrupted / Resumed' : 'Standard Attempt'}
                    {focusLossCount > 0 ? ` · Focus Loss: ${focusLossCount}` : ''}
                  </span>
                ) : null}
              </div>
              <h1 className="pr-test-title">{testTitle}</h1>
            </div>
          </div>
          <div className="pr-topbar-right">
            {onSavePdf ? (
              <button type="button" className="btn btn-sm" onClick={onSavePdf} data-testid="practice-export-pdf-btn">
                <FileDown size={14} aria-hidden="true" />
                <span>Export PDF</span>
              </button>
            ) : null}
            {canCompare && onCompare ? (
              <button type="button" className="btn btn-sm" onClick={onCompare}>
                <GitCompare size={14} aria-hidden="true" />
                <span className="pr-hide-sm">Compare</span>
              </button>
            ) : null}
            {wrongSkippedCount > 0 && onRedoWrongSkipped ? (
              <button
                type="button"
                className="btn btn-sm btn-warning"
                onClick={onRedoWrongSkipped}
                data-testid="practice-retry-ws-btn"
              >
                <RotateCcw size={13} aria-hidden="true" />
                <span>{`Attempt Wrong & Skipped (${wrongSkippedCount})`}</span>
              </button>
            ) : null}
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={onReattempt}
              data-testid="practice-reattempt-full-btn"
            >
              <Play size={13} aria-hidden="true" />
              <span>{isVirtual ? 'Reattempt' : 'Reattempt Full'}</span>
            </button>
          </div>
        </div>
        <p className="pr-subtitle">{subtitleText}</p>

        {/* Compact 4-Stat Header Card (scrolls naturally) */}
        <section
          className="pr-practice-stats"
          role="region"
          aria-label="Practice Result Summary"
          data-testid="practice-summary-card"
        >
          <div className="pr-kpi-cell is-primary">
            <span className="pr-kpi-label">Score / Max</span>
            <span className="pr-kpi-value tabular-nums">{`${score} / ${maxScore}`}</span>
          </div>
          <div className="pr-kpi-cell">
            <span className="pr-kpi-label">Accuracy</span>
            <span className="pr-kpi-value tabular-nums">{`${accuracy}%`}</span>
          </div>
          <div className="pr-kpi-cell">
            <span className="pr-kpi-label">Correct / Wrong / Skipped</span>
            <span className="pr-kpi-value pr-cws-val tabular-nums">
              <span className="is-c">{correct}</span>
              <span className="is-sep">/</span>
              <span className="is-w">{wrong}</span>
              <span className="is-sep">/</span>
              <span className="is-u">{unattempted}</span>
            </span>
          </div>
          <div className="pr-kpi-cell">
            <span className="pr-kpi-label">Total Time / Avg per Q</span>
            <span className="pr-kpi-value pr-time-val tabular-nums">
              {`${formatCompactDuration(timeSpentSeconds)} · ${formatClock(practiceStats.avgSec)} / Q`}
            </span>
          </div>
        </section>

        {/* Direct Question & Solution Review */}
        <section className="pr-glass-card" data-testid="practice-review-section">
          <div className="pr-review-toolbar">
            <div className="pr-pills-row" role="group" aria-label="Question review filters">
              {practicePills.map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  className={`pr-filter-pill${practiceFilter === pill.id ? ' is-active' : ''}`}
                  aria-pressed={practiceFilter === pill.id}
                  onClick={() => setPracticeFilter(pill.id)}
                  data-testid={`practice-filter-${pill.id}`}
                >
                  <span>{pill.label}</span>
                  <span className="pr-pill-count tabular-nums">{pill.count}</span>
                </button>
              ))}
            </div>
          </div>

          <ReportSolutionsList
            questions={practiceFilteredQuestions}
            filterKey={`practice::${attemptId}::${practiceFilter}`}
            starredIds={starredIds}
            mistakeTagByQuestionId={mistakeTagByQuestionId}
            inRecallDeckByQuestionId={inRecallDeckByQuestionId}
            activeRecallReveal={false}
            simplePracticeMode={true}
            scrollRoot={scrollRoot}
            testTitle={testTitle}
            testSubject={testSubject}
            onToggleStar={onToggleStar}
            onToggleMistakeTag={onToggleMistakeTag}
            onSendToRecall={onSendQuestionToRecall}
            onSaveConcept={onSaveConcept}
            onDiagramClick={onDiagramClick}
          />
        </section>
      </div>
    );
  }

  return (
    <div className="pr-shell" data-testid="performance-report-shell">
      {/* Compact Top Navigation + Actions Strip */}
      <div className="pr-topbar-actions">
        <div className="pr-topbar-left">
          <button type="button" className="btn btn-sm" onClick={onBack}>
            <ArrowLeft size={14} aria-hidden="true" />
            <span>Back</span>
          </button>
          <div className="pr-title-block">
            <div className="pr-meta-line">
              <span>{attemptMetaText}</span>
              <span
                className={`cbt-integrity-badge ${isNonStandard ? 'is-nonstandard' : 'is-standard'}`}
                style={{ marginLeft: 8 }}
                data-testid="report-integrity-badge"
              >
                {isNonStandard ? 'Interrupted / Resumed' : 'Standard Attempt'}
                {focusLossCount > 0 ? ` · Focus Loss: ${focusLossCount}` : ''}
              </span>
            </div>
            <h1 className="pr-test-title">{testTitle}</h1>
          </div>
        </div>
        <div className="pr-topbar-right">
          {onSavePdf ? (
            <button type="button" className="btn btn-sm" onClick={onSavePdf}>
              <FileDown size={14} aria-hidden="true" />
              <span className="pr-hide-sm">PDF</span>
            </button>
          ) : null}
          {canCompare && onCompare ? (
            <button type="button" className="btn btn-sm" onClick={onCompare}>
              <GitCompare size={14} aria-hidden="true" />
              <span className="pr-hide-sm">Compare</span>
            </button>
          ) : null}
          {wrongSkippedCount > 0 && onRedoWrongSkipped ? (
            <button type="button" className="btn btn-sm btn-warning" onClick={onRedoWrongSkipped}>
              <RotateCcw size={13} aria-hidden="true" />
              <span>Retry W+S ({wrongSkippedCount})</span>
            </button>
          ) : null}
          {wrongOnlyCount > 0 && onRedoWrongOnly ? (
            <button type="button" className="btn btn-sm" onClick={onRedoWrongOnly}>
              <span>Wrong ({wrongOnlyCount})</span>
            </button>
          ) : null}
          <button type="button" className="btn btn-sm btn-primary" onClick={onReattempt}>
            <Play size={13} aria-hidden="true" />
            <span>{isVirtual ? 'Reattempt' : 'Full Retest'}</span>
          </button>
        </div>
      </div>
      <p className="pr-subtitle">{subtitleText}</p>

      {/* 6-KPI Summary Bar + 4 Frosted-Glass Tabs (Scrolls naturally) */}
      <div className="pr-sticky-deck" data-testid="pinned-kpi-deck">
        <div className="pr-kpi-bar" role="region" aria-label="Key Performance Metrics">
          {kpiItems.map((item) => (
            <div key={item.id} className={`pr-kpi-cell ${item.tone || ''}`} title={item.title}>
              <span className="pr-kpi-label">{item.label}</span>
              <span className="pr-kpi-value tabular-nums">{item.value}</span>
            </div>
          ))}
        </div>

        <div className="pr-tabs-bar">
          <div className="pr-tabs-list" role="tablist" aria-label="Performance Report Tabs">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                className={`pr-tab-btn${activeTab === tab.id ? ' is-active' : ''}`}
                onClick={() => setActiveTab(tab.id)}
                data-testid={`report-tab-btn-${tab.id}`}
              >
                <span className="pr-tab-full">{tab.label}</span>
                <span className="pr-tab-short">{tab.shortLabel}</span>
              </button>
            ))}
          </div>

          {debriefQueueQuestions.length === 0 ? (
            <span className="pr-clean-debrief-badge" data-testid="debrief-clean-badge">
              ✓ Clean Attempt — Nothing to Debrief
            </span>
          ) : (
            <button
              type="button"
              className={`pr-debrief-btn${debriefActive ? ' is-running' : ''}`}
              onClick={handleStartDebrief}
              data-testid="start-debrief-btn"
            >
              <Zap size={14} aria-hidden="true" />
              <span className="tabular-nums">
                {debriefActive ? (
                  <>
                    <span className="pr-debrief-full">{`Debrief ${formatClock(debriefRemainingSec)}`}</span>
                    <span className="pr-debrief-short">{formatClock(debriefRemainingSec)}</span>
                  </>
                ) : canResumeDebrief ? (
                  <>
                    <span className="pr-debrief-full">{`Resume Debrief (${debriefRemainingCount} / ${debriefQueueQuestions.length} left)`}</span>
                    <span className="pr-debrief-short">{`Resume (${debriefRemainingCount}/${debriefQueueQuestions.length})`}</span>
                  </>
                ) : (
                  <>
                    <span className="pr-debrief-full">Start 15-Min Debrief</span>
                    <span className="pr-debrief-short">15m</span>
                  </>
                )}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Active Tab Content */}
      <div className="pr-tab-panel" role="tabpanel">
        {activeTab === 'verdict' ? (
          <VerdictTab
            prescription={prescription}
            scoreboard={scoreboard}
            whatIfToggles={whatIfToggles}
            onChangeWhatIf={setWhatIfToggles}
            whatIfResult={whatIfResult}
            onJumpToReviewFilter={jumpToReview}
            isVirtual={isVirtual}
            notesValue={notesDraft}
            onNotesChange={setNotesDraft}
            onSaveNotes={() => onSaveNotes(notesDraft)}
          />
        ) : null}

        {activeTab === 'matrix' ? (
          <MatrixTab
            heatmap={heatmap}
            subjectMatrix={subjectMatrix}
            chapterBuckets={chapterBuckets}
            onJumpToChapter={jumpToChapter}
          />
        ) : null}

        {activeTab === 'forensics' ? (
          <ForensicsTab
            timeline={timeline}
            negativeClassifier={negativeClassifier}
            selectionIQ={selectionIQ}
            strategyReplay={strategyReplay}
            tiltDetector={tiltDetector}
            hourlyStamina={hourlyStamina || []}
            switchAudit={switchAudit}
            onJumpToReviewFilter={jumpToReview}
          />
        ) : null}

        {activeTab === 'review' ? (
          <ReviewTab
            questions={questions}
            attemptIdKey={attemptId}
            defaultLimitSec={perQuestionLimitSec}
            reviewFilter={reviewFilter}
            onChangeFilter={setReviewFilter}
            subjectFilter={subjectFilter}
            onChangeSubjectFilter={setSubjectFilter}
            chapterFilter={chapterFilter}
            onClearChapterFilter={() => setChapterFilter('')}
            starredIds={starredIds}
            mistakeTagByQuestionId={mistakeTagByQuestionId}
            tiltQuestionIds={tiltDetector.tiltQuestionIds}
            debriefActive={debriefActive}
            debriefPaused={debriefPaused}
            debriefRemainingSec={debriefRemainingSec}
            debriefPriorityIds={debriefPriorityIds}
            onToggleDebriefPause={() => setDebriefPaused((p) => !p)}
            onStopDebrief={() => {
              setDebriefActive(false);
              setDebriefPaused(false);
              setDebriefRemainingSec(DEBRIEF_DURATION_SEC);
              if (reviewFilter === 'debrief') setReviewFilter('all');
            }}
            scrollRoot={scrollRoot}
            testTitle={testTitle}
            testSubject={testSubject}
            onToggleStar={onToggleStar}
            onToggleMistakeTag={onToggleMistakeTag}
            inRecallDeckByQuestionId={inRecallDeckByQuestionId}
            onSendToRecall={onSendQuestionToRecall}
            onSaveConcept={onSaveConcept}
            onExportMistakeLog={onExportMistakeLog}
            onDiagramClick={onDiagramClick}
          />
        ) : null}
      </div>

      {debriefOverlayOpen && onSaveMistakeRecord && debriefQueueQuestions.length > 0 ? (
        <DebriefPlayer
          testId={testId || attemptId}
          testTitle={testTitle}
          attemptId={attemptId}
          questions={debriefQueueQuestions}
          existingByQuestionId={existingByQuestionId}
          initialTagByQuestionId={mistakeTagByQuestionId}
          initialSession={debriefSession}
          onSessionProgress={(nextSess) => {
            setDebriefSession(nextSess);
            onDebriefSessionChange?.(nextSess);
          }}
          onSaveMistakeRecord={onSaveMistakeRecord}
          onSendToRecall={onSendToRecall || onSaveMistakeRecord}
          onClose={() => setDebriefOverlayOpen(false)}
          onOpenVault={
            onOpenMistakeVault
              ? () => {
                  setDebriefOverlayOpen(false);
                  onOpenMistakeVault();
                }
              : undefined
          }
        />
      ) : null}
    </div>
  );
};
