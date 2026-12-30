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
  onSaveMistakeRecord,
  onSendToRecall,
  onClose,
  onOpenVault,
}) => {
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const solRef = useRef<HTMLDivElement | null>(null);
  const ruleInputRef = useRef<HTMLInputElement | null>(null);

  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [selectedTag, setSelectedTag] = useState<MistakeTag>('concept_gap');
  const [ruleDraft, setRuleDraft] = useState('');
  const [remainingSec, setRemainingSec] = useState(DEBRIEF_SECONDS);
  const [done, setDone] = useState(false);
  const [savedCount, setSavedCount] = useState(0);
  const [recallSentIds, setRecallSentIds] = useState<Record<string, boolean>>({});
  const [savedTagsCount, setSavedTagsCount] = useState<Record<string, number>>({});
  const [saving, setSaving] = useState(false);

  const total = questions.length;
  const currentQ = total > 0 && index < total ? questions[index] : null;
  const existingRecord = currentQ ? existingByQuestionId[String(currentQ.id)] || null : null;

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
    const defaultTag =
      existingRecord?.mistakeTag ||
      initialTagByQuestionId[String(currentQ.id)] ||
      (currentQ.overtime ? 'time_ego' : currentQ.status === 'unattempted' ? 'formula_forgot' : 'calc_silly');
    setSelectedTag(defaultTag);
    setRuleDraft(existingRecord?.personalRule || '');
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
    currentQ && (recallSentIds[String(currentQ.id)] || existingRecord?.inRecallDeck),
  );
  const recallEligible = isRecallEligibleMistakeTag(selectedTag);

  const buildCurrentSnapshot = (forceRecall?: boolean): MistakeVaultRecord | null => {
    if (!currentQ) return null;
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
        correctAnswer: currentQ.correctAnswer,
        acceptedAnswers: currentQ.acceptedAnswers,
        acceptedOptionIndices: currentQ.acceptedOptionIndices,
        solutionHtml: methods[0]?.html || currentQ.solutionHtml,
        videoUrl: safeVideoUrl || currentQ.videoUrl || currentQ.youtubeUrl,
        trapNote: currentQ.trapNote,
      },
      mistakeTag: selectedTag,
      personalRule: ruleDraft.trim(),
      existing: existingRecord,
      inRecallDeck: forceRecall ? true : existingRecord?.inRecallDeck || isInRecall,
    });
  };

  const handleSaveAndNext = async () => {
    if (!currentQ || saving) return;
    setSaving(true);
    try {
      const snap = buildCurrentSnapshot();
      if (snap) {
        await onSaveMistakeRecord(snap);
        setSavedCount((c) => c + 1);
        setSavedTagsCount((prev) => ({
          ...prev,
          [selectedTag]: (prev[selectedTag] || 0) + 1,
        }));
      }
      if (index + 1 >= total) {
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
    const snap = buildCurrentSnapshot(true);
    if (!snap) return;
    await onSendToRecall(snap);
    setRecallSentIds((prev) => ({ ...prev, [String(currentQ.id)]: true }));
  };

  const handleSkip = () => {
    if (index + 1 >= total) {
      setDone(true);
    } else {
      setIndex((i) => i + 1);
    }
  };

  // Global keyboard shortcuts: Space (reveal), 1-6 (tag), Enter (save & advance), Escape (close)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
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

      if (e.key >= '1' && e.key <= '6') {
        const idx = Number(e.key) - 1;
        const meta = MISTAKE_TAGS[idx];
        if (meta) {
          e.preventDefault();
          setSelectedTag(meta.id);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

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
          </div>

          <div className="dbp-topbar-right">
            <span className={`dbp-clock tabular-nums${remainingSec < 120 ? ' is-low' : ''}`}>
              {formatClock(remainingSec)}
            </span>
            <button
              type="button"
              className="btn btn-sm"
              onClick={onClose}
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
              {total === 0 ? 'Nothing Urgent to Debrief' : 'Debrief Complete'}
            </h2>
            <p className="dbp-summary-sub">
              {total === 0
                ? 'Zero wrong, unattempted easy, or time-trap questions were flagged in this attempt.'
                : `Saved ${savedCount} mistake${savedCount === 1 ? '' : 's'} into your Spaced-Repetition Vault (Day 1 → 3 → 7 → 15).`}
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
              <button type="button" className="btn" onClick={onClose}>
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
                <span className="dbp-controls-kicker">Root Cause (press 1–6)</span>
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
                      onClick={() => setSelectedTag(t.id)}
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
                  <button type="button" className="btn btn-sm btn-ghost" onClick={handleSkip}>
                    <span>Skip</span>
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
