import React, { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type {
  ChapterActionBucketId,
  ChapterActionBucketsResult,
  ChapterActionRow,
  SubjectDifficultyHeatmap,
  SubjectSectionGroup,
} from '../../lib/analytics-helpers';

export interface MatrixTabProps {
  heatmap: SubjectDifficultyHeatmap;
  subjectMatrix: SubjectSectionGroup[];
  chapterBuckets: ChapterActionBucketsResult;
  onJumpToChapter: (chapter: string) => void;
}

const BUCKET_META: Array<{
  id: ChapterActionBucketId;
  key: 'bleeders' | 'unclaimedGold' | 'timeSinks' | 'strongholds';
  title: string;
  rule: string;
  tone: string;
}> = [
  { id: 'bleeders', key: 'bleeders', title: 'Bleeders', rule: 'Net score ≤ 0 or accuracy < 50%', tone: 'is-bleeder' },
  { id: 'unclaimed_gold', key: 'unclaimedGold', title: 'Unclaimed Gold', rule: 'Unattempted Easy / Moderate Qs', tone: 'is-gold' },
  { id: 'time_sinks', key: 'timeSinks', title: 'Time Sinks', rule: 'Avg time > 1.5× idealTimeSec', tone: 'is-sink' },
  { id: 'strongholds', key: 'strongholds', title: 'Strongholds', rule: 'Accuracy ≥ 80% within ideal time', tone: 'is-strong' },
];

function heatCellClass(accuracy: number, total: number): string {
  if (total === 0) return 'is-empty';
  if (accuracy >= 80) return 'is-great';
  if (accuracy >= 60) return 'is-good';
  if (accuracy >= 40) return 'is-mid';
  return 'is-low';
}

const ChapterBucketRow: React.FC<{
  row: ChapterActionRow;
  onJumpToChapter: (chapter: string) => void;
}> = ({ row, onJumpToChapter }) => {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="pr-bucket-row-wrap">
      <div className="pr-bucket-row">
        <div className="pr-bucket-row-main">
          {row.hasSubtopics ? (
            <button
              type="button"
              className="pr-expand-btn"
              aria-expanded={expanded}
              aria-label={expanded ? `Collapse ${row.chapter} subtopics` : `Expand ${row.chapter} subtopics`}
              onClick={() => setExpanded((prev) => !prev)}
            >
              {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </button>
          ) : (
            <span className="pr-expand-spacer" aria-hidden="true" />
          )}
          <div className="pr-bucket-row-info">
            <button
              type="button"
              className="pr-chapter-link"
              onClick={() => onJumpToChapter(row.chapter)}
              title={`Filter Question Review by ${row.chapter}`}
            >
              {row.chapter}
            </button>
            <span className="pr-bucket-row-sub">
              {row.subject} · {row.correct}C / {row.wrong}W / {row.unattempted}U
              {row.unattemptedEasyMod > 0 ? ` · ${row.unattemptedEasyMod} easy/mod skipped` : ''}
            </span>
          </div>
        </div>
        <div className="pr-bucket-row-metrics tabular-nums">
          <span className="pr-bm-score">{row.score} / {row.maxScore}</span>
          <span className="pr-bm-acc">{row.accuracy}%</span>
          <span className="pr-bm-time">{row.avgTimeSec}s avg</span>
        </div>
      </div>

      {row.hasSubtopics && expanded ? (
        <div className="pr-subtopic-list" data-testid={`subtopics-${row.chapter}`}>
          {row.subtopics.map((sub) => (
            <div key={sub.subtopic} className="pr-subtopic-row">
              <span className="pr-subtopic-name">{sub.subtopic}</span>
              <span className="pr-subtopic-meta tabular-nums">
                {sub.correct}C / {sub.wrong}W / {sub.unattempted}U · {sub.score}/{sub.maxScore} · {sub.accuracy}% · {sub.avgTimeSec}s
              </span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
};

export const MatrixTab: React.FC<MatrixTabProps> = ({
  heatmap,
  subjectMatrix,
  chapterBuckets,
  onJumpToChapter,
}) => {
  const nonEmptyBuckets = BUCKET_META.filter((b) => chapterBuckets[b.key].length > 0);

  return (
    <div className="pr-tab-stack" data-testid="report-tab-matrix">
      {/* 3x3 Subject x Difficulty Heatmap (strictly when difficulty metadata exists) */}
      {heatmap.hasAny ? (
        <section className="pr-glass-card" aria-label="Subject by Difficulty Heatmap">
          <div className="pr-card-head">
            <div>
              <h2 className="pr-card-title">Subject &times; Difficulty Heatmap</h2>
              <p className="pr-card-sub">Correct / Total and accuracy at a glance across difficulty tiers.</p>
            </div>
          </div>
          <div className="pr-heatmap-wrap">
            <table className="pr-heatmap-table">
              <thead>
                <tr>
                  <th>Subject</th>
                  {heatmap.tiers.map((tier) => (
                    <th key={tier.tier}>{tier.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {heatmap.rows.map((row) => (
                  <tr key={row.subject}>
                    <td className="pr-hm-subject">{row.subject}</td>
                    {heatmap.tiers.map((tier) => {
                      const cell = row.cells[tier.tier];
                      const cls = heatCellClass(cell.accuracy, cell.total);
                      return (
                        <td key={tier.tier}>
                          <div className={`pr-hm-cell ${cls} tabular-nums`}>
                            {cell.total > 0 ? (
                              <>
                                <strong>{cell.correct} / {cell.total}</strong>
                                <span>{cell.accuracy}% acc · {cell.netMarks > 0 ? `+${cell.netMarks}` : cell.netMarks} m</span>
                              </>
                            ) : (
                              <span className="pr-hm-dash">—</span>
                            )}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {/* Subject & Section Breakdown Matrix (always present) */}
      <section className="pr-glass-card" aria-label="Subject and Section Breakdown">
        <div className="pr-card-head">
          <div>
            <h2 className="pr-card-title">Subject &amp; Section Matrix</h2>
            <p className="pr-card-sub">Score, accuracy, average pace, and overtime count by section.</p>
          </div>
        </div>
        <div className="cbt-table-wrap">
          <table className="cbt-table">
            <thead>
              <tr>
                <th>Subject / Section</th>
                <th className="num">Score</th>
                <th className="num">C / W / U</th>
                <th className="num">Acc%</th>
                <th className="num">Avg Time</th>
                <th className="num">Bonus</th>
              </tr>
            </thead>
            <tbody>
              {subjectMatrix.map((group) => (
                <React.Fragment key={group.subject}>
                  {group.subRows.map((row) => (
                    <tr key={`${group.subject}-${row.sectionLabel}`}>
                      <td style={{ fontWeight: 600 }}>{row.sectionLabel}</td>
                      <td className="num">{row.score} / {row.maxScore}</td>
                      <td className="num">{row.correct} / {row.wrong} / {row.unattempted}</td>
                      <td className="num">{row.accuracy}%</td>
                      <td className="num">{row.avgTimeSec}s</td>
                      <td className="num">{row.dropped}</td>
                    </tr>
                  ))}
                  {group.subRows.length > 1 || group.subRows.length === 0 ? (
                    <tr className="pr-subtotal-row">
                      <td>{group.totalRow.sectionLabel}</td>
                      <td className="num">{group.totalRow.score} / {group.totalRow.maxScore}</td>
                      <td className="num">{group.totalRow.correct} / {group.totalRow.wrong} / {group.totalRow.unattempted}</td>
                      <td className="num">{group.totalRow.accuracy}%</td>
                      <td className="num">{group.totalRow.avgTimeSec}s</td>
                      <td className="num">{group.totalRow.dropped}</td>
                    </tr>
                  ) : null}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 4 Auto-Categorized Chapter Action Buckets (strictly when chapter data exists) */}
      {chapterBuckets.hasChapters && nonEmptyBuckets.length > 0 ? (
        <section className="pr-glass-card" aria-label="Chapter Action Buckets">
          <div className="pr-card-head">
            <div>
              <h2 className="pr-card-title">Chapter Action Buckets</h2>
              <p className="pr-card-sub">
                Auto-grouped from accuracy, pace, and skipped opportunities.
                {chapterBuckets.hasSubtopics ? ' Expand a chapter row to inspect subtopics.' : ''}
              </p>
            </div>
          </div>
          <div className="pr-buckets-grid">
            {nonEmptyBuckets.map((meta) => {
              const rows = chapterBuckets[meta.key];
              return (
                <div key={meta.id} className={`pr-bucket-card ${meta.tone}`} data-testid={`bucket-${meta.id}`}>
                  <div className="pr-bucket-head">
                    <div className="pr-bucket-title-line">
                      <span className="pr-bucket-dot" aria-hidden="true" />
                      <h3 className="pr-bucket-title">{meta.title}</h3>
                      <span className="pr-bucket-count tabular-nums">{rows.length}</span>
                    </div>
                    <span className="pr-bucket-rule">{meta.rule}</span>
                  </div>
                  <div className="pr-bucket-rows">
                    {rows.map((row) => (
                      <ChapterBucketRow
                        key={`${meta.id}-${row.chapter}`}
                        row={row}
                        onJumpToChapter={onJumpToChapter}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}
    </div>
  );
};
