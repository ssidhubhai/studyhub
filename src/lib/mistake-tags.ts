export type MistakeTag =
  | 'calc_silly'
  | 'misread_q'
  | 'formula_forgot'
  | 'concept_gap'
  | 'guess_trap'
  | 'time_ego';

export type LegacyMistakeTag = 'silly' | 'concept' | 'time';

export interface MistakeTagMeta {
  id: MistakeTag;
  label: string;
  shortLabel: string;
  hint: string;
  shortcutKey: '1' | '2' | '3' | '4' | '5' | '6';
  tone: 'amber' | 'sky' | 'violet' | 'rose' | 'orange' | 'slate';
}

export const MISTAKE_TAGS: ReadonlyArray<MistakeTagMeta> = [
  {
    id: 'calc_silly',
    label: 'Calc / Silly',
    shortLabel: 'Calc / Silly',
    hint: 'Arithmetic slip, sign flip, or unit conversion error',
    shortcutKey: '1',
    tone: 'amber',
  },
  {
    id: 'misread_q',
    label: 'Misread Q',
    shortLabel: 'Misread Q',
    hint: 'Missed "incorrect", "not", or asked quantity',
    shortcutKey: '2',
    tone: 'sky',
  },
  {
    id: 'formula_forgot',
    label: 'Formula Forgot',
    shortLabel: 'Formula Forgot',
    hint: 'Blanked on standard formula, identity, or constant',
    shortcutKey: '3',
    tone: 'violet',
  },
  {
    id: 'concept_gap',
    label: 'Concept Gap',
    shortLabel: 'Concept Gap',
    hint: 'Did not understand underlying principle or method',
    shortcutKey: '4',
    tone: 'rose',
  },
  {
    id: 'guess_trap',
    label: 'Guess / NTA Trap',
    shortLabel: 'Guess / Trap',
    hint: 'Wild guess or fell for an exam distractor',
    shortcutKey: '5',
    tone: 'orange',
  },
  {
    id: 'time_ego',
    label: 'Time / Ego',
    shortLabel: 'Time / Ego',
    hint: 'Burned too long, refused to skip, or rushed late',
    shortcutKey: '6',
    tone: 'slate',
  },
];

export const MISTAKE_TAGS_STORAGE_KEY = 'studyhub_mistake_tags_v1';
export const MISTAKE_TAGS_MIGRATED_KEY = 'studyhub_mistake_tags_v2_migrated';

export type MistakeTagMap = Record<string, MistakeTag>;

const LEGACY_TAG_MAP: Record<LegacyMistakeTag, MistakeTag> = {
  silly: 'calc_silly',
  concept: 'concept_gap',
  time: 'time_ego',
};

const VALID_TAG_SET = new Set<string>(MISTAKE_TAGS.map((t) => t.id));

export function isValidMistakeTag(value: unknown): value is MistakeTag {
  return typeof value === 'string' && VALID_TAG_SET.has(value);
}

export function isLegacyMistakeTag(value: unknown): value is LegacyMistakeTag {
  return value === 'silly' || value === 'concept' || value === 'time';
}

export function migrateLegacyMistakeTag(value: unknown): MistakeTag | null {
  if (isValidMistakeTag(value)) return value;
  if (isLegacyMistakeTag(value)) return LEGACY_TAG_MAP[value];
  const norm = String(value || '').trim().toLowerCase();
  if (norm === 'calc / silly' || norm === 'calc_silly' || norm === 'silly') return 'calc_silly';
  if (norm === 'misread q' || norm === 'misread_q' || norm === 'misread') return 'misread_q';
  if (norm === 'formula forgot' || norm === 'formula_forgot' || norm === 'formula') return 'formula_forgot';
  if (norm === 'concept gap' || norm === 'concept_gap' || norm === 'concept') return 'concept_gap';
  if (norm === 'guess / nta trap' || norm === 'guess_trap' || norm === 'guess' || norm === 'trap') return 'guess_trap';
  if (norm === 'time / ego' || norm === 'time_ego' || norm === 'time' || norm === 'ego') return 'time_ego';
  return null;
}

export function getMistakeTagMeta(tag: unknown): MistakeTagMeta | null {
  const norm = migrateLegacyMistakeTag(tag);
  if (!norm) return null;
  return MISTAKE_TAGS.find((t) => t.id === norm) || null;
}

export function getMistakeTagLabel(tag: unknown): string {
  return getMistakeTagMeta(tag)?.label || 'Untagged';
}

export function isRecallEligibleMistakeTag(tag: unknown): boolean {
  const norm = migrateLegacyMistakeTag(tag);
  return norm === 'formula_forgot' || norm === 'concept_gap';
}

export function migrateMistakeTagMap(raw: unknown): { map: MistakeTagMap; migratedCount: number } {
  const out: MistakeTagMap = {};
  let migratedCount = 0;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { map: out, migratedCount };
  }
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!k) continue;
    if (isValidMistakeTag(v)) {
      out[k] = v;
    } else {
      const migrated = migrateLegacyMistakeTag(v);
      if (migrated) {
        out[k] = migrated;
        migratedCount++;
      }
    }
  }
  return { map: out, migratedCount };
}

export function buildMistakeTagKey(attemptId: string | undefined | null, questionId: string | undefined | null): string {
  const att = String(attemptId || 'report').trim() || 'report';
  const qid = String(questionId || '').trim();
  return qid ? `${att}::${qid}` : '';
}

export function toggleMistakeTagInMap(
  map: MistakeTagMap,
  key: string,
  tag: MistakeTag | LegacyMistakeTag,
): MistakeTagMap {
  const normTag = migrateLegacyMistakeTag(tag);
  if (!key || !normTag) return { ...map };
  const next = { ...map };
  if (next[key] === normTag) {
    delete next[key];
  } else {
    next[key] = normTag;
  }
  return next;
}

export function countMistakeTagsForAttempt(
  map: MistakeTagMap,
  attemptId: string | undefined | null,
  questionIds: string[],
): Record<MistakeTag, number> & { total: number } {
  const counts: Record<MistakeTag, number> & { total: number } = {
    calc_silly: 0,
    misread_q: 0,
    formula_forgot: 0,
    concept_gap: 0,
    guess_trap: 0,
    time_ego: 0,
    total: 0,
  };
  if (!Array.isArray(questionIds) || questionIds.length === 0) return counts;
  for (const qid of questionIds) {
    const key = buildMistakeTagKey(attemptId, qid);
    const raw = key ? map[key] : undefined;
    const tag = migrateLegacyMistakeTag(raw);
    if (tag) {
      counts[tag]++;
      counts.total++;
    }
  }
  return counts;
}

export function loadMistakeTagMap(): MistakeTagMap {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(MISTAKE_TAGS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    const { map, migratedCount } = migrateMistakeTagMap(parsed);
    if (migratedCount > 0) {
      localStorage.setItem(MISTAKE_TAGS_STORAGE_KEY, JSON.stringify(map));
      localStorage.setItem(MISTAKE_TAGS_MIGRATED_KEY, '1');
    }
    return map;
  } catch {
    return {};
  }
}

export function saveMistakeTagMap(map: MistakeTagMap): void {
  if (typeof localStorage === 'undefined') return;
  try {
    const { map: clean } = migrateMistakeTagMap(map);
    localStorage.setItem(MISTAKE_TAGS_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage quota errors
  }
}
