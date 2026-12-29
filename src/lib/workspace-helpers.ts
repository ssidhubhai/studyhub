export type SubFolderId = 'test-papers' | 'kpps-drills' | 'study-reader' | 'recall-decks';

export type WorkspaceSubjectId =
  | 'Physics'
  | 'Organic'
  | 'Physical & Inorganic'
  | 'Maths'
  | 'Full Mock'
  | 'Other';

export interface WorkspaceManifestItem {
  id: string;
  title?: string;
  subject?: string;
  type?: string;
  kind?: string;
  format?: string;
  schemaVersion?: string;
  filename?: string;
  path?: string;
  size?: number;
  createdAt?: string;
  updatedAt?: string;
  questionCount?: number;
  cardCount?: number;
  chapterCount?: number;
  tags?: string[];
  [key: string]: unknown;
}

export interface SubjectFolderMeta {
  id: WorkspaceSubjectId;
  label: string;
  shortLabel: string;
  accentKey: 'sky' | 'emerald' | 'amber' | 'indigo' | 'rose' | 'slate';
  alwaysShow: boolean;
}

export interface SubFolderMeta {
  id: SubFolderId;
  label: string;
  shortLabel: string;
  description: string;
  accentKey: 'blue' | 'teal' | 'violet' | 'amber';
}

export const WORKSPACE_SUBJECT_FOLDERS: SubjectFolderMeta[] = [
  { id: 'Physics', label: 'Physics', shortLabel: 'Physics', accentKey: 'sky', alwaysShow: true },
  { id: 'Organic', label: 'Organic Chemistry', shortLabel: 'Organic', accentKey: 'emerald', alwaysShow: true },
  {
    id: 'Physical & Inorganic',
    label: 'Physical & Inorganic',
    shortLabel: 'Phys & Inorg',
    accentKey: 'amber',
    alwaysShow: true,
  },
  { id: 'Maths', label: 'Mathematics', shortLabel: 'Maths', accentKey: 'indigo', alwaysShow: true },
  { id: 'Full Mock', label: 'Full Mocks', shortLabel: 'Full Mocks', accentKey: 'rose', alwaysShow: true },
  { id: 'Other', label: 'Other', shortLabel: 'Other', accentKey: 'slate', alwaysShow: false },
];

export const SUB_FOLDER_METAS: SubFolderMeta[] = [
  {
    id: 'test-papers',
    label: 'Test Papers',
    shortLabel: 'Test Papers',
    description: 'Full-length papers & chapter tests',
    accentKey: 'blue',
  },
  {
    id: 'kpps-drills',
    label: 'KPPs & Drills',
    shortLabel: 'KPPs & Drills',
    description: 'Practice sets, PYQs & chapter drills',
    accentKey: 'teal',
  },
  {
    id: 'study-reader',
    label: 'Study Reader',
    shortLabel: 'Study Reader',
    description: 'Calm textbook-style PYQ packs',
    accentKey: 'violet',
  },
  {
    id: 'recall-decks',
    label: 'Recall Decks',
    shortLabel: 'Recall Decks',
    description: 'Spaced-repetition formula & concept decks',
    accentKey: 'amber',
  },
];

export function isRecallItem(item: WorkspaceManifestItem | null | undefined): boolean {
  if (!item || typeof item !== 'object') return false;
  return (
    item.kind === 'recall-deck' ||
    item.type === 'Recall Deck' ||
    item.schemaVersion === 'studyhub-recall-v1'
  );
}

export function isReaderPackItem(item: WorkspaceManifestItem | null | undefined): boolean {
  if (!item || typeof item !== 'object') return false;
  if (isRecallItem(item)) return false;
  return item.kind === 'study-pack' || item.type === 'Study Pack';
}

export function normalizeWorkspaceSubject(raw: string | undefined | null): WorkspaceSubjectId {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return 'Other';
  if (s === 'physics' || s.startsWith('phy')) {
    if (s.includes('physical') || s.includes('inorganic')) return 'Physical & Inorganic';
    return 'Physics';
  }
  if (s.includes('organic') && !s.includes('inorganic')) return 'Organic';
  if (s.includes('physical') || s.includes('inorganic')) return 'Physical & Inorganic';
  if (s === 'maths' || s === 'mathematics' || s.startsWith('math')) return 'Maths';
  if (s.includes('mock') || s.includes('full syllabus')) return 'Full Mock';
  return 'Other';
}

export function getSubjectDisplayLabel(subjectId: string): string {
  const norm = normalizeWorkspaceSubject(subjectId);
  const found = WORKSPACE_SUBJECT_FOLDERS.find((f) => f.id === norm);
  return found ? found.label : norm;
}

/**
 * Automatically classifies any manifest item into one of the 4 sub-folders:
 *  - 'recall-decks' for studyhub-recall-v1 decks
 *  - 'study-reader' for study-pack items
 *  - 'test-papers' for native/legacy tests whose title or tags contain
 *     "Test Paper", "Mock", "Full Syllabus", or "JEE Main —" (and NOT "KPP")
 *  - 'kpps-drills' for everything else (KPP, Drill, PYQ, Practice, remaining chapter tests)
 */
export function classifyItemSubFolder(item: WorkspaceManifestItem | null | undefined): SubFolderId {
  if (isRecallItem(item)) return 'recall-decks';
  if (isReaderPackItem(item)) return 'study-reader';

  const title = String(item?.title || '');
  const tags = Array.isArray(item?.tags) ? item!.tags.map((t) => String(t || '')) : [];
  const combined = `${title} ${tags.join(' ')}`;

  // Any explicit KPP marker always belongs in KPPs & Drills
  if (/\bkpp\b/i.test(combined)) {
    return 'kpps-drills';
  }

  // Test Papers: Test Paper, Mock, Full Syllabus, or "JEE Main —" (accepting em/en dash or hyphen)
  const isTestPaper =
    /\btest[\s-]*paper\b/i.test(combined) ||
    /\bmock\b/i.test(combined) ||
    /\bfull[\s-]*syllabus\b/i.test(combined) ||
    /\bjee\s+main\s*[—–-]/i.test(title);

  if (isTestPaper) {
    return 'test-papers';
  }

  return 'kpps-drills';
}

export function getSubFolderMeta(id: SubFolderId): SubFolderMeta {
  return SUB_FOLDER_METAS.find((m) => m.id === id) || SUB_FOLDER_METAS[0];
}

export interface SubjectSummary {
  meta: SubjectFolderMeta;
  totalItems: number;
  subFolderCounts: Record<SubFolderId, number>;
  nonEmptySubFolderCount: number;
  subtitle: string;
}

export interface SubjectSubfolderCard {
  id: string;
  kind: 'typed' | 'virtual';
  label: string;
  description: string;
  accentKey: string;
  count: number;
  subtitle: string;
  subFolderId?: SubFolderId;
  virtualFolder?: VirtualFolder;
}

function getMirroredRootFolderIdsForSubject(
  folders: VirtualFolder[],
  subjectId: WorkspaceSubjectId,
): Set<string> {
  const ids = new Set<string>();
  const labelLow = getSubjectDisplayLabel(subjectId).toLowerCase();
  const idLow = subjectId.toLowerCase();
  for (const f of folders) {
    if (!f || f.parentId) continue;
    const nm = String(f.name || '').trim().toLowerCase();
    if (nm === idLow || nm === labelLow || normalizeWorkspaceSubject(f.name) === subjectId) {
      ids.add(f.id);
    }
  }
  return ids;
}

function getCustomSubfoldersForSubject(
  folders: VirtualFolder[] | undefined,
  subjectId: WorkspaceSubjectId,
): VirtualFolder[] {
  const safeFolders = Array.isArray(folders) ? folders : [];
  if (safeFolders.length === 0) return [];
  const rootIds = getMirroredRootFolderIdsForSubject(safeFolders, subjectId);
  return safeFolders.filter((f) => {
    if (!f) return false;
    if (f.parentSubject && normalizeWorkspaceSubject(f.parentSubject) === subjectId) {
      return true;
    }
    if (f.parentId && rootIds.has(f.parentId)) {
      return true;
    }
    return false;
  });
}

/**
 * Strictly separates a subject's items into typed Subfolder Cards
 * (Test Papers, KPPs & Drills, Study Reader, Recall Decks) plus any
 * Custom / Auto-JSON subfolders attached to that subject.
 *
 * Never returns a mixed "All" bucket.
 * Items filed in a custom subfolder stay exclusively inside that custom
 * subfolder (deleting the custom folder clears folderId and returns them
 * to their default typed subfolder).
 */
