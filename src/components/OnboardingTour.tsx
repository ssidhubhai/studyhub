import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  X,
  ArrowLeft,
  ArrowRight,
  Check,
  Search,
  Laptop,
  Smartphone,
  Star,
  Clock,
  Folder,
  Play,
  BookOpen,
  Zap,
  RotateCcw,
  FileText,
  Layers,
  FlaskConical,
  Sigma,
  Trophy,
  Atom,
  ChevronRight,
  ClipboardPaste,
} from 'lucide-react';
import { TOUR_SLIDE_COUNT, clampTourSlideIndex } from '../lib/onboarding-helpers';

export interface OnboardingTourProps {
  open: boolean;
  initialSlide?: number;
  onComplete: () => void;
  onSkip: () => void;
  onCloseEscape: () => void;
}

/* --------------------------------------------------------------------------
   Slide 1: Optional Google Sign-In & Cloud Sync
   -------------------------------------------------------------------------- */
const SlideSyncPreview: React.FC = () => {
  const [phase, setPhase] = useState<'idle' | 'pulse' | 'synced'>('idle');

  useEffect(() => {
    const timers: number[] = [];
    const runCycle = () => {
      setPhase('idle');
      timers.push(window.setTimeout(() => setPhase('pulse'), 1100));
      timers.push(window.setTimeout(() => setPhase('synced'), 2000));
    };
    runCycle();
    const loop = window.setInterval(runCycle, 4600);
    return () => {
      window.clearInterval(loop);
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, []);

  return (
    <div className="ob-stage-inner flex flex-col justify-between gap-3">
      {/* Mini Study Hub Top Bar */}
      <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white/85 px-3 py-2 shadow-sm backdrop-blur-md dark:border-white/10 dark:bg-slate-800/85">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-blue-600 text-white shadow-xs">
            <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
          </span>
          <span className="text-xs font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Study Hub
          </span>
        </div>

        <div className="hidden items-center gap-1.5 sm:flex">
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-700/70 dark:text-slate-300">
            Starred
          </span>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-700/70 dark:text-slate-300">
            Quick Revise
          </span>
        </div>

        <div className="relative flex items-center">
          {phase !== 'synced' ? (
            <div
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-all duration-300 ${
                phase === 'pulse'
                  ? 'scale-95 border-blue-500 bg-blue-600 text-white shadow-md shadow-blue-500/25 ring-4 ring-blue-400/35'
                  : 'border-slate-200 bg-white text-slate-700 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-100'
              }`}
            >
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-gradient-to-tr from-blue-500 via-emerald-400 to-amber-400" />
              <span>Sign In</span>
            </div>
          ) : (
            <div className="ob-pop-in inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50/95 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 shadow-xs dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300">
              <span className="relative inline-flex h-4 w-4 items-center justify-center rounded-full bg-blue-600 text-[9px] font-bold text-white">
                S
                <span className="ob-sync-dot absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full border border-white bg-emerald-500 dark:border-slate-800" />
              </span>
              <span>Synced ✓</span>
            </div>
          )}
          {phase === 'pulse' && (
            <span
              className="ob-cursor-ring pointer-events-none absolute -right-1 -bottom-1 h-6 w-6 rounded-full border-2 border-blue-500"
              aria-hidden="true"
            />
          )}
        </div>
      </div>

      {/* Sync Bridge Diagram */}
      <div className="flex flex-1 items-center justify-center gap-2 px-1 sm:gap-6 sm:px-2">
        <div
          className={`flex w-[92px] shrink-0 flex-col items-center gap-1 rounded-xl border p-2.5 transition-all duration-500 sm:w-32 sm:gap-1.5 sm:p-3 ${
            phase === 'synced'
              ? 'border-blue-300/80 bg-white/95 shadow-sm dark:border-blue-500/40 dark:bg-slate-800/90'
              : 'border-slate-200/80 bg-white/75 dark:border-white/10 dark:bg-slate-800/60'
          }`}
        >
          <Laptop className="h-6 w-6 text-blue-600 dark:text-blue-400 sm:h-7 sm:w-7" strokeWidth={1.75} />
          <span className="text-[10.5px] font-semibold text-slate-700 dark:text-slate-200 sm:text-[11px]">Laptop</span>
          <span className="whitespace-nowrap text-[8.5px] font-medium text-slate-500 dark:text-slate-400 sm:text-[9.5px]">
            Tests · History
          </span>
        </div>

        <div className="relative flex min-w-[68px] flex-1 max-w-[140px] flex-col items-center gap-1.5">
          <svg
            viewBox="0 0 120 20"
            className="h-5 w-full overflow-visible"
            aria-hidden="true"
          >
            <line
              x1="4"
              y1="10"
              x2="116"
              y2="10"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray="6 6"
              className={`transition-colors duration-300 ${
                phase === 'synced'
                  ? 'ob-dash-flow text-emerald-500 dark:text-emerald-400'
                  : 'text-slate-300 dark:text-slate-600'
              }`}
            />
            {phase === 'synced' && (
              <circle
                cx="60"
                cy="10"
                r="4.5"
                strokeWidth="1.5"
                className="ob-sync-dot fill-emerald-500 stroke-white dark:stroke-slate-900"
              />
            )}
          </svg>
          <span
            className={`whitespace-nowrap text-center text-[9.5px] font-semibold transition-opacity duration-300 sm:text-[10px] ${
              phase === 'synced'
                ? 'text-emerald-700 opacity-100 dark:text-emerald-300'
                : 'text-slate-400 opacity-80 dark:text-slate-500'
            }`}
          >
            {phase === 'synced' ? 'Live Sync' : 'Offline ready'}
          </span>
        </div>

        <div
          className={`flex w-[92px] shrink-0 flex-col items-center gap-1 rounded-xl border p-2.5 transition-all duration-500 sm:w-32 sm:gap-1.5 sm:p-3 ${
            phase === 'synced'
              ? 'border-emerald-300/80 bg-white/95 shadow-sm dark:border-emerald-500/40 dark:bg-slate-800/90'
              : 'border-slate-200/80 bg-white/75 dark:border-white/10 dark:bg-slate-800/60'
          }`}
        >
          <Smartphone className="h-6 w-6 text-indigo-600 dark:text-indigo-400 sm:h-7 sm:w-7" strokeWidth={1.75} />
          <span className="text-[10.5px] font-semibold text-slate-700 dark:text-slate-200 sm:text-[11px]">Phone</span>
          <span className="whitespace-nowrap text-[8.5px] font-medium text-slate-500 dark:text-slate-400 sm:text-[9.5px]">
            Starred · Revise
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-center text-[10px] text-slate-500 dark:text-slate-400 sm:text-[10.5px]">
        <span>Zero login required</span>
        <span aria-hidden="true">·</span>
        <span>Private Firestore sync</span>
      </div>
    </div>
  );
};

/* --------------------------------------------------------------------------
   Slide 2: Organized Subject Folders & ⌘K Search
   -------------------------------------------------------------------------- */
const SUBJECT_CARDS = [
  { name: 'Physics', icon: Atom, tone: 'text-sky-600 bg-sky-50 border-sky-200/80 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30', count: '14 items' },
  { name: 'Organic', icon: FlaskConical, tone: 'text-emerald-600 bg-emerald-50 border-emerald-200/80 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30', count: '9 items' },
  { name: 'Physical & Inorganic', icon: Layers, tone: 'text-amber-600 bg-amber-50 border-amber-200/80 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30', count: '11 items' },
  { name: 'Maths', icon: Sigma, tone: 'text-indigo-600 bg-indigo-50 border-indigo-200/80 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30', count: '12 items' },
  { name: 'Full Mocks', icon: Trophy, tone: 'text-rose-600 bg-rose-50 border-rose-200/80 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30', count: '6 mocks' },
];

const PHYSICS_SUBFOLDERS = [
  { name: 'Test Papers', desc: 'Chapter & unit CBT', icon: FileText, tone: 'text-blue-600 bg-blue-50 dark:bg-blue-500/15 dark:text-blue-300' },
  { name: 'KPPs & Drills', desc: 'Timed practice sets', icon: Zap, tone: 'text-teal-600 bg-teal-50 dark:bg-teal-500/15 dark:text-teal-300' },
  { name: 'Study Reader', desc: 'Calm PYQ packs', icon: BookOpen, tone: 'text-violet-600 bg-violet-50 dark:bg-violet-500/15 dark:text-violet-300' },
  { name: 'Recall Decks', desc: 'Formula flashcards', icon: RotateCcw, tone: 'text-amber-600 bg-amber-50 dark:bg-amber-500/15 dark:text-amber-300' },
];

const SlideFoldersPreview: React.FC = () => {
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    const loop = window.setInterval(() => {
      setZoomed((z) => !z);
    }, 2800);
    return () => window.clearInterval(loop);
  }, []);

  return (
    <div className="ob-stage-inner flex flex-col gap-3">
      {/* Mini Search & Breadcrumb Bar */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
          <button
            type="button"
            onClick={() => setZoomed(false)}
            className="rounded-md px-1.5 py-0.5 hover:bg-slate-200/60 dark:hover:bg-slate-700/60"
          >
            Library
          </button>
          {zoomed && (
            <>
              <ChevronRight className="h-3 w-3 text-slate-400" />
              <span className="ob-pop-in text-blue-600 dark:text-blue-400">Physics</span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 rounded-full border border-slate-200/90 bg-white/90 px-2.5 py-1 text-[10.5px] text-slate-500 shadow-xs dark:border-white/10 dark:bg-slate-800/90 dark:text-slate-300">
          <Search className="h-3 w-3 text-slate-400" />
          <span className="hidden sm:inline">Search tests, KPPs...</span>
          <span className="sm:hidden">Search...</span>
          <kbd className="rounded border border-slate-200 bg-slate-100 px-1 py-0.5 font-mono text-[9px] font-semibold text-slate-600 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-200">
            ⌘K
          </kbd>
        </div>
      </div>

      {/* Animated Home -> Physics Subfolders Stage */}
      <div className="relative flex-1 overflow-hidden">
        {/* Level 1: 5 Subject Folders */}
        <div
          className={`flex h-full flex-col justify-center gap-2.5 transition-all duration-500 ${
            zoomed
              ? 'pointer-events-none scale-105 opacity-0'
              : 'scale-100 opacity-100'
          }`}
        >
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {SUBJECT_CARDS.map((card, i) => {
              const Icon = card.icon;
              const isPhysics = i === 0;
              return (
                <button
                  key={card.name}
                  type="button"
                  onClick={() => isPhysics && setZoomed(true)}
                  className={`flex items-center gap-2.5 rounded-xl border bg-white/90 p-2.5 text-left shadow-xs transition-all dark:bg-slate-800/85 ${
                    isPhysics
                      ? 'ob-folder-highlight border-sky-400/80 ring-2 ring-sky-300/35 dark:border-sky-400/60'
                      : 'border-slate-200/80 dark:border-white/10'
                  }`}
                >
                  <span className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${card.tone}`}>
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-[11px] font-bold text-slate-800 dark:text-slate-100">
                      {card.name}
                    </div>
                    <div className="text-[9.5px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {card.count}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
          <div className="flex items-center justify-center gap-1.5 text-[10px] font-medium text-slate-500 dark:text-slate-400">
            <Search className="h-3 w-3 text-blue-500" />
            <span>Tap Physics to preview subfolders or jump via ⌘K</span>
          </div>
        </div>

        {/* Level 2: Typed Subfolders inside Physics */}
        <div
          className={`absolute inset-0 flex flex-col justify-center gap-2 transition-all duration-500 ${
            zoomed
              ? 'scale-100 opacity-100'
              : 'pointer-events-none scale-95 opacity-0'
          }`}
        >
          <div className="grid grid-cols-2 gap-2.5">
            {PHYSICS_SUBFOLDERS.map((sf) => {
              const Icon = sf.icon;
              return (
                <div
                  key={sf.name}
                  className="flex items-center gap-2.5 rounded-xl border border-slate-200/85 bg-white/95 p-3 shadow-xs dark:border-white/10 dark:bg-slate-800/90"
                >
                  <span className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${sf.tone}`}>
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-[11.5px] font-bold text-slate-800 dark:text-slate-100">
                      {sf.name}
                    </div>
                    <div className="truncate text-[9.5px] text-slate-500 dark:text-slate-400">
                      {sf.desc}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="flex items-center justify-center gap-1.5 text-[10px] font-medium text-slate-500 dark:text-slate-400">
            <Folder className="h-3 w-3 text-sky-500" />
            <span>Strict type subfolders keep papers, drills &amp; decks separate</span>
          </div>
        </div>
      </div>
    </div>
  );
};

/* --------------------------------------------------------------------------
   Slide 3: Native NTA CBT Test Screen
   -------------------------------------------------------------------------- */
const SlideCbtPreview: React.FC = () => {
  const [step, setStep] = useState(0);

  useEffect(() => {
    const loop = window.setInterval(() => {
      setStep((s) => (s + 1) % 4);
    }, 1350);
    return () => window.clearInterval(loop);
  }, []);

  const optionBActive = step >= 1;
  const starred = step >= 2;
  const paletteStates = [
    'bg-emerald-500 text-white border-emerald-600', // Answered
    optionBActive ? 'bg-emerald-500 text-white border-emerald-600' : 'bg-rose-500 text-white border-rose-600',
    starred ? 'bg-violet-600 text-white border-violet-700' : 'bg-rose-500 text-white border-rose-600',
    'bg-emerald-500 text-white border-emerald-600',
    step === 3 ? 'bg-violet-600 text-white border-violet-700' : 'bg-emerald-500 text-white border-emerald-600',
    'bg-rose-500 text-white border-rose-600', // Not Answered
    'bg-violet-600 text-white border-violet-700 ring-2 ring-emerald-400', // Answered & Marked
    'bg-slate-100 text-slate-500 border-slate-300 dark:bg-slate-700 dark:text-slate-300 dark:border-slate-600', // Not Visited
    'bg-slate-100 text-slate-500 border-slate-300 dark:bg-slate-700 dark:text-slate-300 dark:border-slate-600',
  ];

  return (
    <div className="ob-stage-inner flex flex-col gap-2.5">
      {/* Mini Exam Top Bar */}
      <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-white/90 px-3 py-1.5 shadow-xs dark:border-white/10 dark:bg-slate-800/90">
        <span className="truncate text-[10.5px] font-bold text-slate-800 dark:text-slate-100">
          JEE Main Full Mock 01 · Physics
        </span>
        <div className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 font-mono text-[10.5px] font-bold text-blue-700 tabular-nums dark:bg-blue-500/20 dark:text-blue-300">
          <Clock className="h-3 w-3" />
          <span>02:48:15</span>
        </div>
      </div>

      {/* Main Split: Question Card + 3x3 5-State NTA Palette */}
      <div className="grid flex-1 grid-cols-1 gap-2.5 sm:grid-cols-[1fr_140px]">
        <div className="flex flex-col justify-between gap-2 rounded-xl border border-slate-200/80 bg-white/95 p-3 shadow-xs dark:border-white/10 dark:bg-slate-800/90">
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[10.5px] font-bold text-slate-500 dark:text-slate-400">
                Question 2 · +4 / −1
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold transition-all duration-300 ${
                  starred
                    ? 'scale-105 bg-amber-100 text-amber-700 dark:bg-amber-500/25 dark:text-amber-300'
                    : 'bg-slate-100 text-slate-400 dark:bg-slate-700 dark:text-slate-400'
                }`}
              >
                <Star className={`h-3 w-3 ${starred ? 'fill-amber-400 text-amber-500' : ''}`} />
                <span>{starred ? 'Starred' : 'Star'}</span>
              </span>
            </div>
            <p className="text-[11px] font-medium leading-snug text-slate-800 dark:text-slate-100">
              A particle moves with velocity v = α√x. Its acceleration is:
            </p>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {[
              { k: 'A', label: 'α² / 4' },
              { k: 'B', label: 'α² / 2' },
              { k: 'C', label: 'α²' },
              { k: 'D', label: '2α²' },
            ].map((opt) => {
              const active = opt.k === 'B' && optionBActive;
              return (
                <div
                  key={opt.k}
                  className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-[10.5px] font-semibold transition-all duration-300 ${
                    active
                      ? 'border-blue-500 bg-blue-50 text-blue-700 shadow-xs ring-2 ring-blue-400/30 dark:border-blue-400 dark:bg-blue-500/20 dark:text-blue-200'
                      : 'border-slate-200 bg-slate-50/70 text-slate-700 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-300'
                  }`}
                >
                  <span
                    className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px] font-bold ${
                      active
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {opt.k}
                  </span>
                  <span>{opt.label}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* 3x3 Mini 5-State NTA Palette */}
        <div className="flex flex-col justify-between gap-2 rounded-xl border border-slate-200/80 bg-white/95 p-2.5 shadow-xs dark:border-white/10 dark:bg-slate-800/90">
          <div className="text-[9.5px] font-bold text-slate-500 dark:text-slate-400">
            NTA Palette
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {paletteStates.map((cls, idx) => (
              <div
                key={idx}
                className={`flex h-7 items-center justify-center rounded-md border font-mono text-[10px] font-bold tabular-nums transition-all duration-300 ${cls}`}
              >
                {idx + 1}
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[8.5px] font-medium text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Ans
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-violet-600" />
              Mark
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
              Skip
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

/* --------------------------------------------------------------------------
   Slide 4: Smart Result UI (Simple Practice vs. Full-Mock Forensics)
   -------------------------------------------------------------------------- */
const SlideResultPreview: React.FC = () => {
  const [mode, setMode] = useState<'practice' | 'mock'>('mock');
  const [autoCycle, setAutoCycle] = useState(true);
  const [sliderStep, setSliderStep] = useState(0);

  useEffect(() => {
    if (!autoCycle) return;
    const modeTimer = window.setInterval(() => {
      setMode((m) => (m === 'practice' ? 'mock' : 'practice'));
    }, 4200);
    return () => window.clearInterval(modeTimer);
  }, [autoCycle]);

  useEffect(() => {
    const t = window.setInterval(() => {
      setSliderStep((s) => (s + 1) % 3);
    }, 1100);
    return () => window.clearInterval(t);
  }, []);

  const recoveredMarks = sliderStep * 10; // 0, 10, 20
  const displayPct = sliderStep === 0 ? '98.4' : sliderStep === 1 ? '98.8' : '99.1';
  const displayCrl = sliderStep === 0 ? '~22,400' : sliderStep === 1 ? '~16,800' : '~12,600';

  const pickMode = (next: 'practice' | 'mock') => {
    setAutoCycle(false);
    setMode(next);
  };

  return (
    <div className="ob-stage-inner flex flex-col gap-2.5">
      {/* Clickable Mode Toggle */}
      <div className="flex items-center justify-between gap-2">
        <div
          className="inline-flex rounded-lg border border-slate-200/80 bg-white/80 p-0.5 dark:border-white/10 dark:bg-slate-800/80"
          role="tablist"
          aria-label="Preview result screen mode"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'practice'}
            onClick={() => pickMode('practice')}
            className={`rounded-md px-2.5 py-1 text-[10.5px] font-semibold transition-all ${
              mode === 'practice'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            Practice Result
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'mock'}
            onClick={() => pickMode('mock')}
            className={`rounded-md px-2.5 py-1 text-[10.5px] font-semibold transition-all ${
              mode === 'mock'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            Full-Mock Forensics
          </button>
        </div>

        <span className="text-[9.5px] font-medium text-slate-400 dark:text-slate-500">
          {autoCycle ? 'Auto-switching' : 'Manual view'}
        </span>
      </div>

      {mode === 'practice' ? (
        <div className="ob-pop-in flex flex-1 flex-col gap-2.5">
          {/* Compact 4-Stat Bar */}
          <div className="grid grid-cols-4 gap-1.5 rounded-xl border border-slate-200/80 bg-white/95 p-2 shadow-xs dark:border-white/10 dark:bg-slate-800/90">
            {[
              { l: 'Score', v: '36 / 44' },
              { l: 'Accuracy', v: '82%' },
              { l: 'Correct', v: '9' },
              { l: 'Wrong', v: '2' },
            ].map((stat) => (
              <div key={stat.l} className="text-center">
                <div className="text-[9px] text-slate-500 dark:text-slate-400">{stat.l}</div>
                <div className="font-mono text-[11px] font-bold text-slate-900 tabular-nums dark:text-slate-100">
                  {stat.v}
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-[10.5px] font-semibold text-white shadow-xs">
              Attempt Wrong &amp; Skipped
            </span>
            <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
              Clean chapter drill UI
            </span>
          </div>

          {/* Question Card Expanding Solution + Watch Video */}
          <div className="flex-1 rounded-xl border border-slate-200/80 bg-white/95 p-2.5 shadow-xs dark:border-white/10 dark:bg-slate-800/90">
            <div className="mb-1 flex items-center justify-between gap-2">
              <span className="text-[10.5px] font-bold text-slate-800 dark:text-slate-100">
                Q4 · Kinematics · Wrong (−1)
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[9.5px] font-semibold text-rose-700 dark:bg-rose-500/20 dark:text-rose-300">
                <Play className="h-2.5 w-2.5 fill-current" />
                Watch Video
              </span>
            </div>
            <div className="rounded-lg border border-blue-100 bg-blue-50/70 px-2.5 py-1.5 text-[10px] text-slate-700 dark:border-blue-500/25 dark:bg-blue-500/10 dark:text-slate-200">
              <span className="font-semibold text-blue-700 dark:text-blue-300">Solution: </span>
              Use a = v (dv/dx) = (α√x)(α / 2√x) = α²/2.
            </div>
          </div>
        </div>
      ) : (
        <div className="ob-pop-in flex flex-1 flex-col gap-2.5">
          {/* 6-KPI Strip */}
          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
            {[
              { l: 'Score', v: `${182 + recoveredMarks}`, accent: true },
              { l: '2026 %ile', v: `${displayPct}%`, accent: true },
              { l: 'Est. CRL', v: displayCrl },
              { l: 'Accuracy', v: '84%' },
              { l: 'Negatives', v: '−7' },
              { l: 'Time', v: '2h 54m' },
            ].map((k) => (
              <div
                key={k.l}
                className="rounded-lg border border-slate-200/80 bg-white/95 px-2 py-1.5 text-center shadow-xs dark:border-white/10 dark:bg-slate-800/90"
              >
                <div className="truncate text-[8.5px] text-slate-500 dark:text-slate-400">{k.l}</div>
                <div
                  className={`font-mono text-[10.5px] font-bold tabular-nums transition-colors ${
                    k.accent
                      ? 'text-blue-700 dark:text-blue-300'
                      : 'text-slate-800 dark:text-slate-100'
                  }`}
                >
                  {k.v}
                </div>
              </div>
            ))}
          </div>

          {/* Animated What-If Recovery Slider */}
          <div className="rounded-xl border border-blue-200/80 bg-white/95 p-3 shadow-xs dark:border-blue-500/30 dark:bg-slate-800/90">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-[10.5px] font-bold text-slate-800 dark:text-slate-100">
                What-If Recovery Simulator
              </span>
              <span className="font-mono text-[10.5px] font-bold text-emerald-700 tabular-nums dark:text-emerald-300">
                98.4%ile → {displayPct}%ile
              </span>
            </div>
            <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-slate-200/90 dark:bg-slate-700">
              <div
                className="h-full rounded-full bg-gradient-to-r from-blue-500 to-emerald-500 transition-all duration-500"
                style={{ width: `${30 + sliderStep * 30}%` }}
              />
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[9.5px] text-slate-500 dark:text-slate-400 tabular-nums">
              <span>Recover +{recoveredMarks} silly marks</span>
              <span>CRL {displayCrl}</span>
            </div>
          </div>

          {/* 15-Min Debrief Pill */}
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[10.5px] font-bold text-indigo-700 dark:border-indigo-500/35 dark:bg-indigo-500/20 dark:text-indigo-300">
              <Zap className="h-3 w-3 fill-current" />
              15-Min Debrief
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[9.5px] font-semibold text-rose-700 dark:bg-rose-500/20 dark:text-rose-300">
              <Play className="h-2.5 w-2.5 fill-current" />
              Watch Video Timestamp
            </span>
          </div>
        </div>
      )}
    </div>
  );
};

/* --------------------------------------------------------------------------
   Slide 5: Study Reader & Blank Recall
   -------------------------------------------------------------------------- */
const SlideReaderRecallPreview: React.FC = () => {
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    const t = window.setInterval(() => {
      setPhase((p) => (p + 1) % 3);
    }, 1700);
    return () => window.clearInterval(t);
  }, []);

  const methodTab = phase === 2 ? 'Shortcut' : 'Textbook';
  const revealed = phase >= 1;

  return (
    <div className="ob-stage-inner grid grid-cols-1 gap-3 sm:grid-cols-2">
      {/* Left: Study Reader */}
      <div className="flex flex-col justify-between gap-2 rounded-xl border border-slate-200/80 bg-white/95 p-3 shadow-xs dark:border-white/10 dark:bg-slate-800/90">
        <div className="flex flex-1 flex-col">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-violet-700 dark:text-violet-300">
              <BookOpen className="h-3 w-3" />
              Study Reader
            </span>
            <span className="font-mono text-[9px] text-slate-400">PYQ 12 / 40</span>
          </div>
          <p className="my-auto text-[10.5px] leading-relaxed text-slate-700 dark:text-slate-200">
            Find the focal length of an equiconvex lens of refractive index μ = 1.5 and radius R.
          </p>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center gap-1">
            {(['Textbook', 'Shortcut'] as const).map((tab) => (
              <span
                key={tab}
                className={`rounded-full px-2 py-0.5 text-[9.5px] font-semibold transition-all ${
                  methodTab === tab
                    ? 'bg-violet-100 text-violet-700 dark:bg-violet-500/25 dark:text-violet-200'
                    : 'bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-400'
                }`}
              >
                {tab}
              </span>
            ))}
          </div>
          <div
            className={`rounded-lg border border-slate-200/80 bg-slate-50/90 px-2.5 py-1.5 font-mono text-[10px] text-slate-700 transition-opacity duration-300 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-200 ${
              phase === 0 ? 'opacity-65' : 'opacity-100'
            }`}
          >
            {phase === 0
              ? 'View Solution'
              : methodTab === 'Textbook'
                ? '1/f = (1.5 − 1)(2/R) ⇒ f = R'
                : 'Trick: μ=1.5 ⇒ f = R directly'}
          </div>
        </div>
      </div>

      {/* Right: Blank Recall (Warm Lined Notebook Paper #fffdf7) */}
      <div className="ob-notebook-card flex flex-col justify-between gap-2 rounded-xl border border-amber-200/90 p-3 pl-6 shadow-xs">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-bold text-amber-900/90">Blank Recall</span>
          <kbd
            className={`rounded border px-1.5 py-0.5 font-mono text-[9px] font-bold transition-all ${
              phase === 1
                ? 'scale-95 border-blue-500 bg-blue-600 text-white shadow-sm'
                : 'border-amber-300 bg-white/90 text-amber-900'
            }`}
          >
            Space
          </kbd>
        </div>

        <div className="my-auto text-center">
          <div className="text-[10.5px] font-semibold text-slate-700">
            Lens Maker&apos;s Formula
          </div>
          <div
            className={`mt-1.5 rounded-lg px-2 py-1.5 font-mono text-[11px] font-bold transition-all duration-300 ${
              revealed
                ? 'scale-100 bg-white/85 text-blue-900 opacity-100 shadow-xs'
                : 'scale-95 bg-amber-100/70 text-amber-800/70 opacity-85'
            }`}
          >
            {revealed ? '1/f = (μ − 1)(1/R₁ − 1/R₂)' : 'Recall on rough paper…'}
          </div>
        </div>

        <div className="flex items-center justify-center gap-2">
          <span className="rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[9.5px] font-semibold text-rose-700">
            Forgot
          </span>
          <span
            className={`rounded-full border px-2.5 py-0.5 text-[9.5px] font-semibold transition-all ${
              revealed
                ? 'border-emerald-300 bg-emerald-100 text-emerald-800 shadow-xs'
                : 'border-emerald-200 bg-emerald-50 text-emerald-700'
            }`}
          >
            Got It ✓
          </span>
        </div>
      </div>
    </div>
  );
};

/* --------------------------------------------------------------------------
   Slide 6: ★ Starred Questions & ⚡ Quick Revise
   -------------------------------------------------------------------------- */
const SlideStarredQuickRevisePreview: React.FC = () => {
  const [pasted, setPasted] = useState(false);

  useEffect(() => {
    const t = window.setInterval(() => {
      setPasted((p) => !p);
    }, 2000);
    return () => window.clearInterval(t);
  }, []);

  return (
    <div className="ob-stage-inner grid grid-cols-1 gap-3 sm:grid-cols-2">
      {/* Left: Starred Questions */}
      <div className="flex flex-col justify-start gap-2.5 rounded-xl border border-slate-200/80 bg-white/95 p-3 shadow-xs dark:border-white/10 dark:bg-slate-800/90">
        <div className="flex items-center justify-between gap-1.5">
          <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-amber-700 dark:text-amber-300">
            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
            Starred (3)
          </span>
          <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[9.5px] font-bold text-white shadow-xs">
            Attempt Starred
          </span>
        </div>

        <div className="my-auto flex flex-col gap-2">
          {[
            { q: 'Q14 · Electrostatics', tag: 'PYQ 2024' },
            { q: 'Q07 · Aldol Mechanism', tag: 'Organic' },
            { q: 'Q21 · King Rule Integral', tag: 'Maths' },
          ].map((item) => (
            <div
              key={item.q}
              className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/75 bg-slate-50/80 px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-900/50"
            >
              <span className="truncate text-[10px] font-semibold text-slate-800 dark:text-slate-100">
                {item.q}
              </span>
              <span className="shrink-0 text-[9px] text-slate-500 dark:text-slate-400">
                {item.tag}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Right: Quick Revise with Ctrl + V drop */}
      <div className="flex flex-col justify-between gap-2 rounded-xl border border-slate-200/80 bg-white/95 p-3 shadow-xs dark:border-white/10 dark:bg-slate-800/90">
        <div className="flex items-center justify-between gap-1.5">
          <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-indigo-700 dark:text-indigo-300">
            <Zap className="h-3.5 w-3.5 fill-current" />
            Quick Revise
          </span>
          <div className="inline-flex items-center gap-1">
            <kbd
              className={`rounded border px-1.5 py-0.5 font-mono text-[9px] font-bold transition-all ${
                pasted
                  ? 'scale-95 border-indigo-500 bg-indigo-600 text-white'
                  : 'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-200'
              }`}
            >
              Ctrl+V
            </kbd>
          </div>
        </div>

        <div className="grid flex-1 grid-cols-2 gap-1.5">
          <div className="rounded-lg border border-slate-200/75 bg-indigo-50/60 p-2 dark:border-indigo-500/25 dark:bg-indigo-500/10">
            <div className="text-[9px] font-bold text-indigo-700 dark:text-indigo-300">PHY</div>
            <div className="mt-1 font-mono text-[9.5px] font-semibold text-slate-800 dark:text-slate-100">
              v_rms = √(3RT/M)
            </div>
          </div>

          <div
            className={`flex flex-col justify-between rounded-lg border p-2 transition-all duration-300 ${
              pasted
                ? 'ob-pop-in border-emerald-300 bg-emerald-50/85 shadow-xs dark:border-emerald-500/40 dark:bg-emerald-500/15'
                : 'border-dashed border-slate-300 bg-slate-50/70 dark:border-slate-600 dark:bg-slate-900/40'
            }`}
          >
            {pasted ? (
              <>
                <div className="text-[9px] font-bold text-emerald-700 dark:text-emerald-300">
                  PASTED ✓
                </div>
                <div className="mt-1 font-mono text-[9.5px] font-semibold text-slate-800 dark:text-slate-100">
                  ΔG = ΔH − TΔS
                </div>
              </>
            ) : (
              <div className="my-auto flex flex-col items-center gap-1 text-center text-[9px] text-slate-400">
                <ClipboardPaste className="h-3.5 w-3.5" />
                <span>Paste image</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

/* --------------------------------------------------------------------------
   Slide Definitions
   -------------------------------------------------------------------------- */
interface SlideDef {
  title: string;
  body: React.ReactNode;
  hint: string;
  renderStage: () => React.ReactNode;
}

const SLIDES: SlideDef[] = [
  {
    title: 'Optional Google Sign-In & Cloud Sync',
    body: (
      <>
        Start practicing right away with zero login—or click <strong>Sign In</strong> in the
        top-right to sync your test history, starred questions, and Quick Revise across laptop and
        phone.
      </>
    ),
    hint: 'Tip: Everything also saves locally in your browser when offline.',
    renderStage: () => <SlideSyncPreview />,
  },
  {
    title: 'Organized Subject Folders & ⌘K Search',
    body: (
      <>
        Every chapter and mock is organized cleanly by subject and type. Click any subject
        folder—or press <strong>⌘K</strong> anytime to jump straight to a test.
      </>
    ),
    hint: 'Tip: Click Physics inside the preview above to peek at its subfolders.',
    renderStage: () => <SlideFoldersPreview />,
  },
  {
    title: 'Native NTA CBT Test Screen',
    body: (
      <>
        Authentic NTA CBT interface with zero-drift timers, all 5 palette states, and 1-click{' '}
        <strong>★ Star</strong> to save tricky questions mid-test.
      </>
    ),
    hint: 'Tip: Timer stays accurate even if you switch tabs or reload.',
    renderStage: () => <SlideCbtPreview />,
  },
  {
    title: 'Smart Result UI: Practice vs. Full-Mock Forensics',
    body: (
      <>
        Chapter drills give you a clean, distraction-free result screen. Full 300-mark Mocks unlock{' '}
        <strong>2026 Shift Percentiles</strong>, <strong>What-If Rank Sliders</strong>,{' '}
        <strong>15-Min Debrief</strong>, and <strong>▶ Watch Video</strong> timestamps.
      </>
    ),
    hint: 'Interactive preview: Tap Practice Result or Full-Mock Forensics above.',
    renderStage: () => <SlideResultPreview />,
  },
  {
    title: 'Study Reader & Blank Recall',
    body: (
      <>
        Use <strong>Study Reader</strong> for distraction-free PYQ packs with multi-method
        solutions, and <strong>Recall</strong> for active rough-paper formula flashcards.
      </>
    ),
    hint: 'Tip: Press Space in Recall to flip formulas after testing yourself.',
    renderStage: () => <SlideReaderRecallPreview />,
  },
  {
    title: '★ Starred Questions & ⚡ Quick Revise',
    body: (
      <>
        Reattempt all your <strong>★ Starred</strong> questions in one click, and press{' '}
        <strong>Ctrl+V</strong> inside <strong>⚡ Quick Revise</strong> to paste last-minute formulas
        or screenshots.
      </>
    ),
    hint: 'Tip: You can replay this guide anytime from the ? icon in the top bar.',
    renderStage: () => <SlideStarredQuickRevisePreview />,
  },
];

export const OnboardingTour: React.FC<OnboardingTourProps> = ({
  open,
  initialSlide = 0,
  onComplete,
  onSkip,
  onCloseEscape,
}) => {
  const [slideIndex, setSlideIndex] = useState(() =>
    clampTourSlideIndex(initialSlide, TOUR_SLIDE_COUNT),
  );
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      setSlideIndex(clampTourSlideIndex(initialSlide, TOUR_SLIDE_COUNT));
      window.setTimeout(() => dialogRef.current?.focus(), 0);
    }
  }, [open, initialSlide]);

  const goPrev = useCallback(() => {
    setSlideIndex((i) => clampTourSlideIndex(i - 1, TOUR_SLIDE_COUNT));
  }, []);

  const goNext = useCallback(() => {
    setSlideIndex((i) => clampTourSlideIndex(i + 1, TOUR_SLIDE_COUNT));
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseEscape();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (slideIndex < TOUR_SLIDE_COUNT - 1) goNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (slideIndex > 0) goPrev();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, slideIndex, goNext, goPrev, onCloseEscape]);

  if (!open) return null;

  const slide = SLIDES[slideIndex] || SLIDES[0];
  const isFirst = slideIndex === 0;
  const isLast = slideIndex === TOUR_SLIDE_COUNT - 1;

  return (
    <div
      className="ob-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCloseEscape();
      }}
      data-testid="onboarding-tour-backdrop"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="onboarding-tour-title"
        className="ob-modal w-full max-w-2xl outline-none"
        data-testid="onboarding-tour-modal"
      >
        {/* Header row: counter + Skip / Close */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200/70 px-5 py-3 dark:border-white/10">
          <div className="flex items-center gap-2.5">
            <span className="font-mono text-xs font-semibold text-blue-700 tabular-nums dark:text-blue-300">
              {slideIndex + 1} / {TOUR_SLIDE_COUNT}
            </span>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Quick Visual Guide
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onSkip}
              className="rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-500 transition-colors hover:bg-slate-200/60 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-700/60 dark:hover:text-slate-100"
            >
              Skip
            </button>
            <button
              type="button"
              onClick={onCloseEscape}
              aria-label="Close visual guide"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-200/60 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-700/60 dark:hover:text-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body: Top ~60% Live Animated Mini-UI Stage + Bottom ~40% Copy */}
        <div className="flex flex-col gap-4 p-5">
          <div className="ob-stage rounded-2xl border border-slate-200/80 bg-gradient-to-br from-slate-50 to-blue-50/70 p-4 overflow-hidden dark:border-white/10 dark:from-slate-900 dark:to-slate-800/80">
            <div key={slideIndex} className="ob-slide-enter h-full">
              {slide.renderStage()}
            </div>
          </div>

          <div className="flex min-h-[104px] flex-col justify-center gap-1.5 px-1">
            <h2
              id="onboarding-tour-title"
              className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 sm:text-xl"
              style={{ textWrap: 'balance' }}
            >
              {slide.title}
            </h2>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {slide.body}
            </p>
            <p className="mt-0.5 text-xs font-medium text-slate-400 dark:text-slate-400">
              {slide.hint}
            </p>
          </div>
        </div>

        {/* Footer: Progress dots + Back / Next / Got it, Let's Study ✓ */}
        <div className="flex items-center justify-between gap-3 border-t border-slate-200/70 bg-white/50 px-5 py-3.5 dark:border-white/10 dark:bg-slate-900/40">
          <div className="flex items-center gap-1.5" role="tablist" aria-label="Tour slides">
            {SLIDES.map((s, idx) => {
              const active = idx === slideIndex;
              return (
                <button
                  key={s.title}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={`Go to slide ${idx + 1}: ${s.title}`}
                  onClick={() => setSlideIndex(idx)}
                  className={`h-2 rounded-full transition-all duration-200 ${
                    active
                      ? 'w-6 bg-blue-600 dark:bg-blue-400'
                      : 'w-2 bg-slate-300 hover:bg-slate-400 dark:bg-slate-600 dark:hover:bg-slate-500'
                  }`}
                />
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={goPrev}
              disabled={isFirst}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-slate-200/90 bg-white/85 px-3.5 text-xs font-semibold text-slate-700 transition-all hover:bg-white disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/15 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back</span>
            </button>

            {isLast ? (
              <button
                type="button"
                onClick={onComplete}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-blue-600 px-4 text-xs font-bold text-white shadow-md shadow-blue-600/20 transition-all hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-400"
                data-testid="onboarding-finish-btn"
              >
                <span>Got it, Let&apos;s Study ✓</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={goNext}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-blue-600 px-4 text-xs font-bold text-white shadow-md shadow-blue-600/20 transition-all hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-400"
                data-testid="onboarding-next-btn"
              >
                <span>Next</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
