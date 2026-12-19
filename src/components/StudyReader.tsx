import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Eye, EyeOff, Pin, RotateCcw, Star, X } from 'lucide-react';
import type { RevisionVaultItem } from '../lib/db';
import {
  buildVaultSourceLabel,
  extractSelectionHtmlInside,
  resolveVaultSubject,
} from '../lib/vault-helpers';
import { SaveConceptPopover } from './SaveConceptPopover';
import {
  computeSilentLockState,
  resolveSolutionMethods,
  shouldShowMethodSwitcher,
} from '../lib/reader-helpers';
import {
  renderKaTeXInElement,
  sanitizeHtmlFragment,
  stripRedundantOptionPrefix,
} from '../lib/render-utils';

export type ReaderTheme = 'light' | 'paper' | 'dark';

export interface StudyReaderOption {
  id: string;
  label?: string;
  html: string;
}

export interface StudyReaderQuestion {
  id: string;
  num: number;
  section?: string;
  type?: 'mcq' | 'numerical' | string;
  pyqTag?: string;
  questionHtml: string;
  options?: StudyReaderOption[];
  correctAnswer?: string;
  solutionHtml?: string;
  solutionMethods?: Array<{ label: string; html: string }>;
}

export interface StudyReaderProps {
  packId: string;
  packTitle: string;
  packSubject?: string;
  questions: StudyReaderQuestion[];
  initialIndex: number;
  unlockedIds: string[];
  starredQuestionIds: string[];
  appTheme: 'light' | 'dark';
  onClose: () => void;
  onIndexChange: (index: number) => void;
  onUnlockQuestion: (questionId: string) => void;
  onRelockAll: () => void;
  onToggleStar: (question: StudyReaderQuestion) => void;
  onSaveConcept?: (item: RevisionVaultItem) => Promise<void> | void;
  onDiagramClick?: (target: HTMLElement) => void;
}

const READER_THEME_STORAGE_KEY = 'studyhub_reader_theme_v1';

function loadSavedReaderTheme(appTheme: 'light' | 'dark'): ReaderTheme {
  try {
    const raw = localStorage.getItem(READER_THEME_STORAGE_KEY);
    if (raw === 'paper' || raw === 'light' || raw === 'dark') {
      return raw;
    }
  } catch {
    // Ignore storage read failures
  }
  return appTheme === 'dark' ? 'dark' : 'light';
}

