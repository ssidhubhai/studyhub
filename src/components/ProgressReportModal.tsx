import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Clock,
  X,
} from 'lucide-react';
import type { AttemptRecord } from '../lib/db';
import {
  computeProgressRangeSummary,
  formatTrackerDuration,
  type ProgressDailyBucket,
  type ProgressManifestMeta,
  type ProgressRangeId,
} from '../lib/progressTracker';

export interface ProgressReportModalProps {
  open: boolean;
  attempts: Record<string, AttemptRecord[]> | AttemptRecord[];
  manifestItems: ProgressManifestMeta[];
  onClose: () => void;
  initialRange?: ProgressRangeId;
}

const RANGE_OPTIONS: Array<{ id: ProgressRangeId; label: string }> = [
  { id: 'today', label: 'Today' },
  { id: '7d', label: 'Last 7 Days' },
  { id: '30d', label: 'Last 30 Days' },
  { id: 'all', label: 'All Time' },
];

function getAccuracyTone(accuracy: number, solved: number): 'good' | 'mid' | 'low' | 'empty' {
  if (solved <= 0) return 'empty';
  if (accuracy >= 75) return 'good';
  if (accuracy >= 50) return 'mid';
  return 'low';
}

interface DailyBarChartProps {
  series: ProgressDailyBucket[];
  range: ProgressRangeId;
}