export function buildSubjectSubfolders(
  items: WorkspaceManifestItem[],
  subjectId: string,
  folders?: VirtualFolder[],
  options: { includeEmptyCustom?: boolean } = {},
): SubjectSubfolderCard[] {
  const normTarget = normalizeWorkspaceSubject(subjectId);
  const safeItems = Array.isArray(items) ? items.filter(Boolean) : [];
  const customFolders = getCustomSubfoldersForSubject(folders, normTarget);
  const customFolderIds = new Set(customFolders.map((f) => f.id));

  const subjectItems = safeItems.filter(
    (it) =>
      normalizeWorkspaceSubject(it.subject) === normTarget ||
      (it.folderId && customFolderIds.has(String(it.folderId))),
  );

  const typedCounts: Record<SubFolderId, number> = {
    'test-papers': 0,
    'kpps-drills': 0,
    'study-reader': 0,
    'recall-decks': 0,
  };
  const customCounts = new Map<string, number>();
  for (const cf of customFolders) {
    customCounts.set(cf.id, 0);
  }

  for (const item of subjectItems) {
    const fId = item.folderId ? String(item.folderId) : '';
    if (fId && customFolderIds.has(fId)) {
      customCounts.set(fId, (customCounts.get(fId) || 0) + 1);
      continue;
    }
    const cls = classifyItemSubFolder(item);
    typedCounts[cls] += 1;
  }

  const cards: SubjectSubfolderCard[] = [];
  for (const meta of SUB_FOLDER_METAS) {
    const count = typedCounts[meta.id];
    if (count <= 0) continue; // Strict "If Available, Then Serve"
    cards.push({
      id: meta.id,
      kind: 'typed',
      label: meta.label,
      description: meta.description,
      accentKey: meta.accentKey,
      count,
      subtitle: `${count} ${count === 1 ? 'item' : 'items'}`,
      subFolderId: meta.id,
    });
  }

  for (const cf of customFolders) {
    const count = customCounts.get(cf.id) || 0;
    if (count <= 0 && !options.includeEmptyCustom) continue;
    cards.push({
      id: cf.id,
      kind: 'virtual',
      label: cf.name,
      description: 'Custom subfolder',
      accentKey: cf.color || WORKSPACE_SUBJECT_FOLDERS.find((s) => s.id === normTarget)?.accentKey || 'slate',
      count,
      subtitle: count === 0 ? 'Empty folder' : `${count} ${count === 1 ? 'item' : 'items'}`,
      virtualFolder: cf,
    });
  }

  return cards;
}

export function buildSubjectSummaries(
  items: WorkspaceManifestItem[],
  folders?: VirtualFolder[],
): SubjectSummary[] {
  const safeItems = Array.isArray(items) ? items.filter(Boolean) : [];
  const buckets = new Map<WorkspaceSubjectId, Record<SubFolderId, number>>();

  for (const meta of WORKSPACE_SUBJECT_FOLDERS) {
    buckets.set(meta.id, {
      'test-papers': 0,
      'kpps-drills': 0,
      'study-reader': 0,
      'recall-decks': 0,
    });
  }

  for (const item of safeItems) {
    const subId = normalizeWorkspaceSubject(item.subject);
    const subFolder = classifyItemSubFolder(item);
    const counts = buckets.get(subId)!;
    counts[subFolder] += 1;
  }

  const summaries: SubjectSummary[] = [];
  for (const meta of WORKSPACE_SUBJECT_FOLDERS) {
    const counts = buckets.get(meta.id)!;
    const subfolders = buildSubjectSubfolders(safeItems, meta.id, folders, {
      includeEmptyCustom: false,
    });
    const total = subfolders.reduce((acc, sf) => acc + sf.count, 0);

    if (!meta.alwaysShow && total === 0) continue;

    const nonEmptySubFolderCount = subfolders.length;
    const subtitle =
      total === 0
        ? 'No items yet'
        : `${nonEmptySubFolderCount} ${nonEmptySubFolderCount === 1 ? 'folder' : 'folders'} · ${total} ${total === 1 ? 'item' : 'items'}`;

    summaries.push({
      meta,
      totalItems: total,
      subFolderCounts: counts,
      nonEmptySubFolderCount,
      subtitle,
    });
  }

  return summaries;
}

export interface CompactCardTagOptions {
  subject?: string;
  subFolder?: SubFolderId;
  maxTags?: number;
}

const ALWAYS_REDUNDANT_TAGS = new Set([
  'nta cbt',
  'native cbt',
  'study pack',
  'recall deck',
  'interactive html',
  'cbt',
]);

/**
 * Returns up to `maxTags` (default 3) non-redundant tags so every card row
 * stays on a clean single line with uniform height.
 */
export function selectDisplayTags(
  rawTags: string[] | undefined | null,
  options: CompactCardTagOptions = {},
): string[] {
  if (!Array.isArray(rawTags) || rawTags.length === 0) return [];
  const maxTags = typeof options.maxTags === 'number' ? options.maxTags : 3;
  const subNorm = normalizeWorkspaceSubject(options.subject).toLowerCase();

  const seen = new Set<string>();
  const out: string[] = [];

  for (const raw of rawTags) {
    const clean = String(raw || '').trim();
    if (!clean) continue;
    const low = clean.toLowerCase();

    if (ALWAYS_REDUNDANT_TAGS.has(low)) continue;
    if (subNorm && subNorm !== 'other') {
      if (low === subNorm) continue;
      if (subNorm === 'maths' && (low === 'mathematics' || low === 'math')) continue;
      if (subNorm === 'organic' && (low === 'organic chemistry' || low === 'chemistry')) continue;
      if (subNorm === 'physical & inorganic' && low === 'chemistry') continue;
      if (subNorm === 'full mock' && (low === 'full mocks' || low === 'mock' || low === 'mocks')) continue;
    }
    if (options.subFolder === 'kpps-drills' && low === 'kpp') continue;
    if (options.subFolder === 'study-reader' && low === 'study reader') continue;
    if (options.subFolder === 'recall-decks' && low === 'recall') continue;

    if (seen.has(low)) continue;
    seen.add(low);
    out.push(clean);
    if (out.length >= maxTags) break;
  }

  return out;
}

export interface GlobalSearchResult {
  item: WorkspaceManifestItem;
  subject: WorkspaceSubjectId;
  subjectLabel: string;
  subFolder: SubFolderId;
  subFolderLabel: string;
  kindLabel: string;
  score: number;
}

export function searchWorkspaceItems(
  items: WorkspaceManifestItem[],
  rawQuery: string,
  limit = 12,
): GlobalSearchResult[] {
  const q = String(rawQuery || '').trim().toLowerCase();
  if (!q) return [];
  const tokens = q.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];

  const results: GlobalSearchResult[] = [];
  for (const item of Array.isArray(items) ? items : []) {
    if (!item || typeof item !== 'object') continue;
    const title = String(item.title || '');
    const titleLow = title.toLowerCase();
    const subject = normalizeWorkspaceSubject(item.subject);
    const subjectLabel = getSubjectDisplayLabel(subject);
    const subjectLow = `${subject.toLowerCase()} ${subjectLabel.toLowerCase()}`;
    const subFolder = classifyItemSubFolder(item);
    const subFolderMeta = getSubFolderMeta(subFolder);
    const subFolderLow = subFolderMeta.label.toLowerCase();
    const tags = Array.isArray(item.tags) ? item.tags.map((t) => String(t || '').toLowerCase()) : [];
    const tagsBlob = tags.join(' ');
    const haystack = `${titleLow} ${subjectLow} ${subFolderLow} ${tagsBlob}`;

    if (!tokens.every((tok) => haystack.includes(tok))) continue;

    let score = 0;
    if (titleLow === q) score += 100;
    else if (titleLow.startsWith(q)) score += 60;
    else if (titleLow.includes(q)) score += 40;
    if (subjectLow.includes(q)) score += 15;
    if (subFolderLow.includes(q)) score += 15;
    if (tags.some((t) => t === q)) score += 25;
    else if (tags.some((t) => t.includes(q))) score += 12;

    const kindLabel =
      subFolder === 'recall-decks'
        ? 'Recall Deck'
        : subFolder === 'study-reader'
          ? 'Study Reader'
          : subFolder === 'test-papers'
            ? 'Test Paper'
            : 'KPP & Drill';

    results.push({
      item,
      subject,
      subjectLabel,
      subFolder,
      subFolderLabel: subFolderMeta.label,
      kindLabel,
      score,
    });
  }

  return results
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      const tb = new Date(b.item.createdAt || 0).getTime() || 0;
      const ta = new Date(a.item.createdAt || 0).getTime() || 0;
      return tb - ta;
    })
    .slice(0, limit);
}

export interface ContinueStudyingEntry {
  kind: 'test' | 'reader' | 'recall';
  item: WorkspaceManifestItem;
  subjectLabel: string;
  badgeLabel: string;
  title: string;
  subtitle: string;
  progressPct: number;
  ctaLabel: string;
  updatedAtMs: number;
}

export interface ContinueStudyingInput {
  items: WorkspaceManifestItem[];
  sessions: Record<string, any>;
  readerProgress: Record<string, any>;
  recallProgress: Record<string, any>;
  formatClock?: (sec: number) => string;
  formatDuration?: (sec: number) => string;
}

function defaultClock(totalSeconds: number): string {
  const sec = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

function defaultDuration(totalSeconds: number): string {
  const sec = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (m === 0) return `${s}s`;
  return `${m}m ${s}s`;
}

function parseTimestampMs(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw === 'string' && raw) {
    const ms = Date.parse(raw);
    if (Number.isFinite(ms)) return ms;
  }
  return 0;
}

/**
 * Picks up to 3 active/recent items for the Home "Continue Studying" strip:
 *  1. Most recent paused/in-progress Test or KPP
 *  2. Most recently opened Study Reader Pack
 *  3. Most recently studied Recall Deck
 */
