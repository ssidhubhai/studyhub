import React from 'react';
import { Activity, ArrowUpRight, Clock, Compass, Flame, ShieldAlert } from 'lucide-react';
import type {
  AnswerSwitchAudit,
  AttemptTimelineResult,
  HourlyStaminaBucket,
  NegativeMarkClassifierResult,
  QuestionSelectionIQResult,
  RoundStrategyReplayResult,
  TiltDominoResult,
} from '../../lib/analytics-helpers';
import { formatClock } from '../../lib/render-utils';

export interface ForensicsTabProps {
  timeline: AttemptTimelineResult;
  negativeClassifier: NegativeMarkClassifierResult;
  selectionIQ: QuestionSelectionIQResult;
  strategyReplay: RoundStrategyReplayResult;
  tiltDetector: TiltDominoResult;
  hourlyStamina: HourlyStaminaBucket[];
  switchAudit: AnswerSwitchAudit;
  onJumpToReviewFilter: (filterId: string) => void;
}

function subjectColorVar(subject: string): string {
  const s = subject.toLowerCase();
  if (s.includes('phys')) return '#2563eb';
  if (s.includes('chem')) return '#0d9488';
  if (s.includes('math')) return '#7c3aed';
  return '#64748b';
}

export const ForensicsTab: React.FC<ForensicsTabProps> = ({
  timeline,
  negativeClassifier,
  selectionIQ,
  strategyReplay,
  tiltDetector,
  hourlyStamina,
  switchAudit,
  onJumpToReviewFilter,
}) => {
  const totalDur = Math.max(1, timeline.totalDurationSec);

  return (
    <div className="pr-tab-stack" data-testid="report-tab-forensics">
      {/* 0–180 Min Attempt Timeline Strip + Top 5 Sunk-Cost Questions */}
      {timeline.hasTimelineData || timeline.topSunkCost.length > 0 ? (
        <section className="pr-glass-card" aria-label="Attempt Timeline and Sunk-Cost Questions">
          <div className="pr-card-head">
            <div className="pr-title-with-icon">
              <Clock size={16} aria-hidden="true" />
              <div>
                <h2 className="pr-card-title">0–{Math.max(1, Math.round(totalDur / 60))} Min Attempt Timeline Strip</h2>
                <p className="pr-card-sub">
                  Subject-switch sequence across the paper with wrong-answer cluster markers.
                </p>
              </div>
            </div>
          </div>

          {timeline.blocks.length > 0 ? (
            <div className="pr-timeline-box">
              <div className="pr-timeline-track" role="img" aria-label="Timeline showing subject blocks and wrong answer markers">
                {timeline.blocks.map((blk, i) => {
                  const leftPct = Math.max(0, Math.min(100, (blk.startSec / totalDur) * 100));
                  const widthPct = Math.max(2, Math.min(100 - leftPct, (blk.durationSec / totalDur) * 100));
                  return (
                    <div
                      key={`${blk.subject}-${i}`}
                      className="pr-tl-block"
                      style={{
                        left: `${leftPct}%`,
                        width: `${widthPct}%`,
                        backgroundColor: subjectColorVar(blk.subject),
                      }}
                      title={`${blk.subject}: ${formatClock(blk.startSec)}–${formatClock(blk.endSec)} (${blk.questionCount} Qs, ${blk.wrongCount} wrong)`}
                    >
                      {widthPct >= 10 ? <span>{blk.subject.slice(0, 4)}</span> : null}
                    </div>
                  );
                })}
                {timeline.wrongMarkers.map((wm) => {
                  const pct = Math.max(0.5, Math.min(99.5, (wm.atSec / totalDur) * 100));
                  return (
                    <span
                      key={wm.id}
                      className="pr-tl-wrong-dot"
                      style={{ left: `${pct}%` }}
                      title={`Q${wm.num} (${wm.subject}) wrong at ${formatClock(wm.atSec)}`}
                    />
                  );
                })}
              </div>
              <div className="pr-tl-axis tabular-nums">
                <span>0m</span>
                <span>{Math.round(totalDur / 180)}m</span>
                <span>{Math.round((totalDur * 2) / 180)}m</span>
                <span>{Math.round(totalDur / 60)}m</span>
              </div>
              <div className="pr-tl-legend">
                <span><i style={{ background: '#2563eb' }} /> Physics</span>
                <span><i style={{ background: '#0d9488' }} /> Chemistry</span>
                <span><i style={{ background: '#7c3aed' }} /> Maths</span>
                <span><i className="is-dot" style={{ background: '#dc2626' }} /> Wrong answer</span>
              </div>
            </div>
          ) : null}

          {timeline.topSunkCost.length > 0 ? (
            <div className="pr-sunk-wrap">
              <div className="pr-sub-heading">Top 5 Sunk-Cost Questions (most time for 0 or negative marks)</div>
              <div className="pr-sunk-list">
                {timeline.topSunkCost.map((item) => (
                  <div key={item.id} className="pr-sunk-row">
                    <div className="pr-sunk-left">
                      <strong>Q{item.num}</strong>
                      <span className="pr-sunk-meta">
                        {item.subject}
                        {item.chapter ? ` · ${item.chapter}` : ''}
                      </span>
                    </div>
                    <div className="pr-sunk-right tabular-nums">
                      <span className="pr-sunk-status">{item.marks} m</span>
                      <span className="pr-sunk-time">
                        {formatClock(item.timeSpentSec)}
                        {item.idealTimeSec > 0 ? ` / ${formatClock(item.idealTimeSec)}` : ''}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {/* Negative-Mark Classifier */}
      {negativeClassifier.totalWrong > 0 ? (
        <section className="pr-glass-card" aria-label="Negative-Mark Classifier">
          <div className="pr-card-head">
            <div className="pr-title-with-icon">
              <ShieldAlert size={16} aria-hidden="true" />
              <div>
                <h2 className="pr-card-title">Negative-Mark Classifier</h2>
                <p className="pr-card-sub">
                  Splits {negativeClassifier.totalWrong} wrong answer{negativeClassifier.totalWrong === 1 ? '' : 's'} (−
                  {negativeClassifier.totalNegativeMarksLost} negative marks) by decision time.
                </p>
              </div>
            </div>
          </div>
          <div className="pr-classifier-grid">
            {[negativeClassifier.wildGuesses, negativeClassifier.executionSlips, negativeClassifier.egoTraps].map(
              (bucket) => (
                <div key={bucket.category} className={`pr-cls-card is-${bucket.category}`}>
                  <div className="pr-cls-top">
                    <span className="pr-cls-label">{bucket.label}</span>
                    <span className="pr-cls-rule">{bucket.ruleLabel}</span>
                  </div>
                  <div className="pr-cls-metric tabular-nums">
                    <strong>{bucket.count}</strong>
                    <span>−{bucket.marksLost} neg · {bucket.swingMarks} swing</span>
                  </div>
                  {bucket.count > 0 ? (
                    <div className="pr-cls-qs tabular-nums">
                      {bucket.questions.slice(0, 8).map((q) => `Q${q.num}`).join(', ')}
                      {bucket.questions.length > 8 ? ` +${bucket.questions.length - 8}` : ''}
                    </div>
                  ) : (
                    <div className="pr-cls-qs">None</div>
                  )}
                </div>
              ),
            )}
          </div>
        </section>
      ) : null}

      {/* Question Selection IQ + Round-1 vs Round-2 Strategy Replay */}
      <div className="pr-two-col">
        <section className="pr-glass-card" aria-label="Question Selection IQ">
          <div className="pr-card-head">
            <div className="pr-title-with-icon">
              <Activity size={16} aria-hidden="true" />
              <div>
                <h2 className="pr-card-title">Question Selection IQ</h2>
                <p className="pr-card-sub">{selectionIQ.label}</p>
              </div>
            </div>
            <div className="pr-iq-score tabular-nums">{selectionIQ.score}<span>/100</span></div>
          </div>
          <div className="pr-iq-track" aria-hidden="true">
            <div className="pr-iq-fill" style={{ width: `${Math.max(4, Math.min(100, selectionIQ.score))}%` }} />
          </div>
          <p className="pr-card-copy">{selectionIQ.summary}</p>
          <div className="pr-mini-stats tabular-nums">
            <span>Easy capture: <strong>{selectionIQ.easyCaptureRate}%</strong></span>
            <span>Tough trap share: <strong>{selectionIQ.toughTrapShare}%</strong></span>
            {selectionIQ.orderBonus !== null ? (
              <span>Order bonus: <strong>{selectionIQ.orderBonus >= 0 ? `+${selectionIQ.orderBonus}` : selectionIQ.orderBonus}</strong></span>
            ) : null}
          </div>
        </section>

        <section className="pr-glass-card" aria-label="Round-1 vs Round-2 Strategy Replay">
          <div className="pr-card-head">
            <div className="pr-title-with-icon">
              <Compass size={16} aria-hidden="true" />
              <div>
                <h2 className="pr-card-title">Round-1 vs Round-2 Strategy Replay</h2>
                <p className="pr-card-sub">{strategyReplay.strategyType}</p>
              </div>
            </div>
            {strategyReplay.hasVisitData ? (
              <div className="pr-strategy-badge tabular-nums">{strategyReplay.multiVisitPct}% revisited</div>
            ) : null}
          </div>
          <p className="pr-card-copy">{strategyReplay.summary}</p>
          {strategyReplay.hasVisitData ? (
            <div className="pr-mini-stats tabular-nums">
              <span>Visited: <strong>{strategyReplay.totalVisited} Qs</strong></span>
              <span>Revisited: <strong>{strategyReplay.revisitedCount} Qs</strong></span>
              <span>Subject switches: <strong>{strategyReplay.subjectSwitches}</strong></span>
            </div>
          ) : null}
          {strategyReplay.subjectOrder.length > 0 ? (
            <div className="pr-order-line">
              Opening order: <strong>{strategyReplay.subjectOrder.join(' → ')}</strong>
            </div>
          ) : null}
        </section>
      </div>

      {/* Tilt / Domino-Effect Detector */}
      <section className="pr-glass-card" aria-label="Tilt and Domino-Effect Detector">
        <div className="pr-card-head">
          <div className="pr-title-with-icon">
            <Flame size={16} aria-hidden="true" />
            <div>
              <h2 className="pr-card-title">Tilt / Domino-Effect Detector</h2>
              <p className="pr-card-sub">
                Flags sequences where 1 wrong answer is followed immediately by 2+ consecutive wrong answers.
              </p>
            </div>
          </div>
          {tiltDetector.streaks.length > 0 ? (
            <button
              type="button"
              className="pr-move-link"
              onClick={() => onJumpToReviewFilter('tilt')}
            >
              <span>Inspect Tilt Qs ({tiltDetector.totalTiltQuestions})</span>
              <ArrowUpRight size={13} aria-hidden="true" />
            </button>
          ) : null}
        </div>

        {!tiltDetector.hasTimestamps ? (
          <p className="pr-card-copy">
            Answer timestamps were not recorded on this legacy attempt. New live exams log them automatically.
          </p>
        ) : tiltDetector.streaks.length === 0 ? (
          <p className="pr-card-copy is-calm">
            No tilt streaks detected. You stayed composed and avoided 3+ consecutive wrong answers.
          </p>
        ) : (
          <div className="pr-tilt-list">
            {tiltDetector.streaks.map((st) => (
              <div key={st.index} className="pr-tilt-card">
                <div className="pr-tilt-top tabular-nums">
                  <strong>
                    Tilt Streak #{st.index}: {st.length} consecutive wrongs
                  </strong>
                  <span className="pr-tilt-meta">
                    {formatClock(st.startSec)}–{formatClock(st.endSec)} · −{st.marksLost} neg ({st.swingLost} swing)
                  </span>
                </div>
                <div className="pr-tilt-qs tabular-nums">
                  {st.questions.map((q) => `Q${q.num} (${formatClock(q.answeredAtElapsedSec)})`).join(' → ')}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Hourly Stamina & Answer-Switch Audit (when recorded) */}
      {hourlyStamina.length > 0 || switchAudit.totalSwitched > 0 ? (
        <div className="pr-two-col">
          {hourlyStamina.length > 0 ? (
            <section className="pr-glass-card" aria-label="Hourly Stamina Split">
              <div className="pr-card-head">
                <h2 className="pr-card-title">Hourly Stamina Split</h2>
              </div>
              <div className="pr-stamina-list tabular-nums">
                {hourlyStamina.map((b) => (
                  <div key={b.hourIndex} className="pr-stamina-row">
                    <span className="pr-stamina-label">{b.label}</span>
                    <div className="pr-stamina-bar-track">
                      <div className="pr-stamina-bar-fill" style={{ width: `${Math.max(4, b.accuracy)}%` }} />
                    </div>
                    <span className="pr-stamina-meta">
                      {b.correct}C/{b.wrong}W · {b.accuracy}%
                    </span>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          {switchAudit.totalSwitched > 0 ? (
            <section className="pr-glass-card" aria-label="Answer-Switch Audit">
              <div className="pr-card-head">
                <h2 className="pr-card-title">Answer-Switch Audit</h2>
                <button
                  type="button"
                  className="pr-move-link"
                  onClick={() => onJumpToReviewFilter('switched')}
                >
                  <span>View all ({switchAudit.totalSwitched})</span>
                  <ArrowUpRight size={13} aria-hidden="true" />
                </button>
              </div>
              <div className="pr-switch-grid tabular-nums">
                <div className="pr-switch-cell is-rw">
                  <span>R→W (Costly)</span>
                  <strong>{switchAudit.rightToWrong}</strong>
                </div>
                <div className="pr-switch-cell is-wr">
                  <span>W→R (Saved)</span>
                  <strong>{switchAudit.wrongToRight}</strong>
                </div>
                <div className="pr-switch-cell is-ww">
                  <span>W→W (Neutral)</span>
                  <strong>{switchAudit.wrongToWrong}</strong>
                </div>
                <div className="pr-switch-cell">
                  <span>Net Switch Impact</span>
                  <strong>{switchAudit.netMarkImpact > 0 ? `+${switchAudit.netMarkImpact}` : switchAudit.netMarkImpact} m</strong>
                </div>
              </div>
            </section>
          ) : null}
        </div>
      ) : null}
    </div>
  );
};
