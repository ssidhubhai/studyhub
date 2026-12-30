import React from 'react';
import { ArrowUpRight, RotateCcw, Save, SlidersHorizontal } from 'lucide-react';
import type {
  PrescriptionMove,
  ShiftCalibratedScoreboard,
  WhatIfSimulationResult,
  WhatIfToggles,
} from '../../lib/analytics-helpers';

export interface VerdictTabProps {
  prescription: PrescriptionMove[];
  scoreboard: ShiftCalibratedScoreboard | null;
  whatIfToggles: WhatIfToggles;
  onChangeWhatIf: (next: WhatIfToggles) => void;
  whatIfResult: WhatIfSimulationResult;
  onJumpToReviewFilter: (filterId: string) => void;
  isVirtual: boolean;
  notesValue: string;
  onNotesChange: (next: string) => void;
  onSaveNotes: () => void;
}

function formatNumber(n: number): string {
  return Math.round(n).toLocaleString('en-IN');
}

export const VerdictTab: React.FC<VerdictTabProps> = ({
  prescription,
  scoreboard,
  whatIfToggles,
  onChangeWhatIf,
  whatIfResult,
  onJumpToReviewFilter,
  isVirtual,
  notesValue,
  onNotesChange,
  onSaveNotes,
}) => {
  const hasAnyWhatIfEligibility =
    whatIfResult.sillyEligibleCount > 0 ||
    whatIfResult.wildGuessEligibleCount > 0 ||
    whatIfResult.unattemptedEasyEligibleCount > 0;

  return (
    <div className="pr-tab-stack" data-testid="report-tab-verdict">
      {/* 30-Second Post-Mock Prescription (Top 3 Moves Only) */}
      {prescription.length > 0 ? (
        <section className="pr-glass-card" aria-label="30-Second Post-Mock Prescription">
          <div className="pr-card-head">
            <div>
              <h2 className="pr-card-title">30-Second Post-Mock Prescription</h2>
              <p className="pr-card-sub">Top 3 highest-leverage moves from this attempt.</p>
            </div>
          </div>
          <div className="pr-prescription-grid">
            {prescription.slice(0, 3).map((move) => (
              <div key={move.id} className="pr-move-card">
                <div className="pr-move-top">
                  <span className="pr-move-kicker">{move.label}</span>
                  <span className="pr-move-badge tabular-nums">{move.metricBadge}</span>
                </div>
                <div className="pr-move-headline">{move.headline}</div>
                <p className="pr-move-detail">{move.detail}</p>
                {move.actionFilter ? (
                  <button
                    type="button"
                    className="pr-move-link"
                    onClick={() => onJumpToReviewFilter(move.actionFilter || 'all')}
                  >
                    <span>Review these questions</span>
                    <ArrowUpRight size={13} aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* 2026 Shift Scoreboard & Cutoffs (Strictly conditional on shiftMeta / percentileCurve) */}
      {scoreboard ? (
        <section className="pr-glass-card" aria-label="2026 Shift Scoreboard and Cutoffs">
          <div className="pr-card-head">
            <div>
              <h2 className="pr-card-title">2026 Shift Scoreboard &amp; Cutoffs</h2>
              <p className="pr-card-sub">
                {[scoreboard.date, scoreboard.shift, scoreboard.difficultyTag].filter(Boolean).join(' · ') || 'Calibrated Shift Curve'} · Candidate base{' '}
                <span className="tabular-nums">{scoreboard.formattedCandidates}</span>
              </p>
            </div>
            {scoreboard.milestone && !scoreboard.milestone.alreadyAtTop ? (
              <div className="pr-milestone-chip tabular-nums">
                Next: <strong>{scoreboard.milestone.targetPercentile}%ile</strong> in{' '}
                <strong>+{scoreboard.milestone.marksNeeded} marks</strong> (~
                {scoreboard.milestone.mcqsEquivalent} Qs)
              </div>
            ) : null}
          </div>

          <div className="pr-scoreboard-hero">
            <div className="pr-sb-stat">
              <span className="pr-sb-label">Shift Percentile</span>
              <span className="pr-sb-val tabular-nums">{scoreboard.formattedPercentile}</span>
            </div>
            <div className="pr-sb-stat">
              <span className="pr-sb-label">Estimated CRL</span>
              <span className="pr-sb-val tabular-nums">{scoreboard.formattedRank}</span>
            </div>
            <div className="pr-sb-stat">
              <span className="pr-sb-label">Score Band</span>
              <span className="pr-sb-val pr-sb-val-sm tabular-nums">
                {scoreboard.minCurveScore}–{scoreboard.maxCurveScore} marks
              </span>
            </div>
          </div>

          {Array.isArray(scoreboard.cutoffStatuses) && scoreboard.cutoffStatuses.length > 0 ? (
            <div className="pr-cutoffs-row" role="list" aria-label="Category JEE Advanced qualifying cutoffs">
              {scoreboard.cutoffStatuses.map((cat) => (
                <div
                  key={cat.category}
                  role="listitem"
                  className={`pr-cutoff-cell${cat.passed ? ' is-qualified' : ''}`}
                >
                  <div className="pr-cutoff-top">
                    <span className="pr-cutoff-name">{cat.label}</span>
                    <span className={`pr-cutoff-status${cat.passed ? ' is-pass' : ' is-miss'}`}>
                      {cat.passed ? 'Qualified' : `${cat.gapPercentile.toFixed(2)} short`}
                    </span>
                  </div>
                  <div className="pr-cutoff-val tabular-nums">{cat.cutoffPercentile.toFixed(2)} %ile</div>
                </div>
              ))}
            </div>
          ) : null}
        </section>
      ) : null}

      {/* Interactive "What-If" Recovery Simulator */}
      {hasAnyWhatIfEligibility ? (
        <section className="pr-glass-card" aria-label="What-If Recovery Simulator">
          <div className="pr-card-head">
            <div className="pr-title-with-icon">
              <SlidersHorizontal size={16} aria-hidden="true" />
              <div>
                <h2 className="pr-card-title">Interactive &ldquo;What-If&rdquo; Recovery Simulator</h2>
                <p className="pr-card-sub">
                  Toggle realistic fixes to see how your score
                  {scoreboard ? ', shift percentile, and CRL rank' : ''} respond live.
                </p>
              </div>
            </div>
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={() =>
                onChangeWhatIf({
                  fixSillyPct: 0,
                  dropWildGuesses: false,
                  captureUnattemptedEasyPct: 0,
                })
              }
            >
              <RotateCcw size={13} aria-hidden="true" />
              <span>Reset</span>
            </button>
          </div>

          <div className="pr-whatif-grid">
            <div className="pr-whatif-controls">
              {/* Control 1: Zero Silly / Misread Errors */}
              <div className="pr-whatif-control">
                <div className="pr-whatif-control-head">
                  <label htmlFor="whatif-silly-slider" className="pr-whatif-label">
                    Zero Silly / Misread Errors
                  </label>
                  <span className="pr-whatif-readout tabular-nums">
                    {whatIfToggles.fixSillyPct}% · +{whatIfResult.sillyRecoveredMarks} m
                  </span>
                </div>
                <input
                  id="whatif-silly-slider"
                  type="range"
                  min={0}
                  max={100}
                  step={10}
                  className="pr-slider"
                  value={whatIfToggles.fixSillyPct}
                  disabled={whatIfResult.sillyEligibleCount === 0}
                  onChange={(e) =>
                    onChangeWhatIf({ ...whatIfToggles, fixSillyPct: Number(e.target.value) })
                  }
                  data-testid="whatif-silly-slider"
                />
                <div className="pr-whatif-hint">
                  {whatIfResult.sillyEligibleCount > 0
                    ? `${whatIfResult.sillyEligibleCount} wrong Q${whatIfResult.sillyEligibleCount === 1 ? '' : 's'} tagged as execution/silly slips`
                    : 'No execution/silly slips detected'}
                </div>
              </div>

              {/* Control 2: Drop Wild Guesses (< 25s wrong) */}
              <div className="pr-whatif-control">
                <div className="pr-whatif-control-head">
                  <span className="pr-whatif-label">Drop Wild Guesses (&lt; 25s wrong)</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={whatIfToggles.dropWildGuesses}
                    disabled={whatIfResult.wildGuessEligibleCount === 0}
                    className={`pr-switch${whatIfToggles.dropWildGuesses ? ' is-on' : ''}`}
                    onClick={() =>
                      onChangeWhatIf({
                        ...whatIfToggles,
                        dropWildGuesses: !whatIfToggles.dropWildGuesses,
                      })
                    }
                    data-testid="whatif-wildguess-toggle"
                  >
                    <span className="pr-switch-knob" />
                  </button>
                </div>
                <div className="pr-whatif-hint">
                  {whatIfResult.wildGuessEligibleCount > 0
                    ? whatIfToggles.dropWildGuesses
                      ? `Skipping ${whatIfResult.wildGuessEligibleCount} quick wrong Q${whatIfResult.wildGuessEligibleCount === 1 ? '' : 's'} · +${whatIfResult.wildGuessRecoveredMarks} marks saved`
                      : `${whatIfResult.wildGuessEligibleCount} quick wrong Q${whatIfResult.wildGuessEligibleCount === 1 ? '' : 's'} · toggle on to reclaim negative marks`
                    : 'Zero sub-25s wild guesses in this attempt'}
                </div>
              </div>

              {/* Control 3: Capture All Unattempted Easy Qs */}
              <div className="pr-whatif-control">
                <div className="pr-whatif-control-head">
                  <label htmlFor="whatif-easy-slider" className="pr-whatif-label">
                    Capture All Unattempted Easy Qs
                  </label>
                  <span className="pr-whatif-readout tabular-nums">
                    {whatIfToggles.captureUnattemptedEasyPct}% · +
                    {whatIfResult.unattemptedEasyRecoveredMarks} m
                  </span>
                </div>
                <input
                  id="whatif-easy-slider"
                  type="range"
                  min={0}
                  max={100}
                  step={10}
                  className="pr-slider"
                  value={whatIfToggles.captureUnattemptedEasyPct}
                  disabled={whatIfResult.unattemptedEasyEligibleCount === 0}
                  onChange={(e) =>
                    onChangeWhatIf({
                      ...whatIfToggles,
                      captureUnattemptedEasyPct: Number(e.target.value),
                    })
                  }
                  data-testid="whatif-easy-slider"
                />
                <div className="pr-whatif-hint">
                  {whatIfResult.unattemptedEasyEligibleCount > 0
                    ? `${whatIfResult.unattemptedEasyEligibleCount} unattempted Easy Q${whatIfResult.unattemptedEasyEligibleCount === 1 ? '' : 's'} left on the table`
                    : 'No unattempted Easy Qs left behind'}
                </div>
              </div>
            </div>

            <div className="pr-whatif-output" data-testid="whatif-output">
              <div className="pr-whatif-out-kicker">Projected Outcome</div>
              <div className="pr-whatif-score tabular-nums">
                <span className="pr-whatif-score-big">{whatIfResult.projectedScore}</span>
                <span className="pr-whatif-score-max"> / {whatIfResult.maxScore}</span>
              </div>
              <div className={`pr-whatif-delta${whatIfResult.scoreDelta > 0 ? ' is-positive' : ''}`}>
                {whatIfResult.scoreDelta > 0 ? whatIfResult.deltaSummary : 'Adjust a control to simulate gains'}
              </div>

              {whatIfResult.projectedScoreboard ? (
                <div className="pr-whatif-sb-rows tabular-nums">
                  <div className="pr-whatif-sb-row">
                    <span>Shift %ile</span>
                    <strong>
                      {whatIfResult.projectedScoreboard.formattedPercentile}
                      {whatIfResult.percentileDelta && whatIfResult.percentileDelta > 0 ? (
                        <em className="pr-delta-inline"> +{whatIfResult.percentileDelta.toFixed(2)}</em>
                      ) : null}
                    </strong>
                  </div>
                  <div className="pr-whatif-sb-row">
                    <span>Est. CRL</span>
                    <strong>
                      {whatIfResult.projectedScoreboard.formattedRank}
                      {whatIfResult.crlRanksRecovered && whatIfResult.crlRanksRecovered > 0 ? (
                        <em className="pr-delta-inline">
                          {' '}
                          ({formatNumber(whatIfResult.crlRanksRecovered)} better)
                        </em>
                      ) : null}
                    </strong>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </section>
      ) : null}

      {/* Inline Mistake Notes */}
      {!isVirtual ? (
        <section className="pr-glass-card" aria-label="Mistake Notes and Key Takeaways">
          <div className="pr-card-head">
            <label htmlFor="prReportNotesInput" className="pr-card-title">
              Mistake Notes &amp; Key Takeaways
            </label>
            <button type="button" className="btn btn-sm btn-primary" onClick={onSaveNotes}>
              <Save size={13} aria-hidden="true" />
              <span>Save Notes</span>
            </button>
          </div>
          <textarea
            id="prReportNotesInput"
            className="field-textarea pr-notes-textarea"
            placeholder="Log formula reminders, silly error patterns, or revision priorities for this attempt..."
            value={notesValue}
            onChange={(e) => onNotesChange(e.target.value)}
          />
        </section>
      ) : null}
    </div>
  );
};
