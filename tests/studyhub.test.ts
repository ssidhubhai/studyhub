import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {
  createTimestampTimerState,
  computeTimerSnapshot,
  pauseTimestampTimer,
  resumeTimestampTimer,
  switchQuestionTimer,
} from '../src/lib/timer';
import {
  extractTargetedReattemptIds,
  extractQuestionSnippet,
  buildBookmarkId,
  resolveBookmarkSubject,
  groupAndSortBookmarks,
  sortBookmarksRecent,
} from '../src/lib/cbt-helpers';
import {
  buildFullBackupPayload,
  mergeFullBackupPayload,
  normalizeBookmarkRecord,
  normalizeRevisionVaultItem,
  sanitizeAttemptForStorage,
  type AttemptRecord,
  type RevisionVaultItem,
} from '../src/lib/db';
import {
  resolveVaultSubject,
  filterRevisionVaultItems,
  computeRevisionVaultCounts,
  buildVaultSourceLabel,
  estimateDataUrlBytes,
  isRedundantVaultTitle,
  MAX_VAULT_IMAGE_BYTES,
} from '../src/lib/vault-helpers';
import {
  RECALL_SCHEMA_VERSION,
  validateRecallDeck,
  isRecallDeckObject,
  createEmptyRecallProgress,
  markCardMastered,
  markCardForgot,
  requeueForgotCard,
  filterRecallCards,
  computeDeckMastery,
  getNextSequentialCardId,
  buildSmartRecallQueue,
  computeDeckScheduleStats,
  computeNextReviewState,
  computeRetrievability,
  previewNextIntervals,
  recordRecallGrade,
  searchRecallCards,
} from '../src/lib/recall-helpers';
import {
  MISTAKE_TAGS,
  buildMistakeTagKey,
  countMistakeTagsForAttempt,
  isRecallEligibleMistakeTag,
  isValidMistakeTag,
  migrateLegacyMistakeTag,
  migrateMistakeTagMap,
  toggleMistakeTagInMap,
} from '../src/lib/mistake-tags';
import {
  MISTAKE_RECALL_DECK_ID,
  advanceMistakeSchedule,
  buildMistakeRecallDeck,
  buildMistakeSnapshotFromQuestion,
  compilePersonalRulebook,
  computeMistakeVaultStats,
  estimateMistakeReTestMinutes,
  getDueMistakes,
  getMistakeOutcome,
  getTopPreFlightRules,
  normalizeMistakeVaultRecord,
  resolveOutcomeFromQuestionStatus,
} from '../src/lib/mistake-vault';
import {
  computeProgressRangeSummary,
  computeStudentProgress,
  formatTrackerDuration,
  toLocalDateKey,
} from '../src/lib/progressTracker';
import {
  computeCrossMockIntelligence,
  computeRecurringBleederRadar,
} from '../src/lib/cross-mock';
import { LruCache } from '../src/lib/lru-cache';
import {
  buildStudyFileUrl,
  computeManifestItemVersion,
  createStudyFileLoader,
  resolveStudyFileKey,
} from '../src/lib/file-loader';
import {
  buildPortableReportHtml,
  filterQuestionsForPdfExport,
  getPdfExportCounts,
} from '../src/lib/pdf-export';
import {
  computeSilentLockState,
  resolveSolutionMethods,
  shouldShowMethodSwitcher,
  computePackProgressSummary,
} from '../src/lib/reader-helpers';
import { normalizeLatexSpacingSuperscripts } from '../src/lib/render-utils';
import {
  mergeAllCloudRecords,
  mergeBookmarksForSync,
  mergeMistakeVaultForSync,
  mergeRecallProgressForSync,
} from '../src/lib/cloud-merge';
import {
  classifyItemSubFolder,
  buildSubjectSummaries,
  buildSubjectSubfolders,
  selectDisplayTags,
  searchWorkspaceItems,
  buildContinueStudyingEntries,
  buildSubjectCategoryTabs,
  formatStarredRowBadge,
  normalizeWorkspaceSubject,
  normalizeManifestDocument,
  serializeManifestDocument,
  ensureVirtualFolderPath,
  resolveBatchFolderAssignments,
  formatUploadBatchSummary,
  createVirtualFolder,
  renameVirtualFolder,
  deleteVirtualFolderSafe,
  moveItemToFolder,
  getFolderDisplayLabel,
  setFolderDisplayLabel,
  renameManifestItem,
  isFilePathShared,
  moveManifestItemToTarget,
  duplicateManifestItem,
  moveVirtualFolderToTarget,
  duplicateVirtualFolderToTarget,
  pushHistorySnapshot,
  popUndoSnapshot,
  popRedoSnapshot,
  buildFolderPathLabel,
  getFolderDirectItemCount,
  getFolderSubtreeItemCount,
  sanitizeVideoUrl,
  isValidHttpsVideoUrl,
  resolveQuestionVideoUrl,
  hasQuestionSolution,
  getAvailableSubfoldersForUpload,
  resolveUploadDestinationPreview,
} from '../src/lib/workspace-helpers';
import {
  normalizeTestAnalytics,
  interpolateShiftPercentile,
  computeChapterDifficultyMatrix,
  computeTimeTrapDiagnostics,
  computeExtendedReportAnalytics,
  DEFAULT_CANDIDATE_BASE,
  isFullMockTest,
  interpolateShiftMetaPercentile,
  computeSubjectSectionMatrix,
  computeFourQuadrantForensics,
  computeHourlyStaminaSplit,
  computeAnswerSwitchAudit,
  computeForensicDifficultyChapter,
  buildMistakeLogMarkdown,
  computeNetNegatives,
  computeRecoverableMarks,
  computeNegativeMarkClassifier,
  computeWhatIfSimulation,
  computeSubjectDifficultyHeatmap,
  computeChapterActionBuckets,
  computeQuestionSelectionIQ,
  computeRoundStrategyReplay,
  computeTiltDominoStreaks,
  computeAttemptTimelineStrip,
  computePostMockPrescription,
} from '../src/lib/analytics-helpers';
import {
  TOUR_VERSION,
  TOUR_STORAGE_KEY,
  TOUR_SLIDE_COUNT,
  GUIDE_PHASES,
  clampTourSlideIndex,
  getGuidePhaseForStep,
  hasSeenOnboardingTour,
  markOnboardingTourSeen,
  shouldShowOnboardingBanner,
  isFocusSafeForOnboarding,
  openTourFromBanner,
  replayTourFromNavbar,
  dismissOnboardingBanner,
  closeOnboardingTour,
  shouldMirrorOnboardingToCloud,
  buildOnboardingPreferencePayload,
  normalizeOnboardingPreference,
  type TourSessionState,
} from '../src/lib/onboarding-helpers';

