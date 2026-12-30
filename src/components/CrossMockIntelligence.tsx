import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  computeCrossMockIntelligence,
  type CrossMockTestMeta,
  type PercentileTrendPoint,
} from '../lib/cross-mock';
import type { AttemptRecord } from '../lib/db';
import type { MistakeVaultRecord } from '../lib/mistake-vault';

export interface CrossMockIntelligenceProps {
  fullMockAttempts: AttemptRecord[];
  metaByTestId: Record<string, CrossMockTestMeta>;
  mistakeVaultRecords: MistakeVaultRecord[];
}

const TrendChartSvg: React.FC<{ points: PercentileTrendPoint[]; usePercentile: boolean }> = ({
  points,
  usePercentile,
}) => {
  const valid = points.filter((p) => (usePercentile ? p.percentile !== null : true));
  if (valid.length < 2) return null;

  const width = 560;
  const height = 160;
  const padX = 36;
  const padY = 20;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const values = valid.map((p) => (usePercentile ? Number(p.percentile) : p.score));
  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  const span = Math.max(usePercentile ? 1 : 10, rawMax - rawMin);
  const minVal = Math.max(0, rawMin - span * 0.15);
  const maxVal = usePercentile ? Math.min(100, rawMax + span * 0.12) : rawMax + span * 0.12;
  const safeSpan = Math.max(0.5, maxVal - minVal);

  const coords = valid.map((p, idx) => {
    const val = usePercentile ? Number(p.percentile) : p.score;
    const x = padX + (valid.length === 1 ? innerW / 2 : (idx / (valid.length - 1)) * innerW);
    const y = padY + innerH - ((val - minVal) / safeSpan) * innerH;
    return { x, y, val, p };
  });

  const polyline = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const areaPath =
    `M ${coords[0].x.toFixed(1)},${(padY + innerH).toFixed(1)} ` +
    coords.map((c) => `L ${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ') +
    ` L ${coords[coords.length - 1].x.toFixed(1)},${(padY + innerH).toFixed(1)} Z`;

  return (
    <div className="cmi-chart-wrap">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="cmi-chart-svg"
        role="img"
        aria-label={usePercentile ? 'Shift-normalized percentile trend chart' : 'Full mock score trend chart'}
      >
        <defs>
          <linearGradient id="cmiAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.22" />
            <stop offset="100%" stopColor="var(--primary)" stopOpacity="0.01" />
          </linearGradient>
        </defs>
        {[0, 0.5, 1].map((t) => {
          const y = padY + innerH - t * innerH;
          const v = minVal + t * safeSpan;
          return (
            <g key={t}>
              <line x1={padX} y1={y} x2={width - padX} y2={y} className="cmi-grid-line" />
              <text x={padX - 6} y={y + 4} textAnchor="end" className="cmi-axis-lbl">
                {usePercentile ? v.toFixed(1) : Math.round(v)}
              </text>
            </g>
          );
        })}
        <path d={areaPath} fill="url(#cmiAreaGrad)" />
        <polyline points={polyline} fill="none" className="cmi-trend-line" />
        {coords.map(({ x, y, val, p }) => (
          <g key={p.attemptId}>
            <circle cx={x} cy={y} r={4.5} className="cmi-trend-dot">
              <title>
                {`${p.shortLabel}: ${usePercentile ? `${p.formattedPercentile}%ile` : `${p.score}/${p.maxScore}`} · ${p.accuracy}% acc`}
              </title>
            </circle>
            <text x={x} y={y - 9} textAnchor="middle" className="cmi-pt-val">
              {usePercentile ? Number(val).toFixed(2) : Math.round(val)}
            </text>
            <text x={x} y={height - 4} textAnchor="middle" className="cmi-axis-lbl">
              {p.shortLabel}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
};

export const CrossMockIntelligence: React.FC<CrossMockIntelligenceProps> = ({
  fullMockAttempts,
  metaByTestId,
  mistakeVaultRecords,
}) => {
  const [expanded, setExpanded] = useState(true);

  const report = useMemo(
    () => computeCrossMockIntelligence(fullMockAttempts, metaByTestId, mistakeVaultRecords),
    [fullMockAttempts, metaByTestId, mistakeVaultRecords],
  );

  // Strictly hidden until >= 2 Full-Mock attempts exist
  if (report.mockCount < 2) return null;

  const latest = report.trendPoints[report.trendPoints.length - 1];
  const first = report.trendPoints[0];
  const scoreDelta = latest.score - first.score;
  const pctDelta =
    latest.percentile !== null && first.percentile !== null
      ? Number((latest.percentile - first.percentile).toFixed(2))
      : null;

  return (
    <section className="cmi-panel" data-testid="cross-mock-intelligence">
      <button
        type="button"
        className="cmi-header-btn"
        aria-expanded={expanded}
        onClick={() => setExpanded((prev) => !prev)}
      >
        <div className="cmi-header-left">
          <span className="cmi-kicker">Cross-Mock Intelligence</span>
          <h2 className="cmi-title">{`${report.mockCount} Full Mocks Analyzed`}</h2>
        </div>
        <div className="cmi-header-right">
          {report.hasShiftPercentiles && pctDelta !== null ? (
            <span className={`cmi-delta-summary tabular-nums${pctDelta >= 0 ? ' is-good' : ' is-bad'}`}>
              {`${pctDelta >= 0 ? '+' : ''}${pctDelta.toFixed(2)} %ile`}
            </span>
          ) : (
            <span className={`cmi-delta-summary tabular-nums${scoreDelta >= 0 ? ' is-good' : ' is-bad'}`}>
              {`${scoreDelta >= 0 ? '+' : ''}${scoreDelta} marks`}
            </span>
          )}
          {expanded ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
        </div>
      </button>

      {expanded ? (
        <div className="cmi-body">
          <div className="cmi-grid">
            {/* 1. Shift-Normalized Percentile Trend */}
            <div className="cmi-card cmi-card-wide">
              <div className="cmi-card-head">
                <h3>
                  {report.hasShiftPercentiles
                    ? 'Shift-Normalized Percentile Trend (2026)'
                    : 'Full-Mock Score Trend'}
                </h3>
                <span className="cmi-card-sub">
                  {report.hasShiftPercentiles
                    ? 'Apples-to-apples across shifts'
                    : 'Shift percentiles plot automatically when shiftMeta curves are attached'}
                </span>
              </div>
              <TrendChartSvg points={report.trendPoints} usePercentile={report.hasShiftPercentiles} />
            </div>

            {/* 2. Best Subject-Order Finder (unlocks at >= 3 mocks) */}
            {report.mockCount >= 3 ? (
              <div className="cmi-card" data-testid="cmi-subject-order-card">
                <div className="cmi-card-head">
                  <h3>Best Subject-Order Finder</h3>
                  <span className="cmi-card-sub">Average score by attempt sequence</span>
                </div>
                {report.subjectOrders.length === 0 ? (
                  <p className="field-hint">
                    Complete more mocks with live timing telemetry to compare starting subject orders.
                  </p>
                ) : (
                  <div className="cmi-order-list">
                    {report.subjectOrders.map((ord, idx) => (
                      <div key={ord.sequence} className={`cmi-order-row${idx === 0 ? ' is-best' : ''}`}>
                        <div>
                          <div className="cmi-order-seq">{ord.sequence}</div>
                          <div className="cmi-order-meta tabular-nums">
                            {`${ord.attempts} mock${ord.attempts === 1 ? '' : 's'} · ${ord.avgAccuracy}% avg acc`}
                          </div>
                        </div>
                        <div className="cmi-order-score tabular-nums">
                          <strong>{ord.avgScore}</strong>
                          <span>avg</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : null}

            {/* 3. Recurring Bleeder Radar */}
            <div className="cmi-card" data-testid="cmi-bleeder-radar">
              <div className="cmi-card-head">
                <h3>Recurring Bleeder Radar</h3>
                <span className="cmi-card-sub">3+ losses across your last 3 mocks</span>
              </div>
              {report.recurringBleeders.length === 0 ? (
                <p className="field-hint">
                  No chapter, subtopic, or mistake tag has caused 3+ repeat losses across your last 3 mocks.
                </p>
              ) : (
                <div className="cmi-bleeder-list">
                  {report.recurringBleeders.slice(0, 6).map((item) => (
                    <div key={item.key} className="cmi-bleeder-row">
                      <AlertTriangle size={14} className="cmi-warn-icon" aria-hidden="true" />
                      <div className="cmi-bleeder-info">
                        <strong>{item.label}</strong>
                        <span>{item.kind === 'tag' ? 'Mistake Tag' : item.kind === 'subtopic' ? 'Subtopic' : 'Chapter'}</span>
                      </div>
                      <span className="cmi-bleeder-loss tabular-nums">
                        {`${item.losses}× in ${item.mockCount}m`}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 4. Hour-3 Stamina & Negative-Mark Trend */}
            <div className="cmi-card cmi-card-wide">
              <div className="cmi-card-head">
                <h3>Hour-3 Stamina &amp; Negative-Mark Trend</h3>
                <div className="cmi-trend-chips">
                  {report.hour3Delta !== null ? (
                    <span className={`cmi-metric-note tabular-nums${report.hour3Delta >= 0 ? ' is-good' : ' is-bad'}`}>
                      {report.hour3Delta >= 0 ? <TrendingUp size={13} aria-hidden="true" /> : <TrendingDown size={13} aria-hidden="true" />}
                      {`Hour-3 Acc ${report.hour3Delta >= 0 ? '+' : ''}${report.hour3Delta}%`}
                    </span>
                  ) : null}
                  {report.negativeMarksDelta !== null ? (
                    <span className={`cmi-metric-note tabular-nums${report.negativeMarksDelta <= 0 ? ' is-good' : ' is-bad'}`}>
                      {report.negativeMarksDelta <= 0 ? <TrendingDown size={13} aria-hidden="true" /> : <TrendingUp size={13} aria-hidden="true" />}
                      {`Negatives ${report.negativeMarksDelta > 0 ? '+' : ''}${report.negativeMarksDelta}`}
                    </span>
                  ) : null}
                </div>
              </div>
              <div className="cmi-table-wrap">
                <table className="cmi-table tabular-nums">
                  <thead>
                    <tr>
                      <th>Mock</th>
                      <th>Score</th>
                      <th>2026 %ile</th>
                      <th>Accuracy</th>
                      <th>Hour-3 Acc</th>
                      <th>Neg. Marks</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.trendPoints.slice(-6).map((p) => (
                      <tr key={p.attemptId}>
                        <td className="cmi-td-mock" title={p.title}>{p.shortLabel}</td>
                        <td>{`${p.score} / ${p.maxScore}`}</td>
                        <td>{p.formattedPercentile ? `${p.formattedPercentile}%` : '—'}</td>
                        <td>{`${p.accuracy}%`}</td>
                        <td>{p.hour3Accuracy !== null ? `${p.hour3Accuracy}%` : '—'}</td>
                        <td className={p.negativeMarks > 0 ? 'cmi-neg-bad' : ''}>
                          {p.negativeMarks > 0 ? `-${p.negativeMarks}` : '0'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
};
