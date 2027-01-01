import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  Lightbulb,
  Play,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import {
  MISTAKE_TAGS,
  getMistakeTagLabel,
  isRecallEligibleMistakeTag,
  type MistakeTag,
} from '../lib/mistake-tags';
import {
  buildMistakeSnapshotFromQuestion,
  clearDebriefSession,
  getNextDebriefCardIndex,
  resolveOutcomeFromQuestionStatus,
  saveDebriefSession,
  type DebriefSessionRecord,
  type MistakeVaultRecord,
} from '../lib/mistake-vault';
import { resolveSolutionMethods } from '../lib/reader-helpers';
import { resolveQuestionVideoUrl } from '../lib/workspace-helpers';
import {
  formatClock,
  renderKaTeXInElement,
  sanitizeHtmlFragment,
  stripRedundantOptionPrefix,
} from '../lib/render-utils';
import type { SolutionQuestionData } from './SolutionCard';

export interface DebriefPlayerProps {
  testId: string;
  testTitle: string;
  attemptId: string;
  questions: SolutionQuestionData[];
  existingByQuestionId: Record<string, MistakeVaultRecord>;
  initialTagByQuestionId?: Record<string, MistakeTag>;
  initialSession?: DebriefSessionRecord | null;
  onSessionProgress?: (session: DebriefSessionRecord | null) => void;
  onSaveMistakeRecord: (record: MistakeVaultRecord) => Promise<void> | void;
  onSendToRecall: (record: MistakeVaultRecord) => Promise<void> | void;
  onClose: () => void;
  onOpenVault?: () => void;
}

const DEBRIEF_SECONDS = 15 * 60;

