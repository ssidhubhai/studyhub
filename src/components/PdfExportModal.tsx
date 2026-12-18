import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock, Download, FileDown, FileText, Printer, Sparkles, X } from 'lucide-react';
import { getPdfExportCounts, PdfEvaluatedQuestion, PdfExportMode } from '../lib/pdf-export';

export type PdfExportStage = 'select' | 'preparing' | 'ready';

export interface PdfExportModalProps {
  open: boolean;
  testTitle: string;
  questions: PdfEvaluatedQuestion[];
  stage: PdfExportStage;
  progressDone: number;
  progressTotal: number;
  selectedCount: number;
  onClose: () => void;
  onConfirmExport: (mode: PdfExportMode) => void;
  onCancelPreparing: () => void;
  onTriggerPrint: () => void;
  onDownloadHtmlFallback: () => void;
}

export const PdfExportModal: React.FC<PdfExportModalProps> = ({
  open,
  testTitle,
  questions,
  stage,
  progressDone,
  progressTotal,
  selectedCount,
  onClose,
  onConfirmExport,
  onCancelPreparing,
  onTriggerPrint,
  onDownloadHtmlFallback,
}) => {
  const [selectedMode, setSelectedMode] = useState<PdfExportMode>('wrong_and_skipped');

  useEffect(() => {
    if (!open) {
      setSelectedMode('wrong_and_skipped');
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (stage === 'preparing') {
          onCancelPreparing();
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, stage, onClose, onCancelPreparing]);

  if (!open) return null;

  const counts = getPdfExportCounts(questions);
  const progressPct =
    progressTotal > 0 ? Math.min(100, Math.round((progressDone / progressTotal) * 100)) : 0;

  const options: Array<{
    id: PdfExportMode;
    title: string;
    desc: string;
    count: number;
    badge?: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'wrong_and_skipped',
      title: 'AI Analysis Pack (Summary + Wrong & Skipped)',
      desc: 'Compact, high-signal PDF ideal for uploading to AI for mistake analysis.',
      count: counts.wrongAndSkipped,
      badge: 'Recommended',
      icon: <Sparkles size={16} aria-hidden="true" />,
    },
    {
      id: 'overtime_and_wrong',
      title: 'Summary + Overtime & Wrong Only',
      desc: 'Focuses on time traps and incorrect answers to fix speed leaks.',
      count: counts.overtimeAndWrong,
      icon: <Clock size={16} aria-hidden="true" />,
    },
    {
      id: 'all',
      title: 'Full Report (All Questions & Solutions)',
      desc: 'Complete archive including every question, option, answer, and solution.',
      count: counts.all,
      icon: <FileText size={16} aria-hidden="true" />,
    },
  ];

  return (
    <div
      className="modal-backdrop is-open"
      style={{ zIndex: 130 }}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          if (stage === 'preparing') {
            onCancelPreparing();
          } else {
            onClose();
          }
        }
      }}
    >
      <div
        className="modal-dialog pdf-export-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pdfExportModalTitle"
      >
        <div className="modal-head">
          <div>
            <h2 id="pdfExportModalTitle" className="modal-title">
              Save Report as PDF
            </h2>
            <p className="modal-subtitle">{testTitle}</p>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="Close PDF export picker"
            onClick={stage === 'preparing' ? onCancelPreparing : onClose}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="modal-body">
          {stage === 'select' && (
            <div className="pdf-option-list" role="radiogroup" aria-label="PDF export contents">
              {options.map((opt) => {
                const checked = selectedMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={checked}
                    className={`pdf-option-card${checked ? ' is-selected' : ''}`}
                    onClick={() => setSelectedMode(opt.id)}
                  >
                    <span className="pdf-option-icon">{opt.icon}</span>
                    <span className="pdf-option-main">
                      <span className="pdf-option-title-row">
                        <span className="pdf-option-title">{opt.title}</span>
                        {opt.badge ? <span className="pdf-option-badge">{opt.badge}</span> : null}
                      </span>
                      <span className="pdf-option-desc">{opt.desc}</span>
                    </span>
                    <span className="pdf-option-count">{opt.count} Qs</span>
                  </button>
                );
              })}
            </div>
          )}

          {stage === 'preparing' && (
            <div className="pdf-ready-box" aria-live="polite">
              <div className="pdf-ready-head">
                <strong>
                  Preparing vector math &amp; diagrams ({progressDone} / {progressTotal}{' '}
                  questions)...
                </strong>
                <span className="pdf-option-count">{progressPct}%</span>
              </div>
              <div
                className="pdf-progress-track"
                role="progressbar"
                aria-valuenow={progressPct}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div className="pdf-progress-fill" style={{ width: `${progressPct}%` }} />
              </div>
              <p className="pdf-option-desc" style={{ margin: 0 }}>
                Rendering KaTeX formulas in smooth frames so the page stays responsive.
              </p>
            </div>
          )}

          {stage === 'ready' && (
            <div className="pdf-ready-box" aria-live="polite">
              <div className="pdf-ready-head">
                <span className="pdf-ready-title">
                  <CheckCircle2 size={18} aria-hidden="true" />
                  <span>Vector Report Ready ({selectedCount} questions)</span>
                </span>
              </div>
              <p className="pdf-option-desc" style={{ margin: 0 }}>
                Your print dialog has been triggered. Choose <strong>Save as PDF</strong> in your
                browser, or download the standalone report file below to open and save from any
                browser.
              </p>
              <div className="pdf-ready-actions">
                <button
                  type="button"
                  id="pdfTriggerPrintBtn"
                  className="btn btn-primary"
                  onClick={onTriggerPrint}
                >
                  <Printer size={15} aria-hidden="true" />
                  <span>Print / Save as PDF</span>
                </button>
                <button
                  type="button"
                  id="pdfDownloadHtmlBtn"
                  className="btn"
                  onClick={onDownloadHtmlFallback}
                >
                  <Download size={15} aria-hidden="true" />
                  <span>Download Portable Report (.html)</span>
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="modal-foot">
          {stage === 'select' && (
            <>
              <span className="field-hint" style={{ margin: 0 }}>
                Vector print engine · crisp selectable math &amp; diagrams
              </span>
              <div className="modal-foot-right">
                <button type="button" className="btn" onClick={onClose}>
                  Cancel
                </button>
                <button
                  type="button"
                  id="confirmPdfExportBtn"
                  className="btn btn-primary"
                  onClick={() => onConfirmExport(selectedMode)}
                >
                  <FileDown size={15} aria-hidden="true" />
                  <span>Generate PDF</span>
                </button>
              </div>
            </>
          )}

          {stage === 'preparing' && (
            <>
              <span className="field-hint" style={{ margin: 0 }}>
                Please wait a moment…
              </span>
              <div className="modal-foot-right">
                <button type="button" className="btn" onClick={onCancelPreparing}>
                  Cancel
                </button>
              </div>
            </>
          )}

          {stage === 'ready' && (
            <>
              <span className="field-hint" style={{ margin: 0 }}>
                Report stays ready until you close this dialog.
              </span>
              <div className="modal-foot-right">
                <button type="button" id="pdfDoneBtn" className="btn btn-primary" onClick={onClose}>
                  Done
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
