import { StudyHubDB } from './lib/db';
import {
  createTimestampTimerState,
  computeTimerSnapshot,
  pauseTimestampTimer,
  resumeTimestampTimer,
  switchQuestionTimer,
} from './lib/timer';
import {
  extractTargetedReattemptIds,
  buildBookmarkId,
  resolveBookmarkSubject,
} from './lib/cbt-helpers';

declare global {
  interface Window {
    StudyHubDB?: typeof StudyHubDB;
    StudyHubHelpers?: {
      createTimestampTimerState: typeof createTimestampTimerState;
      computeTimerSnapshot: typeof computeTimerSnapshot;
      pauseTimestampTimer: typeof pauseTimestampTimer;
      resumeTimestampTimer: typeof resumeTimestampTimer;
      switchQuestionTimer: typeof switchQuestionTimer;
      extractTargetedReattemptIds: typeof extractTargetedReattemptIds;
      buildBookmarkId: typeof buildBookmarkId;
      resolveBookmarkSubject: typeof resolveBookmarkSubject;
    };
    __studyhubBoot?: () => void;
  }
}

window.StudyHubDB = StudyHubDB;
window.StudyHubHelpers = {
  createTimestampTimerState,
  computeTimerSnapshot,
  pauseTimestampTimer,
  resumeTimestampTimer,
  switchQuestionTimer,
  extractTargetedReattemptIds,
  buildBookmarkId,
  resolveBookmarkSubject,
};

if (typeof window.__studyhubBoot === 'function') {
  window.__studyhubBoot();
}