export function buildContinueStudyingEntries(input: ContinueStudyingInput): ContinueStudyingEntry[] {
  const items = Array.isArray(input.items) ? input.items.filter(Boolean) : [];
  const sessions = input.sessions && typeof input.sessions === 'object' ? input.sessions : {};
  const readerProgress = input.readerProgress && typeof input.readerProgress === 'object' ? input.readerProgress : {};
  const recallProgress = input.recallProgress && typeof input.recallProgress === 'object' ? input.recallProgress : {};
  const fmtClock = input.formatClock || defaultClock;
  const fmtDur = input.formatDuration || defaultDuration;

  const entries: ContinueStudyingEntry[] = [];

  // 1. Most recent paused Test / KPP
  const testItems = items.filter((it) => !isReaderPackItem(it) && !isRecallItem(it));
  const pausedList = testItems
    .map((it) => ({ item: it, session: sessions[it.id] }))
    .filter((pair) => Boolean(pair.session))
    .sort((a, b) => parseTimestampMs(b.session.updatedAt) - parseTimestampMs(a.session.updatedAt));

  if (pausedList.length > 0) {
    const { item, session } = pausedList[0];
    const subFolder = classifyItemSubFolder(item);
    const subjectLabel = getSubjectDisplayLabel(item.subject || '');
    let subtitle = '';
    let progressPct = 0;

    if (session.cbtState) {
      const qTotal =
        (Array.isArray(session.cbtState.questionIds) && session.cbtState.questionIds.length) ||
        Math.max(0, Number(item.questionCount) || 0);
      const qIdx = Math.max(0, Math.floor(Number(session.cbtState.currentQuestionIndex) || 0));
      const qNum = qTotal > 0 ? Math.min(qTotal, qIdx + 1) : qIdx + 1;
      const answeredCount = session.cbtState.answers && typeof session.cbtState.answers === 'object'
        ? Object.keys(session.cbtState.answers).length
        : 0;
      const rem = fmtClock(Number(session.cbtState.remainingTimeSec) || 0);
      subtitle = qTotal > 0 ? `Q${qNum}/${qTotal} · ${rem} left` : `Q${qNum} · ${rem} left`;
      progressPct = qTotal > 0 ? Math.min(100, Math.round((Math.max(answeredCount, qIdx) / qTotal) * 100)) : 20;
    } else {
      const elapsed = fmtDur(Number(session.elapsedSeconds) || 0);
      subtitle = `Paused at ${elapsed} · Attempt #${session.attemptNumber || 1}`;
      progressPct = 35;
    }

    entries.push({
      kind: 'test',
      item,
      subjectLabel,
      badgeLabel: subFolder === 'test-papers' ? 'Test Paper' : 'KPP & Drill',
      title: String(item.title || 'Untitled Test'),
      subtitle,
      progressPct,
      ctaLabel: 'Resume',
      updatedAtMs: parseTimestampMs(session.updatedAt),
    });
  }

  // 2. Most recently opened Study Reader Pack
  const readerItems = items.filter((it) => isReaderPackItem(it));
  const activeReaders = readerItems
    .map((it) => ({ item: it, prog: readerProgress[it.id] }))
    .filter((pair) => {
      const p = pair.prog;
      if (!p) return false;
      const unlocked = Array.isArray(p.unlockedIds) ? new Set(p.unlockedIds).size : 0;
      const idx = Number(p.lastQuestionIndex) || 0;
      return unlocked > 0 || idx > 0;
    })
    .sort((a, b) => parseTimestampMs(b.prog.updatedAt) - parseTimestampMs(a.prog.updatedAt));

  if (activeReaders.length > 0) {
    const { item, prog } = activeReaders[0];
    const total = Math.max(0, Number(item.questionCount) || 0);
    const unlockedCount = Array.isArray(prog.unlockedIds) ? new Set(prog.unlockedIds).size : 0;
    const readCount = total > 0 ? Math.min(total, unlockedCount) : unlockedCount;
    const lastIdx = Math.max(0, Math.floor(Number(prog.lastQuestionIndex) || 0));
    const currentQ = total > 0 ? Math.min(total, lastIdx + 1) : lastIdx + 1;
    const pctBase = Math.max(readCount, Math.min(total, lastIdx + 1));
    const progressPct = total > 0 ? Math.min(100, Math.round((pctBase / total) * 100)) : 0;

    entries.push({
      kind: 'reader',
      item,
      subjectLabel: getSubjectDisplayLabel(item.subject || ''),
      badgeLabel: 'Study Reader',
      title: String(item.title || 'Untitled Study Pack'),
      subtitle: total > 0 ? `Q${currentQ} of ${total} · ${readCount} read` : `Q${currentQ} · ${readCount} read`,
      progressPct,
      ctaLabel: 'Resume',
      updatedAtMs: parseTimestampMs(prog.updatedAt),
    });
  }

  // 3. Most recently studied Recall Deck
  const recallItems = items.filter((it) => isRecallItem(it));
  const activeRecalls = recallItems
    .map((it) => ({ item: it, prog: recallProgress[it.id] }))
    .filter((pair) => {
      const p = pair.prog;
      if (!p) return false;
      const mastered = Array.isArray(p.masteredIds) ? p.masteredIds.length : 0;
      const forgot = Array.isArray(p.forgotIds) ? p.forgotIds.length : 0;
      const cardStates = p.cardStates && typeof p.cardStates === 'object' ? Object.keys(p.cardStates).length : 0;
      return mastered > 0 || forgot > 0 || cardStates > 0 || Boolean(p.lastChapterId);
    })
    .sort((a, b) => parseTimestampMs(b.prog.updatedAt) - parseTimestampMs(a.prog.updatedAt));

  if (activeRecalls.length > 0) {
    const { item, prog } = activeRecalls[0];
    const total = Math.max(0, Number(item.cardCount) || 0);
    const masteredCount = Array.isArray(prog.masteredIds) ? new Set(prog.masteredIds).size : 0;
    const progressPct = total > 0 ? Math.min(100, Math.round((masteredCount / total) * 100)) : 0;

    entries.push({
      kind: 'recall',
      item,
      subjectLabel: getSubjectDisplayLabel(item.subject || ''),
      badgeLabel: 'Recall Deck',
      title: String(item.title || 'Untitled Recall Deck'),
      subtitle: total > 0 ? `${masteredCount} / ${total} mastered` : `${masteredCount} mastered`,
      progressPct,
      ctaLabel: 'Resume',
      updatedAtMs: parseTimestampMs(prog.updatedAt),
    });
  }

  return entries.slice(0, 3);
}

export interface SubjectCategoryTab {
  id: 'all' | SubFolderId;
  label: string;
  count: number;
}

/**
 * Returns inline segmented category pills for a subject view:
 * "All" plus only the sub-folder categories that contain at least 1 item.
 */
export function buildSubjectCategoryTabs(
  items: WorkspaceManifestItem[],
  subjectId: string,
): SubjectCategoryTab[] {
  const normTarget = normalizeWorkspaceSubject(subjectId);
  const counts: Record<SubFolderId, number> = {
    'test-papers': 0,
    'kpps-drills': 0,
    'study-reader': 0,
    'recall-decks': 0,
  };

  let total = 0;
  for (const item of Array.isArray(items) ? items : []) {
    if (!item || typeof item !== 'object') continue;
    if (normalizeWorkspaceSubject(item.subject) !== normTarget) continue;
    counts[classifyItemSubFolder(item)] += 1;
    total += 1;
  }

  const tabs: SubjectCategoryTab[] = [{ id: 'all', label: 'All', count: total }];
  for (const meta of SUB_FOLDER_METAS) {
    if (counts[meta.id] > 0) {
      tabs.push({ id: meta.id, label: meta.label, count: counts[meta.id] });
    }
  }
  return tabs;
}

/**
 * Returns a clean, non-LaTeX label for Starred sidebar rows (PYQ tag or quiet subject fallback).
 */
export function formatStarredRowBadge(bookmark: {
  pyqTag?: string | null;
  subject?: string | null;
  testTitle?: string | null;
}): string {
  const raw = String(bookmark?.pyqTag || '').trim();
  if (raw && !/[\\${}]/.test(raw) && raw.length <= 44) {
    return raw;
  }
  const sub = String(bookmark?.subject || '').trim();
  if (sub && sub !== 'All') return sub;
  return 'Saved';
}

/* ==========================================================================
   Virtual Folders (Manifest v2) & Video Solution URL Helpers
   ========================================================================== */

export interface VirtualFolder {
  id: string;
  name: string;
  parentId: string | null;
  parentSubject?: string;
  color?: string;
}

export interface ManifestDocument {
  version: number;
  folders: VirtualFolder[];
  items: WorkspaceManifestItem[];
  folderLabels?: Record<string, string>;
}

export interface FolderResolutionResult {
  folders: VirtualFolder[];
  folderId: string | null;
  folderPath: string;
  createdCount: number;
}

export interface FileManagerTarget {
  parentId?: string | null;
  folderId?: string | null;
  subject?: string | null;
  parentSubject?: string | null;
}

export interface FileManagerHistorySnapshot {
  folders: VirtualFolder[];
  items: WorkspaceManifestItem[];
  folderLabels: Record<string, string>;
  label: string;
}

