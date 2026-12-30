import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Eye, EyeOff, Lightbulb, Pin, Play, RotateCcw, Sparkles, Star } from 'lucide-react';
import type { RevisionVaultItem } from '../lib/db';
import {
  buildVaultSourceLabel,
  extractSelectionHtmlInside,
  resolveVaultSubject,
} from '../lib/vault-helpers';
import { SaveConceptPopover } from './SaveConceptPopover';
import { resolveSolutionMethods, shouldShowMethodSwitcher } from '../lib/reader-helpers';
import { resolveQuestionVideoUrl } from '../lib/workspace-helpers';
import { formatDifficultyLabel } from '../lib/analytics-helpers';
import {
  formatClock,
  renderKaTeXInElement,
  sanitizeHtmlFragment,
  stripRedundantOptionPrefix,
} from '../lib/render-utils';
import { MISTAKE_TAGS, isRecallEligibleMistakeTag, type MistakeTag } from '../lib/mistake-tags';

export interface SolutionQuestionData {
  id: string;
  num: number;
  section?: string;
  type?: string;
  pyqTag?: string;
  status: 'correct' | 'wrong' | 'unattempted' | 'unverified' | string;
  userAnswer?: string;
  correctAnswer?: string;
  marks: number;
  timeSpentSec: number;
  overtime?: boolean;
  questionHtml?: string;
  solutionHtml?: string;
  solutionMethods?: Array<{ label?: string; html?: string; solutionHtml?: string; solution?: string }>;
  videoUrl?: string;
  youtubeUrl?: string;
  chapter?: string;
  subtopic?: string;
  trapNote?: string;
  difficulty?: string;
  idealTimeSec?: number;
  isDropped?: boolean;
  markedForReview?: boolean;
  switchTag?: string | null;
  visitCount?: number;
  firstVisitAtSec?: number | null;
  answeredAtElapsedSec?: number | null;
  acceptedAnswers?: number[];
  acceptedOptionIndices?: number[];
  options?: Array<{ id: string; label?: string; html: string }>;
  _sourceTestTitle?: string;
  _sourceTestId?: string;
  _sourceTestFilename?: string;
  _sourceSubject?: string;
  _sourceQId?: string;
}

export interface SolutionCardProps {
  question: SolutionQuestionData;
  isStarred: boolean;
  onToggleStar: (question: SolutionQuestionData) => void;
  onSaveConcept?: (item: RevisionVaultItem) => Promise<void> | void;
  mistakeTag?: MistakeTag | null;
  onToggleMistakeTag?: (question: SolutionQuestionData, tag: MistakeTag) => void;
  inRecallDeck?: boolean;
  onSendToRecall?: (question: SolutionQuestionData, tag: MistakeTag) => void;
  testTitle?: string;
  testSubject?: string;
  onDiagramClick?: (target: HTMLElement) => void;
  activeRecallReveal?: boolean;
  simplePracticeMode?: boolean;
  isTiltQuestion?: boolean;
}

function checkRetryNumerical(question: SolutionQuestionData, rawInput: string): boolean {
  const cleaned = rawInput.trim();
  if (!cleaned) return false;
  const userNum = Number(cleaned);
  if (!Number.isFinite(userNum)) return false;
  const tol = 1e-2;
  if (Array.isArray(question.acceptedAnswers) && question.acceptedAnswers.length > 0) {
    return question.acceptedAnswers.some((v) => Number.isFinite(Number(v)) && Math.abs(userNum - Number(v)) <= tol);
  }
  const corrRaw = String(question.correctAnswer || '').trim();
  if (!corrRaw) return false;
  const parts = corrRaw.split('/').map((p) => Number(p.trim())).filter((n) => Number.isFinite(n));
  if (parts.length > 0) {
    return parts.some((p) => Math.abs(userNum - p) <= tol);
  }
  const corrNum = Number(corrRaw);
  return Number.isFinite(corrNum) && Math.abs(userNum - corrNum) <= tol;
}

