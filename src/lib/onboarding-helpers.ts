export const TOUR_VERSION = 'v1';
export const TOUR_STORAGE_KEY = 'studyhub_tour_seen';
export const ONBOARDING_PREF_DOC_ID = 'onboarding';
export const TOUR_SLIDE_COUNT = 9;

export interface GuidePhaseMeta {
  id: 'start' | 'results' | 'revision';
  label: string;
  startIndex: number;
  endIndex: number;
}

export const GUIDE_PHASES: readonly GuidePhaseMeta[] = [
  { id: 'start', label: '1. Start & Exam', startIndex: 0, endIndex: 2 },
  { id: 'results', label: '2. Full-Mock Result', startIndex: 3, endIndex: 6 },
  { id: 'revision', label: '3. Revision Loop', startIndex: 7, endIndex: 8 },
] as const;

export function getGuidePhaseForStep(index: number): GuidePhaseMeta {
  const clamped = clampTourSlideIndex(index, TOUR_SLIDE_COUNT);
  return (
    GUIDE_PHASES.find((phase) => clamped >= phase.startIndex && clamped <= phase.endIndex) ??
    GUIDE_PHASES[0]
  );
}

export type FocusSurfaceKind =
  | 'home'
  | 'study-reader'
  | 'recall-focus'
  | 'debrief'
  | 'mistake-retest'
  | 'full-mock'
  | 'chapter-test';

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

export interface OnboardingBannerVisibilityInput {
  tourSeenVersion: string | null | undefined;
  activeTab: string;
  inFolder: boolean;
  focusSurface: FocusSurfaceKind | string;
  loading?: boolean;
  hasLoadError?: boolean;
}

export interface OnboardingPreferenceRecord {
  tourSeenVersion: string;
  updatedAt: string;
}

export interface TourSessionState {
  isOpen: boolean;
  slideIndex: number;
  bannerVisible: boolean;
  tourSeenVersion: string | null;
}

function getSafeStorage(storage?: StorageLike | null): StorageLike | null {
  if (storage) return storage;
  try {
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch {
    // Ignore storage access errors (private mode, sandboxed iframe, SSR)
  }
  return null;
}

export function getStoredTourSeenVersion(storage?: StorageLike | null): string | null {
  const s = getSafeStorage(storage);
  if (!s) return null;
  try {
    return s.getItem(TOUR_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function hasSeenOnboardingTour(
  storageOrVersion?: StorageLike | string | null,
): boolean {
  if (typeof storageOrVersion === 'string') {
    return storageOrVersion === TOUR_VERSION;
  }
  return getStoredTourSeenVersion(storageOrVersion) === TOUR_VERSION;
}

export function markOnboardingTourSeen(
  storage?: StorageLike | null,
  version: string = TOUR_VERSION,
): string {
  const s = getSafeStorage(storage);
  if (s) {
    try {
      s.setItem(TOUR_STORAGE_KEY, version);
    } catch {
      // Ignore storage quota/privacy errors
    }
  }
  return version;
}

export function isFocusSafeForOnboarding(focusSurface: FocusSurfaceKind | string): boolean {
  return focusSurface === 'home';
}

export function shouldShowOnboardingBanner(input: OnboardingBannerVisibilityInput): boolean {
  if (input.tourSeenVersion === TOUR_VERSION) return false;
  if (input.activeTab !== 'tests') return false;
  if (input.inFolder) return false;
  if (!isFocusSafeForOnboarding(input.focusSurface)) return false;
  if (input.loading) return false;
  if (input.hasLoadError) return false;
  return true;
}

export function clampTourSlideIndex(index: number, total: number = TOUR_SLIDE_COUNT): number {
  if (!Number.isFinite(index) || total <= 0) return 0;
  return Math.max(0, Math.min(total - 1, Math.trunc(index)));
}

export function openTourFromBanner(prev: TourSessionState): TourSessionState {
  return {
    ...prev,
    isOpen: true,
    slideIndex: 0,
  };
}

export function replayTourFromNavbar(
  prev: TourSessionState,
  focusSurface: FocusSurfaceKind | string = 'home',
): TourSessionState {
  if (!isFocusSafeForOnboarding(focusSurface)) {
    return { ...prev, isOpen: false };
  }
  return {
    ...prev,
    isOpen: true,
    slideIndex: 0,
    // Never un-hide the Home banner when replaying via the navbar `?` button.
    bannerVisible: prev.tourSeenVersion === TOUR_VERSION ? false : prev.bannerVisible,
  };
}

export function dismissOnboardingBanner(prev: TourSessionState): TourSessionState {
  return {
    ...prev,
    isOpen: false,
    tourSeenVersion: TOUR_VERSION,
    bannerVisible: false,
  };
}

export function closeOnboardingTour(
  prev: TourSessionState,
  reason: 'complete' | 'skip' | 'escape',
): TourSessionState {
  if (reason === 'complete' || reason === 'skip') {
    return {
      ...prev,
      isOpen: false,
      tourSeenVersion: TOUR_VERSION,
      bannerVisible: false,
    };
  }
  return {
    ...prev,
    isOpen: false,
    // Pressing Esc preserves existing seen status (never re-enables a hidden banner).
    bannerVisible: prev.tourSeenVersion === TOUR_VERSION ? false : prev.bannerVisible,
  };
}

export function buildOnboardingPreferencePayload(
  version: string = TOUR_VERSION,
  nowIso: string = new Date().toISOString(),
): OnboardingPreferenceRecord {
  const safeVersion = String(version || TOUR_VERSION).trim().slice(0, 32) || TOUR_VERSION;
  const safeUpdatedAt = String(nowIso || new Date().toISOString()).trim().slice(0, 64);
  return {
    tourSeenVersion: safeVersion,
    updatedAt: safeUpdatedAt,
  };
}

export function normalizeOnboardingPreference(
  raw: Record<string, unknown> | null | undefined,
): OnboardingPreferenceRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const version = typeof raw.tourSeenVersion === 'string' ? raw.tourSeenVersion.trim() : '';
  if (!version || version.length > 32) return null;
  const updatedAt =
    typeof raw.updatedAt === 'string' && raw.updatedAt.trim().length > 0
      ? raw.updatedAt.trim().slice(0, 64)
      : new Date().toISOString();
  return { tourSeenVersion: version, updatedAt };
}

export function shouldMirrorOnboardingToCloud(
  localVersion: string | null | undefined,
  cloudVersion: string | null | undefined,
): 'push' | 'pull' | 'none' {
  const localSeen = localVersion === TOUR_VERSION;
  const cloudSeen = cloudVersion === TOUR_VERSION;
  if (localSeen && !cloudSeen) return 'push';
  if (!localSeen && cloudSeen) return 'pull';
  return 'none';
}