function normalizeFolderLabelsMap(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const key = String(k || '').trim();
    const val = String(v ?? '').trim().replace(/\//g, ' ').replace(/\s+/g, ' ').slice(0, 100);
    if (key && val) out[key] = val;
  }
  return out;
}

function makeFolderSlugId(name: string, existingIds: Set<string>): string {
  const base =
    String(name || 'folder')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 36) || 'folder';
  let candidate = `fld-${base}`;
  let i = 2;
  while (existingIds.has(candidate)) {
    candidate = `fld-${base}-${i}`;
    i += 1;
  }
  return candidate;
}

/**
 * Safely parses a JSON manifest in either legacy flat-array format ([...])
 * or upgraded v2 object format ({ version: 2, folders: [...], items: [...] }).
 */
export function normalizeManifestDocument(raw: unknown): ManifestDocument {
  if (Array.isArray(raw)) {
    return {
      version: 2,
      folders: [],
      items: raw.filter((it): it is WorkspaceManifestItem => Boolean(it && typeof it === 'object')),
    };
  }
  if (!raw || typeof raw !== 'object') {
    return { version: 2, folders: [], items: [] };
  }
  const obj = raw as Record<string, unknown>;
  const rawItems = Array.isArray(obj.items) ? obj.items : [];
  const rawFolders = Array.isArray(obj.folders) ? obj.folders : [];

  const seenFolderIds = new Set<string>();
  const folders: VirtualFolder[] = [];
  for (const entry of rawFolders) {
    if (!entry || typeof entry !== 'object') continue;
    const f = entry as Record<string, unknown>;
    const id = String(f.id || '').trim();
    const name = String(f.name || '').trim();
    if (!id || !name || seenFolderIds.has(id)) continue;
    const parentIdRaw = f.parentId === null || f.parentId === undefined ? '' : String(f.parentId).trim();
    const parentId = parentIdRaw && parentIdRaw !== id ? parentIdRaw : null;
    const color = typeof f.color === 'string' && f.color.trim() ? f.color.trim() : undefined;
    const parentSubject =
      typeof f.parentSubject === 'string' && f.parentSubject.trim()
        ? normalizeWorkspaceSubject(f.parentSubject)
        : undefined;
    seenFolderIds.add(id);
    folders.push({
      id,
      name,
      parentId,
      ...(parentSubject && parentSubject !== 'Other' ? { parentSubject } : {}),
      ...(color ? { color } : {}),
    });
  }

  // Prune dangling parentIds and enforce max depth of 2 levels
  const byId = new Map<string, VirtualFolder>(folders.map((f) => [f.id, f]));
  const normalizedFolders: VirtualFolder[] = folders.map((f) => {
    if (!f.parentId || !byId.has(f.parentId)) {
      return { ...f, parentId: null };
    }
    const parent = byId.get(f.parentId)!;
    if (parent.parentId && byId.has(parent.parentId)) {
      // Clamp 3rd-level folder back to root parent
      return { ...f, parentId: parent.parentId };
    }
    return f;
  });

  const validFolderIds = new Set(normalizedFolders.map((f) => f.id));
  const items: WorkspaceManifestItem[] = rawItems
    .filter((it): it is WorkspaceManifestItem => Boolean(it && typeof it === 'object'))
    .map((it) => {
      const fId = typeof it.folderId === 'string' ? it.folderId.trim() : '';
      if (!fId || !validFolderIds.has(fId)) {
        const { folderId: _removedId, folderPath: _removedPath, ...rest } = it;
        return rest;
      }
      return {
        ...it,
        folderId: fId,
        folderPath: buildFolderPathLabel(normalizedFolders, fId),
      };
    });

  const folderLabels = normalizeFolderLabelsMap(obj.folderLabels);
  const hasLabels = Object.keys(folderLabels).length > 0;

  return {
    version: 2,
    folders: normalizedFolders,
    items,
    ...(hasLabels ? { folderLabels } : {}),
  };
}

/**
 * Serializes folders + items (+ optional folderLabels) into manifest.json payload.
 * Uses { version: 2, folders, items, folderLabels? } when folders/labels exist (keeping backward compatibility).
 */
export function serializeManifestDocument(
  folders: VirtualFolder[],
  items: WorkspaceManifestItem[],
  folderLabels?: Record<string, string>,
): ManifestDocument | WorkspaceManifestItem[] {
  const cleanFolders = Array.isArray(folders) ? folders : [];
  const cleanItems = Array.isArray(items) ? items : [];
  const cleanLabels = normalizeFolderLabelsMap(folderLabels);
  const hasLabels = Object.keys(cleanLabels).length > 0;
  if (cleanFolders.length === 0 && !hasLabels && !cleanItems.some((it) => it && it.folderId)) {
    return cleanItems;
  }
  return {
    version: 2,
    folders: cleanFolders,
    items: cleanItems,
    ...(hasLabels ? { folderLabels: cleanLabels } : {}),
  };
}

/**
 * Splits a folder path string on "/" and limits to max 2 levels: Parent / Subfolder.
 */
export function parseFolderPathSegments(rawPath: string | null | undefined): string[] {
  if (typeof rawPath !== 'string') return [];
  return rawPath
    .split('/')
    .map((seg) => seg.trim())
    .filter(Boolean)
    .slice(0, 2);
}

/**
 * Builds the human-readable folder path (e.g., "Physics/Top Selective PYQs").
 */
export function buildFolderPathLabel(folders: VirtualFolder[], folderId: string | null | undefined): string {
  if (!folderId) return '';
  const byId = new Map<string, VirtualFolder>((folders || []).map((f) => [f.id, f]));
  const current = byId.get(String(folderId));
  if (!current) return '';
  if (current.parentId && byId.has(current.parentId)) {
    return `${byId.get(current.parentId)!.name}/${current.name}`;
  }
  return current.name;
}

/**
 * Returns direct child folders of parentId (pass null for root folders).
 */
export function getChildFolders(
  folders: VirtualFolder[],
  parentId: string | null,
): VirtualFolder[] {
  const target = parentId || null;
  return (Array.isArray(folders) ? folders : []).filter((f) => (f.parentId || null) === target);
}

/**
 * Counts how many items sit inside a folder OR any of its direct child subfolders.
 */
export function getFolderSubtreeIds(folders: VirtualFolder[], folderId: string): Set<string> {
  const ids = new Set<string>([folderId]);
  for (const child of getChildFolders(folders, folderId)) {
    ids.add(child.id);
  }
  return ids;
}

export function getFolderSubtreeItemCount(
  folders: VirtualFolder[],
  items: WorkspaceManifestItem[],
  folderId: string,
): number {
  const subtree = getFolderSubtreeIds(folders, folderId);
  return (Array.isArray(items) ? items : []).filter((it) => it && it.folderId && subtree.has(String(it.folderId))).length;
}

export function getFolderDirectItemCount(
  items: WorkspaceManifestItem[],
  folderId: string,
): number {
  return (Array.isArray(items) ? items : []).filter((it) => it && String(it.folderId || '') === folderId).length;
}

/**
 * Idempotently resolves or creates up to a 2-level virtual folder path (e.g. "Physics/Top Selective PYQs").
 * Sibling matching is case-insensitive so existing folders are never duplicated.
 */
export function ensureVirtualFolderPath(
  existingFolders: VirtualFolder[],
  rawFolderPath: string | null | undefined,
  defaultColor?: string,
): FolderResolutionResult {
  const segments = parseFolderPathSegments(rawFolderPath);
  const nextFolders = (Array.isArray(existingFolders) ? existingFolders : []).map((f) => ({ ...f }));
  if (segments.length === 0) {
    return { folders: nextFolders, folderId: null, folderPath: '', createdCount: 0 };
  }

  const existingIds = new Set(nextFolders.map((f) => f.id));
  let parentId: string | null = null;
  let createdCount = 0;

  for (let i = 0; i < segments.length; i++) {
    const segName = segments[i];
    const segLow = segName.toLowerCase();
    const segSubject = i === 0 ? normalizeWorkspaceSubject(segName) : 'Other';
    const parentFolder = parentId ? nextFolders.find((f) => f.id === parentId) : undefined;
    const parentSubj = parentFolder ? normalizeWorkspaceSubject(parentFolder.name) : 'Other';
    const match = nextFolders.find((f) => {
      if ((f.parentId || null) === parentId) {
        if (f.name.trim().toLowerCase() === segLow) return true;
        if (i === 0 && segSubject !== 'Other' && normalizeWorkspaceSubject(f.name) === segSubject) {
          return true;
        }
      }
      if (
        i === 1 &&
        parentSubj !== 'Other' &&
        f.parentSubject &&
        normalizeWorkspaceSubject(f.parentSubject) === parentSubj &&
        f.name.trim().toLowerCase() === segLow
      ) {
        return true;
      }
      return false;
    });
    if (match) {
      parentId = match.id;
      continue;
    }
    const newId = makeFolderSlugId(
      parentId ? `${parentFolder?.name || ''}-${segName}` : segName,
      existingIds,
    );
    existingIds.add(newId);
    const inferredSubject =
      i === 1 && parentFolder
        ? normalizeWorkspaceSubject(parentFolder.name)
        : undefined;
    const created: VirtualFolder = {
      id: newId,
      name: segName,
      parentId,
      ...(inferredSubject && inferredSubject !== 'Other' ? { parentSubject: inferredSubject } : {}),
      ...(defaultColor && i === 0 ? { color: defaultColor } : {}),
    };
    nextFolders.push(created);
    parentId = newId;
    createdCount += 1;
  }

  return {
    folders: nextFolders,
    folderId: parentId,
    folderPath: buildFolderPathLabel(nextFolders, parentId),
    createdCount,
  };
}

