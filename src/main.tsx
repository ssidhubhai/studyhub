import React, { Suspense, lazy } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { StudyHubDB } from './lib/db';
import {
  createTimestampTimerState,
  computeTimerSnapshot,
  pauseTimestampTimer,
  resumeTimestampTimer,
  switchQuestionTimer,
  computeExamEndTimestamp,
  evaluateFullMockReopen,
  shouldRecordFocusLoss,
} from './lib/timer';
import {
  extractTargetedReattemptIds,
  extractQuestionSnippet,
  buildBookmarkId,
  resolveBookmarkSubject,
  groupAndSortBookmarks,
  sortBookmarksRecent,
} from './lib/cbt-helpers';
import { LruCache } from './lib/lru-cache';
import {
  loadStudyFile,
  writeStudyFileCache,
  evictStudyFileCache,
  clearStudyFileMemoryCache,
  computeManifestItemVersion,
  resolveStudyFileKey,
} from './lib/file-loader';
import {
  buildPortableReportHtml,
  filterQuestionsForPdfExport,
  getPdfExportCounts,
  PdfExportMode,
} from './lib/pdf-export';
import { CloudAuthControl, CloudAuthControlProps } from './components/CloudAuthControl';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import {
  MISTAKE_TAGS,
  buildMistakeTagKey,
  toggleMistakeTagInMap,
  countMistakeTagsForAttempt,
  loadMistakeTagMap,
  saveMistakeTagMap,
  migrateLegacyMistakeTag,
  getMistakeTagLabel,
  isRecallEligibleMistakeTag,
} from './lib/mistake-tags';
import {
  MISTAKE_RECALL_DECK_ID,
  DEBRIEF_SESSION_STORAGE_PREFIX,
  buildMistakeVaultId,
  normalizeMistakeVaultRecord,
  getEffectiveMistakeStatus,
  getMistakeOutcome,
  resolveOutcomeFromQuestionStatus,
  getDueMistakes,
  estimateMistakeReTestMinutes,
  advanceMistakeSchedule,
  applyMistakeReTestOutcome,
  buildMistakeSnapshotFromQuestion,
  getTopPreFlightRules,
  buildMistakeRecallDeck,
  loadDebriefSession,
  saveDebriefSession,
  clearDebriefSession,
  getDebriefRemainingCount,
  getNextDebriefCardIndex,
} from './lib/mistake-vault';
import {
  computeStudentProgress,
  computeProgressRangeSummary,
  formatTrackerDuration,
} from './lib/progressTracker';
import {
  shouldSuppressMentorCheckIn,
  evaluateSprintExit,
  filterAvailableSprintItems,
} from './lib/mentor-sprint';
import type { ExamTimerControllerProps } from './components/ExamTimer';
import type { ReportSolutionsListProps } from './components/ReportSolutionsList';
import type { PerformanceReportProps } from './components/PerformanceReport';
import type { PdfExportStage } from './components/PdfExportModal';
import type { PdfPrintPayload } from './components/PdfPrintView';
import type { StudyReaderProps } from './components/StudyReader';
import type { QuickReviseViewProps } from './components/QuickReviseView';
import type { RecallViewProps } from './components/RecallView';
import type { MistakeVaultViewProps } from './components/MistakeVaultView';
import type { CrossMockIntelligenceProps } from './components/CrossMockIntelligence';
import type { OnboardingTourProps } from './components/OnboardingTour';
import { HomeProgressStrip, type HomeProgressStripProps } from './components/HomeProgressStrip';
import type { ProgressReportModalProps } from './components/ProgressReportModal';
import {
  TOUR_VERSION,
  TOUR_STORAGE_KEY,
  ONBOARDING_PREF_DOC_ID,
  TOUR_SLIDE_COUNT,
  getStoredTourSeenVersion,
  hasSeenOnboardingTour,
  markOnboardingTourSeen,
  isFocusSafeForOnboarding,
  shouldShowOnboardingBanner,
  clampTourSlideIndex,
  openTourFromBanner,
  replayTourFromNavbar,
  dismissOnboardingBanner,
  closeOnboardingTour,
  buildOnboardingPreferencePayload,
  normalizeOnboardingPreference,
  shouldMirrorOnboardingToCloud,
} from './lib/onboarding-helpers';
import { StudyHubCloud } from './lib/cloudSync';
import {
  resolveVaultSubject,
  filterRevisionVaultItems,
  computeRevisionVaultCounts,
  buildVaultSourceLabel,
  isRedundantVaultTitle,
  stripHtmlToText,
} from './lib/vault-helpers';
import {
  validateRecallDeck,
  isRecallDeckObject,
  normalizeRecallDeck,
  computeDeckMastery,
  searchRecallCards,
} from './lib/recall-helpers';
import {
  WORKSPACE_SUBJECT_FOLDERS,
  SUB_FOLDER_METAS,
  isRecallItem,
  isReaderPackItem,
  normalizeWorkspaceSubject,
  getSubjectDisplayLabel,
  classifyItemSubFolder,
  getSubFolderMeta,
  buildSubjectSummaries,
  buildSubjectSubfolders,
  selectDisplayTags,
  searchWorkspaceItems,
  buildContinueStudyingEntries,
  buildSubjectCategoryTabs,
  formatStarredRowBadge,
  normalizeManifestDocument,
  serializeManifestDocument,
  parseFolderPathSegments,
  buildFolderPathLabel,
  getChildFolders,
  getFolderSubtreeIds,
  getFolderSubtreeItemCount,
  getFolderDirectItemCount,
  ensureVirtualFolderPath,
  resolveBatchFolderAssignments,
  formatUploadBatchSummary,
  createVirtualFolder,
  renameVirtualFolder,
  deleteVirtualFolderSafe,
  moveItemToFolder,
  getFolderDisplayLabel,
  setFolderDisplayLabel,
  renameManifestItem,
  isFilePathShared,
  moveManifestItemToTarget,
  duplicateManifestItem,
  moveVirtualFolderToTarget,
  duplicateVirtualFolderToTarget,
  cloneHistorySnapshot,
  pushHistorySnapshot,
  popUndoSnapshot,
  popRedoSnapshot,
  sanitizeVideoUrl,
  isValidHttpsVideoUrl,
  resolveQuestionVideoUrl,
  hasQuestionSolution,
  getAvailableSubfoldersForUpload,
  resolveUploadDestinationPreview,
} from './lib/workspace-helpers';
import {
  normalizeTestAnalytics,
  normalizeDifficulty,
  resolveQuestionChapter,
  resolveQuestionIdealTimeSec,
  interpolateShiftPercentile,
  computeChapterDifficultyMatrix,
  computeTimeTrapDiagnostics,
  computeExtendedReportAnalytics,
  DEFAULT_CANDIDATE_BASE,
  DEFAULT_JEE_ADVANCED_CUTOFFS,
  isFullMockTest,
  formatDifficultyLabel,
  normalizeShiftMeta,
  estimateCrlRankFromPercentile,
  interpolateShiftMetaPercentile,
  computeSubjectSectionMatrix,
  computeFourQuadrantForensics,
  computeHourlyStaminaSplit,
  computeAnswerSwitchAudit,
  computeForensicDifficultyChapter,
  buildMistakeLogMarkdown,
  resolveQuestionSubtopic,
  computeNetNegatives,
  computeRecoverableMarks,
  computeNegativeMarkClassifier,
  computeWhatIfSimulation,
  computeSubjectDifficultyHeatmap,
  computeChapterActionBuckets,
  computeQuestionSelectionIQ,
  computeRoundStrategyReplay,
  computeTiltDominoStreaks,
  computeAttemptTimelineStrip,
  computePostMockPrescription,
  buildDebriefPriorityIds,
} from './lib/analytics-helpers';
import './index.css';

