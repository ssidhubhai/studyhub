import 'fake-indexeddb/auto';
import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  DEFAULT_CANDIDATE_BASE,
  buildDebriefPriorityIds,
  computeChapterActionBuckets,
  computeHourlyStaminaSplit,
  computeNegativeMarkClassifier,
  computeQuestionSelectionIQ,
  computeRecoverableMarks,
  computeSubjectDifficultyHeatmap,
  computeTiltDominoStreaks,
  computeWhatIfSimulation,
  interpolateShiftMetaPercentile,
} from '../src/lib/analytics-helpers';
import {
  extractQuestionSnippet,
  groupAndSortBookmarks,
} from '../src/lib/cbt-helpers';
import {
  DB_NAME,
  DB_VERSION,
  STORES,
  buildFullBackupPayload,
  getAllAttemptsMap,
  getAllBookmarks,
  getAllMistakeVaultItems,
  getAllReaderProgressMap,
  getAllRecallProgressMap,
  getAllRevisionVaultItems,
  getAllSessionsMap,
  mergeFullBackupPayload,
  putBookmark,
  putMistakeVaultItem,
  putRevisionVaultItem,
  replaceMergedBackupInDb,
  saveAttempt,
  saveReaderProgress,
  saveRecallProgress,
  saveSession,
} from '../src/lib/db';
import {
  MISTAKE_TAGS,
  migrateLegacyMistakeTag,
  migrateMistakeTagMap,
} from '../src/lib/mistake-tags';
import {
  MISTAKE_RECALL_DECK_ID,
  advanceMistakeSchedule,
  applyMistakeReTestOutcome,
  buildMistakeRecallDeck,
  buildMistakeSnapshotFromQuestion,
  buildRulebookPrintHtml,
  clearDebriefSession,
  compilePersonalRulebook,
  getDueMistakes,
  getTopPreFlightRules,
  loadDebriefSession,
} from '../src/lib/mistake-vault';
import {
  evaluateSprintExit,
  filterAvailableSprintItems,
  shouldSuppressMentorCheckIn,
} from '../src/lib/mentor-sprint';
import {
  computeCrossMockIntelligence,
  computeRecurringBleederRadar,
} from '../src/lib/cross-mock';
import {
  computeSilentLockState,
  resolveSolutionMethods,
  shouldShowMethodSwitcher,
} from '../src/lib/reader-helpers';
import {
  buildSmartRecallQueue,
  createEmptyRecallProgress,
  recordRecallGrade,
  requeueForgotCard,
} from '../src/lib/recall-helpers';
import {
  buildPortableReportHtml,
  filterQuestionsForPdfExport,
  type PdfEvaluatedQuestion,
} from '../src/lib/pdf-export';
import {
  computeExamEndTimestamp,
  computeTimerSnapshot,
  createTimestampTimerState,
  evaluateFullMockReopen,
  shouldRecordFocusLoss,
  switchQuestionTimer,
} from '../src/lib/timer';
import {
  buildSubjectSubfolders,
  deleteVirtualFolderSafe,
  ensureVirtualFolderPath,
  normalizeManifestDocument,
  resolveQuestionVideoUrl,
} from '../src/lib/workspace-helpers';
import { createStudyFileLoader } from '../src/lib/file-loader';
import { PerformanceReport } from '../src/components/PerformanceReport';
import { DebriefPlayer } from '../src/components/DebriefPlayer';
import { MistakeVaultView } from '../src/components/MistakeVaultView';
import { CrossMockIntelligence } from '../src/components/CrossMockIntelligence';
import { QuickReviseView } from '../src/components/QuickReviseView';
import { SolutionCard, type SolutionQuestionData } from '../src/components/SolutionCard';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
});

function loadStudyHubCore() {
  const htmlPath = path.resolve(process.cwd(), 'index.html');
  const html = fs.readFileSync(htmlPath, 'utf8');
  const match = html.match(/<script id="studyhub-app-script">([\s\S]*?)<\/script>/);
  if (!match) throw new Error('index.html must contain <script id="studyhub-app-script">');

  const sandbox: Record<string, unknown> = {
    window: {},
    TextEncoder,
    TextDecoder,
    btoa,
    atob,
    URL,
    Date,
    Math,
    JSON,
    console,
    setTimeout,
    clearTimeout,
    fetch: () => Promise.reject(new Error('unexpected fetch in loadStudyHubCore')),
  };
  vm.runInNewContext(match[1], sandbox);
  const core = (sandbox.window as { StudyHubCore?: Record<string, unknown> }).StudyHubCore;
  if (!core) throw new Error('StudyHubCore not initialized');
  return { core: core as Record<string, any>, html };
}

function makeFullMockQuestions(): SolutionQuestionData[] {
  return [
    {
      id: 'q1',
      num: 1,
      section: 'Physics',
      chapter: 'Electrostatics',
      subtopic: 'Gauss Law',
      difficulty: 'easy',
      type: 'mcq',
      status: 'wrong',
      userAnswer: 'A',
      correctAnswer: 'B',
      marks: -1,
      timeSpentSec: 18,
      idealTimeSec: 120,
      firstVisitAtSec: 15,
      answeredAtElapsedSec: 40,
      visitCount: 1,
      questionHtml: '<p>Find electric flux through an adjacent face.</p>',
      options: [
        { id: 'a', label: 'A', html: '$q/8\\varepsilon_0$' },
        { id: 'b', label: 'B', html: '$0$' },
        { id: 'c', label: 'C', html: '$q/24\\varepsilon_0$' },
        { id: 'd', label: 'D', html: '$q/6\\varepsilon_0$' },
      ],
      solutionHtml: '<p>Charge lies on the adjacent face so flux is strictly zero.</p>',
      trapNote: 'Check whether the asked face touches the corner charge.',
      videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=65',
    },
    {
      id: 'q2',
      num: 2,
      section: 'Chemistry',
      chapter: 'Kinetics',
      subtopic: 'First Order',
      difficulty: 'easy',
      type: 'mcq',
      status: 'wrong',
      userAnswer: 'C',
      correctAnswer: 'B',
      marks: -1,
      timeSpentSec: 95,
      idealTimeSec: 120,
      firstVisitAtSec: 120,
      answeredAtElapsedSec: 230,
      visitCount: 1,
      questionHtml: '<p>75% complete in 40 min. Find half-life.</p>',
      options: [
        { id: 'a', label: 'A', html: '10 min' },
        { id: 'b', label: 'B', html: '20 min' },
        { id: 'c', label: 'C', html: '30 min' },
        { id: 'd', label: 'D', html: '40 min' },
      ],
      solutionHtml: '<p>Two half-lives equal 40 minutes, so $t_{1/2} = 20$ min.</p>',
      videoUrl: 'javascript:alert(1)',
    },
    {
      id: 'q3',
      num: 3,
      section: 'Mathematics',
      chapter: 'Matrices',
      subtopic: 'Inverse',
      difficulty: 'medium',
      type: 'mcq',
      status: 'wrong',
      userAnswer: 'A',
      correctAnswer: 'D',
      marks: -1,
      timeSpentSec: 260,
      idealTimeSec: 120,
      firstVisitAtSec: 3600,
      answeredAtElapsedSec: 3900,
      visitCount: 2,
      questionHtml: '<p>Compute $\\det(2\\operatorname{adj} A)$ for $3\\times 3$ matrix.</p>',
      options: [
        { id: 'a', label: 'A', html: '2' },
        { id: 'b', label: 'B', html: '4' },
        { id: 'c', label: 'C', html: '8' },
        { id: 'd', label: 'D', html: '16' },
      ],
      solutionHtml: '<p>Pull out $2^3$ and use $|\\operatorname{adj} A| = |A|^2$.</p>',
    },
    {
      id: 'q4',
      num: 4,
      section: 'Physics',
      chapter: 'Optics',
      subtopic: 'Lens Formula',
      difficulty: 'easy',
      type: 'mcq',
      status: 'unattempted',
      userAnswer: '',
      correctAnswer: 'B',
      marks: 0,
      timeSpentSec: 0,
      idealTimeSec: 120,
      firstVisitAtSec: 0,
      visitCount: 0,
      questionHtml: '<p>Find focal length of equiconvex lens.</p>',
      options: [
        { id: 'a', label: 'A', html: '10 cm' },
        { id: 'b', label: 'B', html: '20 cm' },
      ],
      solutionHtml: '<p>Use lens maker formula.</p>',
    },
    {
      id: 'q5',
      num: 5,
      section: 'Chemistry',
      chapter: 'Bonding',
      subtopic: 'VSEPR',
      difficulty: 'easy',
      type: 'mcq',
      status: 'correct',
      userAnswer: 'B',
      correctAnswer: 'B',
      marks: 4,
      timeSpentSec: 55,
      idealTimeSec: 120,
      firstVisitAtSec: 7500,
      answeredAtElapsedSec: 7600,
      visitCount: 1,
      questionHtml: '<p>Shape of $\\text{XeF}_2$.</p>',
      options: [
        { id: 'a', label: 'A', html: 'Bent' },
        { id: 'b', label: 'B', html: 'Linear' },
      ],
      solutionHtml: '<p>Three lone pairs equatorial give linear geometry.</p>',
    },
    {
      id: 'q6',
      num: 6,
      section: 'Mathematics',
      chapter: 'Vectors',
      subtopic: 'Dot Product',
      difficulty: 'hard',
      type: 'mcq',
      status: 'unattempted',
      userAnswer: '',
      correctAnswer: 'A',
      marks: 0,
      timeSpentSec: 320,
      idealTimeSec: 120,
      firstVisitAtSec: 400,
      visitCount: 2,
      questionHtml: '<p>Tough vector triple product identity.</p>',
      options: [
        { id: 'a', label: 'A', html: '0' },
        { id: 'b', label: 'B', html: '1' },
      ],
      solutionHtml: '<p>Expand triple product.</p>',
    },
  ];
}