export interface BatchFolderAssignmentResult {
  folders: VirtualFolder[];
  items: WorkspaceManifestItem[];
  createdFolderCount: number;
  targetFolderPaths: string[];
}

/**
 * Resolves folder assignments for a bulk batch of uploaded manifest items in memory
 * so the entire batch merges into manifest.json in a single atomic PUT commit.
 * - Matches existing folders case-insensitively and trimmed (zero duplicate subfolders).
 * - Does NOT create any folder for items lacking a non-empty folderPath.
 */
export function resolveBatchFolderAssignments(
  existingFolders: VirtualFolder[],
  pendingItems: WorkspaceManifestItem[],
): BatchFolderAssignmentResult {
  let nextFolders = (Array.isArray(existingFolders) ? existingFolders : []).map((f) => ({ ...f }));
  let createdFolderCount = 0;
  const seenTargets = new Set<string>();
  const targetFolderPaths: string[] = [];

  const resolvedItems = (Array.isArray(pendingItems) ? pendingItems : []).map((rawItem) => {
    if (!rawItem || typeof rawItem !== 'object') return rawItem;
    const rawPath = typeof rawItem.folderPath === 'string' ? rawItem.folderPath.trim() : '';
    if (!rawPath) {
      const { folderPath: _fp, ...clean } = rawItem;
      return clean;
    }
    const res = ensureVirtualFolderPath(nextFolders, rawPath);
    nextFolders = res.folders;
    createdFolderCount += res.createdCount;
    if (res.folderId) {
      if (res.folderPath && !seenTargets.has(res.folderPath)) {
        seenTargets.add(res.folderPath);
        targetFolderPaths.push(res.folderPath);
      }
      return {
        ...rawItem,
        folderId: res.folderId,
        folderPath: res.folderPath,
      };
    }
    const { folderPath: _fp, ...clean } = rawItem;
    return clean;
  });

  return {
    folders: nextFolders,
    items: resolvedItems,
    createdFolderCount,
    targetFolderPaths,
  };
}

/**
 * Formats a concise, readable summary toast for bulk JSON uploads.
 */
export function formatUploadBatchSummary(
  uploadedCount: number,
  totalCount: number,
  skippedCount: number,
  targetFolderPaths: string[] = [],
): string {
  const uniquePaths = Array.from(new Set(targetFolderPaths.filter(Boolean)));
  const destSuffix =
    uniquePaths.length === 1
      ? ` into ${uniquePaths[0].replace(/\//g, ' › ')}`
      : uniquePaths.length > 1
        ? ` across ${uniquePaths.length} folders`
        : '';
  const skipSuffix = skippedCount > 0 ? ` · ${skippedCount} skipped` : '';
  return `✓ Uploaded ${uploadedCount}/${totalCount} ${totalCount === 1 ? 'file' : 'files'}${destSuffix}${skipSuffix}`;
}

/**
 * Creates a single virtual folder manually (max 2 levels deep, unique sibling name).
 */
