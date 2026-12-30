import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  X,
  ArrowLeft,
  ArrowRight,
  Check,
  Maximize2,
  Eye,
  Compass,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  Target,
} from 'lucide-react';
import {
  TOUR_SLIDE_COUNT,
  GUIDE_PHASES,
  clampTourSlideIndex,
  getGuidePhaseForStep,
} from '../lib/onboarding-helpers';

export interface OnboardingTourProps {
  open: boolean;
  initialSlide?: number;
  onComplete: () => void;
  onSkip: () => void;
  onCloseEscape: () => void;
}

interface GuideShot {
  id: string;
  label: string;
  src: string;
  alt: string;
  caption: string;
}

interface GuidePoint {
  title: string;
  detail: string;
}

interface GuideStepDef {
  id: string;
  badge: string;
  shortTitle: string;
  title: string;
  summary: string;
  shots: GuideShot[];
  whatYouSee: GuidePoint[];
  howToUse: string[];
  proTip: string;
  footnote?: string;
}

const GUIDE_STEPS: readonly GuideStepDef[] = [
  {
    id: 'home',
    badge: 'Start · Library & Sync',
    shortTitle: 'Home & ⌘K',
    title: 'Home Library, Sign-In & ⌘K Instant Search',
    summary:
      'Study Hub khulte hi sab subjects clean folders me milte hain — bina kisi login ke seedha practice shuru karo.',
    shots: [
      {
        id: 'home-main',
        label: 'Home Library',
        src: '/assets/guide/01-home.jpg',
        alt: 'Study Hub Home Library showing 5 subject folders, search bar, and top navigation pills',
        caption:
          '5 Subject Folders, upar Quick Nav pills (Starred, Quick Revise, Mistakes), aur top-right pe optional Sign In + ? Guide button.',
      },
    ],
    whatYouSee: [
      {
        title: '5 Organized Subject Folders',
        detail:
          'Physics, Organic, Physical & Inorganic, Maths, aur Full Mocks — har folder ke andar strict type subfolders (Test Papers, KPPs, Study Reader, Recall) alag rehte hain.',
      },
      {
        title: 'Top Bar Shortcuts & Optional Sign In',
        detail:
          'Starred, Quick Revise, aur Mistakes ek click door hain. Google Sign In karoge to laptop aur phone pe history, stars, aur cards auto-sync ho jayenge.',
      },
      {
        title: '⌘K Instant Search',
        detail:
          'Folder browse karne ka man nahi hai? Seedha ⌘K (Windows: Ctrl+K) dabao, chapter ya mock ka naam likho aur jump karo.',
      },
    ],
    howToUse: [
      'Pehle din bina Sign In kiye koi bhi KPP ya Mock open karo — sab local IndexedDB me safe save hota hai.',
      'Jab multi-device sync chahiye tab top-right Sign In button se Google connect kar lo.',
      'Is guide ko baad me kabhi bhi top-right ke "?" icon se replay kar sakte ho.',
    ],
    proTip:
      'Daily routine simple rakho: Home pe agar "Due Mistakes Today" pill dikhe, to naya mock dene se pehle usko 10 min me clear karo.',
  },
  {
    id: 'briefing',
    badge: 'Start · Pre-Exam Briefing',
    shortTitle: 'Mock Briefing',
    title: 'Full-Mock Briefing: Bina Bias, Seedha NTA Order',
    summary:
      'Paper start karne se pehle real exam jaisa neutral briefing milta hai — koi spoiler nahi, koi distraction nahi.',
    shots: [
      {
        id: 'briefing-main',
        label: 'Shift Briefing',
        src: '/assets/guide/02-briefing.jpg',
        alt: 'Full-Mock Shift and Paper Briefing screen with no difficulty tag and Mathematics selected as default starting subject',
        caption:
          'Clean 5-card shift briefing (Difficulty Tag intentionally hidden hai taaki paper se pehle bias na bane) aur Mathematics default NTA order me selected hai.',
      },
    ],
    whatYouSee: [
      {
        title: 'No Difficulty Tag Spoiler',
        detail:
          'Exam shuru hone se pehle Shift ka difficulty tag hide rakha jaata hai — bilkul real NTA center jaisa. Difficulty aur cutoff post-exam Report me unlock hote hain.',
      },
      {
        title: 'Default NTA Order: Maths → Physics → Chem',
        detail:
          'Paper by default Mathematics se khulta hai jaisa NTA interface me hota hai, lekin agar tumhara routine Physics ya Chemistry pehle hai to yahan se switch kar sakte ho.',
      },
      {
        title: 'Strict 180-Min Simulation Rules',
        detail:
          'Single countdown timer, zero pause button, aur 00:00:00 pe hard auto-submit. "Answered & Marked for Review" hamesha evaluate hota hai.',
      },
    ],
    howToUse: [
      'Real mock mindset ke liye "Enter Fullscreen" click karo aur 3 ghante uninterrupted baitho.',
      'Apna fixed starting subject choose karo (ya default Mathematics hi rakho) aur "Begin Exam →" dabao.',
    ],
    proTip:
      'Apne har 3rd mock me starting subject fixed rakhna — tabhi Tab 3 ke Forensics me sahi stamina aur strategy pattern banega.',
  },
  {
    id: 'exam',
    badge: 'Start · Live CBT Engine',
    shortTitle: 'CBT Exam',
    title: 'Native NTA CBT Exam Screen & 5-State Palette',
    summary:
      'Real exam hall wala interface — crisp KaTeX math, zero-drift timer, aur live question tagging.',
    shots: [
      {
        id: 'exam-main',
        label: 'Live NTA CBT',
        src: '/assets/guide/03-exam.jpg',
        alt: 'Native NTA CBT exam screen showing countdown timer, Mathematics question with KaTeX math, Star toggle, and 5-state palette',
        caption:
          'Top bar me exact countdown timer, center me crisp question card with ★ Star button, aur right side pe real 5-state NTA Question Palette.',
      },
    ],
    whatYouSee: [
      {
        title: 'Zero-Drift Countdown Timer',
        detail:
          'Agar tab switch ho ya page reload ho jaye, timer apne real timestamp se sync rehta hai — 1 second bhi galat nahi hota.',
      },
      {
        title: 'All 5 Authentic NTA Palette States',
        detail:
          'Not Visited (grey), Not Answered (red), Answered (green), Marked for Review (purple), aur Answered & Marked (purple with green dot — graded in score!).',
      },
      {
        title: '1-Click ★ Star Mid-Test',
        detail:
          'Koi question tricky ya concept-heavy lage? Test ke beech me hi ★ Star dabao — exam ke baad woh Starred library me ready milega.',
      },
    ],
    howToUse: [
      'Round-1 me sirf easy/sure-shot questions solve karke "Save & Next" karo.',
      'Calculative ya doubt wale questions ko "Mark for Review & Next" karo taaki Round-2 me turant mil jayein.',
      'Focus-Safe guarantee: live exam ke dauran koi onboarding banner ya popup kabhi nahi aata.',
    ],
    proTip:
      'Kisi question pe ego mat lagao — 2 minute me flow na bane to skip karke aage badho. Report ka Tab 3 batayega exact kitna time waste hua.',
  },
  {
    id: 'report-verdict',
    badge: 'Full-Mock Report · Tab 1 of 4',
    shortTitle: 'Tab 1: Verdict',
    title: 'Tab 1 — Verdict, 2026 Shift %ile & What-If Simulator',
    summary:
      'Submit hote hi sirf marks nahi — seedha realistic Rank, Shift Cutoff, Top-3 Fixes aur live "What-If" recovery score milta hai.',
    shots: [
      {
        id: 'verdict-top',
        label: 'Scoreboard & Prescription',
        src: '/assets/guide/04-report-verdict.jpg',
        alt: 'Full-Mock report Tab 1 showing 6-KPI pinned bar, 30-Second Post-Mock Prescription, and 2026 Shift Scoreboard with cutoffs',
        caption:
          'Upar 6-KPI pinned bar (165/300, 99.23%ile, ~11,846 CRL, 75% Acc, -15 Neg, +103 Recoverable), beech me Top 3 Moves, aur neeche 2026 Shift Scoreboard + Category Cutoffs.',
      },
      {
        id: 'verdict-whatif',
        label: 'What-If Sliders',
        src: '/assets/guide/04b-report-whatif.jpg',
        alt: 'Interactive What-If Recovery Simulator dynamically increasing score, percentile, and CRL ranks recovered',
        caption:
          'Live What-If Simulator: Silly errors zero karo, wild guesses hatao, ya skipped easy Qs capture karo — score, %ile aur CRL ranks real-time jump karte hain!',
      },
    ],
    whatYouSee: [
      {
        title: '6-KPI Pinned Summary Bar',
        detail:
          'Score/Max, 2026 Shift %ile, Est. CRL Rank, Accuracy %, Net Negatives, aur sabse zaroori: Recoverable Marks (+103 matlab itna score haath me tha!).',
      },
      {
        title: '30-Second Post-Mock Prescription',
        detail:
          'Report automatically 3 sabse high-leverage moves nikaalti hai — Fastest +15 Marks, #1 Bleed Cause, aur Top Bleeder Topic. Seedha "Review these questions ↗" click karo.',
      },
      {
        title: '2026 Shift Scoreboard & Category Cutoffs',
        detail:
          'UR, EWS, OBC-NCL, SC, ST ke live qualification status + "Next: 99.5%ile in +14 marks (~3 Qs)" chip se agle mock ka concrete target set hota hai.',
      },
    ],
    howToUse: [
      'Pehle 30-Second Prescription ke 3 cards padho — poori report ka nichod yahin hai.',
      '"What-If Sliders" sub-tab dekho: check karo agar sirf silly mistakes hata dete to kitni rank upar jaati.',
      'Top-right "PDF" se report print/export karo, ya "Start 15-Min Debrief" se quick review shuru karo.',
    ],
    proTip:
      'What-If me sirf 10–15 realistic recoverable marks slider se badhao — wahi agle mock ka achievable +12 marks target hai.',
  },
  {
    id: 'report-matrix',
    badge: 'Full-Mock Report · Tab 2 of 4',
    shortTitle: 'Tab 2: Matrix',
    title: 'Tab 2 — Subject × Difficulty Heatmap & Action Buckets',
    summary:
      'Sirf "Maths weak hai" bolne se marks nahi badhte. Tab 2 exact batata hai kaun sa chapter aur kaun si difficulty bleed kar rahi hai.',
    shots: [
      {
        id: 'matrix-heatmap',
        label: 'Heatmap & Matrix',
        src: '/assets/guide/05-report-matrix.jpg',
        alt: 'Subject by Difficulty Heatmap and Subject and Section Matrix table',
        caption:
          '3×3 Subject × Difficulty Heatmap (Easy / Mod / Tough) aur Subject & Section Matrix table — MCQ vs Numerical ke exact accuracy & time breakdown ke saath.',
      },
      {
        id: 'matrix-buckets',
        label: 'Action Buckets',
        src: '/assets/guide/05b-report-buckets.jpg',
        alt: 'Chapter Action Buckets showing Bleeders and Unclaimed Gold chapter lists',
        caption:
          'Auto-grouped Chapter Action Buckets: Bleeders (net ≤ 0 ya < 50% accuracy) aur Unclaimed Gold (skipped Easy/Moderate Qs) — kisi row pe click karke subtopics kholo.',
      },
    ],
    whatYouSee: [
      {
        title: 'Subject × Difficulty Heatmap',
        detail:
          'Ek glance me dikhta hai ki kya Easy questions Physics/Chem/Maths me chhoot rahe hain ya Tough questions pe zyada time ja raha hai.',
      },
      {
        title: 'Subject & Section Matrix Table',
        detail:
          'MCQ vs Numerical alag-alag compare karo — accuracy, net marks, avg time/Q, aur attempted ratio saamne hota hai.',
      },
      {
        title: '4 Auto-Categorized Chapter Buckets',
        detail:
          'Bleeders (marks kaate), Unclaimed Gold (easy chhode), Time Sinks (slow solve), aur Strongholds (steady marks). Har chapter row expand hoti hai!',
      },
    ],
    howToUse: [
      'Agle 3 din ke revision ke liye "Bleeders" ke top 2 chapters uthao aur unke weak subtopics dekho.',
      '"Unclaimed Gold" ke chapters sabse easy +marks dete hain — unke formulas pehle revise karo.',
    ],
    proTip:
      'Agar kisi subject ke Easy column me red/yellow cell dikh raha hai, to naye tough books kholne se pehle sirf us subject ke Easy PYQs fix karo.',
  },
  {
    id: 'report-forensics',
    badge: 'Full-Mock Report · Tab 3 of 4',
    shortTitle: 'Tab 3: Forensics',
    title: 'Tab 3 — Execution Forensics: Time, Tilt & Strategy',
    summary:
      'Yeh Study Hub ka sabse pro weapon hai — exam hall ke andar 0 se 180 minute tak tumhare dimaag ne kya galtiyan ki, sab expose karta hai.',
    shots: [
      {
        id: 'forensics-timeline',
        label: 'Timeline & Negatives',
        src: '/assets/guide/06b-report-forensics-deep.jpg',
        alt: 'Execution Forensics showing 0-180 Min Attempt Timeline Strip, Top 5 Sunk-Cost Questions, and Negative-Mark Classifier',
        caption:
          '0–180 Min Timeline Strip (red dots = galat cluster), Top 5 Sunk-Cost Questions (4m55s deke -1 mila!), aur Negative-Mark Classifier (Wild Guesses / Execution Slips / Ego Traps).',
      },
      {
        id: 'forensics-iq',
        label: 'IQ, Tilt & Switches',
        src: '/assets/guide/06c-report-iq-tilt.jpg',
        alt: 'Question Selection IQ score, Round-1 vs Round-2 Strategy Replay, Tilt Domino-Effect Detector, Hourly Stamina Split, and Answer-Switch Audit',
        caption:
          'Question Selection IQ (82/100), Round-1 vs Round-2 Strategy Replay, Tilt/Domino-Effect Detector (lagatar 4 wrongs), Hourly Stamina Split, aur Answer-Switch Audit.',
      },
    ],
    whatYouSee: [
      {
        title: '0–180 Min Timeline & Sunk-Cost Qs',
        detail:
          'Dekho kab subject switch kiya aur kahan red wrong-answer clusters aaye. Top 5 Sunk-Cost list exact Q number + time wasted vs ideal time batati hai.',
      },
      {
        title: 'Negative-Mark Classifier',
        detail:
          'Saare negatives 3 buckets me split hote hain: Wild Guesses (< 25s wrong), Execution Slips (sahi time me calc error), aur Ego Traps (> 1.5× ideal time deke wrong).',
      },
      {
        title: 'Selection IQ, Tilt Detector & Switch Audit',
        detail:
          'Selection IQ batata hai question chhootne aur lene ki samajh kaisi thi. Tilt Detector lagatar 3+ wrongs pakadta hai, aur Switch Audit dikhata hai answer change karne se R→W hua ya W→R.',
      },
    ],
    howToUse: [
      'Wild Guesses zyada hon to Rule banao: "bina solid elimination tukka band".',
      'Ego Traps zyada hon to Rule banao: "90s me hint na mile to Mark & move".',
      'Agar Tilt Streak dikhe to next mock me 2 lagatar mushkil Qs ke baad 10 second lambi saans leke easy Q dhundo.',
    ],
    proTip:
      'Swing value pe dhyaan do: 6 Ego Traps ka matlab sirf -6 negative nahi, ~30 marks ka total swing hota hai (+4 lost aur -1 penalty)!',
  },
  {
    id: 'report-review',
    badge: 'Full-Mock Report · Tab 4 of 4',
    shortTitle: 'Tab 4: Review',
    title: 'Tab 4 — Deep Review, Smart Filters & 15-Min Debrief',
    summary:
      'Ab 75 questions line se padhne ki zaroorat nahi — smart filter pills se seedha sirf kam-ki-chiz review karo aur Mistake Log me save karo.',
    shots: [
      {
        id: 'review-main',
        label: 'Deep Review (75)',
        src: '/assets/guide/07-report-review.jpg',
        alt: 'Deep Review tab showing smart filter pills, Export Mistake Log button, question cards with Save Concept, Star, and Mistake Log tags',
        caption:
          'Smart filter pills (Wrong 15, Unattempted Easy 7, Time Traps 20, Switched R→W 2, Tilt Streak 4), Export Mistake Log, Save Concept, ★ Star, aur MISTAKE LOG tagging.',
      },
    ],
    whatYouSee: [
      {
        title: 'Precision Smart Filter Pills',
        detail:
          'Sirf "Wrong", "Unattempted Easy", "Time Traps", "Switched (R→W)", "Tilt Streak", ya "Starred" filter karke laser-focused review karo.',
      },
      {
        title: '2-Step Active Reveal + Save Concept',
        detail:
          'Har question me pehle khud solve try karo, phir solution dekho. Ek click me ★ Star ya MISTAKE LOG tag lagao aur concept save karo.',
      },
      {
        title: '⚡ 15-Min Debrief & Mistake Log Export',
        detail:
          'Time kam ho to upar blue "Start 15-Min Debrief" button dabao — sirf top priority galtiyan fast flow me clear hoti hain. Export se offline Mistake Log bhi milta hai.',
      },
    ],
    howToUse: [
      'Mock ke same din "Start 15-Min Debrief" complete karo jab memory fresh ho.',
      'Unattempted Easy aur Switched (R→W) filter zaroor kholo — yahi free marks chhute hain.',
      'Har genuine mistake pe Mistake Log tag lagao taaki woh auto Mistake Vault me Schedule ho jaye.',
    ],
    proTip:
      'Review me har wrong question ka 1-line "kyun galat hua" rule likho — answer ratne se zyada mistake pattern yaad rakhna kaam aata hai.',
  },
  {
    id: 'mistake-vault',
    badge: 'Revision · Spaced Loop',
    shortTitle: 'Mistake Vault',
    title: 'Mistake Vault & 1 → 3 → 7 → 15 Day Revision Loop',
    summary:
      'Mock dene ka asli fayda tab hai jab wahi galti dobara na ho — Mistake Vault tumhari galtiyon ko smart spaced schedule me dalta hai.',
    shots: [
      {
        id: 'vault-main',
        label: 'Mistake Vault',
        src: '/assets/guide/08-mistake-vault.jpg',
        alt: 'Mistake Vault showing 1 to 3 to 7 to 15 day spaced repetition loop, Personal Rulebook, Schedule and Breakdown tabs',
        caption:
          'Mistake Vault: 1 → 3 → 7 → 15 day spaced loop, Personal Rulebook, Schedule & Breakdown tabs, aur subject/status filter pills.',
      },
    ],
    whatYouSee: [
      {
        title: 'Automatic 1 → 3 → 7 → 15 Day Loop',
        detail:
          'Saved mistakes auto schedule hoti hain — Day 1, Day 3, Day 7, aur Day 15 pe "Due Today" dikhengi taaki long-term memory pakki ho.',
      },
      {
        title: 'Personal Rulebook & Breakdown',
        detail:
          'Apne classic traps (sign error, unit conversion, formula swap) ko Rulebook me jama karo aur mock dene se pehle 2 min padho.',
      },
      {
        title: 'Clean Split: Practice Result vs Mock Report',
        detail:
          'Normal chapter drills aur KPPs pe lightweight 4-stat Practice Result (Score, Acc, Correct, Wrong + Attempt Wrong & Skipped) aata hai — no unnecessary clutter!',
      },
    ],
    howToUse: [
      'Roz subah Home pe "Due Mistakes Today" pill check karke unka mini re-test do.',
      'Re-test me sahi ho jaye to card next interval (3→7→15 day) pe promote ho jata hai.',
    ],
    proTip:
      'Sunday mock se 15 minute pehle sirf Personal Rulebook padh lo — 8 se 12 silly negative marks aise hi bach jaate hain.',
  },
  {
    id: 'revision-tools',
    badge: 'Revision · Active Tools',
    shortTitle: 'Reader & Recall',
    title: 'Study Reader, Blank Recall & ⚡ Quick Revise',
    summary:
      'Exam ke last week me PDF dhoondhne ka drama khatam — Study Hub ke 3 fast tools tumhara poora active revision loop close karte hain.',
    shots: [
      {
        id: 'tool-reader',
        label: 'Study Reader',
        src: '/assets/guide/10-study-reader.jpg',
        alt: 'Study Reader showing Biomolecules PYQ with Textbook and Shortcut solution tabs and Save Concept',
        caption:
          'Study Reader: Distraction-free PYQ reading mode — Textbook aur Shortcut solution tabs + 1-click Save Concept.',
      },
      {
        id: 'tool-recall-q',
        label: 'Blank Recall',
        src: '/assets/guide/11-blank-recall.jpg',
        alt: 'Blank Recall rough-paper prompt card for Rotational Motion Moment of Inertia Master Table',
        caption:
          'Blank Recall prompt: Pehle rough paper pe khud likho (active recall), phir Space dabake answer reveal karo.',
      },
      {
        id: 'tool-recall-a',
        label: 'Revealed Answer',
        src: '/assets/guide/11b-blank-recall-revealed.jpg',
        alt: 'Blank Recall revealed answer sheet with Yaad Rakhna hint, table, and Forgot Got It Easy rating pills',
        caption:
          'Revealed sheet: "Yaad Rakhna" hint + full master table + honest rating (Forgot / Got It ✓ / Easy) jisse weak formulas jaldi repeat hon.',
      },
      {
        id: 'tool-quick',
        label: 'Quick Revise',
        src: '/assets/guide/09-quick-revise.jpg',
        alt: 'Quick Revise card wall with Ctrl+V screenshot paste support and Physics Chemistry Maths filters',
        caption:
          'Quick Revise: Kahi bhi Ctrl+V dabake screenshot ya formula paste karo — Physics / Chem / Maths filter aur To Learn / Mastered toggle ke saath.',
      },
    ],
    whatYouSee: [
      {
        title: 'Study Reader (Textbook + Shortcut)',
        detail:
          'PYQs ko calm reading mode me padho — bina timer pressure ke. Multi-method tabs se Textbook concept aur exam Shortcut dono ek jagah.',
      },
      {
        title: 'Blank Recall (Rough-Paper Flashcards)',
        detail:
          'Blindly notes read karne ke bajaye prompt padhke rough paper pe likho, Space se flip karo, aur Forgot / Got It ✓ / Easy mark karo.',
      },
      {
        title: 'Quick Revise (Ctrl+V Screenshot Wall)',
        detail:
          'Notes, exception tables, ya tricky reaction ka screenshot lo aur Quick Revise me seedha Ctrl+V paste kar do — phone pe bhi synced milega!',
      },
    ],
    howToUse: [
      'Sub-tabs upar switch karke chaaro real tools dekho — zoom button se table aur formula close-up check kar sakte ho.',
      'Mock se pehle "To Learn" filter on karke sirf pending Quick Revise cards 10 min flip karo.',
    ],
    proTip:
      'Active Recall > Passive Reading. Ek Blank Recall sheet honestly likh lena 5 baar notes highlight karne se better hai. All the best!',
    footnote:
      'Is full guide ko kabhi bhi top-right ke "?" icon se dobara open kar sakte ho. Home banner ab hide rahega.',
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
  const [shotIndex, setShotIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      setSlideIndex(clampTourSlideIndex(initialSlide, TOUR_SLIDE_COUNT));
      setShotIndex(0);
      setLightboxOpen(false);
      window.setTimeout(() => dialogRef.current?.focus(), 0);
    } else {
      setLightboxOpen(false);
    }
  }, [open, initialSlide]);

  useEffect(() => {
    if (panelRef.current) panelRef.current.scrollTop = 0;
  }, [slideIndex]);

  const goToStep = useCallback((index: number) => {
    setSlideIndex(clampTourSlideIndex(index, TOUR_SLIDE_COUNT));
    setShotIndex(0);
  }, []);

  const goPrev = useCallback(() => {
    setSlideIndex((i) => clampTourSlideIndex(i - 1, TOUR_SLIDE_COUNT));
    setShotIndex(0);
  }, []);

  const goNext = useCallback(() => {
    setSlideIndex((i) => clampTourSlideIndex(i + 1, TOUR_SLIDE_COUNT));
    setShotIndex(0);
  }, []);

  const activeStep = GUIDE_STEPS[slideIndex] || GUIDE_STEPS[0];
  const activeShot = activeStep.shots[shotIndex] || activeStep.shots[0];

  // Preload current step's sub-shots and next step's lead shot when guide is open so transitions stay instant.
  useEffect(() => {
    if (!open) return;
    const urls = new Set<string>(activeStep.shots.map((s) => s.src));
    const nextStep = GUIDE_STEPS[slideIndex + 1];
    if (nextStep?.shots[0]) urls.add(nextStep.shots[0].src);
    urls.forEach((src) => {
      const img = new window.Image();
      img.src = src;
    });
  }, [open, slideIndex, activeStep]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (lightboxOpen) {
          // Always close fullscreen zoom first without dismissing the whole guide.
          setLightboxOpen(false);
        } else {
          onCloseEscape();
        }
        return;
      }
      if (lightboxOpen) {
        if (e.key === 'ArrowRight' && activeStep.shots.length > 1) {
          e.preventDefault();
          setShotIndex((s) => (s + 1) % activeStep.shots.length);
        } else if (e.key === 'ArrowLeft' && activeStep.shots.length > 1) {
          e.preventDefault();
          setShotIndex((s) => (s - 1 + activeStep.shots.length) % activeStep.shots.length);
        }
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (slideIndex < TOUR_SLIDE_COUNT - 1) goNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (slideIndex > 0) goPrev();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, lightboxOpen, slideIndex, activeStep.shots.length, goNext, goPrev, onCloseEscape]);

  if (!open) return null;

  const activePhase = getGuidePhaseForStep(slideIndex);
  const isFirst = slideIndex === 0;
  const isLast = slideIndex === TOUR_SLIDE_COUNT - 1;

  return (
    <div
      className="ob-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !lightboxOpen) onCloseEscape();
      }}
      data-testid="onboarding-tour-backdrop"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="onboarding-tour-title"
        className="ob-modal ob-guide-modal outline-none"
        data-testid="onboarding-tour-modal"
      >
        {/* Top Header Bar: Phase Tabs + Step Counter + Skip / Close */}
        <header className="ob-guide-header">
          <div className="ob-guide-header-left">
            <span className="ob-step-counter tabular-nums" data-testid="onboarding-step-counter">
              {slideIndex + 1} / {TOUR_SLIDE_COUNT}
            </span>
            <nav className="ob-phase-tabs" aria-label="Guide sections">
              {GUIDE_PHASES.map((phase) => {
                const isActive = phase.id === activePhase.id;
                return (
                  <button
                    key={phase.id}
                    type="button"
                    onClick={() => goToStep(phase.startIndex)}
                    className={`ob-phase-tab ${isActive ? 'is-active' : ''}`}
                    aria-current={isActive ? 'step' : undefined}
                    data-testid={`onboarding-phase-${phase.id}`}
                  >
                    {phase.label}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="ob-guide-header-right">
            <span className="ob-lang-chip">Hinglish Guide</span>
            <button
              type="button"
              onClick={onSkip}
              className="ob-header-skip-btn"
              data-testid="onboarding-skip-btn"
            >
              Skip
            </button>
            <button
              type="button"
              onClick={onCloseEscape}
              aria-label="Close visual guide"
              className="ob-header-close-btn"
              data-testid="onboarding-close-btn"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Main 2-Column Widescreen Body */}
        <div key={activeStep.id} className="ob-guide-body ob-slide-enter">
          {/* LEFT (~65%): Big Real Screenshot Stage + Sub-View Tabs + Zoom */}
          <section className="ob-shot-column" aria-label="App screenshot preview">
            <div className="ob-shot-toolbar">
              {activeStep.shots.length > 1 ? (
                <div
                  className="ob-shot-tabs"
                  role="tablist"
                  aria-label="Screenshot views for this step"
                >
                  {activeStep.shots.map((shot, idx) => {
                    const selected = idx === shotIndex;
                    return (
                      <button
                        key={shot.id}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        onClick={() => setShotIndex(idx)}
                        className={`ob-shot-tab ${selected ? 'is-active' : ''}`}
                        data-testid={`onboarding-shot-tab-${idx}`}
                      >
                        {shot.label}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <span className="ob-shot-label-pill">
                  <Eye className="h-3.5 w-3.5" />
                  <span>Real App Screenshot · {activeShot.label}</span>
                </span>
              )}

              <button
                type="button"
                onClick={() => setLightboxOpen(true)}
                className="ob-zoom-btn"
                aria-label="Open fullscreen zoom"
                data-testid="onboarding-zoom-btn"
              >
                <Maximize2 className="h-3.5 w-3.5" />
                <span>Zoom Fullscreen</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setLightboxOpen(true)}
              className="ob-shot-frame"
              aria-label={`Zoom screenshot: ${activeShot.label}`}
              data-testid="onboarding-shot-frame"
            >
              <img
                key={activeShot.src}
                src={activeShot.src}
                alt={activeShot.alt}
                decoding="async"
                className="ob-shot-img"
              />
              <span className="ob-shot-zoom-hint" aria-hidden="true">
                <Maximize2 className="h-3.5 w-3.5" />
                <span>Click to zoom</span>
              </span>
            </button>

            <p className="ob-shot-caption">{activeShot.caption}</p>
          </section>

          {/* RIGHT (~35%): Structured Hinglish Walkthrough Panel */}
          <aside ref={panelRef} className="ob-guide-panel" aria-label="Step explanation">
            <div className="ob-panel-badge-row">
              <span className="ob-panel-badge">{activeStep.badge}</span>
            </div>

            <h2 id="onboarding-tour-title" className="ob-panel-title">
              {activeStep.title}
            </h2>
            <p className="ob-panel-summary">{activeStep.summary}</p>

            {/* Kya dikhta hai */}
            <div className="ob-panel-card">
              <div className="ob-panel-card-head">
                <Eye className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                <span>Kya dikhta hai</span>
              </div>
              <ul className="ob-feature-list">
                {activeStep.whatYouSee.map((item) => (
                  <li key={item.title} className="ob-feature-item">
                    <span className="ob-feature-title">{item.title}</span>
                    <span className="ob-feature-detail">{item.detail}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Kaise use karein */}
            <div className="ob-panel-card">
              <div className="ob-panel-card-head">
                <Compass className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                <span>Kaise use karein</span>
              </div>
              <ol className="ob-action-list">
                {activeStep.howToUse.map((line, i) => (
                  <li key={line} className="ob-action-item">
                    <span className="ob-action-num tabular-nums">{i + 1}</span>
                    <span>{line}</span>
                  </li>
                ))}
              </ol>
            </div>

            {/* Pro Tip */}
            <div className="ob-protip-box">
              <div className="ob-protip-head">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Pro Tip</span>
              </div>
              <p className="ob-protip-text">{activeStep.proTip}</p>
            </div>

            {activeStep.footnote && (
              <p className="ob-panel-footnote">
                <Target className="h-3.5 w-3.5 shrink-0" />
                <span>{activeStep.footnote}</span>
              </p>
            )}
          </aside>
        </div>

        {/* Bottom Footer: Step Strip + Back / Next / Done */}
        <footer className="ob-guide-footer">
          <div className="ob-step-dots" role="tablist" aria-label="Guide steps">
            {GUIDE_STEPS.map((s, idx) => {
              const active = idx === slideIndex;
              const phaseMatch = getGuidePhaseForStep(idx).id === activePhase.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={`Step ${idx + 1}: ${s.shortTitle}`}
                  title={`Step ${idx + 1}: ${s.shortTitle}`}
                  onClick={() => goToStep(idx)}
                  className={`ob-step-pill ${active ? 'is-active' : phaseMatch ? 'is-in-phase' : ''}`}
                >
                  <span className="tabular-nums">{idx + 1}</span>
                  <span className="ob-step-pill-label">{s.shortTitle}</span>
                </button>
              );
            })}
          </div>

          <div className="ob-footer-actions">
            <button
              type="button"
              onClick={goPrev}
              disabled={isFirst}
              className="ob-btn-secondary"
              data-testid="onboarding-back-btn"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back</span>
            </button>

            {isLast ? (
              <button
                type="button"
                onClick={onComplete}
                className="ob-btn-primary"
                data-testid="onboarding-finish-btn"
              >
                <Check className="h-4 w-4" strokeWidth={2.5} />
                <span>Got it, Let&apos;s Study ✓</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={goNext}
                className="ob-btn-primary"
                data-testid="onboarding-next-btn"
              >
                <span>Next</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </footer>
      </div>

      {/* Click-to-Zoom Fullscreen Lightbox Overlay */}
      {lightboxOpen && (
        <div
          className="ob-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={`Zoomed screenshot: ${activeShot.label}`}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setLightboxOpen(false);
          }}
          data-testid="onboarding-lightbox"
        >
          <div className="ob-lightbox-topbar">
            <div className="ob-lightbox-title-wrap">
              <span className="ob-lightbox-badge tabular-nums">
                {slideIndex + 1}/{TOUR_SLIDE_COUNT}
              </span>
              <span className="ob-lightbox-title">
                {activeStep.shortTitle} — {activeShot.label}
              </span>
            </div>

            <div className="ob-lightbox-controls">
              {activeStep.shots.length > 1 && (
                <div className="ob-lightbox-switcher">
                  {activeStep.shots.map((shot, idx) => (
                    <button
                      key={shot.id}
                      type="button"
                      onClick={() => setShotIndex(idx)}
                      className={`ob-lightbox-tab ${idx === shotIndex ? 'is-active' : ''}`}
                    >
                      {shot.label}
                    </button>
                  ))}
                </div>
              )}
              <button
                type="button"
                onClick={() => setLightboxOpen(false)}
                aria-label="Close fullscreen zoom"
                className="ob-lightbox-close"
                data-testid="onboarding-lightbox-close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          <div className="ob-lightbox-stage">
            {activeStep.shots.length > 1 && (
              <button
                type="button"
                aria-label="Previous screenshot"
                onClick={() =>
                  setShotIndex((s) => (s - 1 + activeStep.shots.length) % activeStep.shots.length)
                }
                className="ob-lightbox-arrow left-3"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
            )}
            <img
              src={activeShot.src}
              alt={activeShot.alt}
              className="ob-lightbox-img"
              onClick={() => setLightboxOpen(false)}
            />
            {activeStep.shots.length > 1 && (
              <button
                type="button"
                aria-label="Next screenshot"
                onClick={() => setShotIndex((s) => (s + 1) % activeStep.shots.length)}
                className="ob-lightbox-arrow right-3"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            )}
          </div>

          <div className="ob-lightbox-caption">
            <p>{activeShot.caption}</p>
            <span className="ob-lightbox-esc-hint">Esc ya image click karke zoom band karo</span>
          </div>
        </div>
      )}
    </div>
  );
};

export default OnboardingTour;