// Lazy-load heavy workspaces and overlays so initial Dashboard bundle stays lean
const ExamTimer = lazy(() =>
  import('./components/ExamTimer').then((m) => ({ default: m.ExamTimer })),
);
const ReportSolutionsList = lazy(() =>
  import('./components/ReportSolutionsList').then((m) => ({ default: m.ReportSolutionsList })),
);
const PerformanceReport = lazy(() =>
  import('./components/PerformanceReport').then((m) => ({ default: m.PerformanceReport })),
);
const PdfExportModal = lazy(() =>
  import('./components/PdfExportModal').then((m) => ({ default: m.PdfExportModal })),
);
const PdfPrintView = lazy(() =>
  import('./components/PdfPrintView').then((m) => ({ default: m.PdfPrintView })),
);
const StudyReader = lazy(() =>
  import('./components/StudyReader').then((m) => ({ default: m.StudyReader })),
);
const QuickReviseView = lazy(() =>
  import('./components/QuickReviseView').then((m) => ({ default: m.QuickReviseView })),
);
const RecallView = lazy(() =>
  import('./components/RecallView').then((m) => ({ default: m.RecallView })),
);
const MistakeVaultView = lazy(() =>
  import('./components/MistakeVaultView').then((m) => ({ default: m.MistakeVaultView })),
);
const CrossMockIntelligence = lazy(() =>
  import('./components/CrossMockIntelligence').then((m) => ({ default: m.CrossMockIntelligence })),
);
const OnboardingTour = lazy(() =>
  import('./components/OnboardingTour').then((m) => ({ default: m.OnboardingTour })),
);
const ProgressReportModal = lazy(() =>
  import('./components/ProgressReportModal').then((m) => ({ default: m.ProgressReportModal })),
);

function ViewFallback({ label }: { label: string }) {
  return (
    <div
      className="flex items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-10 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400"
      role="status"
      aria-live="polite"
    >
      {label}
    </div>
  );
}

let examTimerRoot: Root | null = null;
let reportSolutionsRoot: Root | null = null;
let performanceReportRoot: Root | null = null;
let pdfModalRoot: Root | null = null;
let pdfPrintRoot: Root | null = null;
let studyReaderRoot: Root | null = null;
let quickReviseRoot: Root | null = null;
let recallRoot: Root | null = null;
let mistakeVaultRoot: Root | null = null;
let crossMockRoot: Root | null = null;
let onboardingTourRoot: Root | null = null;
let homeProgressStripRoot: Root | null = null;
let progressReportRoot: Root | null = null;
let cloudAuthRoot: Root | null = null;
let pwaInstallRoot: Root | null = null;
let offlineIndicatorRoot: Root | null = null;
let activePdfCloseHandler: (() => void) | null = null;

function ensureHostElement(id: string): HTMLElement {
  let el = document.getElementById(id);
  if (!el) {
    el = document.createElement('div');
    el.id = id;
    document.body.appendChild(el);
  }
  return el;
}