const DailyStackedBarChart: React.FC<DailyBarChartProps> = ({ series, range }) => {
  const [hovered, setHovered] = useState<ProgressDailyBucket | null>(null);

  const hasAnySolved = series.some((d) => d.solved > 0);
  const maxVal = Math.max(1, ...series.map((d) => d.solved));
  const niceMax =
    maxVal <= 5 ? 5 : maxVal <= 10 ? 10 : Math.ceil(maxVal / 5) * 5;

  const width = 760;
  const height = 188;
  const padLeft = 38;
  const padRight = 14;
  const padTop = 14;
  const padBottom = 30;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;
  const count = Math.max(1, series.length);
  const slotW = innerW / count;
  const barW = Math.max(6, Math.min(range === 'today' ? 84 : 34, slotW * 0.62));

  const yTicks = [0, Math.round(niceMax / 2), niceMax];
  const labelStride = count <= 10 ? 1 : count <= 16 ? 2 : 5;

  return (
    <div className="prm-chart-wrap" onMouseLeave={() => setHovered(null)}>
      <div className="prm-chart-header">
        <div>
          <h3 className="prm-section-title">Daily Questions Solved</h3>
          <p className="prm-section-sub">Correct vs. Incorrect breakdown by calendar day</p>
        </div>
        <div className="prm-chart-legend">
          <span className="prm-legend-item">
            <span className="prm-legend-dot is-correct" />
            Correct
          </span>
          <span className="prm-legend-item">
            <span className="prm-legend-dot is-wrong" />
            Incorrect
          </span>
        </div>
      </div>

      {!hasAnySolved ? (
        <div className="prm-empty-chart">
          <BarChart3 size={22} aria-hidden="true" />
          <p>No solved questions in this date range yet.</p>
        </div>
      ) : (
        <div className="prm-svg-shell">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="prm-chart-svg"
            role="img"
            aria-label="Daily solved questions stacked bar chart"
          >
            {yTicks.map((tick) => {
              const y = padTop + innerH - (tick / niceMax) * innerH;
              return (
                <g key={tick}>
                  <line
                    x1={padLeft}
                    y1={y}
                    x2={width - padRight}
                    y2={y}
                    className="prm-grid-line"
                  />
                  <text
                    x={padLeft - 8}
                    y={y + 4}
                    textAnchor="end"
                    className="prm-axis-text tabular-nums"
                  >
                    {tick}
                  </text>
                </g>
              );
            })}

            {series.map((d, idx) => {
              const cx = padLeft + idx * slotW + slotW / 2;
              const x = cx - barW / 2;
              const totalH = (d.solved / niceMax) * innerH;
              const correctH = d.solved > 0 ? (d.correct / d.solved) * totalH : 0;
              const wrongH = d.solved > 0 ? totalH - correctH : 0;
              const correctY = padTop + innerH - correctH;
              const wrongY = correctY - wrongH;
              const showLabel =
                idx === 0 || idx === series.length - 1 || idx % labelStride === 0;
              const isHovered = hovered?.date === d.date;

              return (
                <g
                  key={d.date}
                  className="prm-bar-group"
                  onMouseEnter={() => setHovered(d)}
                  onFocus={() => setHovered(d)}
                  tabIndex={0}
                  aria-label={`${d.label}: ${d.solved} solved, ${d.correct} correct, ${d.wrong} wrong`}
                >
                  <rect
                    x={padLeft + idx * slotW}
                    y={padTop}
                    width={slotW}
                    height={innerH}
                    className={`prm-bar-hit${isHovered ? ' is-hovered' : ''}`}
                    rx={4}
                  />
                  {d.solved > 0 ? (
                    <>
                      {d.correct > 0 ? (
                        <rect
                          x={x}
                          y={correctY}
                          width={barW}
                          height={Math.max(1, correctH)}
                          className="prm-bar-correct"
                          rx={d.wrong > 0 ? 0 : 4}
                        />
                      ) : null}
                      {d.wrong > 0 ? (
                        <rect
                          x={x}
                          y={wrongY}
                          width={barW}
                          height={Math.max(1, wrongH)}
                          className="prm-bar-wrong"
                          rx={4}
                        />
                      ) : null}
                    </>
                  ) : (
                    <rect
                      x={x}
                      y={padTop + innerH - 2}
                      width={barW}
                      height={2}
                      className="prm-bar-zero"
                      rx={1}
                    />
                  )}
                  {showLabel ? (
                    <text
                      x={cx}
                      y={height - 10}
                      textAnchor="middle"
                      className="prm-axis-text"
                    >
                      {range === '7d' || range === 'today' ? d.shortDay || d.label : d.label}
                    </text>
                  ) : null}
                </g>
              );
            })}
          </svg>

          {hovered ? (
            <div className="prm-tooltip" role="status">
              <div className="prm-tooltip-date">{`${hovered.label} (${hovered.shortDay})`}</div>
              <div className="prm-tooltip-grid tabular-nums">
                <span>Solved</span>
                <strong>{hovered.solved}</strong>
                <span className="is-good">Correct</span>
                <strong className="is-good">{hovered.correct}</strong>
                <span className="is-bad">Incorrect</span>
                <strong className="is-bad">{hovered.wrong}</strong>
                <span>Accuracy</span>
                <strong>{hovered.solved > 0 ? `${hovered.accuracy}%` : '—'}</strong>
                <span>Time</span>
                <strong>{formatTrackerDuration(hovered.timeSec)}</strong>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
};

export const ProgressReportModal: React.FC<ProgressReportModalProps> = ({
  open,
  attempts,
  manifestItems,
  onClose,
  initialRange = '7d',
}) => {
  const [range, setRange] = useState<ProgressRangeId>(initialRange);
  const [logExpanded, setLogExpanded] = useState(true);

  useEffect(() => {
    if (open) {
      setRange(initialRange);
    }
  }, [open, initialRange]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const summary = useMemo(
    () => computeProgressRangeSummary(attempts, manifestItems, range),
    [attempts, manifestItems, range],
  );

  if (!open) return null;

  const accTone = getAccuracyTone(summary.accuracy, summary.solved);

  return (
    <div
      className="prm-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="prm-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="prm-dialog-title"
        data-testid="progress-report-modal"
      >
        <header className="prm-header">
          <div className="prm-title-block">
            <div className="prm-kicker">Student Progress Tracker</div>
            <h2 id="prm-dialog-title" className="prm-title">
              Detailed Progress Report
            </h2>
            <p className="prm-subtitle tabular-nums">
              {`${summary.attemptsCount} ${summary.attemptsCount === 1 ? 'attempt' : 'attempts'} · ${summary.uniqueSolved} unique solved · ${formatTrackerDuration(summary.timeSec)} total time`}
            </p>
          </div>
          <button
            type="button"
            className="prm-close-btn"
            onClick={onClose}
            aria-label="Close progress report"
            data-testid="prm-close-btn"
          >
            <X size={18} strokeWidth={2.2} />
          </button>
        </header>

        <div className="prm-range-row" role="tablist" aria-label="Date range filter">
          {RANGE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              role="tab"
              aria-selected={range === opt.id}
              className={`prm-range-pill${range === opt.id ? ' is-active' : ''}`}
              onClick={() => setRange(opt.id)}
              data-testid={`prm-range-${opt.id}`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="prm-scroll-body">
          {/* Top 5 KPI Cards */}
          <div className="prm-kpi-grid" role="region" aria-label="Summary metrics">
            <div className="prm-kpi-card">
              <span className="prm-kpi-label">Questions Solved</span>
              <span className="prm-kpi-val tabular-nums" data-testid="prm-kpi-solved">
                {summary.solved}
              </span>
              <span className="prm-kpi-foot tabular-nums">{`${summary.encountered} encountered`}</span>
            </div>
            <div className="prm-kpi-card is-good">
              <span className="prm-kpi-label">Correct</span>
              <span className="prm-kpi-val tabular-nums" data-testid="prm-kpi-correct">
                {summary.correct}
              </span>
              <span className="prm-kpi-foot">Scored positive</span>
            </div>
            <div className="prm-kpi-card is-bad">
              <span className="prm-kpi-label">Incorrect</span>
              <span className="prm-kpi-val tabular-nums" data-testid="prm-kpi-wrong">
                {summary.wrong}
              </span>
              <span className="prm-kpi-foot">Needs review</span>
            </div>
            <div className="prm-kpi-card is-muted">
              <span className="prm-kpi-label">Unattempted</span>
              <span className="prm-kpi-val tabular-nums" data-testid="prm-kpi-unattempted">
                {summary.unattempted}
              </span>
              <span className="prm-kpi-foot">Skipped / left</span>
            </div>
            <div className={`prm-kpi-card is-acc-${accTone}`}>
              <span className="prm-kpi-label">Accuracy %</span>
              <span className="prm-kpi-val tabular-nums" data-testid="prm-kpi-accuracy">
                {summary.solved > 0 ? `${summary.accuracy}%` : '—'}
              </span>
              <span className="prm-kpi-foot">Correct ÷ Solved</span>
            </div>
          </div>

          {/* Daily Solved Chart */}
          <section className="prm-card">
            <DailyStackedBarChart series={summary.dailySeries} range={range} />
          </section>

          {/* Subject-Wise Detailed Table */}
          <section className="prm-card">
            <div className="prm-section-head">
              <div>
                <h3 className="prm-section-title">Subject-Wise Breakdown</h3>
                <p className="prm-section-sub">
                  Full Mocks are split per question into Physics, Chemistry &amp; Mathematics
                </p>
              </div>
            </div>

            {summary.subjectRows.length === 0 ? (
              <p className="prm-empty-text">No subject activity recorded in this period.</p>
            ) : (
              <div className="prm-table-scroll">
                <table className="prm-table" data-testid="prm-subject-table">
                  <thead>
                    <tr>
                      <th>Subject</th>
                      <th className="is-num">Solved</th>
                      <th className="is-num">Correct</th>
                      <th className="is-num">Incorrect</th>
                      <th className="is-num">Unattempted</th>
                      <th>Accuracy</th>
                      <th className="is-num">Avg Time/Q</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.subjectRows.map((row) => {
                      const tone = getAccuracyTone(row.accuracy, row.solved);
                      return (
                        <tr
                          key={row.key}
                          className={`${row.isSubRow ? 'is-sub-row' : ''}${row.isPastFallback ? ' is-past-row' : ''}`}
                          data-testid={`prm-subject-row-${row.key.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
                        >
                          <td className="prm-subject-cell">
                            <div className="prm-subject-flex">
                              <span className={row.isSubRow ? 'prm-sub-indent' : ''}>
                                {row.isSubRow ? `↳ ${row.subject}` : row.subject}
                              </span>
                              {row.isPastFallback ? (
                                <span
                                  className="prm-past-badge"
                                  title="Older Full Mock attempt saved before per-question subject tagging"
                                >
                                  Legacy totals
                                </span>
                              ) : null}
                            </div>
                          </td>
                          <td className="is-num tabular-nums prm-strong">{row.solved}</td>
                          <td className="is-num tabular-nums prm-good">{row.correct}</td>
                          <td className="is-num tabular-nums prm-bad">{row.wrong}</td>
                          <td className="is-num tabular-nums prm-muted">{row.unattempted}</td>
                          <td className="prm-acc-cell">
                            <div className="prm-acc-inline">
                              <div className="prm-acc-track">
                                <div
                                  className={`prm-acc-fill is-${tone}`}
                                  style={{ width: `${row.solved > 0 ? Math.min(100, row.accuracy) : 0}%` }}
                                />
                              </div>
                              <span className="tabular-nums prm-acc-num">
                                {row.solved > 0 ? `${row.accuracy}%` : '—'}
                              </span>
                            </div>
                          </td>
                          <td className="is-num tabular-nums prm-muted">
                            {row.avgTimePerQSec > 0 ? `${Math.round(row.avgTimePerQSec)}s` : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Collapsible Recent Daily Log */}
          <section className="prm-card">
            <button
              type="button"
              className="prm-collapse-btn"
              aria-expanded={logExpanded}
              onClick={() => setLogExpanded((p) => !p)}
              data-testid="prm-daily-log-toggle"
            >
              <span className="prm-collapse-title">
                <CalendarDays size={16} aria-hidden="true" />
                <span>Recent Daily Log</span>
                <span className="prm-count-tag tabular-nums">
                  {`${summary.activeDays.length} active ${summary.activeDays.length === 1 ? 'day' : 'days'}`}
                </span>
              </span>
              {logExpanded ? (
                <ChevronDown size={17} aria-hidden="true" />
              ) : (
                <ChevronRight size={17} aria-hidden="true" />
              )}
            </button>

            {logExpanded ? (
              summary.activeDays.length === 0 ? (
                <p className="prm-empty-text" style={{ marginTop: 10 }}>
                  No active days logged in this period.
                </p>
              ) : (
                <div className="prm-table-scroll" style={{ marginTop: 12 }}>
                  <table className="prm-table" data-testid="prm-daily-log-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th className="is-num">Solved</th>
                        <th className="is-num">Correct</th>
                        <th className="is-num">Incorrect</th>
                        <th className="is-num">Unattempted</th>
                        <th className="is-num">Accuracy</th>
                        <th className="is-num">
                          <span className="prm-th-icon">
                            <Clock size={12} aria-hidden="true" />
                            Time
                          </span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {summary.activeDays.map((day) => (
                        <tr key={day.date}>
                          <td className="prm-date-cell">
                            <strong>{day.label}</strong>
                            <span className="prm-date-sub">{`${day.shortDay} · ${day.testsCount} ${day.testsCount === 1 ? 'test' : 'tests'}`}</span>
                          </td>
                          <td className="is-num tabular-nums prm-strong">{day.solved}</td>
                          <td className="is-num tabular-nums prm-good">{day.correct}</td>
                          <td className="is-num tabular-nums prm-bad">{day.wrong}</td>
                          <td className="is-num tabular-nums prm-muted">{day.unattempted}</td>
                          <td className="is-num tabular-nums">
                            {day.solved > 0 ? `${day.accuracy}%` : '—'}
                          </td>
                          <td className="is-num tabular-nums prm-muted">
                            {formatTrackerDuration(day.timeSec)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : null}
          </section>
        </div>
      </div>
    </div>
  );
};
