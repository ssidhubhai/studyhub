import React from 'react';
import { createRoot, Root } from 'react-dom/client';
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
  groupAndSortBookmarks,
  sortBookmarksRecent,
} from './lib/cbt-helpers';
import { LruCache } from './lib/lru-cache';
import {
  buildPortableReportHtml,
  filterQuestionsForPdfExport,
  getPdfExportCounts,
  PdfExportMode,
} from './lib/pdf-export';
import { ExamTimer, ExamTimerControllerProps } from './components/ExamTimer';
import { ReportSolutionsList, ReportSolutionsListProps } from './components/ReportSolutionsList';
import { PdfExportModal, PdfExportStage } from './components/PdfExportModal';
import { PdfPrintPayload, PdfPrintView } from './components/PdfPrintView';
import { StudyReader, StudyReaderProps } from './components/StudyReader';
import { QuickReviseView, QuickReviseViewProps } from './components/QuickReviseView';
import { RecallView, RecallViewProps } from './components/RecallView';
import { CloudAuthControl, CloudAuthControlProps } from './components/CloudAuthControl';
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
} from './lib/recall-helpers';
import './index.css';

let examTimerRoot: Root | null = null;
let reportSolutionsRoot: Root | null = null;
let pdfModalRoot: Root | null = null;
let pdfPrintRoot: Root | null = null;
let studyReaderRoot: Root | null = null;
let quickReviseRoot: Root | null = null;
let recallRoot: Root | null = null;
let cloudAuthRoot: Root | null = null;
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
  renderStudyReader: (mountEl: HTMLElement | null, props: StudyReaderProps) => void;
  unmountStudyReader: () => void;
  renderQuickRevise: (mountEl: HTMLElement | null, props: QuickReviseViewProps) => void;
  unmountQuickRevise: () => void;
  renderRecallView: (mountEl: HTMLElement | null, props: RecallViewProps) => void;
  unmountRecallView: () => void;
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
    examTimerRoot.render(<ExamTimer {...props} />);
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
    reportSolutionsRoot.render(<ReportSolutionsList {...props} />);
  },

  unmountReportSolutions() {
    if (reportSolutionsRoot) {
      reportSolutionsRoot.render(null);
    }
  },

  renderStudyReader(mountEl, props) {
    const host = mountEl || ensureHostElement('studyReaderHost');
    if (!studyReaderRoot) {
      studyReaderRoot = createRoot(host);
    }
    studyReaderRoot.render(<StudyReader key={props.packId} {...props} />);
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
    quickReviseRoot.render(<QuickReviseView {...props} />);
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
    recallRoot.render(<RecallView {...props} />);
  },

  unmountRecallView() {
    if (recallRoot) {
      recallRoot.render(null);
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
        />,
      );
    };

    const renderModal = () => {
      if (!isOpen || !pdfModalRoot) return;
      pdfModalRoot.render(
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
        />,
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
      extractTargetedReattemptIds: typeof extractTargetedReattemptIds;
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
      LruCache: typeof LruCache;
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
  extractTargetedReattemptIds,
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
  LruCache,
};
window.StudyHubReact = StudyHubReact;

if (typeof window.__studyhubBoot === 'function') {
  window.__studyhubBoot();
}
