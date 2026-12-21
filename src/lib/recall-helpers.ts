export type RecallCardType = 'formula' | 'process' | 'trap';

export type RecallSubject =
  | 'Physics'
  | 'Physical & Inorganic'
  | 'Organic'
  | 'Maths'
  | 'Chemistry'
  | 'Other';

export interface RecallChapter {
  id: string;
  title: string;
  order?: number;
  description?: string;
}

export interface RecallCard {
  id: string;
  chapterId: string;
  type: RecallCardType;
  topic?: string;
  prompt: string;
  hint?: string;
  answerHtml: string;
  yaadRakhna?: string;
  order?: number;
}

export interface RecallDeck {
  schemaVersion: 'studyhub-recall-v1';
  id?: string;
  title: string;
  subject: string;
  unit?: string;
  version: number;
  mode?: string;
  description?: string;
  chapters: RecallChapter[];
  cards: RecallCard[];
}

export interface RecallProgressRecord {
  deckId: string;
  masteredIds: string[];
  forgotIds: string[];
  lastChapterId?: string;
  updatedAt: string;
}

export interface RecallValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  stats: {
    chapterCount: number;
    cardCount: number;
    formulaCount: number;
    processCount: number;
    trapCount: number;
  };
}

export interface RecallFilterOptions {
  chapterId: string; // 'All' or chapter.id
  type: 'All' | RecallCardType;
  status: 'All' | 'to-learn' | 'mastered';
}

export const RECALL_SCHEMA_VERSION = 'studyhub-recall-v1' as const;

export const RECALL_SUBJECT_FILTERS = [
  'All',
  'Physics',
  'Physical & Inorganic',
  'Organic',
  'Maths',
] as const;

const CONTROL_CHAR_INFO: Array<{ char: string; code: string; label: string }> = [
  { char: '\u0008', code: '\\u0008', label: 'BS (\\b — e.g. broken \\beta/\\bar/\\binom)' },
  { char: '\u000C', code: '\\u000C', label: 'FF (\\f — e.g. broken \\frac/\\forall)' },
  { char: '\u0009', code: '\\u0009', label: 'TAB (\\t — e.g. broken \\text/\\theta/\\times)' },
  { char: '\u000D', code: '\\u000D', label: 'CR (\\r — e.g. broken \\right/\\rho/\\rightarrow)' },
];

export function detectRecallControlCharacters(
  value: unknown,
): Array<{ code: string; label: string; index: number }> {
  if (typeof value !== 'string' || value.length === 0) return [];
  const hits: Array<{ code: string; label: string; index: number }> = [];
  for (const spec of CONTROL_CHAR_INFO) {
    const idx = value.indexOf(spec.char);
    if (idx !== -1) {
      hits.push({ code: spec.code, label: spec.label, index: idx });
    }
  }
  return hits;
}

export function isRecallDeckObject(obj: unknown): obj is Record<string, unknown> {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false;
  const r = obj as Record<string, unknown>;
  return r.schemaVersion === RECALL_SCHEMA_VERSION || r.mode === 'quick-revise';
}

export function normalizeRecallCardType(raw: unknown): RecallCardType {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'process' || s === 'mechanism' || s === 'steps' || s === 'reaction') return 'process';
  if (s === 'trap' || s === 'exception' || s === 'mistake' || s === 'warning' || s === 'gotcha') {
    return 'trap';
  }
  return 'formula';
}

