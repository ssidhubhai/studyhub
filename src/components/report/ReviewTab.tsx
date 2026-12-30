import React, { useMemo } from 'react';
import { Download, Pause, Play, Square, X } from 'lucide-react';
import type { RevisionVaultItem } from '../../lib/db';
import type { MistakeTag } from '../../lib/mistake-tags';
import { ReportSolutionsList } from '../ReportSolutionsList';
import type { SolutionQuestionData } from '../SolutionCard';
import { normalizeDifficulty, resolveQuestionChapter, resolveQuestionIdealTimeSec } from '../../lib/analytics-helpers';
import { formatClock } from '../../lib/render-utils';

export interface ReviewTabProps {
  questions: SolutionQuestionData[];
  attemptIdKey: string;
  defaultLimitSec: number;
  reviewFilter: string;
  onChangeFilter: (nextFilter: string) => void;
  subjectFilter: string;
  onChangeSubjectFilter: (nextSubject: string) => void;
  chapterFilter: string;
  onClearChapterFilter: () => void;
  starredIds: string[];
  mistakeTagByQuestionId: Record<string, MistakeTag>;
  tiltQuestionIds: string[];
  debriefActive: boolean;
  debriefPaused: boolean;
  debriefRemainingSec: number;
  debriefPriorityIds: string[];
  onToggleDebriefPause: () => void;
  onStopDebrief: () => void;
  scrollRoot: HTMLElement | null;
  testTitle: string;
  testSubject: string;
  onToggleStar: (question: SolutionQuestionData) => void;
  onToggleMistakeTag: (question: SolutionQuestionData, tag: MistakeTag) => void;
  inRecallDeckByQuestionId?: Record<string, boolean>;
  onSendToRecall?: (question: SolutionQuestionData, tag: MistakeTag) => void;
  onSaveConcept?: (item: RevisionVaultItem) => Promise<void> | void;
  onExportMistakeLog?: () => void;
  onDiagramClick?: (target: HTMLElement) => void;
}

function getSubjectBucket(q: SolutionQuestionData): string {
  const hay = `${q.section || ''} ${q._sourceSubject || ''}`.toLowerCase();
  if (hay.includes('phys')) return 'Physics';
  if (hay.includes('chem')) return 'Chemistry';
  if (hay.includes('math')) return 'Mathematics';
  return q.section || 'General';
}

function isTimeTrap15(q: SolutionQuestionData, defaultLimitSec: number): boolean {
  const ideal = resolveQuestionIdealTimeSec(q as never) || defaultLimitSec || 120;
  return Number(q.timeSpentSec || 0) > ideal * 1.5;
}

function isUnattemptedEasy(q: SolutionQuestionData): boolean {
  return q.status === 'unattempted' && normalizeDifficulty(q.difficulty) === 'easy';
}

