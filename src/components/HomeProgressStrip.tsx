import React from 'react';
import { ArrowRight, BarChart3 } from 'lucide-react';
import { formatTrackerDuration, type ProgressTrackerReport } from '../lib/progressTracker';

export interface HomeProgressStripProps {
  report: ProgressTrackerReport;
  onOpenReport: () => void;
}

export const HomeProgressStrip: React.FC<HomeProgressStripProps> = ({
  report,
  onOpenReport,
}) => {
  const days = report.last7Days || [];
  const maxDaySolved = Math.max(1, ...days.map((d) => d.solved));
  const activeDaysInWeek = days.filter((d) => d.solved > 0).length;

  return (
    <section
      className="hps-strip"
      aria-label="Student progress summary"
      data-testid="home-progress-strip"
    >
      <div className="hps-metrics">
        <div className="hps-metric hps-metric-today">
          <div className="hps-icon-badge" aria-hidden="true">
            <BarChart3 size={15} strokeWidth={2.2} />
          </div>
          <div className="hps-metric-copy">
            <div className="hps-label-row">
              <span className="hps-kicker">Today</span>
              <span className="hps-primary-val tabular-nums" data-testid="hps-today-solved">
                {`${report.todaySolved} solved`}
              </span>
            </div>
            <div className="hps-sub-line tabular-nums">
              {report.todaySolved > 0 ? (
                <>
                  <span className="hps-sub-good">{`${report.todayCorrect} correct`}</span>
                  <span className="hps-dot" aria-hidden="true">·</span>
                  <span className="hps-sub-bad">{`${report.todayWrong} wrong`}</span>
                  {report.todayTimeSec > 0 ? (
                    <>
                      <span className="hps-dot" aria-hidden="true">·</span>
                      <span>{formatTrackerDuration(report.todayTimeSec)}</span>
                    </>
                  ) : null}
                </>
              ) : (
                <span>No questions solved yet today</span>
              )}
            </div>
          </div>
        </div>

        <span className="hps-divider" aria-hidden="true" />

        <div className="hps-metric">
          <div className="hps-metric-copy">
            <div className="hps-label-row">
              <span className="hps-kicker">Total Solved</span>
              <span className="hps-primary-val tabular-nums" data-testid="hps-total-solved">
                {`${report.totalSolved} questions`}
              </span>
            </div>
            <div className="hps-sub-line tabular-nums">
              {report.totalSolved > 0 ? (
                <>
                  <span>{`${report.overallAccuracy}% accuracy`}</span>
                  <span className="hps-dot" aria-hidden="true">·</span>
                  <span>{`${report.totalAttempts} ${report.totalAttempts === 1 ? 'attempt' : 'attempts'}`}</span>
                </>
              ) : (
                <span>Solve any test to build your log</span>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="hps-right">
        <div
          className="hps-mini-chart"
          role="img"
          aria-label={`Last 7 days activity: ${activeDaysInWeek} active days`}
        >
          <div className="hps-bars">
            {days.map((d) => {
              const isToday = d.date === report.todayKey;
              const pct = d.solved > 0 ? Math.max(20, Math.round((d.solved / maxDaySolved) * 100)) : 12;
              const tooltip = `${d.label} (${d.shortDay}): ${d.solved} solved (${d.correct} correct · ${d.wrong} wrong)`;
              return (
                <div
                  key={d.date}
                  className={`hps-bar-col${isToday ? ' is-today' : ''}`}
                  title={tooltip}
                >
                  <span
                    className={`hps-bar-fill${d.solved > 0 ? ' is-active' : ''}`}
                    style={{ height: `${pct}%` }}
                  />
                </div>
              );
            })}
          </div>
          <span className="hps-bars-caption tabular-nums">{`7d · ${activeDaysInWeek}/7 active`}</span>
        </div>

        <button
          type="button"
          className="hps-report-btn"
          onClick={onOpenReport}
          data-testid="home-progress-report-btn"
        >
          <span>Detailed Report</span>
          <ArrowRight size={14} strokeWidth={2.2} aria-hidden="true" />
        </button>
      </div>
    </section>
  );
};