const SAMPLE_SHIFT_META = {
  date: '2026-01-21',
  shift: 'Shift 1',
  difficultyTag: 'Moderate',
  candidateBase: 1538468,
  cutoffs: { UR: 93.41, EWS: 82.42, 'OBC-NCL': 80.92, SC: 63.92, ST: 52.02 },
  percentileCurve: [
    [250, 99.8],
    [200, 99.0],
    [150, 96.0],
    [100, 90.0],
    [50, 75.0],
  ] as Array<[number, number]>,
};

function baseReportProps(overrides: Partial<React.ComponentProps<typeof PerformanceReport>>) {
  return {
    testId: 'mock-fm-1',
    testTitle: 'JEE Main 2026 — 21 Jan Shift 1',
    testSubject: 'Full Mock',
    attemptMetaText: 'Attempt #1 · 180m',
    subtitleText: 'Full Mock Analysis',
    attemptId: 'att-1',
    score: 150,
    maxScore: 300,
    accuracy: 25,
    correct: 1,
    wrong: 3,
    unattempted: 2,
    timeSpentSeconds: 10800,
    perQuestionLimitSec: 120,
    isVirtual: false,
    canCompare: false,
    wrongSkippedCount: 5,
    wrongOnlyCount: 3,
    questions: makeFullMockQuestions(),
    starredIds: [],
    mistakeTagByQuestionId: {},
    notesValue: '',
    scrollRoot: null,
    onBack: () => {},
    onReattempt: () => {},
    onSaveNotes: () => {},
    onToggleStar: () => {},
    onToggleMistakeTag: () => {},
    ...overrides,
  };
}

describe('Journey 1 — Home, strict type subfolders & virtual folders', () => {
  it('renders only non-empty typed subfolders without mixing into All Items, dedupes folder paths case-insensitively, and deletes safely', () => {
    const first = ensureVirtualFolderPath([], 'Physics/Top Selective PYQs', 'sky');
    const second = ensureVirtualFolderPath(first.folders, 'physics/top selective pyqs', 'sky');
    expect(second.createdCount).toBe(0);
    const customSub = second.folders.find((f) => f.name.toLowerCase() === 'top selective pyqs');
    expect(customSub).toBeTruthy();

    const items = [
      { id: 't1', title: 'Test Paper 01', subject: 'Physics', path: 'files/t1.json' },
      { id: 'k1', title: 'KPP Electrostatics', subject: 'Physics', path: 'files/k1.json' },
      { id: 'r1', title: 'Unit 1 Recall', subject: 'Physics', kind: 'recall-deck', path: 'files/r1.json' },
      { id: 'p1', title: 'PYQ Selective Pack', subject: 'Physics', folderId: customSub!.id, path: 'files/p1.json' },
    ];
    const subfolders = buildSubjectSubfolders(items, 'Physics', second.folders);
    expect(subfolders.some((s) => s.id === 'all' || s.id === 'study-reader')).toBe(false);
    expect(subfolders.map((s) => s.label)).toEqual([
      'Test Papers',
      'KPPs & Drills',
      'Recall Decks',
      'Top Selective PYQs',
    ]);
    expect(items.every((it) => /^files\/[^/]+\.json$/.test(it.path))).toBe(true);

    const afterDel = deleteVirtualFolderSafe(second.folders, items, customSub!.id);
    expect(afterDel.items).toHaveLength(4);
    expect(afterDel.movedItemCount).toBe(1);
    expect(afterDel.folders.some((f) => f.id === customSub!.id)).toBe(false);
  });

  it('retries 409 SHA conflicts atomically on manifest commits and validates live v2 manifest.json', async () => {
    const { core } = loadStudyHubCore();
    let attempts = 0;
    const result = await core.retryOnConflict(async () => {
      attempts += 1;
      if (attempts < 3) {
        const err = Object.assign(new Error('409 Conflict'), { status: 409 });
        throw err;
      }
      return { committed: true };
    }, 3, 0);
    expect(result).toEqual({ committed: true });
    expect(attempts).toBe(3);

    const manifestRaw = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'public/data/manifest.json'), 'utf8'));
    const normalized = normalizeManifestDocument(manifestRaw);
    expect(normalized.items.length).toBeGreaterThanOrEqual(80);
    const realFullMock = normalized.items.find((it) => it.subject === 'Full Mock');
    expect(realFullMock).toBeTruthy();
    const diskFile = path.resolve(process.cwd(), 'public', realFullMock!.path!);
    expect(fs.existsSync(diskFile)).toBe(true);
    const mockJson = JSON.parse(fs.readFileSync(diskFile, 'utf8'));
    expect(mockJson.examMode).toBe('full-mock');
    expect(mockJson.shiftMeta?.percentileCurve?.length).toBeGreaterThan(0);
    expect(mockJson.questions.length).toBe(75);
  });
});