export const ReviewTab: React.FC<ReviewTabProps> = ({
  questions,
  attemptIdKey,
  defaultLimitSec,
  reviewFilter,
  onChangeFilter,
  subjectFilter,
  onChangeSubjectFilter,
  chapterFilter,
  onClearChapterFilter,
  starredIds,
  mistakeTagByQuestionId,
  tiltQuestionIds,
  debriefActive,
  debriefPaused,
  debriefRemainingSec,
  debriefPriorityIds,
  onToggleDebriefPause,
  onStopDebrief,
  scrollRoot,
  testTitle,
  testSubject,
  onToggleStar,
  onToggleMistakeTag,
  inRecallDeckByQuestionId,
  onSendToRecall,
  onSaveConcept,
  onExportMistakeLog,
  onDiagramClick,
}) => {
  const tiltSet = useMemo(() => new Set(tiltQuestionIds), [tiltQuestionIds]);
  const debriefSet = useMemo(() => new Set(debriefPriorityIds), [debriefPriorityIds]);
  const starredSet = useMemo(() => new Set(starredIds), [starredIds]);

  const counts = useMemo(() => {
    let wrong = 0;
    let unattemptedEasy = 0;
    let timeTraps = 0;
    let switchedRW = 0;
    let switchedAny = 0;
    let mistakeLog = 0;
    let tilt = 0;
    let starred = 0;
    let unattempted = 0;
    for (const q of questions) {
      if (q.status === 'wrong') wrong++;
      if (q.status === 'unattempted') unattempted++;
      if (isUnattemptedEasy(q)) unattemptedEasy++;
      if (isTimeTrap15(q, defaultLimitSec)) timeTraps++;
      if (q.switchTag === 'R→W') switchedRW++;
      if (q.switchTag) switchedAny++;
      if (mistakeTagByQuestionId[String(q.id)]) mistakeLog++;
      if (tiltSet.has(String(q.id))) tilt++;
      if (starredSet.has(String(q.id)) || starredSet.has(`${q._sourceTestId || ''}__${q._sourceQId || q.id}`)) {
        starred++;
      }
    }
    return { wrong, unattemptedEasy, timeTraps, switchedRW, switchedAny, mistakeLog, tilt, starred, unattempted };
  }, [questions, defaultLimitSec, mistakeTagByQuestionId, tiltSet, starredSet]);

  const subjects = useMemo(() => {
    const set = new Set<string>();
    for (const q of questions) {
      set.add(getSubjectBucket(q));
    }
    const order = ['Physics', 'Chemistry', 'Mathematics'];
    return Array.from(set).sort((a, b) => {
      const ia = order.indexOf(a);
      const ib = order.indexOf(b);
      if (ia >= 0 && ib >= 0) return ia - ib;
      if (ia >= 0) return -1;
      if (ib >= 0) return 1;
      return a.localeCompare(b);
    });
  }, [questions]);

  const smartPills = useMemo(() => {
    const pills: Array<{ id: string; label: string; count: number }> = [
      { id: 'all', label: 'All', count: questions.length },
      { id: 'wrong', label: 'Wrong', count: counts.wrong },
    ];
    if (counts.unattemptedEasy > 0) {
      pills.push({ id: 'unattempted-easy', label: 'Unattempted Easy', count: counts.unattemptedEasy });
    } else if (counts.unattempted > 0) {
      pills.push({ id: 'unattempted', label: 'Unattempted', count: counts.unattempted });
    }
    if (counts.timeTraps > 0) {
      pills.push({ id: 'time-traps', label: 'Time Traps (>1.5× ideal)', count: counts.timeTraps });
    }
    if (counts.switchedRW > 0) {
      pills.push({ id: 'switched-rw', label: 'Switched (R→W)', count: counts.switchedRW });
    } else if (counts.switchedAny > 0) {
      pills.push({ id: 'switched', label: 'Switched', count: counts.switchedAny });
    }
    pills.push({ id: 'mistake-log', label: 'Saved to Mistake Log', count: counts.mistakeLog });
    if (counts.tilt > 0) {
      pills.push({ id: 'tilt', label: 'Tilt Streak', count: counts.tilt });
    }
    if (counts.starred > 0) {
      pills.push({ id: 'starred', label: 'Starred', count: counts.starred });
    }
    if (debriefActive && debriefPriorityIds.length > 0) {
      pills.unshift({ id: 'debrief', label: '15-Min Debrief Queue', count: debriefPriorityIds.length });
    }
    return pills;
  }, [questions.length, counts, debriefActive, debriefPriorityIds.length]);

  const filteredQuestions = useMemo(() => {
    return questions.filter((q) => {
      if (subjectFilter !== 'all' && getSubjectBucket(q) !== subjectFilter) return false;
      if (chapterFilter) {
        const ch = resolveQuestionChapter(q as never);
        if (ch.toLowerCase() !== chapterFilter.toLowerCase()) return false;
      }
      if (reviewFilter === 'debrief') return debriefSet.has(String(q.id));
      if (reviewFilter === 'wrong') return q.status === 'wrong';
      if (reviewFilter === 'unattempted-easy') return isUnattemptedEasy(q);
      if (reviewFilter === 'unattempted') return q.status === 'unattempted';
      if (reviewFilter === 'time-traps') return isTimeTrap15(q, defaultLimitSec);
      if (reviewFilter === 'switched-rw') return q.switchTag === 'R→W';
      if (reviewFilter === 'switched') return Boolean(q.switchTag);
      if (reviewFilter === 'mistake-log') return Boolean(mistakeTagByQuestionId[String(q.id)]);
      if (reviewFilter === 'tilt') return tiltSet.has(String(q.id));
      if (reviewFilter === 'starred') {
        return starredSet.has(String(q.id)) || starredSet.has(`${q._sourceTestId || ''}__${q._sourceQId || q.id}`);
      }
      return true;
    });
  }, [
    questions,
    subjectFilter,
    chapterFilter,
    reviewFilter,
    defaultLimitSec,
    mistakeTagByQuestionId,
    tiltSet,
    debriefSet,
    starredSet,
  ]);

  return (
    <div className="pr-tab-stack" data-testid="report-tab-review">
      {debriefActive ? (
        <div className="pr-debrief-banner" data-testid="debrief-banner">
          <div className="pr-debrief-left">
            <span className="pr-debrief-kicker">15-Min Debrief Active</span>
            <span className="pr-debrief-clock tabular-nums">{formatClock(debriefRemainingSec)}</span>
            <span className="pr-debrief-sub">
              Focusing on {debriefPriorityIds.length} high-leverage question{debriefPriorityIds.length === 1 ? '' : 's'} with 2-step recall.
            </span>
          </div>
          <div className="pr-debrief-actions">
            <button type="button" className="btn btn-sm" onClick={onToggleDebriefPause}>
              {debriefPaused ? <Play size={13} /> : <Pause size={13} />}
              <span>{debriefPaused ? 'Resume' : 'Pause'}</span>
            </button>
            <button type="button" className="btn btn-sm btn-ghost" onClick={onStopDebrief}>
              <Square size={12} />
              <span>End</span>
            </button>
          </div>
        </div>
      ) : null}

      <section className="pr-glass-card">
        <div className="pr-review-toolbar">
          <div className="pr-pills-row" role="group" aria-label="Smart review filters">
            {smartPills.map((pill) => (
              <button
                key={pill.id}
                type="button"
                className={`pr-filter-pill${reviewFilter === pill.id ? ' is-active' : ''}`}
                aria-pressed={reviewFilter === pill.id}
                onClick={() => onChangeFilter(pill.id)}
                data-testid={`review-filter-${pill.id}`}
              >
                <span>{pill.label}</span>
                <span className="pr-pill-count tabular-nums">{pill.count}</span>
              </button>
            ))}
          </div>

          <div className="pr-review-toolbar-secondary">
            {subjects.length > 1 ? (
              <div className="pr-subject-pills" role="group" aria-label="Filter by subject">
                <button
                  type="button"
                  className={`pr-sub-pill${subjectFilter === 'all' ? ' is-active' : ''}`}
                  aria-pressed={subjectFilter === 'all'}
                  onClick={() => onChangeSubjectFilter('all')}
                >
                  All Subjects
                </button>
                {subjects.map((sub) => (
                  <button
                    key={sub}
                    type="button"
                    className={`pr-sub-pill${subjectFilter === sub ? ' is-active' : ''}`}
                    aria-pressed={subjectFilter === sub}
                    onClick={() => onChangeSubjectFilter(sub)}
                  >
                    {sub === 'Mathematics' ? 'Maths' : sub}
                  </button>
                ))}
              </div>
            ) : (
              <div />
            )}

            <div className="pr-review-toolbar-right">
              {chapterFilter ? (
                <button type="button" className="pr-active-chip" onClick={onClearChapterFilter}>
                  <span>Chapter: {chapterFilter}</span>
                  <X size={12} aria-hidden="true" />
                </button>
              ) : null}
              {onExportMistakeLog && (counts.wrong > 0 || counts.timeTraps > 0) ? (
                <button type="button" className="btn btn-sm" onClick={onExportMistakeLog}>
                  <Download size={13} aria-hidden="true" />
                  <span>Export Mistake Log</span>
                </button>
              ) : null}
            </div>
          </div>
        </div>

        <ReportSolutionsList
          questions={filteredQuestions}
          filterKey={`${attemptIdKey}::${reviewFilter}::${subjectFilter}::${chapterFilter}`}
          starredIds={starredIds}
          mistakeTagByQuestionId={mistakeTagByQuestionId}
          inRecallDeckByQuestionId={inRecallDeckByQuestionId}
          tiltQuestionIds={tiltQuestionIds}
          activeRecallReveal={true}
          scrollRoot={scrollRoot}
          testTitle={testTitle}
          testSubject={testSubject}
          onToggleStar={onToggleStar}
          onToggleMistakeTag={onToggleMistakeTag}
          onSendToRecall={onSendToRecall}
          onSaveConcept={onSaveConcept}
          onDiagramClick={onDiagramClick}
        />
      </section>
    </div>
  );
};