function loadStudyHubCore() {
  const htmlPath = path.resolve(process.cwd(), 'index.html');
  const html = fs.readFileSync(htmlPath, 'utf8');
  const match = html.match(/<script id="studyhub-app-script">([\s\S]*?)<\/script>/);
  assert.ok(match, 'index.html must contain <script id="studyhub-app-script">');

  const sandbox: Record<string, unknown> = {
    window: {},
    TextEncoder,
    TextDecoder,
    btoa,
    atob,
    crypto: globalThis.crypto,
    setTimeout,
    clearTimeout,
    URL,
    Date,
    Math,
    Array,
    Object,
    String,
    Number,
    Boolean,
    Set,
    Map,
    Error,
    RegExp,
    JSON,
    Promise,
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(match[1], sandbox);
  assert.ok(sandbox.StudyHubCore, 'StudyHubCore must be attached to window');
  return sandbox.StudyHubCore as Record<string, any>;
}

const core = loadStudyHubCore();

test('sanitizeFilename normalizes spaces, accents, and symbols for JSON CBT and HTML test files', () => {
  assert.equal(core.sanitizeFilename('JEE Main — Mock Test 01!.JSON'), 'jee-main-mock-test-01.json');
  assert.equal(core.sanitizeFilename('SN1 & SN2 — Hinglish Test!.HTML'), 'sn1-sn2-hinglish-test.html');
  assert.equal(core.sanitizeFilename('JEE_Main Mock (04).htm'), 'jee-main-mock-04.htm');
  assert.equal(core.sanitizeFilename('   ---   .htm'), 'interactive-test.htm');
});

test('titleFromFilename strips timestamps/extensions and preserves academic acronyms', () => {
  assert.equal(core.titleFromFilename('jee_main-sn1_vs_sn2-test.html'), 'JEE Main SN1 Vs SN2 Test');
  assert.equal(core.titleFromFilename('1734100004-ph_equilibrium_pyq.html'), 'pH Equilibrium PYQ');
  assert.equal(core.titleFromFilename('3d_vectors_ncert.htm'), '3D Vectors NCERT');
});

test('guessSubject and normalizeSubject map tests cleanly into the 6 subject categories', () => {
  assert.equal(core.guessSubject('gauss_law_electrostatics.html'), 'Physics');
  assert.equal(core.guessSubject('aldehyde_ketone_reactions.html'), 'Organic');
  assert.equal(core.guessSubject('thermodynamics_entropy.html'), 'Physical & Inorganic');
  assert.equal(core.guessSubject('definite_integration_king_rule.html'), 'Maths');
  assert.equal(core.guessSubject('full_syllabus_mock_test_1.html'), 'Full Mock');
  assert.equal(core.guessSubject('misc_practice_sheet.html'), 'Other');

  assert.equal(core.normalizeSubject('Mock Tests'), 'Full Mock');
  assert.equal(core.normalizeSubject('Physics'), 'Physics');
  assert.equal(core.normalizeSubject('Unknown Category'), 'Other');
});

test('validateUploadFile accepts .json/.html/.htm under 25MB and rejects .pdf and invalid files', () => {
  assert.equal(core.validateUploadFile({ name: 'jee-mock-01.JSON', size: 15000 }).ok, true);
  assert.equal(core.validateUploadFile({ name: 'electrostatics.HTML', size: 5000 }).ok, true);
  assert.equal(core.validateUploadFile({ name: 'mock-01.htm', size: 12000 }).ok, true);

  const rejectedPdf = core.validateUploadFile({ name: 'chapter-notes.pdf', size: 1024 });
  assert.equal(rejectedPdf.ok, false);
  assert.match(rejectedPdf.error, /only \.json .* and \.html\/\.htm/i);

  const badExt = core.validateUploadFile({ name: 'archive.zip', size: 500 });
  assert.equal(badExt.ok, false);
  assert.match(badExt.error, /not supported/i);

  const tooBig = core.validateUploadFile({ name: 'huge.json', size: 26 * 1024 * 1024 });
  assert.equal(tooBig.ok, false);
  assert.match(tooBig.error, /25 MB/i);
});

test('detectGitHubRepo and resolveDefaultOwnerConfig default to ssidhubhai/studyhub/main on Vercel', () => {
  assert.deepEqual(
    { ...core.detectGitHubRepo('rohan-dev.github.io', '/study-hub/') },
    { owner: 'rohan-dev', repo: 'study-hub' }
  );
  assert.deepEqual(
    { ...core.resolveDefaultOwnerConfig('studyhub.vercel.app', '/') },
    { owner: 'ssidhubhai', repo: 'studyhub', branch: 'main' }
  );
  assert.deepEqual(
    { ...core.resolveDefaultOwnerConfig('localhost', '/') },
    { owner: 'ssidhubhai', repo: 'studyhub', branch: 'main' }
  );
  assert.deepEqual(
    { ...core.resolveDefaultOwnerConfig('alex-dev.github.io', '/tests-hub/') },
    { owner: 'alex-dev', repo: 'tests-hub', branch: 'main' }
  );
});

test('public/ path mapping targets public/ in GitHub repo and root-relative files/ in browser', () => {
  assert.equal(core.MANIFEST_PATH, 'public/data/manifest.json');
  assert.equal(core.toRepoPath('files/1734-mock.html'), 'public/files/1734-mock.html');
  assert.equal(core.toRepoPath('./files/1734-mock.html'), 'public/files/1734-mock.html');
  assert.equal(core.toRepoPath('public/files/1734-mock.html'), 'public/files/1734-mock.html');

  assert.equal(core.toPublicPath('files/1734-mock.html'), 'files/1734-mock.html');
  assert.equal(core.toPublicPath('public/files/1734-mock.html'), 'files/1734-mock.html');
  assert.equal(core.toPublicPath('./public/files/1734-mock.html'), 'files/1734-mock.html');
});

test('Base64 helpers strip data URL prefixes and preserve math symbols & Hinglish text', () => {
  assert.equal(
    core.stripDataUrlBase64('data:text/html;charset=utf-8;base64,PGgxPkhpPC9oMT4='),
    'PGgxPkhpPC9oMT4='
  );
  const sample = 'ΔG° = ΔH° − TΔS° · ∑∫ → π/4 · ऊर्जा और गति (Hinglish: samajh aaya?)';
  const encoded = core.utf8ToBase64(sample);
  assert.equal(core.base64ToUtf8(encoded), sample);
});

test('isSafeRelativePath blocks unsafe URLs and parseManifestText supports CBT JSON + HTML while filtering PDFs', () => {
  assert.equal(core.isSafeRelativePath('files/123-test.json'), true);
  assert.equal(core.isSafeRelativePath('files/123-test.html'), true);
  assert.equal(core.isSafeRelativePath('javascript:alert(1)'), false);
  assert.equal(core.isSafeRelativePath('https://evil.example/a.html'), false);
  assert.equal(core.isSafeRelativePath('../secret.json'), false);

  assert.deepEqual([...core.parseManifestText('', 'application/json')], []);
  assert.deepEqual([...core.parseManifestText('<!doctype html><html></html>', 'text/html')], []);

  const mixed = JSON.stringify([
    { id: 'c1', title: 'JEE CBT 1', subject: 'Physics', type: 'Native CBT', format: 'cbt-v1', filename: 'jee1.json', path: 'files/jee1.json' },
    { id: 't1', title: 'Optics Test', subject: 'Physics', type: 'Interactive Test', filename: 'optics.html', path: 'files/optics.html' },
    { id: 'p1', title: 'Legacy PDF', subject: 'Physics', type: 'PDF Notes', filename: 'notes.pdf', path: 'files/notes.pdf' },
    { id: 't2', title: 'Full Mock 1', subject: 'Mock Tests', type: 'Mock Test', filename: 'mock1.htm', path: 'files/mock1.htm' }
  ]);
  const parsed = core.parseManifestText(mixed, 'application/json');
  assert.equal(parsed.length, 3);
  assert.equal(core.isNativeCbtItem(parsed[0]), true);
  assert.equal(core.isNativeCbtItem(parsed[1]), false);
  assert.equal(parsed[2].id, 't2');
  assert.equal(parsed[2].subject, 'Full Mock');
});

test('serializeSession and deserializeSession preserve DOM snapshot, timer, paused state, and customState', () => {
  const session = {
    testId: 'test-physics-1',
    attemptNumber: 2,
    elapsedSeconds: 427.9,
    paused: true,
    updatedAt: '2026-12-15T10:00:00.000Z',
    domSnapshot: {
      scrollX: 0,
      scrollY: 640,
      fields: [
        { tag: 'input', type: 'radio', name: 'q1', value: 'B', index: 1, checked: true },
        { tag: 'input', type: 'text', id: 'q2-num', index: 4, value: '9.8' }
      ]
    },
    customState: { currentQuestionIndex: 5, flagged: [2, 5] }
  };

  const json = core.serializeSession(session);
  assert.equal(typeof json, 'string');
  const restored = core.deserializeSession(json);
  assert.equal(restored.testId, 'test-physics-1');
  assert.equal(restored.attemptNumber, 2);
  assert.equal(restored.elapsedSeconds, 427);
  assert.equal(restored.paused, true);
  assert.equal(restored.domSnapshot.scrollY, 640);
  assert.equal(restored.domSnapshot.fields.length, 2);
  assert.equal(restored.domSnapshot.fields[0].checked, true);
  assert.equal(restored.domSnapshot.fields[1].value, '9.8');
  assert.deepEqual([...restored.customState.flagged], [2, 5]);

  // Malformed or incomplete payloads return null safely
  assert.equal(core.deserializeSession('{bad json'), null);
  assert.equal(core.deserializeSession(JSON.stringify({ elapsedSeconds: 10 })), null);
  assert.equal(core.serializeSession(null), null);
});

test('buildAttemptRecord, computeAccuracy, computeDashboardStats, and getTestPerformanceSummary calculate metrics accurately', () => {
  assert.equal(core.computeAccuracy(72, 100, 18, 2), 90);
  assert.equal(core.computeAccuracy(75, 100, 0, 0), 75);

  const a1 = core.buildAttemptRecord({
    attemptId: 'att-1',
    testId: 't1',
    score: 64,
    maxScore: 100,
    correct: 16,
    wrong: 4,
    unattempted: 5,
    timeSpentSeconds: 900,
    timestamp: '2026-12-10T10:00:00.000Z',
    notes: 'Silly sign mistake in Q4'
  }, []);

  assert.equal(a1.attemptNumber, 1);
  assert.equal(a1.accuracy, 80);

  const a2 = core.buildAttemptRecord({
    attemptId: 'att-2',
    testId: 't1',
    score: 88,
    maxScore: 100,
    correct: 22,
    wrong: 2,
    unattempted: 1,
    timeSpentSeconds: 740,
    timestamp: '2026-12-14T10:00:00.000Z',
    notes: 'Clean revision!'
  }, [a1]);

  assert.equal(a2.attemptNumber, 2);
  assert.equal(a2.accuracy, 91.7);

  const summary = core.getTestPerformanceSummary([a1, a2]);
  assert.equal(summary.count, 2);
  assert.equal(summary.best.attemptId, 'att-2');
  assert.equal(summary.latest.attemptId, 'att-2');
  assert.equal(summary.fastest.attemptId, 'att-2');
  assert.equal(summary.avgAccuracy, 85.9);

  const dash = core.computeDashboardStats([{ id: 't1' }, { id: 't2' }], { t1: [a1, a2] });
  assert.equal(dash.totalTests, 2);
  assert.equal(dash.completedAttempts, 2);
  assert.equal(dash.avgAccuracy, 85.9);

  assert.equal(core.getTestStatus('t1', { t1: { testId: 't1' } }, { t1: [a1] }), 'In Progress');
  assert.equal(core.getTestStatus('t1', {}, { t1: [a1] }), 'Completed');
  assert.equal(core.getTestStatus('t2', {}, { t1: [a1] }), 'Not Started');
});

test('compareAttempts computes score/accuracy/time deltas and diffs fixed, new, and persistent mistakes', () => {
  const prev = core.buildAttemptRecord({
    attemptId: 'att-1',
    testId: 't1',
    score: 60,
    maxScore: 100,
    correct: 15,
    wrong: 5,
    unattempted: 5,
    timeSpentSeconds: 1200,
    questionBreakdown: [
      { id: '1', label: 'Q1', status: 'correct' },
      { id: '2', label: 'Q2', status: 'wrong' },
      { id: '3', label: 'Q3', status: 'wrong' },
      { id: '4', label: 'Q4', status: 'unattempted' }
    ]
  }, []);

  const curr = core.buildAttemptRecord({
    attemptId: 'att-2',
    testId: 't1',
    score: 80,
    maxScore: 100,
    correct: 20,
    wrong: 2,
    unattempted: 3,
    timeSpentSeconds: 950,
    questionBreakdown: [
      { id: '1', label: 'Q1', status: 'wrong' },      // New mistake
      { id: '2', label: 'Q2', status: 'correct' },    // Fixed mistake
      { id: '3', label: 'Q3', status: 'wrong' },      // Persistent mistake
      { id: '4', label: 'Q4', status: 'correct' }
    ]
  }, [prev]);

  const diff = core.compareAttempts(prev, curr);
  assert.equal(diff.scoreDelta, 20);
  assert.equal(diff.accuracyDelta, 15.9);
  assert.equal(diff.timeDeltaSeconds, -250);
  assert.equal(diff.hasQuestionDiff, true);
  assert.deepEqual(Array.from(diff.fixedMistakes, (q: any) => q.label), ['Q2']);
  assert.deepEqual(Array.from(diff.newMistakes, (q: any) => q.label), ['Q1']);
  assert.deepEqual(Array.from(diff.persistentMistakes, (q: any) => q.label), ['Q3']);
});

test('extractScoreFromText parses score/maxScore/correct/wrong/unattempted/accuracy from iframe result text', () => {
  const parsed = core.extractScoreFromText('Final Score: 76 / 100 | Correct: 20 | Wrong: 4 | Unattempted: 1 | Accuracy: 83.3%');
  assert.equal(parsed.score, 76);
  assert.equal(parsed.maxScore, 100);
  assert.equal(parsed.correct, 20);
  assert.equal(parsed.wrong, 4);
  assert.equal(parsed.unattempted, 1);
  assert.equal(parsed.accuracy, 83.3);
  assert.equal(core.extractScoreFromText('Just a question page with no score'), null);
});

test('buildBackupPayload and mergeBackupPayload deduplicate attempts and keep the newest paused session', () => {
  const existingAttempts = {
    t1: [{ attemptId: 'a1', testId: 't1', attemptNumber: 1, timestamp: '2026-12-10T10:00:00Z', score: 50, maxScore: 100, accuracy: 50 }]
  };
  const existingSessions = {
    t2: { testId: 't2', attemptNumber: 1, elapsedSeconds: 120, paused: true, updatedAt: '2026-12-12T10:00:00Z', domSnapshot: { scrollX: 0, scrollY: 0, fields: [] } }
  };

  const incomingPayload = core.buildBackupPayload(
    {
      t1: [
        { attemptId: 'a1', testId: 't1', attemptNumber: 1, timestamp: '2026-12-10T10:00:00Z', score: 50, maxScore: 100, accuracy: 50 },
        { attemptId: 'a2', testId: 't1', attemptNumber: 2, timestamp: '2026-12-14T10:00:00Z', score: 85, maxScore: 100, accuracy: 85 }
      ]
    },
    {
      t2: { testId: 't2', attemptNumber: 1, elapsedSeconds: 300, paused: true, updatedAt: '2026-12-15T10:00:00Z', domSnapshot: { scrollX: 0, scrollY: 120, fields: [] } }
    }
  );

  const merged = core.mergeBackupPayload(existingAttempts, existingSessions, JSON.stringify(incomingPayload));
  assert.equal(merged.addedAttempts, 1);
  assert.equal(merged.addedSessions, 1);
  assert.equal(merged.attempts.t1.length, 2);
  assert.equal(merged.sessions.t2.elapsedSeconds, 300);
});

test('filterAndSortTests filters by search query, subject, and status (In Progress / Completed / Not Started)', () => {
  const items = [
    { id: 't1', title: 'Optics Drill', subject: 'Physics', createdAt: '2026-12-10T10:00:00Z', tags: ['mirrors'] },
    { id: 't2', title: 'Alkene Test', subject: 'Organic', createdAt: '2026-12-14T10:00:00Z', tags: ['hydroboration'] },
    { id: 't3', title: 'Full Mock 01', subject: 'Full Mock', createdAt: '2026-12-12T10:00:00Z', tags: ['jee'] }
  ];
  const sessions = { t1: { testId: 't1', elapsedSeconds: 90, paused: true } };
  const attempts = { t2: [{ attemptId: 'a1', testId: 't2', score: 80, maxScore: 100, accuracy: 80 }] };

  const inProgress = core.filterAndSortTests(items, { status: 'In Progress' }, sessions, attempts);
  assert.deepEqual(inProgress.map((x: any) => x.id), ['t1']);

  const completed = core.filterAndSortTests(items, { status: 'Completed' }, sessions, attempts);
  assert.deepEqual(completed.map((x: any) => x.id), ['t2']);

  const notStarted = core.filterAndSortTests(items, { status: 'Not Started' }, sessions, attempts);
  assert.deepEqual(notStarted.map((x: any) => x.id), ['t3']);

  const az = core.filterAndSortTests(items, { sort: 'az' }, sessions, attempts);
  assert.deepEqual(az.map((x: any) => x.id), ['t2', 't3', 't1']);

  const byTag = core.filterAndSortTests(items, { query: 'hydroboration' }, sessions, attempts);
  assert.deepEqual(byTag.map((x: any) => x.id), ['t2']);
});

test('retryOnConflict retries HTTP 409 SHA conflicts and fails immediately on 401', async () => {
  let calls = 0;
  const result = await core.retryOnConflict(async () => {
    calls++;
    if (calls < 3) {
      const err: any = new Error('SHA mismatch');
      err.status = 409;
      throw err;
    }
    return 'synced';
  }, 3, 0);
  assert.equal(result, 'synced');
  assert.equal(calls, 3);

  let authCalls = 0;
  await assert.rejects(async () => {
    await core.retryOnConflict(async () => {
      authCalls++;
      const err: any = new Error('Bad credentials');
      err.status = 401;
      throw err;
    }, 3, 0);
  }, /Bad credentials/);
  assert.equal(authCalls, 1);
});

test('public/data/manifest.json has valid schema and every referenced file exists in public/files/', () => {
  const manifestAbs = path.resolve(process.cwd(), 'public/data/manifest.json');
  assert.ok(fs.existsSync(manifestAbs), 'public/data/manifest.json must exist');
  const raw = fs.readFileSync(manifestAbs, 'utf8');
  const parsed = JSON.parse(raw);
  const normalized = normalizeManifestDocument(parsed);
  assert.ok(
    Array.isArray(parsed) || (parsed && typeof parsed === 'object' && parsed.version === 2 && Array.isArray(parsed.items)),
    'manifest.json must be a v1 JSON array or a v2 manifest object with items[]',
  );
  const items = normalized.items;
  assert.ok(items.length > 0, 'manifest.json must contain at least one item');

  const requiredKeys = ['id', 'title', 'subject', 'type', 'filename', 'path', 'size', 'createdAt', 'tags'];
  for (const item of items) {
    for (const key of requiredKeys) {
      assert.ok(key in item, `Manifest item missing required field "${key}"`);
    }
    assert.ok(core.isSupportedTestItem(item), `Manifest item "${item.title}" must be a supported .json or .html/.htm test`);
    assert.ok(!String(item.path).startsWith('public/'), 'Manifest path must be root-relative (files/...), not public/files/...');
    const diskPath = path.resolve(process.cwd(), core.toRepoPath(item.path));
    assert.ok(fs.existsSync(diskPath), `Referenced file missing on disk: ${diskPath}`);
  }
});

test('parseCbtTestJson validates studyhub-cbt-v1 schema and normalizes sections and questions', () => {
  assert.throws(() => core.parseCbtTestJson('{bad json'), /Invalid JSON syntax/i);
  assert.throws(() => core.parseCbtTestJson({ schemaVersion: 'wrong-v1', questions: [{}] }), /Unsupported schemaVersion/i);
  assert.throws(() => core.parseCbtTestJson({ schemaVersion: 'studyhub-cbt-v1', questions: [] }), /non-empty "questions"/i);

  const parsed = core.parseCbtTestJson({
    schemaVersion: 'studyhub-cbt-v1',
    title: 'Electrostatics & Calculus CBT',
    subtitle: 'Part Test 01',
    subject: 'Physics',
    tags: ['jee-main', 'pyq'],
    config: { defaultDurationMinutes: 60, perQuestionLimitSec: 90, marking: { correct: 4, incorrect: -1 } },
    sections: [
      { id: 'phy', name: 'Physics' },
      { id: 'math', name: 'Mathematics' }
    ],
    questions: [
      {
        id: 'q1',
        num: 1,
        sectionId: 'phy',
        type: 'mcq',
        pyqTag: 'JEE Main 2024',
        questionHtml: '<p>Find $E$ at distance $r$.</p>',
        options: [
          { id: 'A', html: '$kQ/r^2$' },
          { id: 'B', html: '$kQ/r$' },
          { id: 'C', html: '$0$' },
          { id: 'D', html: '$2kQ/r$' }
        ],
        correctAnswer: 'A',
        solutionHtml: '<p>Gauss law gives $E = kQ/r^2$.</p>'
      },
      {
        id: 'q2',
        num: 2,
        sectionId: 'math',
        type: 'numerical',
        questionHtml: '<p>Evaluate $\\int_0^2 3x^2\\,dx$.</p>',
        correctAnswer: '8'
      }
    ]
  });

  assert.equal(parsed.title, 'Electrostatics & Calculus CBT');
  assert.equal(parsed.sections.length, 2);
  assert.equal(parsed.questions.length, 2);
  assert.equal(parsed.questions[0].type, 'mcq');
  assert.equal(parsed.questions[0].options.length, 4);
  assert.equal(parsed.questions[1].type, 'numerical');
  assert.equal(parsed.config.perQuestionLimitSec, 90);
});

test('isCbtAnswerCorrect and evaluateCbtExam compute scores, negative marking, section stats, and speed quadrants', () => {
  const testData = core.parseCbtTestJson({
    schemaVersion: 'studyhub-cbt-v1',
    title: 'Sample CBT Exam',
    config: { defaultDurationMinutes: 30, perQuestionLimitSec: 60, marking: { correct: 4, incorrect: -1 }, numericalTolerance: 0.01 },
    sections: [
      { id: 's1', name: 'Physics' },
      { id: 's2', name: 'Maths' }
    ],
    questions: [
      { id: '1', num: 1, sectionId: 's1', type: 'mcq', options: [{ id: 'A', html: '1' }, { id: 'B', html: '2' }], correctAnswer: 'A' },
      { id: '2', num: 2, sectionId: 's1', type: 'mcq', options: [{ id: 'A', html: '1' }, { id: 'B', html: '2' }], correctAnswer: 'B' },
      { id: '3', num: 3, sectionId: 's2', type: 'numerical', correctAnswer: '12.5' },
      { id: '4', num: 4, sectionId: 's2', type: 'numerical', correctAnswer: '7' },
      { id: '5', num: 5, sectionId: 's2', type: 'mcq', options: [{ id: 'A', html: 'X' }, { id: 'B', html: 'Y' }], correctAnswer: 'A' }
    ]
  });

  assert.equal(core.isCbtAnswerCorrect(testData.questions[0], 'a'), true);
  assert.equal(core.isCbtAnswerCorrect(testData.questions[2], '12.50', 0.01), true);
  assert.equal(core.isCbtAnswerCorrect(testData.questions[2], '12.505', 0.01), true);
  assert.equal(core.isCbtAnswerCorrect(testData.questions[2], '12.6', 0.01), false);

  const res = core.evaluateCbtExam(testData, {
    answers: {
      '1': 'A',    // fast & correct (+4)
      '2': 'A',    // slow & wrong (-1)
      '3': '12.50',// slow & correct (+4)
      '4': '9'     // fast & wrong (-1)
      // '5' unattempted (0)
    },
    perQuestionTimeSec: {
      '1': 35,
      '2': 95,
      '3': 80,
      '4': 20,
      '5': 5
    },
    perQuestionLimitSec: 60,
    elapsedSeconds: 235
  });

  assert.equal(res.score, 6);
  assert.equal(res.maxScore, 20);
  assert.equal(res.correct, 2);
  assert.equal(res.wrong, 2);
  assert.equal(res.unattempted, 1);
  assert.equal(res.accuracy, 50);
  assert.equal(res.overtimeCount, 2);
  assert.deepEqual({ ...res.speedQuadrants }, {
    fastCorrect: 1,
    slowCorrect: 1,
    fastWrong: 1,
    slowWrong: 1,
    unattempted: 1
  });
  assert.equal(res.sectionStats.length, 2);
  assert.equal(res.sectionStats[0].section, 'Physics');
  assert.equal(res.sectionStats[0].score, 3);
  assert.equal(res.sectionStats[1].section, 'Maths');
  assert.equal(res.sectionStats[1].score, 3);
});

test('serializeSession and deserializeSession preserve Native CBT cbtState across reloads', () => {
  const raw = core.serializeSession({
    testId: 'cbt-mock-1',
    engine: 'cbt-v1',
    attemptNumber: 1,
    elapsedSeconds: 312,
    paused: false,
    updatedAt: '2026-12-15T12:00:00.000Z',
    cbtState: {
      currentQuestionIndex: 4,
      answers: { '1': 'B', '3': '42.5' },
      markedForReview: { '3': true },
      visited: { '1': true, '3': true, '5': true },
      perQuestionTimeSec: { '1': 45, '3': 130 },
      remainingTimeSec: 5088,
      totalDurationSec: 5400,
      perQuestionLimitSec: 120,
      activeSectionIds: ['phy', 'chem'],
      questionIds: ['1', '2', '3', '4', '5'],
      redoMode: false,
      soundEnabled: true
    }
  });
  assert.ok(raw);
  const restored = core.deserializeSession(raw);
  assert.equal(restored.engine, 'cbt-v1');
  assert.equal(restored.cbtState.currentQuestionIndex, 4);
  assert.equal(restored.cbtState.answers['3'], '42.5');
  assert.equal(restored.cbtState.markedForReview['3'], true);
  assert.equal(restored.cbtState.remainingTimeSec, 5088);
  assert.equal(restored.cbtState.perQuestionTimeSec['3'], 130);
});

test('getReviewPageSlice paginates large solution lists into batches of 10', () => {
  const items = Array.from({ length: 68 }, (_, i) => ({ id: String(i + 1), num: i + 1 }));
  const page1 = core.getReviewPageSlice(items, 10);
  assert.equal(page1.items.length, 10);
  assert.equal(page1.visibleCount, 10);
  assert.equal(page1.total, 68);
  assert.equal(page1.remaining, 58);
  assert.equal(page1.hasMore, true);

  const page7 = core.getReviewPageSlice(items, 70);
  assert.equal(page7.items.length, 68);
  assert.equal(page7.remaining, 0);
  assert.equal(page7.hasMore, false);
});

test('enforceLazyImageHtml adds loading="lazy" and decoding="async" without duplicating existing attributes', () => {
  const out = core.enforceLazyImageHtml('<p><img src="data:image/png;base64,AAA" alt="circuit"> <img src="x.png" loading="eager" decoding="sync"></p>');
  assert.match(out, /loading="lazy"/);
  assert.match(out, /decoding="async"/);
  assert.match(out, /loading="eager"/);
  assert.match(out, /decoding="sync"/);
});

test('buildAttemptRecord keeps localStorage compact and strips questionHtml, solutionHtml, and data:image payloads', () => {
  const attempt = core.buildAttemptRecord({
    testId: 'jee-full-68',
    score: 200,
    maxScore: 272,
    correct: 52,
    wrong: 8,
    unattempted: 8,
    notes: 'Check diagram data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk',
    questionBreakdown: [
      {
        id: 'q1',
        num: 1,
        sectionId: 'phy',
        section: 'Physics',
        type: 'mcq',
        status: 'correct',
        userAnswer: 'A',
        correctAnswer: 'A',
        marks: 4,
        timeSpentSec: 42,
        overtime: false,
        questionHtml: '<p>Huge question</p><img src="data:image/png;base64,AAAA">',
        solutionHtml: '<p>Huge solution</p>',
        options: [{ id: 'A', html: 'Opt A' }]
      }
    ]
  }, []);

  const jsonStr = JSON.stringify(attempt);
  assert.equal(jsonStr.includes('questionHtml'), false);
  assert.equal(jsonStr.includes('solutionHtml'), false);
  assert.equal(jsonStr.includes('"options"'), false);
  assert.equal(jsonStr.includes('data:image/'), false);
  assert.equal(attempt.questionBreakdown.length, 1);
  assert.equal(attempt.questionBreakdown[0].timeSpentSec, 42);
});

test('validateStudyHubTest rejects invalid keys, mismatched sections, and control-character LaTeX corruptions', () => {
  const broken = {
    schemaVersion: 'studyhub-cbt-v1',
    title: 'Broken Test',
    sections: [{ id: 'sec1', name: 'Physics' }],
    questions: [
      {
        number: 43,
        sectionId: 'sec1',
        type: 'mcq',
        questionHtml: 'Find $\u0008eta$ when $\u000crac{a}{b} = \u0009heta$ and $\u000dho = 2$',
        options: ['A) 1', '2', '3', '4'],
        correctOptionIndex: 1
      },
      {
        number: 44,
        sectionId: 'sec1',
        type: 'mcq',
        questionHtml: 'Out of range key',
        options: ['1', '2', '3', '4'],
        correctOptionIndex: 4
      },
      {
        number: 45,
        sectionId: 'missing-sec',
        type: 'numerical',
        questionHtml: 'Bad numerical key',
        correctAnswer: '12'
      }
    ]
  };

  const res = core.validateStudyHubTest(broken);
  assert.equal(res.valid, false);
  assert.ok(res.errors.some((e: string) => /Q43:.*\\b.*\\beta/i.test(e)));
  assert.ok(res.errors.some((e: string) => /Q43:.*\\f.*\\frac/i.test(e)));
  assert.ok(res.errors.some((e: string) => /Q43:.*\\t.*\\theta/i.test(e)));
  assert.ok(res.errors.some((e: string) => /Q43:.*\\r.*\\rho/i.test(e)));
  assert.ok(res.errors.some((e: string) => /Q44: Invalid correctOptionIndex \(expected 0-3, got 4\)/.test(e)));
  assert.ok(res.errors.some((e: string) => /Q45: sectionId "missing-sec"/.test(e)));
  assert.ok(res.errors.some((e: string) => /Q45: Invalid numerical correctAnswer/.test(e)));
  assert.ok(res.warnings.some((w: string) => /Q43 Option A: Redundant prefix "A\)"/.test(w)));
});

test('sanitizeStudyHubTest heals control characters, normalizes string keys, and strips redundant prefixes', () => {
  const dirty = {
    schemaVersion: 'studyhub-cbt-v1',
    title: 'Healable Test',
    sections: [{ id: 'phy', name: 'Physics' }],
    questions: [
      {
        number: 1,
        sectionId: 'phy',
        type: 'mcq',
        questionHtml: 'Given $\u0008eta = \u000crac{1}{2}$, angle $\u0009heta$, density $\u000dho$',
        options: ['A) $1$', 'b. $2$', '(2) $(t^3 - 6t^2)$', '(B) and (E) only'],
        correctOptionIndex: 'C',
        solutionHtml: 'Use $\u0009ext{slope} = \u0008ar{v}$'
      },
      {
        number: 2,
        sectionId: 'phy',
        type: 'numerical',
        questionHtml: 'Compute x',
        correctAnswer: '42.5'
      }
    ]
  };

  const healed = core.sanitizeStudyHubTest(dirty);
  const check = core.validateStudyHubTest(healed);
  assert.equal(check.valid, true);
  assert.equal(check.warnings.length, 0);
  assert.equal(healed.questions[0].questionHtml, 'Given $\\beta = \\frac{1}{2}$, angle $\\theta$, density $\\rho$');
  assert.equal(healed.questions[0].solutionHtml, 'Use $\\text{slope} = \\bar{v}$');
  assert.equal(healed.questions[0].correctOptionIndex, 2);
  assert.deepEqual([...healed.questions[0].options], ['$1$', '$2$', '$(t^3 - 6t^2)$', '(B) and (E) only']);
  assert.equal(healed.questions[1].correctAnswer, 42.5);
});

test('stripOptionPrefix removes redundant labels without breaking math or multi-statement JEE options', () => {
  assert.equal(core.stripOptionPrefix('c) $42\\text{ ms}^{-1}$'), '$42\\text{ ms}^{-1}$');
  assert.equal(core.stripOptionPrefix('(2) $(t^3 - 6t^2)$'), '$(t^3 - 6t^2)$');
  assert.equal(core.stripOptionPrefix('1. Constant acceleration'), 'Constant acceleration');
  assert.equal(core.stripOptionPrefix('(t^3 - 6t^2)'), '(t^3 - 6t^2)');
  assert.equal(core.stripOptionPrefix('(B) and (E) only'), '(B) and (E) only');
  assert.equal(core.stripOptionPrefix('(a) $\\to$ (i), (b) $\\to$ (iii)'), '(a) $\\to$ (i), (b) $\\to$ (iii)');
  assert.equal(core.stripOptionPrefix('(a) $36\\text{ km}$, (b) $60\\text{ s}$'), '(a) $36\\text{ km}$, (b) $60\\text{ s}$');
});

test('parseCbtTestJson and evaluateCbtExam support correctOptionIndex and mark missing/out-of-range keys as Unverified Key', () => {
  const testData = core.parseCbtTestJson({
    schemaVersion: 'studyhub-cbt-v1',
    title: 'Defensive Grading Test',
    sections: [{ id: 'phy', name: 'Physics' }],
    questions: [
      {
        id: 'q1',
        number: 1,
        sectionId: 'phy',
        type: 'mcq',
        questionHtml: 'Valid correctOptionIndex 1 (Option B)',
        options: ['10', '20', '30', '40'],
        correctOptionIndex: 1
      },
      {
        id: 'q2',
        number: 2,
        sectionId: 'phy',
        type: 'mcq',
        questionHtml: 'Out-of-range correctOptionIndex 4',
        options: ['10', '20', '30', '40'],
        correctOptionIndex: 4
      },
      {
        id: 'q3',
        number: 3,
        sectionId: 'phy',
        type: 'numerical',
        questionHtml: 'Missing numerical key',
        correctAnswer: null
      }
    ]
  });

  assert.equal(testData.questions[0].num, 1);
  assert.equal(testData.questions[0].correctAnswer, 'B');
  assert.equal(testData.questions[0].keyStatus, 'verified');
  assert.equal(testData.questions[1].keyStatus, 'unverified');
  assert.equal(testData.questions[2].keyStatus, 'unverified');

  const res = core.evaluateCbtExam(testData, {
    answers: { q1: 'B', q2: 'A', q3: '15' },
    perQuestionTimeSec: { q1: 20, q2: 25, q3: 30 },
    elapsedSeconds: 75
  });

  assert.equal(res.score, 4);
  assert.equal(res.maxScore, 4);
  assert.equal(res.correct, 1);
  assert.equal(res.wrong, 0);
  assert.equal(res.unverified, 2);
  assert.equal(res.accuracy, 100);
  assert.equal(res.questionBreakdown[0].status, 'correct');
  assert.equal(res.questionBreakdown[1].status, 'unverified');
  assert.equal(res.questionBreakdown[1].marks, 0);
  assert.equal(res.questionBreakdown[1].correctAnswer, 'Missing Key (0 marks)');
  assert.equal(res.questionBreakdown[2].status, 'unverified');
  assert.equal(res.questionBreakdown[2].marks, 0);
});

test('recalculateAttemptsWithTestData auto-repairs stale localStorage scores from older broken grading', () => {
  const testData = core.parseCbtTestJson({
    schemaVersion: 'studyhub-cbt-v1',
    title: 'Repair Test',
    sections: [{ id: 'phy', name: 'Physics' }],
    questions: [
      { id: '1', number: 1, sectionId: 'phy', type: 'mcq', options: ['a', 'b', 'c', 'd'], correctOptionIndex: 0 },
      { id: '2', number: 2, sectionId: 'phy', type: 'mcq', options: ['a', 'b', 'c', 'd'], correctOptionIndex: 2 }
    ]
  });

  const staleAttempt = core.buildAttemptRecord({
    attemptId: 'att-stale',
    testId: 'test-repair',
    score: -2,
    maxScore: 8,
    correct: 0,
    wrong: 2,
    unattempted: 0,
    accuracy: 0,
    timeSpentSeconds: 90,
    questionBreakdown: [
      { id: '1', num: 1, status: 'wrong', userAnswer: 'A', correctAnswer: '', marks: -1, timeSpentSec: 40 },
      { id: '2', num: 2, status: 'wrong', userAnswer: 'C', correctAnswer: '', marks: -1, timeSpentSec: 50 }
    ]
  }, []);

  const repaired = core.recalculateAttemptsWithTestData(testData, [staleAttempt]);
  assert.equal(repaired.changed, true);
  assert.equal(repaired.attempts[0].score, 8);
  assert.equal(repaired.attempts[0].correct, 2);
  assert.equal(repaired.attempts[0].wrong, 0);
  assert.equal(repaired.attempts[0].accuracy, 100);
  assert.equal(repaired.attempts[0].questionBreakdown[0].correctAnswer, 'A');
  assert.equal(repaired.attempts[0].questionBreakdown[1].correctAnswer, 'C');
});

test('all CBT and Recall .json files in public/files/ pass their respective schema validators with zero errors and warnings', () => {
  const filesDir = path.resolve(process.cwd(), 'public/files');
  const jsonFiles = fs.readdirSync(filesDir).filter((f) => f.endsWith('.json'));
  assert.ok(jsonFiles.length >= 5, 'Expected existing JSON files in public/files/');
  let cbtCount = 0;
  let recallCount = 0;
  for (const file of jsonFiles) {
    const obj = JSON.parse(fs.readFileSync(path.join(filesDir, file), 'utf8'));
    if (isRecallDeckObject(obj)) {
      const rv = validateRecallDeck(obj);
      assert.equal(rv.valid, true, `${file} failed Recall validation: ${rv.errors.join('; ')}`);
      recallCount += 1;
    } else {
      const v = core.validateStudyHubTest(obj);
      assert.equal(v.valid, true, `${file} failed CBT validation: ${v.errors.join('; ')}`);
      assert.equal(v.warnings.length, 0, `${file} produced unexpected warnings: ${v.warnings.join('; ')}`);
      cbtCount += 1;
    }
  }
  assert.ok(cbtCount >= 4, 'Expected CBT JSON files in public/files/');
  assert.ok(recallCount >= 1, 'Expected Recall JSON files in public/files/');
});

test('timestamp-delta timer computes elapsed and remaining time without drift across background sleep, pause/resume, and question switches', () => {
  const t0 = 1_700_000_000_000;
  let timer = createTimestampTimerState({
    totalDurationSec: 600,
    initialElapsedSec: 0,
    initialPerQuestionTimeSec: {},
    activeQuestionId: 'q1',
    nowMs: t0,
    startRunning: true,
  });

  // Simulate background tab or screen lock for 95 seconds (without intermediate setInterval ticks)
  const snapAfterSleep = computeTimerSnapshot(timer, t0 + 95_000);
  assert.equal(snapAfterSleep.totalElapsedSec, 95);
  assert.equal(snapAfterSleep.remainingTimeSec, 505);
  assert.equal(snapAfterSleep.currentQuestionTimeSec, 95);
  assert.equal(snapAfterSleep.perQuestionTimeSec.q1, 95);
  assert.equal(snapAfterSleep.isExpired, false);

  // Switch from q1 to q2 at t0 + 95s, advance 30s on q2
  timer = switchQuestionTimer(timer, 'q2', t0 + 95_000, true);
  const snapOnQ2 = computeTimerSnapshot(timer, t0 + 125_000);
  assert.equal(snapOnQ2.totalElapsedSec, 125);
  assert.equal(snapOnQ2.remainingTimeSec, 475);
  assert.equal(snapOnQ2.currentQuestionTimeSec, 30);
  assert.equal(snapOnQ2.perQuestionTimeSec.q1, 95);
  assert.equal(snapOnQ2.perQuestionTimeSec.q2, 30);

  // Pause at t0 + 125s, wait 200s while paused -> timers must freeze
  timer = pauseTimestampTimer(timer, t0 + 125_000);
  const snapWhilePaused = computeTimerSnapshot(timer, t0 + 325_000);
  assert.equal(snapWhilePaused.totalElapsedSec, 125);
  assert.equal(snapWhilePaused.remainingTimeSec, 475);
  assert.equal(snapWhilePaused.currentQuestionTimeSec, 30);

  // Resume at t0 + 325s, advance 475s -> hits exact 600s expiry
  timer = resumeTimestampTimer(timer, t0 + 325_000);
  const snapAtEnd = computeTimerSnapshot(timer, t0 + 800_000);
  assert.equal(snapAtEnd.totalElapsedSec, 600);
  assert.equal(snapAtEnd.remainingTimeSec, 0);
  assert.equal(snapAtEnd.perQuestionTimeSec.q2, 505);
  assert.equal(snapAtEnd.isExpired, true);
});

test('extractTargetedReattemptIds returns deduplicated wrong + unattempted or wrong-only IDs in original order', () => {
  const breakdown = [
    { id: 'q1', status: 'correct' },
    { id: 'q2', status: 'wrong' },
    { id: 'q3', status: 'unattempted' },
    { id: 'q4', status: 'unverified' },
    { id: 'q2', status: 'wrong' }, // duplicate
    { id: 'q5', status: 'wrong' },
  ];

  assert.deepEqual(extractTargetedReattemptIds(breakdown, 'wrong_and_skipped'), ['q2', 'q3', 'q5']);
  assert.deepEqual(extractTargetedReattemptIds(breakdown, 'wrong_only'), ['q2', 'q5']);
  assert.deepEqual(extractTargetedReattemptIds([], 'wrong_and_skipped'), []);
  assert.deepEqual(extractTargetedReattemptIds(null, 'wrong_only'), []);

  assert.equal(buildBookmarkId('test-1', 'q42'), 'test-1__q42');
  assert.equal(resolveBookmarkSubject('Full Mock', 'Section A: Organic Chemistry'), 'Organic');
  assert.equal(resolveBookmarkSubject('Full Mock', 'Physical & Inorganic Chemistry'), 'Physical & Inorganic');
  assert.equal(resolveBookmarkSubject('Full Mock', 'Mathematics Part 2'), 'Maths');
  assert.equal(resolveBookmarkSubject('Physics', 'Part A'), 'Physics');
});

test('IndexedDB backup payload and mergeFullBackupPayload merge attempts, newest sessions, and bookmarks cleanly', () => {
  const existingAttempts = {
    t1: [
      sanitizeAttemptForStorage({
        attemptId: 'att-1',
        testId: 't1',
        attemptNumber: 1,
        timestamp: '2026-12-10T08:00:00.000Z',
        score: 40,
        maxScore: 100,
        accuracy: 50,
        correct: 10,
        wrong: 0,
        unattempted: 15,
        timeSpentSeconds: 600,
        notes: 'First try',
      }),
    ],
  };

  const existingSessions = {
    t2: {
      testId: 't2',
      engine: 'cbt-v1',
      attemptNumber: 1,
      elapsedSeconds: 180,
      paused: true,
      updatedAt: '2026-12-12T10:00:00.000Z',
    },
  };

  const existingBookmarks = [
    {
      id: 't1__q1',
      testId: 't1',
      testFilename: 't1.json',
      testTitle: 'Electrostatics 01',
      subject: 'Physics',
      qId: 'q1',
      number: 1,
      pyqTag: 'JEE 2024',
      createdAt: '2026-12-10T09:00:00.000Z',
    },
  ];

  const incomingPayload = buildFullBackupPayload(
    {
      t1: [
        ...existingAttempts.t1, // duplicate attemptId should be skipped
        sanitizeAttemptForStorage({
          attemptId: 'att-2',
          testId: 't1',
          attemptNumber: 2,
          timestamp: '2026-12-14T08:00:00.000Z',
          score: 88,
          maxScore: 100,
          accuracy: 91.7,
          correct: 22,
          wrong: 0,
          unattempted: 3,
          timeSpentSeconds: 500,
          notes: 'data:image/png;base64,AAAA',
        }),
      ],
    },
    {
      t2: {
        testId: 't2',
        engine: 'cbt-v1',
        attemptNumber: 1,
        elapsedSeconds: 420,
        paused: false,
        updatedAt: '2026-12-15T10:00:00.000Z',
      },
    },
    [
      existingBookmarks[0], // duplicate bookmark should be skipped
      {
        id: 't1__q9',
        testId: 't1',
        testFilename: 't1.json',
        testTitle: 'Electrostatics 01',
        subject: 'Physics',
        qId: 'q9',
        number: 9,
        pyqTag: 'JEE 2023',
        createdAt: '2026-12-14T11:00:00.000Z',
      },
    ],
  );

  assert.equal(incomingPayload.version, 6);
  assert.equal(JSON.stringify(incomingPayload).includes('data:image/'), false);

  const merged = mergeFullBackupPayload(
    existingAttempts,
    existingSessions,
    existingBookmarks,
    JSON.stringify(incomingPayload),
  );

  assert.equal(merged.addedAttempts, 1);
  assert.equal(merged.addedSessions, 1);
  assert.equal(merged.addedBookmarks, 1);
  assert.equal(merged.attempts.t1.length, 2);
  assert.equal(merged.sessions.t2.elapsedSeconds, 420);
  assert.equal(merged.bookmarks.length, 2);
  assert.equal(merged.bookmarks[0].id, 't1__q9'); // sorted newest first

  // Also ensure v1 backups without bookmarks merge safely
  const v1Merged = mergeFullBackupPayload(
    existingAttempts,
    {},
    existingBookmarks,
    { attempts: { t3: [{ attemptId: 'att-3', testId: 't3', attemptNumber: 1, timestamp: '2026-12-16T00:00:00.000Z', score: 20, maxScore: 40, accuracy: 50, correct: 5, wrong: 0, unattempted: 5, timeSpentSeconds: 120, notes: '' }] }, sessions: {} },
  );
  assert.equal(v1Merged.addedAttempts, 1);
  assert.equal(v1Merged.bookmarks.length, 1);
});

test('LruCache enforces bounded maxSize and refreshes recency on get()', () => {
  const cache = new LruCache<string, { title: string }>(3);
  cache.set('t1', { title: 'Test 1' });
  cache.set('t2', { title: 'Test 2' });
  cache.set('t3', { title: 'Test 3' });
  assert.equal(cache.size, 3);

  // Touch t1 so t2 becomes least-recently-used
  assert.deepEqual(cache.get('t1'), { title: 'Test 1' });

  // Inserting t4 evicts t2, keeps t1, t3, t4
  cache.set('t4', { title: 'Test 4' });
  assert.equal(cache.size, 3);
  assert.equal(cache.has('t2'), false);
  assert.equal(cache.has('t1'), true);
  assert.equal(cache.has('t3'), true);
  assert.equal(cache.has('t4'), true);
  assert.deepEqual(cache.keys(), ['t3', 't1', 't4']);
});

test('filterQuestionsForPdfExport and getPdfExportCounts filter wrong/skipped, overtime/wrong, and all accurately', () => {
  const questions = [
    { id: 'q1', num: 1, status: 'correct', overtime: false },
    { id: 'q2', num: 2, status: 'correct', overtime: true },
    { id: 'q3', num: 3, status: 'wrong', overtime: false },
    { id: 'q4', num: 4, status: 'wrong', overtime: true },
    { id: 'q5', num: 5, status: 'unattempted', overtime: false },
    { id: 'q6', num: 6, status: 'unverified', overtime: false },
  ];

  const counts = getPdfExportCounts(questions);
  assert.deepEqual(counts, {
    wrongAndSkipped: 3,
    overtimeAndWrong: 3,
    all: 6,
  });

  assert.deepEqual(
    filterQuestionsForPdfExport(questions, 'wrong_and_skipped').map((q) => q.id),
    ['q3', 'q4', 'q5'],
  );
  assert.deepEqual(
    filterQuestionsForPdfExport(questions, 'overtime_and_wrong').map((q) => q.id),
    ['q2', 'q3', 'q4'],
  );
  assert.deepEqual(
    filterQuestionsForPdfExport(questions, 'all').map((q) => q.id),
    ['q1', 'q2', 'q3', 'q4', 'q5', 'q6'],
  );
});

test('Study Reader shows View Solution immediately with no timer limit', () => {
  assert.equal(computeSilentLockState({ elapsedMs: 0, isUnlocked: false }), 'view-solution');
  assert.equal(computeSilentLockState({ elapsedMs: 29_999, isUnlocked: false }), 'view-solution');
  assert.equal(computeSilentLockState({ elapsedMs: 60_000, isUnlocked: false }), 'view-solution');

  // Already-read questions remain unlocked immediately
  assert.equal(computeSilentLockState({ elapsedMs: 0, isUnlocked: true }), 'unlocked');
  assert.equal(computeSilentLockState({ elapsedMs: 15_000, isUnlocked: true }), 'unlocked');

  const summaryNew = computePackProgressSummary(160, null);
  assert.equal(summaryNew.readCount, 0);
  assert.equal(summaryNew.isStarted, false);
  assert.equal(summaryNew.resumeNumber, 1);

  const summaryResume = computePackProgressSummary(160, { lastQuestionIndex: 41, unlockedIds: ['q1', 'q2', 'q1'] });
  assert.equal(summaryResume.readCount, 2);
  assert.equal(summaryResume.isStarted, true);
  assert.equal(summaryResume.resumeNumber, 42);
});

test('solutionMethods resolves multi-method tabs, falls back to solutionHtml, and validates/heals LaTeX control chars', () => {
  // Fallback when solutionMethods is absent or empty
  const fallbackMethods = resolveSolutionMethods({
    solutionHtml: '<p>Step-by-step Gauss Law</p>',
  });
  assert.equal(fallbackMethods.length, 1);
  assert.equal(fallbackMethods[0].label, 'Solution');
  assert.equal(shouldShowMethodSwitcher(fallbackMethods), false);

  // Single solutionMethods entry -> no method switcher tabs
  const singleMethod = resolveSolutionMethods({
    solutionMethods: [{ label: 'Textbook', html: '<p>Standard method</p>' }],
    solutionHtml: '<p>Fallback</p>',
  });
  assert.equal(singleMethod.length, 1);
  assert.equal(singleMethod[0].label, 'Textbook');
  assert.equal(shouldShowMethodSwitcher(singleMethod), false);

  // Multiple solutionMethods -> show inline pill switcher
  const multiMethods = resolveSolutionMethods({
    solutionMethods: [
      { label: 'Textbook', html: '<p>Full derivation</p>' },
      { label: 'Shortcut', html: '<p>Dimensional check</p>' },
      { label: 'Option Trick', html: '   ' }, // empty html ignored
    ],
  });
  assert.equal(multiMethods.length, 2);
  assert.equal(shouldShowMethodSwitcher(multiMethods), true);

  // Validation rejects corrupted LaTeX control chars inside solutionMethods[].html & sanitizer heals them
  const corruptedPack = {
    schemaVersion: 'studyhub-cbt-v1',
    mode: 'study-reader',
    title: 'Electrostatics Master Pack',
    sections: [{ id: 'phy', name: 'Physics' }],
    questions: [
      {
        id: 'q1',
        num: 1,
        sectionId: 'phy',
        type: 'mcq',
        questionHtml: '<p>Find potential $V$.</p>',
        options: [
          { id: 'A', html: '$1$' },
          { id: 'B', html: '$2$' },
          { id: 'C', html: '$3$' },
          { id: 'D', html: '$4$' },
        ],
        correctOptionIndex: 0,
        solutionMethods: [
          { label: 'Textbook', html: '<p>$V = \u000crac{kQ}{r}$</p>' },
          { label: 'Shortcut', html: '<p>Check $\u0009imes 2$ and $\u0008eta$ and $\u000dho$</p>' },
        ],
      },
    ],
  };

  const vBefore = core.validateStudyHubTest(corruptedPack);
  assert.equal(vBefore.valid, false);
  assert.equal(vBefore.checks.controlChars, false);
  assert.ok(vBefore.controlCharHits.some((m: string) => m.includes('solutionMethods[0].html')));
  assert.ok(vBefore.controlCharHits.some((m: string) => m.includes('solutionMethods[1].html')));

  const healed = core.sanitizeStudyHubTest(corruptedPack, { stripPrefixes: true });
  const vAfter = core.validateStudyHubTest(healed);
  assert.equal(vAfter.valid, true);
  assert.equal(vAfter.checks.controlChars, true);

  const parsed = core.parseCbtTestJson(healed);
  assert.equal(parsed.mode, 'study-reader');
  assert.equal(parsed.questions[0].solutionMethods.length, 2);
  assert.equal(parsed.questions[0].solutionMethods[0].label, 'Textbook');
  assert.ok(parsed.questions[0].solutionMethods[0].html.includes('\\frac{kQ}{r}'));
});

test('readerProgress serializes in backups, merges across devices, and keeps Study Packs isolated from Tests dashboard', () => {
  const existingReaderProgress = {
    'pack-1': {
      packId: 'pack-1',
      lastQuestionIndex: 13,
      unlockedIds: ['q1', 'q2'],
      updatedAt: '2026-12-16T10:00:00.000Z',
    },
  };

  const backupPayload = buildFullBackupPayload(
    {},
    {},
    [],
    {
      'pack-1': {
        packId: 'pack-1',
        lastQuestionIndex: 41,
        unlockedIds: ['q2', 'q3'],
        updatedAt: '2026-12-17T12:00:00.000Z',
      },
      'pack-2': {
        packId: 'pack-2',
        lastQuestionIndex: 5,
        unlockedIds: ['q10'],
        updatedAt: '2026-12-17T08:00:00.000Z',
      },
    },
  );

  assert.equal(backupPayload.version, 6);
  assert.equal(Object.keys(backupPayload.readerProgress).length, 2);

  const merged = mergeFullBackupPayload(
    {},
    {},
    [],
    JSON.stringify(backupPayload),
    existingReaderProgress,
  );

  assert.equal(merged.addedReaderProgress, 2);
  assert.equal(merged.readerProgress['pack-1'].lastQuestionIndex, 41);
  assert.deepEqual(merged.readerProgress['pack-1'].unlockedIds, ['q1', 'q2', 'q3']);
  assert.equal(merged.readerProgress['pack-2'].lastQuestionIndex, 5);

  // Study Packs (kind === 'study-pack') must stay 100% excluded from Tests dashboard helpers
  const mixedCatalog = [
    { id: 'test-1', title: 'Mock Test 1', subject: 'Physics', kind: 'mock-test', createdAt: '2026-12-17T00:00:00.000Z', tags: [] },
    { id: 'pack-1', title: '160 PYQ Reader Pack', subject: 'Physics', kind: 'study-pack', type: 'Study Pack', createdAt: '2026-12-17T01:00:00.000Z', tags: [] },
  ];

  const stats = core.computeDashboardStats(mixedCatalog, {
    'test-1': [{ accuracy: 80 }],
    'pack-1': [{ accuracy: 10 }],
  });
  assert.equal(stats.totalTests, 1);
  assert.equal(stats.completedAttempts, 1);
  assert.equal(stats.avgAccuracy, 80);

  const filteredTests = core.filterAndSortTests(mixedCatalog, { subject: 'All', status: 'All' }, {}, {});
  assert.deepEqual(filteredTests.map((t: { id: string }) => t.id), ['test-1']);

  const filteredPacks = core.filterAndSortStudyPacks(mixedCatalog, { subject: 'All' });
  assert.deepEqual(filteredPacks.map((p: { id: string }) => p.id), ['pack-1']);

  const subjectCounts = core.computeSubjectCounts(mixedCatalog);
  assert.equal(subjectCounts.All, 1);
  assert.equal(subjectCounts.Physics, 1);
});

test('buildPortableReportHtml escapes title safely and embeds KaTeX stylesheet plus print root', () => {
  const html = buildPortableReportHtml(
    'Physics <script>alert(1)</script> & "Mock"',
    '<div id="studyhubPrintRoot" class="studyhub-print-root"><article class="print-q-card">Q1</article></div>',
  );
  assert.ok(html.startsWith('<!DOCTYPE html>'));
  assert.equal(html.includes('<script>alert(1)</script>'), false);
  assert.ok(html.includes('Physics &lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;Mock&quot;'));
  assert.ok(html.includes('katex@0.16.11/dist/katex.min.css'));
  assert.ok(html.includes('id="studyhubPrintRoot"'));
  assert.ok(html.includes('window.print()'));
});

test('groupAndSortBookmarks groups by testId and sorts questions in ascending numeric order while sortBookmarksRecent sorts newest first', () => {
  const sample = [
    { id: 't1__q28', testId: 't1', testFilename: 't1.json', testTitle: 'NLM KPP', subject: 'Physics', qId: 'q28', number: 28, pyqTag: 'JM 2024', createdAt: '2026-12-10T10:00:00Z' },
    { id: 't2__q11', testId: 't2', testFilename: 't2.json', testTitle: 'GOC Drill', subject: 'Organic', qId: 'q11', number: 11, createdAt: '2026-12-18T09:00:00Z' },
    { id: 't1__q5', testId: 't1', testFilename: 't1.json', testTitle: 'NLM KPP', subject: 'Physics', qId: 'q5', number: 5, pyqTag: 'JM 2023', createdAt: '2026-12-15T10:00:00Z' },
    { id: 't1__q11', testId: 't1', testFilename: 't1.json', testTitle: 'NLM KPP', subject: 'Physics', qId: 'q11', number: 11, createdAt: '2026-12-11T10:00:00Z' },
    { id: 't1__q6', testId: 't1', testFilename: 't1.json', testTitle: 'NLM KPP', subject: 'Physics', qId: 'q6', number: 6, createdAt: '2026-12-12T10:00:00Z' },
    { id: 't2__q2', testId: 't2', testFilename: 't2.json', testTitle: 'GOC Drill', subject: 'Organic', qId: 'q2', number: 2, createdAt: '2026-12-17T08:00:00Z' },
  ];

  const grouped = groupAndSortBookmarks(sample);
  assert.equal(grouped.length, 2);
  // t2 has the most recently starred item (2026-12-18) so it appears first
  assert.equal(grouped[0].testId, 't2');
  assert.deepEqual(grouped[0].items.map((x) => x.number), [2, 11]);

  assert.equal(grouped[1].testId, 't1');
  assert.deepEqual(grouped[1].items.map((x) => x.number), [5, 6, 11, 28]);

  const recent = sortBookmarksRecent(sample);
  assert.deepEqual(recent.map((x) => x.id), ['t2__q11', 't2__q2', 't1__q5', 't1__q6', 't1__q11', 't1__q28']);
});

test('resolveVaultSubject maps Organic and Physical & Inorganic to Chemistry and detects Full Mock sections', () => {
  assert.equal(resolveVaultSubject('Physics', ''), 'Physics');
  assert.equal(resolveVaultSubject('Organic', ''), 'Chemistry');
  assert.equal(resolveVaultSubject('Physical & Inorganic', ''), 'Chemistry');
  assert.equal(resolveVaultSubject('Maths', ''), 'Maths');

  // Full Mock section auto-detection
  assert.equal(resolveVaultSubject('Full Mock', 'Section B - Organic Chemistry'), 'Chemistry');
  assert.equal(resolveVaultSubject('Full Mock', 'Physical Chem & Kinetics'), 'Chemistry');
  assert.equal(resolveVaultSubject('Full Mock', 'Differential Equations & Calculus'), 'Maths');
  assert.equal(resolveVaultSubject('Full Mock', 'Electrostatics & Magnetism'), 'Physics');
  assert.equal(resolveVaultSubject('Full Mock', 'Section A', 'GOC isomerism problem'), 'Chemistry');

  assert.equal(buildVaultSourceLabel('Full Mock 04', 18), 'Full Mock 04 · Q18');
  assert.equal(buildVaultSourceLabel('', 5), 'Q5');
});

test('revisionVault filtering, counts, and backup merge deduplicate and preserve active/mastered state', () => {
  const existingVault: RevisionVaultItem[] = [
    {
      id: 'rv-1',
      subject: 'Physics',
      status: 'active',
      type: 'clip',
      title: 'Check sign before integrating',
      htmlContent: '<p>Work done $W = -\\int F\\,dx$</p>',
      sourceLabel: 'Full Mock 04 · Q18',
      createdAt: 1000,
    },
    {
      id: 'rv-2',
      subject: 'Chemistry',
      status: 'mastered',
      type: 'note',
      title: 'Aldol needs alpha-H',
      htmlContent: 'No alpha-H gives Cannizzaro.',
      createdAt: 2000,
    },
    {
      id: 'rv-3',
      subject: 'Maths',
      status: 'active',
      type: 'image',
      imageDataUrl: 'data:image/webp;base64,UklGRh4=',
      sourceLabel: 'Screenshot paste',
      createdAt: 3000,
    },
  ];

  // Counts & default active filtering
  const activeCounts = computeRevisionVaultCounts(existingVault, 'active');
  assert.equal(activeCounts.activeTotal, 2);
  assert.equal(activeCounts.masteredTotal, 1);
  assert.deepEqual(activeCounts.bySubject, { All: 2, Physics: 1, Chemistry: 0, Maths: 1 });

  const activeAll = filterRevisionVaultItems(existingVault, { subject: 'All', status: 'active' });
  assert.deepEqual(activeAll.map((i) => i.id), ['rv-3', 'rv-1']);

  const activeSearch = filterRevisionVaultItems(existingVault, {
    subject: 'Physics',
    status: 'active',
    query: 'integrating',
  });
  assert.deepEqual(activeSearch.map((i) => i.id), ['rv-1']);

  const masteredChem = filterRevisionVaultItems(existingVault, {
    subject: 'Chemistry',
    status: 'mastered',
    query: 'cannizzaro',
  });
  assert.deepEqual(masteredChem.map((i) => i.id), ['rv-2']);

  // Backup serialization & merge deduplication
  const exported = buildFullBackupPayload({}, {}, [], {}, existingVault);
  assert.equal(exported.version, 6);
  assert.equal(exported.revisionVault.length, 3);

  const incomingJson = JSON.stringify({
    revisionVault: [
      { ...existingVault[0], title: 'Duplicate should be ignored' },
      {
        id: 'rv-4',
        subject: 'Organic',
        status: 'active',
        type: 'note',
        title: 'Hoffmann vs Saytzeff',
        createdAt: 4000,
      },
      {
        id: 'rv-bad-img',
        subject: 'Physics',
        status: 'active',
        type: 'image',
        imageDataUrl: 'javascript:alert(1)',
        createdAt: 500,
      },
    ],
  });

  const merged = mergeFullBackupPayload({}, {}, [], incomingJson, {}, existingVault);
  assert.equal(merged.addedRevisionVault, 2);
  assert.equal(merged.revisionVault.length, 5);
  assert.equal(merged.revisionVault[0].id, 'rv-4');
  assert.equal(merged.revisionVault[0].subject, 'Chemistry');
  const rv1 = merged.revisionVault.find((i) => i.id === 'rv-1');
  assert.equal(rv1?.title, 'Check sign before integrating');
  const bad = normalizeRevisionVaultItem(merged.revisionVault.find((i) => i.id === 'rv-bad-img'));
  assert.equal(bad?.imageDataUrl, undefined);
});

test('normalizeLatexSpacingSuperscripts fixes spacing-before-superscript LaTeX and runs in sanitizeStudyHubTest', () => {
  const raw = String.raw`10^{-4}\;^\circ\text{C}^{-1}`;
  const expected = String.raw`10^{-4}\;{}^\circ\text{C}^{-1}`;

  // Shared helper in src/lib/render-utils.ts
  assert.equal(normalizeLatexSpacingSuperscripts(raw), expected);
  assert.equal(normalizeLatexSpacingSuperscripts(expected), expected); // idempotent
  assert.equal(
    normalizeLatexSpacingSuperscripts(String.raw`\text{J g}^{-1}\,^\circ\text{C}^{-1} \quad ^2 \qquad^3 \:^a \!^b`),
    String.raw`\text{J g}^{-1}\,{}^\circ\text{C}^{-1} \quad{}^2 \qquad{}^3 \:{}^a \!{}^b`,
  );

  // StudyHubCore helper & sanitizeStudyHubTest
  assert.equal(core.normalizeLatexSpacingSuperscripts(raw), expected);
  const sanitized = core.sanitizeStudyHubTest({
    schemaVersion: 'studyhub-cbt-v1',
    title: 'Thermal Expansion Test',
    sections: [{ id: 'phy', name: 'Physics' }],
    questions: [
      {
        id: 'q1',
        num: 1,
        sectionId: 'phy',
        type: 'mcq',
        questionHtml: raw,
        solutionHtml: String.raw`$\gamma = 3\alpha = ${raw}$`,
        solutionMethods: [{ label: 'Short', html: String.raw`$s_w = 1\,^\circ\text{C}^{-1}$` }],
        options: [{ id: 'A', html: raw }, String.raw`5 \times ${raw}`],
        correctOptionIndex: 0,
      },
    ],
  });

  const q = sanitized.questions[0];
  assert.equal(q.questionHtml, expected);
  assert.equal(q.solutionHtml, String.raw`$\gamma = 3\alpha = ${expected}$`);
  assert.equal(q.solutionMethods[0].html, String.raw`$s_w = 1\,{}^\circ\text{C}^{-1}$`);
  assert.equal(q.options[0].html, expected);
  assert.equal(q.options[1], String.raw`5 \times ${expected}`);
});

test('mergeAllCloudRecords performs zero-data-loss merge across all 4 synced stores', () => {
  const local = {
    attempts: {
      'test-1': [
        sanitizeAttemptForStorage({
          attemptId: 'att-local-only',
          testId: 'test-1',
          attemptNumber: 1,
          timestamp: '2026-12-10T10:00:00.000Z',
          score: 40,
          maxScore: 100,
          accuracy: 60,
          correct: 10,
          wrong: 5,
          unattempted: 10,
          timeSpentSeconds: 900,
          notes: 'local only',
        }),
        sanitizeAttemptForStorage({
          attemptId: 'att-shared',
          testId: 'test-1',
          attemptNumber: 2,
          timestamp: '2026-12-12T10:00:00.000Z',
          score: 70,
          maxScore: 100,
          accuracy: 80,
          correct: 18,
          wrong: 2,
          unattempted: 5,
          timeSpentSeconds: 1000,
          notes: 'older local',
        }),
      ],
    },
    bookmarks: [
      {
        id: 'test-1__q1',
        testId: 'test-1',
        testFilename: 'test-1.json',
        testTitle: 'Test 1',
        subject: 'Physics',
        qId: 'q1',
        number: 1,
        pyqTag: '2024',
        createdAt: '2026-12-10T10:00:00.000Z',
      },
    ],
    readerProgress: {
      'pack-1': {
        packId: 'pack-1',
        lastQuestionIndex: 5,
        unlockedIds: ['q1', 'q2'],
        updatedAt: '2026-12-10T10:00:00.000Z',
      },
    },
    revisionVault: [
      {
        id: 'rv-local-only',
        subject: 'Physics' as const,
        status: 'active' as const,
        type: 'note' as const,
        title: 'Local Formula',
        htmlContent: 'F = ma',
        createdAt: 1000,
      },
      {
        id: 'rv-shared',
        subject: 'Chemistry' as const,
        status: 'active' as const,
        type: 'note' as const,
        title: 'Shared Card',
        htmlContent: 'PV = nRT',
        createdAt: 2000,
        updatedAt: 2500,
      },
    ],
  };

  const cloud = {
    attempts: [
      sanitizeAttemptForStorage({
        attemptId: 'att-cloud-only',
        testId: 'test-2',
        attemptNumber: 1,
        timestamp: '2026-12-11T10:00:00.000Z',
        score: 88,
        maxScore: 100,
        accuracy: 92,
        correct: 22,
        wrong: 1,
        unattempted: 2,
        timeSpentSeconds: 1200,
        notes: 'from cloud',
      }),
      sanitizeAttemptForStorage({
        attemptId: 'att-shared',
        testId: 'test-1',
        attemptNumber: 2,
        timestamp: '2026-12-15T10:00:00.000Z',
        score: 70,
        maxScore: 100,
        accuracy: 80,
        correct: 18,
        wrong: 2,
        unattempted: 5,
        timeSpentSeconds: 1000,
        notes: 'newer cloud note',
      }),
    ],
    bookmarks: [
      {
        id: 'test-2__q9',
        testId: 'test-2',
        testFilename: 'test-2.json',
        testTitle: 'Test 2',
        subject: 'Maths',
        qId: 'q9',
        number: 9,
        pyqTag: '2025',
        createdAt: '2026-12-14T10:00:00.000Z',
      },
    ],
    readerProgress: [
      {
        packId: 'pack-1',
        lastQuestionIndex: 12,
        unlockedIds: ['q2', 'q3', 'q4'],
        updatedAt: '2026-12-16T10:00:00.000Z',
      },
    ],
    revisionVault: [
      {
        id: 'rv-shared',
        subject: 'Chemistry' as const,
        status: 'mastered' as const,
        type: 'note' as const,
        title: 'Shared Card',
        htmlContent: 'PV = nRT',
        createdAt: 2000,
        updatedAt: 5000,
      },
      {
        id: 'rv-cloud-only',
        subject: 'Maths' as const,
        status: 'active' as const,
        type: 'note' as const,
        title: 'Cloud Identity',
        htmlContent: 'sin^2 x + cos^2 x = 1',
        createdAt: 3000,
      },
    ],
  };

  const result = mergeAllCloudRecords(local, cloud);

  // Attempts: keeps local-only, keeps cloud-only, newer cloud wins on att-shared
  assert.equal(result.attempts['test-1'].length, 2);
  assert.equal(result.attempts['test-2'].length, 1);
  assert.equal(
    result.attempts['test-1'].find((a) => a.attemptId === 'att-shared')?.notes,
    'newer cloud note',
  );
  assert.deepEqual(
    result.toPushCloud.attempts.map((a) => a.attemptId),
    ['att-local-only'],
  );
  assert.deepEqual(
    result.toWriteLocal.attempts.map((a) => a.attemptId).sort(),
    ['att-cloud-only', 'att-shared'],
  );

  // Bookmarks: union of both sorted newest-first
  assert.deepEqual(
    result.bookmarks.map((b) => b.id),
    ['test-2__q9', 'test-1__q1'],
  );
  assert.deepEqual(result.toPushCloud.bookmarks.map((b) => b.id), ['test-1__q1']);
  assert.deepEqual(result.toWriteLocal.bookmarks.map((b) => b.id), ['test-2__q9']);

  // ReaderProgress: union of unlockedIds and newer lastQuestionIndex wins
  assert.equal(result.readerProgress['pack-1'].lastQuestionIndex, 12);
  assert.deepEqual(result.readerProgress['pack-1'].unlockedIds, ['q1', 'q2', 'q3', 'q4']);
  assert.equal(result.toPushCloud.readerProgress.length, 1); // cloud didn't have q1
  assert.equal(result.toWriteLocal.readerProgress.length, 1); // local didn't have q3, q4, or idx 12

  // RevisionVault: newer updatedAt wins status conflict, both local-only and cloud-only preserved
  const shared = result.revisionVault.find((v) => v.id === 'rv-shared');
  assert.equal(shared?.status, 'mastered');
  assert.deepEqual(result.toPushCloud.revisionVault.map((v) => v.id), ['rv-local-only']);
  assert.deepEqual(
    result.toWriteLocal.revisionVault.map((v) => v.id).sort(),
    ['rv-cloud-only', 'rv-shared'],
  );
  assert.equal(result.localChanged, true);
});

test('estimateDataUrlBytes computes accurate payload size against 350 KB Firestore guard', () => {
  assert.equal(estimateDataUrlBytes(''), 0);
  assert.equal(estimateDataUrlBytes('data:image/webp;base64,AAAA'), 3);
  assert.equal(estimateDataUrlBytes('data:image/webp;base64,AA=='), 1);
  assert.equal(MAX_VAULT_IMAGE_BYTES, 350 * 1024);
  const big = `data:image/webp;base64,${'A'.repeat(480_000)}`;
  assert.ok(estimateDataUrlBytes(big) > MAX_VAULT_IMAGE_BYTES);
});

test('validateRecallDeck enforces schemaVersion, chapters/cards, unique IDs, valid chapterIds, and scans control chars', () => {
  const validDeck = {
    schemaVersion: RECALL_SCHEMA_VERSION,
    mode: 'quick-revise',
    title: 'Electrostatics Formula Deck',
    subject: 'Physics',
    version: 1,
    chapters: [
      { id: 'ch1', title: 'Coulomb & Field' },
      { id: 'ch2', title: 'Gauss Law & Flux' },
    ],
    cards: [
      {
        id: 'c-1',
        chapterId: 'ch1',
        type: 'formula',
        prompt: 'Electric field of an infinite line charge at distance $r$?',
        hint: 'Use linear charge density $\\lambda$.',
        answerHtml: '$E = \\frac{\\lambda}{2\\pi\\varepsilon_0 r}$',
        yaadRakhna: 'Inversely proportional to $r$, not $r^2$!',
      },
      {
        id: 'c-2',
        chapterId: 'ch2',
        type: 'trap',
        prompt: 'Net flux through a closed cube enclosing dipole $p$?',
        answerHtml: '$\\Phi = 0$',
        yaadRakhna: 'Total enclosed charge of a dipole is zero.',
      },
    ],
  };

  assert.equal(isRecallDeckObject(validDeck), true);
  assert.equal(isRecallDeckObject({ schemaVersion: 'studyhub-cbt-v1' }), false);

  const okRes = validateRecallDeck(validDeck);
  assert.equal(okRes.valid, true);
  assert.equal(okRes.errors.length, 0);
  assert.deepEqual(okRes.stats, {
    chapterCount: 2,
    cardCount: 2,
    formulaCount: 1,
    processCount: 0,
    trapCount: 1,
  });

  const coreOk = core.validateRecallDeck(validDeck);
  assert.equal(coreOk.valid, true);
  assert.equal(coreOk.errors.length, 0);

  // Wrong schemaVersion
  assert.equal(validateRecallDeck({ ...validDeck, schemaVersion: 'wrong-v1' }).valid, false);
  assert.equal(core.validateRecallDeck({ ...validDeck, schemaVersion: 'wrong-v1' }).valid, false);

  // Empty chapters / cards
  assert.equal(validateRecallDeck({ ...validDeck, chapters: [] }).valid, false);
  assert.equal(validateRecallDeck({ ...validDeck, cards: [] }).valid, false);

  // Duplicate card IDs + invalid chapterId
  const dupAndBadChapter = {
    ...validDeck,
    cards: [
      { ...validDeck.cards[0], id: 'dup-1' },
      { ...validDeck.cards[1], id: 'dup-1', chapterId: 'missing-ch' },
    ],
  };
  const dupRes = validateRecallDeck(dupAndBadChapter);
  assert.equal(dupRes.valid, false);
  assert.ok(dupRes.errors.some((e) => /duplicate.*dup-1/i.test(e)));
  assert.ok(dupRes.errors.some((e) => /chapterId.*missing-ch/i.test(e)));

  const coreDup = core.validateRecallDeck(dupAndBadChapter);
  assert.equal(coreDup.valid, false);
  assert.ok(coreDup.errors.some((e: string) => /duplicate.*dup-1/i.test(e)));
  assert.ok(coreDup.errors.some((e: string) => /chapterId.*missing-ch/i.test(e)));

  // Corrupted LaTeX control characters across prompt, hint, answerHtml, yaadRakhna
  const corruptedDeck = {
    ...validDeck,
    cards: [
      {
        id: 'ctrl-1',
        chapterId: 'ch1',
        type: 'formula',
        prompt: 'Find $\u0008eta$',
        hint: 'Use $\u000crac{a}{b}$',
        answerHtml: '$\\sin \u0009heta$',
        yaadRakhna: 'Density $\u000dho$ stays constant',
      },
    ],
  };
  const ctrlRes = validateRecallDeck(corruptedDeck);
  assert.equal(ctrlRes.valid, false);
  assert.ok(ctrlRes.errors.some((e) => e.includes('.prompt')));
  assert.ok(ctrlRes.errors.some((e) => e.includes('.hint')));
  assert.ok(ctrlRes.errors.some((e) => e.includes('.answerHtml')));
  assert.ok(ctrlRes.errors.some((e) => e.includes('.yaadRakhna')));

  const coreCtrl = core.validateRecallDeck(corruptedDeck);
  assert.equal(coreCtrl.valid, false);
  assert.ok(coreCtrl.errors.some((e: string) => e.includes('.prompt')));
  assert.ok(coreCtrl.errors.some((e: string) => e.includes('.hint')));
  assert.ok(coreCtrl.errors.some((e: string) => e.includes('.answerHtml')));
  assert.ok(coreCtrl.errors.some((e: string) => e.includes('.yaadRakhna')));
});

test('recallProgress mastery, forgot re-queue, filtering, sequential ID, and isolation helpers work cleanly', () => {
  let prog = createEmptyRecallProgress('deck-1');
  prog = markCardForgot(prog, 'deck-1', 'c1', '2026-12-20T10:01:00.000Z');
  assert.deepEqual(prog.forgotIds, ['c1']);
  assert.deepEqual(prog.masteredIds, []);

  // Mastering moves card out of forgotIds into masteredIds
  prog = markCardMastered(prog, 'deck-1', 'c1', '2026-12-20T10:02:00.000Z');
  assert.deepEqual(prog.masteredIds, ['c1']);
  assert.deepEqual(prog.forgotIds, []);

  // Forgetting a mastered card removes it from masteredIds
  prog = markCardForgot(prog, 'deck-1', 'c1', '2026-12-20T10:03:00.000Z');
  assert.deepEqual(prog.masteredIds, []);
  assert.deepEqual(prog.forgotIds, ['c1']);

  // Re-queuing puts card 3-5 spots ahead (gap: 4) and clamps at end
  const q1 = requeueForgotCard(['c1', 'c2', 'c3', 'c4', 'c5', 'c6'], 0, { gap: 4 });
  assert.deepEqual(q1, ['c1', 'c2', 'c3', 'c4', 'c5', 'c1', 'c6']);

  const qShort = requeueForgotCard(['c1', 'c2'], 0, { gap: 4 });
  assert.deepEqual(qShort, ['c1', 'c2', 'c1']);

  const mastery = computeDeckMastery(
    [
      { id: 'c1', chapterId: 'ch1', type: 'formula', prompt: 'p1', answerHtml: 'a1' },
      { id: 'c2', chapterId: 'ch1', type: 'formula', prompt: 'p2', answerHtml: 'a2' },
      { id: 'c3', chapterId: 'ch1', type: 'formula', prompt: 'p3', answerHtml: 'a3' },
      { id: 'c4', chapterId: 'ch1', type: 'formula', prompt: 'p4', answerHtml: 'a4' },
    ],
    {
      deckId: 'deck-1',
      masteredIds: ['c1', 'c3', 'stale-id'],
      forgotIds: ['c2', 'c3'],
      updatedAt: '2026-12-20T10:03:00.000Z',
    },
  );
  assert.deepEqual(mastery, { mastered: 2, forgot: 1, total: 4, percent: 50 });

  // Sequential ID generation preserves existing prefix/width
  assert.equal(getNextSequentialCardId([{ id: 'card-01' }, { id: 'card-09' }]), 'card-10');
  assert.equal(getNextSequentialCardId([{ id: '1' }, { id: '4' }]), 'c5');
  assert.equal(getNextSequentialCardId([]), 'c1');

  // Filtering by chapter, type, and status
  const cards = [
    { id: 'c1', chapterId: 'ch1', type: 'formula' as const, prompt: 'Gauss law', answerHtml: 'a1' },
    { id: 'c2', chapterId: 'ch1', type: 'trap' as const, prompt: 'Dipole flux', answerHtml: 'a2' },
    { id: 'c3', chapterId: 'ch2', type: 'process' as const, prompt: 'SN1 steps', answerHtml: 'a3' },
  ];
  assert.deepEqual(
    filterRecallCards(cards, new Set(['c1']), { chapterId: 'ch1', type: 'trap', status: 'to-learn' }).map((c) => c.id),
    ['c2'],
  );
  assert.deepEqual(
    filterRecallCards(cards, new Set(['c1', 'c3']), { chapterId: 'All', type: 'All', status: 'mastered' }).map((c) => c.id),
    ['c1', 'c3'],
  );

  // Recall decks must stay isolated from StudyHubCore dashboard/reader helpers
  const mixed = [
    { id: 't1', title: 'Mock 1', subject: 'Physics', kind: 'mock-test', tags: [] },
    { id: 'p1', title: 'Pack 1', subject: 'Physics', kind: 'study-pack', tags: [] },
    { id: 'r1', title: 'Recall 1', subject: 'Physics', kind: 'recall-deck', schemaVersion: 'studyhub-recall-v1', tags: [] },
  ];
  assert.equal(core.isRecallDeckItem(mixed[2]), true);
  assert.equal(core.isRecallDeckItem(mixed[0]), false);
  assert.deepEqual(core.filterAndSortTests(mixed, {}, {}, {}).map((x: any) => x.id), ['t1']);
  assert.deepEqual(core.filterAndSortStudyPacks(mixed, {}).map((x: any) => x.id), ['p1']);
});

test('isRedundantVaultTitle hides placeholder labels and titles duplicating the first line of htmlContent', () => {
  assert.equal(isRedundantVaultTitle('', '<p>Hello</p>'), true);
  assert.equal(isRedundantVaultTitle('Photo upload', ''), true);
  assert.equal(isRedundantVaultTitle('Screenshot paste', ''), true);
  assert.equal(isRedundantVaultTitle('Work energy theorem', '<p>Work energy theorem states W = ΔK</p>'), true);
  assert.equal(isRedundantVaultTitle('Work energy theorem…', '<p>Work energy theorem states that net work equals change in KE</p>'), true);
  assert.equal(isRedundantVaultTitle('Sign trap in work!', '<p>Work energy theorem states W = ΔK</p>'), false);
});

test('recallProgress merges cleanly in both backup payload and cloud sync without losing mastery', () => {
  const localRecall = {
    'deck-1': {
      deckId: 'deck-1',
      masteredIds: ['c1', 'c2'],
      forgotIds: ['c3'],
      lastChapterId: 'ch1',
      updatedAt: '2026-12-20T10:00:00.000Z',
    },
  };
  const cloudRecall = [
    {
      deckId: 'deck-1',
      masteredIds: ['c2', 'c3'],
      forgotIds: ['c4'],
      lastChapterId: 'ch2',
      updatedAt: '2026-12-20T12:00:00.000Z',
    },
    {
      deckId: 'deck-2',
      masteredIds: ['d1'],
      forgotIds: [],
      updatedAt: '2026-12-20T09:00:00.000Z',
    },
  ];

  const syncMerged = mergeRecallProgressForSync(localRecall, cloudRecall);
  // Union of masteredIds, and c3 mastered overrides forgotIds
  assert.deepEqual(syncMerged.merged['deck-1'].masteredIds.sort(), ['c1', 'c2', 'c3']);
  assert.deepEqual(syncMerged.merged['deck-1'].forgotIds, ['c4']);
  assert.equal(syncMerged.merged['deck-1'].lastChapterId, 'ch2');
  assert.equal(syncMerged.merged['deck-2'].masteredIds[0], 'd1');
  assert.ok(syncMerged.toPushCloud.some((r) => r.deckId === 'deck-1'));
  assert.ok(syncMerged.toWriteLocal.some((r) => r.deckId === 'deck-2'));

  // Backup roundtrip
  const backup = buildFullBackupPayload({}, {}, [], {}, [], localRecall);
  assert.equal(backup.version, 6);
  assert.deepEqual(backup.recallProgress['deck-1'].masteredIds, ['c1', 'c2']);

  const mergedBackup = mergeFullBackupPayload({}, {}, [], JSON.stringify({ recallProgress: { 'deck-1': cloudRecall[0], 'deck-2': cloudRecall[1] } }), {}, [], localRecall);
  assert.equal(mergedBackup.addedRecallProgress, 2);
  assert.deepEqual(mergedBackup.recallProgress['deck-1'].masteredIds.sort(), ['c1', 'c2', 'c3']);
  assert.deepEqual(mergedBackup.recallProgress['deck-1'].forgotIds, ['c4']);
  assert.equal(mergedBackup.recallProgress['deck-2'].deckId, 'deck-2');
});

test('SM-2 spaced repetition, forgetting curve, smart resume queue, and per-card state sync work mathematically', () => {
  const t0 = Date.parse('2026-12-20T00:00:00.000Z');
  const iso = (daysFromT0: number) => new Date(t0 + daysFromT0 * 86_400_000).toISOString();

  // 1. SM-2 interval progression
  const s1 = computeNextReviewState(null, 'good', iso(0));
  assert.equal(s1.reps, 1);
  assert.equal(s1.intervalDays, 1);
  const s2 = computeNextReviewState(s1, 'good', iso(1));
  assert.equal(s2.reps, 2);
  assert.equal(s2.intervalDays, 3);
  const s3 = computeNextReviewState(s2, 'good', iso(4));
  assert.equal(s3.reps, 3);
  assert.ok(s3.intervalDays >= 7);

  // Easy skips ahead faster than Good
  const e1 = computeNextReviewState(null, 'easy', iso(0));
  assert.equal(e1.intervalDays, 4);
  assert.ok(e1.ease > s1.ease);

  // Forgot resets reps, increments lapses, drops ease, schedules now
  const f1 = computeNextReviewState(s2, 'forgot', iso(2));
  assert.equal(f1.reps, 0);
  assert.equal(f1.lapses, 1);
  assert.equal(f1.intervalDays, 0);
  assert.ok(f1.ease < s2.ease);

  // Lapsed card graded Good gets a cautious 12h re-check
  const afterLapse = computeNextReviewState(f1, 'good', iso(2));
  assert.equal(afterLapse.intervalDays, 0.5);

  const preview = previewNextIntervals(null, iso(0));
  assert.deepEqual(preview, { forgot: 'Loop now', good: '+1d', easy: '+4d' });

  // 2. Ebbinghaus exponential forgetting curve R(t) = exp(-t / S)
  const r0 = computeRetrievability(s2, Date.parse(iso(1)));
  const rAtDue = computeRetrievability(s2, Date.parse(iso(4)));
  const rOverdue = computeRetrievability(s2, Date.parse(iso(7)));
  assert.ok(r0 !== null && Math.abs(r0 - 1) < 0.001);
  assert.ok(rAtDue !== null && Math.abs(rAtDue - Math.exp(-1)) < 0.01);
  assert.ok(rOverdue !== null && rOverdue < rAtDue);

  // 3. Smart Resume Queue NEVER restarts at card 1 when earlier cards are scheduled
  const deckCards = Array.from({ length: 12 }, (_, i) => ({
    id: `c${i + 1}`,
    chapterId: i < 6 ? 'ch1' : 'ch2',
    type: 'formula' as const,
    prompt: `Q${i + 1}`,
    answerHtml: `A${i + 1}`,
  }));

  let prog = createEmptyRecallProgress('deck-sr');
  // Master c1..c3 on day 0 (scheduled for day 1 / day 4)
  prog = recordRecallGrade(prog, 'deck-sr', 'c1', 'easy', iso(0)); // due day 4
  prog = recordRecallGrade(prog, 'deck-sr', 'c2', 'good', iso(0)); // due day 1
  prog = recordRecallGrade(prog, 'deck-sr', 'c3', 'good', iso(0)); // due day 1
  // c4 forgotten twice (chronic weak!)
  prog = recordRecallGrade(prog, 'deck-sr', 'c4', 'forgot', iso(0));
  prog = recordRecallGrade(prog, 'deck-sr', 'c4', 'forgot', iso(0.1));
  // c5 forgotten once
  prog = recordRecallGrade(prog, 'deck-sr', 'c5', 'forgot', iso(0.2));

  // Reopen at day 1.5 -> c4 (2x weak), c5 (1x weak), c2/c3 (overdue), c6..c12 (new); c1 is scheduled (day 4)!
  const nowMs = Date.parse(iso(1.5));
  const stats = computeDeckScheduleStats(deckCards, prog, nowMs);
  assert.equal(stats.weak, 2);
  assert.equal(stats.due, 2);
  assert.equal(stats.scheduled, 1);
  assert.equal(stats.newCount, 7);
  assert.ok(stats.avgRetention !== null && stats.avgRetention > 0 && stats.avgRetention < 100);

  // Smart session of size 6 with maxReviewShare 0.6 -> 4 reviews (c4, c5, c2, c3) + 2 new (c6, c7)
  const smart = buildSmartRecallQueue(deckCards, prog, {
    mode: 'smart',
    sessionSize: 6,
    nowMs,
  });
  assert.deepEqual(smart.queue.map((c) => c.id), ['c4', 'c5', 'c2', 'c3', 'c6', 'c7']);
  assert.equal(smart.isEarlyReview, false);

  // When all cards are scheduled in future, Early Review orders earliest-due first
  const early = buildSmartRecallQueue(deckCards.slice(0, 4), {
    ...prog,
    cardStates: {
      c1: { reps: 2, intervalDays: 4, ease: 2.5, lapses: 0, dueAt: iso(4), lastReviewedAt: iso(0) },
      c2: { reps: 2, intervalDays: 5, ease: 2.5, lapses: 0, dueAt: iso(5), lastReviewedAt: iso(0) },
      c3: { reps: 1, intervalDays: 3, ease: 2.4, lapses: 0, dueAt: iso(3), lastReviewedAt: iso(0) },
      c4: { reps: 1, intervalDays: 6, ease: 2.5, lapses: 0, dueAt: iso(6), lastReviewedAt: iso(0) },
    },
    masteredIds: ['c1', 'c2', 'c3', 'c4'],
    forgotIds: [],
  }, { mode: 'smart', sessionSize: 4, nowMs: Date.parse(iso(0.5)) });
  assert.equal(early.isEarlyReview, true);
  assert.deepEqual(early.queue.map((c) => c.id), ['c3', 'c1', 'c2', 'c4']);

  // 4. Cloud sync merges cardStates per-card keeping the newer lastReviewedAt timestamp
  const localStates = {
    'deck-sr': {
      deckId: 'deck-sr',
      masteredIds: ['c1'],
      forgotIds: [],
      lastCardId: 'c1',
      cardStates: {
        c1: { reps: 1, intervalDays: 1, ease: 2.35, lapses: 0, dueAt: iso(1), lastReviewedAt: iso(0) },
        c2: { reps: 2, intervalDays: 3, ease: 2.4, lapses: 0, dueAt: iso(5), lastReviewedAt: iso(2) },
      },
      updatedAt: iso(2),
    },
  };
  const cloudStates = [
    {
      deckId: 'deck-sr',
      masteredIds: ['c1'],
      forgotIds: [],
      lastCardId: 'c3',
      cardStates: {
        c1: { reps: 2, intervalDays: 3, ease: 2.4, lapses: 0, dueAt: iso(6), lastReviewedAt: iso(3) },
        c3: { reps: 1, intervalDays: 1, ease: 2.35, lapses: 0, dueAt: iso(4), lastReviewedAt: iso(3) },
      },
      updatedAt: iso(3),
    },
  ];
  const synced = mergeRecallProgressForSync(localStates, cloudStates);
  assert.equal(synced.merged['deck-sr'].cardStates?.c1.reps, 2); // cloud newer
  assert.equal(synced.merged['deck-sr'].cardStates?.c2.reps, 2); // preserved from local
  assert.equal(synced.merged['deck-sr'].cardStates?.c3.reps, 1); // pulled from cloud
  assert.equal(synced.merged['deck-sr'].lastCardId, 'c3');
  assert.equal(synced.toWriteLocal.length, 1);
  assert.equal(synced.toPushCloud.length, 1);
});

test('extractQuestionSnippet strips HTML/LaTeX cleanly and caps at maxLength', () => {
  const html = '<p>A particle moves with $\\vec{v} = 3\\hat{i} + 4\\hat{j}$ &amp; speed <strong>5 m/s</strong>.</p>';
  const snippet = extractQuestionSnippet(html, 7, 140);
  assert.equal(snippet.includes('<'), false);
  assert.equal(snippet.includes('$'), false);
  assert.equal(snippet.includes('&amp;'), false);
  assert.match(snippet, /A particle moves/);
  assert.match(snippet, /5 m\/s/);

  assert.equal(extractQuestionSnippet('<img src="diagram.png" />', 12), 'Question 12');
  const longText = extractQuestionSnippet('<p>' + 'word '.repeat(60) + '</p>', 1, 80);
  assert.ok(longText.length <= 80);
});

test('normalizeBookmarkRecord and mergeBookmarksForSync preserve local questionSnippet', () => {
  const local = normalizeBookmarkRecord({
    id: 't1__q1',
    testId: 't1',
    testFilename: 't1.json',
    testTitle: 'Test 1',
    subject: 'Physics',
    qId: 'q1',
    number: 1,
    pyqTag: 'JEE 2024',
    questionSnippet: 'Find electric field at center',
    createdAt: '2026-12-10T10:00:00.000Z',
  });
  assert.ok(local);
  assert.equal(local.questionSnippet, 'Find electric field at center');

  const merged = mergeBookmarksForSync(
    [local],
    [
      {
        id: 't1__q1',
        testId: 't1',
        testFilename: 't1.json',
        testTitle: 'Test 1 Updated',
        subject: 'Physics',
        qId: 'q1',
        number: 1,
        pyqTag: 'JEE 2024',
        createdAt: '2026-12-12T10:00:00.000Z',
      },
    ],
  );
  assert.equal(merged.merged[0].testTitle, 'Test 1 Updated');
  assert.equal(merged.merged[0].questionSnippet, 'Find electric field at center');
});

test('startup performance invariants: zero static firebase imports in facade, no eager reverify, non-blocking fonts/KaTeX, immutable asset caching', () => {
  const cloudFacade = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/cloudSync.ts'), 'utf8');
  assert.equal(/from ['"]firebase\//.test(cloudFacade), false);
  assert.equal(/from ['"]\.\/firebase['"]/.test(cloudFacade), false);
  assert.match(cloudFacade, /import\(['"]\.\/cloudSyncRuntime['"]\)/);

  const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  const headMatch = html.match(/<head>([\s\S]*?)<\/head>/i);
  assert.ok(headMatch);
  assert.equal(headMatch[1].includes('family=Kalam'), false);
  assert.match(headMatch[1], /media="print" onload="this\.media='all'"/);

  const loadLibMatch = html.match(/async function loadLibrary\(\) \{([\s\S]*?)\n      \}/);
  assert.ok(loadLibMatch);
  assert.equal(loadLibMatch[1].includes('reverifyAllSuspiciousAttempts'), false);

  const vercel = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'vercel.json'), 'utf8'));
  const assetsRule = vercel.headers.find((h: any) => h.source === '/assets/(.*)');
  assert.ok(assetsRule);
  assert.match(assetsRule.headers[0].value, /max-age=31536000,\s*immutable/);
  const manifestRule = vercel.headers.find((h: any) => h.source === '/data/manifest.json');
  assert.ok(manifestRule);
  assert.match(manifestRule.headers[0].value, /no-cache/);
});

test('file-loader: version-safe memory LRU -> IndexedDB fileCache -> network fetch + dedup + invalidation', async () => {
  const idbMap = new Map<string, { filename: string; version: string; data: unknown; cachedAt: number }>();
  let fetchCalls = 0;
  let lastUrl = '';

  const loader = createStudyFileLoader({
    storage: {
      async getCachedFile(filename) {
        return idbMap.get(filename) || null;
      },
      async putCachedFile(record) {
        idbMap.set(record.filename, record);
      },
      async deleteCachedFile(filename) {
        idbMap.delete(filename);
      },
    },
    fetcher: (async (url: string) => {
      fetchCalls++;
      lastUrl = url;
      await new Promise((r) => setTimeout(r, 15));
      return {
        ok: true,
        status: 200,
        async json() {
          return { title: 'Deck v' + (url.includes('v2') ? '2' : '1'), fetchCalls };
        },
      } as unknown as Response;
    }) as typeof fetch,
    now: () => 1234567890,
  });

  const itemV1 = {
    id: 'recall-1',
    filename: 'electrostatics.json',
    path: 'files/1797865223831-electrostatics.json',
    updatedAt: 'v1',
  };

  assert.equal(resolveStudyFileKey(itemV1), '1797865223831-electrostatics.json');
  assert.equal(computeManifestItemVersion(itemV1), 'v1');
  assert.equal(
    buildStudyFileUrl('1797865223831-electrostatics.json', '2026-12-22T05:00:00Z'),
    './files/1797865223831-electrostatics.json?v=2026-12-22T05%3A00%3A00Z',
  );
  assert.equal(resolveStudyFileKey({ path: '../secret.json' }), '');

  // Concurrent requests share a single fetch
  const [a, b] = await Promise.all([
    loader.loadStudyFile<{ title: string }>(itemV1),
    loader.loadStudyFile<{ title: string }>(itemV1),
  ]);
  assert.equal(fetchCalls, 1);
  assert.equal(a.title, 'Deck v1');
  assert.equal(b.title, 'Deck v1');
  assert.equal(lastUrl, './files/1797865223831-electrostatics.json?v=v1');
  assert.equal(idbMap.get('1797865223831-electrostatics.json')?.cachedAt, 1234567890);

  // Clearing memory LRU simulates full page reload -> served from IndexedDB fileCache with 0 fetches
  loader.clearMemoryCache();
  const fromIdb = await loader.loadStudyFile<{ title: string }>(itemV1);
  assert.equal(fetchCalls, 1);
  assert.equal(fromIdb.title, 'Deck v1');

  // Version bump invalidates both memory and IndexedDB cache and fetches once
  const itemV2 = { ...itemV1, updatedAt: 'v2' };
  const updated = await loader.loadStudyFile<{ title: string }>(itemV2);
  assert.equal(fetchCalls, 2);
  assert.equal(updated.title, 'Deck v2');
  assert.equal(idbMap.get('1797865223831-electrostatics.json')?.version, 'v2');

  // Evict removes from both memory and IndexedDB
  await loader.evictStudyFileCache(itemV2);
  assert.equal(idbMap.has('1797865223831-electrostatics.json'), false);
});

test('db.ts upgrades studyhub_db to v6 with mistakeVault synced and fileCache excluded from backup JSON and cloud sync', () => {
  const dbSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/db.ts'), 'utf8');
  assert.match(dbSrc, /export const DB_VERSION = 6;/);
  assert.match(dbSrc, /MISTAKE_VAULT:\s*'mistakeVault'/);
  assert.match(dbSrc, /FILE_CACHE:\s*'fileCache'/);
  assert.match(dbSrc, /createObjectStore\(STORES\.FILE_CACHE,\s*\{\s*keyPath:\s*'filename'\s*\}\)/);

  const backupPayload = buildFullBackupPayload({}, {}, []);
  assert.equal('fileCache' in backupPayload, false);

  const cloudSyncRuntime = fs.readFileSync(
    path.resolve(process.cwd(), 'src/lib/cloudSyncRuntime.ts'),
    'utf8',
  );
  assert.equal(cloudSyncRuntime.includes('fileCache'), false);

  const recallSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/RecallView.tsx'), 'utf8');
  assert.match(recallSrc, /<KaTeXText[\s\S]*?currentCard!\.topic/);
  assert.match(recallSrc, /<KaTeXText[\s\S]*?card\.topic/);

  const qvSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/QuickReviseView.tsx'), 'utf8');
  assert.match(qvSrc, /<KaTeXText[\s\S]*?item\.title/);

  const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  assert.equal(html.includes('fetch(`./${publicRel}?t=${Date.now()}`'), false);
  assert.match(html, /loadStudyFile/);
  assert.match(html, /renderKaTeX\(qBody\)/);
  assert.match(html, /renderKaTeX\(solContent\)/);
  assert.match(html, /renderKaTeX\(btn\)/);
});

test('searchRecallCards filters by multi-token text, chapter, type, and review bucket', () => {
  const chapters = [
    { id: 'indefinite-int', title: 'Indefinite Integration' },
    { id: 'diff-eq', title: 'Differential Equations' },
  ];
  const cards = [
    {
      id: 'ind-01',
      chapterId: 'indefinite-int',
      type: 'formula' as const,
      topic: 'King Property',
      prompt: 'Evaluate integral with symmetry',
      answerHtml: '<p><strong>Substitute x = a + b - t</strong></p>',
    },
    {
      id: 'de-02',
      chapterId: 'diff-eq',
      type: 'trap' as const,
      topic: 'Exact Differential',
      prompt: 'Check dM/dy = dN/dx',
      answerHtml: '<p>Integrating factor trick</p>',
      yaadRakhna: 'Never miss sign flip',
    },
  ];
  const nowIso = '2026-12-22T05:00:00.000Z';
  const progress = recordRecallGrade(null, 'deck-1', 'de-02', 'forgot', nowIso);

  assert.equal(searchRecallCards(cards, chapters, progress, { query: 'king substitute' }).length, 1);
  assert.equal(searchRecallCards(cards, chapters, progress, { query: 'king substitute' })[0].id, 'ind-01');
  assert.equal(searchRecallCards(cards, chapters, progress, { query: 'sign flip' })[0].id, 'de-02');
  assert.equal(searchRecallCards(cards, chapters, progress, { chapterId: 'diff-eq' }).length, 1);
  assert.equal(searchRecallCards(cards, chapters, progress, { type: 'formula' })[0].id, 'ind-01');
  assert.equal(
    searchRecallCards(cards, chapters, progress, { bucket: 'weak' }, Date.parse(nowIso)).map((c) => c.id).join(','),
    'de-02',
  );
  assert.equal(
    searchRecallCards(cards, chapters, progress, { bucket: 'new' }, Date.parse(nowIso)).map((c) => c.id).join(','),
    'ind-01',
  );
});

test('mistake-tags helpers support 6 JEE root-cause tags, legacy migration, and safe attempt counting', () => {
  assert.equal(MISTAKE_TAGS.length, 6);
  assert.equal(isValidMistakeTag('calc_silly'), true);
  assert.equal(isValidMistakeTag('misread_q'), true);
  assert.equal(isValidMistakeTag('formula_forgot'), true);
  assert.equal(isValidMistakeTag('concept_gap'), true);
  assert.equal(isValidMistakeTag('guess_trap'), true);
  assert.equal(isValidMistakeTag('time_ego'), true);
  assert.equal(isValidMistakeTag('silly'), false);
  assert.equal(isValidMistakeTag('other'), false);

  assert.equal(migrateLegacyMistakeTag('silly'), 'calc_silly');
  assert.equal(migrateLegacyMistakeTag('concept'), 'concept_gap');
  assert.equal(migrateLegacyMistakeTag('time'), 'time_ego');
  assert.equal(migrateLegacyMistakeTag('misread_q'), 'misread_q');
  assert.equal(migrateLegacyMistakeTag('bogus'), null);

  const migrated = migrateMistakeTagMap({
    'att-1::q1': 'silly',
    'att-1::q2': 'concept',
    'att-1::q3': 'time',
    'att-1::q4': 'guess_trap',
    'att-1::q5': 'invalid',
  });
  assert.equal(migrated.migratedCount, 3);
  assert.deepEqual(migrated.map, {
    'att-1::q1': 'calc_silly',
    'att-1::q2': 'concept_gap',
    'att-1::q3': 'time_ego',
    'att-1::q4': 'guess_trap',
  });

  assert.equal(isRecallEligibleMistakeTag('formula_forgot'), true);
  assert.equal(isRecallEligibleMistakeTag('concept_gap'), true);
  assert.equal(isRecallEligibleMistakeTag('calc_silly'), false);

  const k1 = buildMistakeTagKey('att-1', 'q1');
  const k2 = buildMistakeTagKey('att-1', 'q2');
  const kOther = buildMistakeTagKey('att-2', 'q1');
  assert.equal(k1, 'att-1::q1');

  let map = toggleMistakeTagInMap({}, k1, 'calc_silly');
  map = toggleMistakeTagInMap(map, k2, 'concept_gap');
  map = toggleMistakeTagInMap(map, kOther, 'time_ego');
  assert.deepEqual(countMistakeTagsForAttempt(map, 'att-1', ['q1', 'q2', 'q3']), {
    calc_silly: 1,
    misread_q: 0,
    formula_forgot: 0,
    concept_gap: 1,
    guess_trap: 0,
    time_ego: 0,
    total: 2,
  });

  // Re-toggling same tag removes it
  map = toggleMistakeTagInMap(map, k1, 'calc_silly');
  assert.equal(map[k1], undefined);
  assert.deepEqual(countMistakeTagsForAttempt(map, 'att-1', ['q1', 'q2']), {
    calc_silly: 0,
    misread_q: 0,
    formula_forgot: 0,
    concept_gap: 1,
    guess_trap: 0,
    time_ego: 0,
    total: 1,
  });
});

test('PWA offline setup, icons, headers, and Recall pin/browse wiring stay intact', () => {
  const requiredIcons = [
    'public/icon.svg',
    'public/apple-touch-icon.png',
    'public/pwa-192x192.png',
    'public/pwa-512x512.png',
    'public/pwa-maskable-512x512.png',
  ];
  for (const rel of requiredIcons) {
    const abs = path.resolve(process.cwd(), rel);
    assert.equal(fs.existsSync(abs), true, `Missing ${rel}`);
    assert.ok(fs.statSync(abs).size > 200, `${rel} looks empty`);
  }

  const viteCfg = fs.readFileSync(path.resolve(process.cwd(), 'vite.config.ts'), 'utf8');
  assert.match(viteCfg, /VitePWA\(/);
  assert.match(viteCfg, /purpose:\s*'maskable'/);
  assert.match(viteCfg, /handler:\s*'NetworkFirst'/);
  assert.match(viteCfg, /manifest\\\.json/);
  assert.match(viteCfg, /cdn\\\.jsdelivr\\\.net\\\/npm\\\/katex/);
  assert.equal(viteCfg.includes("globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}']"), true);

  const vercelCfg = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'vercel.json'), 'utf8'));
  const headerSources = (vercelCfg.headers || []).map((h: { source: string }) => h.source);
  assert.equal(headerSources.includes('/sw.js'), true);
  assert.equal(headerSources.includes('/manifest.webmanifest'), true);
  assert.equal(headerSources.includes('/data/manifest.json'), true);

  const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  assert.match(html, /viewport-fit=cover/);
  assert.match(html, /apple-touch-icon\.png/);
  assert.match(html, /id="pwaInstallMount"/);
  assert.match(html, /Pinned card to Quick Revise/);
  assert.match(html, /onToggleMistakeTag/);

  const recallSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/RecallView.tsx'), 'utf8');
  assert.match(recallSrc, /SaveConceptPopover/);
  assert.match(recallSrc, /data-testid="recall-browse-btn"/);
  assert.match(recallSrc, /data-testid="recall-browser-search"/);
  assert.match(recallSrc, /data-testid="recall-pin-btn"/);
});

test('classifyItemSubFolder separates Test Papers, KPPs & Drills, Study Reader, and Recall Decks', () => {
  assert.equal(
    classifyItemSubFolder({ id: '1', title: 'Test Paper 05 — Electrostatics', subject: 'Physics' }),
    'test-papers',
  );
  assert.equal(
    classifyItemSubFolder({ id: '2', title: 'JEE Main — Physics Shift 1', subject: 'Physics' }),
    'test-papers',
  );
  assert.equal(
    classifyItemSubFolder({ id: '3', title: 'Full Syllabus Mock 01', subject: 'Full Mock' }),
    'test-papers',
  );
  assert.equal(
    classifyItemSubFolder({ id: '4', title: 'Final Revision KPP', subject: 'Physics' }),
    'kpps-drills',
  );
  assert.equal(
    classifyItemSubFolder({ id: '5', title: 'KPP- Motion in 1D', subject: 'Physics' }),
    'kpps-drills',
  );
  assert.equal(
    classifyItemSubFolder({
      id: '6',
      title: 'Test Paper 03 KPP Special',
      subject: 'Physics',
      tags: ['Test Paper', 'KPP'],
    }),
    'kpps-drills',
  );
  assert.equal(
    classifyItemSubFolder({ id: '7', title: 'Sequential Reaction Master Drill', subject: 'Organic' }),
    'kpps-drills',
  );
  assert.equal(
    classifyItemSubFolder({ id: '8', title: 'Biomolecules Reader', subject: 'Organic', kind: 'study-pack' }),
    'study-reader',
  );
  assert.equal(
    classifyItemSubFolder({
      id: '9',
      title: 'Mechanics Recall',
      subject: 'Physics',
      schemaVersion: 'studyhub-recall-v1',
    }),
    'recall-decks',
  );
});

test('buildSubjectSummaries hides Other when empty and counts sub-folders accurately', () => {
  assert.equal(normalizeWorkspaceSubject('Mathematics'), 'Maths');
  assert.equal(normalizeWorkspaceSubject('Organic Chemistry'), 'Organic');
  assert.equal(normalizeWorkspaceSubject('Physical & Inorganic'), 'Physical & Inorganic');

  const items = [
    { id: 't1', title: 'Test Paper 01', subject: 'Physics' },
    { id: 't2', title: 'KPP Circular Motion', subject: 'Physics' },
    { id: 'r1', title: 'Physics Recall', subject: 'Physics', kind: 'recall-deck' },
    { id: 's1', title: 'Organic Study Pack', subject: 'Organic', kind: 'study-pack' },
  ];

  const summaries = buildSubjectSummaries(items);
  assert.equal(summaries.some((s) => s.meta.id === 'Other'), false);
  const phy = summaries.find((s) => s.meta.id === 'Physics');
  assert.ok(phy);
  assert.equal(phy.totalItems, 3);
  assert.equal(phy.nonEmptySubFolderCount, 3);
  assert.equal(phy.subtitle, '3 folders · 3 items');

  const withOther = buildSubjectSummaries([...items, { id: 'o1', title: 'Misc Drill', subject: 'General' }]);
  assert.equal(withOther.some((s) => s.meta.id === 'Other'), true);
});

test('buildSubjectSubfolders enforces strict typed subfolders, custom auto-JSON folders, and safe delete fallback', () => {
  const auto = ensureVirtualFolderPath([], 'Physics/Top Selective PYQs', 'sky');
  assert.equal(auto.createdCount, 2);
  const customSub = auto.folders.find((f) => f.name === 'Top Selective PYQs');
  assert.ok(customSub);
  assert.equal(customSub.parentSubject, 'Physics');

  const items = [
    { id: 't1', title: 'Test Paper 01 — Physics', subject: 'Physics' },
    { id: 'k1', title: 'KPP Electrostatics', subject: 'Physics' },
    { id: 'r1', title: 'Physics Recall Unit 1', subject: 'Physics', kind: 'recall-deck' },
    {
      id: 'p1',
      title: 'Top Selective Rotational PYQs',
      subject: 'Physics',
      folderId: customSub.id,
    },
  ];

  // No mixed "All" bucket; Study Reader is hidden because count === 0
  const sfs = buildSubjectSubfolders(items, 'Physics', auto.folders);
  assert.deepEqual(
    sfs.map((s) => s.label),
    ['Test Papers', 'KPPs & Drills', 'Recall Decks', 'Top Selective PYQs'],
  );
  assert.equal(sfs.some((s) => s.id === 'all' || s.id === 'study-reader'), false);
  // Item filed in custom subfolder is NOT double-counted in KPPs & Drills
  assert.equal(sfs.find((s) => s.id === 'kpps-drills')?.count, 1);
  assert.equal(sfs.find((s) => s.id === customSub.id)?.count, 1);

  // Empty custom subfolder hidden from students, shown in Owner Mode
  const emptyAuto = ensureVirtualFolderPath(auto.folders, 'Physics/Weekend Revision', 'sky');
  const studentView = buildSubjectSubfolders(items, 'Physics', emptyAuto.folders, {
    includeEmptyCustom: false,
  });
  const ownerView = buildSubjectSubfolders(items, 'Physics', emptyAuto.folders, {
    includeEmptyCustom: true,
  });
  assert.equal(studentView.some((s) => s.label === 'Weekend Revision'), false);
  assert.equal(ownerView.some((s) => s.label === 'Weekend Revision'), true);

  // Subject summary reflects all 4 non-empty subfolders and 4 total items
  const phySummary = buildSubjectSummaries(items, emptyAuto.folders).find((s) => s.meta.id === 'Physics');
  assert.equal(phySummary?.subtitle, '4 folders · 4 items');

  // Safe delete removes custom folder without deleting p1 and returns it to default typed subfolder
  const deleted = deleteVirtualFolderSafe(emptyAuto.folders, items, customSub.id);
  assert.equal(deleted.movedItemCount, 1);
  assert.equal(deleted.items.length, 4);
  const afterDelete = buildSubjectSubfolders(deleted.items, 'Physics', deleted.folders);
  assert.equal(afterDelete.some((s) => s.id === customSub.id), false);
  assert.equal(afterDelete.find((s) => s.id === 'kpps-drills')?.count, 2);
});

test('selectDisplayTags strips redundant subject/format tags and caps at 3', () => {
  const tags = selectDisplayTags(
    ['Physics', 'NTA CBT', 'KPP', 'Kinematics', 'Vectors', 'Projectile', 'ExtraTag'],
    { subject: 'Physics', subFolder: 'kpps-drills', maxTags: 3 },
  );
  assert.deepEqual(tags, ['Kinematics', 'Vectors', 'Projectile']);

  const orgTags = selectDisplayTags(['Organic Chemistry', 'Study Pack', 'Study Reader', 'Aldehydes', 'PYQ'], {
    subject: 'Organic',
    subFolder: 'study-reader',
  });
  assert.deepEqual(orgTags, ['Aldehydes', 'PYQ']);
});

test('searchWorkspaceItems matches multi-token queries across subjects and ranks titles first', () => {
  const items = [
    { id: 'a', title: 'Electrostatics Test Paper 01', subject: 'Physics', tags: ['Charge', 'Gauss'] },
    { id: 'b', title: 'Biomolecules Pack', subject: 'Organic', kind: 'study-pack', tags: ['Amino Acids'] },
    { id: 'c', title: 'Circular Motion KPP', subject: 'Physics', tags: ['Electrostatics'] },
    { id: 'd', title: 'Vectors Recall Deck', subject: 'Maths', kind: 'recall-deck', tags: ['Dot Product'] },
  ];

  const elec = searchWorkspaceItems(items, 'electrostatics');
  assert.equal(elec.length, 2);
  assert.equal(elec[0].item.id, 'a');
  assert.equal(elec[0].kindLabel, 'Test Paper');
  assert.equal(elec[1].item.id, 'c');
  assert.equal(elec[1].kindLabel, 'KPP & Drill');

  const bio = searchWorkspaceItems(items, 'organic biomolecules');
  assert.equal(bio.length, 1);
  assert.equal(bio[0].subFolderLabel, 'Study Reader');
});

test('buildContinueStudyingEntries returns up to 3 active items and omits untouched ones', () => {
  const items = [
    { id: 't1', title: 'Test Paper 01', subject: 'Physics', questionCount: 30 },
    { id: 's1', title: 'Biomolecules', subject: 'Organic', kind: 'study-pack', questionCount: 20 },
    { id: 'r1', title: 'Vectors Deck', subject: 'Maths', kind: 'recall-deck', cardCount: 40 },
    { id: 't2', title: 'Untouched KPP', subject: 'Physics', questionCount: 15 },
  ];

  assert.deepEqual(
    buildContinueStudyingEntries({ items, sessions: {}, readerProgress: {}, recallProgress: {} }),
    [],
  );

  const entries = buildContinueStudyingEntries({
    items,
    sessions: {
      t1: {
        updatedAt: '2026-12-26T06:00:00Z',
        cbtState: {
          questionIds: Array.from({ length: 30 }, (_, i) => `q${i}`),
          currentQuestionIndex: 3,
          answers: { q0: 'A', q1: 'B', q2: 'C' },
          remainingTimeSec: 3326,
        },
      },
    },
    readerProgress: {
      s1: {
        updatedAt: '2026-12-26T05:00:00Z',
        unlockedIds: ['q1', 'q2', 'q3', 'q4'],
        lastQuestionIndex: 3,
      },
    },
    recallProgress: {
      r1: {
        updatedAt: '2026-12-26T04:00:00Z',
        masteredIds: ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8', 'c9', 'c10'],
      },
    },
  });

  assert.equal(entries.length, 3);
  assert.equal(entries[0].kind, 'test');
  assert.equal(entries[0].subtitle, 'Q4/30 · 55:26 left');
  assert.equal(entries[1].kind, 'reader');
  assert.equal(entries[1].subtitle, 'Q4 of 20 · 4 read');
  assert.equal(entries[2].kind, 'recall');
  assert.equal(entries[2].subtitle, '10 / 40 mastered');
  assert.equal(entries[2].progressPct, 25);
});

test('buildSubjectCategoryTabs returns All plus non-empty sub-folder categories in order', () => {
  const items = [
    { id: 'p1', title: 'Test Paper 01', subject: 'Physics', questionCount: 25 },
    { id: 'p2', title: 'Final Revision KPP Elasticity', subject: 'Physics', questionCount: 15 },
    { id: 'p3', title: 'KPP Electrostatics', subject: 'Physics', questionCount: 12 },
    { id: 'p4', title: 'Kinematics Recall', subject: 'Physics', kind: 'recall-deck', cardCount: 20 },
    { id: 'o1', title: 'Biomolecules Pack', subject: 'Organic', kind: 'study-pack', questionCount: 18 },
  ];

  const physicsTabs = buildSubjectCategoryTabs(items, 'Physics');
  assert.deepEqual(physicsTabs, [
    { id: 'all', label: 'All', count: 4 },
    { id: 'test-papers', label: 'Test Papers', count: 1 },
    { id: 'kpps-drills', label: 'KPPs & Drills', count: 2 },
    { id: 'recall-decks', label: 'Recall Decks', count: 1 },
  ]);

  const emptyTabs = buildSubjectCategoryTabs(items, 'Full Mocks');
  assert.deepEqual(emptyTabs, [{ id: 'all', label: 'All', count: 0 }]);
});

test('formatStarredRowBadge strips raw LaTeX and falls back to clean subject or Saved', () => {
  assert.equal(formatStarredRowBadge({ pyqTag: 'JM · 28 Jan 2025', subject: 'Physics' }), 'JM · 28 Jan 2025');
  assert.equal(formatStarredRowBadge({ pyqTag: '10\\. I_ + I_{2} \\frac{a}{b}', subject: 'Physics' }), 'Physics');
  assert.equal(formatStarredRowBadge({ pyqTag: 'x'.repeat(60), subject: 'Maths' }), 'Maths');
  assert.equal(formatStarredRowBadge({ pyqTag: '', subject: 'All' }), 'Saved');
  assert.equal(formatStarredRowBadge({}), 'Saved');
});

test('normalizeManifestDocument and serializeManifestDocument preserve legacy flat arrays and v2 folders', () => {
  const legacy = [
    { id: 't1', title: 'Test 1', subject: 'Physics' },
    { id: 't2', title: 'Test 2', subject: 'Maths' },
  ];
  const fromLegacy = normalizeManifestDocument(legacy);
  assert.deepEqual(fromLegacy.folders, []);
  assert.equal(fromLegacy.items.length, 2);
  // Serializing with no folders keeps clean flat array for backward compatibility
  assert.deepEqual(serializeManifestDocument(fromLegacy.folders, fromLegacy.items), fromLegacy.items);

  const v2 = {
    version: 2,
    folders: [
      { id: 'f_phys', name: 'Physics', parentId: null },
      { id: 'f_pyq', name: 'Top Selective PYQs', parentId: 'f_phys' },
    ],
    items: [{ id: 't1', title: 'Test 1', subject: 'Physics', folderId: 'f_pyq' }],
  };
  const parsedV2 = normalizeManifestDocument(v2);
  assert.equal(parsedV2.folders.length, 2);
  assert.equal(parsedV2.items[0].folderId, 'f_pyq');
  const serialized = serializeManifestDocument(parsedV2.folders, parsedV2.items) as {
    version: number;
    folders: unknown[];
    items: unknown[];
  };
  assert.equal(serialized.version, 2);
  assert.equal(serialized.folders.length, 2);
  assert.equal(serialized.items.length, 1);
});

test('ensureVirtualFolderPath auto-creates 2-level path without duplicating existing folders', () => {
  const first = ensureVirtualFolderPath([], 'Physics/Top Selective PYQs', 'sky');
  assert.ok(first.folderId);
  assert.equal(first.folderPath, 'Physics/Top Selective PYQs');
  assert.equal(first.folders.length, 2);
  assert.equal(first.createdCount, 2);
  assert.equal(buildFolderPathLabel(first.folders, first.folderId), 'Physics/Top Selective PYQs');

  // Re-running with different casing/spacing must reuse exact IDs with zero duplicates
  const second = ensureVirtualFolderPath(first.folders, '  physics / top selective pyqs  ', 'sky');
  assert.equal(second.folderId, first.folderId);
  assert.equal(second.folders.length, 2);
  assert.equal(second.createdCount, 0);

  // Adding a second sibling subfolder creates only 1 new folder under the same Physics parent
  const third = ensureVirtualFolderPath(second.folders, 'Physics/Mechanics Drills', 'sky');
  assert.equal(third.folders.length, 3);
  assert.equal(third.createdCount, 1);
  const physicsParent = first.folders.find((f) => f.parentId === null);
  const mechanics = third.folders.find((f) => f.id === third.folderId);
  assert.equal(mechanics?.parentId, physicsParent?.id);

  // Paths deeper than 2 levels are clamped to Parent / Subfolder
  const deep = ensureVirtualFolderPath(third.folders, 'Physics/Mechanics Drills/Extra Level', 'sky');
  assert.equal(deep.folderPath, 'Physics/Mechanics Drills');
  assert.equal(deep.createdCount, 0);
});

test('resolveBatchFolderAssignments deduplicates case-insensitive folder paths and leaves folderless items unassigned', () => {
  const pending = [
    { id: 'c1', title: 'Ch 01 Kinematics', subject: 'Physics', folderPath: 'Physics/Top Selective PYQs' },
    { id: 'c2', title: 'Ch 02 NLM', subject: 'Physics', folderPath: 'physics/top selective pyqs' },
    { id: 'c3', title: 'Ch 03 WPE', subject: 'Physics', folderPath: '  PHYSICS /  Top Selective PYQs  ' },
    { id: 'c4', title: 'Unassigned Test Paper 01', subject: 'Physics' },
  ];

  const batch = resolveBatchFolderAssignments([], pending);
  assert.equal(batch.createdFolderCount, 2); // 1 root (Physics) + 1 subfolder (Top Selective PYQs)
  const pyqFolders = batch.folders.filter((f) => f.parentId !== null);
  assert.equal(pyqFolders.length, 1);
  assert.equal(pyqFolders[0].name, 'Top Selective PYQs');
  assert.equal(pyqFolders[0].parentSubject, 'Physics');

  const assignedId = pyqFolders[0].id;
  assert.equal(batch.items[0].folderId, assignedId);
  assert.equal(batch.items[1].folderId, assignedId);
  assert.equal(batch.items[2].folderId, assignedId);
  assert.equal(batch.items[3].folderId, undefined);
  assert.equal(batch.items[3].folderPath, undefined);
  assert.deepEqual(batch.targetFolderPaths, ['Physics/Top Selective PYQs']);

  // Second batch matching existing root & subfolder case-insensitively creates 0 new folders
  const secondBatch = resolveBatchFolderAssignments(batch.folders, [
    { id: 'c5', title: 'Ch 04 Rotational', subject: 'Physics', folderPath: 'physics/TOP SELECTIVE PYQS' },
  ]);
  assert.equal(secondBatch.createdFolderCount, 0);
  assert.equal(secondBatch.items[0].folderId, assignedId);

  // Subject alias matching (Mathematics <-> Maths) reuses the exact same parent subject folder
  const mathBatch = resolveBatchFolderAssignments([], [
    { id: 'm1', title: 'Vectors Drill', subject: 'Maths', folderPath: 'Mathematics/Top PYQs' },
    { id: 'm2', title: '3D Drill', subject: 'Maths', folderPath: 'maths/top pyqs' },
  ]);
  assert.equal(mathBatch.createdFolderCount, 2);
  assert.equal(mathBatch.items[0].folderId, mathBatch.items[1].folderId);

  // Summary toast formatting
  assert.equal(
    formatUploadBatchSummary(15, 16, 1, batch.targetFolderPaths),
    '✓ Uploaded 15/16 files into Physics › Top Selective PYQs · 1 skipped',
  );
  assert.equal(
    formatUploadBatchSummary(4, 4, 0, []),
    '✓ Uploaded 4/4 files',
  );
});

test('deleteVirtualFolderSafe preserves contained items and promotes child subfolders up one level', () => {
  const pRes = createVirtualFolder([], 'Physics', null);
  assert.equal(pRes.ok, true);
  assert.ok(pRes.created);
  const physId = pRes.created.id;

  const subRes = createVirtualFolder(pRes.folders, 'PYQ Sets', physId);
  assert.equal(subRes.ok, true);
  assert.ok(subRes.created);
  const pyqId = subRes.created.id;

  const items = [
    { id: 't1', title: 'PYQ 1', subject: 'Physics', folderId: pyqId, folderPath: 'Physics/PYQ Sets' },
    { id: 't2', title: 'Phys Root 1', subject: 'Physics', folderId: physId, folderPath: 'Physics' },
  ];

  assert.equal(getFolderDirectItemCount(items, pyqId), 1);
  assert.equal(getFolderSubtreeItemCount(subRes.folders, items, physId), 2);

  // Delete child folder: t1 moves up to Physics, never deleted
  const afterChildDelete = deleteVirtualFolderSafe(subRes.folders, items, pyqId);
  assert.equal(afterChildDelete.items.length, 2);
  assert.equal(afterChildDelete.items.find((i) => i.id === 't1')?.folderId, physId);
  assert.equal(afterChildDelete.items.find((i) => i.id === 't1')?.folderPath, 'Physics');
  assert.equal(afterChildDelete.movedItemCount, 1);

  // Delete root folder: items clear folderId back to default subject view, never deleted
  const afterRootDelete = deleteVirtualFolderSafe(afterChildDelete.folders, afterChildDelete.items, physId);
  assert.equal(afterRootDelete.items.length, 2);
  assert.equal(afterRootDelete.items.find((i) => i.id === 't1')?.folderId, undefined);
  assert.equal(afterRootDelete.items.find((i) => i.id === 't1')?.folderPath, undefined);
  assert.equal(afterRootDelete.movedItemCount, 2);

  // Direct child subfolder promotion when a parent is deleted (using manually nested test fixture)
  const nestedFolders = [
    { id: 'f_parent', name: 'Parent', parentId: null },
    { id: 'f_child', name: 'Child', parentId: 'f_parent' },
  ];
  const afterParentDelete = deleteVirtualFolderSafe(nestedFolders, [], 'f_parent');
  assert.equal(afterParentDelete.folders.find((f) => f.id === 'f_child')?.parentId, null);
});

test('renameVirtualFolder and moveItemToFolder keep folderPath synchronized', () => {
  const r1 = ensureVirtualFolderPath([], 'Physics/Old Name', 'sky');
  const items = [{ id: 'a1', title: 'Drill A', subject: 'Physics', folderId: r1.folderId!, folderPath: r1.folderPath }];
  const renamed = renameVirtualFolder(r1.folders, items, r1.folderId!, 'Modern Physics');
  assert.equal(renamed.ok, true);
  assert.equal(buildFolderPathLabel(renamed.folders, r1.folderId), 'Physics/Modern Physics');
  assert.equal(renamed.items[0].folderPath, 'Physics/Modern Physics');

  const unfiled = moveItemToFolder(renamed.folders, renamed.items, 'a1', null);
  assert.equal(unfiled[0].folderId, undefined);
  assert.equal(unfiled[0].folderPath, undefined);

  const refiled = moveItemToFolder(renamed.folders, unfiled, 'a1', r1.folderId);
  assert.equal(refiled[0].folderId, r1.folderId);
  assert.equal(refiled[0].folderPath, 'Physics/Modern Physics');
});

test('videoUrl helpers and validateStudyHubTest accept valid https URLs, reject invalid ones, and ignore omitted values', () => {
  assert.equal(sanitizeVideoUrl('https://youtu.be/abc123?t=45'), 'https://youtu.be/abc123?t=45');
  assert.equal(sanitizeVideoUrl('  https://www.youtube.com/watch?v=xyz  '), 'https://www.youtube.com/watch?v=xyz');
  assert.equal(sanitizeVideoUrl('http://youtube.com/watch?v=insecure'), null);
  assert.equal(sanitizeVideoUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeVideoUrl('not-a-url'), null);
  assert.equal(sanitizeVideoUrl(''), null);
  assert.equal(isValidHttpsVideoUrl(undefined), false);
  assert.equal(isValidHttpsVideoUrl(''), false);
  assert.equal(isValidHttpsVideoUrl('https://youtu.be/ok123'), true);
  assert.equal(isValidHttpsVideoUrl('http://youtu.be/bad'), false);

  const core = loadStudyHubCore();
  const basePayload = {
    schemaVersion: 'studyhub-cbt-v1',
    id: 'vid-test-01',
    title: 'Video Validation Test',
    subject: 'Physics',
    durationMinutes: 15,
    sections: [{ id: 'sec-a', name: 'Physics', positiveMarks: 4, negativeMarks: 1 }],
    questions: [
      {
        id: 'q1',
        sectionId: 'sec-a',
        type: 'mcq',
        questionHtml: '<p>What is 2+2?</p>',
        options: [
          { id: 'A', html: '3' },
          { id: 'B', html: '4' },
          { id: 'C', html: '5' },
          { id: 'D', html: '6' },
        ],
        correctOptionIndex: 1,
        solutionHtml: '<p>2 + 2 = 4</p>',
      },
    ],
  };

  // Omitted videoUrl passes
  assert.equal(core.validateStudyHubTest(basePayload).valid, true);

  // Empty videoUrl passes cleanly
  const emptyVid = structuredClone(basePayload) as Record<string, any>;
  emptyVid.questions[0].videoUrl = '   ';
  assert.equal(core.validateStudyHubTest(emptyVid).valid, true);

  // Valid https:// videoUrl passes and is preserved by parseCbtTestJson
  const validVid = structuredClone(basePayload) as Record<string, any>;
  validVid.questions[0].videoUrl = 'https://youtu.be/dQw4w9WgXcQ?t=42';
  const validRes = core.validateStudyHubTest(validVid);
  assert.equal(validRes.valid, true);
  const parsed = core.parseCbtTestJson(validVid);
  assert.equal(parsed.questions[0].videoUrl, 'https://youtu.be/dQw4w9WgXcQ?t=42');

  // Invalid http:// or javascript: videoUrl is rejected
  const httpVid = structuredClone(basePayload) as Record<string, any>;
  httpVid.questions[0].videoUrl = 'http://youtu.be/insecure';
  const httpRes = core.validateStudyHubTest(httpVid);
  assert.equal(httpRes.valid, false);
  assert.ok(httpRes.errors.some((e: string) => /videoUrl/i.test(e)));

  const jsVid = structuredClone(basePayload) as Record<string, any>;
  jsVid.questions[0].videoUrl = 'javascript:alert(1)';
  const jsRes = core.validateStudyHubTest(jsVid);
  assert.equal(jsRes.valid, false);
  assert.ok(jsRes.errors.some((e: string) => /videoUrl/i.test(e)));
});

test('hasQuestionSolution and conditional UI omit empty solution fallbacks', () => {
  assert.equal(hasQuestionSolution({}), false);
  assert.equal(hasQuestionSolution({ solutionHtml: '   ' }), false);
  assert.equal(hasQuestionSolution({ solutionMethods: [{ html: '  ' }] }), false);
  assert.equal(hasQuestionSolution({ solutionHtml: '<p>Step 1</p>' }), true);
  assert.equal(hasQuestionSolution({ solutionMethods: [{ html: '<p>Fast</p>' }] }), true);

  const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  assert.ok(!html.includes('No detailed explanation provided'), 'Empty solution placeholder must be removed');
  const reader = fs.readFileSync(path.resolve(process.cwd(), 'src/components/StudyReader.tsx'), 'utf8');
  assert.ok(!reader.includes('No written solution available'), 'Study Reader empty solution placeholder must be removed');
});

test('folderLabels round-trip cleanly in manifest v2 and preserve flat array when empty', () => {
  const flatItems = [{ id: 't1', title: 'Test 1', subject: 'Physics', path: './files/t1.json' }];
  // Empty folders + empty labels => backward-compatible flat array
  assert.ok(Array.isArray(serializeManifestDocument([], flatItems, {})));

  const labels = setFolderDisplayLabel({}, 'subject:Physics', '  Core   Physics  ', 'Physics');
  assert.equal(getFolderDisplayLabel(labels, 'subject:Physics', 'Physics'), 'Core Physics');
  const withSub = setFolderDisplayLabel(labels, 'subfolder:Physics:kpps-drills', 'Daily Drills', 'KPPs & Drills');
  assert.equal(getFolderDisplayLabel(withSub, 'subfolder:Physics:kpps-drills', 'KPPs & Drills'), 'Daily Drills');

  const serialized = serializeManifestDocument([], flatItems, withSub);
  assert.ok(!Array.isArray(serialized));
  const parsed = normalizeManifestDocument(serialized);
  assert.deepEqual(parsed.folderLabels, {
    'subject:Physics': 'Core Physics',
    'subfolder:Physics:kpps-drills': 'Daily Drills',
  });

  // Clearing or matching default removes the custom override
  const cleared = setFolderDisplayLabel(withSub, 'subject:Physics', 'Physics', 'Physics');
  assert.equal(cleared['subject:Physics'], undefined);
  assert.equal(getFolderDisplayLabel(cleared, 'subject:Physics', 'Physics'), 'Physics');
});

test('Owner file manager rename, cut/copy/paste, and shared-file delete safety', () => {
  const baseFolders = ensureVirtualFolderPath([], 'Physics/Top PYQs', 'sky').folders;
  const pyqId = baseFolders.find((f) => f.name === 'Top PYQs')!.id;
  const mathRoot = createVirtualFolder(baseFolders, 'Mathematics', null).folders;
  const mathId = mathRoot.find((f) => f.name === 'Mathematics')!.id;

  const baseItems = [
    {
      id: 'i1',
      title: 'Kinematics Set 1',
      subject: 'Physics',
      path: './files/kinematics.json',
      folderId: pyqId,
      folderPath: 'Physics/Top PYQs',
    },
  ];

  // Rename item rejects blank and trims whitespace
  assert.equal(renameManifestItem(baseItems, 'i1', '   ').ok, false);
  const renamed = renameManifestItem(baseItems, 'i1', '  Kinematics   Master  ');
  assert.equal(renamed.ok, true);
  assert.equal(renamed.items[0].title, 'Kinematics Master');

  // Copy/Paste item duplicates reference with same path and unique id + (Copy)
  const dup1 = duplicateManifestItem(mathRoot, renamed.items, 'i1', { folderId: pyqId, subject: 'Physics' }, 'i2', '2026-01-01T00:00:00Z');
  assert.equal(dup1.ok, true);
  assert.equal(dup1.created?.title, 'Kinematics Master (Copy)');
  assert.equal(dup1.created?.path, './files/kinematics.json');
  assert.equal(isFilePathShared(dup1.items, './files/kinematics.json', 'i2'), true);
  assert.equal(isFilePathShared(baseItems, './files/kinematics.json', 'i1'), false);

  // Second copy increments cleanly to (Copy 2)
  const dup2 = duplicateManifestItem(mathRoot, dup1.items, 'i1', { folderId: pyqId, subject: 'Physics' }, 'i3', '2026-01-02T00:00:00Z');
  assert.equal(dup2.created?.title, 'Kinematics Master (Copy 2)');

  // Cut/Paste item into Mathematics root updates subject and clears folderId
  const movedItem = moveManifestItemToTarget(mathRoot, dup2.items, 'i2', { folderId: null, subject: 'Maths' });
  assert.equal(movedItem.ok, true);
  const i2After = movedItem.items.find((it) => it.id === 'i2')!;
  assert.equal(i2After.subject, 'Maths');
  assert.equal(i2After.folderId, undefined);

  // Move virtual folder guards: cannot move into itself or nest > 2 levels
  assert.equal(moveVirtualFolderToTarget(mathRoot, movedItem.items, pyqId, { parentId: pyqId }).ok, false);
  const physRootId = mathRoot.find((f) => f.name === 'Physics')!.id;
  assert.equal(moveVirtualFolderToTarget(mathRoot, movedItem.items, physRootId, { parentId: pyqId }).ok, false);
  assert.equal(moveVirtualFolderToTarget(mathRoot, movedItem.items, physRootId, { parentId: mathId }).ok, false);

  // Cut/Paste subfolder to Mathematics updates parentSubject and item subject/folderPath
  const movedFolder = moveVirtualFolderToTarget(mathRoot, movedItem.items, pyqId, { parentId: mathId, parentSubject: 'Maths' });
  assert.equal(movedFolder.ok, true);
  const movedPyq = movedFolder.folders.find((f) => f.id === pyqId)!;
  assert.equal(movedPyq.parentId, mathId);
  assert.equal(movedPyq.parentSubject, 'Maths');
  assert.equal(movedFolder.items.find((it) => it.id === 'i1')?.folderPath, 'Mathematics/Top PYQs');
  assert.equal(movedFolder.items.find((it) => it.id === 'i1')?.subject, 'Maths');

  // Copy/Paste virtual folder clones folder and contained item references with fresh IDs
  let seq = 0;
  const dupFolder = duplicateVirtualFolderToTarget(
    movedFolder.folders,
    movedFolder.items,
    pyqId,
    { parentId: null, parentSubject: 'Physics' },
    (prefix) => `${prefix}-clone-${++seq}`,
    '2026-01-03T00:00:00Z',
  );
  assert.equal(dupFolder.ok, true);
  assert.equal(dupFolder.created?.name, 'Top PYQs (Copy)');
  const clonedInside = dupFolder.items.filter((it) => it.folderId === dupFolder.created?.id);
  assert.equal(clonedInside.length, 2); // i1 and i3 were inside pyqId
  assert.ok(clonedInside.every((it) => it.subject === 'Physics' && it.id.includes('clone-')));
});

test('Owner file manager undo/redo history stack enforces ordering, redo clearing, and max cap', () => {
  const s0 = { label: 'Init', folders: [], items: [{ id: 'a', title: 'A' }], folderLabels: {} };
  const s1 = { label: 'Rename', folders: [], items: [{ id: 'a', title: 'B' }], folderLabels: {} };
  const s2 = { label: 'Rename 2', folders: [], items: [{ id: 'a', title: 'C' }], folderLabels: {} };

  const h1 = pushHistorySnapshot([], [], s0, 2);
  const h2 = pushHistorySnapshot(h1.undoStack, h1.redoStack, s1, 2);
  assert.equal(h2.undoStack.length, 2);
  assert.equal(h2.redoStack.length, 0);

  // Undo s2 -> s1
  const u1 = popUndoSnapshot(h2.undoStack, h2.redoStack, s2, 2);
  assert.ok(u1);
  assert.equal(u1.snapshot.items[0].title, 'B');
  assert.equal(u1.redoStack.length, 1);

  // Redo s1 -> s2
  const r1 = popRedoSnapshot(u1.undoStack, u1.redoStack, u1.snapshot, 2);
  assert.ok(r1);
  assert.equal(r1.snapshot.items[0].title, 'C');
  assert.equal(r1.redoStack.length, 0);

  // New mutation clears redo stack and caps undoStack length at maxSize=2
  const u2 = popUndoSnapshot(r1.undoStack, r1.redoStack, r1.snapshot, 2)!;
  const h3 = pushHistorySnapshot(u2.undoStack, u2.redoStack, { ...s1, label: 'E3' }, 2);
  const h4 = pushHistorySnapshot(h3.undoStack, h3.redoStack, { ...s2, label: 'E4' }, 2);
  assert.equal(h4.redoStack.length, 0);
  assert.equal(h4.undoStack.length, 2);
  assert.equal(h4.undoStack[0].label, 'E3');
  assert.equal(h4.undoStack[1].label, 'E4');
});

test('resolveQuestionVideoUrl resolves videoUrl, falls back to youtubeUrl, and enforces https://', () => {
  assert.equal(
    resolveQuestionVideoUrl({ videoUrl: 'https://www.youtube.com/watch?v=abc123&t=42s' }),
    'https://www.youtube.com/watch?v=abc123&t=42s',
  );
  assert.equal(
    resolveQuestionVideoUrl({ youtubeUrl: 'https://youtu.be/xyz789?t=15' }),
    'https://youtu.be/xyz789?t=15',
  );
  // videoUrl takes precedence when both exist
  assert.equal(
    resolveQuestionVideoUrl({
      videoUrl: 'https://youtube.com/watch?v=primary',
      youtubeUrl: 'https://youtube.com/watch?v=fallback',
    }),
    'https://youtube.com/watch?v=primary',
  );
  // Falls back to youtubeUrl when videoUrl is invalid or empty
  assert.equal(
    resolveQuestionVideoUrl({
      videoUrl: '   ',
      youtubeUrl: 'https://youtube.com/watch?v=fallback',
    }),
    'https://youtube.com/watch?v=fallback',
  );
  assert.equal(resolveQuestionVideoUrl({ videoUrl: 'http://youtube.com/watch?v=insecure' }), null);
  assert.equal(resolveQuestionVideoUrl({ youtubeUrl: 'javascript:alert(1)' }), null);
  assert.equal(resolveQuestionVideoUrl({}), null);
  assert.equal(resolveQuestionVideoUrl(null), null);
});

test('validateStudyHubTest and parseCbtTestJson preserve youtubeUrl alias, defaultPerQuestionTimeSec, analytics, and per-question metadata', () => {
  const core = loadStudyHubCore();
  const sample = {
    schemaVersion: 'studyhub-cbt-v1',
    title: 'JEE Main 2026 Jan 22 Shift 1',
    subject: 'Maths',
    config: {
      defaultDurationMinutes: 60,
      defaultPerQuestionTimeSec: 150,
    },
    analytics: {
      examType: 'JEE Main',
      shiftLabel: '2026 Jan 22 Shift 1',
      totalCandidates: 1250000,
      percentileCurve: [
        { score: 100, percentile: 90.0, crlRank: 125000 },
        { score: 200, percentile: 99.0, crlRank: 12500 },
      ],
    },
    sections: [{ id: 's1', name: 'Mathematics' }],
    questions: [
      {
        id: 'q1',
        number: 1,
        sectionId: 's1',
        type: 'mcq',
        chapter: 'Integration',
        difficulty: 'Hard',
        idealTimeSec: 180,
        questionHtml: '<p>Integrate x</p>',
        options: ['A', 'B', 'C', 'D'],
        correctOptionIndex: 0,
        solutionHtml: '<p>Half x^2</p>',
        youtubeUrl: 'https://www.youtube.com/watch?v=KVdep1eSXy8&t=12s',
      },
      {
        id: 'q2',
        number: 2,
        sectionId: 's1',
        type: 'numerical',
        chapterName: 'Matrices',
        difficulty: 'easy',
        questionHtml: '<p>Det of I</p>',
        correctAnswer: 1,
        solutionHtml: '<p>1</p>',
        videoUrl: 'https://youtu.be/def456',
      },
    ],
  };

  const validation = core.validateStudyHubTest(sample);
  assert.equal(validation.valid, true, `Expected valid test, got errors: ${validation.errors.join('; ')}`);

  const parsed = core.parseCbtTestJson(sample);
  assert.equal(parsed.config.perQuestionLimitSec, 150);
  assert.equal(parsed.questions[0].videoUrl, 'https://www.youtube.com/watch?v=KVdep1eSXy8&t=12s');
  assert.equal(parsed.questions[0].chapter, 'Integration');
  assert.equal(parsed.questions[0].difficulty, 'hard');
  assert.equal(parsed.questions[0].idealTimeSec, 180);
  assert.equal(parsed.questions[1].videoUrl, 'https://youtu.be/def456');
  assert.equal(parsed.questions[1].chapter, 'Matrices');
  assert.equal(parsed.questions[1].difficulty, 'easy');
  assert.equal(parsed.analytics.examType, 'JEE Main');
  assert.equal(parsed.analytics.percentileCurve.length, 2);

  // Reject invalid http:// youtubeUrl in validation
  const bad = JSON.parse(JSON.stringify(sample));
  bad.questions[0].youtubeUrl = 'http://insecure.example.com/v';
  assert.equal(core.validateStudyHubTest(bad).valid, false);
});

test('interpolateShiftPercentile linearly interpolates percentile & CRL rank and clamps safely', () => {
  const analytics = normalizeTestAnalytics({
    examType: 'JEE Main',
    shiftLabel: '2026 Jan 22 Shift 1',
    totalCandidates: 1200000,
    percentileCurve: [
      { score: 200, percentile: 99.0, crlRank: 12000 },
      { score: 100, percentile: 90.0, crlRank: 120000 },
      { score: 150, percentile: 95.0, crlRank: 60000 },
      { score: -999, percentile: 140, crlRank: 5 }, // invalid percentile, filtered out
    ],
  });
  assert.ok(analytics);
  assert.equal(analytics.percentileCurve?.length, 3);

  const mid = interpolateShiftPercentile(175, analytics);
  assert.ok(mid);
  assert.equal(mid.position, 'interpolated');
  assert.equal(mid.percentile, 97);
  assert.equal(mid.crlRank, 36000);
  assert.equal(mid.formattedPercentile, '97.00%ile');
  assert.equal(mid.formattedRank, '~36,000');

  const exact = interpolateShiftPercentile(150, analytics);
  assert.equal(exact?.position, 'exact');
  assert.equal(exact?.percentile, 95);

  const low = interpolateShiftPercentile(20, analytics);
  assert.equal(low?.position, 'below_min');
  assert.equal(low?.percentile, 90);
  assert.equal(low?.crlRank, 120000);

  const high = interpolateShiftPercentile(280, analytics);
  assert.equal(high?.position, 'above_max');
  assert.equal(high?.percentile, 99);
  assert.equal(high?.crlRank, 12000);

  assert.equal(interpolateShiftPercentile(150, null), null);
  assert.equal(interpolateShiftPercentile(150, { examType: 'JEE Main' }), null);
});

test('computeChapterDifficultyMatrix and computeTimeTrapDiagnostics obey strict conditional serving', () => {
  // Legacy questions without metadata or time traps return empty / null
  const legacyQs = [
    { id: '1', num: 1, status: 'correct', marks: 4, timeSpentSec: 60, marking: { correct: 4, incorrect: -1 } },
    { id: '2', num: 2, status: 'unattempted', marks: 0, timeSpentSec: 10, marking: { correct: 4, incorrect: -1 } },
  ];
  assert.equal(computeChapterDifficultyMatrix(legacyQs), null);
  assert.equal(computeTimeTrapDiagnostics(legacyQs, 120).length, 0);
  assert.equal(computeExtendedReportAnalytics(legacyQs, null, 4, 120).hasAny, false);

  // Rich questions with chapter, difficulty, idealTimeSec, and traps
  const richQs = [
    { id: '1', num: 1, status: 'wrong', marks: -1, timeSpentSec: 210, overtime: true, chapter: 'Integration', difficulty: 'hard', idealTimeSec: 120, marking: { correct: 4, incorrect: -1 } },
    { id: '2', num: 2, status: 'unattempted', marks: 0, timeSpentSec: 95, chapter: 'Integration', difficulty: 'medium', idealTimeSec: 120, marking: { correct: 4, incorrect: -1 } },
    { id: '3', num: 3, status: 'correct', marks: 4, timeSpentSec: 190, chapter: 'Matrices', difficulty: 'easy', idealTimeSec: 100, marking: { correct: 4, incorrect: -1 } },
    { id: '4', num: 4, status: 'correct', marks: 4, timeSpentSec: 40, chapter: 'Matrices', difficulty: 'easy', idealTimeSec: 100, marking: { correct: 4, incorrect: -1 } },
  ];

  const matrix = computeChapterDifficultyMatrix(richQs);
  assert.ok(matrix);
  assert.equal(matrix.hasChapters, true);
  assert.equal(matrix.hasDifficulty, true);
  assert.equal(matrix.chapters.length, 2);
  // Sorted lowest accuracy first -> Integration (0%) then Matrices (100%)
  assert.equal(matrix.chapters[0].chapter, 'Integration');
  assert.equal(matrix.chapters[0].accuracy, 0);
  assert.equal(matrix.chapters[0].hard, 1);
  assert.equal(matrix.chapters[0].medium, 1);
  assert.equal(matrix.chapters[1].chapter, 'Matrices');
  assert.equal(matrix.chapters[1].accuracy, 100);
  assert.equal(matrix.difficulties.map((d) => d.difficulty).join(','), 'easy,medium,hard');

  const traps = computeTimeTrapDiagnostics(richQs, 120);
  assert.equal(traps.length, 3);
  assert.equal(traps[0].kind, 'slow_wrong');
  assert.equal(traps[0].label, 'Q1');
  assert.equal(traps[0].wastedScore, -1);
  assert.equal(traps[1].kind, 'sunk_unattempted');
  assert.equal(traps[1].label, 'Q2');
  assert.equal(traps[2].kind, 'slow_correct');
  assert.equal(traps[2].label, 'Q3');

  const ext = computeExtendedReportAnalytics(richQs, null, 7, 120);
  assert.equal(ext.hasAny, true);
  assert.equal(ext.shiftRank, null);
});

test('Full-Mock NTA grading: isDropped bonus, multi-key MCQ/Numerical, and Answered & Marked for Review', () => {
  const rawTest = {
    schemaVersion: 'studyhub-cbt-v1',
    examMode: 'full-mock',
    title: 'JEE Main 2026 Full Mock',
    config: { defaultDurationMinutes: 180, strictTimer: true, showPerQuestionTimer: false, numericalTolerance: 0.01 },
    sections: [
      { id: 'phy', name: 'Physics' },
      { id: 'chem', name: 'Chemistry' },
    ],
    questions: [
      {
        id: 'p1', num: 1, sectionId: 'phy', type: 'mcq',
        questionHtml: 'Dropped Q', options: ['a', 'b', 'c', 'd'],
        isDropped: true, chapter: 'Kinematics', difficulty: 'easy', idealTimeSec: 90,
      },
      {
        id: 'p2', num: 2, sectionId: 'phy', type: 'mcq',
        questionHtml: 'Multi-key MCQ', options: ['1', '2', '3', '4'],
        acceptedOptionIndices: [1, 2], chapter: 'Electrostatics', difficulty: 'moderate', idealTimeSec: 120,
      },
      {
        id: 'p3', num: 3, sectionId: 'phy', type: 'numerical',
        questionHtml: 'Multi-key Num', acceptedAnswers: [5, 5.5],
        chapter: 'Optics', difficulty: 'tough', idealTimeSec: 150,
      },
      {
        id: 'c1', num: 4, sectionId: 'chem', type: 'mcq',
        questionHtml: 'Answered and marked', options: ['w', 'x', 'y', 'z'],
        correctOptionIndex: 0, chapter: 'Periodic Table', difficulty: 'easy', idealTimeSec: 60,
      },
      {
        id: 'c2', num: 5, sectionId: 'chem', type: 'mcq',
        questionHtml: 'Wrong switched', options: ['w', 'x', 'y', 'z'],
        correctOptionIndex: 1, chapter: 'Bonding', difficulty: 'easy', idealTimeSec: 60,
      },
    ],
  };

  const v = core.validateStudyHubTest(rawTest);
  assert.equal(v.valid, true, JSON.stringify(v.errors));

  const parsed = core.parseCbtTestJson(rawTest);
  assert.equal(parsed.examMode, 'full-mock');
  assert.equal(parsed.config.strictTimer, true);
  assert.equal(parsed.config.showPerQuestionTimer, false);
  assert.equal(isFullMockTest(parsed), true);

  const ev = core.evaluateCbtExam(parsed, {
    answers: { p2: 'C', p3: '5.505', c1: 'A', c2: 'A' },
    markedForReview: { c1: true },
    perQuestionTimeSec: { p1: 30, p2: 140, p3: 240, c1: 45, c2: 100 },
    visitCount: { p2: 2, c1: 3 },
    answeredAtElapsedSec: { p2: 1000, p3: 4200, c1: 7500, c2: 7800 },
    optionHistory: {
      c2: [{ answer: 'B', atSec: 7700 }, { answer: 'A', atSec: 7800 }],
    },
    elapsedSeconds: 8000,
    perQuestionLimitSec: 120,
  });

  // p1 dropped (+4), p2 multi-key C (+4), p3 multi-key 5.505 (+4), c1 marked+answered A (+4), c2 wrong (-1) = 15 / 20
  assert.equal(ev.score, 15);
  assert.equal(ev.maxScore, 20);
  assert.equal(ev.droppedCount, 1);
  assert.equal(ev.correct, 3);
  assert.equal(ev.wrong, 1);
  assert.equal(ev.negativeMarksLost, 1);
  // Accuracy excludes dropped bonus question: 3 / (3 + 1) = 75%
  assert.equal(ev.accuracy, 75);
  const c1Row = ev.questionBreakdown.find((q: any) => q.id === 'c1');
  assert.equal(c1Row.status, 'correct');
  assert.equal(c1Row.markedForReview, true);
  assert.equal(c1Row.visitCount, 3);
  const p1Row = ev.questionBreakdown.find((q: any) => q.id === 'p1');
  assert.equal(p1Row.status, 'dropped');
  assert.equal(p1Row.marks, 4);
  const c2Row = ev.questionBreakdown.find((q: any) => q.id === 'c2');
  assert.equal(c2Row.switchTag, 'R→W');

  const stored = sanitizeAttemptForStorage({
    attemptId: 'att-fm-1',
    testId: 'fm-1',
    attemptNumber: 1,
    timestamp: '2026-12-29T00:00:00.000Z',
    examMode: 'full-mock',
    isNonStandard: true,
    focusLossCount: 2,
    droppedCount: 1,
    negativeMarksLost: 1,
    score: ev.score,
    maxScore: ev.maxScore,
    accuracy: ev.accuracy,
    correct: ev.correct,
    wrong: ev.wrong,
    unattempted: ev.unattempted,
    timeSpentSeconds: 8000,
    questionBreakdown: ev.questionBreakdown,
    notes: '',
  });
  assert.equal(stored.examMode, 'full-mock');
  assert.equal(stored.isNonStandard, true);
  assert.equal(stored.focusLossCount, 2);
  assert.equal(stored.droppedCount, 1);
  assert.equal(stored.negativeMarksLost, 1);
  assert.equal(stored.questionBreakdown?.[0].status, 'dropped');
  assert.equal(stored.questionBreakdown?.[4].switchTag, 'R→W');
});

test('5-Section Forensic Analytics helpers compute scoreboard, cutoffs, matrix, stamina, switches, chapters, and markdown log', () => {
  const shiftMeta = {
    date: '2026-01-28',
    shift: 'Shift 1',
    difficultyTag: 'Tough Shift',
    percentileCurve: [
      [250, 99.9],
      [200, 99.0],
      [150, 95.0],
      [100, 88.0],
    ],
  };

  const sb = interpolateShiftMetaPercentile(175, 300, shiftMeta);
  assert.ok(sb);
  assert.equal(sb.candidateBase, DEFAULT_CANDIDATE_BASE);
  assert.equal(sb.percentile, 97);
  assert.equal(sb.crlRank, Math.max(1, Math.round(0.03 * DEFAULT_CANDIDATE_BASE)));
  assert.equal(sb.milestone.targetPercentile, 98);
  assert.ok(sb.milestone.marksNeeded > 0);
  assert.equal(sb.cutoffStatuses.find((c) => c.category === 'UR')?.passed, true);
  assert.equal(sb.cutoffStatuses.find((c) => c.category === 'UR')?.cutoffPercentile, 93.41);

  const legacySb = interpolateShiftMetaPercentile(150, 300, null, {
    percentileCurve: [{ score: 200, percentile: 98 }, { score: 100, percentile: 90 }],
  });
  assert.ok(legacySb);
  assert.equal(legacySb.percentile, 94);

  const forensicQs = [
    { id: '1', num: 1, section: 'Physics', type: 'mcq', status: 'correct', marks: 4, timeSpentSec: 60, idealTimeSec: 90, difficulty: 'easy', chapter: 'Kinematics', answeredAtElapsedSec: 1200, marking: { correct: 4, incorrect: -1 } },
    { id: '2', num: 2, section: 'Physics', type: 'numerical', status: 'wrong', marks: -1, timeSpentSec: 200, idealTimeSec: 120, difficulty: 'easy', chapter: 'Rotational', answeredAtElapsedSec: 4000, optionHistory: [{ answer: '4', atSec: 3900 }, { answer: '5', atSec: 4000 }], correctAnswer: '4', marking: { correct: 4, incorrect: -1 } },
    { id: '3', num: 3, section: 'Chemistry', type: 'mcq', status: 'unattempted', marks: 0, timeSpentSec: 95, idealTimeSec: 90, difficulty: 'easy', chapter: 'Rotational', marking: { correct: 4, incorrect: -1 } },
    { id: '4', num: 4, section: 'Mathematics', type: 'mcq', status: 'correct', marks: 4, timeSpentSec: 220, idealTimeSec: 120, difficulty: 'tough', chapter: 'Matrices', answeredAtElapsedSec: 8000, optionHistory: [{ answer: 'A', atSec: 7800 }, { answer: 'C', atSec: 8000 }], correctAnswer: 'C', marking: { correct: 4, incorrect: -1 } },
  ];

  const matrix = computeSubjectSectionMatrix(forensicQs);
  assert.equal(matrix[0].subject, 'Physics');
  assert.equal(matrix[0].subRows.length, 2);

  const quad = computeFourQuadrantForensics(forensicQs, 120);
  assert.equal(quad.fastCorrect, 1);
  assert.equal(quad.slowCorrect, 1);
  assert.equal(quad.slowWrong, 1);
  assert.equal(quad.unattemptedTimeBurnSec, 95);

  const stamina = computeHourlyStaminaSplit(forensicQs);
  assert.ok(stamina);
  assert.equal(stamina[0].attempts, 1);
  assert.equal(stamina[1].attempts, 1);
  assert.equal(stamina[2].attempts, 1);

  const sw = computeAnswerSwitchAudit(forensicQs);
  assert.equal(sw.rightToWrong, 1);
  assert.equal(sw.wrongToRight, 1);
  assert.equal(sw.netMarkImpact, 0);

  const dc = computeForensicDifficultyChapter(forensicQs);
  assert.ok(dc);
  assert.equal(dc.wrongEasyCount, 1);
  assert.equal(dc.unattemptedEasyCount, 1);
  assert.equal(dc.chapters[0].chapter, 'Rotational');

  const md = buildMistakeLogMarkdown({ title: 'Mock 1', score: 7, maxScore: 16, percentile: '97.00%ile' }, forensicQs, 120);
  assert.match(md, /Q2/);
  assert.match(md, /Q4/);
  assert.equal(md.includes('| Q1 |'), false);
});

test('getAvailableSubfoldersForUpload puts selected subject subfolders first and respects folderLabels', () => {
  const phyRes = ensureVirtualFolderPath([], 'Physics/Top Selective PYQs', 'sky');
  const mathRes = ensureVirtualFolderPath(phyRes.folders, 'Maths/Rank Booster', 'violet');
  const customRootRes = createVirtualFolder(mathRes.folders, 'Grand Revisions', null, 'amber');
  assert.ok(customRootRes.ok);
  const labels = {
    'subject:Physics': 'Physics Lab',
    'subject:Maths': 'Calculus & Algebra',
  };

  const phyOpts = getAvailableSubfoldersForUpload('Physics', customRootRes.folders, labels);
  assert.equal(phyOpts[0].isSameSubject, true);
  assert.equal(phyOpts[0].subFolderLabel, 'Top Selective PYQs');
  assert.equal(phyOpts[0].parentLabel, 'Physics Lab');
  assert.equal(phyOpts[0].value, 'Physics/Top Selective PYQs');

  assert.equal(phyOpts.some((o) => o.value === 'Physics' || o.value === 'Maths'), false);
  assert.equal(phyOpts.some((o) => o.isSameSubject === false && o.subFolderLabel === 'Rank Booster'), true);
  assert.equal(phyOpts.some((o) => o.isSameSubject === false && o.value === 'Grand Revisions'), true);
});

test('resolveUploadDestinationPreview handles defaults, renamed labels, case-insensitive matches, new subfolders, and upload kinds', () => {
  const seeded = ensureVirtualFolderPath([], 'Maths/Top Selective PYQs', 'violet');
  const labels = {
    'subject:Physical & Inorganic': 'Inorganic Vault',
    'subfolder:Physical & Inorganic:kpps-drills': 'Daily Drills',
    'subject:Maths': 'Mathematics Pro',
  };

  const kppPreview = resolveUploadDestinationPreview(
    {
      title: 'KPP-05 Salt Analysis',
      subject: 'Physical & Inorganic',
      uploadAs: 'mock-test',
      isCbt: true,
    },
    seeded.folders,
    labels,
  );
  assert.equal(kppPreview.isCustomFolder, false);
  assert.equal(kppPreview.defaultSubFolderId, 'kpps-drills');
  assert.equal(kppPreview.fullLabel, 'Inorganic Vault › Daily Drills');
  assert.equal(kppPreview.exists, true);
  assert.equal(kppPreview.willCreate, false);
  assert.equal(kppPreview.isAutoFromJson, false);

  const packPreview = resolveUploadDestinationPreview(
    {
      title: 'KPP-05 Salt Analysis',
      subject: 'Physical & Inorganic',
      uploadAs: 'study-pack',
      isCbt: true,
    },
    seeded.folders,
    labels,
  );
  assert.equal(packPreview.defaultSubFolderId, 'study-reader');
  assert.equal(packPreview.fullLabel, 'Inorganic Vault › Study Reader');

  const recallPreview = resolveUploadDestinationPreview(
    {
      title: 'Periodic Table Deck',
      subject: 'Physical & Inorganic',
      uploadAs: 'recall-deck',
      isRecallDeck: true,
    },
    seeded.folders,
    labels,
  );
  assert.equal(recallPreview.defaultSubFolderId, 'recall-decks');
  assert.equal(recallPreview.fullLabel, 'Inorganic Vault › Recall Decks');

  const existingJson = resolveUploadDestinationPreview(
    {
      title: 'Determinants PYQ',
      subject: 'Maths',
      uploadAs: 'mock-test',
      isCbt: true,
      folderPath: 'maths/top selective pyqs',
      folderAutoDetected: true,
    },
    seeded.folders,
    labels,
  );
  assert.equal(existingJson.isCustomFolder, true);
  assert.equal(existingJson.exists, true);
  assert.equal(existingJson.willCreate, false);
  assert.equal(existingJson.isAutoFromJson, true);
  assert.equal(existingJson.folderPath, 'Maths/Top Selective PYQs');
  assert.equal(existingJson.fullLabel, 'Mathematics Pro › Top Selective PYQs');
  assert.ok(existingJson.matchedFolderId);

  const newSub = resolveUploadDestinationPreview(
    {
      title: 'Rotational Tough Set',
      subject: 'Physics',
      uploadAs: 'mock-test',
      isCbt: true,
      folderPath: 'Physics/Evening Sprint',
      folderAutoDetected: false,
    },
    seeded.folders,
    labels,
  );
  assert.equal(newSub.isCustomFolder, true);
  assert.equal(newSub.exists, false);
  assert.equal(newSub.willCreate, true);
  assert.equal(newSub.isAutoFromJson, false);
  assert.equal(newSub.fullLabel, 'Physics › Evening Sprint');

  const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  assert.match(html, /id="wsFolderRenameBtn"/);
  assert.match(html, /id="uploadBatchDestBar"/);
  assert.match(html, /Rename \(Owner Mode\)/);
  assert.match(html, /function createAccessibleFolderCard\(/);
  assert.match(html, /folderLabels:\s*doc\.folderLabels/);
});

test('computeNegativeMarkClassifier splits wrong answers into wild guesses, execution slips, and ego traps', () => {
  const qs = [
    { id: 'q1', num: 1, section: 'Physics', status: 'wrong', marks: -1, timeSpentSec: 18, idealTimeSec: 120 },
    { id: 'q2', num: 2, section: 'Physics', status: 'wrong', marks: -1, timeSpentSec: 25, idealTimeSec: 120 },
    { id: 'q3', num: 3, section: 'Chemistry', status: 'wrong', marks: -1, timeSpentSec: 180, idealTimeSec: 120 },
    { id: 'q4', num: 4, section: 'Mathematics', status: 'wrong', marks: -1, timeSpentSec: 181, idealTimeSec: 120 },
    { id: 'q5', num: 5, section: 'Physics', status: 'correct', marks: 4, timeSpentSec: 90, idealTimeSec: 120 },
  ];
  const res = computeNegativeMarkClassifier(qs, 120);
  assert.equal(res.totalWrong, 4);
  assert.equal(res.totalNegativeMarksLost, 4);
  assert.equal(res.wildGuesses.count, 1);
  assert.equal(res.wildGuesses.questions[0].id, 'q1');
  assert.equal(res.executionSlips.count, 2);
  assert.deepEqual(res.executionSlips.questions.map((q) => q.id), ['q3', 'q2']);
  assert.equal(res.egoTraps.count, 1);
  assert.equal(res.egoTraps.questions[0].id, 'q4');
  assert.equal(res.byQuestionId.q1, 'wild_guess');
  assert.equal(res.byQuestionId.q2, 'execution_slip');
  assert.equal(res.byQuestionId.q4, 'ego_trap');
  assert.equal(computeNetNegatives(qs), -4);
});

test('computeWhatIfSimulation live-recalculates score, percentile, and CRL without double-counting wild guesses', () => {
  const shiftMeta = {
    date: '2026-01-22',
    shift: 'Shift 1',
    candidateBase: 1_500_000,
    percentileCurve: [
      [200, 99.0],
      [150, 96.0],
      [100, 90.0],
    ] as Array<[number, number]>,
  };
  const qs = [
    { id: 'w1', num: 1, section: 'Physics', difficulty: 'easy', status: 'wrong', marks: -1, timeSpentSec: 15, idealTimeSec: 120 },
    { id: 's1', num: 2, section: 'Chemistry', difficulty: 'easy', status: 'wrong', marks: -1, timeSpentSec: 95, idealTimeSec: 120 },
    { id: 'u1', num: 3, section: 'Physics', difficulty: 'easy', status: 'unattempted', marks: 0, timeSpentSec: 0, idealTimeSec: 120 },
    { id: 'u2', num: 4, section: 'Mathematics', difficulty: 'hard', status: 'unattempted', marks: 0, timeSpentSec: 150, idealTimeSec: 120 },
  ];
  const sim = computeWhatIfSimulation({
    baseScore: 150,
    maxScore: 300,
    questions: qs,
    defaultLimitSec: 120,
    toggles: { fixSillyPct: 100, dropWildGuesses: true, captureUnattemptedEasyPct: 100 },
    shiftMeta,
  });

  assert.equal(sim.wildGuessEligibleCount, 1);
  assert.equal(sim.wildGuessRecoveredMarks, 1);
  assert.equal(sim.sillyEligibleCount, 1);
  assert.equal(sim.sillyRecoveredMarks, 5);
  assert.equal(sim.unattemptedEasyEligibleCount, 1);
  assert.equal(sim.unattemptedEasyRecoveredMarks, 4);
  assert.equal(sim.scoreDelta, 10);
  assert.equal(sim.projectedScore, 160);
  assert.ok(sim.baseScoreboard && sim.projectedScoreboard);
  assert.ok((sim.percentileDelta || 0) > 0);
  assert.ok((sim.crlRanksRecovered || 0) > 0);
  assert.match(sim.deltaSummary, /\+10 marks/);
  assert.match(sim.deltaSummary, /CRL ranks recovered/);

  const rec = computeRecoverableMarks(qs);
  assert.equal(rec.hasDifficultyData, true);
  assert.equal(rec.wrongEasyModCount, 2);
  assert.equal(rec.unattemptedEasyCount, 1);
  assert.equal(rec.total, 14);
});

test('computeQuestionSelectionIQ rewards easy-first capture and penalizes tough time traps', () => {
  const disciplined = [
    { id: 'd1', num: 1, section: 'Physics', difficulty: 'easy', status: 'correct', marks: 4, timeSpentSec: 60, idealTimeSec: 120, firstVisitAtSec: 10 },
    { id: 'd2', num: 2, section: 'Chemistry', difficulty: 'easy', status: 'correct', marks: 4, timeSpentSec: 50, idealTimeSec: 90, firstVisitAtSec: 80 },
    { id: 'd3', num: 3, section: 'Physics', difficulty: 'medium', status: 'correct', marks: 4, timeSpentSec: 110, idealTimeSec: 120, firstVisitAtSec: 150 },
    { id: 'd4', num: 4, section: 'Mathematics', difficulty: 'hard', status: 'unattempted', marks: 0, timeSpentSec: 30, idealTimeSec: 180, firstVisitAtSec: 900 },
  ];
  const poorTriage = [
    { id: 'p1', num: 1, section: 'Physics', difficulty: 'easy', status: 'unattempted', marks: 0, timeSpentSec: 0, idealTimeSec: 120, firstVisitAtSec: 900 },
    { id: 'p2', num: 2, section: 'Chemistry', difficulty: 'easy', status: 'wrong', marks: -1, timeSpentSec: 20, idealTimeSec: 90, firstVisitAtSec: 800 },
    { id: 'p3', num: 3, section: 'Mathematics', difficulty: 'hard', status: 'wrong', marks: -1, timeSpentSec: 400, idealTimeSec: 180, firstVisitAtSec: 10 },
    { id: 'p4', num: 4, section: 'Physics', difficulty: 'hard', status: 'unattempted', marks: 0, timeSpentSec: 360, idealTimeSec: 180, firstVisitAtSec: 420 },
  ];
  const goodIQ = computeQuestionSelectionIQ(disciplined, 120);
  const badIQ = computeQuestionSelectionIQ(poorTriage, 120);
  assert.equal(goodIQ.hasDifficultyData, true);
  assert.ok(goodIQ.score > badIQ.score + 30, `expected good IQ (${goodIQ.score}) >> bad IQ (${badIQ.score})`);
  assert.ok(goodIQ.score >= 80);
  assert.ok(badIQ.score <= 50);

  const legacyIQ = computeQuestionSelectionIQ([
    { id: 'l1', num: 1, section: 'Physics', status: 'correct', marks: 4, timeSpentSec: 60 },
  ], 120);
  assert.equal(legacyIQ.hasDifficultyData, false);
  assert.ok(legacyIQ.score >= 0 && legacyIQ.score <= 100);
});

test('computeTiltDominoStreaks ignores short runs and detects 3+ consecutive wrongs chronologically', () => {
  const qs = [
    { id: 'q1', num: 1, section: 'Physics', status: 'wrong', marks: -1, timeSpentSec: 60, answeredAtElapsedSec: 100 },
    { id: 'q2', num: 2, section: 'Physics', status: 'wrong', marks: -1, timeSpentSec: 60, answeredAtElapsedSec: 200 },
    { id: 'q3', num: 3, section: 'Physics', status: 'correct', marks: 4, timeSpentSec: 60, answeredAtElapsedSec: 300 },
    { id: 'q6', num: 6, section: 'Maths', status: 'wrong', marks: -1, timeSpentSec: 70, answeredAtElapsedSec: 520 },
    { id: 'q4', num: 4, section: 'Chemistry', status: 'wrong', marks: -1, timeSpentSec: 50, answeredAtElapsedSec: 400 },
    { id: 'q5', num: 5, section: 'Chemistry', status: 'wrong', marks: -1, timeSpentSec: 55, answeredAtElapsedSec: 460 },
    { id: 'q7', num: 7, section: 'Maths', status: 'correct', marks: 4, timeSpentSec: 90, answeredAtElapsedSec: 700 },
  ];
  const tilt = computeTiltDominoStreaks(qs);
  assert.equal(tilt.hasTimestamps, true);
  assert.equal(tilt.streaks.length, 1);
  assert.equal(tilt.streaks[0].length, 3);
  assert.equal(tilt.streaks[0].marksLost, 3);
  assert.equal(tilt.streaks[0].swingLost, 15);
  assert.deepEqual(tilt.streaks[0].questions.map((q) => q.id), ['q4', 'q5', 'q6']);
  assert.deepEqual(tilt.tiltQuestionIds, ['q4', 'q5', 'q6']);
});

test('heatmap, chapter/subtopic action buckets, strategy replay, timeline strip, and prescription work cleanly', () => {
  const qs = [
    { id: 'a1', num: 1, section: 'Physics', chapter: 'Electrostatics', subtopic: 'Gauss Law', difficulty: 'easy', status: 'correct', marks: 4, timeSpentSec: 60, idealTimeSec: 120, visitCount: 1, firstVisitAtSec: 0, answeredAtElapsedSec: 60 },
    { id: 'a2', num: 2, section: 'Physics', chapter: 'Electrostatics', subtopic: 'Dipole Torque', difficulty: 'medium', status: 'wrong', marks: -1, timeSpentSec: 210, idealTimeSec: 120, visitCount: 2, firstVisitAtSec: 100, answeredAtElapsedSec: 620 },
    { id: 'a3', num: 3, section: 'Chemistry', chapter: 'Thermo', subtopic: 'Enthalpy', difficulty: 'easy', status: 'unattempted', marks: 0, timeSpentSec: 0, idealTimeSec: 90, visitCount: 2, firstVisitAtSec: 250 },
    { id: 'a4', num: 4, section: 'Mathematics', chapter: 'Vectors', difficulty: 'hard', status: 'wrong', marks: -1, timeSpentSec: 280, idealTimeSec: 150, visitCount: 1, firstVisitAtSec: 400, answeredAtElapsedSec: 900 },
  ];

  const hm = computeSubjectDifficultyHeatmap(qs);
  assert.equal(hm.hasAny, true);
  assert.equal(hm.rows.find((r) => r.subject === 'Physics')?.cells.easy.correct, 1);

  const buckets = computeChapterActionBuckets(qs, 120);
  assert.equal(buckets.hasChapters, true);
  assert.equal(buckets.hasSubtopics, true);
  const electro = buckets.allChapters.find((c) => c.chapter === 'Electrostatics');
  assert.ok(electro && electro.hasSubtopics && electro.subtopics.length === 2);
  assert.ok(buckets.unclaimedGold.some((c) => c.chapter === 'Thermo'));
  assert.ok(buckets.bleeders.some((c) => c.chapter === 'Vectors'));

  const replay = computeRoundStrategyReplay(qs);
  assert.equal(replay.hasVisitData, true);
  assert.equal(replay.revisitedCount, 2);
  assert.equal(replay.strategyType, 'Two-Round Sweep');

  const tl = computeAttemptTimelineStrip(qs, 1800, 120);
  assert.equal(tl.hasTimelineData, true);
  assert.ok(tl.blocks.length >= 2);
  assert.equal(tl.wrongMarkers.length, 2);
  assert.equal(tl.topSunkCost[0].id, 'a4');

  const moves = computePostMockPrescription(qs, 120);
  assert.equal(moves.length, 3);
  assert.equal(moves[0].id, 'fastest_15');
  assert.equal(moves[1].id, 'bleed_cause');
  assert.equal(moves[2].id, 'bleeder_topic');
});

test('parseCbtTestJson preserves optional subtopic and trapNote, and sanitizeAttemptForStorage preserves firstVisitAtSec', () => {
  const core = loadStudyHubCore();
  const parsed = core.parseCbtTestJson({
    schemaVersion: 'studyhub-cbt-v1',
    title: 'Telemetry & Recall Check',
    sections: [{ id: 'sec-p', name: 'Physics' }],
    questions: [
      {
        id: 'p1',
        num: 1,
        sectionId: 'sec-p',
        type: 'mcq',
        chapter: 'Kinematics',
        subtopic: 'Relative Velocity',
        trapNote: 'Watch sign of wind velocity relative to ground.',
        questionHtml: '<p>Test question</p>',
        options: ['A1', 'B1', 'C1', 'D1'],
        correctOptionIndex: 1,
        solutionHtml: '<p>Sol</p>',
      },
    ],
  });
  assert.equal(parsed.questions[0].subtopic, 'Relative Velocity');
  assert.equal(parsed.questions[0].trapNote, 'Watch sign of wind velocity relative to ground.');

  const sanitized = sanitizeAttemptForStorage({
    attemptId: 'att-1',
    testId: 't-1',
    attemptNumber: 1,
    timestamp: '2026-01-01T00:00:00.000Z',
    score: 4,
    maxScore: 4,
    accuracy: 100,
    correct: 1,
    wrong: 0,
    unattempted: 0,
    timeSpentSeconds: 90,
    notes: '',
    questionBreakdown: [
      {
        id: 'p1',
        num: 1,
        label: 'Q1',
        status: 'correct',
        userAnswer: 'B',
        correctAnswer: 'B',
        timeSpentSec: 90,
        visitCount: 2,
        firstVisitAtSec: 12.7,
        answeredAtElapsedSec: 88,
      },
    ],
  });
  assert.equal(sanitized.questionBreakdown?.[0]?.firstVisitAtSec, 13);
});

test('mistake-vault spaced repetition advances 1 -> 3 -> 7 -> 15 -> mastered and resets to 1 on miss', () => {
  const baseNow = '2026-01-10T10:00:00.000Z';
  const rec = buildMistakeSnapshotFromQuestion({
    testId: 'mock-1',
    testTitle: 'Full Mock 1',
    attemptId: 'att-1',
    question: {
      id: 'q1',
      num: 1,
      section: 'Physics',
      chapter: 'Electrostatics',
      subtopic: 'Gauss Law',
      questionHtml: '<p>Find flux</p>',
      options: [
        { id: 'a', label: 'A', html: '0' },
        { id: 'b', label: 'B', html: 'q/ε0' },
        { id: 'c', label: 'C', html: 'q/2ε0' },
        { id: 'd', label: 'D', html: '2q/ε0' },
      ],
      type: 'mcq',
      correctOptionIndex: 1,
      correctAnswer: 'B',
      userAnswer: 'A',
      solutionHtml: '<p>Use Gauss law</p>',
    },
    mistakeTag: 'formula_forgot',
    personalRule: 'Check enclosed charge only.',
    nowIso: baseNow,
  });

  assert.equal(rec.intervalDays, 1);
  assert.equal(rec.status, 'open');

  // Day 1 -> 3
  const step1 = advanceMistakeSchedule(rec, true, '2026-01-11T10:00:00.000Z');
  assert.equal(step1.intervalDays, 3);
  assert.equal(step1.status, 'open');
  assert.equal(step1.nextDueAt, '2026-01-14T10:00:00.000Z');

  // Day 3 -> 7
  const step2 = advanceMistakeSchedule(step1, true, '2026-01-14T10:00:00.000Z');
  assert.equal(step2.intervalDays, 7);
  assert.equal(step2.status, 'open');

  // Miss resets to Day 1
  const missed = advanceMistakeSchedule(step2, false, '2026-01-21T10:00:00.000Z');
  assert.equal(missed.intervalDays, 1);
  assert.equal(missed.status, 'open');
  assert.equal(missed.nextDueAt, '2026-01-22T10:00:00.000Z');

  // Progress from 1 -> 3 -> 7 -> 15 -> mastered
  const r3 = advanceMistakeSchedule(missed, true, '2026-01-22T10:00:00.000Z');
  const r7 = advanceMistakeSchedule(r3, true, '2026-01-25T10:00:00.000Z');
  const r15 = advanceMistakeSchedule(r7, true, '2026-02-01T10:00:00.000Z');
  assert.equal(r15.intervalDays, 15);
  assert.equal(r15.status, 'open');
  const mastered = advanceMistakeSchedule(r15, true, '2026-02-16T10:00:00.000Z');
  assert.equal(mastered.intervalDays, 15);
  assert.equal(mastered.status, 'mastered');

  // Due list + minutes estimate
  const due = getDueMistakes([rec, mastered], Date.parse('2026-01-12T00:00:00.000Z'));
  assert.equal(due.length, 1);
  assert.equal(due[0].id, rec.id);
  assert.ok(estimateMistakeReTestMinutes(due.length) >= 2);
});

test('mistake-vault compiles Rulebook, ranks Top 5 Pre-Flight rules, and builds Recall Deck', () => {
  const mk = (id: string, subject: string, tag: 'formula_forgot' | 'concept_gap' | 'calc_silly', rule: string, updatedAt: string, inRecallDeck = false) => ({
    ...buildMistakeSnapshotFromQuestion({
      testId: 'm1',
      testTitle: 'Mock 1',
      question: {
        id,
        num: 1,
        section: subject,
        chapter: 'Kinematics',
        questionHtml: `<p>Question ${id}</p>`,
        options: [
          { id: 'a', label: 'A', html: 'A' },
          { id: 'b', label: 'B', html: 'B' },
        ],
        type: 'mcq',
        correctOptionIndex: 0,
        correctAnswer: 'A',
        solutionHtml: `<p>Solution ${id}</p>`,
      },
      mistakeTag: tag,
      personalRule: rule,
      nowIso: updatedAt,
    }),
    inRecallDeck,
  });

  const recs = [
    mk('1', 'Physics', 'calc_silly', 'Check units first', '2026-01-01T00:00:00.000Z'),
    mk('2', 'Physics', 'calc_silly', 'Check units first', '2026-01-02T00:00:00.000Z'),
    mk('3', 'Physics', 'formula_forgot', 'Verify sign convention', '2026-01-03T00:00:00.000Z', true),
    mk('4', 'Chemistry', 'concept_gap', 'Balance redox in acidic medium', '2026-01-04T00:00:00.000Z', true),
    mk('5', 'Maths', 'calc_silly', 'Check domain restrictions', '2026-01-05T00:00:00.000Z'),
    mk('6', 'Maths', 'calc_silly', 'Test boundary case', '2026-01-06T00:00:00.000Z'),
    mk('7', 'Chemistry', 'calc_silly', 'Re-read STP temperature', '2026-01-07T00:00:00.000Z'),
  ];

  const book = compilePersonalRulebook(recs);
  assert.equal(book.length, 3);
  const top5 = getTopPreFlightRules(recs, 5);
  assert.equal(top5.length, 5);
  assert.equal(top5[0].rule, 'Check units first');
  assert.equal(top5[0].frequency, 2);

  const deck = buildMistakeRecallDeck(recs);
  assert.equal(deck.id, MISTAKE_RECALL_DECK_ID);
  assert.equal(deck.cards.length, 2);
  assert.ok(deck.cards.every((c) => c.prompt && c.answerHtml));
});

test('mistake-vault backup payload and cloud sync merge resolve latest updatedAt', () => {
  const older = buildMistakeSnapshotFromQuestion({
    testId: 'm1',
    testTitle: 'Mock 1',
    question: { id: 'q1', num: 1, section: 'Physics', chapter: 'Optics', questionHtml: '<p>Q1</p>', solutionHtml: '<p>S1</p>' },
    mistakeTag: 'calc_silly',
    personalRule: 'Old rule',
    nowIso: '2026-01-01T00:00:00.000Z',
  });
  const newer = {
    ...older,
    mistakeTag: 'concept_gap' as const,
    personalRule: 'New refined rule',
    updatedAt: '2026-01-05T00:00:00.000Z',
    inRecallDeck: true,
  };

  const mergedSync = mergeMistakeVaultForSync([older], [newer]);
  assert.equal(mergedSync.merged.length, 1);
  assert.equal(mergedSync.merged[0].personalRule, 'New refined rule');
  assert.equal(mergedSync.merged[0].inRecallDeck, true);
  assert.equal(mergedSync.toWriteLocal.length, 1);
  assert.equal(mergedSync.toPushCloud.length, 0);

  const payload = buildFullBackupPayload({}, {}, [], {}, [], {}, [newer]);
  assert.equal(payload.mistakeVault?.length, 1);
  const restored = mergeFullBackupPayload({}, {}, [], payload as unknown as Record<string, unknown>, {}, [], {}, [older]);
  assert.equal(restored.mistakeVault.length, 1);
  assert.equal(restored.mistakeVault[0].personalRule, 'New refined rule');
});

test('cross-mock intelligence computes recurring bleeders and unlocks best subject order at 3 mocks', () => {
  const mkMock = (id: string, ts: string, score: number, order: [string, string, string]) => ({
    attemptId: `att-${id}`,
    testId: `mock-${id}`,
    attemptNumber: 1,
    timestamp: ts,
    score,
    maxScore: 300,
    accuracy: 75,
    correct: 40,
    wrong: 10,
    unattempted: 25,
    timeSpentSeconds: 10800,
    notes: '',
    questionBreakdown: [
      { id: 'q1', num: 1, label: 'Q1', section: order[0], status: 'wrong' as const, marks: -1, timeSpentSec: 90, firstVisitAtSec: 10, answeredAtElapsedSec: 120 },
      { id: 'q2', num: 2, label: 'Q2', section: order[1], status: 'wrong' as const, marks: -1, timeSpentSec: 90, firstVisitAtSec: 4000, answeredAtElapsedSec: 4100 },
      { id: 'q3', num: 3, label: 'Q3', section: order[2], status: 'correct' as const, marks: 4, timeSpentSec: 90, firstVisitAtSec: 8000, answeredAtElapsedSec: 8100 },
    ],
  });

  const m1 = mkMock('1', '2026-01-01T10:00:00.000Z', 140, ['Chemistry', 'Physics', 'Mathematics']);
  const m2 = mkMock('2', '2026-01-08T10:00:00.000Z', 160, ['Chemistry', 'Physics', 'Mathematics']);
  const m3 = mkMock('3', '2026-01-15T10:00:00.000Z', 180, ['Physics', 'Chemistry', 'Mathematics']);

  const meta = {
    'mock-1': { testId: 'mock-1', title: 'Mock 1', chapterByQId: { q1: 'Electrostatics', q2: 'Thermo' } },
    'mock-2': { testId: 'mock-2', title: 'Mock 2', chapterByQId: { q1: 'Electrostatics', q2: 'Optics' } },
    'mock-3': { testId: 'mock-3', title: 'Mock 3', chapterByQId: { q1: 'Electrostatics', q2: 'Thermo' } },
  };

  // With only 2 mocks, subject order must remain locked
  const two = computeCrossMockIntelligence([m1, m2], meta, []);
  assert.equal(two.mockCount, 2);
  assert.equal(two.subjectOrders.length, 0);
  assert.equal(two.bestSubjectOrder, null);

  // With 3 mocks, subject order unlocks and recurring bleeder flags Electrostatics (3 losses)
  const three = computeCrossMockIntelligence([m1, m2, m3], meta, []);
  assert.equal(three.mockCount, 3);
  assert.ok(three.subjectOrders.length >= 2);
  assert.equal(three.bestSubjectOrder?.sequence, 'Phy → Chem → Maths');

  const radar = computeRecurringBleederRadar([m1, m2, m3], [], meta, 3);
  assert.ok(radar.some((r) => r.kind === 'chapter' && r.label === 'Electrostatics' && r.losses === 3));
});

test('isFullMockTest routes Full Mocks to forensic report and chapter drills / KPPs to simple practice report', () => {
  // Full Mock indicators -> true
  assert.equal(isFullMockTest({ examMode: 'full-mock', subject: 'Physics' }), true);
  assert.equal(isFullMockTest({ examMode: 'FULL-MOCK' }), true);
  assert.equal(isFullMockTest({ shiftMeta: { date: '21 Jan 2026', shift: 'Shift 1', percentileCurve: [[150, 96]] } }), true);
  assert.equal(isFullMockTest({ subject: 'Full Mock' }), true);
  assert.equal(isFullMockTest({ subject: 'full mock' }), true);
  assert.equal(isFullMockTest({ config: { strictTimer: true } }), true);

  // Practice tests, KPPs, chapter drills -> false
  assert.equal(isFullMockTest({ subject: 'Physics' }), false);
  assert.equal(isFullMockTest({ subject: 'Mathematics', examMode: true }), false);
  assert.equal(isFullMockTest({ subject: 'Organic Chemistry', config: { strictTimer: false } }), false);
  assert.equal(isFullMockTest({ subject: 'Physical & Inorganic' }), false);
  assert.equal(isFullMockTest(null), false);
  assert.equal(isFullMockTest(undefined), false);
});

test('onboarding banner shows for first-time users and permanently hides after finishing final step or clicking × / Skip', () => {
  const store = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
  };

  assert.equal(TOUR_VERSION, 'v1');
  assert.equal(TOUR_STORAGE_KEY, 'studyhub_tour_seen');
  assert.equal(TOUR_SLIDE_COUNT, 9);
  assert.equal(hasSeenOnboardingTour(mockStorage), false);

  // First-time user on Home root sees the soft banner
  assert.equal(
    shouldShowOnboardingBanner({
      tourSeenVersion: mockStorage.getItem(TOUR_STORAGE_KEY),
      activeTab: 'tests',
      inFolder: false,
      focusSurface: 'home',
      loading: false,
      hasLoadError: false,
    }),
    true,
  );

  // Focus-Safe Rule: never show inside Live Exam, Study Reader, Recall Focus, or Debrief
  for (const surface of ['full-mock', 'chapter-test', 'study-reader', 'recall-focus', 'debrief', 'mistake-retest']) {
    assert.equal(isFocusSafeForOnboarding(surface), false);
    assert.equal(
      shouldShowOnboardingBanner({
        tourSeenVersion: null,
        activeTab: 'tests',
        inFolder: false,
        focusSurface: surface,
      }),
      false,
    );
  }

  // Never show inside subfolders or other tabs
  assert.equal(
    shouldShowOnboardingBanner({
      tourSeenVersion: null,
      activeTab: 'tests',
      inFolder: true,
      focusSurface: 'home',
    }),
    false,
  );
  assert.equal(
    shouldShowOnboardingBanner({
      tourSeenVersion: null,
      activeTab: 'starred',
      inFolder: false,
      focusSurface: 'home',
    }),
    false,
  );

  // Finishing Slide 6 permanently hides banner and persists "v1"
  const initial: TourSessionState = {
    isOpen: false,
    slideIndex: 0,
    bannerVisible: true,
    tourSeenVersion: null,
  };
  const opened = openTourFromBanner(initial);
  assert.equal(opened.isOpen, true);
  assert.equal(opened.slideIndex, 0);

  const completed = closeOnboardingTour({ ...opened, slideIndex: 8 }, 'complete');
  assert.equal(completed.isOpen, false);
  assert.equal(completed.bannerVisible, false);
  assert.equal(completed.tourSeenVersion, 'v1');
  markOnboardingTourSeen(mockStorage, completed.tourSeenVersion);
  assert.equal(mockStorage.getItem(TOUR_STORAGE_KEY), 'v1');
  assert.equal(hasSeenOnboardingTour(mockStorage), true);
  assert.equal(
    shouldShowOnboardingBanner({
      tourSeenVersion: mockStorage.getItem(TOUR_STORAGE_KEY),
      activeTab: 'tests',
      inFolder: false,
      focusSurface: 'home',
    }),
    false,
  );

  // Clicking × on banner permanently hides it
  const dismissed = dismissOnboardingBanner(initial);
  assert.equal(dismissed.isOpen, false);
  assert.equal(dismissed.bannerVisible, false);
  assert.equal(dismissed.tourSeenVersion, 'v1');

  // Clicking Skip inside the tour permanently hides it
  const skipped = closeOnboardingTour(opened, 'skip');
  assert.equal(skipped.isOpen, false);
  assert.equal(skipped.bannerVisible, false);
  assert.equal(skipped.tourSeenVersion, 'v1');
});

test('replaying visual guide via navbar ? works without re-enabling the Home banner', () => {
  const seenState: TourSessionState = {
    isOpen: false,
    slideIndex: 0,
    bannerVisible: false,
    tourSeenVersion: 'v1',
  };

  // Replay opens at Slide 1 and keeps banner hidden
  const replayed = replayTourFromNavbar(seenState, 'home');
  assert.equal(replayed.isOpen, true);
  assert.equal(replayed.slideIndex, 0);
  assert.equal(replayed.bannerVisible, false);
  assert.equal(replayed.tourSeenVersion, 'v1');

  // Closing via Escape or Skip keeps banner permanently hidden
  const closedEsc = closeOnboardingTour(replayed, 'escape');
  assert.equal(closedEsc.isOpen, false);
  assert.equal(closedEsc.bannerVisible, false);
  assert.equal(closedEsc.tourSeenVersion, 'v1');

  // Blocked inside Focus Mode (Study Reader / Live Exam / Recall Focus)
  const blocked = replayTourFromNavbar(seenState, 'study-reader');
  assert.equal(blocked.isOpen, false);
  assert.equal(blocked.bannerVisible, false);

  // Cloud mirroring decisions match local vs Firestore preference
  assert.equal(shouldMirrorOnboardingToCloud('v1', null), 'push');
  assert.equal(shouldMirrorOnboardingToCloud(null, 'v1'), 'pull');
  assert.equal(shouldMirrorOnboardingToCloud('v1', 'v1'), 'none');
  assert.equal(shouldMirrorOnboardingToCloud(null, null), 'none');

  const payload = buildOnboardingPreferencePayload('v1', '2026-12-30T00:00:00.000Z');
  assert.deepEqual(normalizeOnboardingPreference({ ...payload }), payload);
  assert.equal(normalizeOnboardingPreference({ tourSeenVersion: '' }), null);
});

test('pro 9-step Hinglish visual guide maps phases cleanly, clamps 0..8, and uses existing screenshots', () => {
  assert.equal(TOUR_SLIDE_COUNT, 9);
  assert.equal(GUIDE_PHASES.length, 3);
  assert.equal(clampTourSlideIndex(-3), 0);
  assert.equal(clampTourSlideIndex(0), 0);
  assert.equal(clampTourSlideIndex(4), 4);
  assert.equal(clampTourSlideIndex(8), 8);
  assert.equal(clampTourSlideIndex(99), 8);

  assert.equal(getGuidePhaseForStep(0).id, 'start');
  assert.equal(getGuidePhaseForStep(2).id, 'start');
  assert.equal(getGuidePhaseForStep(3).id, 'results');
  assert.equal(getGuidePhaseForStep(6).id, 'results');
  assert.equal(getGuidePhaseForStep(7).id, 'revision');
  assert.equal(getGuidePhaseForStep(8).id, 'revision');

  // Verify every referenced screenshot in OnboardingTour.tsx exists in public/
  const tourPath = path.resolve(process.cwd(), 'src/components/OnboardingTour.tsx');
  const tourSource = fs.readFileSync(tourPath, 'utf8');
  assert.equal(/smart\s+mentor/i.test(tourSource), false, 'OnboardingTour must not mention Smart Mentor');

  const shotMatches = [...tourSource.matchAll(/src:\s*'(\/assets\/guide\/[^']+)'/g)].map((m) => m[1]);
  assert.ok(shotMatches.length >= 13, `expected >=13 guide screenshots, got ${shotMatches.length}`);
  for (const shotUrl of shotMatches) {
    const filePath = path.resolve(process.cwd(), 'public', shotUrl.replace(/^\//, ''));
    assert.equal(fs.existsSync(filePath), true, `missing guide screenshot: ${shotUrl}`);
  }
});

test('progressTracker computes daily KPIs, uniqueSolved, manifest fallback, Chemistry sub-rows, and Full Mock splitting', () => {
  const now = new Date(2026, 11, 31, 14, 30, 0); // Dec 31, 2026 local
  const todayIso = new Date(2026, 11, 31, 9, 15, 0).toISOString();
  const threeDaysAgoIso = new Date(2026, 11, 28, 18, 0, 0).toISOString();
  const fortyDaysAgoIso = new Date(2026, 10, 21, 10, 0, 0).toISOString();

  const manifest = [
    { id: 'org-01', subject: 'Organic', title: 'Hydrocarbons Drill' },
    { id: 'pi-01', subject: 'Physical & Inorganic', title: 'Equilibrium Test' },
    { id: 'fm-legacy', subject: 'Full Mock', title: 'Old Full Mock' },
    { id: 'fm-new', subject: 'Full Mock', title: '2026 Shift 2 Mock' },
  ];

  const attempts: Record<string, AttemptRecord[]> = {
    'org-01': [
      {
        attemptId: 'a1',
        testId: 'org-01',
        attemptNumber: 1,
        timestamp: todayIso,
        score: 7,
        maxScore: 12,
        correct: 2,
        wrong: 1,
        unattempted: 0,
        accuracy: 66.7,
        timeSpentSeconds: 300,
        notes: '',
        questionBreakdown: [
          { id: 'q1', num: 1, label: 'Q1', status: 'correct', userAnswer: 'A', correctAnswer: 'A', timeSpentSec: 90 },
          { id: 'q2', num: 2, label: 'Q2', status: 'correct', userAnswer: 'B', correctAnswer: 'B', timeSpentSec: 110 },
          { id: 'q3', num: 3, label: 'Q3', status: 'wrong', userAnswer: 'C', correctAnswer: 'D', timeSpentSec: 100 },
        ],
      },
      // Re-attempt same questions to verify uniqueSolved dedup
      {
        attemptId: 'a2',
        testId: 'org-01',
        attemptNumber: 2,
        timestamp: todayIso,
        score: 12,
        maxScore: 12,
        correct: 3,
        wrong: 0,
        unattempted: 0,
        accuracy: 100,
        timeSpentSeconds: 240,
        notes: '',
        questionBreakdown: [
          { id: 'q1', num: 1, label: 'Q1', status: 'correct', userAnswer: 'A', correctAnswer: 'A', timeSpentSec: 80 },
          { id: 'q2', num: 2, label: 'Q2', status: 'correct', userAnswer: 'B', correctAnswer: 'B', timeSpentSec: 80 },
          { id: 'q3', num: 3, label: 'Q3', status: 'correct', userAnswer: 'D', correctAnswer: 'D', timeSpentSec: 80 },
        ],
      },
    ],
    'pi-01': [
      {
        attemptId: 'a3',
        testId: 'pi-01',
        attemptNumber: 1,
        timestamp: threeDaysAgoIso,
        score: 3,
        maxScore: 8,
        correct: 1,
        wrong: 1,
        unattempted: 1,
        accuracy: 50,
        timeSpentSeconds: 180,
        notes: '',
      },
    ],
    'fm-new': [
      {
        attemptId: 'a4',
        testId: 'fm-new',
        attemptNumber: 1,
        timestamp: todayIso,
        score: 11,
        maxScore: 16,
        correct: 3,
        wrong: 1,
        unattempted: 1,
        accuracy: 75,
        timeSpentSeconds: 600,
        notes: '',
        examMode: 'full-mock',
        questionBreakdown: [
          { id: 'm1', num: 1, label: 'Q1', subject: 'Mathematics', status: 'correct', userAnswer: '1', correctAnswer: '1', marks: 4, timeSpentSec: 150 },
          { id: 'p1', num: 2, label: 'Q2', subject: 'Physics', status: 'correct', userAnswer: 'A', correctAnswer: 'A', marks: 4, timeSpentSec: 120 },
          { id: 'p2', num: 3, label: 'Q3', subject: 'Physics', status: 'wrong', userAnswer: 'B', correctAnswer: 'C', marks: -1, timeSpentSec: 180 },
          { id: 'c1', num: 4, label: 'Q4', subject: 'Chemistry', status: 'correct', userAnswer: 'D', correctAnswer: 'D', marks: 4, timeSpentSec: 100 },
          { id: 'c2', num: 5, label: 'Q5', subject: 'Chemistry', status: 'unattempted', userAnswer: '', correctAnswer: 'A', marks: 0, timeSpentSec: 50 },
        ],
      },
    ],
    'fm-legacy': [
      {
        attemptId: 'a5',
        testId: 'fm-legacy',
        attemptNumber: 1,
        timestamp: fortyDaysAgoIso,
        score: 15,
        maxScore: 24,
        correct: 4,
        wrong: 1,
        unattempted: 1,
        accuracy: 80,
        timeSpentSeconds: 900,
        notes: '',
        examMode: 'full-mock',
        // No per-question subject metadata — must NOT drop questions!
        questionBreakdown: [
          { id: 'l1', num: 1, label: 'Q1', status: 'correct', userAnswer: 'A', correctAnswer: 'A', marks: 4 },
        ],
      },
    ],
  };

  const report = computeStudentProgress(attempts, manifest, { now });
  assert.equal(report.todayKey, toLocalDateKey(now));
  assert.equal(report.todaySolved, 3 + 3 + 4); // a1 (3) + a2 (3) + a4 (4)
  assert.equal(report.todayEncountered, 10 + 1); // +1 unattempted in a4
  assert.equal(report.totalSolved, 3 + 3 + 2 + 4 + 5); // 17
  assert.equal(report.totalCorrect, 2 + 3 + 1 + 3 + 4); // 13
  assert.equal(report.totalWrong, 1 + 0 + 1 + 1 + 1); // 4
  assert.equal(report.totalUnattempted, 3);
  assert.equal(report.uniqueSolved, 3 + 4 + 1); // org-01 (3 unique) + fm-new (4) + fm-legacy (1)
  assert.equal(report.last7Days.length, 7);
  assert.equal(report.last30Days.length, 30);

  const byKey = new Map(report.subjectRows.map((r) => [r.key, r]));
  assert.equal(byKey.get('Physics')?.solved, 2);
  assert.equal(byKey.get('Physics')?.correct, 1);
  assert.equal(byKey.get('Physics')?.wrong, 1);
  assert.equal(byKey.get('Mathematics')?.solved, 1);
  assert.equal(byKey.get('Chemistry')?.solved, 9); // org-01 (6) + pi-01 (2) + fm-new c1 (1)
  assert.equal(byKey.get('Organic Chemistry')?.isSubRow, true);
  assert.equal(byKey.get('Organic Chemistry')?.solved, 6);
  assert.equal(byKey.get('Physical & Inorganic')?.isSubRow, true);
  assert.equal(byKey.get('Physical & Inorganic')?.solved, 2);
  assert.equal(byKey.get('Full Mock (Past)')?.isPastFallback, true);
  assert.equal(byKey.get('Full Mock (Past)')?.solved, 5); // zero dropped questions from legacy Full Mock!

  const r7 = computeProgressRangeSummary(attempts, manifest, '7d', { now });
  assert.equal(r7.solved, 12); // excludes 40-days-ago fm-legacy (5)
  const rToday = computeProgressRangeSummary(attempts, manifest, 'today', { now });
  assert.equal(rToday.solved, 10);
  const rAll = computeProgressRangeSummary(attempts, manifest, 'all', { now });
  assert.equal(rAll.solved, 17);

  assert.equal(formatTrackerDuration(0), '0m');
  assert.equal(formatTrackerDuration(45), '45s');
  assert.equal(formatTrackerDuration(3660), '1h 1m');
});

test('sanitizeAttemptForStorage preserves top-level and per-question subject inside questionBreakdown', () => {
  const clean = sanitizeAttemptForStorage({
    attemptId: 'att-subj-1',
    testId: 'mock-2026',
    attemptNumber: 1,
    timestamp: '2026-12-31T10:00:00.000Z',
    subject: 'Organic',
    score: 4,
    maxScore: 4,
    correct: 1,
    wrong: 0,
    unattempted: 0,
    accuracy: 100,
    timeSpentSeconds: 60,
    notes: '',
    questionBreakdown: [
      { id: 'q1', num: 1, label: 'Q1', subject: 'Physics', section: 'Physics A', status: 'correct', userAnswer: 'A', correctAnswer: 'A' },
    ],
  });
  assert.equal(clean.subject, 'Organic');
  assert.equal(clean.questionBreakdown?.[0]?.subject, 'Physics');
});

test('Mistake Vault outcome helpers distinguish Wrong, Unattempted, and Overtime with backward compatibility', () => {
  assert.equal(getMistakeOutcome({ attemptOutcome: 'unattempted', userAnswer: 'B' }), 'unattempted');
  assert.equal(getMistakeOutcome({ attemptOutcome: 'wrong', userAnswer: '' }), 'wrong');
  assert.equal(getMistakeOutcome({ attemptOutcome: 'overtime', userAnswer: 'C' }), 'overtime');
  // Legacy records without attemptOutcome
  assert.equal(getMistakeOutcome({ userAnswer: '' }), 'unattempted');
  assert.equal(getMistakeOutcome({ userAnswer: '   ' }), 'unattempted');
  assert.equal(getMistakeOutcome({ userAnswer: 'A' }), 'wrong');

  assert.equal(resolveOutcomeFromQuestionStatus('unattempted', false, 'A'), 'unattempted');
  assert.equal(resolveOutcomeFromQuestionStatus('correct', true, 'A'), 'overtime');
  assert.equal(resolveOutcomeFromQuestionStatus('wrong', false, 'B'), 'wrong');
  assert.equal(resolveOutcomeFromQuestionStatus(undefined, false, ''), 'unattempted');

  const unattSnap = buildMistakeSnapshotFromQuestion({
    testId: 't1',
    testTitle: 'Mock 1',
    question: { id: 'q1', num: 1, status: 'unattempted', userAnswer: '', correctAnswer: 'A', questionHtml: 'Q?' },
    mistakeTag: 'time_ego',
  });
  assert.equal(unattSnap.attemptOutcome, 'unattempted');

  const wrongSnap = buildMistakeSnapshotFromQuestion({
    testId: 't1',
    testTitle: 'Mock 1',
    question: { id: 'q2', num: 2, status: 'wrong', userAnswer: 'B', correctAnswer: 'C', questionHtml: 'Q2?' },
    mistakeTag: 'calc_silly',
  });
  assert.equal(wrongSnap.attemptOutcome, 'wrong');

  const norm = normalizeMistakeVaultRecord({ ...unattSnap });
  assert.equal(norm?.attemptOutcome, 'unattempted');

  const stats = computeMistakeVaultStats([unattSnap, wrongSnap]);
  assert.equal(stats.byOutcome.unattempted, 1);
  assert.equal(stats.byOutcome.wrong, 1);
  assert.equal(stats.byOutcome.overtime, 0);
});