export function validateRecallDeck(obj: unknown): RecallValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const stats = {
    chapterCount: 0,
    cardCount: 0,
    formulaCount: 0,
    processCount: 0,
    trapCount: 0,
  };

  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return {
      valid: false,
      errors: ['Recall Deck JSON must be a valid object.'],
      warnings,
      stats,
    };
  }

  const deck = obj as Record<string, unknown>;

  if (deck.schemaVersion !== RECALL_SCHEMA_VERSION) {
    errors.push(`schemaVersion must be "${RECALL_SCHEMA_VERSION}" (found ${JSON.stringify(deck.schemaVersion)}).`);
  }

  if (!Array.isArray(deck.chapters) || deck.chapters.length === 0) {
    errors.push('"chapters" must be a non-empty array.');
  }
  if (!Array.isArray(deck.cards) || deck.cards.length === 0) {
    errors.push('"cards" must be a non-empty array.');
  }

  const chapterIds = new Set<string>();
  if (Array.isArray(deck.chapters)) {
    stats.chapterCount = deck.chapters.length;
    deck.chapters.forEach((rawCh, idx) => {
      if (!rawCh || typeof rawCh !== 'object' || Array.isArray(rawCh)) {
        errors.push(`chapters[${idx}] must be an object.`);
        return;
      }
      const ch = rawCh as Record<string, unknown>;
      const chId = String(ch.id || '').trim();
      const chTitle = String(ch.title || ch.name || '').trim();
      if (!chId) {
        errors.push(`chapters[${idx}] is missing a non-empty "id".`);
      } else if (chapterIds.has(chId)) {
        errors.push(`Duplicate chapter id "${chId}" at chapters[${idx}].`);
      } else {
        chapterIds.add(chId);
      }
      if (!chTitle) {
        errors.push(`chapters[${idx}] ("${chId || '?'}") is missing a title.`);
      }
    });
  }

  const cardIds = new Set<string>();
  const textFields: Array<keyof RecallCard> = ['prompt', 'hint', 'answerHtml', 'yaadRakhna'];

  if (Array.isArray(deck.cards)) {
    stats.cardCount = deck.cards.length;
    deck.cards.forEach((rawCard, idx) => {
      if (!rawCard || typeof rawCard !== 'object' || Array.isArray(rawCard)) {
        errors.push(`cards[${idx}] must be an object.`);
        return;
      }
      const card = rawCard as Record<string, unknown>;
      const cardId = String(card.id || '').trim();
      const label = cardId ? `Card "${cardId}"` : `cards[${idx}]`;

      if (!cardId) {
        errors.push(`cards[${idx}] is missing a non-empty "id".`);
      } else if (cardIds.has(cardId)) {
        errors.push(`Duplicate card.id "${cardId}" found at cards[${idx}].`);
      } else {
        cardIds.add(cardId);
      }

      const chapterId = String(card.chapterId || '').trim();
      if (!chapterId) {
        errors.push(`${label} is missing "chapterId".`);
      } else if (chapterIds.size > 0 && !chapterIds.has(chapterId)) {
        errors.push(`${label} references unknown chapterId "${chapterId}".`);
      }

      const prompt = String(card.prompt || '').trim();
      const answerHtml = String(card.answerHtml || '').trim();
      if (!prompt) {
        errors.push(`${label} is missing a non-empty "prompt".`);
      }
      if (!answerHtml) {
        errors.push(`${label} is missing a non-empty "answerHtml".`);
      }

      const type = normalizeRecallCardType(card.type);
      if (type === 'process') stats.processCount++;
      else if (type === 'trap') stats.trapCount++;
      else stats.formulaCount++;

      // Scan prompt, hint, answerHtml, yaadRakhna for corrupted LaTeX control chars
      for (const field of textFields) {
        const val = card[field];
        if (typeof val === 'string') {
          const hits = detectRecallControlCharacters(val);
          for (const hit of hits) {
            errors.push(
              `${label}.${field} contains corrupted control char ${hit.code} (${hit.label}) at offset ${hit.index}. Escape LaTeX backslashes as \\\\ in JSON.`,
            );
          }
        }
      }
    });
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    stats,
  };
}

