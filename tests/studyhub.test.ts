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

test('sanitizeFilename normalizes spaces, accents, and symbols while preserving valid extensions', () => {
  assert.equal(core.sanitizeFilename('Electrostatics_Notes (Final).PDF'), 'electrostatics-notes-final.pdf');
  assert.equal(core.sanitizeFilename('SN1 & SN2 — Hinglish Notes!.html'), 'sn1-sn2-hinglish-notes.html');
  assert.equal(core.sanitizeFilename('   ---   .htm'), 'study-material.htm');
});

test('titleFromFilename strips timestamps/extensions and preserves academic acronyms', () => {
  assert.equal(core.titleFromFilename('jee_main-sn1_vs_sn2-notes.html'), 'JEE Main SN1 Vs SN2 Notes');
  assert.equal(core.titleFromFilename('1734100004-ph_equilibrium_pyq.pdf'), 'pH Equilibrium PYQ');
  assert.equal(core.titleFromFilename('3d_vectors_ncert.htm'), '3D Vectors NCERT');
});

test('detectFileType distinguishes PDF Notes, Mock Test, and Interactive HTML', () => {
  assert.equal(core.detectFileType('thermodynamics.pdf'), 'PDF Notes');
  assert.equal(core.detectFileType('JEE_Mock_Test_04.html'), 'Mock Test');
  assert.equal(core.detectFileType('organic-quiz-drill.htm'), 'Mock Test');
  assert.equal(core.detectFileType('electrostatics-visualizer.html'), 'Interactive HTML');
});

test('guessSubject infers appropriate subjects from filenames', () => {
  assert.equal(core.guessSubject('gauss_law_electrostatics.html'), 'Physics');
  assert.equal(core.guessSubject('aldehyde_ketone_reactions.pdf'), 'Organic');
  assert.equal(core.guessSubject('thermodynamics_entropy.pdf'), 'Physical & Inorganic');
  assert.equal(core.guessSubject('definite_integration_king_rule.pdf'), 'Maths');
  assert.equal(core.guessSubject('full_syllabus_mock_test_1.html'), 'Mock Tests');
  assert.equal(core.guessSubject('misc_schedule_sheet.pdf'), 'Other');
});

test('detectGitHubRepo parses *.github.io project and user sites accurately', () => {
  assert.deepEqual(
    { ...core.detectGitHubRepo('rohan-dev.github.io', '/study-hub/') },
    { owner: 'rohan-dev', repo: 'study-hub' }
  );
  assert.deepEqual(
    { ...core.detectGitHubRepo('rohan-dev.github.io', '/') },
    { owner: 'rohan-dev', repo: 'rohan-dev.github.io' }
  );
  assert.deepEqual(
    { ...core.detectGitHubRepo('localhost', '/') },
    { owner: '', repo: '' }
  );
});

test('stripDataUrlBase64 strips MIME prefixes cleanly', () => {
  assert.equal(
    core.stripDataUrlBase64('data:application/pdf;base64,JVBERi0xLjQ='),
    'JVBERi0xLjQ='
  );
  assert.equal(
    core.stripDataUrlBase64('data:text/html;charset=utf-8;base64,PGgxPkhpPC9oMT4='),
    'PGgxPkhpPC9oMT4='
  );
});

test('utf8ToBase64 and base64ToUtf8 losslessly round-trip math symbols and Hinglish/Unicode', () => {
  const sample = 'ΔG° = ΔH° − TΔS° · ∑∫ → π/4 · ऊर्जा और गति (Hinglish: samajh aaya?) 🧪';
  const encoded = core.utf8ToBase64(sample);
  assert.equal(typeof encoded, 'string');
  assert.equal(core.base64ToUtf8(encoded), sample);
});

test('validateUploadFile allows valid .html/.htm/.pdf under 25MB and rejects bad types or oversized files', () => {
  assert.equal(core.validateUploadFile({ name: 'notes.pdf', size: 1024 }).ok, true);
  assert.equal(core.validateUploadFile({ name: 'sim.HTML', size: 5000 }).ok, true);
  assert.equal(core.validateUploadFile({ name: 'page.htm', size: 5000 }).ok, true);

  const badExt = core.validateUploadFile({ name: 'archive.zip', size: 500 });
  assert.equal(badExt.ok, false);
  assert.match(badExt.error, /not supported/i);

  const tooBig = core.validateUploadFile({ name: 'huge.pdf', size: 26 * 1024 * 1024 });
  assert.equal(tooBig.ok, false);
  assert.match(tooBig.error, /25 MB/i);
});

