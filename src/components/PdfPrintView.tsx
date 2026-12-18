import React, { useEffect, useMemo, useRef } from 'react';
import {
  filterQuestionsForPdfExport,
  PdfEvaluatedQuestion,
  PdfExportMode,
} from '../lib/pdf-export';
import {
  formatClock,
  renderKaTeXInElement,
  sanitizeHtmlFragment,
  stripRedundantOptionPrefix,
} from '../lib/render-utils';

export interface PdfSectionStat {
  section: string;
  score: number;
  maxScore: number;
  accuracy: number;
  avgTimeSec: number;
  overtimeCount: number;
}

export interface PdfPrintPayload {
  testTitle: string;
  dateText: string;
  attemptLabel: string;
  score: number;
  maxScore: number;
  accuracy: number;
  correct: number;
  wrong: number;
  unattempted: number;
  totalTimeText: string;
  avgTimePerQSec: number;
  overtimeCount: number;
  sectionStats: PdfSectionStat[];
  questions: PdfEvaluatedQuestion[];
  mode: PdfExportMode;
}

export interface PdfPrintViewProps {
  payload: PdfPrintPayload | null;
  onReadyToPrint: () => void;
}

const MODE_LABELS: Record<PdfExportMode, string> = {
  wrong_and_skipped: 'AI Analysis Pack (Summary + Wrong & Skipped)',
  overtime_and_wrong: 'Summary + Overtime & Wrong Only',
  all: 'Full Report (All Questions & Solutions)',
};

