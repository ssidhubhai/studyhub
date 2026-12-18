import React, { useEffect, useState } from 'react';
import { FileDown, Sparkles, Clock, FileText, X } from 'lucide-react';
import { getPdfExportCounts, PdfEvaluatedQuestion, PdfExportMode } from '../lib/pdf-export';

export interface PdfExportModalProps {
  open: boolean;
  testTitle: string;
  questions: PdfEvaluatedQuestion[];
  onClose: () => void;
  onConfirmExport: (mode: PdfExportMode) => void;
}

export const PdfExportModal: React.FC<PdfExportModalProps> = ({
  open,
  testTitle,
  questions,
  onClose,
  onConfirmExport,
}) => {
  const [selectedMode, setSelectedMode] = useState<PdfExportMode>('wrong_and_skipped');

  useEffect(() => {
    if (open) {
      setSelectedMode('wrong_and_skipped');
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const counts = getPdfExportCounts(questions);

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
        if (e.target === e.currentTarget) onClose();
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
            onClick={onClose}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="modal-body">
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
        </div>

        <div className="modal-foot">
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
        </div>
      </div>
    </div>
  );
};
