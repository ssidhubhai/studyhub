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
