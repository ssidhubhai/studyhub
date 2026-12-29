import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pin, Play, Star } from 'lucide-react';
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
import { MISTAKE_TAGS, type MistakeTag } from '../lib/mistake-tags';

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
  difficulty?: string;
  idealTimeSec?: number;
  isDropped?: boolean;
  markedForReview?: boolean;
  switchTag?: string | null;
  visitCount?: number;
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
  testTitle?: string;
  testSubject?: string;
  onDiagramClick?: (target: HTMLElement) => void;
}

const SolutionCardInner: React.FC<SolutionCardProps> = ({
  question,
  isStarred,
  onToggleStar,
  onSaveConcept,
  mistakeTag,
  onToggleMistakeTag,
  testTitle,
  testSubject,
  onDiagramClick,
}) => {
  const cardRef = useRef<HTMLElement | null>(null);
  const solutionBodyRef = useRef<HTMLDivElement | null>(null);
  const renderedForIdRef = useRef<string | null>(null);
  const [pinOpen, setPinOpen] = useState<boolean>(false);
  const [capturedClip, setCapturedClip] = useState<{ html: string; fromSelection: boolean }>({
    html: '',
    fromSelection: false,
  });

  const [activeMethodIdx, setActiveMethodIdx] = useState<number>(0);

  const methods = useMemo(() => resolveSolutionMethods(question), [question.id, question.solutionHtml, question.solutionMethods]);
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

  const sanitizedOptions = useMemo(() => {
    if (question.type !== 'mcq' || !Array.isArray(question.options)) return [];
    return question.options.map((opt, idx) => ({
      id: opt.id,
      label: opt.label || String.fromCharCode(65 + idx),
      html: sanitizeHtmlFragment(stripRedundantOptionPrefix(opt.html)),
    }));
  }, [question.id, question.type, question.options]);

  // Run KaTeX strictly once per question.id (never on star toggles, hover, or scroll)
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

  // Re-run KaTeX cleanly when switching solution methods
  useEffect(() => {
    if (!solutionBodyRef.current || safeMethodIdx === 0) return;
    renderKaTeXInElement(solutionBodyRef.current);
  }, [question.id, safeMethodIdx]);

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

  const idealSec = Number.isFinite(Number(question.idealTimeSec)) && Number(question.idealTimeSec) > 0
    ? Math.round(Number(question.idealTimeSec))
    : 0;
  const timeText = idealSec > 0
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

  return (
    <article
      ref={cardRef}
      className={`cbt-review-card solution-card ${statusClass}`}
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
          {diffLabel ? (
            <span className={`cbt-forensic-chip is-diff-${diffLabel.toLowerCase()}`}>{diffLabel}</span>
          ) : null}
          {question.chapter ? (
            <span className="cbt-forensic-chip is-chapter">{question.chapter}</span>
          ) : null}
          {question.switchTag ? (
            <span
              className={`cbt-forensic-chip is-switch-${question.switchTag === 'R→W' ? 'rw' : (question.switchTag === 'W→R' ? 'wr' : 'ww')}`}
              title="Answer switched during exam"
            >
              {`Switched ${question.switchTag}`}
            </span>
          ) : null}
          {question.markedForReview ? (
            <span className="cbt-forensic-chip is-marked">Marked</span>
          ) : null}
          {question.pyqTag ? <span className="cbt-q-pyq">{question.pyqTag}</span> : null}
          {question.overtime ? <span className="cbt-q-overtime-flag">OVERTIME</span> : null}
        </div>
        <div className="cbt-review-q-meta qv-anchor-wrap">
          <span className="cbt-review-score-meta">{marksText}</span>
          {onSaveConcept ? (
            <button
              type="button"
              className={`qv-pin-btn${pinOpen ? ' is-active' : ''}`}
              aria-expanded={pinOpen}
              aria-label={`Save concept from Q${question.num} to Quick Revise`}
              onMouseDown={() => {
                // Capture highlighted selection before button click clears focus/selection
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
              const optCls =
                'cbt-review-opt option-card' +
                (isCorrectOpt ? ' is-correct-ans' : '') +
                (!isCorrectOpt && question.status !== 'unverified' && isUserOpt ? ' is-wrong-ans' : '');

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
            <strong
              style={{
                color: question.status === 'unverified' ? 'var(--warning)' : 'var(--success)',
              }}
            >
              {question.status === 'unverified'
                ? 'Missing Key (0 marks)'
                : question.correctAnswer || '—'}
            </strong>
          </span>
        </div>

        {onToggleMistakeTag && (question.status === 'wrong' || question.overtime || Boolean(mistakeTag)) ? (
          <div className="mistake-tag-row" role="group" aria-label={`Tag mistake type for Q${question.num}`}>
            <span className="mistake-tag-label">Tag mistake:</span>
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
          </div>
        ) : null}

        {methods.length > 0 || safeVideoUrl ? (
          <div className="cbt-solution-box">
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
                  <span className="cbt-solution-title">Official Solution</span>
                ) : (
                  <span className="cbt-solution-title">Video Solution</span>
                )}
              </div>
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
    prev.question.difficulty === next.question.difficulty &&
    prev.question.solutionMethods === next.question.solutionMethods &&
    prev.onSaveConcept === next.onSaveConcept &&
    prev.testTitle === next.testTitle &&
    prev.testSubject === next.testSubject
  );
});