describe('Journey 2 — Live NTA CBT engine & real-paper grading', () => {
  it('grades Answered & Marked for Review, dropped bonuses, multi-key MCQ/Numerical, and Unverified Key safely', () => {
    const { core } = loadStudyHubCore();
    const parsed = core.parseCbtTestJson({
      schemaVersion: 'studyhub-cbt-v1',
      examMode: 'full-mock',
      title: 'Full Mock Grading Audit',
      config: { strictTimer: true, durationMinutes: 180 },
      sections: [{ id: 'sec-1', name: 'Physics' }],
      questions: [
        {
          id: 'm1',
          num: 1,
          sectionId: 'sec-1',
          type: 'mcq',
          questionHtml: '<p>Answered &amp; Marked</p>',
          options: ['A1', 'B1', 'C1', 'D1'],
          correctOptionIndex: 2,
          solutionHtml: '<p>C is right</p>',
        },
        {
          id: 'd1',
          num: 2,
          sectionId: 'sec-1',
          type: 'mcq',
          isDropped: true,
          questionHtml: '<p>Dropped Q</p>',
          options: ['A1', 'B1', 'C1', 'D1'],
          solutionHtml: '<p>Bonus</p>',
        },
        {
          id: 'mk1',
          num: 3,
          sectionId: 'sec-1',
          type: 'mcq',
          acceptedOptionIndices: [0, 3],
          questionHtml: '<p>Multi-key MCQ</p>',
          options: ['A1', 'B1', 'C1', 'D1'],
          solutionHtml: '<p>A or D</p>',
        },
        {
          id: 'num1',
          num: 4,
          sectionId: 'sec-1',
          type: 'numerical',
          acceptedAnswers: [4, 4.5],
          questionHtml: '<p>Multi-key Num</p>',
          solutionHtml: '<p>4 or 4.5</p>',
        },
        {
          id: 'uv1',
          num: 5,
          sectionId: 'sec-1',
          type: 'mcq',
          questionHtml: '<p>Missing key</p>',
          options: ['A1', 'B1', 'C1', 'D1'],
          solutionHtml: '<p>No key yet</p>',
        },
      ],
    });

    expect(parsed.examMode).toBe('full-mock');
    expect(parsed.config.strictTimer).toBe(true);

    const graded = core.evaluateCbtExam(parsed, {
      answers: { m1: 2, mk1: 3, num1: '4.5', uv1: 1 },
      markedForReview: { m1: true },
      perQuestionTimeSec: { m1: 45, mk1: 60, num1: 75, uv1: 30 },
      visitCount: { m1: 2, mk1: 1, num1: 1, uv1: 1 },
      firstVisitAtSec: { m1: 10, mk1: 70, num1: 140, uv1: 220 },
      answeredAtElapsedSec: { m1: 55, mk1: 130, num1: 215, uv1: 250 },
      optionHistory: { m1: [{ answer: 'A', atSec: 30 }, { answer: 'C', atSec: 55 }] },
    });

    const byId = Object.fromEntries(graded.questionBreakdown.map((q: any) => [q.id, q]));
    expect(byId.m1.status).toBe('correct');
    expect(byId.m1.marks).toBe(4);
    expect(byId.m1.visitCount).toBe(2);
    expect(byId.m1.firstVisitAtSec).toBe(10);
    expect(byId.m1.answeredAtElapsedSec).toBe(55);
    expect(byId.m1.optionHistory).toHaveLength(2);
    expect(byId.d1.status).toBe('dropped');
    expect(byId.d1.marks).toBe(4);
    expect(byId.mk1.status).toBe('correct');
    expect(byId.num1.status).toBe('correct');
    expect(byId.uv1.status).toBe('unverified');
    expect(byId.uv1.marks).toBe(0);
    expect(graded.score).toBe(16);
    expect(graded.accuracy).toBe(100);
  });

  it('tracks Date.now() delta timing with zero drift across question switches', () => {
    let fakeNow = 1_000_000;
    let state = createTimestampTimerState({
      totalDurationSec: 10_800,
      activeQuestionId: 'q1',
      nowMs: fakeNow,
      startRunning: true,
    });
    fakeNow += 45_000;
    state = switchQuestionTimer(state, 'q2', fakeNow);
    fakeNow += 30_000;
    state = switchQuestionTimer(state, 'q1', fakeNow);
    fakeNow += 15_000;
    const snap = computeTimerSnapshot(state, fakeNow);
    expect(snap.perQuestionTimeSec.q1).toBe(60);
    expect(snap.perQuestionTimeSec.q2).toBe(30);
    expect(snap.totalElapsedSec).toBe(90);
    expect(snap.remainingTimeSec).toBe(10_710);
  });
});

describe('Journey 3 — 4-Tab Forensic Post-Test Report & What-If Simulator', () => {
  it('computes 6 KPIs, linear shift interpolation, CRL rank, heatmap, buckets, negative classifier, IQ, stamina, and tilt', () => {
    expect(DEFAULT_CANDIDATE_BASE).toBe(1_538_468);
    const sb = interpolateShiftMetaPercentile(175, 300, SAMPLE_SHIFT_META);
    expect(sb).not.toBeNull();
    expect(sb!.percentile).toBeCloseTo(97.5, 2);
    expect(sb!.crlRank).toBe(Math.round(((100 - 97.5) / 100) * 1_538_468));

    const qs = makeFullMockQuestions();
    const rec = computeRecoverableMarks(qs);
    expect(rec.wrongEasyModCount).toBe(3);
    expect(rec.unattemptedEasyCount).toBe(1);
    expect(rec.total).toBe(19);

    const neg = computeNegativeMarkClassifier(qs, 120);
    expect(neg.wildGuesses.questions.map((q) => q.id)).toEqual(['q1']);
    expect(neg.executionSlips.questions.map((q) => q.id)).toEqual(['q2']);
    expect(neg.egoTraps.questions.map((q) => q.id)).toEqual(['q3']);

    const hm = computeSubjectDifficultyHeatmap(qs);
    expect(hm.hasAny).toBe(true);

    const buckets = computeChapterActionBuckets(qs, 120);
    expect(buckets.bleeders.some((c) => c.chapter === 'Electrostatics')).toBe(true);
    expect(buckets.unclaimedGold.some((c) => c.chapter === 'Optics')).toBe(true);
    expect(buckets.strongholds.some((c) => c.chapter === 'Bonding')).toBe(true);

    const iq = computeQuestionSelectionIQ(qs, 120);
    expect(iq.score).toBeGreaterThanOrEqual(0);
    expect(iq.score).toBeLessThanOrEqual(100);

    const stamina = computeHourlyStaminaSplit(qs);
    expect(stamina).not.toBeNull();
    expect(stamina!.length).toBe(3);

    const tilt = computeTiltDominoStreaks(qs);
    expect(tilt.streaks).toHaveLength(1);
    expect(tilt.streaks[0].questions.map((q) => q.id)).toEqual(['q1', 'q2', 'q3']);

    const sim = computeWhatIfSimulation({
      baseScore: 150,
      maxScore: 300,
      questions: qs,
      defaultLimitSec: 120,
      toggles: { fixSillyPct: 100, dropWildGuesses: true, captureUnattemptedEasyPct: 100 },
      shiftMeta: SAMPLE_SHIFT_META,
    });
    // q1 wild guess (+1) + q2 execution slip (+5) + q4 unattempted easy (+4) = +10; q3 (>1.5x ideal) is an Ego Trap
    expect(sim.scoreDelta).toBe(10);
    expect(sim.projectedScore).toBe(160);
    expect((sim.crlRanksRecovered || 0)).toBeGreaterThan(0);
  });

  it('renders 4-tab PerformanceReport with live What-If simulator, 2-step recall reveal, and strict https video button', () => {
    render(<PerformanceReport {...baseReportProps({ shiftMeta: SAMPLE_SHIFT_META })} />);

    // Pinned 6-KPI bar
    expect(screen.getByTestId('pinned-kpi-deck').textContent).toContain('150');
    expect(screen.getByTestId('pinned-kpi-deck').textContent).toContain('96');

    // Toggle What-If and verify live score recalculates
    fireEvent.click(screen.getByTestId('whatif-wildguess-toggle'));
    expect(screen.getByTestId('whatif-output').textContent).toMatch(/\+1 marks/);

    // Switch through Matrix, Forensics, and Review tabs
    fireEvent.click(screen.getByTestId('report-tab-btn-matrix'));
    expect(screen.getByTestId('report-tab-matrix')).toBeTruthy();

    fireEvent.click(screen.getByTestId('report-tab-btn-forensics'));
    expect(screen.getByTestId('report-tab-forensics')).toBeTruthy();

    fireEvent.click(screen.getByTestId('report-tab-btn-review'));
    // Solution hidden by default behind 2-step active recall
    expect(screen.queryByTestId('solution-box-q1')).toBeNull();
    // Reveal q1 solution
    fireEvent.click(screen.getByTestId('reveal-solution-q1'));
    expect(screen.getByTestId('solution-box-q1').textContent).toMatch(/adjacent face/i);
    // Valid https video button renders for q1; invalid javascript: URL on q2 is suppressed
    expect(screen.getByTestId('report-watch-video-q1')).toBeTruthy();
    fireEvent.click(screen.getByTestId('reveal-solution-q2'));
    expect(screen.queryByTestId('report-watch-video-q2')).toBeNull();
  });
});