export interface StudyHubReactBridge {
  createTestLruCache: (maxSize?: number) => LruCache<string, unknown>;
  renderExamTimer: (mountEl: HTMLElement | null, props: ExamTimerControllerProps) => void;
  unmountExamTimer: () => void;
  renderReportSolutions: (mountEl: HTMLElement | null, props: ReportSolutionsListProps) => void;
  unmountReportSolutions: () => void;
  renderPerformanceReport: (mountEl: HTMLElement | null, props: PerformanceReportProps) => void;
  unmountPerformanceReport: () => void;
  renderStudyReader: (mountEl: HTMLElement | null, props: StudyReaderProps) => void;
  unmountStudyReader: () => void;
  renderQuickRevise: (mountEl: HTMLElement | null, props: QuickReviseViewProps) => void;
  unmountQuickRevise: () => void;
  renderRecallView: (mountEl: HTMLElement | null, props: RecallViewProps) => void;
  unmountRecallView: () => void;
  renderMistakeVault: (mountEl: HTMLElement | null, props: MistakeVaultViewProps) => void;
  unmountMistakeVault: () => void;
  renderCrossMockIntelligence: (mountEl: HTMLElement | null, props: CrossMockIntelligenceProps) => void;
  unmountCrossMockIntelligence: () => void;
  renderOnboardingTour: (props: OnboardingTourProps) => void;
  unmountOnboardingTour: () => void;
  renderHomeProgressStrip: (mountEl: HTMLElement | null, props: HomeProgressStripProps) => void;
  unmountHomeProgressStrip: () => void;
  renderProgressReportModal: (props: ProgressReportModalProps) => void;
  unmountProgressReportModal: () => void;
  renderCloudAuthControl: (mountEl: HTMLElement | null, props?: CloudAuthControlProps) => void;
  unmountCloudAuthControl: () => void;
  openPdfExportPicker: (payload: Omit<PdfPrintPayload, 'mode'>) => void;
  closePdfExportPicker: () => void;
}

