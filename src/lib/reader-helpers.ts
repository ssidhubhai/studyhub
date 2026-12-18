export const SILENT_LOCK_UNLOCK_EARLY_MS = 30_000;
export const SILENT_LOCK_VIEW_SOLUTION_MS = 60_000;

export type SilentLockState = 'hidden' | 'unlock-early' | 'view-solution' | 'unlocked';

export interface ReaderSolutionMethod {
  label: string;
  html: string;
}

export interface SolutionCapableQuestion {
  solutionMethods?: Array<{
    label?: unknown;
    html?: unknown;
    solutionHtml?: unknown;
    solution?: unknown;
  }> | null;
  solutionHtml?: unknown;
  solution?: unknown;
}

export function computeSilentLockState(params: {
  elapsedMs: number;
  isUnlocked: boolean;
}): SilentLockState {
  if (params.isUnlocked) return 'unlocked';
  const elapsed = Number(params.elapsedMs);
  if (!Number.isFinite(elapsed) || elapsed < SILENT_LOCK_UNLOCK_EARLY_MS) {
    return 'hidden';
  }
  if (elapsed < SILENT_LOCK_VIEW_SOLUTION_MS) {
    return 'unlock-early';
  }
  return 'view-solution';
}

export function resolveSolutionMethods(
  question: SolutionCapableQuestion | null | undefined,
): ReaderSolutionMethod[] {
  if (!question || typeof question !== 'object') return [];

  if (Array.isArray(question.solutionMethods) && question.solutionMethods.length > 0) {
    const normalized: ReaderSolutionMethod[] = [];
    question.solutionMethods.forEach((raw, idx) => {
      if (!raw || typeof raw !== 'object') return;
      const html = String(raw.html ?? raw.solutionHtml ?? raw.solution ?? '').trim();
      if (!html) return;
      const label = String(raw.label ?? '').trim() || `Method ${idx + 1}`;
      normalized.push({ label, html });
    });
    if (normalized.length > 0) return normalized;
  }

  const fallbackHtml = String(question.solutionHtml ?? question.solution ?? '').trim();
  if (!fallbackHtml) return [];
  return [{ label: 'Solution', html: fallbackHtml }];
}

export function shouldShowMethodSwitcher(methods: ReaderSolutionMethod[] | null | undefined): boolean {
  return Array.isArray(methods) && methods.length > 1;
}

export function computePackProgressSummary(
  totalQuestions: number,
  progress?: { lastQuestionIndex?: number; unlockedIds?: string[] } | null,
): {
  readCount: number;
  totalCount: number;
  isStarted: boolean;
  resumeIndex: number;
  resumeNumber: number;
} {
  const totalCount = Math.max(0, Math.floor(Number(totalQuestions) || 0));
  const rawUnlocked = Array.isArray(progress?.unlockedIds) ? progress.unlockedIds : [];
  const uniqueCount = new Set(rawUnlocked.map((id) => String(id).trim()).filter(Boolean)).size;
  const readCount = totalCount > 0 ? Math.min(totalCount, uniqueCount) : uniqueCount;

  const rawLastIdx = Number(progress?.lastQuestionIndex);
  const clampedIdx =
    totalCount > 0 && Number.isFinite(rawLastIdx)
      ? Math.max(0, Math.min(totalCount - 1, Math.floor(rawLastIdx)))
      : 0;

  const hasUpdatedProgress = Boolean(
    progress && (uniqueCount > 0 || (Number.isFinite(rawLastIdx) && rawLastIdx > 0)),
  );

  return {
    readCount,
    totalCount,
    isStarted: hasUpdatedProgress,
    resumeIndex: clampedIdx,
    resumeNumber: totalCount > 0 ? clampedIdx + 1 : 1,
  };
}