describe('Journey 4 — Mistake Vault, 15-Min Debrief, Rulebook, Recall Bridge & Cross-Mock', () => {
  it('migrates legacy mistake tags, progresses spaced repetition 1 -> 3 -> 7 -> 15 -> mastered, and resets on miss', () => {
    expect(MISTAKE_TAGS).toHaveLength(6);
    expect(migrateLegacyMistakeTag('silly')).toBe('calc_silly');
    expect(migrateLegacyMistakeTag('concept')).toBe('concept_gap');
    expect(migrateLegacyMistakeTag('time')).toBe('time_ego');
    const migrated = migrateMistakeTagMap({ 'a::q1': 'silly', 'a::q2': 'concept', 'a::q3': 'time' });
    expect(migrated.migratedCount).toBe(3);

    const rec = buildMistakeSnapshotFromQuestion({
      testId: 'm1',
      testTitle: 'Mock 1',
      question: makeFullMockQuestions()[0],
      mistakeTag: 'formula_forgot',
      personalRule: 'Verify adjacent vs opposite face.',
      nowIso: '2026-12-01T00:00:00.000Z',
    });
    const d3 = advanceMistakeSchedule(rec, true, '2026-12-02T00:00:00.000Z');
    const d7 = advanceMistakeSchedule(d3, true, '2026-12-05T00:00:00.000Z');
    const dReset = advanceMistakeSchedule(d7, false, '2026-12-12T00:00:00.000Z');
    expect(d3.intervalDays).toBe(3);
    expect(d7.intervalDays).toBe(7);
    expect(dReset.intervalDays).toBe(1);

    const s3 = advanceMistakeSchedule(dReset, true, '2026-12-13T00:00:00.000Z');
    const s7 = advanceMistakeSchedule(s3, true, '2026-12-16T00:00:00.000Z');
    const s15 = advanceMistakeSchedule(s7, true, '2026-12-23T00:00:00.000Z');
    const mastered = advanceMistakeSchedule(s15, true, '2027-01-07T00:00:00.000Z');
    expect(mastered.status).toBe('mastered');
    expect(getDueMistakes([rec, mastered], Date.parse('2026-12-03T00:00:00.000Z'))).toHaveLength(1);
  });

  it('runs DebriefPlayer keyboard flow (Space reveal, 1-6 tag, rule, Enter save) and compiles Rulebook + Recall Deck', async () => {
    const qs = makeFullMockQuestions();
    const priorityIds = buildDebriefPriorityIds(qs, 120);
    expect(priorityIds).not.toContain('q5');
    expect(priorityIds).toContain('q1');
    expect(priorityIds).toContain('q4');
    expect(priorityIds).toContain('q6');

    const saved: any[] = [];
    const sentToRecall: any[] = [];
    render(
      <DebriefPlayer
        testId="m1"
        testTitle="Mock 1"
        attemptId="att-1"
        questions={[qs[0]]}
        existingByQuestionId={{}}
        onSaveMistakeRecord={(r) => { saved.push(r); }}
        onSendToRecall={(r) => { sentToRecall.push(r); }}
        onClose={() => {}}
      />,
    );

    fireEvent.keyDown(window, { key: ' ' });
    await waitFor(() => {
      expect(screen.getByText(/Charge lies on the adjacent face/i)).toBeTruthy();
    });
    // Press '3' => formula_forgot (recall eligible)
    fireEvent.keyDown(window, { key: '3' });
    const ruleInput = screen.getByLabelText(/Rule to never repeat/i);
    fireEvent.change(ruleInput, { target: { value: 'Check adjacent face before dividing flux.' } });
    fireEvent.keyDown(ruleInput, { key: 'Enter' });

    await waitFor(() => {
      expect(saved.length).toBeGreaterThanOrEqual(1);
      expect(saved[saved.length - 1].personalRule).toBe('Check adjacent face before dividing flux.');
    });
    expect(new Set(saved.map((r) => r.id)).size).toBe(1);
    const latestSaved = saved[saved.length - 1];
    expect(latestSaved.mistakeTag).toBe('formula_forgot');
    expect(latestSaved.personalRule).toBe('Check adjacent face before dividing flux.');

    const recalled = { ...latestSaved, inRecallDeck: true };
    const book = compilePersonalRulebook([recalled]);
    expect(getTopPreFlightRules([recalled], 5)[0].rule).toContain('adjacent face');
    const ruleHtml = buildPortableReportHtml('Personal Rulebook', buildRulebookPrintHtml(book));
    expect(ruleHtml).toContain('adjacent face');

    const recallDeck = buildMistakeRecallDeck([recalled]);
    expect(recallDeck.id).toBe(MISTAKE_RECALL_DECK_ID);
    expect(recallDeck.cards).toHaveLength(1);

    // MistakeVaultView renders all 3 tabs
    render(
      <MistakeVaultView
        records={[recalled]}
        onSaveRecord={() => {}}
        onDeleteRecord={() => {}}
        onSendToRecall={() => {}}
        onStartDueReTest={() => {}}
        onOpenRecallDeck={() => {}}
      />,
    );
    fireEvent.click(screen.getByTestId('mv-tab-rulebook'));
    expect(screen.getByTestId('mv-rulebook-panel').textContent).toContain('adjacent face');
    fireEvent.click(screen.getByTestId('mv-tab-schedule'));
    expect(screen.getByTestId('mv-schedule-panel')).toBeTruthy();
  });

  it('gates CrossMockIntelligence strictly at >= 2 mocks and Best Subject Order at >= 3 mocks', () => {
    const mkAttempt = (id: string, ts: string, score: number, order: [string, string, string]) => ({
      attemptId: `a-${id}`,
      testId: `m-${id}`,
      attemptNumber: 1,
      timestamp: ts,
      score,
      maxScore: 300,
      accuracy: 80,
      correct: 40,
      wrong: 10,
      unattempted: 25,
      timeSpentSeconds: 10800,
      notes: '',
      questionBreakdown: [
        { id: 'q1', num: 1, label: 'Q1', section: order[0], status: 'wrong' as const, marks: -1, timeSpentSec: 90, firstVisitAtSec: 10, answeredAtElapsedSec: 100 },
        { id: 'q2', num: 2, label: 'Q2', section: order[1], status: 'correct' as const, marks: 4, timeSpentSec: 90, firstVisitAtSec: 4000, answeredAtElapsedSec: 4100 },
        { id: 'q3', num: 3, label: 'Q3', section: order[2], status: 'correct' as const, marks: 4, timeSpentSec: 90, firstVisitAtSec: 8000, answeredAtElapsedSec: 8100 },
      ],
    });
    const meta = {
      'm-1': { testId: 'm-1', title: 'Mock 1', chapterByQId: { q1: 'Electrostatics' } },
      'm-2': { testId: 'm-2', title: 'Mock 2', chapterByQId: { q1: 'Electrostatics' } },
      'm-3': { testId: 'm-3', title: 'Mock 3', chapterByQId: { q1: 'Electrostatics' } },
    };
    const m1 = mkAttempt('1', '2026-12-01T10:00:00Z', 140, ['Chemistry', 'Physics', 'Mathematics']);
    const m2 = mkAttempt('2', '2026-12-08T10:00:00Z', 165, ['Chemistry', 'Physics', 'Mathematics']);
    const m3 = mkAttempt('3', '2026-12-15T10:00:00Z', 190, ['Physics', 'Chemistry', 'Mathematics']);

    const single = render(<CrossMockIntelligence fullMockAttempts={[m1]} metaByTestId={meta} mistakeVaultRecords={[]} />);
    expect(single.container.firstChild).toBeNull();

    const pair = computeCrossMockIntelligence([m1, m2], meta, []);
    expect(pair.mockCount).toBe(2);
    expect(pair.subjectOrders).toHaveLength(0);

    const trio = render(<CrossMockIntelligence fullMockAttempts={[m1, m2, m3]} metaByTestId={meta} mistakeVaultRecords={[]} />);
    expect(trio.container.textContent).toContain('Best Subject-Order Finder');
    expect(trio.container.textContent).toContain('Electrostatics');
    expect(computeRecurringBleederRadar([m1, m2, m3], [], meta, 3).length).toBeGreaterThan(0);
  });
});