export function normalizeRecallDeck(raw: Record<string, unknown>, fallbackTitle = 'Recall Deck'): RecallDeck {
  const chapters: RecallChapter[] = Array.isArray(raw.chapters)
    ? raw.chapters
        .map((c, idx) => {
          if (!c || typeof c !== 'object') return null;
          const ch = c as Record<string, unknown>;
          const id = String(ch.id || `ch-${idx + 1}`).trim();
          const title = String(ch.title || ch.name || id).trim();
          const out: RecallChapter = { id, title };
          if (Number.isFinite(Number(ch.order))) out.order = Number(ch.order);
          if (typeof ch.description === 'string' && ch.description.trim()) {
            out.description = ch.description.trim();
          }
          return out;
        })
        .filter((c): c is RecallChapter => c !== null)
    : [];

  const cards: RecallCard[] = Array.isArray(raw.cards)
    ? raw.cards
        .map((c, idx) => {
          if (!c || typeof c !== 'object') return null;
          const card = c as Record<string, unknown>;
          const id = String(card.id || `card-${idx + 1}`).trim();
          const chapterId = String(card.chapterId || chapters[0]?.id || 'ch-1').trim();
          const out: RecallCard = {
            id,
            chapterId,
            type: normalizeRecallCardType(card.type),
            prompt: String(card.prompt || '').trim(),
            answerHtml: String(card.answerHtml || '').trim(),
          };
          if (typeof card.topic === 'string' && card.topic.trim()) out.topic = card.topic.trim();
          if (typeof card.hint === 'string' && card.hint.trim()) out.hint = card.hint.trim();
          if (typeof card.yaadRakhna === 'string' && card.yaadRakhna.trim()) {
            out.yaadRakhna = card.yaadRakhna.trim();
          }
          if (Number.isFinite(Number(card.order))) out.order = Number(card.order);
          return out;
        })
        .filter((c): c is RecallCard => c !== null)
    : [];

  const versionNum = Number(raw.version);
  return {
    schemaVersion: RECALL_SCHEMA_VERSION,
    ...(typeof raw.id === 'string' && raw.id.trim() ? { id: raw.id.trim() } : {}),
    title: String(raw.title || raw.unit || fallbackTitle).trim(),
    subject: String(raw.subject || 'Other').trim(),
    ...(typeof raw.unit === 'string' && raw.unit.trim() ? { unit: raw.unit.trim() } : {}),
    version: Number.isFinite(versionNum) && versionNum >= 1 ? Math.floor(versionNum) : 1,
    ...(typeof raw.mode === 'string' && raw.mode.trim() ? { mode: raw.mode.trim() } : {}),
    ...(typeof raw.description === 'string' && raw.description.trim()
      ? { description: raw.description.trim() }
      : {}),
    chapters,
    cards,
  };
}

export function createEmptyRecallProgress(deckId: string): RecallProgressRecord {
  return {
    deckId: String(deckId || '').trim(),
    masteredIds: [],
    forgotIds: [],
    updatedAt: new Date().toISOString(),
  };
}

export function markCardMastered(
  progress: RecallProgressRecord | null | undefined,
  deckId: string,
  cardId: string,
  nowIso: string = new Date().toISOString(),
): RecallProgressRecord {
  const base = progress && progress.deckId === deckId ? progress : createEmptyRecallProgress(deckId);
  const cleanId = String(cardId || '').trim();
  if (!cleanId) return { ...base };
  const mastered = new Set(base.masteredIds || []);
  mastered.add(cleanId);
  const forgot = (base.forgotIds || []).filter((id) => id !== cleanId);
  return {
    deckId,
    masteredIds: Array.from(mastered),
    forgotIds: forgot,
    ...(base.lastChapterId ? { lastChapterId: base.lastChapterId } : {}),
    updatedAt: nowIso,
  };
}

export function markCardForgot(
  progress: RecallProgressRecord | null | undefined,
  deckId: string,
  cardId: string,
  nowIso: string = new Date().toISOString(),
): RecallProgressRecord {
  const base = progress && progress.deckId === deckId ? progress : createEmptyRecallProgress(deckId);
  const cleanId = String(cardId || '').trim();
  if (!cleanId) return { ...base };
  const mastered = (base.masteredIds || []).filter((id) => id !== cleanId);
  const forgot = new Set(base.forgotIds || []);
  forgot.add(cleanId);
  return {
    deckId,
    masteredIds: mastered,
    forgotIds: Array.from(forgot),
    ...(base.lastChapterId ? { lastChapterId: base.lastChapterId } : {}),
    updatedAt: nowIso,
  };
}

/**
 * Re-inserts the card at `currentIndex` 3–5 spots ahead in the active session queue
 * so the student encounters forgotten formulas/processes again soon.
 */
