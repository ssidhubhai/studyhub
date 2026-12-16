import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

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

test('sanitizeFilename normalizes spaces, accents, and symbols for HTML test files', () => {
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

test('validateUploadFile accepts only .html/.htm under 25MB and rejects .pdf and invalid files', () => {
  assert.equal(core.validateUploadFile({ name: 'electrostatics.HTML', size: 5000 }).ok, true);
  assert.equal(core.validateUploadFile({ name: 'mock-01.htm', size: 12000 }).ok, true);

  const rejectedPdf = core.validateUploadFile({ name: 'chapter-notes.pdf', size: 1024 });
  assert.equal(rejectedPdf.ok, false);
  assert.match(rejectedPdf.error, /only \.html and \.htm/i);

  const badExt = core.validateUploadFile({ name: 'archive.zip', size: 500 });
  assert.equal(badExt.ok, false);
  assert.match(badExt.error, /not supported/i);

  const tooBig = core.validateUploadFile({ name: 'huge.html', size: 26 * 1024 * 1024 });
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

test('isSafeRelativePath blocks unsafe URLs and parseManifestText filters out non-HTML items', () => {
  assert.equal(core.isSafeRelativePath('files/123-test.html'), true);
  assert.equal(core.isSafeRelativePath('javascript:alert(1)'), false);
  assert.equal(core.isSafeRelativePath('https://evil.example/a.html'), false);
  assert.equal(core.isSafeRelativePath('../secret.json'), false);

  assert.deepEqual([...core.parseManifestText('', 'application/json')], []);
  assert.deepEqual([...core.parseManifestText('<!doctype html><html></html>', 'text/html')], []);

  const mixed = JSON.stringify([
    { id: 't1', title: 'Optics Test', subject: 'Physics', type: 'Interactive Test', filename: 'optics.html', path: 'files/optics.html' },
    { id: 'p1', title: 'Legacy PDF', subject: 'Physics', type: 'PDF Notes', filename: 'notes.pdf', path: 'files/notes.pdf' },
    { id: 't2', title: 'Full Mock 1', subject: 'Mock Tests', type: 'Mock Test', filename: 'mock1.htm', path: 'files/mock1.htm' }
  ]);
  const parsed = core.parseManifestText(mixed, 'application/json');
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].id, 't1');
  assert.equal(parsed[1].id, 't2');
  assert.equal(parsed[1].subject, 'Full Mock');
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

test('public/data/manifest.json has valid HTML-only schema and every referenced file exists in public/files/', () => {
  const manifestAbs = path.resolve(process.cwd(), 'public/data/manifest.json');
  assert.ok(fs.existsSync(manifestAbs), 'public/data/manifest.json must exist');
  const raw = fs.readFileSync(manifestAbs, 'utf8');
  const items = JSON.parse(raw);
  assert.ok(Array.isArray(items), 'manifest.json must be a JSON array');

  const requiredKeys = ['id', 'title', 'subject', 'type', 'filename', 'path', 'size', 'createdAt', 'tags'];
  for (const item of items) {
    for (const key of requiredKeys) {
      assert.ok(key in item, `Manifest item missing required field "${key}"`);
    }
    assert.ok(core.isHtmlTestItem(item), `Manifest item "${item.title}" must be an HTML test`);
    assert.ok(!String(item.path).startsWith('public/'), 'Manifest path must be root-relative (files/...), not public/files/...');
    const diskPath = path.resolve(process.cwd(), core.toRepoPath(item.path));
    assert.ok(fs.existsSync(diskPath), `Referenced file missing on disk: ${diskPath}`);
  }
});
