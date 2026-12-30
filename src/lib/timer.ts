export interface TimestampTimerState {
  accumulatedElapsedMs: number;
  runStartedAtMs: number | null;
  totalDurationMs: number;
  perQuestionAccumulatedMs: Record<string, number>;
  questionStartedAtMs: number | null;
  activeQuestionId: string | null;
}

export interface ComputedTimers {
  totalElapsedMs: number;
  totalElapsedSec: number;
  remainingTimeSec: number;
  currentQuestionElapsedMs: number;
  currentQuestionTimeSec: number;
  perQuestionTimeSec: Record<string, number>;
  isExpired: boolean;
}

export function createTimestampTimerState(opts: {
  totalDurationSec: number;
  initialElapsedSec?: number;
  initialPerQuestionTimeSec?: Record<string, number>;
  activeQuestionId?: string | null;
  nowMs?: number;
  startRunning?: boolean;
}): TimestampTimerState {
  const now = typeof opts.nowMs === 'number' ? opts.nowMs : Date.now();
  const totalDurationMs = Math.max(1000, Math.round((opts.totalDurationSec || 10800) * 1000));
  const accumulatedElapsedMs = Math.max(0, Math.round((opts.initialElapsedSec || 0) * 1000));
  const perQuestionAccumulatedMs: Record<string, number> = {};
  if (opts.initialPerQuestionTimeSec && typeof opts.initialPerQuestionTimeSec === 'object') {
    for (const [qId, sec] of Object.entries(opts.initialPerQuestionTimeSec)) {
      const val = Number(sec);
      if (Number.isFinite(val) && val > 0) {
        perQuestionAccumulatedMs[String(qId)] = Math.round(val * 1000);
      }
    }
  }
  const activeQuestionId = opts.activeQuestionId ? String(opts.activeQuestionId) : null;
  const running = opts.startRunning !== false;

  return {
    accumulatedElapsedMs,
    runStartedAtMs: running ? now : null,
    totalDurationMs,
    perQuestionAccumulatedMs,
    questionStartedAtMs: running && activeQuestionId ? now : null,
    activeQuestionId,
  };
}

export function computeTimerSnapshot(
  state: TimestampTimerState,
  nowMs: number = Date.now(),
): ComputedTimers {
  const examDeltaMs = state.runStartedAtMs !== null ? Math.max(0, nowMs - state.runStartedAtMs) : 0;
  const totalElapsedMs = Math.max(0, state.accumulatedElapsedMs + examDeltaMs);
  const remainingMs = Math.max(0, state.totalDurationMs - totalElapsedMs);
  const remainingTimeSec = Math.ceil(remainingMs / 1000);
  const totalElapsedSec = Math.floor(totalElapsedMs / 1000);

  const perQuestionTimeSec: Record<string, number> = {};
  for (const [qId, ms] of Object.entries(state.perQuestionAccumulatedMs)) {
    perQuestionTimeSec[qId] = Math.floor(Math.max(0, ms) / 1000);
  }

  let currentQuestionElapsedMs = 0;
  if (state.activeQuestionId) {
    const baseMs = state.perQuestionAccumulatedMs[state.activeQuestionId] || 0;
    const qDeltaMs = state.questionStartedAtMs !== null ? Math.max(0, nowMs - state.questionStartedAtMs) : 0;
    currentQuestionElapsedMs = Math.max(0, baseMs + qDeltaMs);
    perQuestionTimeSec[state.activeQuestionId] = Math.floor(currentQuestionElapsedMs / 1000);
  }

  return {
    totalElapsedMs,
    totalElapsedSec,
    remainingTimeSec,
    currentQuestionElapsedMs,
    currentQuestionTimeSec: Math.floor(currentQuestionElapsedMs / 1000),
    perQuestionTimeSec,
    isExpired: remainingMs <= 0,
  };
}