export const StudyReader: React.FC<StudyReaderProps> = ({
  packId,
  packTitle,
  packSubject,
  questions,
  initialIndex,
  unlockedIds,
  starredQuestionIds,
  appTheme,
  onClose,
  onIndexChange,
  onUnlockQuestion,
  onRelockAll,
  onToggleStar,
  onSaveConcept,
  onDiagramClick,
}) => {
  const safeTotal = questions.length;
  const clampIndex = useCallback(
    (idx: number) => {
      if (safeTotal <= 0) return 0;
      return Math.max(0, Math.min(safeTotal - 1, idx));
    },
    [safeTotal],
  );

  const [currentIndex, setCurrentIndex] = useState<number>(() => clampIndex(initialIndex));
  const [readerTheme, setReaderTheme] = useState<ReaderTheme>(() => loadSavedReaderTheme(appTheme));
  const [jumpOpen, setJumpOpen] = useState<boolean>(false);
  const [isRevealed, setIsRevealed] = useState<boolean>(false);
  const [activeMethodIndex, setActiveMethodIndex] = useState<number>(0);
  const [enteredAtMs, setEnteredAtMs] = useState<number>(() => Date.now());
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [pinOpen, setPinOpen] = useState<boolean>(false);
  const [capturedClip, setCapturedClip] = useState<{ html: string; fromSelection: boolean }>({
    html: '',
    fromSelection: false,
  });

  const questionStageRef = useRef<HTMLDivElement | null>(null);
  const solutionBodyRef = useRef<HTMLDivElement | null>(null);
  const hoverIntentTimerRef = useRef<number | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const currentQuestion = questions[currentIndex] || null;
  const unlockedSet = useMemo(() => new Set(unlockedIds), [unlockedIds]);
  const starredSet = useMemo(() => new Set(starredQuestionIds), [starredQuestionIds]);

  const isCurrentUnlocked = currentQuestion ? unlockedSet.has(currentQuestion.id) : false;
  const isCurrentStarred = currentQuestion ? starredSet.has(currentQuestion.id) : false;

  // Reset per-question state cleanly on pack or question navigation
  useEffect(() => {
    setIsRevealed(false);
    setActiveMethodIndex(0);
    setPinOpen(false);
    const stamp = Date.now();
    setEnteredAtMs(stamp);
    setNowMs(stamp);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
    return () => {
      if (hoverIntentTimerRef.current !== null) {
        window.clearTimeout(hoverIntentTimerRef.current);
        hoverIntentTimerRef.current = null;
      }
    };
  }, [packId, currentQuestion?.id]);

  // Internal silent timestamp checker (no visible timer / countdown / progress bar)
  useEffect(() => {
    if (!currentQuestion || isCurrentUnlocked || isRevealed) return;
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 500);
    return () => window.clearInterval(id);
  }, [currentQuestion, isCurrentUnlocked, isRevealed]);

  const elapsedMs = Math.max(0, nowMs - enteredAtMs);
  const lockState = computeSilentLockState({
    elapsedMs,
    isUnlocked: isCurrentUnlocked,
  });

  const methods = useMemo(
    () => resolveSolutionMethods(currentQuestion),
    [currentQuestion],
  );
  const safeMethodIndex =
    methods.length > 0 ? Math.min(activeMethodIndex, methods.length - 1) : 0;
  const activeMethod = methods[safeMethodIndex] || null;
  const showMethodTabs = shouldShowMethodSwitcher(methods);

  const sanitizedQuestionHtml = useMemo(
    () => sanitizeHtmlFragment(currentQuestion?.questionHtml),
    [currentQuestion?.id, currentQuestion?.questionHtml],
  );

  const sanitizedOptions = useMemo(() => {
    if (!currentQuestion || currentQuestion.type === 'numerical') return [];
    const rawOpts = Array.isArray(currentQuestion.options) ? currentQuestion.options : [];
    return rawOpts.map((opt, idx) => ({
      id: opt.id || String.fromCharCode(65 + idx),
      label: opt.label || String.fromCharCode(65 + idx),
      html: sanitizeHtmlFragment(stripRedundantOptionPrefix(opt.html)),
    }));
  }, [currentQuestion?.id, currentQuestion?.type, currentQuestion?.options]);

  const sanitizedSolutionHtml = useMemo(
    () => sanitizeHtmlFragment(activeMethod?.html),
    [currentQuestion?.id, safeMethodIndex, activeMethod?.html],
  );

  // Run KaTeX for question stem & options keyed strictly on question.id
  useEffect(() => {
    const el = questionStageRef.current;
    if (!el || !currentQuestion) return;

    if (!renderKaTeXInElement(el)) {
      const onLoad = () => renderKaTeXInElement(el);
      window.addEventListener('load', onLoad, { once: true });
      const timer = window.setInterval(() => {
        if (renderKaTeXInElement(el)) {
          window.clearInterval(timer);
        }
      }, 150);
      return () => {
        window.removeEventListener('load', onLoad);
        window.clearInterval(timer);
      };
    }
  }, [currentQuestion?.id]);

  // Run KaTeX for active solution keyed strictly on question.id + activeMethodIndex
  useEffect(() => {
    if (!isRevealed || !currentQuestion || !activeMethod) return;
    const el = solutionBodyRef.current;
    if (!el) return;

    if (!renderKaTeXInElement(el)) {
      const onLoad = () => renderKaTeXInElement(el);
      window.addEventListener('load', onLoad, { once: true });
      const timer = window.setInterval(() => {
        if (renderKaTeXInElement(el)) {
          window.clearInterval(timer);
        }
      }, 150);
      return () => {
        window.removeEventListener('load', onLoad);
        window.clearInterval(timer);
      };
    }
  }, [currentQuestion?.id, safeMethodIndex, isRevealed, activeMethod]);

  const goToIndex = useCallback(
    (nextIdx: number) => {
      const clamped = clampIndex(nextIdx);
      setCurrentIndex(clamped);
      onIndexChange(clamped);
      setJumpOpen(false);
    },
    [clampIndex, onIndexChange],
  );

  // Keyboard navigation (ArrowLeft / ArrowRight / Escape)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      const lightbox = document.getElementById('cbtLightboxBackdrop');
      if (lightbox && !lightbox.hidden) return;

      if (e.key === 'ArrowLeft') {
        if (currentIndex > 0) {
          e.preventDefault();
          goToIndex(currentIndex - 1);
        }
      } else if (e.key === 'ArrowRight') {
        if (currentIndex < safeTotal - 1) {
          e.preventDefault();
          goToIndex(currentIndex + 1);
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        if (jumpOpen) {
          setJumpOpen(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentIndex, safeTotal, jumpOpen, goToIndex, onClose]);

  const handleSelectTheme = (next: ReaderTheme) => {
    setReaderTheme(next);
    try {
      localStorage.setItem(READER_THEME_STORAGE_KEY, next);
    } catch {
      // Ignore storage write failures
    }
  };

  const handleRevealSolution = () => {
    if (!currentQuestion) return;
    setIsRevealed(true);
    if (!isCurrentUnlocked) {
      onUnlockQuestion(currentQuestion.id);
    }
  };

  const handleRelockAll = () => {
    setIsRevealed(false);
    const stamp = Date.now();
    setEnteredAtMs(stamp);
    setNowMs(stamp);
    onRelockAll();
    setJumpOpen(false);
  };

  const handleMethodHoverStart = (idx: number) => {
    if (hoverIntentTimerRef.current !== null) {
      window.clearTimeout(hoverIntentTimerRef.current);
    }
    hoverIntentTimerRef.current = window.setTimeout(() => {
      setActiveMethodIndex(idx);
      hoverIntentTimerRef.current = null;
    }, 180);
  };

  const handleMethodHoverCancel = () => {
    if (hoverIntentTimerRef.current !== null) {
      window.clearTimeout(hoverIntentTimerRef.current);
      hoverIntentTimerRef.current = null;
    }
  };

  const handleContentClick = (e: React.MouseEvent<HTMLElement>) => {
    if (!onDiagramClick) return;
    const rawTarget = e.target as HTMLElement | null;
    const media = rawTarget?.closest ? (rawTarget.closest('img, svg') as HTMLElement | null) : null;
    if (!media) return;
    if (media.closest('.katex')) return;
    if (!media.closest('.question-body, .solution-body, .option-content')) return;
    e.preventDefault();
    e.stopPropagation();
    onDiagramClick(media);
  };

  if (!currentQuestion) {
    return (
      <section
        className="reader-overlay"
        data-reader-theme={readerTheme}
        aria-label="Study Reader"
      >
        <header className="reader-topbar">
          <button type="button" className="reader-bar-btn" onClick={onClose}>
            <ArrowLeft size={16} aria-hidden="true" />
            <span>Library</span>
          </button>
          <span className="reader-q-pill" aria-disabled="true">
            Q 0 / 0
          </span>
        </header>
        <div className="reader-scroll">
          <div className="reader-column">
            <p className="reader-empty">This Study Pack does not contain any questions yet.</p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      className="reader-overlay"
      data-reader-theme={readerTheme}
      aria-label={`Study Reader: ${packTitle}`}
    >
      {/* Minimal Top Bar: 2 controls only */}
      <header className="reader-topbar">
        <button
          type="button"
          className="reader-bar-btn"
          onClick={onClose}
          data-testid="reader-back-library"
        >
          <ArrowLeft size={16} aria-hidden="true" />
          <span>Library</span>
        </button>

        <button
          type="button"
          className="reader-q-pill"
          onClick={() => setJumpOpen((prev) => !prev)}
          aria-expanded={jumpOpen}
          aria-label={`Jump to question (currently question ${currentIndex + 1} of ${safeTotal})`}
          data-testid="reader-jump-pill"
        >
          {`Q ${currentIndex + 1} / ${safeTotal}`}
        </button>
      </header>

      {/* Main Centered Distraction-Free Column */}
      <div className="reader-scroll" ref={scrollContainerRef} onClick={handleContentClick}>
        <article className="reader-column" aria-label={`Question ${currentQuestion.num}`}>
          <div ref={questionStageRef} key={currentQuestion.id}>
            <div className="reader-q-header">
              <span className="reader-q-num">{`Question ${currentQuestion.num}`}</span>
              {currentQuestion.pyqTag ? (
                <span className="reader-pyq-tag">{currentQuestion.pyqTag}</span>
              ) : null}
            </div>

            <div
              className="reader-question-html question-body"
              dangerouslySetInnerHTML={{ __html: sanitizedQuestionHtml }}
            />

            {sanitizedOptions.length > 0 ? (
              <div className="reader-options" aria-label="Options">
                {sanitizedOptions.map((opt) => (
                  <div key={opt.id || opt.label} className="reader-option">
                    <span className="reader-option-key">{opt.label}</span>
                    <div
                      className="reader-option-body option-content"
                      dangerouslySetInnerHTML={{ __html: opt.html }}
                    />
                  </div>
                ))}
              </div>
            ) : null}
          </div>

          {/* Silent Solution Area */}
          <div className="reader-solution-region">
            {!isRevealed ? (
              <>
                {lockState === 'unlock-early' ? (
                  <div className="reader-lock-prompt is-early">
                    <button
                      type="button"
                      className="reader-unlock-early-link"
                      onClick={handleRevealSolution}
                      data-testid="reader-unlock-early"
                    >
                      Unlock Early
                    </button>
                  </div>
                ) : null}

                {(lockState === 'view-solution' || lockState === 'unlocked') ? (
                  <div className="reader-lock-prompt is-ready">
                    <button
                      type="button"
                      className="reader-view-solution-btn"
                      onClick={handleRevealSolution}
                      data-testid="reader-view-solution"
                    >
                      <Eye size={15} aria-hidden="true" />
                      <span>View Solution</span>
                    </button>
                  </div>
                ) : null}
              </>
            ) : (
              <section className="reader-solution-panel" aria-label="Solution">
                <div className="reader-solution-bar">
                  <div className="reader-solution-bar-left">
                    {showMethodTabs ? (
                      <div
                        className="reader-method-pills"
                        role="tablist"
                        aria-label="Solution methods"
                      >
                        {methods.map((m, idx) => (
                          <button
                            key={`${m.label}-${idx}`}
                            type="button"
                            role="tab"
                            aria-selected={idx === safeMethodIndex}
                            className={`reader-method-pill${idx === safeMethodIndex ? ' is-active' : ''}`}
                            onClick={() => {
                              handleMethodHoverCancel();
                              setActiveMethodIndex(idx);
                            }}
                            onMouseEnter={() => handleMethodHoverStart(idx)}
                            onMouseLeave={handleMethodHoverCancel}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <span className="reader-solution-label">Solution</span>
                    )}
                  </div>

                  <div className="reader-solution-bar-right qv-anchor-wrap">
                    {currentQuestion.correctAnswer ? (
                      <span className="reader-answer-note">
                        {`Ans: ${currentQuestion.correctAnswer}`}
                      </span>
                    ) : null}

                    {onSaveConcept && activeMethod ? (
                      <button
                        type="button"
                        className={`qv-pin-btn is-reader${pinOpen ? ' is-active' : ''}`}
                        aria-expanded={pinOpen}
                        aria-label={`Save concept from question ${currentQuestion.num} to Quick Revise`}
                        onMouseDown={() => {
                          if (!pinOpen) {
                            const sel = extractSelectionHtmlInside(solutionBodyRef.current);
                            setCapturedClip(
                              sel
                                ? { html: sel, fromSelection: true }
                                : { html: sanitizedSolutionHtml, fromSelection: false },
                            );
                          }
                        }}
                        onClick={() => {
                          setPinOpen((prev) => {
                            const next = !prev;
                            if (next && !capturedClip.html) {
                              setCapturedClip({ html: sanitizedSolutionHtml, fromSelection: false });
                            }
                            return next;
                          });
                        }}
                        data-testid="reader-save-concept"
                      >
                        <Pin size={13} aria-hidden="true" />
                        <span>Save Concept</span>
                      </button>
                    ) : null}

                    <button
                      type="button"
                      className="reader-hide-btn"
                      onClick={() => {
                        setPinOpen(false);
                        setIsRevealed(false);
                      }}
                      data-testid="reader-hide-solution"
                    >
                      <EyeOff size={13} aria-hidden="true" />
                      <span>Hide</span>
                    </button>

                    {pinOpen && onSaveConcept ? (
                      <SaveConceptPopover
                        defaultSubject={resolveVaultSubject(packSubject, currentQuestion.section, packTitle)}
                        initialHtml={capturedClip.html}
                        initialSelectionUsed={capturedClip.fromSelection}
                        sourceLabel={buildVaultSourceLabel(packTitle, currentQuestion.num)}
                        onSave={onSaveConcept}
                        onClose={() => setPinOpen(false)}
                      />
                    ) : null}
                  </div>
                </div>

                {activeMethod ? (
                  <div
                    key={`${currentQuestion.id}::${safeMethodIndex}`}
                    ref={solutionBodyRef}
                    className="reader-solution solution-body"
                    dangerouslySetInnerHTML={{ __html: sanitizedSolutionHtml }}
                  />
                ) : (
                  <p className="reader-empty">No written solution available for this question.</p>
                )}
              </section>
            )}
          </div>
        </article>
      </div>

      {/* Minimal Bottom Bar: 3 controls only */}
      <footer className="reader-bottombar">
        <button
          type="button"
          className={`reader-star-btn${isCurrentStarred ? ' is-starred' : ''}`}
          aria-pressed={isCurrentStarred}
          aria-label={isCurrentStarred ? `Remove star from question ${currentQuestion.num}` : `Star question ${currentQuestion.num}`}
          onClick={() => onToggleStar(currentQuestion)}
          data-testid="reader-star-btn"
        >
          <Star size={16} aria-hidden="true" />
          <span>{isCurrentStarred ? 'Starred' : 'Star'}</span>
        </button>

        <div className="reader-nav-pair">
          <button
            type="button"
            className="reader-bar-btn"
            disabled={currentIndex <= 0}
            onClick={() => goToIndex(currentIndex - 1)}
            data-testid="reader-prev-btn"
          >
            <ArrowLeft size={16} aria-hidden="true" />
            <span>Prev</span>
          </button>
          <button
            type="button"
            className="reader-bar-btn"
            disabled={currentIndex >= safeTotal - 1}
            onClick={() => goToIndex(currentIndex + 1)}
            data-testid="reader-next-btn"
          >
            <span>Next</span>
            <ArrowRight size={16} aria-hidden="true" />
          </button>
        </div>
      </footer>

      {/* Jump-to-Question Drawer */}
      {jumpOpen ? (
        <div
          className="reader-jump-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Jump to question"
          onClick={(e) => {
            if (e.target === e.currentTarget) setJumpOpen(false);
          }}
        >
          <div className="reader-jump-drawer">
            <div className="reader-jump-head">
              <div>
                <h2 className="reader-jump-title">{packTitle}</h2>
                <p className="reader-jump-sub">
                  {`${unlockedSet.size} of ${safeTotal} read`}
                </p>
              </div>
              <button
                type="button"
                className="reader-jump-close"
                aria-label="Close question navigator"
                onClick={() => setJumpOpen(false)}
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <div className="reader-jump-controls">
              <div className="reader-theme-group" role="group" aria-label="Reading theme">
                {(['light', 'paper', 'dark'] as ReaderTheme[]).map((themeOpt) => (
                  <button
                    key={themeOpt}
                    type="button"
                    className={`reader-theme-btn${readerTheme === themeOpt ? ' is-active' : ''}`}
                    aria-pressed={readerTheme === themeOpt}
                    onClick={() => handleSelectTheme(themeOpt)}
                  >
                    {themeOpt === 'paper' ? 'Paper' : themeOpt === 'dark' ? 'Dark' : 'Light'}
                  </button>
                ))}
              </div>

              <button
                type="button"
                className="reader-relock-btn"
                onClick={handleRelockAll}
                data-testid="reader-relock-all"
              >
                <RotateCcw size={13} aria-hidden="true" />
                <span>Re-lock All</span>
              </button>
            </div>

            <div className="reader-jump-legend" aria-hidden="true">
              <span className="reader-legend-item">
                <i className="reader-dot is-read" /> Read
              </span>
              <span className="reader-legend-item">
                <i className="reader-dot is-unread" /> Unread
              </span>
              <span className="reader-legend-item">
                <i className="reader-dot is-starred" /> Starred
              </span>
            </div>

            <div className="reader-jump-grid">
              {questions.map((q, idx) => {
                const isRead = unlockedSet.has(q.id);
                const isStar = starredSet.has(q.id);
                const isCurrent = idx === currentIndex;
                return (
                  <button
                    key={q.id}
                    type="button"
                    className={`reader-jump-cell${isCurrent ? ' is-current' : ''}${isRead ? ' is-read' : ''}`}
                    onClick={() => goToIndex(idx)}
                    aria-label={`Question ${q.num}${isRead ? ', read' : ', unread'}${isStar ? ', starred' : ''}`}
                    aria-current={isCurrent ? 'true' : undefined}
                  >
                    <span>{q.num}</span>
                    <span className="reader-cell-dots" aria-hidden="true">
                      <span className={`reader-dot ${isRead ? 'is-read' : 'is-unread'}`} />
                      {isStar ? <span className="reader-dot is-starred" /> : null}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
};
