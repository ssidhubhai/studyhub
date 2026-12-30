export type ActiveFocusSurface =
  | 'home'
  | 'full-mock'
  | 'chapter-test'
  | 'debrief'
  | 'mistake-retest'
  | 'study-reader'
  | 'recall-focus'
  | 'mentor-sprint';

const SUPPRESSED_MENTOR_SURFACES = new Set<ActiveFocusSurface>([
  'full-mock',
  'chapter-test',
  'debrief',
  'mistake-retest',
  'study-reader',
  'recall-focus',
  'mentor-sprint',
]);

/**
 * Blocks any Mentor check-in pop-up during active study/exam/review modes.
 */
export function shouldSuppressMentorCheckIn(surface: ActiveFocusSurface | string | null | undefined): boolean {
  if (!surface) return false;
  return SUPPRESSED_MENTOR_SURFACES.has(surface as ActiveFocusSurface);
}

export interface SprintItemLike {
  id: string;
  offlineUnavailable?: boolean;
}

export interface MentorSprintSession {
  sprintId: string;
  durationMinutes: 5 | 10 | 15;
  queueIds: string[];
  completedIds: string[];
  skippedIds: string[];
  currentIndex: number;
  updatedAt: string;
}

export interface MentorStatsSnapshot {
  totalSprints: number;
  dailyStreak: number;
  lastSprintDate: string | null;
}

export interface SprintExitOutcome {
  completedCount: number;
  totalCount: number;
  streakCounted: boolean;
  stats: MentorStatsSnapshot;
}

/**
 * Evaluates partial or full completion of a 5/10/15-min Sprint.
 * Partial exits keep completed card states intact; dailyStreak/totalSprints
 * only increment when >= 3 cards OR >= 50% of the sprint are completed.
 */
export function evaluateSprintExit(
  session: MentorSprintSession,
  prevStats: MentorStatsSnapshot,
  todayDateKey: string = new Date().toISOString().slice(0, 10),
): SprintExitOutcome {
  const totalCount = session.queueIds.length;
  const completedCount = session.completedIds.length;
  const halfThreshold = totalCount > 0 ? Math.ceil(totalCount * 0.5) : 1;
  const meetsThreshold = completedCount >= 3 || (totalCount > 0 && completedCount >= halfThreshold);

  if (!meetsThreshold) {
    return {
      completedCount,
      totalCount,
      streakCounted: false,
      stats: { ...prevStats },
    };
  }

  const alreadyRanToday = prevStats.lastSprintDate === todayDateKey;
  return {
    completedCount,
    totalCount,
    streakCounted: true,
    stats: {
      totalSprints: prevStats.totalSprints + 1,
      dailyStreak: alreadyRanToday ? Math.max(1, prevStats.dailyStreak) : prevStats.dailyStreak + 1,
      lastSprintDate: todayDateKey,
    },
  };
}

/**
 * Skips unloaded/offline items in a sprint queue cleanly and reports how many
 * were skipped so the caller can show a soft toast instead of hanging on a spinner.
 */
export function filterAvailableSprintItems<T extends SprintItemLike>(
  items: T[],
): { available: T[]; skippedOfflineCount: number } {
  const available: T[] = [];
  let skippedOfflineCount = 0;
  for (const item of items || []) {
    if (!item || item.offlineUnavailable) {
      skippedOfflineCount++;
    } else {
      available.push(item);
    }
  }
  return { available, skippedOfflineCount };
}