export function pauseTimestampTimer(
  state: TimestampTimerState,
  nowMs: number = Date.now(),
): TimestampTimerState {
  const nextPerQ = { ...state.perQuestionAccumulatedMs };
  let nextElapsed = state.accumulatedElapsedMs;

  if (state.runStartedAtMs !== null) {
    nextElapsed += Math.max(0, nowMs - state.runStartedAtMs);
  }
  if (state.activeQuestionId && state.questionStartedAtMs !== null) {
    const prev = nextPerQ[state.activeQuestionId] || 0;
    nextPerQ[state.activeQuestionId] = prev + Math.max(0, nowMs - state.questionStartedAtMs);
  }

  return {
    ...state,
    accumulatedElapsedMs: nextElapsed,
    runStartedAtMs: null,
    perQuestionAccumulatedMs: nextPerQ,
    questionStartedAtMs: null,
  };
}

export function resumeTimestampTimer(
  state: TimestampTimerState,
  nowMs: number = Date.now(),
): TimestampTimerState {
  return {
    ...state,
    runStartedAtMs: state.runStartedAtMs !== null ? state.runStartedAtMs : nowMs,
    questionStartedAtMs: state.activeQuestionId
      ? (state.questionStartedAtMs !== null ? state.questionStartedAtMs : nowMs)
      : null,
  };
}

export function switchQuestionTimer(
  state: TimestampTimerState,
  nextQuestionId: string,
  nowMs: number = Date.now(),
  isActive: boolean = true,
): TimestampTimerState {
  const nextPerQ = { ...state.perQuestionAccumulatedMs };
  if (state.activeQuestionId && state.questionStartedAtMs !== null) {
    const prev = nextPerQ[state.activeQuestionId] || 0;
    nextPerQ[state.activeQuestionId] = prev + Math.max(0, nowMs - state.questionStartedAtMs);
  }

  const targetId = String(nextQuestionId);
  return {
    ...state,
    perQuestionAccumulatedMs: nextPerQ,
    activeQuestionId: targetId,
    questionStartedAtMs: isActive && state.runStartedAtMs !== null ? nowMs : null,
  };
}

export function computeExamEndTimestamp(
  totalDurationSec: number,
  nowMs: number = Date.now(),
): number {
  const safeDurationMs = Math.max(1000, Math.round((Number(totalDurationSec) || 10800) * 1000));
  const safeNow = Number.isFinite(nowMs) ? nowMs : Date.now();
  return safeNow + safeDurationMs;
}

export interface FullMockReopenEvaluation {
  expired: boolean;
  remainingSec: number;
  elapsedSec: number;
  examEndTimestamp: number;
}

export function evaluateFullMockReopen(
  opts: {
    examEndTimestamp?: number | null;
    totalDurationSec: number;
    fallbackRemainingSec?: number;
    nowMs?: number;
  },
): FullMockReopenEvaluation {
  const nowMs = typeof opts.nowMs === 'number' && Number.isFinite(opts.nowMs) ? opts.nowMs : Date.now();
  const totalSec = Math.max(1, Math.round(Number(opts.totalDurationSec) || 10800));
  const rawEnd = Number(opts.examEndTimestamp);

  if (Number.isFinite(rawEnd) && rawEnd > 0) {
    const remainingMs = Math.max(0, rawEnd - nowMs);
    const remainingSec = Math.ceil(remainingMs / 1000);
    const expired = remainingMs <= 0;
    const elapsedSec = expired
      ? totalSec
      : Math.max(0, Math.min(totalSec, totalSec - remainingSec));
    return {
      expired,
      remainingSec,
      elapsedSec,
      examEndTimestamp: rawEnd,
    };
  }

  const fallbackRem =
    typeof opts.fallbackRemainingSec === 'number' && Number.isFinite(opts.fallbackRemainingSec)
      ? Math.max(0, Math.round(opts.fallbackRemainingSec))
      : totalSec;
  const expired = fallbackRem <= 0;
  return {
    expired,
    remainingSec: fallbackRem,
    elapsedSec: Math.max(0, totalSec - fallbackRem),
    examEndTimestamp: nowMs + fallbackRem * 1000,
  };
}

export function shouldRecordFocusLoss(
  lastRecordedAtMs: number | undefined | null,
  nowMs: number = Date.now(),
  debounceMs: number = 500,
): boolean {
  const last = Number(lastRecordedAtMs) || 0;
  if (last <= 0) return true;
  return nowMs - last >= Math.max(0, debounceMs);
}