export function createVirtualFolder(
  existingFolders: VirtualFolder[],
  name: string,
  parentId: string | null,
  color?: string,
): { ok: boolean; error?: string; folders: VirtualFolder[]; created?: VirtualFolder } {
  const cleanName = String(name || '').trim().replace(/\//g, ' ').replace(/\s+/g, ' ');
  if (!cleanName) {
    return { ok: false, error: 'Folder name cannot be empty.', folders: existingFolders };
  }
  const safeParentId = parentId ? String(parentId).trim() : null;
  const list = (Array.isArray(existingFolders) ? existingFolders : []).map((f) => ({ ...f }));
  if (safeParentId) {
    const parent = list.find((f) => f.id === safeParentId);
    if (!parent) {
      return { ok: false, error: 'Parent folder not found.', folders: list };
    }
    if (parent.parentId) {
      return { ok: false, error: 'Folders can only be nested up to 2 levels deep.', folders: list };
    }
  }
  const dup = list.find(
    (f) => (f.parentId || null) === safeParentId && f.name.trim().toLowerCase() === cleanName.toLowerCase(),
  );
  if (dup) {
    return { ok: false, error: `A folder named "${dup.name}" already exists here.`, folders: list };
  }
  const existingIds = new Set(list.map((f) => f.id));
  const prefix = safeParentId ? `${list.find((f) => f.id === safeParentId)?.name || ''}-${cleanName}` : cleanName;
  const created: VirtualFolder = {
    id: makeFolderSlugId(prefix, existingIds),
    name: cleanName,
    parentId: safeParentId,
    ...(color ? { color } : {}),
  };
  list.push(created);
  return { ok: true, folders: list, created };
}

/**
 * Renames a virtual folder and refreshes cached folderPath strings on affected items.
 */
export function renameVirtualFolder(
  existingFolders: VirtualFolder[],
  existingItems: WorkspaceManifestItem[],
  folderId: string,
  newName: string,
): { ok: boolean; error?: string; folders: VirtualFolder[]; items: WorkspaceManifestItem[] } {
  const cleanName = String(newName || '').trim().replace(/\//g, ' ').replace(/\s+/g, ' ');
  if (!cleanName) {
    return { ok: false, error: 'Folder name cannot be empty.', folders: existingFolders, items: existingItems };
  }
  const target = (existingFolders || []).find((f) => f.id === folderId);
  if (!target) {
    return { ok: false, error: 'Folder not found.', folders: existingFolders, items: existingItems };
  }
  const dup = existingFolders.find(
    (f) =>
      f.id !== folderId &&
      (f.parentId || null) === (target.parentId || null) &&
      f.name.trim().toLowerCase() === cleanName.toLowerCase(),
  );
  if (dup) {
    return { ok: false, error: `A folder named "${dup.name}" already exists here.`, folders: existingFolders, items: existingItems };
  }
  const folders = existingFolders.map((f) => (f.id === folderId ? { ...f, name: cleanName } : { ...f }));
  const items = existingItems.map((it) => {
    if (!it || !it.folderId) return it;
    return { ...it, folderPath: buildFolderPathLabel(folders, String(it.folderId)) };
  });
  return { ok: true, folders, items };
}

/**
 * Safely deletes a virtual folder:
 * - NEVER deletes any test/pack/deck inside it.
 * - Moves contained items up one level (to parentId, or clears folderId back to default subject view).
 * - Promotes any direct child subfolders up to parentId (or root null).
 */
export function deleteVirtualFolderSafe(
  existingFolders: VirtualFolder[],
  existingItems: WorkspaceManifestItem[],
  folderId: string,
): { folders: VirtualFolder[]; items: WorkspaceManifestItem[]; movedItemCount: number } {
  const target = (existingFolders || []).find((f) => f.id === folderId);
  if (!target) {
    return { folders: existingFolders || [], items: existingItems || [], movedItemCount: 0 };
  }
  const fallbackParentId = target.parentId || null;
  const folders = (existingFolders || [])
    .filter((f) => f.id !== folderId)
    .map((f) => (f.parentId === folderId ? { ...f, parentId: fallbackParentId } : { ...f }));

  let movedItemCount = 0;
  const items = (existingItems || []).map((it) => {
    if (!it) return it;
    if (String(it.folderId || '') === folderId) {
      movedItemCount += 1;
      if (fallbackParentId) {
        return {
          ...it,
          folderId: fallbackParentId,
          folderPath: buildFolderPathLabel(folders, fallbackParentId),
        };
      }
      const { folderId: _removedId, folderPath: _removedPath, ...rest } = it;
      return rest;
    }
    if (it.folderId) {
      return { ...it, folderPath: buildFolderPathLabel(folders, String(it.folderId)) };
    }
    return it;
  });

  return { folders, items, movedItemCount };
}

/**
 * Reassigns an item to a target virtual folder (or null to return it to default subject view).
 */
export function moveItemToFolder(
  folders: VirtualFolder[],
  items: WorkspaceManifestItem[],
  itemId: string,
  targetFolderId: string | null,
): WorkspaceManifestItem[] {
  const validTarget =
    targetFolderId && folders.some((f) => f.id === targetFolderId) ? targetFolderId : null;
  const pathLabel = validTarget ? buildFolderPathLabel(folders, validTarget) : '';
  return (items || []).map((it) => {
    if (!it || it.id !== itemId) return it;
    if (!validTarget) {
      const { folderId: _removedId, folderPath: _removedPath, ...rest } = it;
      return rest;
    }
    return { ...it, folderId: validTarget, folderPath: pathLabel };
  });
}

/* ==========================================================================
   Owner Mode OS File Manager Helpers (Rename, Cut, Copy, Paste, Undo, Redo)
   ========================================================================== */

export function getFolderDisplayLabel(
  folderLabels: Record<string, string> | null | undefined,
  key: string,
  fallback: string,
): string {
  if (!folderLabels || typeof folderLabels !== 'object') return fallback;
  const custom = String(folderLabels[key] ?? '').trim();
  return custom || fallback;
}

export function setFolderDisplayLabel(
  folderLabels: Record<string, string> | null | undefined,
  key: string,
  newLabel: string,
  defaultLabel?: string,
): Record<string, string> {
  const next = normalizeFolderLabelsMap(folderLabels);
  const cleanKey = String(key || '').trim();
  if (!cleanKey) return next;
  const cleanVal = String(newLabel || '').trim().replace(/\//g, ' ').replace(/\s+/g, ' ').slice(0, 100);
  if (!cleanVal || (defaultLabel && cleanVal.toLowerCase() === defaultLabel.trim().toLowerCase())) {
    delete next[cleanKey];
  } else {
    next[cleanKey] = cleanVal;
  }
  return next;
}

export function renameManifestItem(
  items: WorkspaceManifestItem[],
  itemId: string,
  newTitle: string,
): { ok: boolean; error?: string; items: WorkspaceManifestItem[] } {
  const cleanTitle = String(newTitle || '').trim().replace(/\s+/g, ' ');
  if (!cleanTitle) {
    return { ok: false, error: 'Title cannot be empty.', items: items || [] };
  }
  let found = false;
  const next = (items || []).map((it) => {
    if (!it || it.id !== itemId) return it;
    found = true;
    return { ...it, title: cleanTitle };
  });
  if (!found) {
    return { ok: false, error: 'Item not found.', items: items || [] };
  }
  return { ok: true, items: next };
}

export function isFilePathShared(
  items: WorkspaceManifestItem[],
  targetPath: string | null | undefined,
  excludeItemId?: string | null,
): boolean {
  const norm = String(targetPath || '').trim().replace(/^\.?\//, '').toLowerCase();
  if (!norm) return false;
  return (items || []).some((it) => {
    if (!it) return false;
    if (excludeItemId && it.id === excludeItemId) return false;
    const p = String(it.path || '').trim().replace(/^\.?\//, '').toLowerCase();
    return p === norm;
  });
}

function makeUniqueCopyName(baseName: string, existingNamesLower: Set<string>): string {
  const clean = String(baseName || 'Untitled').trim().replace(/\s+\(Copy(?:\s+\d+)?\)$/i, '') || 'Untitled';
  let candidate = `${clean} (Copy)`;
  let idx = 2;
  while (existingNamesLower.has(candidate.toLowerCase())) {
    candidate = `${clean} (Copy ${idx})`;
    idx += 1;
  }
  return candidate;
}

export function moveManifestItemToTarget(
  folders: VirtualFolder[],
  items: WorkspaceManifestItem[],
  itemId: string,
  target: FileManagerTarget,
): { ok: boolean; error?: string; items: WorkspaceManifestItem[] } {
  const src = (items || []).find((it) => it && it.id === itemId);
  if (!src) {
    return { ok: false, error: 'Item not found.', items: items || [] };
  }
  const rawFolderId = target && target.folderId ? String(target.folderId).trim() : null;
  const validFolder = rawFolderId ? (folders || []).find((f) => f.id === rawFolderId) : undefined;
  if (rawFolderId && !validFolder) {
    return { ok: false, error: 'Destination folder not found.', items: items || [] };
  }
  const targetSubject =
    target && target.subject
      ? normalizeWorkspaceSubject(target.subject)
      : validFolder && validFolder.parentSubject
        ? normalizeWorkspaceSubject(validFolder.parentSubject)
        : null;

  const pathLabel = validFolder ? buildFolderPathLabel(folders, validFolder.id) : '';
  const next = (items || []).map((it) => {
    if (!it || it.id !== itemId) return it;
    const updated: WorkspaceManifestItem = { ...it };
    if (targetSubject && targetSubject !== 'Other') {
      updated.subject = targetSubject;
    }
    if (validFolder) {
      updated.folderId = validFolder.id;
      updated.folderPath = pathLabel;
    } else {
      delete updated.folderId;
      delete updated.folderPath;
    }
    return updated;
  });
  return { ok: true, items: next };
}

export function duplicateManifestItem(
  folders: VirtualFolder[],
  items: WorkspaceManifestItem[],
  itemId: string,
  target: FileManagerTarget,
  newId: string,
  nowIso: string = new Date().toISOString(),
): { ok: boolean; error?: string; items: WorkspaceManifestItem[]; created?: WorkspaceManifestItem } {
  const src = (items || []).find((it) => it && it.id === itemId);
  if (!src) {
    return { ok: false, error: 'Item not found.', items: items || [] };
  }
  const rawFolderId = target && target.folderId ? String(target.folderId).trim() : null;
  const validFolder = rawFolderId ? (folders || []).find((f) => f.id === rawFolderId) : undefined;
  if (rawFolderId && !validFolder) {
    return { ok: false, error: 'Destination folder not found.', items: items || [] };
  }
  const targetSubject =
    target && target.subject
      ? normalizeWorkspaceSubject(target.subject)
      : validFolder && validFolder.parentSubject
        ? normalizeWorkspaceSubject(validFolder.parentSubject)
        : null;

  const sameBucketNames = new Set(
    (items || [])
      .filter((it) => {
        if (!it) return false;
        if (validFolder) return String(it.folderId || '') === validFolder.id;
        return !it.folderId && normalizeWorkspaceSubject(it.subject) === (targetSubject || normalizeWorkspaceSubject(src.subject));
      })
      .map((it) => String(it.title || '').trim().toLowerCase()),
  );

  const srcTitle = String(src.title || src.filename || 'Untitled').trim();
  const nextTitle = makeUniqueCopyName(srcTitle, sameBucketNames);
  const copy: WorkspaceManifestItem = {
    ...src,
    id: newId,
    title: nextTitle,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  if (targetSubject && targetSubject !== 'Other') {
    copy.subject = targetSubject;
  }
  if (validFolder) {
    copy.folderId = validFolder.id;
    copy.folderPath = buildFolderPathLabel(folders, validFolder.id);
  } else {
    delete copy.folderId;
    delete copy.folderPath;
  }
  return { ok: true, items: [copy, ...(items || [])], created: copy };
}

export function moveVirtualFolderToTarget(
  folders: VirtualFolder[],
  items: WorkspaceManifestItem[],
  folderId: string,
  target: FileManagerTarget,
): { ok: boolean; error?: string; folders: VirtualFolder[]; items: WorkspaceManifestItem[] } {
  const list = (Array.isArray(folders) ? folders : []).map((f) => ({ ...f }));
  const src = list.find((f) => f.id === folderId);
  if (!src) {
    return { ok: false, error: 'Folder not found.', folders, items };
  }
  const rawParentId = target && target.parentId ? String(target.parentId).trim() : null;
  const targetParent = rawParentId ? list.find((f) => f.id === rawParentId) : undefined;
  if (rawParentId && !targetParent) {
    return { ok: false, error: 'Destination folder not found.', folders, items };
  }
  if (rawParentId === folderId) {
    return { ok: false, error: 'Cannot move a folder into itself.', folders, items };
  }
  const children = list.filter((f) => f.parentId === folderId);
  if (targetParent) {
    if (targetParent.parentId === folderId) {
      return { ok: false, error: 'Cannot move a folder into its own subfolder.', folders, items };
    }
    if (targetParent.parentId) {
      return { ok: false, error: 'Folders can only be nested up to 2 levels deep.', folders, items };
    }
    if (children.length > 0) {
      return { ok: false, error: 'This folder already has subfolders and cannot be nested deeper.', folders, items };
    }
  }

  const nextParentSubject =
    target && target.parentSubject && normalizeWorkspaceSubject(target.parentSubject) !== 'Other'
      ? normalizeWorkspaceSubject(target.parentSubject)
      : targetParent && targetParent.parentSubject
        ? normalizeWorkspaceSubject(targetParent.parentSubject)
        : targetParent && normalizeWorkspaceSubject(targetParent.name) !== 'Other'
          ? normalizeWorkspaceSubject(targetParent.name)
          : null;

  const dup = list.find((f) => {
    if (f.id === folderId) return false;
    const sameParent = (f.parentId || null) === (rawParentId || null);
    const sameSub = (f.parentSubject || null) === (nextParentSubject || null);
    return sameParent && sameSub && f.name.trim().toLowerCase() === src.name.trim().toLowerCase();
  });
  if (dup) {
    return { ok: false, error: `A folder named "${dup.name}" already exists there.`, folders, items };
  }

  const nextFolders = list.map((f) => {
    if (f.id !== folderId) return f;
    const updated: VirtualFolder = { ...f, parentId: rawParentId || null };
    if (nextParentSubject) {
      updated.parentSubject = nextParentSubject;
    } else {
      delete updated.parentSubject;
    }
    return updated;
  });

  const nextItems = (items || []).map((it) => {
    if (!it || !it.folderId) return it;
    const updated: WorkspaceManifestItem = {
      ...it,
      folderPath: buildFolderPathLabel(nextFolders, String(it.folderId)),
    };
    if (String(it.folderId) === folderId && nextParentSubject) {
      updated.subject = nextParentSubject;
    }
    return updated;
  });
  return { ok: true, folders: nextFolders, items: nextItems };
}

export function duplicateVirtualFolderToTarget(
  folders: VirtualFolder[],
  items: WorkspaceManifestItem[],
  folderId: string,
  target: FileManagerTarget,
  idGen: (prefix: string) => string,
  nowIso: string = new Date().toISOString(),
): {
  ok: boolean;
  error?: string;
  folders: VirtualFolder[];
  items: WorkspaceManifestItem[];
  created?: VirtualFolder;
} {
  const list = (Array.isArray(folders) ? folders : []).map((f) => ({ ...f }));
  const src = list.find((f) => f.id === folderId);
  if (!src) {
    return { ok: false, error: 'Folder not found.', folders, items };
  }
  const rawParentId = target && target.parentId ? String(target.parentId).trim() : null;
  const targetParent = rawParentId ? list.find((f) => f.id === rawParentId) : undefined;
  if (rawParentId && !targetParent) {
    return { ok: false, error: 'Destination folder not found.', folders, items };
  }
  if (targetParent && targetParent.parentId) {
    return { ok: false, error: 'Folders can only be nested up to 2 levels deep.', folders, items };
  }

  const nextParentSubject =
    target && target.parentSubject && normalizeWorkspaceSubject(target.parentSubject) !== 'Other'
      ? normalizeWorkspaceSubject(target.parentSubject)
      : targetParent && targetParent.parentSubject
        ? normalizeWorkspaceSubject(targetParent.parentSubject)
        : targetParent && normalizeWorkspaceSubject(targetParent.name) !== 'Other'
          ? normalizeWorkspaceSubject(targetParent.name)
          : null;

  const siblingNames = new Set(
    list
      .filter((f) => (f.parentId || null) === (rawParentId || null) && (f.parentSubject || null) === (nextParentSubject || null))
      .map((f) => f.name.trim().toLowerCase()),
  );
  const existingIds = new Set(list.map((f) => f.id));
  const copyName = makeUniqueCopyName(src.name, siblingNames);
  const newFolderId = makeFolderSlugId(
    targetParent ? `${targetParent.name}-${copyName}` : copyName,
    existingIds,
  );
  existingIds.add(newFolderId);

  const createdRoot: VirtualFolder = {
    id: newFolderId,
    name: copyName,
    parentId: rawParentId || null,
    ...(nextParentSubject ? { parentSubject: nextParentSubject } : {}),
    ...(src.color ? { color: src.color } : {}),
  };

  const folderIdMap = new Map<string, string>([[src.id, createdRoot.id]]);
  const addedFolders: VirtualFolder[] = [createdRoot];

  // Only clone direct child subfolders when pasting at root level (max depth 2)
  if (!rawParentId) {
    for (const ch of list.filter((f) => f.parentId === src.id)) {
      const chId = makeFolderSlugId(`${copyName}-${ch.name}`, existingIds);
      existingIds.add(chId);
      const chCopy: VirtualFolder = {
        id: chId,
        name: ch.name,
        parentId: createdRoot.id,
        ...(nextParentSubject ? { parentSubject: nextParentSubject } : ch.parentSubject ? { parentSubject: ch.parentSubject } : {}),
        ...(ch.color ? { color: ch.color } : {}),
      };
      folderIdMap.set(ch.id, chId);
      addedFolders.push(chCopy);
    }
  }

  const nextFolders = [...list, ...addedFolders];
  const copiedItems: WorkspaceManifestItem[] = [];
  for (const it of items || []) {
    if (!it || !it.folderId) continue;
    const mappedFolderId = folderIdMap.get(String(it.folderId));
    if (!mappedFolderId) continue;
    const clone: WorkspaceManifestItem = {
      ...it,
      id: idGen(it.kind === 'recall-deck' ? 'recall' : it.kind === 'study-pack' ? 'pack' : 'test'),
      folderId: mappedFolderId,
      folderPath: buildFolderPathLabel(nextFolders, mappedFolderId),
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    if (nextParentSubject) {
      clone.subject = nextParentSubject;
    }
    copiedItems.push(clone);
  }

  return {
    ok: true,
    folders: nextFolders,
    items: [...copiedItems, ...(items || [])],
    created: createdRoot,
  };
}

export function cloneHistorySnapshot(snapshot: FileManagerHistorySnapshot): FileManagerHistorySnapshot {
  return {
    label: String(snapshot.label || 'Change'),
    folders: (Array.isArray(snapshot.folders) ? snapshot.folders : []).map((f) => ({ ...f })),
    items: (Array.isArray(snapshot.items) ? snapshot.items : []).map((it) => ({ ...it })),
    folderLabels: normalizeFolderLabelsMap(snapshot.folderLabels),
  };
}

export function pushHistorySnapshot(
  undoStack: FileManagerHistorySnapshot[],
  _redoStack: FileManagerHistorySnapshot[],
  snapshot: FileManagerHistorySnapshot,
  maxSize = 25,
): { undoStack: FileManagerHistorySnapshot[]; redoStack: FileManagerHistorySnapshot[] } {
  const nextUndo = [...(Array.isArray(undoStack) ? undoStack : []), cloneHistorySnapshot(snapshot)];
  const trimmed = nextUndo.length > maxSize ? nextUndo.slice(nextUndo.length - maxSize) : nextUndo;
  return { undoStack: trimmed, redoStack: [] };
}

export function popUndoSnapshot(
  undoStack: FileManagerHistorySnapshot[],
  redoStack: FileManagerHistorySnapshot[],
  currentSnapshot: FileManagerHistorySnapshot,
  maxSize = 25,
): {
  snapshot: FileManagerHistorySnapshot;
  undoStack: FileManagerHistorySnapshot[];
  redoStack: FileManagerHistorySnapshot[];
} | null {
  if (!Array.isArray(undoStack) || undoStack.length === 0) return null;
  const target = cloneHistorySnapshot(undoStack[undoStack.length - 1]);
  const nextUndo = undoStack.slice(0, -1);
  const nextRedo = [...(Array.isArray(redoStack) ? redoStack : []), cloneHistorySnapshot({ ...currentSnapshot, label: target.label })];
  return {
    snapshot: target,
    undoStack: nextUndo,
    redoStack: nextRedo.length > maxSize ? nextRedo.slice(nextRedo.length - maxSize) : nextRedo,
  };
}

export function popRedoSnapshot(
  undoStack: FileManagerHistorySnapshot[],
  redoStack: FileManagerHistorySnapshot[],
  currentSnapshot: FileManagerHistorySnapshot,
  maxSize = 25,
): {
  snapshot: FileManagerHistorySnapshot;
  undoStack: FileManagerHistorySnapshot[];
  redoStack: FileManagerHistorySnapshot[];
} | null {
  if (!Array.isArray(redoStack) || redoStack.length === 0) return null;
  const target = cloneHistorySnapshot(redoStack[redoStack.length - 1]);
  const nextRedo = redoStack.slice(0, -1);
  const nextUndo = [...(Array.isArray(undoStack) ? undoStack : []), cloneHistorySnapshot({ ...currentSnapshot, label: target.label })];
  return {
    snapshot: target,
    undoStack: nextUndo.length > maxSize ? nextUndo.slice(nextUndo.length - maxSize) : nextUndo,
    redoStack: nextRedo,
  };
}

/**
 * Validates that an optional videoUrl is strictly a valid https:// URL.
 * Empty/omitted values return null cleanly.
 */
export function sanitizeVideoUrl(raw: unknown): string | null {
  if (raw === undefined || raw === null) return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    if (!parsed.hostname) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function isValidHttpsVideoUrl(raw: unknown): boolean {
  return sanitizeVideoUrl(raw) !== null;
}

/**
 * Resolves a question's video solution URL from `videoUrl` (primary) or
 * `youtubeUrl` (fallback alias). Returns a sanitized `https://` URL string
 * or `null` when missing/empty/invalid.
 */
export function resolveQuestionVideoUrl(
  question: { videoUrl?: unknown; youtubeUrl?: unknown } | null | undefined,
): string | null {
  if (!question || typeof question !== 'object') return null;
  const primary = sanitizeVideoUrl(question.videoUrl);
  if (primary) return primary;
  return sanitizeVideoUrl(question.youtubeUrl);
}

/**
 * Strict "If Available, Then Serve" check for question solutions.
 */
export function hasQuestionSolution(question: {
  solutionHtml?: unknown;
  solution?: unknown;
  solutionMethods?: Array<{ html?: unknown; solutionHtml?: unknown; solution?: unknown }> | null;
} | null | undefined): boolean {
  if (!question || typeof question !== 'object') return false;
  if (Array.isArray(question.solutionMethods)) {
    const hasMethod = question.solutionMethods.some((m) => {
      if (!m || typeof m !== 'object') return false;
      const html = String(m.html ?? m.solutionHtml ?? m.solution ?? '').trim();
      return html.length > 0;
    });
    if (hasMethod) return true;
  }
  const direct = String(question.solutionHtml ?? question.solution ?? '').trim();
  return direct.length > 0;
}

/* ==========================================================================
   Upload Queue Destination Preview & Override Helpers
   ========================================================================== */

export interface UploadQueueEntryPreviewInput {
  title?: string;
  subject?: string;
  uploadAs?: string;
  isCbt?: boolean;
  isRecallDeck?: boolean;
  tagsText?: string;
  folderPath?: string;
  folderAutoDetected?: boolean;
}

export interface UploadDestinationOption {
  value: string; // canonical "Subject/Subfolder" or root folder name
  label: string;
  parentLabel: string;
  subFolderLabel: string;
  isSameSubject: boolean;
  folderId: string;
}

export interface UploadDestinationPreview {
  subject: WorkspaceSubjectId;
  subjectLabel: string;
  defaultSubFolderId: SubFolderId;
  defaultSubFolderLabel: string;
  isCustomFolder: boolean;
  folderPath: string;
  parentLabel: string;
  subFolderLabel: string;
  fullLabel: string;
  exists: boolean;
  willCreate: boolean;
  isAutoFromJson: boolean;
  matchedFolderId: string | null;
}

/**
 * Lists existing virtual folders/subfolders available when choosing an upload
 * destination for a given subject. Subfolders under the selected subject come
 * first; other custom root folders and their children follow so nothing is hidden.
 */
export function getAvailableSubfoldersForUpload(
  subjectId: string,
  folders: VirtualFolder[] | null | undefined,
  folderLabels?: Record<string, string> | null,
): UploadDestinationOption[] {
  const safeFolders = Array.isArray(folders) ? folders : [];
  const normSub = normalizeWorkspaceSubject(subjectId);
  const subMeta = WORKSPACE_SUBJECT_FOLDERS.find((s) => s.id === normSub);
  const subDisplayLabel = getFolderDisplayLabel(
    folderLabels,
    `subject:${normSub}`,
    subMeta ? subMeta.label : normSub,
  );
  const customForSub = getCustomSubfoldersForSubject(safeFolders, normSub);
  const seenIds = new Set<string>();
  const out: UploadDestinationOption[] = [];

  for (const cf of customForSub) {
    if (seenIds.has(cf.id)) continue;
    seenIds.add(cf.id);
    const parent = cf.parentId ? safeFolders.find((f) => f.id === cf.parentId) : null;
    const parentName = parent ? parent.name : normSub;
    out.push({
      value: `${parentName}/${cf.name}`,
      label: cf.name,
      parentLabel: subDisplayLabel,
      subFolderLabel: cf.name,
      isSameSubject: true,
      folderId: cf.id,
    });
  }

  for (const f of safeFolders) {
    if (seenIds.has(f.id)) continue;
    const parent = f.parentId ? safeFolders.find((p) => p.id === f.parentId) : null;
    const nmLow = String(f.name || '').trim().toLowerCase();
    const isRootSubjectMirror = !f.parentId && WORKSPACE_SUBJECT_FOLDERS.some(
      (s) => s.id.toLowerCase() === nmLow || s.label.toLowerCase() === nmLow,
    );
    if (isRootSubjectMirror) continue;
    seenIds.add(f.id);
    const value = parent ? `${parent.name}/${f.name}` : f.name;
    const parentDisplay = parent
      ? getFolderDisplayLabel(
          folderLabels,
          `subject:${normalizeWorkspaceSubject(parent.name)}`,
          parent.name,
        )
      : '';
    out.push({
      value,
      label: parent ? `${parentDisplay} › ${f.name}` : f.name,
      parentLabel: parentDisplay,
      subFolderLabel: f.name,
      isSameSubject: false,
      folderId: f.id,
    });
  }

  return out;
}

/**
 * Resolves the exact human-readable folder/subfolder destination preview for
 * a queued upload item, honoring custom `folderLabels`, JSON `"folder"`,
 * subject normalization, upload kind (Mock Test / Study Pack / Recall Deck),
 * and case-insensitive matching against existing virtual folders.
 */
export function resolveUploadDestinationPreview(
  entry: UploadQueueEntryPreviewInput | null | undefined,
  folders: VirtualFolder[] | null | undefined,
  folderLabels?: Record<string, string> | null,
): UploadDestinationPreview {
  const safe = entry || {};
  const safeFolders = Array.isArray(folders) ? folders : [];
  const normSub = normalizeWorkspaceSubject(safe.subject);
  const subMeta = WORKSPACE_SUBJECT_FOLDERS.find((s) => s.id === normSub);
  const subjectLabel = getFolderDisplayLabel(
    folderLabels,
    `subject:${normSub}`,
    subMeta ? subMeta.label : normSub,
  );

  const isRecallDeck = Boolean(safe.isRecallDeck || safe.uploadAs === 'recall-deck');
  const isStudyPack = !isRecallDeck && safe.uploadAs === 'study-pack';
  const tags = String(safe.tagsText || '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);

  const fakeItem: WorkspaceManifestItem = {
    id: '__preview__',
    title: String(safe.title || '').trim(),
    subject: normSub,
    type: isRecallDeck ? 'Recall Deck' : (isStudyPack ? 'Study Pack' : (safe.isCbt ? 'Native CBT' : 'Interactive Test')),
    ...(isRecallDeck ? { kind: 'recall-deck' } : {}),
    ...(isStudyPack ? { kind: 'study-pack' } : {}),
    tags,
  };
  const defaultSubFolderId = classifyItemSubFolder(fakeItem);
  const defaultMeta = getSubFolderMeta(defaultSubFolderId);
  const defaultSubFolderLabel = getFolderDisplayLabel(
    folderLabels,
    `subfolder:${normSub}:${defaultSubFolderId}`,
    defaultMeta.label,
  );

  const segments = parseFolderPathSegments(safe.folderPath);
  if (segments.length === 0) {
    return {
      subject: normSub,
      subjectLabel,
      defaultSubFolderId,
      defaultSubFolderLabel,
      isCustomFolder: false,
      folderPath: '',
      parentLabel: subjectLabel,
      subFolderLabel: defaultSubFolderLabel,
      fullLabel: `${subjectLabel} › ${defaultSubFolderLabel}`,
      exists: true,
      willCreate: false,
      isAutoFromJson: false,
      matchedFolderId: null,
    };
  }

  // Case-insensitive match against existing virtual folders (same logic as ensureVirtualFolderPath)
  const firstLow = segments[0].toLowerCase();
  const rootMatch = safeFolders.find(
    (f) => !f.parentId && String(f.name || '').trim().toLowerCase() === firstLow,
  );

  if (segments.length === 1) {
    const segName = rootMatch ? rootMatch.name : segments[0];
    const isSubMirror = WORKSPACE_SUBJECT_FOLDERS.some(
      (s) => s.id.toLowerCase() === segName.toLowerCase() || s.label.toLowerCase() === segName.toLowerCase(),
    );
    const segDisplay = isSubMirror
      ? getFolderDisplayLabel(folderLabels, `subject:${normalizeWorkspaceSubject(segName)}`, segName)
      : segName;
    return {
      subject: normSub,
      subjectLabel,
      defaultSubFolderId,
      defaultSubFolderLabel,
      isCustomFolder: true,
      folderPath: segName,
      parentLabel: segDisplay,
      subFolderLabel: '',
      fullLabel: segDisplay,
      exists: Boolean(rootMatch),
      willCreate: !rootMatch,
      isAutoFromJson: Boolean(safe.folderAutoDetected),
      matchedFolderId: rootMatch ? rootMatch.id : null,
    };
  }

  const secondLow = segments[1].toLowerCase();
  let parentDisplay = segments[0];
  let matchedChild: VirtualFolder | undefined;
  const parentSubjectNorm = normalizeWorkspaceSubject(segments[0]);
  const parentIsKnownSub = WORKSPACE_SUBJECT_FOLDERS.some(
    (s) => s.id.toLowerCase() === firstLow || s.label.toLowerCase() === firstLow,
  );
  if (parentIsKnownSub) {
    const pm = WORKSPACE_SUBJECT_FOLDERS.find((s) => s.id === parentSubjectNorm);
    parentDisplay = getFolderDisplayLabel(folderLabels, `subject:${parentSubjectNorm}`, pm ? pm.label : segments[0]);
  }
  if (rootMatch) {
    matchedChild = safeFolders.find(
      (f) => f.parentId === rootMatch.id && String(f.name || '').trim().toLowerCase() === secondLow,
    );
  }
  if (!matchedChild && parentIsKnownSub) {
    // Also check subfolders linked via parentSubject (case-insensitive)
    matchedChild = getCustomSubfoldersForSubject(safeFolders, parentSubjectNorm).find(
      (f) => String(f.name || '').trim().toLowerCase() === secondLow,
    );
  }
  const childName = matchedChild ? matchedChild.name : segments[1];
  const canonicalParent = rootMatch ? rootMatch.name : segments[0];

  return {
    subject: normSub,
    subjectLabel,
    defaultSubFolderId,
    defaultSubFolderLabel,
    isCustomFolder: true,
    folderPath: `${canonicalParent}/${childName}`,
    parentLabel: parentDisplay,
    subFolderLabel: childName,
    fullLabel: `${parentDisplay} › ${childName}`,
    exists: Boolean(matchedChild),
    willCreate: !matchedChild,
    isAutoFromJson: Boolean(safe.folderAutoDetected),
    matchedFolderId: matchedChild ? matchedChild.id : null,
  };
}