export const PdfPrintView: React.FC<PdfPrintViewProps> = ({ payload, onReadyToPrint }) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const printedKeyRef = useRef<string>('');

  const filteredQuestions = useMemo(() => {
    if (!payload) return [];
    return filterQuestionsForPdfExport(payload.questions, payload.mode);
  }, [payload]);

  useEffect(() => {
    if (!payload || !rootRef.current) {
      printedKeyRef.current = '';
      return;
    }

    const renderKey = `${payload.testTitle}::${payload.attemptLabel}::${payload.mode}::${filteredQuestions.length}`;
    if (printedKeyRef.current === renderKey) return;
    printedKeyRef.current = renderKey;

    let cancelled = false;
    const triggerPrint = () => {
      if (cancelled) return;
      requestAnimationFrame(() => {
        if (cancelled) return;
        requestAnimationFrame(() => {
          if (!cancelled) onReadyToPrint();
        });
      });
    };

    const ok = renderKaTeXInElement(rootRef.current);
    if (ok) {
      triggerPrint();
    } else {
      // Wait briefly if deferred KaTeX script is finishing load
      const timer = window.setTimeout(() => {
        if (rootRef.current) renderKaTeXInElement(rootRef.current);
        triggerPrint();
      }, 150);
      return () => {
        cancelled = true;
        window.clearTimeout(timer);
      };
    }

    return () => {
      cancelled = true;
    };
  }, [payload, filteredQuestions.length, onReadyToPrint]);

  if (!payload) return null;

  return (
    <div id="studyhubPrintRoot" ref={rootRef} className="studyhub-print-root" aria-hidden="true">
      <header className="print-report-header">
        <div className="print-header-top">
          <div>
            <div className="print-brand-kicker">
              Study Hub · {MODE_LABELS[payload.mode]}
            </div>
            <h1 className="print-title">{payload.testTitle}</h1>
            <div className="print-subtitle">
              {payload.attemptLabel} · {payload.dateText}
            </div>
          </div>
          <div className="print-score-box">
            <div className="print-score-label">Total Score</div>
            <div className="print-score-value">
              {payload.score} / {payload.maxScore}
            </div>
            <div className="print-score-acc">{payload.accuracy}% Accuracy</div>
          </div>
        </div>

        <div className="print-kpi-grid">
          <div className="print-kpi">
            <span className="print-kpi-lbl">Correct</span>
            <span className="print-kpi-val is-good">{payload.correct}</span>
          </div>
          <div className="print-kpi">
            <span className="print-kpi-lbl">Wrong</span>
            <span className="print-kpi-val is-bad">{payload.wrong}</span>
          </div>
          <div className="print-kpi">
            <span className="print-kpi-lbl">Unattempted</span>
            <span className="print-kpi-val">{payload.unattempted}</span>
          </div>
          <div className="print-kpi">
            <span className="print-kpi-lbl">Total Time</span>
            <span className="print-kpi-val">{payload.totalTimeText}</span>
          </div>
          <div className="print-kpi">
            <span className="print-kpi-lbl">Avg Time / Q</span>
            <span className="print-kpi-val">{payload.avgTimePerQSec}s</span>
          </div>
          <div className="print-kpi">
            <span className="print-kpi-lbl">Overtime Qs</span>
            <span className="print-kpi-val is-warn">{payload.overtimeCount}</span>
          </div>
        </div>

        {payload.sectionStats.length > 0 && (
          <div className="print-section-table-wrap">
            <h2 className="print-section-heading">Section-Wise Breakdown</h2>
            <table className="print-table">
              <thead>
                <tr>
                  <th>Section</th>
                  <th className="num">Score</th>
                  <th className="num">Accuracy</th>
                  <th className="num">Avg Time / Q</th>
                  <th className="num">Overtime</th>
                </tr>
              </thead>
              <tbody>
                {payload.sectionStats.map((sec) => (
                  <tr key={sec.section}>
                    <td>{sec.section}</td>
                    <td className="num">
                      {sec.score} / {sec.maxScore}
                    </td>
                    <td className="num">{sec.accuracy}%</td>
                    <td className="num">{sec.avgTimeSec}s</td>
                    <td className="num">{sec.overtimeCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </header>

      <section className="print-questions-section">
        <h2 className="print-section-heading">
          Included Questions ({filteredQuestions.length})
        </h2>

        {filteredQuestions.length === 0 ? (
          <p className="print-empty-msg">
            No questions matched this export filter (0 mistakes/skipped/overtime recorded).
          </p>
        ) : (
          <div className="print-questions-list">
            {filteredQuestions.map((q) => {
              const st = String(q.status || 'unattempted').toLowerCase();
              const statusLabel =
                st === 'correct'
                  ? 'Correct'
                  : st === 'wrong'
                    ? 'Wrong'
                    : st === 'unverified'
                      ? 'Unverified'
                      : 'Unattempted';
              const qNum = q.num || q.number || 1;
              const userAnsNorm = String(q.userAnswer || '').trim().toLowerCase();
              const corrAnsNorm =
                st === 'unverified' ? '' : String(q.correctAnswer || '').trim().toLowerCase();

              return (
                <article key={q.id} className={`print-q-card is-${st}`}>
                  <div className="print-q-head">
                    <div className="print-q-meta">
                      <strong>Q{qNum}</strong>
                      {q.section ? <span>· {q.section}</span> : null}
                      {q.pyqTag ? <span className="print-tag">{q.pyqTag}</span> : null}
                      <span className={`print-status is-${st}`}>{statusLabel}</span>
                      {q.overtime ? <span className="print-status is-overtime">Overtime</span> : null}
                    </div>
                    <div className="print-q-time">
                      {(q.marks || 0) > 0 ? `+${q.marks}` : q.marks || 0} marks · Time:{' '}
                      {formatClock(Number(q.timeSpentSec) || 0)}
                    </div>
                  </div>

                  <div
                    className="print-q-body question-body"
                    dangerouslySetInnerHTML={{ __html: sanitizeHtmlFragment(q.questionHtml) }}
                  />

                  {q.type === 'mcq' && Array.isArray(q.options) && q.options.length > 0 && (
                    <div className="print-opts-grid">
                      {q.options.map((opt, idx) => {
                        const lbl = opt.label || String.fromCharCode(65 + idx);
                        const optIdNorm = String(opt.id || '').trim().toLowerCase();
                        const optLblNorm = String(lbl).trim().toLowerCase();
                        const isCorrectOpt = Boolean(
                          corrAnsNorm && (corrAnsNorm === optIdNorm || corrAnsNorm === optLblNorm),
                        );
                        const isUserOpt = Boolean(
                          userAnsNorm && (userAnsNorm === optIdNorm || userAnsNorm === optLblNorm),
                        );
                        const optCls =
                          'print-opt' +
                          (isCorrectOpt ? ' is-correct-opt' : '') +
                          (!isCorrectOpt && isUserOpt ? ' is-wrong-opt' : '');

                        return (
                          <div key={opt.id || lbl} className={optCls}>
                            <span className="print-opt-key">{lbl}</span>
                            <div
                              className="print-opt-body option-content"
                              dangerouslySetInnerHTML={{
                                __html: sanitizeHtmlFragment(stripRedundantOptionPrefix(opt.html)),
                              }}
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="print-ans-row">
                    <span>
                      Your Answer: <strong>{q.userAnswer || '—'}</strong>
                    </span>
                    <span>
                      Correct Answer:{' '}
                      <strong>
                        {st === 'unverified' ? 'Missing Key (0 marks)' : q.correctAnswer || '—'}
                      </strong>
                    </span>
                  </div>

                  {q.solutionHtml ? (
                    <div className="print-sol-box">
                      <div className="print-sol-title">Official Solution</div>
                      <div
                        className="solution-body"
                        dangerouslySetInnerHTML={{ __html: sanitizeHtmlFragment(q.solutionHtml) }}
                      />
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