describe('Journey 5 — Study Reader & Blank Recall', () => {
  it('supports instant solution reveal / unlocked state in Study Reader and solutionMethods fallback', () => {
    expect(computeSilentLockState({ elapsedMs: 0, isUnlocked: false })).toBe('view-solution');
    expect(computeSilentLockState({ elapsedMs: 65_000, isUnlocked: false })).toBe('view-solution');
    expect(computeSilentLockState({ elapsedMs: 15_000, isUnlocked: true })).toBe('unlocked');

    const fallback = resolveSolutionMethods({ solutionHtml: '<p>Basic sol</p>' });
    expect(fallback).toHaveLength(1);
    expect(shouldShowMethodSwitcher(fallback)).toBe(false);

    const multi = resolveSolutionMethods({
      solutionMethods: [
        { label: 'Short Trick', html: '<p>Trick</p>' },
        { label: 'Standard', html: '<p>Derivation</p>' },
      ],
    });
    expect(shouldShowMethodSwitcher(multi)).toBe(true);
  });

  it('persists Blank Recall mastery and requeues forgotten cards', () => {
    const cards = [
      { id: 'c1', chapterId: 'ch1', type: 'formula' as const, topic: 'Flux', prompt: 'Gauss law $\\Phi$', answerHtml: '<p>$q/\\varepsilon_0$</p>' },
      { id: 'c2', chapterId: 'ch1', type: 'formula' as const, topic: 'Field', prompt: 'Sphere field', answerHtml: '<p>$kq/r^2$</p>' },
    ];
    let prog = createEmptyRecallProgress('deck-1');
    prog = recordRecallGrade(prog, 'deck-1', 'c1', 'forgot', '2026-12-20T10:00:00Z');
    expect(prog.forgotIds).toContain('c1');
    const looped = requeueForgotCard(['c1', 'c2', 'c3', 'c4', 'c5'], 0, { gap: 3 });
    expect(looped.lastIndexOf('c1')).toBeGreaterThan(0);

    prog = recordRecallGrade(prog, 'deck-1', 'c1', 'good', '2026-12-21T10:00:00Z');
    expect(prog.masteredIds).toContain('c1');
    const result = buildSmartRecallQueue(cards, prog, { nowMs: Date.parse('2026-12-21T10:00:00Z') });
    expect(result.queue.map((c) => c.id)).toContain('c2');
  });
});

describe('Journey 6 — Starred Split-Pane & Quick Revise', () => {
  it('sorts bookmarks numerically by Q#, strips raw mangled LaTeX snippets, rejects non-https videos, and renders QuickReviseView', () => {
    const sorted = groupAndSortBookmarks([
      { id: 't1__q10', testId: 't1', testFilename: 't1.json', testTitle: 'Test 1', subject: 'Physics', qId: 'q10', number: 10, pyqTag: '', createdAt: '2026-12-01T00:00:00Z' },
      { id: 't1__q2', testId: 't1', testFilename: 't1.json', testTitle: 'Test 1', subject: 'Physics', qId: 'q2', number: 2, pyqTag: '', createdAt: '2026-12-01T00:00:00Z' },
    ]);
    expect(sorted[0].items.map((b) => b.number)).toEqual([2, 10]);

    const snip = extractQuestionSnippet('<p>Evaluate $\\frac{1}{2}$ + <b>bold</b></p>');
    expect(snip).not.toContain('<b>');
    expect(resolveQuestionVideoUrl({ videoUrl: 'https://youtu.be/abc123' })).toBe('https://youtu.be/abc123');
    expect(resolveQuestionVideoUrl({ videoUrl: 'http://insecure.example/vid' })).toBeNull();
    expect(resolveQuestionVideoUrl({ videoUrl: 'javascript:alert(1)' })).toBeNull();

    render(
      <QuickReviseView
        items={[
          { id: 'v1', subject: 'Physics', status: 'active', type: 'note', title: 'Gauss Rule', htmlContent: '<p>Check closed surface</p>', createdAt: Date.now() },
        ]}
        onAddItem={async () => {}}
        onToggleStatus={async () => {}}
        onDeleteItem={async () => {}}
      />,
    );
    expect(screen.getByText('Gauss Rule')).toBeTruthy();
  });
});

