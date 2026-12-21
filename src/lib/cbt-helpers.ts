export type TargetedReattemptMode = 'wrong_and_skipped' | 'wrong_only';

export interface QuestionBreakdownItem {
  id: string;
  status: string;
  [key: string]: unknown;
}

export function extractTargetedReattemptIds(
  questionBreakdown: QuestionBreakdownItem[] | undefined | null,
  mode: TargetedReattemptMode,
): string[] {
  if (!Array.isArray(questionBreakdown) || questionBreakdown.length === 0) {
    return [];
  }
  const seen = new Set<string>();
  const out: string[] = [];

  for (const q of questionBreakdown) {
    if (!q || q.id === undefined || q.id === null) continue;
    const id = String(q.id);
    if (seen.has(id)) continue;

    const st = String(q.status || '').toLowerCase();
    const matches =
      mode === 'wrong_only'
        ? st === 'wrong'
        : st === 'wrong' || st === 'unattempted';

    if (matches) {
      seen.add(id);
      out.push(id);
    }
  }

  return out;
}

export function buildBookmarkId(testId: string, qId: string): string {
  return `${String(testId)}__${String(qId)}`;
}

const CORE_BOOKMARK_SUBJECTS = new Set([
  'Physics',
  'Organic',
  'Physical & Inorganic',
  'Maths',
]);

export function resolveBookmarkSubject(
  testSubject: string | undefined,
  questionSection?: string,
): string {
  const sec = String(questionSection || '').toLowerCase();
  if (sec) {
    if (/physics|electrostat|magnet|optics|mechanics|kinematics|thermodyn|waves|modern/i.test(sec)) {
      if (!/chem/i.test(sec)) return 'Physics';
    }
    if (/organic|alkane|alkene|alkyne|aldehyde|ketone|amine|aromatic|goc|isomer|biomolecule|polymer/i.test(sec)) {
      if (!/inorganic/i.test(sec)) return 'Organic';
    }
    if (/inorganic|physical\s*chem|electrochem|equilibrium|kinetics|coordination|periodic|bonding|metallurgy|mole/i.test(sec)) {
      return 'Physical & Inorganic';
    }
    if (/math|calculus|algebra|trigonometry|coordinate|vector|3d|geometry|probability|matrices/i.test(sec)) {
      return 'Maths';
    }
  }
  const sub = String(testSubject || '').trim();
  if (CORE_BOOKMARK_SUBJECTS.has(sub)) return sub;
  return sub || 'Other';
}

export type StarredSortMode = 'by-test' | 'recent';

export interface StarredBookmarkLike {
  id: string;
  testId: string;
  testFilename: string;
  testTitle: string;
  subject: string;
  qId: string;
  number: number;
  pyqTag?: string;
  questionSnippet?: string;
  createdAt?: string;
}

export function extractQuestionSnippet(
  rawHtml: string | undefined | null,
  fallbackNumber?: number,
  maxLength = 140,
): string {
  const plain = String(rawHtml || '')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\$\$?/g, '')
    .replace(/\\[a-zA-Z]+/g, '')
    .replace(/[{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (plain) {
    return plain.slice(0, Math.max(16, maxLength));
  }
  return Number.isFinite(Number(fallbackNumber)) && Number(fallbackNumber) > 0
    ? `Question ${Number(fallbackNumber)}`
    : '';
}

export interface StarredQuestionGroup<T extends StarredBookmarkLike = StarredBookmarkLike> {
  testId: string;
  testTitle: string;
  testFilename: string;
  subject: string;
  latestCreatedAtMs: number;
  items: T[];
}

export function groupAndSortBookmarks<T extends StarredBookmarkLike>(
  bookmarks: T[] | undefined | null,
): StarredQuestionGroup<T>[] {
  if (!Array.isArray(bookmarks) || bookmarks.length === 0) {
    return [];
  }

  const map = new Map<string, StarredQuestionGroup<T>>();

  for (const bm of bookmarks) {
    if (!bm) continue;
    const key = String(bm.testId || bm.testTitle || 'unknown');
    const createdMs = Date.parse(String(bm.createdAt || '')) || 0;
    let group = map.get(key);
    if (!group) {
      group = {
        testId: String(bm.testId || key),
        testTitle: String(bm.testTitle || 'Untitled Test'),
        testFilename: String(bm.testFilename || ''),
        subject: String(bm.subject || 'Other'),
        latestCreatedAtMs: createdMs,
        items: [],
      };
      map.set(key, group);
    } else if (createdMs > group.latestCreatedAtMs) {
      group.latestCreatedAtMs = createdMs;
    }
    group.items.push(bm);
  }

  const groups = Array.from(map.values());
  for (const group of groups) {
    group.items.sort((a, b) => {
      const diff = (Number(a.number) || 0) - (Number(b.number) || 0);
      if (diff !== 0) return diff;
      return String(a.qId || '').localeCompare(String(b.qId || ''));
    });
  }

  groups.sort((a, b) => {
    const timeDiff = b.latestCreatedAtMs - a.latestCreatedAtMs;
    if (timeDiff !== 0) return timeDiff;
    return a.testTitle.localeCompare(b.testTitle);
  });

  return groups;
}

export function sortBookmarksRecent<T extends StarredBookmarkLike>(
  bookmarks: T[] | undefined | null,
): T[] {
  if (!Array.isArray(bookmarks) || bookmarks.length === 0) {
    return [];
  }
  return bookmarks.slice().sort((a, b) => {
    const ta = Date.parse(String(a.createdAt || '')) || 0;
    const tb = Date.parse(String(b.createdAt || '')) || 0;
    if (tb !== ta) return tb - ta;
    return (Number(a.number) || 0) - (Number(b.number) || 0);
  });
}

