import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Volume2, VolumeX } from 'lucide-react';
import { computeTimerSnapshot, TimestampTimerState } from '../lib/timer';
import { formatClock } from '../lib/render-utils';

export interface ExamTimerControllerProps {
  active: boolean;
  sessionKey: string;
  activeQuestionId: string;
  activeQuestionNum: number;
  perQuestionLimitSec: number;
  paused: boolean;
  submitModalOpen: boolean;
  soundEnabled: boolean;
  getTimerState: () => TimestampTimerState | null;
  getAllQuestions: () => Array<{ id: string }>;
  onToggleSound: () => void;
  onWarn75: (qId: string, qNum: number, qTimeSec: number, limitSec: number) => void;
  onOvertime: (qId: string, qNum: number, qTimeSec: number, limitSec: number) => void;
  onOvertimeCountChange: (overtimeTotal: number) => void;
  onExpire: () => void;
  onOvertimeStateChange?: (isOvertime: boolean) => void;
  cardTimingPortalTarget: HTMLElement | null;
  showPerQuestionTimer?: boolean;
  strictMode?: boolean;
}

function playPaceTone(tone: 'warn' | 'danger'): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    if (tone === 'warn') {
      // Soft single sine chime at 75%
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.055, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.3);
      setTimeout(() => {
        try {
          ctx.close();
        } catch {}
      }, 450);
    } else {
      // Distinct double-beep at 100% overtime
      const playBeep = (startAt: number, freq: number) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, startAt);
        gain.gain.setValueAtTime(0.0001, startAt);
        gain.gain.exponentialRampToValueAtTime(0.075, startAt + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.16);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(startAt);
        osc.stop(startAt + 0.17);
      };
      playBeep(now, 740);
      playBeep(now + 0.2, 622.25);
      setTimeout(() => {
        try {
          ctx.close();
        } catch {}
      }, 550);
    }
  } catch {}
}

interface TimerDisplayState {
  qTimeSec: number;
  qElapsedMs: number;
  remainingSec: number;
  overtimeTotal: number;
}