describe('Journey 7 — Validator, Auto-Repair, IndexedDB Backup Round-Trip & Strict Conditional UI', () => {
  it('catches control-char LaTeX bugs, out-of-range keys, and stray prefixes in validator', () => {
    const { core } = loadStudyHubCore();
    const res = core.validateStudyHubTest({
      schemaVersion: 'studyhub-cbt-v1',
      title: 'Broken Test',
      sections: [{ id: 's1', name: 'Physics' }],
      questions: [
        {
          id: 'b1',
          num: 1,
          sectionId: 's1',
          type: 'mcq',
          questionHtml: '<p>Angle \u0009heta with \u0008eta, \u000Crac{1}{2}, \u000Dho</p>',
          options: ['c) Option A', '(2) Option B', 'Opt C', 'Opt D'],
          correctOptionIndex: 4,
          solutionHtml: '<p>Sol</p>',
        },
      ],
    });
    expect(res.valid).toBe(false);
    expect(res.errors.length).toBeGreaterThan(0);
  });

  it('preserves every IndexedDB store on upgrade & round-trips full backup export/import cleanly', async () => {
    expect(DB_NAME).toBe('studyhub_db');
    expect(DB_VERSION).toBe(6);

    await saveAttempt({
      attemptId: 'att-rt-1', testId: 't-rt', attemptNumber: 1, timestamp: '2026-12-20T00:00:00.000Z',
      score: 120, maxScore: 300, accuracy: 80, correct: 32, wrong: 8, unattempted: 35, timeSpentSeconds: 3600, notes: '',
    });
    await saveSession({
      testId: 't-rt-sess', engine: 'cbt-v1', attemptNumber: 1, elapsedSeconds: 120, paused: true, updatedAt: '2026-12-20T00:00:00.000Z',
    });
    await putBookmark({
      id: 't-rt__q1', testId: 't-rt', testFilename: 't-rt.json', testTitle: 'RT', subject: 'Physics', qId: 'q1', number: 1, pyqTag: '', createdAt: '2026-12-20T00:00:00.000Z',
    });
    await saveReaderProgress({ packId: 'pack-rt', lastQuestionIndex: 3, unlockedIds: ['q1'], updatedAt: '2026-12-20T00:00:00.000Z' });
    await putRevisionVaultItem({ id: 'rv-rt', subject: 'Physics', status: 'active', type: 'note', title: 'RT Note', htmlContent: '<p>Ok</p>', createdAt: Date.now() });
    await saveRecallProgress({ deckId: 'deck-rt', masteredIds: ['c1'], forgotIds: [], updatedAt: '2026-12-20T00:00:00.000Z' });
    await putMistakeVaultItem(buildMistakeSnapshotFromQuestion({
      testId: 't-rt', testTitle: 'RT', question: makeFullMockQuestions()[0], mistakeTag: 'calc_silly', personalRule: 'RT rule', nowIso: '2026-12-20T00:00:00.000Z',
    }));

    const payload = buildFullBackupPayload(
      await getAllAttemptsMap(),
      await getAllSessionsMap(),
      await getAllBookmarks(),
      await getAllReaderProgressMap(),
      await getAllRevisionVaultItems(),
      await getAllRecallProgressMap(),
      await getAllMistakeVaultItems(),
    );
    expect(payload.version).toBe(6);

    const merged = mergeFullBackupPayload({}, {}, [], JSON.stringify(payload), {}, [], {}, []);
    await replaceMergedBackupInDb(merged);

    expect(Object.keys(await getAllAttemptsMap())).toContain('t-rt');
    expect(Object.keys(await getAllSessionsMap())).toContain('t-rt-sess');
    expect((await getAllBookmarks()).length).toBeGreaterThanOrEqual(1);
    expect(Object.keys(await getAllReaderProgressMap())).toContain('pack-rt');
    expect((await getAllRevisionVaultItems()).some((v) => v.id === 'rv-rt')).toBe(true);
    expect(Object.keys(await getAllRecallProgressMap())).toContain('deck-rt');
    expect((await getAllMistakeVaultItems()).some((m) => m.personalRule === 'RT rule')).toBe(true);
    expect(Object.values(STORES)).toContain('fileCache');
  });

  it('obeys strict "If Available, Then Serve" for older chapter tests with zero shiftMeta, videoUrl, trapNote, or subtopic', () => {
    const legacyQs: SolutionQuestionData[] = [
      {
        id: 'lq1',
        num: 1,
        section: 'Physics',
        chapter: 'Kinematics',
        type: 'mcq',
        status: 'wrong',
        userAnswer: 'A',
        correctAnswer: 'B',
        marks: -1,
        timeSpentSec: 60,
        questionHtml: '<p>Legacy Q</p>',
        options: [{ id: 'a', label: 'A', html: '1' }, { id: 'b', label: 'B', html: '2' }],
        solutionHtml: '<p>Legacy sol</p>',
      },
    ];
    render(
      <PerformanceReport
        {...baseReportProps({
          testId: 'legacy-ch',
          testTitle: 'Legacy Chapter Drill',
          testSubject: 'Physics',
          attemptMetaText: 'Attempt #1',
          subtitleText: 'Chapter Drill',
          attemptId: 'att-legacy',
          score: -1,
          maxScore: 4,
          accuracy: 0,
          correct: 0,
          wrong: 1,
          unattempted: 0,
          timeSpentSeconds: 60,
          wrongSkippedCount: 1,
          wrongOnlyCount: 1,
          questions: legacyQs,
        })}
      />,
    );
    // Simple Practice Result View (no Full-Mock forensic report chrome)
    expect(screen.queryByTestId('pinned-kpi-deck')).toBeNull();
    expect(screen.queryByTestId('report-tab-btn-verdict')).toBeNull();
    expect(screen.queryByTestId('report-tab-btn-matrix')).toBeNull();
    expect(screen.queryByTestId('report-tab-btn-forensics')).toBeNull();
    expect(screen.queryByTestId('start-debrief-btn')).toBeNull();
    expect(screen.queryByTestId('debrief-clean-badge')).toBeNull();
    const summaryText = screen.getByTestId('practice-summary-card').textContent || '';
    expect(summaryText).toContain('-1 / 4');
    expect(summaryText).toContain('0%');
    expect(summaryText).not.toContain('2026 Shift %ile');
    expect(summaryText).not.toContain('Est. CRL');
    expect(summaryText).not.toContain('Recoverable Marks');

    // Simple filter pills exist
    expect(screen.getByTestId('practice-filter-all')).toBeTruthy();
    expect(screen.getByTestId('practice-filter-wrong')).toBeTruthy();
    expect(screen.getByTestId('practice-filter-unattempted')).toBeTruthy();
    expect(screen.getByTestId('practice-filter-correct')).toBeTruthy();
    expect(screen.getByTestId('practice-filter-starred')).toBeTruthy();

    // Clean Show Solution / Hide Solution toggle (no forced 2-step retry gate)
    expect(screen.queryByTestId('recall-gate-lq1')).toBeNull();
    expect(screen.queryByTestId('solution-box-lq1')).toBeNull();
    const toggleBtn = screen.getByTestId('toggle-solution-lq1');
    expect(toggleBtn.textContent).toContain('Show Solution');
    fireEvent.click(toggleBtn);
    expect(screen.getByTestId('solution-box-lq1').textContent).toContain('Legacy sol');
    expect(toggleBtn.textContent).toContain('Hide Solution');
    fireEvent.click(toggleBtn);
    expect(screen.queryByTestId('solution-box-lq1')).toBeNull();
    expect(screen.queryByTestId('report-watch-video-lq1')).toBeNull();
    expect(screen.queryByTestId('trap-note-lq1')).toBeNull();
  });
});

describe('Journey 8 — Static integrity, zero-prefetch loader & PDF filter sanity', () => {
  it('fixes Mistake Vault breadcrumb label and caches study files without eager startup fetches', async () => {
    const { html } = loadStudyHubCore();
    expect(html).toContain("tab === 'mistake-vault'");
    expect(html).toContain("? 'Mistake Vault'");

    const mockFetch = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }));
    const loader = createStudyFileLoader({ fetcher: mockFetch as unknown as typeof fetch });
    expect(mockFetch).toHaveBeenCalledTimes(0);

    const a = await loader.loadStudyFile({ filename: 'test-a.json', path: 'files/test-a.json' });
    const b = await loader.loadStudyFile({ filename: 'test-a.json', path: 'files/test-a.json' });
    expect(a).toEqual({ ok: true });
    expect(b).toEqual({ ok: true });
    expect(mockFetch).toHaveBeenCalledTimes(1);

    const pdfQs = makeFullMockQuestions().map((q) => ({ ...q })) as unknown as PdfEvaluatedQuestion[];
    expect(filterQuestionsForPdfExport(pdfQs, 'wrong_and_skipped')).toHaveLength(5);
  });
});