test('isSafeRelativePath blocks javascript: and external/traversal URLs', () => {
  assert.equal(core.isSafeRelativePath('files/123-notes.pdf'), true);
  assert.equal(core.isSafeRelativePath('javascript:alert(1)'), false);
  assert.equal(core.isSafeRelativePath('https://evil.example/a.html'), false);
  assert.equal(core.isSafeRelativePath('../secret.json'), false);
});

test('filterAndSortItems filters by search query, subject, type, and sorts Newest vs A-Z', () => {
  const items = [
    { id: '1', title: 'Optics Ray Visualizer', subject: 'Physics', type: 'Interactive HTML', createdAt: '2026-12-10T10:00:00Z', tags: ['mirrors'] },
    { id: '2', title: 'Alkene Reactions', subject: 'Organic', type: 'PDF Notes', createdAt: '2026-12-14T10:00:00Z', tags: ['hydroboration'] },
    { id: '3', title: 'Calculus Mock 01', subject: 'Maths', type: 'Mock Test', createdAt: '2026-12-12T10:00:00Z', tags: ['timed', 'limits'] }
  ];

  // Default newest sort
  const newest = core.filterAndSortItems(items, { sort: 'newest' });
  assert.deepEqual(newest.map((x: any) => x.id), ['2', '3', '1']);

  // A-Z sort
  const az = core.filterAndSortItems(items, { sort: 'az' });
  assert.deepEqual(az.map((x: any) => x.id), ['2', '3', '1']);

  // Search by tag
  const byTag = core.filterAndSortItems(items, { query: 'hydroboration' });
  assert.deepEqual(byTag.map((x: any) => x.id), ['2']);

  // Filter by PDF chip matching "PDF Notes"
  const pdfs = core.filterAndSortItems(items, { type: 'PDF' });
  assert.deepEqual(pdfs.map((x: any) => x.id), ['2']);

  // Filter by subject
  const phys = core.filterAndSortItems(items, { subject: 'Physics' });
  assert.deepEqual(phys.map((x: any) => x.id), ['1']);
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

test('parseManifestText gracefully handles empty responses and SPA HTML fallbacks', () => {
  assert.deepEqual([...core.parseManifestText('', 'application/json')], []);
  assert.deepEqual([...core.parseManifestText('<!doctype html><html></html>', 'text/html')], []);
  assert.deepEqual([...core.parseManifestText('<html>Not found</html>', '')], []);
  const parsed = core.parseManifestText('[{"id":"1","title":"Notes"}]', 'application/json');
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].title, 'Notes');
  assert.throws(() => core.parseManifestText('{bad json', 'application/json'));
});

test('public/ path mapping targets public/ in GitHub repo and root-relative files/ in browser', () => {
  assert.equal(core.MANIFEST_PATH, 'public/data/manifest.json');
  assert.equal(core.toRepoPath('files/1734-notes.pdf'), 'public/files/1734-notes.pdf');
  assert.equal(core.toRepoPath('./files/1734-notes.pdf'), 'public/files/1734-notes.pdf');
  assert.equal(core.toRepoPath('public/files/1734-notes.pdf'), 'public/files/1734-notes.pdf');

  assert.equal(core.toPublicPath('files/1734-notes.pdf'), 'files/1734-notes.pdf');
  assert.equal(core.toPublicPath('public/files/1734-notes.pdf'), 'files/1734-notes.pdf');
  assert.equal(core.toPublicPath('./public/files/1734-notes.pdf'), 'files/1734-notes.pdf');
});

test('resolveDefaultOwnerConfig defaults to ssidhubhai/studyhub/main on Vercel and localhost', () => {
  assert.deepEqual(
    { ...core.resolveDefaultOwnerConfig('studyhub.vercel.app', '/') },
    { owner: 'ssidhubhai', repo: 'studyhub', branch: 'main' }
  );
  assert.deepEqual(
    { ...core.resolveDefaultOwnerConfig('localhost', '/') },
    { owner: 'ssidhubhai', repo: 'studyhub', branch: 'main' }
  );
  assert.deepEqual(
    { ...core.resolveDefaultOwnerConfig('alex-dev.github.io', '/notes-hub/') },
    { owner: 'alex-dev', repo: 'notes-hub', branch: 'main' }
  );
});

test('public/data/manifest.json has valid schema and every referenced file exists in public/files/', () => {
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
    assert.ok(!String(item.path).startsWith('public/'), 'Manifest path must be root-relative (files/...), not public/files/...');
    const diskPath = path.resolve(process.cwd(), core.toRepoPath(item.path));
    assert.ok(fs.existsSync(diskPath), `Referenced file missing on disk: ${diskPath}`);
  }
});
