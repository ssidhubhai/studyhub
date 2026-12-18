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
} from './lib/cbt-helpers';
import { LruCache } from './lib/lru-cache';
import { filterQuestionsForPdfExport, getPdfExportCounts, PdfExportMode } from './lib/pdf-export';
import { ExamTimer, ExamTimerControllerProps } from './components/ExamTimer';
import { ReportSolutionsList, ReportSolutionsListProps } from './components/ReportSolutionsList';
import { PdfExportModal } from './components/PdfExportModal';
import { PdfPrintPayload, PdfPrintView } from './components/PdfPrintView';
import { StudyReader, StudyReaderProps } from './components/StudyReader';
import './index.css';

let examTimerRoot: Root | null = null;
let reportSolutionsRoot: Root | null = null;
let pdfModalRoot: Root | null = null;
let pdfPrintRoot: Root | null = null;
let studyReaderRoot: Root | null = null;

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

  openPdfExportPicker(basePayload) {
    const modalHost = ensureHostElement('pdfExportModalHost');
    const printHost = ensureHostElement('pdfPrintRootHost');

    if (!pdfModalRoot) {
      pdfModalRoot = createRoot(modalHost);
    }
    if (!pdfPrintRoot) {
      pdfPrintRoot = createRoot(printHost);
    }

    const cleanupPrint = () => {
      document.documentElement.classList.remove('studyhub-printing');
      if (pdfPrintRoot) {
        pdfPrintRoot.render(null);
      }
    };

    const closePicker = () => {
      if (pdfModalRoot) {
        pdfModalRoot.render(null);
      }
    };

    const handleConfirm = (mode: PdfExportMode) => {
      closePicker();
      const fullPayload: PdfPrintPayload = { ...basePayload, mode };

      const handleReadyToPrint = () => {
        document.documentElement.classList.add('studyhub-printing');
        let cleaned = false;
        const doCleanup = () => {
          if (cleaned) return;
          cleaned = true;
          window.removeEventListener('afterprint', doCleanup);
          cleanupPrint();
        };
        window.addEventListener('afterprint', doCleanup, { once: true });
        try {
          window.print();
        } finally {
          // Safety fallback in headless/non-afterprint environments without tearing down active print preview
          window.setTimeout(() => {
            if (!window.matchMedia || !window.matchMedia('print').matches) {
              doCleanup();
            }
          }, 2500);
        }
      };

      pdfPrintRoot?.render(
        <PdfPrintView payload={fullPayload} onReadyToPrint={handleReadyToPrint} />,
      );
    };

    pdfModalRoot.render(
      <PdfExportModal
        open={true}
        testTitle={basePayload.testTitle}
        questions={basePayload.questions}
        onClose={closePicker}
        onConfirmExport={handleConfirm}
      />,
    );
  },

  closePdfExportPicker() {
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
    StudyHubHelpers?: {
      createTimestampTimerState: typeof createTimestampTimerState;
      computeTimerSnapshot: typeof computeTimerSnapshot;
      pauseTimestampTimer: typeof pauseTimestampTimer;
      resumeTimestampTimer: typeof resumeTimestampTimer;
      switchQuestionTimer: typeof switchQuestionTimer;
      extractTargetedReattemptIds: typeof extractTargetedReattemptIds;
      buildBookmarkId: typeof buildBookmarkId;
      resolveBookmarkSubject: typeof resolveBookmarkSubject;
      filterQuestionsForPdfExport: typeof filterQuestionsForPdfExport;
      getPdfExportCounts: typeof getPdfExportCounts;
      LruCache: typeof LruCache;
    };
    StudyHubReact?: StudyHubReactBridge;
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
  filterQuestionsForPdfExport,
  getPdfExportCounts,
  LruCache,
};
window.StudyHubReact = StudyHubReact;

if (typeof window.__studyhubBoot === 'function') {
  window.__studyhubBoot();
}