describe('Journey 9 — Crash, Close, Partial-Completion & Resilience', () => {
  it('saves Debrief cards immediately on tag (1-6), skips without writing junk, resumes at exact next card, and shows clean-attempt badge', async () => {
    const qs = makeFullMockQuestions();
    const triageQs = [qs[0], qs[1], qs[3]]; // q1 (wrong), q2 (wrong), q4 (unattempted easy)
    const savedMap = new Map<string, any>();

    const firstMount = render(
      <PerformanceReport
        {...baseReportProps({
          attemptId: 'att-debrief-resume',
          score: 165,
          maxScore: 300,
          accuracy: 80,
          correct: 2,
          wrong: 2,
          unattempted: 2,
          timeSpentSeconds: 9000,
          wrongSkippedCount: 4,
          wrongOnlyCount: 2,
          questions: triageQs,
          onSaveMistakeRecord: (rec) => {
            savedMap.set(rec.id, rec);
          },
        })}
      />,
    );

    // Launch Debrief
    fireEvent.click(screen.getByTestId('start-debrief-btn'));
    expect(screen.getByTestId('debrief-progress-label').textContent).toBe('Card 1 / 3');

    // Card 1: Skip without tagging -> MUST NOT write junk to mistakeVault
    fireEvent.click(screen.getByTestId('debrief-skip-btn'));
    expect(savedMap.size).toBe(0);
    await waitFor(() => {
      expect(screen.getByTestId('debrief-progress-label').textContent).toBe('Card 2 / 3');
    });

    // Card 2: Tag immediately via button/key '3' -> instant save without waiting for final card
    fireEvent.click(screen.getByTestId('debrief-tag-3'));
    await waitFor(() => {
      expect(savedMap.size).toBe(1);
      expect(screen.getByTestId('debrief-saved-pill')).toBeTruthy();
    });

    // Re-tagging same card merges idempotently (still 1 record, tag updated)
    fireEvent.click(screen.getByTestId('debrief-tag-1'));
    await waitFor(() => {
      const onlyRec = Array.from(savedMap.values())[0];
      expect(savedMap.size).toBe(1);
      expect(onlyRec.mistakeTag).toBe('calc_silly');
    });

    // Simulate closing/reloading mid-debrief after Card 2 tagged -> unmount & remount PerformanceReport
    firstMount.unmount();

    const sess = loadDebriefSession('att-debrief-resume');
    expect(sess).not.toBeNull();
    expect(sess!.completedQIds).toEqual([triageQs[1].id]);
    expect(sess!.skippedQIds).toEqual([triageQs[0].id]);

    render(
      <PerformanceReport
        {...baseReportProps({
          attemptId: 'att-debrief-resume',
          score: 165,
          maxScore: 300,
          accuracy: 80,
          correct: 2,
          wrong: 2,
          unattempted: 2,
          timeSpentSeconds: 9000,
          wrongSkippedCount: 4,
          wrongOnlyCount: 2,
          questions: triageQs,
          onSaveMistakeRecord: (rec) => {
            savedMap.set(rec.id, rec);
          },
        })}
      />,
    );

    const resumeBtn = screen.getByTestId('start-debrief-btn');
    expect(resumeBtn.textContent).toContain('Resume Debrief (2 / 3 left)');
    fireEvent.click(resumeBtn);
    // Resumes cleanly on first uncompleted card (Card 1 was skipped, Card 2 completed)
    expect(screen.getByTestId('debrief-progress-label').textContent).toBe('Card 1 / 3');

    // Clean attempt (0 wrong, 0 unattempted easy, 0 time traps) renders crisp badge instead of button
    clearDebriefSession('att-clean');
    const cleanQ: SolutionQuestionData = {
      id: 'qc1',
      num: 1,
      section: 'Physics',
      chapter: 'Kinematics',
      difficulty: 'easy',
      type: 'mcq',
      status: 'correct',
      userAnswer: 'A',
      correctAnswer: 'A',
      marks: 4,
      timeSpentSec: 45,
      questionHtml: '<p>Clean</p>',
      options: [{ id: 'a', label: 'A', html: '1' }],
      solutionHtml: '<p>Done</p>',
    };
    render(
      <PerformanceReport
        {...baseReportProps({
          attemptId: 'att-clean',
          score: 4,
          maxScore: 4,
          accuracy: 100,
          correct: 1,
          wrong: 0,
          unattempted: 0,
          timeSpentSeconds: 45,
          wrongSkippedCount: 0,
          wrongOnlyCount: 0,
          questions: [cleanQ],
        })}
      />,
    );
    expect(screen.getByTestId('debrief-clean-badge').textContent).toContain('Clean Attempt — Nothing to Debrief');
  });

  it('persists Mistake Re-Test session cleanly without duplicates and applies partial outcomes without touching unanswered items', () => {
    const baseQ = makeFullMockQuestions()[0];
    const rCorrect = {
      ...buildMistakeSnapshotFromQuestion({
        testId: 'm1',
        testTitle: 'Mock 1',
        question: { ...baseQ, id: 'q-c' },
        mistakeTag: 'concept_gap',
        nowIso: '2026-12-01T00:00:00.000Z',
      }),
      intervalDays: 3 as const,
      nextDueAt: '2026-12-04T00:00:00.000Z',
      lapses: 0,
    };
    const rWrong = {
      ...buildMistakeSnapshotFromQuestion({
        testId: 'm1',
        testTitle: 'Mock 1',
        question: { ...baseQ, id: 'q-w' },
        mistakeTag: 'calc_silly',
        nowIso: '2026-12-01T00:00:00.000Z',
      }),
      intervalDays: 7 as const,
      nextDueAt: '2026-12-08T00:00:00.000Z',
      lapses: 1,
    };
    const rSkipped = {
      ...buildMistakeSnapshotFromQuestion({
        testId: 'm1',
        testTitle: 'Mock 1',
        question: { ...baseQ, id: 'q-s' },
        mistakeTag: 'formula_forgot',
        nowIso: '2026-12-01T00:00:00.000Z',
      }),
      intervalDays: 3 as const,
      nextDueAt: '2026-12-04T00:00:00.000Z',
      lapses: 2,
    };

    const res = applyMistakeReTestOutcome(
      [rCorrect, rWrong, rSkipped],
      {
        [rCorrect.id]: 'correct',
        [rWrong.id]: 'wrong',
        [rSkipped.id]: 'unattempted',
      },
      '2026-12-10T10:00:00.000Z',
    );

    expect(res.advancedCount).toBe(1);
    expect(res.resetCount).toBe(1);
    expect(res.untouchedCount).toBe(1);
    expect(res.nextRecords[0].intervalDays).toBe(7); // 3 -> 7
    expect(res.nextRecords[1].intervalDays).toBe(1); // 7 -> 1
    expect(res.nextRecords[1].status).toBe('due');
    expect(res.nextRecords[1].lapses).toBe(2);
    // Unanswered item must stay completely untouched!
    expect(res.nextRecords[2]).toEqual(rSkipped);

    // MistakeVaultView shows Resume Mistake Re-Test (X/N answered) when active session exists
    render(
      <MistakeVaultView
        records={[rCorrect, rWrong, rSkipped]}
        activeReTestSession={{ answered: 2, total: 3 }}
        onSaveRecord={() => {}}
        onDeleteRecord={() => {}}
        onSendToRecall={() => {}}
        onStartDueReTest={() => {}}
      />,
    );
    expect(screen.getByTestId('mv-start-retest-btn').textContent).toContain('Resume Mistake Re-Test (2/3 answered)');

    const { html } = loadStudyHubCore();
    expect(html).toContain("const MISTAKE_RETEST_SESSION_ID = 'mistake-retest-active'");
    expect(html).toContain('Resume Mistake Re-Test (${answeredQs}/${totalQs} answered)');
  });

  it('enforces Full-Mock examEndTimestamp crash recovery, Integrity Badge, and 500ms focus-loss debounce', () => {
    const startMs = 1_700_000_000_000;
    const endTs = computeExamEndTimestamp(10800, startMs);
    expect(endTs).toBe(startMs + 10_800_000);

    // Reopen 10 minutes later -> still valid with 170 min left
    const midReopen = evaluateFullMockReopen({
      examEndTimestamp: endTs,
      totalDurationSec: 10800,
      nowMs: startMs + 600_000,
    });
    expect(midReopen.expired).toBe(false);
    expect(midReopen.remainingSec).toBe(10200);
    expect(midReopen.elapsedSec).toBe(600);

    // Reopen 4 hours later -> expired, triggers immediate auto-submit
    const lateReopen = evaluateFullMockReopen({
      examEndTimestamp: endTs,
      totalDurationSec: 10800,
      nowMs: startMs + 14_400_000,
    });
    expect(lateReopen.expired).toBe(true);
    expect(lateReopen.remainingSec).toBe(0);

    // 500ms focus-loss debounce
    expect(shouldRecordFocusLoss(0, startMs, 500)).toBe(true);
    expect(shouldRecordFocusLoss(startMs, startMs + 120, 500)).toBe(false);
    expect(shouldRecordFocusLoss(startMs, startMs + 501, 500)).toBe(true);

    // PerformanceReport Integrity Badge
    render(
      <PerformanceReport
        {...baseReportProps({
          attemptId: 'att-fm-resumed',
          isFullMock: true,
          isNonStandard: true,
          focusLossCount: 2,
          questions: [makeFullMockQuestions()[0]],
        })}
      />,
    );
    const badge = screen.getByTestId('report-integrity-badge');
    expect(badge.textContent).toContain('Interrupted / Resumed');
    expect(badge.textContent).toContain('Focus Loss: 2');
  });

  it('handles empty trapNote gracefully on SolutionCard, deduplicates Rulebook & Mistake Recall Deck, and suppresses Mentor popups in all focus modes', () => {
    const onSendToRecall = vi.fn();
    const qNoTrap: SolutionQuestionData = {
      id: 'q-nt',
      num: 1,
      section: 'Chemistry',
      chapter: 'Ionic Equilibrium',
      type: 'mcq',
      status: 'wrong',
      userAnswer: 'A',
      correctAnswer: 'B',
      marks: -1,
      timeSpentSec: 70,
      questionHtml: '<p>pH of buffer</p>',
      options: [{ id: 'a', label: 'A', html: '4' }, { id: 'b', label: 'B', html: '5' }],
      solutionHtml: '<p>Use Henderson equation</p>',
      trapNote: '',
    };
    render(
      <SolutionCard
        question={qNoTrap}
        isStarred={false}
        mistakeTag="formula_forgot"
        inRecallDeck={false}
        activeRecallReveal={true}
        onToggleStar={() => {}}
        onToggleMistakeTag={() => {}}
        onSendToRecall={onSendToRecall}
      />,
    );
    // Empty trapNote doesn't crash or leave empty box; Step 1 & 1-click reveal work cleanly
    expect(screen.queryByTestId('trap-note-q-nt')).toBeNull();
    fireEvent.click(screen.getByTestId('reveal-solution-q-nt'));
    expect(screen.getByTestId('solution-box-q-nt').textContent).toContain('Henderson');

    // Send to Recall Deck fires & shows sourceMistakeId dedupe on Mistake Recall Deck
    fireEvent.click(screen.getByTestId('send-to-recall-q-nt'));
    expect(onSendToRecall).toHaveBeenCalledTimes(1);

    // Rulebook dedupe (case-insensitive + whitespace, ignores empty rules) & Mistake Recall Deck dedupe
    const r1 = buildMistakeSnapshotFromQuestion({
      testId: 'm1',
      testTitle: 'Mock 1',
      question: qNoTrap,
      mistakeTag: 'formula_forgot',
      personalRule: '  Check   ionic strength  ',
      inRecallDeck: true,
    });
    const r2 = buildMistakeSnapshotFromQuestion({
      testId: 'm2',
      testTitle: 'Mock 2',
      question: { ...qNoTrap, id: 'q-nt-2' },
      mistakeTag: 'formula_forgot',
      personalRule: 'check ionic strength',
      inRecallDeck: true,
    });
    const rEmpty = buildMistakeSnapshotFromQuestion({
      testId: 'm3',
      testTitle: 'Mock 3',
      question: { ...qNoTrap, id: 'q-empty' },
      mistakeTag: 'calc_silly',
      personalRule: '   ',
      inRecallDeck: true,
    });
    const book = compilePersonalRulebook([r1, r2, rEmpty]);
    expect(book).toHaveLength(1);
    expect(book[0].entries).toHaveLength(1);
    expect(book[0].entries[0].frequency).toBe(2);

    const dupDeck = buildMistakeRecallDeck([r1, { ...r1 }]);
    expect(dupDeck.cards).toHaveLength(1);
    expect(dupDeck.cards[0].sourceMistakeId).toBe(r1.id);

    // Mentor Check-In suppression across all 7 active modes + Sprint partial exit + offline filtering
    expect(shouldSuppressMentorCheckIn('home')).toBe(false);
    for (const activeMode of [
      'full-mock',
      'chapter-test',
      'debrief',
      'mistake-retest',
      'study-reader',
      'recall-focus',
      'mentor-sprint',
    ]) {
      expect(shouldSuppressMentorCheckIn(activeMode)).toBe(true);
    }

    const shortExit = evaluateSprintExit(
      {
        sprintId: 'sp1',
        durationMinutes: 10,
        queueIds: ['1', '2', '3', '4', '5', '6'],
        completedIds: ['1', '2'],
        skippedIds: [],
        currentIndex: 2,
        updatedAt: '2026-12-29T10:00:00Z',
      },
      { totalSprints: 4, dailyStreak: 2, lastSprintDate: '2026-12-28' },
      '2026-12-29',
    );
    expect(shortExit.streakCounted).toBe(false);
    expect(shortExit.stats.dailyStreak).toBe(2);

    const validExit = evaluateSprintExit(
      {
        sprintId: 'sp1',
        durationMinutes: 10,
        queueIds: ['1', '2', '3', '4', '5', '6'],
        completedIds: ['1', '2', '3'],
        skippedIds: [],
        currentIndex: 3,
        updatedAt: '2026-12-29T10:00:00Z',
      },
      { totalSprints: 4, dailyStreak: 2, lastSprintDate: '2026-12-28' },
      '2026-12-29',
    );
    expect(validExit.streakCounted).toBe(true);
    expect(validExit.stats.dailyStreak).toBe(3);

    const filtered = filterAvailableSprintItems([
      { id: 'ok-1' },
      { id: 'off-1', offlineUnavailable: true },
      { id: 'ok-2' },
    ]);
    expect(filtered.available.map((x) => x.id)).toEqual(['ok-1', 'ok-2']);
    expect(filtered.skippedOfflineCount).toBe(1);
  });
});

