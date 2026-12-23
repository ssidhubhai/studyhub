export type MistakeTag = 'silly' | 'concept' | 'time';

export const MISTAKE_TAGS: ReadonlyArray<{
  id: MistakeTag;
  label: string;
  shortLabel: string;
  hint: string;
}> = [
  { id: 'silly', label: 'Silly Error', shortLabel: 'Silly', hint: 'Sign flip, calc slip, or misread' },
  { id: 'concept', label: 'Concept Gap', shortLabel: 'Concept', hint: 'Didn’t recall formula or logic' },
  { id: 'time', label: 'Time Pressure', shortLabel: 'Time', hint: 'Rushed or stuck too long' },
];

export const MISTAKE_TAGS_STORAGE_KEY = 'studyhub_mistake_tags_v1';

export type MistakeTagMap = Record<string, MistakeTag>;

export function isValidMistakeTag(value: unknown): value is MistakeTag {
  return value === 'silly' || value === 'concept' || value === 'time';
}

export function buildMistakeTagKey(attemptId: string | undefined | null, questionId: string | undefined | null): string {
  const att = String(attemptId || 'report').trim() || 'report';
  const qid = String(questionId || '').trim();
  return qid ? `${att}::${qid}` : '';
}

export function toggleMistakeTagInMap(
  map: MistakeTagMap,
  key: string,
  tag: MistakeTag,
): MistakeTagMap {
  if (!key || !isValidMistakeTag(tag)) return { ...map };
  const next = { ...map };
  if (next[key] === tag) {
    delete next[key];
  } else {
    next[key] = tag;
  }
  return next;
}

export function countMistakeTagsForAttempt(
  map: MistakeTagMap,
  attemptId: string | undefined | null,
  questionIds: string[],
): { silly: number; concept: number; time: number; total: number } {
  const counts = { silly: 0, concept: 0, time: 0, total: 0 };
  if (!Array.isArray(questionIds) || questionIds.length === 0) return counts;
  for (const qid of questionIds) {
    const key = buildMistakeTagKey(attemptId, qid);
    const tag = key ? map[key] : undefined;
    if (tag === 'silly') {
      counts.silly++;
      counts.total++;
    } else if (tag === 'concept') {
      counts.concept++;
      counts.total++;
    } else if (tag === 'time') {
      counts.time++;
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
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: MistakeTagMap = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (k && isValidMistakeTag(v)) out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

export function saveMistakeTagMap(map: MistakeTagMap): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(MISTAKE_TAGS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}