export const ExamTimer: React.FC<ExamTimerControllerProps> = React.memo(function ExamTimer({
  active,
  sessionKey,
  activeQuestionId,
  activeQuestionNum,
  perQuestionLimitSec,
  paused,
  submitModalOpen,
  soundEnabled,
  getTimerState,
  getAllQuestions,
  onToggleSound,
  onWarn75,
  onOvertime,
  onOvertimeCountChange,
  onExpire,
  onOvertimeStateChange,
  cardTimingPortalTarget,
  showPerQuestionTimer = true,
  strictMode = false,
}) {
  const [display, setDisplay] = useState<TimerDisplayState>({
    qTimeSec: 0,
    qElapsedMs: 0,
    remainingSec: 0,
    overtimeTotal: 0,
  });

  const warn75FiredRef = useRef<Set<string>>(new Set());
  const overtimeFiredRef = useRef<Set<string>>(new Set());
  const expiredFiredRef = useRef(false);
  const prevOvertimeTotalRef = useRef<number>(-1);
  const prevOvertimeStateRef = useRef<boolean | null>(null);

  const propsRef = useRef({
    activeQuestionId,
    activeQuestionNum,
    perQuestionLimitSec,
    paused,
    submitModalOpen,
    soundEnabled,
    getTimerState,
    getAllQuestions,
    onWarn75,
    onOvertime,
    onOvertimeCountChange,
    onExpire,
    onOvertimeStateChange,
    showPerQuestionTimer,
    strictMode,
  });
  propsRef.current = {
    activeQuestionId,
    activeQuestionNum,
    perQuestionLimitSec,
    paused,
    submitModalOpen,
    soundEnabled,
    getTimerState,
    getAllQuestions,
    onWarn75,
    onOvertime,
    onOvertimeCountChange,
    onExpire,
    onOvertimeStateChange,
    showPerQuestionTimer,
    strictMode,
  };

  // Reset per-session threshold tracking whenever a fresh exam session starts
  useEffect(() => {
    warn75FiredRef.current = new Set();
    overtimeFiredRef.current = new Set();
    expiredFiredRef.current = false;
    prevOvertimeTotalRef.current = -1;
    prevOvertimeStateRef.current = null;
  }, [sessionKey]);

  // Immediately compute latest snapshot on question change / pause / resume
  const syncFromClock = () => {
    const p = propsRef.current;
    const tState = p.getTimerState();
    if (!tState) return;
    const snap = computeTimerSnapshot(tState, Date.now());
    const limit = Math.max(1, Number(p.perQuestionLimitSec) || 120);
    const qId = String(p.activeQuestionId || '');
    const qTimeSec = qId ? Number(snap.perQuestionTimeSec[qId] || 0) : 0;
    const qElapsedMs = snap.currentQuestionElapsedMs;

    const allQuestions = p.getAllQuestions();
    let overtimeTotal = 0;
    for (let i = 0; i < allQuestions.length; i++) {
      const id = String(allQuestions[i].id);
      if ((Number(snap.perQuestionTimeSec[id]) || 0) >= limit) {
        overtimeTotal++;
      }
    }

    if (overtimeTotal !== prevOvertimeTotalRef.current) {
      prevOvertimeTotalRef.current = overtimeTotal;
      p.onOvertimeCountChange(overtimeTotal);
    }

    const isOver = qTimeSec >= limit;
    if (prevOvertimeStateRef.current !== isOver) {
      prevOvertimeStateRef.current = isOver;
      if (p.onOvertimeStateChange) {
        p.onOvertimeStateChange(isOver);
      }
    }

    if (!p.paused && !p.submitModalOpen && qId) {
      if (p.showPerQuestionTimer && !p.strictMode) {
        const warnThreshold = Math.max(1, Math.floor(limit * 0.75));
        if (qTimeSec >= warnThreshold && qTimeSec < limit && !warn75FiredRef.current.has(qId)) {
          warn75FiredRef.current.add(qId);
          if (p.soundEnabled) playPaceTone('warn');
          p.onWarn75(qId, p.activeQuestionNum, qTimeSec, limit);
        }
        if (qTimeSec >= limit && !overtimeFiredRef.current.has(qId)) {
          overtimeFiredRef.current.add(qId);
          if (p.soundEnabled) playPaceTone('danger');
          p.onOvertime(qId, p.activeQuestionNum, qTimeSec, limit);
        }
      }
      if (snap.isExpired && !expiredFiredRef.current) {
        expiredFiredRef.current = true;
        p.onExpire();
      }
    }

    setDisplay((prev) => {
      if (
        prev.qTimeSec === qTimeSec &&
        prev.remainingSec === snap.remainingTimeSec &&
        prev.overtimeTotal === overtimeTotal &&
        Math.abs(prev.qElapsedMs - qElapsedMs) < 180
      ) {
        return prev;
      }
      return {
        qTimeSec,
        qElapsedMs,
        remainingSec: snap.remainingTimeSec,
        overtimeTotal,
      };
    });
  };

  useEffect(() => {
    if (!active) return;
    syncFromClock();
    const id = window.setInterval(() => {
      if (propsRef.current.paused || propsRef.current.submitModalOpen) return;
      syncFromClock();
    }, 250);
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        syncFromClock();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [active, sessionKey, activeQuestionId, paused, submitModalOpen, perQuestionLimitSec]);

  if (!active) return null;

  const limit = Math.max(1, Number(perQuestionLimitSec) || 120);
  const ratio = Math.min(1, Math.max(0, display.qElapsedMs / (limit * 1000)));
  const pct = Math.round(ratio * 1000) / 10;
  const isOvertime = display.qTimeSec >= limit;
  const isWarn = !isOvertime && display.qTimeSec >= Math.max(1, Math.floor(limit * 0.75));
  const overtimeDeltaSec = Math.max(0, display.qTimeSec - limit);

  const toneClass = isOvertime ? 'is-overtime' : isWarn ? 'is-warn' : 'is-normal';

  const cardTimingNode = showPerQuestionTimer && !strictMode && cardTimingPortalTarget
    ? createPortal(
        <div className={`cbt-card-timing-wrap ${toneClass}`} data-testid="question-timing-wrap">
          <div
            className="cbt-q-progress-track"
            role="progressbar"
            aria-label="Per-question time progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.min(100, Math.round(pct))}
          >
            <div
              className={`cbt-q-progress-fill ${toneClass}`}
              style={{ width: `${Math.min(100, pct)}%` }}
            />
          </div>
          {isOvertime && (
            <div className="cbt-overtime-banner" role="status" aria-live="polite" data-testid="overtime-alert-pill">
              <span aria-hidden="true">&#x23F1;</span>
              <span>
                Overtime (+{formatClock(overtimeDeltaSec)}) — Consider marking for review &amp; moving on
              </span>
            </div>
          )}
        </div>,
        cardTimingPortalTarget,
      )
    : null;

  const totalHours = Math.floor(display.remainingSec / 3600);
  const formattedTotalLeft = strictMode
    ? `${String(totalHours).padStart(2, '0')}:${String(Math.floor((display.remainingSec % 3600) / 60)).padStart(2, '0')}:${String(display.remainingSec % 60).padStart(2, '0')}`
    : formatClock(display.remainingSec);

  return (
    <>
      {showPerQuestionTimer && !strictMode ? (
        <div
          id="cbtQTimerBox"
          className={`cbt-timer-box ${toneClass}`}
          title="Current question time vs per-question limit"
          data-testid="exam-q-timer"
        >
          <span className="cbt-timer-label">Q TIME</span>
          <span id="cbtQTimeText">{formatClock(display.qTimeSec)}</span>
          <span style={{ opacity: 0.55 }}>/</span>
          <span id="cbtQLimitText" style={{ opacity: 0.85 }}>
            {formatClock(limit)}
          </span>
        </div>
      ) : null}
      <div
        className={`cbt-timer-box${strictMode && display.remainingSec <= 300 ? ' is-overtime' : ''}`}
        title="Total remaining exam time"
        data-testid="exam-left-timer"
      >
        <span className="cbt-timer-label">{strictMode ? 'TIME LEFT' : 'LEFT'}</span>
        <span id="cbtTotalLeftText">{formattedTotalLeft}</span>
      </div>
      {!strictMode ? (
        <button
          type="button"
          id="cbtExamSoundBtn"
          className={`cbt-header-btn cbt-sound-btn ${soundEnabled ? 'is-on' : 'is-off'}`}
          onClick={onToggleSound}
          aria-pressed={soundEnabled}
          aria-label={soundEnabled ? 'Turn pace chime sound off' : 'Turn pace chime sound on'}
          title={soundEnabled ? 'Pace chime sound: ON' : 'Pace chime sound: OFF'}
        >
          {soundEnabled ? <Volume2 size={14} aria-hidden="true" /> : <VolumeX size={14} aria-hidden="true" />}
          <span>{soundEnabled ? 'Sound ON' : 'Sound OFF'}</span>
        </button>
      ) : null}
      {cardTimingNode}
    </>
  );
});