export const DebriefPlayer: React.FC<DebriefPlayerProps> = ({
  testId,
  testTitle,
  attemptId,
  questions,
  existingByQuestionId,
  initialTagByQuestionId = {},
  initialSession = null,
  onSessionProgress,
  onSaveMistakeRecord,
  onSendToRecall,
  onClose,
  onOpenVault,
}) => {
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const solRef = useRef<HTMLDivElement | null>(null);
  const ruleInputRef = useRef<HTMLInputElement | null>(null);
  const savedLocalRef = useRef<Record<string, MistakeVaultRecord>>({});

  const queueQIds = useMemo(() => questions.map((q) => String(q.id)), [questions]);

  const [index, setIndex] = useState(() =>
    getNextDebriefCardIndex(initialSession, questions.map((q) => String(q.id))),
  );
  const [completedQIds, setCompletedQIds] = useState<string[]>(
    () => (initialSession?.completedQIds || []).map(String),
  );
  const [skippedQIds, setSkippedQIds] = useState<string[]>(
    () => (initialSession?.skippedQIds || []).map(String),
  );
  const [revealed, setRevealed] = useState(false);
  const [selectedTag, setSelectedTag] = useState<MistakeTag>('concept_gap');
  const [ruleDraft, setRuleDraft] = useState('');
  const [remainingSec, setRemainingSec] = useState(DEBRIEF_SECONDS);
  const [done, setDone] = useState(false);
  const [savedCount, setSavedCount] = useState(
    () => (initialSession?.completedQIds || []).length,
  );
  const [recallSentIds, setRecallSentIds] = useState<Record<string, boolean>>({});
  const [savedTagsByQId, setSavedTagsByQId] = useState<Record<string, MistakeTag>>({});
  const [saving, setSaving] = useState(false);
  const [instantSavedPulse, setInstantSavedPulse] = useState(false);

  const total = questions.length;
  const currentQ = total > 0 && index < total ? questions[index] : null;
  const currentQId = currentQ ? String(currentQ.id) : '';
  const existingRecord = currentQ
    ? savedLocalRef.current[currentQId] || existingByQuestionId[currentQId] || null
    : null;

  const persistProgressSnapshot = (
    nextCompleted: string[],
    nextSkipped: string[],
    nextIndex: number,
    isFinished: boolean,
  ) => {
    if (!attemptId || queueQIds.length === 0) return;
    const allCompleted = queueQIds.every((id) => nextCompleted.includes(id));
    if (isFinished && allCompleted) {
      clearDebriefSession(attemptId);
      onSessionProgress?.(null);
      return;
    }
    const nextSession = saveDebriefSession({
      attemptId,
      queueQIds,
      completedQIds: nextCompleted,
      skippedQIds: nextSkipped,
      currentIndex: Math.max(0, Math.min(Math.max(0, queueQIds.length - 1), nextIndex)),
      updatedAt: new Date().toISOString(),
    });
    onSessionProgress?.(nextSession);
  };

  // Countdown timer
  useEffect(() => {
    if (done || remainingSec <= 0) return;
    const id = window.setInterval(() => {
      setRemainingSec((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [done, remainingSec]);

  // Sync draft state when card changes
  useEffect(() => {
    if (!currentQ) return;
    setRevealed(false);
    setInstantSavedPulse(false);
    const rec = savedLocalRef.current[String(currentQ.id)] || existingByQuestionId[String(currentQ.id)] || null;
    const defaultTag =
      rec?.mistakeTag ||
      initialTagByQuestionId[String(currentQ.id)] ||
      (currentQ.overtime ? 'time_ego' : currentQ.status === 'unattempted' ? 'formula_forgot' : 'calc_silly');
    setSelectedTag(defaultTag);
    setRuleDraft(rec?.personalRule || '');
  }, [index, currentQ?.id]);

  // Lock page scroll while open
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const methods = useMemo(
    () => (currentQ ? resolveSolutionMethods(currentQ) : []),
    [currentQ?.id, currentQ?.solutionHtml, currentQ?.solutionMethods],
  );
  const activeSolHtml = useMemo(
    () => sanitizeHtmlFragment(methods[0]?.html || currentQ?.solutionHtml || ''),
    [currentQ?.id, methods],
  );
  const questionHtml = useMemo(
    () => sanitizeHtmlFragment(currentQ?.questionHtml || ''),
    [currentQ?.id, currentQ?.questionHtml],
  );
  const trapNoteHtml = useMemo(
    () => (currentQ?.trapNote ? sanitizeHtmlFragment(currentQ.trapNote) : ''),
    [currentQ?.id, currentQ?.trapNote],
  );
  const safeVideoUrl = useMemo(
    () => (currentQ ? resolveQuestionVideoUrl(currentQ) : ''),
    [currentQ?.id, currentQ?.videoUrl, currentQ?.youtubeUrl],
  );
  const safeOptions = useMemo(() => {
    if (!currentQ || !Array.isArray(currentQ.options)) return [];
    return currentQ.options.map((opt, idx) => ({
      id: opt.id || String.fromCharCode(65 + idx),
      label: opt.label || String.fromCharCode(65 + idx),
      html: sanitizeHtmlFragment(stripRedundantOptionPrefix(opt.html || '')),
    }));
  }, [currentQ?.id, currentQ?.options]);

  // Render KaTeX for question and options
  useEffect(() => {
    if (!bodyRef.current || done) return;
    renderKaTeXInElement(bodyRef.current);
  }, [index, currentQ?.id, questionHtml, done]);

  // Render KaTeX for solution when revealed
  useEffect(() => {
    if (revealed && solRef.current) {
      renderKaTeXInElement(solRef.current);
    }
  }, [revealed, activeSolHtml, currentQ?.id]);

  const isInRecall = Boolean(
    currentQ && (recallSentIds[currentQId] || existingRecord?.inRecallDeck),
  );
  const recallEligible = isRecallEligibleMistakeTag(selectedTag);

  const buildCurrentSnapshot = (
    overrideTag?: MistakeTag,
    forceRecall?: boolean,
  ): MistakeVaultRecord | null => {
    if (!currentQ) return null;
    const latestExisting = savedLocalRef.current[currentQId] || existingByQuestionId[currentQId] || null;
    const tagToUse = overrideTag || selectedTag;
    return buildMistakeSnapshotFromQuestion({
      testId: currentQ._sourceTestId || testId,
      testTitle: currentQ._sourceTestTitle || testTitle,
      attemptId,
      question: {
        id: String(currentQ.id),
        num: currentQ.num,
        section: currentQ.section,
        _sourceSubject: currentQ._sourceSubject,
        _sourceTestId: currentQ._sourceTestId,
        _sourceTestTitle: currentQ._sourceTestTitle,
        _sourceQId: currentQ._sourceQId,
        chapter: currentQ.chapter,
        subtopic: currentQ.subtopic,
        questionHtml: currentQ.questionHtml,
        options: currentQ.options,
        type: currentQ.type,
        userAnswer: currentQ.userAnswer,
        status: currentQ.status,
        overtime: Boolean((currentQ as { overtime?: boolean }).overtime),
        correctAnswer: currentQ.correctAnswer,
        acceptedAnswers: currentQ.acceptedAnswers,
        acceptedOptionIndices: currentQ.acceptedOptionIndices,
        solutionHtml: methods[0]?.html || currentQ.solutionHtml,
        videoUrl: safeVideoUrl || currentQ.videoUrl || currentQ.youtubeUrl,
        trapNote: currentQ.trapNote,
      },
      mistakeTag: tagToUse,
      attemptOutcome: resolveOutcomeFromQuestionStatus(
        currentQ.status,
        Boolean((currentQ as { overtime?: boolean }).overtime),
        currentQ.userAnswer,
      ),
      personalRule: ruleDraft.trim(),
      existing: latestExisting,
      inRecallDeck: forceRecall ? true : latestExisting?.inRecallDeck || isInRecall,
    });
  };

  /**
   * Immediately persists the current card to Mistake Vault on tag selection (1-6)
   * so mid-debrief close or reload never loses tagged cards.
   */
  const persistCurrentCardImmediately = async (tag: MistakeTag) => {
    if (!currentQ) return;
    setSelectedTag(tag);
    const snap = buildCurrentSnapshot(tag);
    if (!snap) return;
    savedLocalRef.current[currentQId] = snap;
    setSavedTagsByQId((prev) => ({ ...prev, [currentQId]: tag }));
    const nextCompleted = completedQIds.includes(currentQId)
      ? completedQIds
      : [...completedQIds, currentQId];
    const nextSkipped = skippedQIds.filter((id) => id !== currentQId);
    setCompletedQIds(nextCompleted);
    setSkippedQIds(nextSkipped);
    setSavedCount(nextCompleted.length);
    setInstantSavedPulse(true);
    persistProgressSnapshot(nextCompleted, nextSkipped, index, false);
    await onSaveMistakeRecord(snap);
  };

  const handleSaveAndNext = async () => {
    if (!currentQ || saving) return;
    setSaving(true);
    try {
      const snap = buildCurrentSnapshot();
      const nextCompleted = completedQIds.includes(currentQId)
        ? completedQIds
        : [...completedQIds, currentQId];
      const nextSkipped = skippedQIds.filter((id) => id !== currentQId);
      const prevSaved = savedLocalRef.current[currentQId];
      const isDuplicateNoOp = Boolean(
        snap &&
          prevSaved &&
          prevSaved.mistakeTag === snap.mistakeTag &&
          (prevSaved.personalRule || '') === (snap.personalRule || '') &&
          Boolean(prevSaved.inRecallDeck) === Boolean(snap.inRecallDeck),
      );
      if (snap) {
        savedLocalRef.current[currentQId] = snap;
        setSavedTagsByQId((prev) => ({ ...prev, [currentQId]: selectedTag }));
        setCompletedQIds(nextCompleted);
        setSkippedQIds(nextSkipped);
        setSavedCount(nextCompleted.length);
        if (!isDuplicateNoOp) {
          await onSaveMistakeRecord(snap);
        }
      }
      const isLast = index + 1 >= total;
      persistProgressSnapshot(nextCompleted, nextSkipped, isLast ? index : index + 1, isLast);
      if (isLast) {
        setDone(true);
      } else {
        setIndex((i) => i + 1);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSendCurrentToRecall = async () => {
    if (!currentQ || isInRecall) return;
    const snap = buildCurrentSnapshot(selectedTag, true);
    if (!snap) return;
    savedLocalRef.current[currentQId] = snap;
    const nextCompleted = completedQIds.includes(currentQId)
      ? completedQIds
      : [...completedQIds, currentQId];
    const nextSkipped = skippedQIds.filter((id) => id !== currentQId);
    setCompletedQIds(nextCompleted);
    setSkippedQIds(nextSkipped);
    setSavedCount(nextCompleted.length);
    persistProgressSnapshot(nextCompleted, nextSkipped, index, false);
    await onSendToRecall(snap);
    setRecallSentIds((prev) => ({ ...prev, [currentQId]: true }));
  };

  const handleSkip = () => {
    if (!currentQ) return;
    const nextSkipped = completedQIds.includes(currentQId) || skippedQIds.includes(currentQId)
      ? skippedQIds
      : [...skippedQIds, currentQId];
    setSkippedQIds(nextSkipped);
    const isLast = index + 1 >= total;
    persistProgressSnapshot(completedQIds, nextSkipped, isLast ? index : index + 1, false);
    if (isLast) {
      setDone(true);
    } else {
      setIndex((i) => i + 1);
    }
  };

  const handleExit = () => {
    if (!done && total > 0) {
      persistProgressSnapshot(completedQIds, skippedQIds, index, false);
    }
    onClose();
  };

  // Global keyboard shortcuts: Space (reveal), 1-6 (instant tag save), S (skip), Enter (save & advance), Escape (close)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleExit();
        return;
      }
      if (done || !currentQ) return;

      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);

      if (e.key === 'Enter' && !e.shiftKey && (!isTyping || target === ruleInputRef.current)) {
        e.preventDefault();
        void handleSaveAndNext();
        return;
      }

      if (isTyping) return;

      if (e.key === ' ') {
        e.preventDefault();
        setRevealed((r) => !r);
        return;
      }

      if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        handleSkip();
        return;
      }

      if (e.key >= '1' && e.key <= '6') {
        const idx = Number(e.key) - 1;
        const meta = MISTAKE_TAGS[idx];
        if (meta) {
          e.preventDefault();
          void persistCurrentCardImmediately(meta.id);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const savedTagsCount = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const tag of Object.values(savedTagsByQId)) {
      counts[tag] = (counts[tag] || 0) + 1;
    }
    return counts;
  }, [savedTagsByQId]);

  const progressPct = total > 0 ? Math.round(((done ? total : index + 1) / total) * 100) : 0;

  return (
    <div
      className="dbp-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="15-Minute Post-Mock Debrief"
      data-testid="debrief-player-overlay"
    >
      <div className="dbp-shell">
        <header className="dbp-topbar">
          <div className="dbp-brand">
            <span className="dbp-kicker">
              <Zap size={13} aria-hidden="true" />
              <span>15-Min Debrief</span>
            </span>
            <span className="dbp-progress-label tabular-nums" data-testid="debrief-progress-label">
              {done ? `Completed · ${total} / ${total}` : `Card ${index + 1} / ${total}`}
            </span>
            {instantSavedPulse && !done ? (
              <span className="dbp-saved-pill" data-testid="debrief-saved-pill">Saved</span>
            ) : null}
          </div>

          <div className="dbp-topbar-right">
            <span className={`dbp-clock tabular-nums${remainingSec < 120 ? ' is-low' : ''}`}>
              {formatClock(remainingSec)}
            </span>
            <button
              type="button"
              className="btn btn-sm"
              onClick={handleExit}
              aria-label="Close Debrief Player"
              data-testid="debrief-close-btn"
            >
              <X size={15} aria-hidden="true" />
              <span>Exit</span>
            </button>
          </div>
        </header>

        <div className="dbp-progress-track" aria-hidden="true">
          <div className="dbp-progress-fill" style={{ width: `${progressPct}%` }} />
        </div>

        {done || total === 0 ? (
          <div className="dbp-summary-card" data-testid="debrief-summary">
            <div className="dbp-summary-icon">
              <CheckCircle2 size={34} aria-hidden="true" />
            </div>
            <h2 className="dbp-summary-title">
              {total === 0 ? 'Clean Attempt — Nothing Urgent to Debrief' : 'Debrief Complete'}
            </h2>
            <p className="dbp-summary-sub">
              {total === 0
                ? 'Zero wrong, unattempted easy, or time-trap questions were flagged in this attempt.'
                : `Saved ${savedCount} mistake${savedCount === 1 ? '' : 's'} into your Spaced-Repetition Vault (Day 1 → 3 → 7 → 15).${skippedQIds.length > 0 ? ` ${skippedQIds.length} skipped for later.` : ''}`}
            </p>
            {Object.keys(savedTagsCount).length > 0 ? (
              <div className="dbp-summary-tags">
                {Object.entries(savedTagsCount).map(([tag, cnt]) => (
                  <div key={tag} className="dbp-summary-stat">
                    <span>{getMistakeTagLabel(tag)}</span>
                    <strong className="tabular-nums">{cnt}</strong>
                  </div>
                ))}
              </div>
            ) : null}
            <div className="dbp-summary-actions">
              {onOpenVault && savedCount > 0 ? (
                <button type="button" className="btn btn-primary" onClick={onOpenVault}>
                  <span>Open Mistake Vault</span>
                </button>
              ) : null}
              <button type="button" className="btn" onClick={handleExit}>
                <span>Back to Report</span>
              </button>
            </div>
          </div>
        ) : currentQ ? (
          <div className="dbp-stage">
            <div className="dbp-card" ref={bodyRef}>
              <div className="dbp-card-head">
                <div className="dbp-card-meta">
                  <strong className="tabular-nums">{`Q${currentQ.num}`}</strong>
                  <span>{currentQ.section || 'Section'}</span>
                  {currentQ.chapter ? (
                    <span className="dbp-meta-sep">
                      {currentQ.subtopic
                        ? `${currentQ.chapter} → ${currentQ.subtopic}`
                        : currentQ.chapter}
                    </span>
                  ) : null}
                </div>
                <div className="dbp-card-status-row">
                  <span className={`cbt-rev-status ${currentQ.status === 'wrong' ? 'is-wrong' : 'is-unattempted'}`}>
                    {currentQ.status === 'wrong'
                      ? 'Wrong'
                      : currentQ.status === 'unattempted'
                        ? 'Unattempted Easy'
                        : currentQ.overtime
                          ? 'Time Trap'
                          : currentQ.status}
                  </span>
                  <span className="dbp-time-meta tabular-nums">{formatClock(currentQ.timeSpentSec)}</span>
                </div>
              </div>

              <div
                className="cbt-q-html question-body dbp-q-body"
                dangerouslySetInnerHTML={{ __html: questionHtml }}
              />

              {safeOptions.length > 0 ? (
                <div className="cbt-review-opts dbp-opts">
                  {safeOptions.map((opt) => {
                    const corrNorm = String(currentQ.correctAnswer || '').trim().toLowerCase();
                    const userNorm = String(currentQ.userAnswer || '').trim().toLowerCase();
                    const idNorm = String(opt.id || '').trim().toLowerCase();
                    const lblNorm = String(opt.label || '').trim().toLowerCase();
                    const isCorr = revealed && corrNorm && (corrNorm === idNorm || corrNorm === lblNorm);
                    const isUser = revealed && !isCorr && userNorm && (userNorm === idNorm || userNorm === lblNorm);
                    return (
                      <div
                        key={opt.id || opt.label}
                        className={`cbt-review-opt option-card${isCorr ? ' is-correct-ans' : ''}${isUser ? ' is-wrong-ans' : ''}`}
                      >
                        <span className="cbt-opt-key">{opt.label}</span>
                        <div className="cbt-opt-body option-content" dangerouslySetInnerHTML={{ __html: opt.html }} />
                      </div>
                    );
                  })}
                </div>
              ) : null}

              <div className="cbt-review-ans-row">
                <span>
                  Your Answer:{' '}
                  <strong className={currentQ.status === 'wrong' ? 'mv-ans-bad' : ''}>
                    {currentQ.userAnswer || '—'}
                  </strong>
                </span>
                <span>
                  Correct Answer:{' '}
                  {revealed ? (
                    <strong className="mv-ans-good">{currentQ.correctAnswer || '—'}</strong>
                  ) : (
                    <span className="cbt-hidden-ans-hint">Press Space to reveal</span>
                  )}
                </span>
              </div>

              {trapNoteHtml ? (
                <div className="cbt-trap-callout">
                  <Lightbulb size={15} className="cbt-trap-icon" aria-hidden="true" />
                  <div className="cbt-trap-copy">
                    <span className="cbt-trap-kicker">Exam Trap Note</span>
                    <div className="cbt-trap-body" dangerouslySetInnerHTML={{ __html: trapNoteHtml }} />
                  </div>
                </div>
              ) : null}

              {!revealed ? (
                <div className="dbp-reveal-bar">
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => setRevealed(true)}
                    data-testid="debrief-reveal-btn"
                  >
                    <Eye size={15} aria-hidden="true" />
                    <span>Reveal Solution (Space)</span>
                  </button>
                </div>
              ) : (
                <div className="cbt-solution-box dbp-sol-box" data-testid="debrief-solution-box">
                  <div className="cbt-solution-head-row">
                    <span className="cbt-solution-title">2-Step Solution</span>
                    {safeVideoUrl ? (
                      <a
                        href={safeVideoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="sh-video-btn"
                      >
                        <Play size={12} fill="currentColor" aria-hidden="true" />
                        <span>Watch Video</span>
                      </a>
                    ) : null}
                  </div>
                  {activeSolHtml ? (
                    <div ref={solRef} className="solution-body" dangerouslySetInnerHTML={{ __html: activeSolHtml }} />
                  ) : (
                    <p className="field-hint">No written solution provided for this question.</p>
                  )}
                </div>
              )}
            </div>

            {/* Bottom Triage Controls */}
            <div className="dbp-controls">
              <div className="dbp-tags-label-row">
                <span className="dbp-controls-kicker">Root Cause (press 1–6 · saves immediately)</span>
                {recallEligible ? (
                  <button
                    type="button"
                    className={`mv-recall-btn${isInRecall ? ' is-added' : ''}`}
                    onClick={() => void handleSendCurrentToRecall()}
                    disabled={isInRecall}
                    data-testid="debrief-send-recall-btn"
                  >
                    {isInRecall ? (
                      <>
                        <Check size={13} aria-hidden="true" />
                        <span>Added to Recall</span>
                      </>
                    ) : (
                      <>
                        <Sparkles size={13} aria-hidden="true" />
                        <span>Send to Recall Deck</span>
                      </>
                    )}
                  </button>
                ) : null}
              </div>

              <div className="dbp-tags-grid" role="group" aria-label="Select root cause tag">
                {MISTAKE_TAGS.map((t) => {
                  const active = selectedTag === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      className={`dbp-tag-btn is-${t.id}${active ? ' is-active' : ''}`}
                      aria-pressed={active}
                      onClick={() => void persistCurrentCardImmediately(t.id)}
                      data-testid={`debrief-tag-${t.shortcutKey}`}
                    >
                      <kbd className="dbp-kbd">{t.shortcutKey}</kbd>
                      <span>{t.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="dbp-rule-row">
                <input
                  ref={ruleInputRef}
                  type="text"
                  className="dbp-rule-input"
                  placeholder="Rule to Never Repeat (1 line, optional) — press Enter to save & advance"
                  value={ruleDraft}
                  onChange={(e) => setRuleDraft(e.target.value)}
                  aria-label="Rule to Never Repeat"
                  data-testid="debrief-rule-input"
                />
              </div>

              <div className="dbp-nav-row">
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setIndex((i) => Math.max(0, i - 1))}
                  disabled={index === 0}
                >
                  <ChevronLeft size={14} aria-hidden="true" />
                  <span>Prev</span>
                </button>
                <div className="dbp-nav-right">
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    onClick={handleSkip}
                    data-testid="debrief-skip-btn"
                  >
                    <span>Skip for now (S)</span>
                    <ChevronRight size={14} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => void handleSaveAndNext()}
                    disabled={saving}
                    data-testid="debrief-save-next-btn"
                  >
                    <span>{index + 1 >= total ? 'Save & Finish (Enter)' : 'Save & Next (Enter)'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
};