function checkRetryMcq(question: SolutionQuestionData, chosenIdOrLabel: string): boolean {
  const pick = chosenIdOrLabel.trim().toLowerCase();
  if (!pick) return false;
  const opts = Array.isArray(question.options) ? question.options : [];
  if (Array.isArray(question.acceptedOptionIndices) && question.acceptedOptionIndices.length > 0) {
    const idx = opts.findIndex(
      (o, i) =>
        String(o.id || '').trim().toLowerCase() === pick ||
        String(o.label || String.fromCharCode(65 + i)).trim().toLowerCase() === pick,
    );
    return idx >= 0 && question.acceptedOptionIndices.includes(idx);
  }
  const corrRaw = String(question.correctAnswer || '').trim().toLowerCase();
  if (!corrRaw) return false;
  const tokens = corrRaw.split('/').map((t) => t.trim()).filter(Boolean);
  return tokens.includes(pick);
}

const SolutionCardInner: React.FC<SolutionCardProps> = ({
  question,
  isStarred,
  onToggleStar,
  onSaveConcept,
  mistakeTag,
  onToggleMistakeTag,
  inRecallDeck = false,
  onSendToRecall,
  testTitle,
  testSubject,
  onDiagramClick,
  activeRecallReveal = false,
  simplePracticeMode = false,
  isTiltQuestion = false,
}) => {
  const cardRef = useRef<HTMLElement | null>(null);
  const solutionBodyRef = useRef<HTMLDivElement | null>(null);
  const trapNoteRef = useRef<HTMLDivElement | null>(null);
  const renderedForIdRef = useRef<string | null>(null);
  const [pinOpen, setPinOpen] = useState<boolean>(false);
  const [capturedClip, setCapturedClip] = useState<{ html: string; fromSelection: boolean }>({
    html: '',
    fromSelection: false,
  });

  const [activeMethodIdx, setActiveMethodIdx] = useState<number>(0);

  // 2-Step Active Recall Solution Reveal state (Full Mock Deep Review only)
  const useTwoStep = !simplePracticeMode && Boolean(activeRecallReveal);
  const [step, setStep] = useState<'retry' | 'revealed'>(useTwoStep ? 'retry' : 'revealed');
  const [practiceSolOpen, setPracticeSolOpen] = useState<boolean>(false);
  const [retryMcqPick, setRetryMcqPick] = useState<string>('');
  const [retryNumInput, setRetryNumInput] = useState<string>('');
  const [retryStatus, setRetryStatus] = useState<'idle' | 'correct' | 'wrong'>('idle');

  const methods = useMemo(
    () => resolveSolutionMethods(question),
    [question.id, question.solutionHtml, question.solutionMethods],
  );
  const safeMethodIdx = methods.length > 0 ? Math.min(activeMethodIdx, methods.length - 1) : 0;
  const activeMethod = methods[safeMethodIdx] || null;
  const showMethodTabs = shouldShowMethodSwitcher(methods);
  const safeVideoUrl = useMemo(
    () => resolveQuestionVideoUrl(question),
    [question.id, question.videoUrl, question.youtubeUrl],
  );

  const sanitizedQuestionHtml = useMemo(
    () => sanitizeHtmlFragment(question.questionHtml),
    [question.id, question.questionHtml],
  );

  const sanitizedSolutionHtml = useMemo(
    () => sanitizeHtmlFragment(activeMethod?.html),
    [question.id, safeMethodIdx, activeMethod?.html],
  );

  const sanitizedTrapNoteHtml = useMemo(
    () => (question.trapNote ? sanitizeHtmlFragment(question.trapNote) : ''),
    [question.id, question.trapNote],
  );

  const sanitizedOptions = useMemo(() => {
    if (question.type !== 'mcq' || !Array.isArray(question.options)) return [];
    return question.options.map((opt, idx) => ({
      id: opt.id,
      label: opt.label || String.fromCharCode(65 + idx),
      html: sanitizeHtmlFragment(stripRedundantOptionPrefix(opt.html)),
    }));
  }, [question.id, question.type, question.options]);

  // Reset reveal/retry when question identity changes
  useEffect(() => {
    setStep(useTwoStep ? 'retry' : 'revealed');
    setPracticeSolOpen(false);
    setRetryMcqPick('');
    setRetryNumInput('');
    setRetryStatus('idle');
    setActiveMethodIdx(0);
    renderedForIdRef.current = null;
  }, [question.id, useTwoStep]);

  // Run KaTeX strictly once per question.id on visible question body
  useEffect(() => {
    if (!cardRef.current) return;
    if (renderedForIdRef.current === question.id) return;

    const tryRender = () => {
      if (!cardRef.current) return false;
      const ok = renderKaTeXInElement(cardRef.current);
      if (ok) {
        renderedForIdRef.current = question.id;
      }
      return ok;
    };

    if (!tryRender()) {
      const onLoad = () => {
        tryRender();
      };
      window.addEventListener('load', onLoad, { once: true });
      const fallbackTimer = window.setInterval(() => {
        if (tryRender()) {
          window.clearInterval(fallbackTimer);
        }
      }, 150);
      return () => {
        window.removeEventListener('load', onLoad);
        window.clearInterval(fallbackTimer);
      };
    }
  }, [question.id]);

  // Re-run KaTeX on solution body when revealed or switching solution methods
  const solutionVisible = simplePracticeMode ? practiceSolOpen : !useTwoStep || step === 'revealed';
  useEffect(() => {
    if (!solutionVisible || !solutionBodyRef.current) return;
    renderKaTeXInElement(solutionBodyRef.current);
  }, [question.id, safeMethodIdx, solutionVisible]);

  // Render KaTeX on trap note if present
  useEffect(() => {
    if (!trapNoteRef.current || !sanitizedTrapNoteHtml) return;
    renderKaTeXInElement(trapNoteRef.current);
  }, [question.id, sanitizedTrapNoteHtml, step]);

  const handleBodyClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!onDiagramClick) return;
    const rawTarget = e.target as HTMLElement | null;
    const media = rawTarget && rawTarget.closest ? (rawTarget.closest('img, svg') as HTMLElement | null) : null;
    if (!media) return;
    if (media.closest('.katex')) return;
    if (!media.closest('.question-body, .solution-body')) return;
    e.preventDefault();
    e.stopPropagation();
    onDiagramClick(media);
  };

  const statusClass =
    question.status === 'correct'
      ? 'is-correct'
      : question.status === 'wrong'
        ? 'is-wrong'
        : question.status === 'unverified'
          ? 'is-unverified'
          : 'is-unattempted';

  const isDropped = question.status === 'dropped' || Boolean(question.isDropped);
  const statusLabel = isDropped
    ? 'Dropped (+4 Bonus)'
    : question.status === 'correct'
      ? 'Correct'
      : question.status === 'wrong'
        ? 'Wrong'
        : question.status === 'unverified'
          ? 'Unverified Key'
          : 'Unattempted';

  const userAnsNorm = String(question.userAnswer || '').trim().toLowerCase();
  const corrAnsNorm =
    question.status === 'unverified' || isDropped
      ? ''
      : String(question.correctAnswer || '').trim().toLowerCase();

  const idealSec =
    Number.isFinite(Number(question.idealTimeSec)) && Number(question.idealTimeSec) > 0
      ? Math.round(Number(question.idealTimeSec))
      : 0;
  const timeText =
    idealSec > 0
      ? `${formatClock(question.timeSpentSec)} / ${formatClock(idealSec)} ideal`
      : formatClock(question.timeSpentSec);
  const marksText = `${question.marks > 0 ? '+' + question.marks : question.marks} marks · ${timeText}`;
  const diffLabel = formatDifficultyLabel(question.difficulty);

  const detectedSubject = useMemo(
    () =>
      resolveVaultSubject(
        question._sourceSubject || testSubject,
        question.section,
        `${question._sourceTestTitle || testTitle || ''}`,
      ),
    [question._sourceSubject, testSubject, question.section, question._sourceTestTitle, testTitle],
  );

  const sourceLabel = useMemo(
    () => buildVaultSourceLabel(question._sourceTestTitle || testTitle, question.num),
    [question._sourceTestTitle, testTitle, question.num],
  );

  const hasSolutionOrVideo = methods.length > 0 || Boolean(safeVideoUrl);
  const canRetry = !isDropped && question.status !== 'unverified' && (sanitizedOptions.length > 0 || question.type === 'numerical');
  const chapterBreadcrumb =
    question.chapter && question.subtopic
      ? `${question.chapter} → ${question.subtopic}`
      : question.chapter || question.subtopic || '';

  const captureCurrentClip = () => {
    const selectedFromSol = extractSelectionHtmlInside(solutionBodyRef.current);
    const selectedFromCard = !selectedFromSol ? extractSelectionHtmlInside(cardRef.current) : '';
    const selHtml = selectedFromSol || selectedFromCard;
    if (selHtml) {
      setCapturedClip({ html: selHtml, fromSelection: true });
    } else {
      setCapturedClip({ html: sanitizedSolutionHtml || sanitizedQuestionHtml || '', fromSelection: false });
    }
  };

  const handleMcqRetryCheck = (optId: string, optLabel: string) => {
    setRetryMcqPick(optLabel || optId);
    const ok = checkRetryMcq(question, optId) || checkRetryMcq(question, optLabel);
    setRetryStatus(ok ? 'correct' : 'wrong');
  };

  const handleNumericalRetryCheck = (e: React.FormEvent) => {
    e.preventDefault();
    if (!retryNumInput.trim()) return;
    const ok = checkRetryNumerical(question, retryNumInput);
    setRetryStatus(ok ? 'correct' : 'wrong');
  };

  return (
    <article
      ref={cardRef}
      className={`cbt-review-card solution-card ${statusClass}${isTiltQuestion ? ' is-tilt-card' : ''}`}
      data-question-id={question.id}
    >
      <div className="cbt-review-card-head">
        <div className="cbt-review-q-meta">
          <strong>Q{question.num}</strong>
          <span>
            {question._sourceTestTitle
              ? `· ${question._sourceTestTitle} · ${question.section || ''}`
              : `· ${question.section || ''}`}
          </span>
          <span className={`cbt-rev-status ${isDropped ? 'dropped' : statusClass}`}>{statusLabel}</span>
          {!simplePracticeMode && diffLabel ? (
            <span className={`cbt-forensic-chip is-diff-${diffLabel.toLowerCase()}`}>{diffLabel}</span>
          ) : null}
          {!simplePracticeMode && chapterBreadcrumb ? (
            <span className="cbt-forensic-chip is-chapter">{chapterBreadcrumb}</span>
          ) : null}
          {!simplePracticeMode && question.switchTag ? (
            <span
              className={`cbt-forensic-chip is-switch-${question.switchTag === 'R→W' ? 'rw' : question.switchTag === 'W→R' ? 'wr' : 'ww'}`}
              title="Answer switched during exam"
            >
              {`Switched ${question.switchTag}`}
            </span>
          ) : null}
          {!simplePracticeMode && isTiltQuestion ? (
            <span className="cbt-forensic-chip is-tilt" title="Part of a 3+ consecutive wrong streak">
              Tilt Streak
            </span>
          ) : null}
          {!simplePracticeMode && question.markedForReview ? (
            <span className="cbt-forensic-chip is-marked">Marked</span>
          ) : null}
          {question.pyqTag ? <span className="cbt-q-pyq">{question.pyqTag}</span> : null}
          {!simplePracticeMode && question.overtime ? <span className="cbt-q-overtime-flag">OVERTIME</span> : null}
        </div>
        <div className="cbt-review-q-meta qv-anchor-wrap">
          <span className="cbt-review-score-meta tabular-nums">{marksText}</span>
          {onSaveConcept ? (
            <button
              type="button"
              className={`qv-pin-btn${pinOpen ? ' is-active' : ''}`}
              aria-expanded={pinOpen}
              aria-label={`Save concept from Q${question.num} to Quick Revise`}
              onMouseDown={() => {
                if (!pinOpen) captureCurrentClip();
              }}
              onClick={(e) => {
                e.stopPropagation();
                setPinOpen((prev) => {
                  const next = !prev;
                  if (next && !capturedClip.html) {
                    captureCurrentClip();
                  }
                  return next;
                });
              }}
              data-testid={`save-concept-q${question.num}`}
            >
              <Pin size={13} aria-hidden="true" />
              <span>Save Concept</span>
            </button>
          ) : null}
          <button
            type="button"
            className={`star-btn${isStarred ? ' is-starred' : ''}`}
            aria-pressed={isStarred}
            aria-label={isStarred ? `Unstar Q${question.num}` : `Star Q${question.num}`}
            onClick={() => onToggleStar(question)}
          >
            <Star size={14} aria-hidden="true" />
            <span>{isStarred ? 'Starred' : 'Star'}</span>
          </button>
          {pinOpen && onSaveConcept ? (
            <SaveConceptPopover
              defaultSubject={detectedSubject}
              initialHtml={capturedClip.html}
              initialSelectionUsed={capturedClip.fromSelection}
              sourceLabel={sourceLabel}
              onSave={onSaveConcept}
              onClose={() => setPinOpen(false)}
            />
          ) : null}
        </div>
      </div>

      <div className="cbt-review-card-body" onClick={handleBodyClick}>
        <div
          className="cbt-q-html question-body"
          style={{ fontSize: '0.95rem' }}
          dangerouslySetInnerHTML={{ __html: sanitizedQuestionHtml }}
        />

        {sanitizedOptions.length > 0 && (
          <div className="cbt-review-opts">
            {sanitizedOptions.map((opt) => {
              const optIdNorm = String(opt.id || '').trim().toLowerCase();
              const optLblNorm = String(opt.label || '').trim().toLowerCase();
              const isCorrectOpt = Boolean(
                corrAnsNorm && (corrAnsNorm === optIdNorm || corrAnsNorm === optLblNorm),
              );
              const isUserOpt = Boolean(
                userAnsNorm && (userAnsNorm === optIdNorm || userAnsNorm === optLblNorm),
              );
              // Hide answer highlight while user is still retrying in Step 1
              const revealColors = step === 'revealed' || !useTwoStep;
              const optCls =
                'cbt-review-opt option-card' +
                (revealColors && isCorrectOpt ? ' is-correct-ans' : '') +
                (revealColors && !isCorrectOpt && question.status !== 'unverified' && isUserOpt ? ' is-wrong-ans' : '');

              return (
                <div key={opt.id || opt.label} className={optCls}>
                  <span className="cbt-opt-key">{opt.label}</span>
                  <div
                    className="cbt-opt-body option-content"
                    dangerouslySetInnerHTML={{ __html: opt.html }}
                  />
                </div>
              );
            })}
          </div>
        )}

        <div className="cbt-review-ans-row">
          <span>
            Your Answer:{' '}
            <strong
              style={{
                color:
                  question.status === 'correct'
                    ? 'var(--success)'
                    : question.status === 'wrong'
                      ? 'var(--danger)'
                      : question.status === 'unverified'
                        ? 'var(--warning)'
                        : 'var(--ink-muted)',
              }}
            >
              {question.userAnswer || '—'}
            </strong>
          </span>
          <span>
            Correct Answer:{' '}
            {step === 'revealed' || !useTwoStep ? (
              <strong
                style={{
                  color: question.status === 'unverified' ? 'var(--warning)' : 'var(--success)',
                }}
              >
                {question.status === 'unverified'
                  ? 'Missing Key (0 marks)'
                  : question.correctAnswer || '—'}
              </strong>
            ) : (
              <span className="cbt-hidden-ans-hint">Hidden until revealed</span>
            )}
          </span>
        </div>

        {/* Post-test-only trap note callout (strictly conditional) */}
        {sanitizedTrapNoteHtml ? (
          <div className="cbt-trap-callout" data-testid={`trap-note-${question.id}`}>
            <Lightbulb size={15} className="cbt-trap-icon" aria-hidden="true" />
            <div className="cbt-trap-copy">
              <span className="cbt-trap-kicker">Exam Trap Note</span>
              <div
                ref={trapNoteRef}
                className="cbt-trap-body"
                dangerouslySetInnerHTML={{ __html: sanitizedTrapNoteHtml }}
              />
            </div>
          </div>
        ) : null}

        {onToggleMistakeTag && (question.status === 'wrong' || question.overtime || Boolean(mistakeTag)) ? (
          <div className="mistake-tag-row" role="group" aria-label={`Tag mistake type for Q${question.num}`}>
            <span className="mistake-tag-label">Mistake log:</span>
            {MISTAKE_TAGS.map((tagMeta) => {
              const active = mistakeTag === tagMeta.id;
              return (
                <button
                  key={tagMeta.id}
                  type="button"
                  className={`mistake-tag-btn is-${tagMeta.id}${active ? ' is-active' : ''}`}
                  aria-pressed={active}
                  title={tagMeta.hint}
                  onClick={() => onToggleMistakeTag(question, tagMeta.id)}
                  data-testid={`mistake-tag-${question.id}-${tagMeta.id}`}
                >
                  {tagMeta.shortLabel}
                </button>
              );
            })}
            {onSendToRecall && mistakeTag && isRecallEligibleMistakeTag(mistakeTag) ? (
              <button
                type="button"
                className={`mv-recall-btn${inRecallDeck ? ' is-added' : ''}`}
                onClick={() => onSendToRecall(question, mistakeTag)}
                disabled={inRecallDeck}
                data-testid={`send-to-recall-${question.id}`}
              >
                {inRecallDeck ? (
                  <>
                    <Check size={12} aria-hidden="true" />
                    <span>Added to Recall</span>
                  </>
                ) : (
                  <>
                    <Sparkles size={12} aria-hidden="true" />
                    <span>Send to Recall Deck</span>
                  </>
                )}
              </button>
            ) : null}
          </div>
        ) : null}

        {simplePracticeMode && hasSolutionOrVideo ? (
          <div className="cbt-practice-sol-wrap">
            <div className="cbt-practice-sol-bar">
              {methods.length > 0 ? (
                <button
                  type="button"
                  className={`btn btn-sm cbt-practice-sol-toggle${practiceSolOpen ? ' is-open' : ''}`}
                  aria-expanded={practiceSolOpen}
                  onClick={() => setPracticeSolOpen((prev) => !prev)}
                  data-testid={`toggle-solution-${question.id}`}
                >
                  {practiceSolOpen ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
                  <span>{practiceSolOpen ? 'Hide Solution' : 'Show Solution'}</span>
                </button>
              ) : null}
              {safeVideoUrl ? (
                <a
                  href={safeVideoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="sh-video-btn"
                  data-testid={`report-watch-video-${question.id}`}
                >
                  <Play size={12} fill="currentColor" aria-hidden="true" />
                  <span>Watch Video</span>
                </a>
              ) : null}
            </div>
            {practiceSolOpen && methods.length > 0 ? (
              <div className="cbt-solution-box" data-testid={`solution-box-${question.id}`}>
                {showMethodTabs ? (
                  <div className="cbt-solution-head-row">
                    <div className="sp-method-tabs" role="tablist" aria-label="Solution methods">
                      {methods.map((m, idx) => (
                        <button
                          key={`${m.label}-${idx}`}
                          type="button"
                          role="tab"
                          aria-selected={idx === safeMethodIdx}
                          className={`sp-method-tab${idx === safeMethodIdx ? ' is-active' : ''}`}
                          onClick={() => setActiveMethodIdx(idx)}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}
                {activeMethod ? (
                  <div
                    key={`${question.id}::${safeMethodIdx}`}
                    ref={solutionBodyRef}
                    className="solution-body"
                    dangerouslySetInnerHTML={{ __html: sanitizedSolutionHtml }}
                  />
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}

        {!simplePracticeMode && hasSolutionOrVideo && useTwoStep && step === 'retry' ? (
          <div className="cbt-recall-gate" data-testid={`recall-gate-${question.id}`}>
            <div className="cbt-recall-gate-head">
              <div>
                <div className="cbt-recall-gate-kicker">Step 1 · Hint &amp; Retry</div>
                <div className="cbt-recall-gate-sub">
                  {chapterBreadcrumb
                    ? `Focus: ${chapterBreadcrumb}`
                    : 'Re-solve before reading the solution to lock in recall.'}
                </div>
              </div>
              <button
                type="button"
                className="btn btn-primary btn-sm cbt-reveal-sol-btn"
                onClick={() => setStep('revealed')}
                data-testid={`reveal-solution-${question.id}`}
              >
                <Eye size={14} aria-hidden="true" />
                <span>Reveal Full Solution</span>
              </button>
            </div>

            {canRetry ? (
              sanitizedOptions.length > 0 ? (
                <div className="cbt-retry-row">
                  <span className="cbt-retry-label">Retry Blank Now:</span>
                  <div className="cbt-retry-opts" role="group" aria-label={`Retry Q${question.num} options`}>
                    {sanitizedOptions.map((opt) => {
                      const picked = retryMcqPick === (opt.label || opt.id);
                      const isCorrectPick = picked && retryStatus === 'correct';
                      const isWrongPick = picked && retryStatus === 'wrong';
                      return (
                        <button
                          key={opt.id || opt.label}
                          type="button"
                          className={`cbt-retry-opt-btn${isCorrectPick ? ' is-correct' : isWrongPick ? ' is-wrong' : ''}`}
                          onClick={() => handleMcqRetryCheck(opt.id, opt.label)}
                          data-testid={`retry-opt-${question.id}-${opt.label}`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                  {retryStatus === 'correct' ? (
                    <span className="cbt-retry-feedback is-correct">Correct on retry! Now confirm the method.</span>
                  ) : retryStatus === 'wrong' ? (
                    <span className="cbt-retry-feedback is-wrong">Not quite — try another option or reveal solution.</span>
                  ) : null}
                </div>
              ) : (
                <form className="cbt-retry-row" onSubmit={handleNumericalRetryCheck}>
                  <label className="cbt-retry-label" htmlFor={`retry-num-${question.id}`}>
                    Retry Blank Now:
                  </label>
                  <input
                    id={`retry-num-${question.id}`}
                    type="text"
                    inputMode="decimal"
                    className="cbt-retry-num-input tabular-nums"
                    placeholder="Enter answer"
                    value={retryNumInput}
                    onChange={(e) => {
                      setRetryNumInput(e.target.value);
                      if (retryStatus !== 'idle') setRetryStatus('idle');
                    }}
                    data-testid={`retry-num-input-${question.id}`}
                  />
                  <button type="submit" className="btn btn-sm" data-testid={`retry-check-${question.id}`}>
                    Check
                  </button>
                  {retryStatus === 'correct' ? (
                    <span className="cbt-retry-feedback is-correct">Correct on retry!</span>
                  ) : retryStatus === 'wrong' ? (
                    <span className="cbt-retry-feedback is-wrong">Not quite — try again or reveal solution.</span>
                  ) : null}
                </form>
              )
            ) : null}
          </div>
        ) : null}

        {!simplePracticeMode && hasSolutionOrVideo && (!useTwoStep || step === 'revealed') ? (
          <div className="cbt-solution-box" data-testid={`solution-box-${question.id}`}>
            <div className="cbt-solution-head-row">
              <div className="cbt-solution-head-left">
                {showMethodTabs ? (
                  <div className="sp-method-tabs" role="tablist" aria-label="Solution methods">
                    {methods.map((m, idx) => (
                      <button
                        key={`${m.label}-${idx}`}
                        type="button"
                        role="tab"
                        aria-selected={idx === safeMethodIdx}
                        className={`sp-method-tab${idx === safeMethodIdx ? ' is-active' : ''}`}
                        onClick={() => setActiveMethodIdx(idx)}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                ) : methods.length > 0 ? (
                  <span className="cbt-solution-title">
                    {useTwoStep ? 'Step 2 · Full Solution' : 'Official Solution'}
                  </span>
                ) : (
                  <span className="cbt-solution-title">Video Solution</span>
                )}
              </div>
              <div className="cbt-solution-head-right">
                {safeVideoUrl ? (
                  <a
                    href={safeVideoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="sh-video-btn"
                    data-testid={`report-watch-video-${question.id}`}
                  >
                    <Play size={12} fill="currentColor" aria-hidden="true" />
                    <span>Watch Video</span>
                  </a>
                ) : null}
                {useTwoStep ? (
                  <button
                    type="button"
                    className="cbt-hide-sol-btn"
                    onClick={() => setStep('retry')}
                    title="Hide solution and retry again"
                  >
                    {retryStatus !== 'idle' ? (
                      <RotateCcw size={12} aria-hidden="true" />
                    ) : (
                      <EyeOff size={12} aria-hidden="true" />
                    )}
                    <span>Hide</span>
                  </button>
                ) : null}
              </div>
            </div>
            {activeMethod ? (
              <div
                key={`${question.id}::${safeMethodIdx}`}
                ref={solutionBodyRef}
                className="solution-body"
                dangerouslySetInnerHTML={{ __html: sanitizedSolutionHtml }}
              />
            ) : null}
          </div>
        ) : null}
      </div>
    </article>
  );
};

export const SolutionCard = React.memo(SolutionCardInner, (prev, next) => {
  return (
    prev.question.id === next.question.id &&
    prev.isStarred === next.isStarred &&
    prev.mistakeTag === next.mistakeTag &&
    prev.inRecallDeck === next.inRecallDeck &&
    prev.onSendToRecall === next.onSendToRecall &&
    prev.activeRecallReveal === next.activeRecallReveal &&
    prev.simplePracticeMode === next.simplePracticeMode &&
    prev.isTiltQuestion === next.isTiltQuestion &&
    prev.onToggleMistakeTag === next.onToggleMistakeTag &&
    prev.question.status === next.question.status &&
    prev.question.userAnswer === next.question.userAnswer &&
    prev.question.timeSpentSec === next.question.timeSpentSec &&
    prev.question.marks === next.question.marks &&
    prev.question.overtime === next.question.overtime &&
    prev.question.videoUrl === next.question.videoUrl &&
    prev.question.youtubeUrl === next.question.youtubeUrl &&
    prev.question.switchTag === next.question.switchTag &&
    prev.question.markedForReview === next.question.markedForReview &&
    prev.question.isDropped === next.question.isDropped &&
    prev.question.idealTimeSec === next.question.idealTimeSec &&
    prev.question.chapter === next.question.chapter &&
    prev.question.subtopic === next.question.subtopic &&
    prev.question.trapNote === next.question.trapNote &&
    prev.question.difficulty === next.question.difficulty &&
    prev.question.solutionMethods === next.question.solutionMethods &&
    prev.onSaveConcept === next.onSaveConcept &&
    prev.testTitle === next.testTitle &&
    prev.testSubject === next.testSubject
  );
});