const StudyHubReact: StudyHubReactBridge = {
  createTestLruCache(maxSize = 3) {
    return new LruCache<string, unknown>(maxSize);
  },

  renderExamTimer(mountEl, props) {
    if (!mountEl) return;
    if (!examTimerRoot) {
      examTimerRoot = createRoot(mountEl);
    }
    examTimerRoot.render(
      <Suspense fallback={null}>
        <ExamTimer {...props} />
      </Suspense>,
    );
  },

  unmountExamTimer() {
    if (examTimerRoot) {
      examTimerRoot.render(null);
    }
  },

  renderReportSolutions(mountEl, props) {
    if (!mountEl) return;
    if (!reportSolutionsRoot) {
      reportSolutionsRoot = createRoot(mountEl);
    }
    reportSolutionsRoot.render(
      <Suspense fallback={<ViewFallback label="Loading solutions…" />}>
        <ReportSolutionsList {...props} />
      </Suspense>,
    );
  },

  unmountReportSolutions() {
    if (reportSolutionsRoot) {
      reportSolutionsRoot.render(null);
    }
  },

  renderPerformanceReport(mountEl, props) {
    if (!mountEl) return;
    if (!performanceReportRoot) {
      performanceReportRoot = createRoot(mountEl);
    }
    performanceReportRoot.render(
      <Suspense fallback={<ViewFallback label="Loading Performance Report…" />}>
        <PerformanceReport {...props} />
      </Suspense>,
    );
  },

  unmountPerformanceReport() {
    if (performanceReportRoot) {
      performanceReportRoot.render(null);
    }
  },

  renderStudyReader(mountEl, props) {
    const host = mountEl || ensureHostElement('studyReaderHost');
    if (!studyReaderRoot) {
      studyReaderRoot = createRoot(host);
    }
    studyReaderRoot.render(
      <Suspense
        fallback={
          <div className="reader-overlay items-center justify-center">
            <ViewFallback label="Loading Study Reader…" />
          </div>
        }
      >
        <StudyReader key={props.packId} {...props} />
      </Suspense>,
    );
  },

  unmountStudyReader() {
    if (studyReaderRoot) {
      studyReaderRoot.render(null);
    }
  },

  renderQuickRevise(mountEl, props) {
    if (!mountEl) return;
    if (!quickReviseRoot) {
      quickReviseRoot = createRoot(mountEl);
    }
    quickReviseRoot.render(
      <Suspense fallback={<ViewFallback label="Loading Quick Revise…" />}>
        <QuickReviseView {...props} />
      </Suspense>,
    );
  },

  unmountQuickRevise() {
    if (quickReviseRoot) {
      quickReviseRoot.render(null);
    }
  },

  renderRecallView(mountEl, props) {
    if (!mountEl) return;
    if (!recallRoot) {
      recallRoot = createRoot(mountEl);
    }
    recallRoot.render(
      <Suspense fallback={<ViewFallback label="Loading Recall…" />}>
        <RecallView {...props} />
      </Suspense>,
    );
  },

  unmountRecallView() {
    if (recallRoot) {
      recallRoot.render(null);
    }
  },

  renderMistakeVault(mountEl, props) {
    if (!mountEl) return;
    if (!mistakeVaultRoot) {
      mistakeVaultRoot = createRoot(mountEl);
    }
    mistakeVaultRoot.render(
      <Suspense fallback={<ViewFallback label="Loading Mistake Vault…" />}>
        <MistakeVaultView {...props} />
      </Suspense>,
    );
  },

  unmountMistakeVault() {
    if (mistakeVaultRoot) {
      mistakeVaultRoot.render(null);
    }
  },

  renderCrossMockIntelligence(mountEl, props) {
    if (!mountEl) return;
    if (!crossMockRoot) {
      crossMockRoot = createRoot(mountEl);
    }
    crossMockRoot.render(
      <Suspense fallback={null}>
        <CrossMockIntelligence {...props} />
      </Suspense>,
    );
  },

  unmountCrossMockIntelligence() {
    if (crossMockRoot) {
      crossMockRoot.render(null);
    }
  },

  renderOnboardingTour(props) {
    const host = ensureHostElement('onboardingTourHost');
    if (!onboardingTourRoot) {
      onboardingTourRoot = createRoot(host);
    }
    onboardingTourRoot.render(
      <Suspense fallback={null}>
        <OnboardingTour {...props} />
      </Suspense>,
    );
  },

  unmountOnboardingTour() {
    if (onboardingTourRoot) {
      onboardingTourRoot.render(null);
    }
  },

  renderHomeProgressStrip(mountEl, props) {
    if (!mountEl) return;
    if (!homeProgressStripRoot) {
      homeProgressStripRoot = createRoot(mountEl);
    }
    homeProgressStripRoot.render(<HomeProgressStrip {...props} />);
  },

  unmountHomeProgressStrip() {
    if (homeProgressStripRoot) {
      homeProgressStripRoot.render(null);
    }
  },

  renderProgressReportModal(props) {
    const host = ensureHostElement('progressReportHost');
    if (!progressReportRoot) {
      progressReportRoot = createRoot(host);
    }
    progressReportRoot.render(
      <Suspense fallback={null}>
        <ProgressReportModal {...props} />
      </Suspense>,
    );
  },

  unmountProgressReportModal() {
    if (progressReportRoot) {
      progressReportRoot.render(null);
    }
  },

  renderCloudAuthControl(mountEl, props = {}) {
    if (!mountEl) return;
    if (!cloudAuthRoot) {
      cloudAuthRoot = createRoot(mountEl);
    }
    cloudAuthRoot.render(<CloudAuthControl {...props} />);
  },

  unmountCloudAuthControl() {
    if (cloudAuthRoot) {
      cloudAuthRoot.render(null);
    }
  },

  openPdfExportPicker(basePayload) {
    if (activePdfCloseHandler) {
      activePdfCloseHandler();
    }

    const modalHost = ensureHostElement('pdfExportModalHost');
    const printHost = ensureHostElement('pdfPrintRootHost');

    if (!pdfModalRoot) {
      pdfModalRoot = createRoot(modalHost);
    }
    if (!pdfPrintRoot) {
      pdfPrintRoot = createRoot(printHost);
    }

    let isOpen = true;
    let stage: PdfExportStage = 'select';
    let progressDone = 0;
    let progressTotal = 0;
    let selectedCount = 0;
    let preparedRootHtml = '';
    let exportToken = 0;
    let afterPrintHandler: (() => void) | null = null;

    const detachAfterPrint = () => {
      if (afterPrintHandler) {
        window.removeEventListener('afterprint', afterPrintHandler);
        afterPrintHandler = null;
      }
    };

    const cleanupPrintOnly = () => {
      detachAfterPrint();
      document.documentElement.classList.remove('studyhub-printing');
      if (pdfPrintRoot) {
        pdfPrintRoot.render(null);
      }
    };

    const closePicker = () => {
      if (!isOpen) return;
      isOpen = false;
      exportToken++;
      cleanupPrintOnly();
      if (pdfModalRoot) {
        pdfModalRoot.render(null);
      }
      if (activePdfCloseHandler === closePicker) {
        activePdfCloseHandler = null;
      }
    };

    activePdfCloseHandler = closePicker;

    const triggerBrowserPrint = () => {
      if (!isOpen) return;
      document.documentElement.classList.add('studyhub-printing');
      detachAfterPrint();
      afterPrintHandler = () => {
        closePicker();
      };
      window.addEventListener('afterprint', afterPrintHandler, { once: true });
      try {
        window.print();
      } catch {
        // Fallback controls in the 'ready' modal remain available
      }
    };

    const handleDownloadHtmlFallback = () => {
      const rootHtml =
        preparedRootHtml || document.getElementById('studyhubPrintRoot')?.outerHTML || '';
      if (!rootHtml) return;
      const htmlDoc = buildPortableReportHtml(basePayload.testTitle, rootHtml);
      const blob = new Blob([htmlDoc], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const slug =
        String(basePayload.testTitle || 'studyhub-report')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '') || 'studyhub-report';
      const a = document.createElement('a');
      a.href = url;
      a.download = `${slug}-report.html`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    const handleCancelPreparing = () => {
      if (!isOpen) return;
      exportToken++;
      cleanupPrintOnly();
      stage = 'select';
      progressDone = 0;
      progressTotal = 0;
      preparedRootHtml = '';
      renderModal();
    };

    const handleConfirm = (mode: PdfExportMode) => {
      if (!isOpen) return;
      exportToken++;
      const myToken = exportToken;
      const filtered = filterQuestionsForPdfExport(basePayload.questions, mode);
      stage = 'preparing';
      progressDone = 0;
      progressTotal = filtered.length;
      selectedCount = filtered.length;
      preparedRootHtml = '';
      renderModal();

      const fullPayload: PdfPrintPayload = { ...basePayload, mode };
      pdfPrintRoot?.render(
        <Suspense fallback={null}>
          <PdfPrintView
            key={myToken}
            payload={fullPayload}
            onProgress={(done, total) => {
              if (!isOpen || myToken !== exportToken) return;
              progressDone = done;
              progressTotal = total;
              renderModal();
            }}
            onReadyToPrint={(rootHtml) => {
              if (!isOpen || myToken !== exportToken) return;
              preparedRootHtml = rootHtml;
              progressDone = progressTotal;
              stage = 'ready';
              renderModal();
              triggerBrowserPrint();
            }}
          />
        </Suspense>,
      );
    };

    const renderModal = () => {
      if (!isOpen || !pdfModalRoot) return;
      pdfModalRoot.render(
        <Suspense fallback={null}>
          <PdfExportModal
            open={true}
            testTitle={basePayload.testTitle}
            questions={basePayload.questions}
            stage={stage}
            progressDone={progressDone}
            progressTotal={progressTotal}
            selectedCount={selectedCount}
            onClose={closePicker}
            onConfirmExport={handleConfirm}
            onCancelPreparing={handleCancelPreparing}
            onTriggerPrint={triggerBrowserPrint}
            onDownloadHtmlFallback={handleDownloadHtmlFallback}
          />
        </Suspense>,
      );
    };

    renderModal();
  },

  closePdfExportPicker() {
    if (activePdfCloseHandler) {
      activePdfCloseHandler();
      return;
    }
    if (pdfModalRoot) {
      pdfModalRoot.render(null);
    }
    document.documentElement.classList.remove('studyhub-printing');
    if (pdfPrintRoot) {
      pdfPrintRoot.render(null);
    }
  },
};

declare global {
  interface Window {
    StudyHubDB?: typeof StudyHubDB;
    StudyHubCloud?: typeof StudyHubCloud;
    StudyHubHelpers?: {
      createTimestampTimerState: typeof createTimestampTimerState;
      computeTimerSnapshot: typeof computeTimerSnapshot;
      pauseTimestampTimer: typeof pauseTimestampTimer;
      resumeTimestampTimer: typeof resumeTimestampTimer;
      switchQuestionTimer: typeof switchQuestionTimer;
      computeExamEndTimestamp: typeof computeExamEndTimestamp;
      evaluateFullMockReopen: typeof evaluateFullMockReopen;
      shouldRecordFocusLoss: typeof shouldRecordFocusLoss;
      extractTargetedReattemptIds: typeof extractTargetedReattemptIds;
      extractQuestionSnippet: typeof extractQuestionSnippet;
      buildBookmarkId: typeof buildBookmarkId;
      resolveBookmarkSubject: typeof resolveBookmarkSubject;
      groupAndSortBookmarks: typeof groupAndSortBookmarks;
      sortBookmarksRecent: typeof sortBookmarksRecent;
      filterQuestionsForPdfExport: typeof filterQuestionsForPdfExport;
      getPdfExportCounts: typeof getPdfExportCounts;
      buildPortableReportHtml: typeof buildPortableReportHtml;
      resolveVaultSubject: typeof resolveVaultSubject;
      filterRevisionVaultItems: typeof filterRevisionVaultItems;
      computeRevisionVaultCounts: typeof computeRevisionVaultCounts;
      buildVaultSourceLabel: typeof buildVaultSourceLabel;
      isRedundantVaultTitle: typeof isRedundantVaultTitle;
      stripHtmlToText: typeof stripHtmlToText;
      validateRecallDeck: typeof validateRecallDeck;
      isRecallDeckObject: typeof isRecallDeckObject;
      normalizeRecallDeck: typeof normalizeRecallDeck;
      computeDeckMastery: typeof computeDeckMastery;
      searchRecallCards: typeof searchRecallCards;
      WORKSPACE_SUBJECT_FOLDERS: typeof WORKSPACE_SUBJECT_FOLDERS;
      SUB_FOLDER_METAS: typeof SUB_FOLDER_METAS;
      isRecallItem: typeof isRecallItem;
      isReaderPackItem: typeof isReaderPackItem;
      normalizeWorkspaceSubject: typeof normalizeWorkspaceSubject;
      getSubjectDisplayLabel: typeof getSubjectDisplayLabel;
      classifyItemSubFolder: typeof classifyItemSubFolder;
      getSubFolderMeta: typeof getSubFolderMeta;
      buildSubjectSummaries: typeof buildSubjectSummaries;
      buildSubjectSubfolders: typeof buildSubjectSubfolders;
      selectDisplayTags: typeof selectDisplayTags;
      searchWorkspaceItems: typeof searchWorkspaceItems;
      buildContinueStudyingEntries: typeof buildContinueStudyingEntries;
      buildSubjectCategoryTabs: typeof buildSubjectCategoryTabs;
      formatStarredRowBadge: typeof formatStarredRowBadge;
      normalizeManifestDocument: typeof normalizeManifestDocument;
      serializeManifestDocument: typeof serializeManifestDocument;
      parseFolderPathSegments: typeof parseFolderPathSegments;
      buildFolderPathLabel: typeof buildFolderPathLabel;
      getChildFolders: typeof getChildFolders;
      getFolderSubtreeIds: typeof getFolderSubtreeIds;
      getFolderSubtreeItemCount: typeof getFolderSubtreeItemCount;
      getFolderDirectItemCount: typeof getFolderDirectItemCount;
      ensureVirtualFolderPath: typeof ensureVirtualFolderPath;
      resolveBatchFolderAssignments: typeof resolveBatchFolderAssignments;
      formatUploadBatchSummary: typeof formatUploadBatchSummary;
      createVirtualFolder: typeof createVirtualFolder;
      renameVirtualFolder: typeof renameVirtualFolder;
      deleteVirtualFolderSafe: typeof deleteVirtualFolderSafe;
      moveItemToFolder: typeof moveItemToFolder;
      getFolderDisplayLabel: typeof getFolderDisplayLabel;
      setFolderDisplayLabel: typeof setFolderDisplayLabel;
      renameManifestItem: typeof renameManifestItem;
      isFilePathShared: typeof isFilePathShared;
      moveManifestItemToTarget: typeof moveManifestItemToTarget;
      duplicateManifestItem: typeof duplicateManifestItem;
      moveVirtualFolderToTarget: typeof moveVirtualFolderToTarget;
      duplicateVirtualFolderToTarget: typeof duplicateVirtualFolderToTarget;
      cloneHistorySnapshot: typeof cloneHistorySnapshot;
      pushHistorySnapshot: typeof pushHistorySnapshot;
      popUndoSnapshot: typeof popUndoSnapshot;
      popRedoSnapshot: typeof popRedoSnapshot;
      sanitizeVideoUrl: typeof sanitizeVideoUrl;
      isValidHttpsVideoUrl: typeof isValidHttpsVideoUrl;
      resolveQuestionVideoUrl: typeof resolveQuestionVideoUrl;
      hasQuestionSolution: typeof hasQuestionSolution;
      getAvailableSubfoldersForUpload: typeof getAvailableSubfoldersForUpload;
      resolveUploadDestinationPreview: typeof resolveUploadDestinationPreview;
      normalizeTestAnalytics: typeof normalizeTestAnalytics;
      normalizeDifficulty: typeof normalizeDifficulty;
      resolveQuestionChapter: typeof resolveQuestionChapter;
      resolveQuestionIdealTimeSec: typeof resolveQuestionIdealTimeSec;
      interpolateShiftPercentile: typeof interpolateShiftPercentile;
      computeChapterDifficultyMatrix: typeof computeChapterDifficultyMatrix;
      computeTimeTrapDiagnostics: typeof computeTimeTrapDiagnostics;
      computeExtendedReportAnalytics: typeof computeExtendedReportAnalytics;
      DEFAULT_CANDIDATE_BASE: typeof DEFAULT_CANDIDATE_BASE;
      DEFAULT_JEE_ADVANCED_CUTOFFS: typeof DEFAULT_JEE_ADVANCED_CUTOFFS;
      isFullMockTest: typeof isFullMockTest;
      formatDifficultyLabel: typeof formatDifficultyLabel;
      normalizeShiftMeta: typeof normalizeShiftMeta;
      estimateCrlRankFromPercentile: typeof estimateCrlRankFromPercentile;
      interpolateShiftMetaPercentile: typeof interpolateShiftMetaPercentile;
      computeSubjectSectionMatrix: typeof computeSubjectSectionMatrix;
      computeFourQuadrantForensics: typeof computeFourQuadrantForensics;
      computeHourlyStaminaSplit: typeof computeHourlyStaminaSplit;
      computeAnswerSwitchAudit: typeof computeAnswerSwitchAudit;
      computeForensicDifficultyChapter: typeof computeForensicDifficultyChapter;
      buildMistakeLogMarkdown: typeof buildMistakeLogMarkdown;
      resolveQuestionSubtopic: typeof resolveQuestionSubtopic;
      computeNetNegatives: typeof computeNetNegatives;
      computeRecoverableMarks: typeof computeRecoverableMarks;
      computeNegativeMarkClassifier: typeof computeNegativeMarkClassifier;
      computeWhatIfSimulation: typeof computeWhatIfSimulation;
      computeSubjectDifficultyHeatmap: typeof computeSubjectDifficultyHeatmap;
      computeChapterActionBuckets: typeof computeChapterActionBuckets;
      computeQuestionSelectionIQ: typeof computeQuestionSelectionIQ;
      computeRoundStrategyReplay: typeof computeRoundStrategyReplay;
      computeTiltDominoStreaks: typeof computeTiltDominoStreaks;
      computeAttemptTimelineStrip: typeof computeAttemptTimelineStrip;
      computePostMockPrescription: typeof computePostMockPrescription;
      buildDebriefPriorityIds: typeof buildDebriefPriorityIds;
      MISTAKE_TAGS: typeof MISTAKE_TAGS;
      buildMistakeTagKey: typeof buildMistakeTagKey;
      toggleMistakeTagInMap: typeof toggleMistakeTagInMap;
      countMistakeTagsForAttempt: typeof countMistakeTagsForAttempt;
      loadMistakeTagMap: typeof loadMistakeTagMap;
      saveMistakeTagMap: typeof saveMistakeTagMap;
      migrateLegacyMistakeTag: typeof migrateLegacyMistakeTag;
      getMistakeTagLabel: typeof getMistakeTagLabel;
      isRecallEligibleMistakeTag: typeof isRecallEligibleMistakeTag;
      MISTAKE_RECALL_DECK_ID: typeof MISTAKE_RECALL_DECK_ID;
      DEBRIEF_SESSION_STORAGE_PREFIX: typeof DEBRIEF_SESSION_STORAGE_PREFIX;
      buildMistakeVaultId: typeof buildMistakeVaultId;
      normalizeMistakeVaultRecord: typeof normalizeMistakeVaultRecord;
      getEffectiveMistakeStatus: typeof getEffectiveMistakeStatus;
      getMistakeOutcome: typeof getMistakeOutcome;
      resolveOutcomeFromQuestionStatus: typeof resolveOutcomeFromQuestionStatus;
      getDueMistakes: typeof getDueMistakes;
      estimateMistakeReTestMinutes: typeof estimateMistakeReTestMinutes;
      advanceMistakeSchedule: typeof advanceMistakeSchedule;
      applyMistakeReTestOutcome: typeof applyMistakeReTestOutcome;
      buildMistakeSnapshotFromQuestion: typeof buildMistakeSnapshotFromQuestion;
      getTopPreFlightRules: typeof getTopPreFlightRules;
      buildMistakeRecallDeck: typeof buildMistakeRecallDeck;
      loadDebriefSession: typeof loadDebriefSession;
      saveDebriefSession: typeof saveDebriefSession;
      clearDebriefSession: typeof clearDebriefSession;
      getDebriefRemainingCount: typeof getDebriefRemainingCount;
      getNextDebriefCardIndex: typeof getNextDebriefCardIndex;
      computeStudentProgress: typeof computeStudentProgress;
      computeProgressRangeSummary: typeof computeProgressRangeSummary;
      formatTrackerDuration: typeof formatTrackerDuration;
      shouldSuppressMentorCheckIn: typeof shouldSuppressMentorCheckIn;
      evaluateSprintExit: typeof evaluateSprintExit;
      filterAvailableSprintItems: typeof filterAvailableSprintItems;
      loadStudyFile: typeof loadStudyFile;
      writeStudyFileCache: typeof writeStudyFileCache;
      evictStudyFileCache: typeof evictStudyFileCache;
      clearStudyFileMemoryCache: typeof clearStudyFileMemoryCache;
      computeManifestItemVersion: typeof computeManifestItemVersion;
      resolveStudyFileKey: typeof resolveStudyFileKey;
      LruCache: typeof LruCache;
      TOUR_VERSION: typeof TOUR_VERSION;
      TOUR_STORAGE_KEY: typeof TOUR_STORAGE_KEY;
      ONBOARDING_PREF_DOC_ID: typeof ONBOARDING_PREF_DOC_ID;
      TOUR_SLIDE_COUNT: typeof TOUR_SLIDE_COUNT;
      getStoredTourSeenVersion: typeof getStoredTourSeenVersion;
      hasSeenOnboardingTour: typeof hasSeenOnboardingTour;
      markOnboardingTourSeen: typeof markOnboardingTourSeen;
      isFocusSafeForOnboarding: typeof isFocusSafeForOnboarding;
      shouldShowOnboardingBanner: typeof shouldShowOnboardingBanner;
      clampTourSlideIndex: typeof clampTourSlideIndex;
      openTourFromBanner: typeof openTourFromBanner;
      replayTourFromNavbar: typeof replayTourFromNavbar;
      dismissOnboardingBanner: typeof dismissOnboardingBanner;
      closeOnboardingTour: typeof closeOnboardingTour;
      buildOnboardingPreferencePayload: typeof buildOnboardingPreferencePayload;
      normalizeOnboardingPreference: typeof normalizeOnboardingPreference;
      shouldMirrorOnboardingToCloud: typeof shouldMirrorOnboardingToCloud;
    };
    StudyHubReact?: StudyHubReactBridge;
    __studyhubBoot?: () => void;
  }
}

window.StudyHubDB = StudyHubDB;
window.StudyHubCloud = StudyHubCloud;
window.StudyHubHelpers = {
  createTimestampTimerState,
  computeTimerSnapshot,
  pauseTimestampTimer,
  resumeTimestampTimer,
  switchQuestionTimer,
  computeExamEndTimestamp,
  evaluateFullMockReopen,
  shouldRecordFocusLoss,
  extractTargetedReattemptIds,
  extractQuestionSnippet,
  buildBookmarkId,
  resolveBookmarkSubject,
  groupAndSortBookmarks,
  sortBookmarksRecent,
  filterQuestionsForPdfExport,
  getPdfExportCounts,
  buildPortableReportHtml,
  resolveVaultSubject,
  filterRevisionVaultItems,
  computeRevisionVaultCounts,
  buildVaultSourceLabel,
  isRedundantVaultTitle,
  stripHtmlToText,
  validateRecallDeck,
  isRecallDeckObject,
  normalizeRecallDeck,
  computeDeckMastery,
  searchRecallCards,
  WORKSPACE_SUBJECT_FOLDERS,
  SUB_FOLDER_METAS,
  isRecallItem,
  isReaderPackItem,
  normalizeWorkspaceSubject,
  getSubjectDisplayLabel,
  classifyItemSubFolder,
  getSubFolderMeta,
  buildSubjectSummaries,
  buildSubjectSubfolders,
  selectDisplayTags,
  searchWorkspaceItems,
  buildContinueStudyingEntries,
  buildSubjectCategoryTabs,
  formatStarredRowBadge,
  normalizeManifestDocument,
  serializeManifestDocument,
  parseFolderPathSegments,
  buildFolderPathLabel,
  getChildFolders,
  getFolderSubtreeIds,
  getFolderSubtreeItemCount,
  getFolderDirectItemCount,
  ensureVirtualFolderPath,
  resolveBatchFolderAssignments,
  formatUploadBatchSummary,
  createVirtualFolder,
  renameVirtualFolder,
  deleteVirtualFolderSafe,
  moveItemToFolder,
  getFolderDisplayLabel,
  setFolderDisplayLabel,
  renameManifestItem,
  isFilePathShared,
  moveManifestItemToTarget,
  duplicateManifestItem,
  moveVirtualFolderToTarget,
  duplicateVirtualFolderToTarget,
  cloneHistorySnapshot,
  pushHistorySnapshot,
  popUndoSnapshot,
  popRedoSnapshot,
  sanitizeVideoUrl,
  isValidHttpsVideoUrl,
  resolveQuestionVideoUrl,
  hasQuestionSolution,
  getAvailableSubfoldersForUpload,
  resolveUploadDestinationPreview,
  normalizeTestAnalytics,
  normalizeDifficulty,
  resolveQuestionChapter,
  resolveQuestionIdealTimeSec,
  interpolateShiftPercentile,
  computeChapterDifficultyMatrix,
  computeTimeTrapDiagnostics,
  computeExtendedReportAnalytics,
  DEFAULT_CANDIDATE_BASE,
  DEFAULT_JEE_ADVANCED_CUTOFFS,
  isFullMockTest,
  formatDifficultyLabel,
  normalizeShiftMeta,
  estimateCrlRankFromPercentile,
  interpolateShiftMetaPercentile,
  computeSubjectSectionMatrix,
  computeFourQuadrantForensics,
  computeHourlyStaminaSplit,
  computeAnswerSwitchAudit,
  computeForensicDifficultyChapter,
  buildMistakeLogMarkdown,
  resolveQuestionSubtopic,
  computeNetNegatives,
  computeRecoverableMarks,
  computeNegativeMarkClassifier,
  computeWhatIfSimulation,
  computeSubjectDifficultyHeatmap,
  computeChapterActionBuckets,
  computeQuestionSelectionIQ,
  computeRoundStrategyReplay,
  computeTiltDominoStreaks,
  computeAttemptTimelineStrip,
  computePostMockPrescription,
  buildDebriefPriorityIds,
  MISTAKE_TAGS,
  buildMistakeTagKey,
  toggleMistakeTagInMap,
  countMistakeTagsForAttempt,
  loadMistakeTagMap,
  saveMistakeTagMap,
  migrateLegacyMistakeTag,
  getMistakeTagLabel,
  isRecallEligibleMistakeTag,
  MISTAKE_RECALL_DECK_ID,
  DEBRIEF_SESSION_STORAGE_PREFIX,
  buildMistakeVaultId,
  normalizeMistakeVaultRecord,
  getEffectiveMistakeStatus,
  getMistakeOutcome,
  resolveOutcomeFromQuestionStatus,
  getDueMistakes,
  estimateMistakeReTestMinutes,
  advanceMistakeSchedule,
  applyMistakeReTestOutcome,
  buildMistakeSnapshotFromQuestion,
  getTopPreFlightRules,
  buildMistakeRecallDeck,
  loadDebriefSession,
  saveDebriefSession,
  clearDebriefSession,
  getDebriefRemainingCount,
  getNextDebriefCardIndex,
  computeStudentProgress,
  computeProgressRangeSummary,
  formatTrackerDuration,
  shouldSuppressMentorCheckIn,
  evaluateSprintExit,
  filterAvailableSprintItems,
  loadStudyFile,
  writeStudyFileCache,
  evictStudyFileCache,
  clearStudyFileMemoryCache,
  computeManifestItemVersion,
  resolveStudyFileKey,
  LruCache,
  TOUR_VERSION,
  TOUR_STORAGE_KEY,
  ONBOARDING_PREF_DOC_ID,
  TOUR_SLIDE_COUNT,
  getStoredTourSeenVersion,
  hasSeenOnboardingTour,
  markOnboardingTourSeen,
  isFocusSafeForOnboarding,
  shouldShowOnboardingBanner,
  clampTourSlideIndex,
  openTourFromBanner,
  replayTourFromNavbar,
  dismissOnboardingBanner,
  closeOnboardingTour,
  buildOnboardingPreferencePayload,
  normalizeOnboardingPreference,
  shouldMirrorOnboardingToCloud,
};
window.StudyHubReact = StudyHubReact;

function mountPwaChrome() {
  if (typeof document === 'undefined') return;
  const installHost = document.getElementById('pwaInstallMount');
  if (installHost && !pwaInstallRoot) {
    pwaInstallRoot = createRoot(installHost);
    pwaInstallRoot.render(<PWAInstallButton />);
  }
  const offlineHost = ensureHostElement('offlineIndicatorHost');
  if (!offlineIndicatorRoot) {
    offlineIndicatorRoot = createRoot(offlineHost);
    offlineIndicatorRoot.render(<OfflineIndicator />);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', mountPwaChrome, { once: true });
} else {
  mountPwaChrome();
}

if (typeof window.__studyhubBoot === 'function') {
  window.__studyhubBoot();
}
