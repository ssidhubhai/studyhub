import React, { useEffect, useRef, useState } from 'react';
import type { RevisionVaultItem } from '../lib/db';
import type { MistakeTag } from '../lib/mistake-tags';
import { SolutionCard, SolutionQuestionData } from './SolutionCard';

const INITIAL_CARDS = 8;
const LOAD_BATCH_SIZE = 10;

export interface ReportSolutionsListProps {
  questions: SolutionQuestionData[];
  filterKey: string;
  starredIds: string[];
  mistakeTagByQuestionId?: Record<string, MistakeTag>;
  inRecallDeckByQuestionId?: Record<string, boolean>;
  tiltQuestionIds?: string[];
  activeRecallReveal?: boolean;
  simplePracticeMode?: boolean;
  scrollRoot: HTMLElement | null;
  testTitle?: string;
  testSubject?: string;
  onToggleStar: (question: SolutionQuestionData) => void;
  onToggleMistakeTag?: (question: SolutionQuestionData, tag: MistakeTag) => void;
  onSendToRecall?: (question: SolutionQuestionData, tag: MistakeTag) => void;
  onSaveConcept?: (item: RevisionVaultItem) => Promise<void> | void;
  onDiagramClick?: (target: HTMLElement) => void;
}

export const ReportSolutionsList: React.FC<ReportSolutionsListProps> = ({
  questions,
  filterKey,
  starredIds,
  mistakeTagByQuestionId,
  inRecallDeckByQuestionId,
  tiltQuestionIds,
  activeRecallReveal = false,
  simplePracticeMode = false,
  scrollRoot,
  testTitle,
  testSubject,
  onToggleStar,
  onToggleMistakeTag,
  onSendToRecall,
  onSaveConcept,
  onDiagramClick,
}) => {
  const [visibleCount, setVisibleCount] = useState<number>(INITIAL_CARDS);
  const footerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setVisibleCount(INITIAL_CARDS);
  }, [filterKey]);

  const starredSet = React.useMemo(() => new Set(starredIds), [starredIds]);
  const tiltSet = React.useMemo(() => new Set(tiltQuestionIds || []), [tiltQuestionIds]);

  const total = questions.length;
  const clampedCount = Math.min(total, visibleCount);
  const visibleItems = questions.slice(0, clampedCount);
  const remaining = Math.max(0, total - clampedCount);
  const hasMore = remaining > 0;

  useEffect(() => {
    if (!hasMore || !footerRef.current || typeof IntersectionObserver !== 'function') {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisibleCount((prev) => Math.min(total, prev + LOAD_BATCH_SIZE));
            break;
          }
        }
      },
      { root: scrollRoot, rootMargin: '220px' },
    );
    observer.observe(footerRef.current);
    return () => observer.disconnect();
  }, [hasMore, total, scrollRoot]);

  if (total === 0) {
    return (
      <p className="field-hint" style={{ padding: '12px 0', margin: 0 }}>
        No questions match this filter.
      </p>
    );
  }

  return (
    <>
      <div className="cbt-review-list">
        {visibleItems.map((q) => {
          const compositeId = `${q._sourceTestId || ''}__${q._sourceQId || q.id}`;
          const isStarred = starredSet.has(compositeId) || starredSet.has(String(q.id));
          const mistakeTag = mistakeTagByQuestionId ? mistakeTagByQuestionId[String(q.id)] || null : null;
          const isTilt = tiltSet.has(String(q.id));
          return (
            <SolutionCard
              key={`${filterKey}::${q.id}`}
              question={q}
              isStarred={isStarred}
              mistakeTag={mistakeTag}
              inRecallDeck={Boolean(inRecallDeckByQuestionId?.[String(q.id)])}
              isTiltQuestion={isTilt}
              activeRecallReveal={activeRecallReveal}
              simplePracticeMode={simplePracticeMode}
              testTitle={testTitle}
              testSubject={testSubject}
              onToggleStar={onToggleStar}
              onToggleMistakeTag={onToggleMistakeTag}
              onSendToRecall={onSendToRecall}
              onSaveConcept={onSaveConcept}
              onDiagramClick={onDiagramClick}
            />
          );
        })}
      </div>
      {hasMore ? (
        <div ref={footerRef} className="cbt-review-footer">
          <span className="cbt-review-count-hint">
            Showing {clampedCount} of {total} questions
          </span>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setVisibleCount((prev) => Math.min(total, prev + LOAD_BATCH_SIZE))}
          >
            Load {Math.min(LOAD_BATCH_SIZE, remaining)} More ({remaining} remaining)
          </button>
        </div>
      ) : null}
    </>
  );
};