export function requeueForgotCard<T>(
  queue: T[],
  currentIndex: number,
  options?: { minGap?: number; maxGap?: number; gap?: number },
): T[] {
  if (!Array.isArray(queue) || queue.length === 0) return [];
  if (currentIndex < 0 || currentIndex >= queue.length) return queue.slice();

  const card = queue[currentIndex];
  const minGap = Math.max(1, options?.minGap ?? 3);
  const maxGap = Math.max(minGap, options?.maxGap ?? 5);
  const chosenGap =
    options?.gap !== undefined
      ? Math.max(minGap, Math.min(maxGap, Math.round(options.gap)))
      : minGap + Math.floor(Math.random() * (maxGap - minGap + 1));

  const next = queue.slice();
  const insertAt = Math.min(next.length, currentIndex + 1 + chosenGap);
  next.splice(insertAt, 0, card);
  return next;
}

export function filterRecallCards(
  cards: RecallCard[],
  masteredIds: string[] | Set<string>,
  filters: RecallFilterOptions,
): RecallCard[] {
  if (!Array.isArray(cards)) return [];
  const masteredSet = masteredIds instanceof Set ? masteredIds : new Set(masteredIds || []);
  return cards.filter((card) => {
    if (!card) return false;
    if (filters.chapterId !== 'All' && card.chapterId !== filters.chapterId) return false;
    if (filters.type !== 'All' && card.type !== filters.type) return false;
    if (filters.status === 'mastered' && !masteredSet.has(card.id)) return false;
    if (filters.status === 'to-learn' && masteredSet.has(card.id)) return false;
    return true;
  });
}

export function computeDeckMastery(
  cards: RecallCard[],
  progress: RecallProgressRecord | null | undefined,
): { mastered: number; forgot: number; total: number; percent: number } {
  const validIds = new Set((cards || []).map((c) => c.id));
  const total = validIds.size;
  let mastered = 0;
  let forgot = 0;
  const masteredSet = new Set<string>();
  for (const id of progress?.masteredIds || []) {
    if (validIds.has(id) && !masteredSet.has(id)) {
      masteredSet.add(id);
      mastered++;
    }
  }
  const forgotSet = new Set<string>();
  for (const id of progress?.forgotIds || []) {
    if (validIds.has(id) && !masteredSet.has(id) && !forgotSet.has(id)) {
      forgotSet.add(id);
      forgot++;
    }
  }
  const percent = total > 0 ? Math.round((mastered / total) * 100) : 0;
  return { mastered, forgot, total, percent };
}

export function getNextSequentialCardId(cards: Array<{ id: string }>): string {
  const existing = new Set((cards || []).map((c) => String(c.id || '').trim()));
  let bestPrefix = 'c';
  let bestPad = 0;
  let maxNum = 0;

  for (const rawId of existing) {
    const match = rawId.match(/^(.*?)(\d+)$/);
    if (!match) continue;
    const prefix = match[1];
    const numStr = match[2];
    const num = Number(numStr);
    if (!Number.isFinite(num)) continue;
    if (num >= maxNum) {
      maxNum = num;
      bestPrefix = prefix || 'c';
      bestPad = numStr.startsWith('0') ? numStr.length : bestPad;
    }
  }

  let candidateNum = maxNum + 1;
  while (true) {
    const numPart = bestPad > 0 ? String(candidateNum).padStart(bestPad, '0') : String(candidateNum);
    const candidate = `${bestPrefix}${numPart}`;
    if (!existing.has(candidate)) return candidate;
    candidateNum++;
  }
}

export function matchesRecallSubjectFilter(
  deckSubject: string | undefined | null,
  filter: string,
): boolean {
  if (!filter || filter === 'All') return true;
  const sub = String(deckSubject || '').trim().toLowerCase();
  const f = filter.trim().toLowerCase();
  if (sub === f) return true;
  if (f === 'physical & inorganic') {
    return (
      sub === 'physical & inorganic' ||
      sub === 'physical chemistry' ||
      sub === 'inorganic' ||
      sub === 'chemistry'
    );
  }
  if (f === 'organic') {
    return sub === 'organic' || sub === 'organic chemistry';
  }
  if (f === 'maths') {
    return sub === 'maths' || sub === 'mathematics' || sub === 'math';
  }
  return sub === f;
}
