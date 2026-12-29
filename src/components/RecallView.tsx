import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  Layers,
  Lightbulb,
  Maximize2,
  Minimize2,
  Pin,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { RecallProgressRecord, RevisionVaultItem } from '../lib/db';
import {
  buildSmartRecallQueue,
  classifyRecallCard,
  computeDeckScheduleStats,
  computeRetrievability,
  DEFAULT_RECALL_SESSION_SIZE,
  filterRecallCards,
  formatTimeUntilDue,
  getEffectiveCardState,
  getNextSequentialCardId,
  matchesRecallSubjectFilter,
  normalizeRecallCardType,
  previewNextIntervals,
  RECALL_SUBJECT_FILTERS,
  recordRecallGrade,
  requeueForgotCard,
  searchRecallCards,
  validateRecallDeck,
  type RecallCard,
  type RecallCardBucket,
  type RecallCardType,
  type RecallDeck,
  type RecallGrade,
  type RecallQueueMode,
} from '../lib/recall-helpers';
import { resolveVaultSubject } from '../lib/vault-helpers';
import { renderKaTeXInElement, sanitizeHtmlFragment } from '../lib/render-utils';
import { KaTeXText } from './KaTeXText';
import { SaveConceptPopover } from './SaveConceptPopover';

export interface RecallDeckManifestItem {
  id: string;
  title: string;
  subject: string;
  path: string;
  filename?: string;
  kind?: string;
  type?: string;
  chapters?: number;
  cards?: number;
  chapterCount?: number;
  cardCount?: number;
  uploadedAt?: string;
  description?: string;
}

export interface RecallViewProps {
  decks: RecallDeckManifestItem[];
  deckCache: Record<string, RecallDeck>;
  progressMap: Record<string, RecallProgressRecord>;
  isOwner: boolean;
  onLoadDeck: (item: RecallDeckManifestItem) => Promise<RecallDeck>;
  onSaveProgress: (progress: RecallProgressRecord) => Promise<void> | void;
  onSaveConcept?: (item: RevisionVaultItem) => Promise<void> | void;
  onSaveDeckJson?: (item: RecallDeckManifestItem, updatedDeck: RecallDeck) => Promise<void>;
  onEditDeckMeta?: (item: RecallDeckManifestItem) => void;
  onDeleteDeck?: (item: RecallDeckManifestItem) => void;
  onOpenOwnerUpload?: () => void;
  onDiagramClick?: (target: HTMLElement) => void;
  onNotify?: (message: string, variant?: 'success' | 'error') => void;
  initialDeckId?: string | null;
  onInitialDeckConsumed?: () => void;
  onExitToWorkspace?: () => void;
}

const TYPE_OPTIONS: Array<{ value: 'All' | RecallCardType; label: string }> = [
  { value: 'All', label: 'All' },
  { value: 'formula', label: 'Formula' },
  { value: 'process', label: 'Process' },
  { value: 'trap', label: 'Trap' },
];

const STATUS_OPTIONS: Array<{ value: 'All' | 'to-learn' | 'mastered'; label: string }> = [
  { value: 'All', label: 'All' },
  { value: 'to-learn', label: 'To Learn' },
  { value: 'mastered', label: 'Mastered' },
];

const BROWSE_BUCKET_OPTIONS: Array<{ value: 'All' | RecallCardBucket; label: string }> = [
  { value: 'All', label: 'All Status' },
  { value: 'weak', label: 'Weak' },
  { value: 'due', label: 'Due' },
  { value: 'new', label: 'New' },
  { value: 'scheduled', label: 'Scheduled' },
];

const QUEUE_MODE_OPTIONS: Array<{ value: RecallQueueMode; label: string }> = [
  { value: 'smart', label: 'Smart' },
  { value: 'due', label: 'Due & Weak' },
  { value: 'new', label: 'New Only' },
  { value: 'all', label: 'All Cards' },
];

const SESSION_SIZE_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 10, label: '10' },
  { value: 15, label: '15' },
  { value: 20, label: '20' },
  { value: 30, label: '30' },
  { value: 0, label: 'All' },
];

function getTypeBadgeClass(type: RecallCardType): string {
  if (type === 'process') return 'recall-type-badge is-process';
  if (type === 'trap') return 'recall-type-badge is-trap';
  return 'recall-type-badge is-formula';
}

function getTypeLabel(type: RecallCardType): string {
  if (type === 'process') return 'Process';
  if (type === 'trap') return 'Trap';
  return 'Formula';
}

function getBucketBadge(
  bucket: RecallCardBucket,
  lapses: number,
  retentionPct: number | null,
  dueLabel: string | null,
): { label: string; className: string } {
  if (bucket === 'weak') {
    const missText = lapses > 1 ? ` · ${lapses}× missed` : '';
    return {
      label: `Weak${missText}`,
      className:
        'inline-flex items-center rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-700 dark:bg-red-950/60 dark:text-red-300',
    };
  }
  if (bucket === 'due') {
    const retText = retentionPct !== null ? ` · ${retentionPct}% R` : '';
    return {
      label: `Due${retText}`,
      className:
        'inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
    };
  }
  if (bucket === 'scheduled') {
    return {
      label: dueLabel ? `Scheduled · ${dueLabel}` : 'Scheduled',
      className:
        'inline-flex items-center rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
    };
  }
  return {
    label: 'New',
    className:
      'inline-flex items-center rounded-full bg-slate-200/75 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  };
}

interface KaTeXBlockProps {
  html: string;
  className?: string;
  renderKey: string;
  onDiagramClick?: (target: HTMLElement) => void;
}

const KaTeXBlock: React.FC<KaTeXBlockProps> = ({ html, className, renderKey, onDiagramClick }) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const sanitized = useMemo(() => sanitizeHtmlFragment(html), [html]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.innerHTML = sanitized;
    const tryRender = () => {
      if (!ref.current) return false;
      return renderKaTeXInElement(ref.current);
    };
    if (!tryRender()) {
      const timer = window.setInterval(() => {
        if (tryRender()) window.clearInterval(timer);
      }, 150);
      return () => window.clearInterval(timer);
    }
  }, [renderKey, sanitized]);

  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!onDiagramClick) return;
    const target = e.target as HTMLElement | null;
    const media = target?.closest ? (target.closest('img, svg') as HTMLElement | null) : null;
    if (!media || media.closest('.katex')) return;
    e.preventDefault();
    e.stopPropagation();
    onDiagramClick(media);
  };

  return <div ref={ref} className={className} onClick={handleClick} />;
};

interface CardEditorModalProps {
  open: boolean;
  deck: RecallDeck;
  initialCard: RecallCard | null;
  defaultChapterId: string;
  saving: boolean;
  onClose: () => void;
  onSave: (card: RecallCard, isNew: boolean) => Promise<void>;
}

const CardEditorModal: React.FC<CardEditorModalProps> = ({
  open,
  deck,
  initialCard,
  defaultChapterId,
  saving,
  onClose,
  onSave,
}) => {
  const isNew = !initialCard;
  const [chapterId, setChapterId] = useState(
    initialCard?.chapterId || defaultChapterId || deck.chapters[0]?.id || '',
  );
  const [type, setType] = useState<RecallCardType>(initialCard?.type || 'formula');
  const [topic, setTopic] = useState(initialCard?.topic || '');
  const [prompt, setPrompt] = useState(initialCard?.prompt || '');
  const [hint, setHint] = useState(initialCard?.hint || '');
  const [answerHtml, setAnswerHtml] = useState(initialCard?.answerHtml || '');
  const [yaadRakhna, setYaadRakhna] = useState(initialCard?.yaadRakhna || '');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!open) return;
    setChapterId(initialCard?.chapterId || defaultChapterId || deck.chapters[0]?.id || '');
    setType(initialCard?.type || 'formula');
    setTopic(initialCard?.topic || '');
    setPrompt(initialCard?.prompt || '');
    setHint(initialCard?.hint || '');
    setAnswerHtml(initialCard?.answerHtml || '');
    setYaadRakhna(initialCard?.yaadRakhna || '');
    setErrorMsg('');
  }, [open, initialCard, defaultChapterId, deck.chapters]);

  if (!open) return null;

  const assignedId = initialCard ? initialCard.id : getNextSequentialCardId(deck.cards);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const candidate: RecallCard = {
      id: assignedId,
      chapterId: chapterId.trim(),
      type: normalizeRecallCardType(type),
      prompt: prompt.trim(),
      answerHtml: answerHtml.trim(),
      ...(topic.trim() ? { topic: topic.trim() } : {}),
      ...(hint.trim() ? { hint: hint.trim() } : {}),
      ...(yaadRakhna.trim() ? { yaadRakhna: yaadRakhna.trim() } : {}),
    };

    const nextCards = isNew
      ? [...deck.cards, candidate]
      : deck.cards.map((c) => (c.id === initialCard!.id ? candidate : c));

    const check = validateRecallDeck({
      ...deck,
      cards: nextCards,
    });

    if (!check.valid) {
      setErrorMsg(check.errors[0] || 'Please fix validation errors before saving.');
      return;
    }

    setErrorMsg('');
    try {
      await onSave(candidate, isNew);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save card.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={isNew ? 'Add Recall Card' : `Edit Card ${assignedId}`}
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {isNew ? 'Add Recall Card' : 'Edit Recall Card'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Card ID: <code className="font-mono">{assignedId}</code> · Bumps deck version to v
              {(deck.version || 1) + 1} on GitHub
            </p>
          </div>
          <button
            type="button"
            className="btn btn-icon btn-sm"
            aria-label="Close editor"
            onClick={onClose}
            disabled={saving}
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {errorMsg ? (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
              {errorMsg}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Chapter
              </span>
              <select
                className="input w-full"
                value={chapterId}
                onChange={(e) => setChapterId(e.target.value)}
                required
              >
                {deck.chapters.map((ch) => (
                  <option key={ch.id} value={ch.id}>
                    {ch.title}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Card Type
              </span>
              <select
                className="input w-full"
                value={type}
                onChange={(e) => setType(normalizeRecallCardType(e.target.value))}
              >
                <option value="formula">Formula</option>
                <option value="process">Process</option>
                <option value="trap">Trap</option>
              </select>
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Topic Heading (optional)
            </span>
            <input
              type="text"
              className="input w-full"
              placeholder="e.g. Nernst Equation or Mutarotation"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Prompt (supports HTML &amp; KaTeX $...$)
            </span>
            <textarea
              className="input w-full font-mono text-xs"
              rows={2}
              placeholder="Write the balanced equation / steps for..."
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              required
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Hint (optional)
            </span>
            <input
              type="text"
              className="input w-full"
              placeholder="Small memory nudge without spoiling the full answer"
              value={hint}
              onChange={(e) => setHint(e.target.value)}
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Answer HTML (supports KaTeX &amp; mhchem)
            </span>
            <textarea
              className="input w-full font-mono text-xs"
              rows={5}
              placeholder="<p>$$E = E^\\circ - \\frac{0.0591}{n}\\log Q$$</p>"
              value={answerHtml}
              onChange={(e) => setAnswerHtml(e.target.value)}
              required
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Yaad Rakhna Note (optional)
            </span>
            <textarea
              className="input w-full"
              rows={2}
              placeholder="High-yield exam trap or mnemonic..."
              value={yaadRakhna}
              onChange={(e) => setYaadRakhna(e.target.value)}
            />
          </label>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button type="button" className="btn" onClick={onClose} disabled={saving}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Pushing to GitHub…' : isNew ? 'Add & Push Deck' : 'Save & Push Deck'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export const RecallView: React.FC<RecallViewProps> = ({
  decks,
  deckCache,
  progressMap,
  isOwner,
  onLoadDeck,
  onSaveProgress,
  onSaveConcept,
  onSaveDeckJson,
  onEditDeckMeta,
  onDeleteDeck,
  onOpenOwnerUpload,
  onDiagramClick,
  onNotify,
  initialDeckId,
  onInitialDeckConsumed,
  onExitToWorkspace,
}) => {
  // Load Kalam handwriting font on demand only when the Recall workspace opens
  useEffect(() => {
    const id = 'studyhub-kalam-font';
    if (typeof document === 'undefined' || document.getElementById(id)) return;
    const link = document.createElement('link');
    link.id = id;
    link.rel = 'stylesheet';
    link.href = 'https://fonts.googleapis.com/css2?family=Kalam:wght@400;700&display=swap';
    document.head.appendChild(link);
  }, []);

  const [subjectFilter, setSubjectFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [activeDeckItem, setActiveDeckItem] = useState<RecallDeckManifestItem | null>(null);
  const [activeDeck, setActiveDeck] = useState<RecallDeck | null>(null);
  const [loadingDeckId, setLoadingDeckId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string>('');

  // Workspace filters & smart scheduler config
  const [chapterFilter, setChapterFilter] = useState<string>('All');
  const [typeFilter, setTypeFilter] = useState<'All' | RecallCardType>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | 'to-learn' | 'mastered'>('All');
  const [queueMode, setQueueMode] = useState<RecallQueueMode>('smart');
  const [sessionSize, setSessionSize] = useState<number>(DEFAULT_RECALL_SESSION_SIZE);
  const [viewMode, setViewMode] = useState<'card' | 'sheet' | 'browse'>('card');

  // Searchable Card Browser state
  const [browseQuery, setBrowseQuery] = useState<string>('');
  const [browseChapter, setBrowseChapter] = useState<string>('All');
  const [browseType, setBrowseType] = useState<'All' | RecallCardType>('All');
  const [browseBucket, setBrowseBucket] = useState<'All' | RecallCardBucket>('All');

  // Save to Quick Revise popover state (Card Mode & Sheet Mode)
  const [pinCardId, setPinCardId] = useState<string | null>(null);

  // Card Mode session queue
  const [sessionQueue, setSessionQueue] = useState<RecallCard[]>([]);
  const [sessionBuckets, setSessionBuckets] = useState<Record<string, RecallCardBucket>>({});
  const [sessionIsEarlyReview, setSessionIsEarlyReview] = useState<boolean>(false);
  const [sessionIndex, setSessionIndex] = useState<number>(0);
  const [sessionReviewedCount, setSessionReviewedCount] = useState<number>(0);
  const [sessionForgotCount, setSessionForgotCount] = useState<number>(0);
  const [showHint, setShowHint] = useState<boolean>(false);
  const [revealedCardMode, setRevealedCardMode] = useState<boolean>(false);
  const [loopNotice, setLoopNotice] = useState<string>('');

  // Keep latest progress synchronously so "Next 20 Cards" always sees just-graded cards
  const latestProgressRef = useRef<Record<string, RecallProgressRecord>>(progressMap);
  useEffect(() => {
    latestProgressRef.current = progressMap;
  }, [progressMap]);

  // Blank Sheet Mode reveals
  const [sheetRevealedIds, setSheetRevealedIds] = useState<Record<string, boolean>>({});

  // Focus Mode UI state (Filters popover & browser Fullscreen)
  const [filtersOpen, setFiltersOpen] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const filtersPopoverRef = useRef<HTMLDivElement | null>(null);

  // Owner Mode card editor
  const [editorOpen, setEditorOpen] = useState<boolean>(false);
  const [editingCard, setEditingCard] = useState<RecallCard | null>(null);
  const [savingDeck, setSavingDeck] = useState<boolean>(false);

  const isFocusModeOpen = Boolean(activeDeckItem && activeDeck);

  // Lock background page scroll while true full-screen Focus Mode is mounted
  useEffect(() => {
    if (!isFocusModeOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isFocusModeOpen]);

  // Track browser fullscreen state
  useEffect(() => {
    const syncFs = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', syncFs);
    return () => document.removeEventListener('fullscreenchange', syncFs);
  }, []);

  // Close Filters popover on outside click or Escape
  useEffect(() => {
    if (!filtersOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (filtersPopoverRef.current && !filtersPopoverRef.current.contains(e.target as Node)) {
        setFiltersOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setFiltersOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [filtersOpen]);

  const toggleBrowserFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        if (document.documentElement.requestFullscreen) {
          await document.documentElement.requestFullscreen();
        }
      } else if (document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      onNotify?.('Fullscreen mode is blocked by your browser frame.', 'error');
    }
  }, [onNotify]);

  // Sync activeDeck if cache updated externally
  useEffect(() => {
    if (activeDeckItem && deckCache[activeDeckItem.id]) {
      setActiveDeck(deckCache[activeDeckItem.id]);
    }
  }, [activeDeckItem, deckCache]);

  const activeProgress = activeDeckItem ? progressMap[activeDeckItem.id] : undefined;
  const masteredSet = useMemo(
    () => new Set(activeProgress?.masteredIds || []),
    [activeProgress?.masteredIds],
  );

  const chapterMap = useMemo(() => {
    const map = new Map<string, string>();
    if (activeDeck) {
      for (const ch of activeDeck.chapters) {
        map.set(ch.id, ch.title);
      }
    }
    return map;
  }, [activeDeck]);

  const filteredCards = useMemo(() => {
    if (!activeDeck) return [];
    return filterRecallCards(activeDeck.cards, masteredSet, {
      chapterId: chapterFilter,
      type: typeFilter,
      status: statusFilter,
    });
  }, [activeDeck, masteredSet, chapterFilter, typeFilter, statusFilter]);

  const browsedCards = useMemo(() => {
    if (!activeDeck) return [];
    return searchRecallCards(activeDeck.cards, activeDeck.chapters, activeProgress, {
      query: browseQuery,
      chapterId: browseChapter,
      type: browseType,
      bucket: browseBucket,
    });
  }, [activeDeck, activeProgress, browseQuery, browseChapter, browseType, browseBucket]);

  // Build a mathematically prioritized, bite-sized revision queue using latest saved state
  const rebuildQueue = useCallback(
    (
      deck: RecallDeck,
      ch: string,
      ty: 'All' | RecallCardType,
      st: 'All' | 'to-learn' | 'mastered',
      nextMode: RecallQueueMode = queueMode,
      nextSize: number = sessionSize,
      explicitProgress?: RecallProgressRecord | null,
      deckIdOverride?: string,
    ) => {
      const targetDeckId = deckIdOverride || activeDeckItem?.id || deck.id || '';
      const prog = explicitProgress ?? latestProgressRef.current[targetDeckId];
      const built = buildSmartRecallQueue(deck.cards, prog, {
        mode: nextMode,
        sessionSize: nextSize,
        chapterId: ch,
        type: ty,
        status: st,
      });
      setSessionQueue(built.queue);
      setSessionBuckets(built.bucketByCardId);
      setSessionIsEarlyReview(built.isEarlyReview);
      setSessionIndex(0);
      setSessionReviewedCount(0);
      setSessionForgotCount(0);
      setShowHint(false);
      setRevealedCardMode(false);
      setLoopNotice('');
    },
    [queueMode, sessionSize, activeDeckItem?.id],
  );

  const openDeck = async (item: RecallDeckManifestItem) => {
    setLoadError('');
    setLoadingDeckId(item.id);
    try {
      const cached = deckCache[item.id];
      const loaded = cached || (await onLoadDeck(item));
      setActiveDeckItem(item);
      setActiveDeck(loaded);
      const savedProgress = latestProgressRef.current[item.id];
      const initialChapter =
        savedProgress?.lastChapterId &&
        loaded.chapters.some((c) => c.id === savedProgress.lastChapterId)
          ? savedProgress.lastChapterId
          : 'All';
      setChapterFilter(initialChapter);
      setTypeFilter('All');
      setStatusFilter('All');
      setQueueMode('smart');
      setSessionSize(DEFAULT_RECALL_SESSION_SIZE);
      setViewMode('card');
      setSheetRevealedIds({});
      setBrowseQuery('');
      setBrowseChapter('All');
      setBrowseType('All');
      setBrowseBucket('All');
      setPinCardId(null);
      const built = buildSmartRecallQueue(loaded.cards, savedProgress, {
        mode: 'smart',
        sessionSize: DEFAULT_RECALL_SESSION_SIZE,
        chapterId: initialChapter,
        type: 'All',
        status: 'All',
      });
      setSessionQueue(built.queue);
      setSessionBuckets(built.bucketByCardId);
      setSessionIsEarlyReview(built.isEarlyReview);
      setSessionIndex(0);
      setSessionReviewedCount(0);
      setSessionForgotCount(0);
      setShowHint(false);
      setRevealedCardMode(false);
      setLoopNotice('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not load Recall Deck.';
      setLoadError(msg);
      onNotify?.(msg, 'error');
    } finally {
      setLoadingDeckId(null);
    }
  };

  const handleJumpToCardFromBrowser = (card: RecallCard) => {
    if (!activeDeck) return;
    const prog = activeDeckItem ? latestProgressRef.current[activeDeckItem.id] : undefined;
    const remaining = browsedCards.filter((c) => c.id !== card.id);
    const ordered = [card, ...remaining];
    const buckets: Record<string, RecallCardBucket> = {};
    for (const c of ordered) {
      buckets[c.id] = classifyRecallCard(c.id, prog);
    }
    setSessionQueue(ordered);
    setSessionBuckets(buckets);
    setSessionIsEarlyReview(false);
    setSessionIndex(0);
    setShowHint(false);
    setRevealedCardMode(false);
    setPinCardId(null);
    setLoopNotice('');
    setViewMode('card');
  };

  useEffect(() => {
    if (!initialDeckId) return;
    const match = decks.find((d) => d.id === initialDeckId);
    if (match) {
      onInitialDeckConsumed?.();
      void openDeck(match);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialDeckId, decks]);

  const handleBackToLibrary = () => {
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
    setActiveDeckItem(null);
    setActiveDeck(null);
    setSessionQueue([]);
    setSessionBuckets({});
    setSessionIsEarlyReview(false);
    setSessionIndex(0);
    setSessionReviewedCount(0);
    setSessionForgotCount(0);
    setShowHint(false);
    setRevealedCardMode(false);
    setSheetRevealedIds({});
    setBrowseQuery('');
    setBrowseChapter('All');
    setBrowseType('All');
    setBrowseBucket('All');
    setPinCardId(null);
    setFiltersOpen(false);
    setEditorOpen(false);
    setEditingCard(null);
    setLoopNotice('');
    if (onExitToWorkspace) {
      onExitToWorkspace();
    }
  };

  const handleChapterChange = (nextChapterId: string) => {
    setChapterFilter(nextChapterId);
    if (activeDeck) {
      rebuildQueue(activeDeck, nextChapterId, typeFilter, statusFilter, queueMode, sessionSize);
    }
    if (activeDeckItem) {
      const prev = latestProgressRef.current[activeDeckItem.id] || {
        deckId: activeDeckItem.id,
        masteredIds: [],
        forgotIds: [],
        cardStates: {},
        updatedAt: new Date().toISOString(),
      };
      const updated: RecallProgressRecord = {
        ...prev,
        lastChapterId: nextChapterId === 'All' ? undefined : nextChapterId,
        updatedAt: new Date().toISOString(),
      };
      latestProgressRef.current = { ...latestProgressRef.current, [activeDeckItem.id]: updated };
      onSaveProgress(updated);
    }
  };

  const handleTypeChange = (nextType: 'All' | RecallCardType) => {
    setTypeFilter(nextType);
    if (activeDeck) {
      rebuildQueue(activeDeck, chapterFilter, nextType, statusFilter, queueMode, sessionSize);
    }
  };

  const handleStatusChange = (nextStatus: 'All' | 'to-learn' | 'mastered') => {
    setStatusFilter(nextStatus);
    if (activeDeck) {
      rebuildQueue(activeDeck, chapterFilter, typeFilter, nextStatus, queueMode, sessionSize);
    }
  };

  const handleQueueModeChange = (nextMode: RecallQueueMode) => {
    setQueueMode(nextMode);
    if (activeDeck) {
      rebuildQueue(activeDeck, chapterFilter, typeFilter, statusFilter, nextMode, sessionSize);
    }
  };

  const handleSessionSizeChange = (nextSize: number) => {
    setSessionSize(nextSize);
    if (activeDeck) {
      rebuildQueue(activeDeck, chapterFilter, typeFilter, statusFilter, queueMode, nextSize);
    }
  };

  const currentCard = sessionQueue[sessionIndex] || null;
  const sessionDone = sessionQueue.length > 0 && sessionIndex >= sessionQueue.length;

  const commitGrade = useCallback(
    (grade: RecallGrade) => {
      if (!activeDeckItem || !currentCard) return;
      const latest = latestProgressRef.current[activeDeckItem.id] ?? activeProgress;
      const updatedProgress = recordRecallGrade(
        latest,
        activeDeckItem.id,
        currentCard.id,
        grade,
      );
      latestProgressRef.current = {
        ...latestProgressRef.current,
        [activeDeckItem.id]: updatedProgress,
      };
      onSaveProgress(updatedProgress);

      if (grade === 'forgot') {
        const nextQueue = requeueForgotCard(sessionQueue, sessionIndex, { minGap: 3, maxGap: 5 });
        const reInsertedIndex = nextQueue.lastIndexOf(currentCard);
        const spotsAhead = Math.max(1, reInsertedIndex - sessionIndex);
        setSessionQueue(nextQueue);
        setSessionBuckets((prev) => ({ ...prev, [currentCard.id]: 'weak' }));
        setSessionIndex((prev) => prev + 1);
        setSessionForgotCount((prev) => prev + 1);
        setSessionReviewedCount((prev) => prev + 1);
        setShowHint(false);
        setRevealedCardMode(false);
        setLoopNotice(`Looping back in ${spotsAhead} card${spotsAhead === 1 ? '' : 's'}`);
        window.setTimeout(() => setLoopNotice(''), 2000);
      } else {
        setSessionIndex((prev) => prev + 1);
        setSessionReviewedCount((prev) => prev + 1);
        setShowHint(false);
        setRevealedCardMode(false);
        setLoopNotice('');
      }
    },
    [activeDeckItem, activeProgress, currentCard, onSaveProgress, sessionIndex, sessionQueue],
  );

  const handleMarkForgot = useCallback(() => commitGrade('forgot'), [commitGrade]);
  const handleMarkGotIt = useCallback(() => commitGrade('good'), [commitGrade]);
  const handleMarkEasy = useCallback(() => commitGrade('easy'), [commitGrade]);

  const handlePrevCard = useCallback(() => {
    if (sessionIndex <= 0) return;
    setSessionIndex((prev) => Math.max(0, prev - 1));
    setShowHint(false);
    setRevealedCardMode(false);
    setLoopNotice('');
  }, [sessionIndex]);

  const handleNextCard = useCallback(() => {
    if (sessionQueue.length === 0) return;
    if (sessionIndex >= sessionQueue.length - 1) return;
    setSessionIndex((prev) => Math.min(sessionQueue.length - 1, prev + 1));
    setShowHint(false);
    setRevealedCardMode(false);
    setLoopNotice('');
  }, [sessionIndex, sessionQueue.length]);

  // Keyboard shortcuts inside active Recall Workspace (Card Mode)
  useEffect(() => {
    if (!activeDeckItem || !activeDeck || viewMode !== 'card' || editorOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const recallView = document.getElementById('recallView');
      if (!recallView || recallView.hidden) return;
      if (filtersOpen) return;
      const activeEl = document.activeElement;
      const isTyping =
        activeEl &&
        (['INPUT', 'TEXTAREA', 'SELECT'].includes(activeEl.tagName) ||
          (activeEl as HTMLElement).isContentEditable);
      if (isTyping) return;

      if (e.code === 'Space' || e.key === ' ') {
        if (!sessionDone && currentCard) {
          e.preventDefault();
          setRevealedCardMode((prev) => !prev);
        }
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrevCard();
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNextCard();
        return;
      }
      if (revealedCardMode && !sessionDone && currentCard) {
        if (e.key === '1') {
          e.preventDefault();
          handleMarkForgot();
        } else if (e.key === '2') {
          e.preventDefault();
          handleMarkGotIt();
        } else if (e.key === '3') {
          e.preventDefault();
          handleMarkEasy();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    activeDeckItem,
    activeDeck,
    viewMode,
    editorOpen,
    filtersOpen,
    sessionDone,
    currentCard,
    revealedCardMode,
    handlePrevCard,
    handleNextCard,
    handleMarkForgot,
    handleMarkGotIt,
    handleMarkEasy,
  ]);

  const handleSaveCard = async (card: RecallCard, isNew: boolean) => {
    if (!activeDeckItem || !activeDeck || !onSaveDeckJson) return;
    setSavingDeck(true);
    try {
      const nextCards = isNew
        ? [...activeDeck.cards, card]
        : activeDeck.cards.map((c) => (c.id === card.id ? card : c));
      const updatedDeck: RecallDeck = {
        ...activeDeck,
        version: (activeDeck.version || 1) + 1,
        cards: nextCards,
      };
      const check = validateRecallDeck(updatedDeck);
      if (!check.valid) {
        throw new Error(check.errors[0] || 'Updated deck failed validation.');
      }
      await onSaveDeckJson(activeDeckItem, updatedDeck);
      setActiveDeck(updatedDeck);
      setSessionQueue((prev) => {
        if (isNew) {
          const matchesFilter = filterRecallCards([card], masteredSet, {
            chapterId: chapterFilter,
            type: typeFilter,
            status: statusFilter,
          }).length > 0;
          return matchesFilter ? [...prev, card] : prev;
        }
        return prev.map((c) => (c.id === card.id ? card : c));
      });
      setEditorOpen(false);
      setEditingCard(null);
      onNotify?.(isNew ? `Added ${card.id} & pushed to GitHub` : `Saved ${card.id} & pushed to GitHub`, 'success');
    } finally {
      setSavingDeck(false);
    }
  };

  const allSheetRevealed =
    filteredCards.length > 0 && filteredCards.every((c) => Boolean(sheetRevealedIds[c.id]));

  const toggleAllSheet = () => {
    if (allSheetRevealed) {
      setSheetRevealedIds({});
    } else {
      const next: Record<string, boolean> = {};
      for (const c of filteredCards) next[c.id] = true;
      setSheetRevealedIds(next);
    }
  };

  const filteredDecks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return decks.filter((d) => {
      if (!matchesRecallSubjectFilter(d.subject, subjectFilter)) return false;
      if (q) {
        const hay = `${d.title || ''} ${d.subject || ''} ${d.description || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [decks, subjectFilter, searchQuery]);

  // =========================================================
  // ACTIVE WORKSPACE VIEW — TRUE FULL-SCREEN FOCUS MODE
  // =========================================================
  if (activeDeckItem && activeDeck) {
    const deckStats = computeDeckScheduleStats(activeDeck.cards, activeProgress);
    const activeFilterCount =
      (chapterFilter !== 'All' ? 1 : 0) +
      (typeFilter !== 'All' ? 1 : 0) +
      (statusFilter !== 'All' ? 1 : 0) +
      (queueMode !== 'smart' ? 1 : 0);

    const activeChapterLabel =
      viewMode === 'card' && currentCard
        ? chapterMap.get(currentCard.chapterId) || activeDeck.title || activeDeckItem.title
        : chapterFilter !== 'All'
          ? chapterMap.get(chapterFilter) || activeDeck.title || activeDeckItem.title
          : activeDeck.title || activeDeckItem.title;

    const sessionProgressPct =
      viewMode === 'card'
        ? sessionQueue.length > 0
          ? Math.min(100, Math.round(((sessionDone ? sessionQueue.length : sessionIndex + 1) / sessionQueue.length) * 100))
          : 0
        : deckStats.percent;

    const currentCardState = currentCard
      ? getEffectiveCardState(activeProgress, currentCard.id)
      : null;
    const currentCardBucket: RecallCardBucket = currentCard
      ? sessionBuckets[currentCard.id] || classifyRecallCard(currentCard.id, activeProgress)
      : 'new';
    const currentRetentionPct = currentCardState
      ? (() => {
          const r = computeRetrievability(currentCardState);
          return r !== null ? Math.round(r * 100) : null;
        })()
      : null;
    const currentDueLabel = currentCardState ? formatTimeUntilDue(currentCardState.dueAt) : null;
    const currentIntervalPreview = previewNextIntervals(currentCardState);
    const bucketBadge = getBucketBadge(
      currentCardBucket,
      currentCardState?.lapses ?? 0,
      currentRetentionPct,
      currentDueLabel,
    );

    const focusOverlay = (
      <div
        className="fixed inset-0 z-50 flex flex-col bg-[#f8fafc] text-slate-900 dark:bg-slate-950 dark:text-slate-100"
        role="region"
        aria-label={`Recall Focus Mode: ${activeDeck.title || activeDeckItem.title}`}
        data-testid="recall-focus-overlay"
      >
        {/* Ultra-Slim Single-Line Top Bar with safe-area inset support */}
        <header
          className="relative flex min-h-12 shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 sm:px-4 dark:border-slate-800 dark:bg-slate-900"
          style={{
            paddingTop: 'env(safe-area-inset-top)',
            paddingLeft: 'max(12px, env(safe-area-inset-left))',
            paddingRight: 'max(12px, env(safe-area-inset-right))',
          }}
        >
          {/* Left: ← Exit + compact Chapter/Progress */}
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <button
              type="button"
              className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 hover:text-slate-950 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              onClick={handleBackToLibrary}
              data-testid="recall-back-btn"
            >
              <ArrowLeft size={14} aria-hidden="true" />
              <span className="hidden xs:inline sm:inline">Exit</span>
            </button>
            <div className="flex min-w-0 items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
              <span className="shrink-0 font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {viewMode === 'card'
                  ? sessionQueue.length > 0
                    ? `${Math.min(sessionIndex + 1, sessionQueue.length)} / ${sessionQueue.length}`
                    : '0 / 0'
                  : viewMode === 'browse'
                    ? `${browsedCards.length} / ${activeDeck.cards.length}`
                    : `${filteredCards.length} cards`}
              </span>
              <span className="hidden text-slate-300 sm:inline dark:text-slate-600" aria-hidden="true">·</span>
              <KaTeXText
                text={activeChapterLabel}
                className="hidden truncate max-w-[160px] sm:inline sm:max-w-[260px] md:max-w-[380px]"
              />
              {loopNotice ? (
                <span className="ml-1 hidden shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 sm:inline-flex dark:bg-amber-950/60 dark:text-amber-300">
                  {loopNotice}
                </span>
              ) : null}
            </div>
          </div>

          {/* Right: Compact minimal controls */}
          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            {viewMode === 'sheet' && filteredCards.length > 0 ? (
              <button
                type="button"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                onClick={toggleAllSheet}
                data-testid="recall-toggle-all"
              >
                {allSheetRevealed ? <EyeOff size={13} aria-hidden="true" /> : <Eye size={13} aria-hidden="true" />}
                <span className="hidden sm:inline">{allSheetRevealed ? 'Hide All' : 'Reveal All'}</span>
              </button>
            ) : null}

            {/* Filters Popover Trigger & Dropdown */}
            <div className="relative" ref={filtersPopoverRef}>
              <button
                type="button"
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition ${
                  filtersOpen || activeFilterCount > 0
                    ? 'border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                }`}
                onClick={() => setFiltersOpen((prev) => !prev)}
                aria-expanded={filtersOpen}
                aria-haspopup="dialog"
                data-testid="recall-filters-btn"
              >
                <SlidersHorizontal size={13} aria-hidden="true" />
                <span className="hidden sm:inline">Filters</span>
                {activeFilterCount > 0 ? (
                  <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-blue-600 px-1 text-[10px] font-bold text-white">
                    {activeFilterCount}
                  </span>
                ) : null}
              </button>

              {filtersOpen ? (
                <div
                  className="absolute right-0 top-[calc(100%+8px)] z-50 w-80 sm:w-[360px] rounded-xl border border-slate-200 bg-white p-4 shadow-xl dark:border-slate-700 dark:bg-slate-900"
                  role="dialog"
                  aria-label="Filter and schedule recall cards"
                  data-testid="recall-filters-popover"
                >
                  <div className="mb-3 flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Smart Queue &amp; Filters
                    </span>
                    {activeFilterCount > 0 || sessionSize !== DEFAULT_RECALL_SESSION_SIZE ? (
                      <button
                        type="button"
                        className="text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
                        onClick={() => {
                          setChapterFilter('All');
                          setTypeFilter('All');
                          setStatusFilter('All');
                          setQueueMode('smart');
                          setSessionSize(DEFAULT_RECALL_SESSION_SIZE);
                          rebuildQueue(activeDeck, 'All', 'All', 'All', 'smart', DEFAULT_RECALL_SESSION_SIZE);
                        }}
                      >
                        Reset
                      </button>
                    ) : null}
                  </div>

                  <div className="space-y-3">
                    <div>
                      <div className="mb-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        Study Queue
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {QUEUE_MODE_OPTIONS.map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap transition ${
                              queueMode === opt.value
                                ? 'border-blue-600 bg-blue-600 text-white'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                            }`}
                            onClick={() => handleQueueModeChange(opt.value)}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="mb-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        Session Size
                      </div>
                      <div className="grid grid-cols-5 gap-1">
                        {SESSION_SIZE_OPTIONS.map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            className={`rounded-lg border px-1.5 py-1 text-[11px] font-semibold transition ${
                              sessionSize === opt.value
                                ? 'border-blue-600 bg-blue-600 text-white'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                            }`}
                            onClick={() => handleSessionSizeChange(opt.value)}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="mb-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        Chapter
                      </div>
                      <select
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                        value={chapterFilter}
                        onChange={(e) => handleChapterChange(e.target.value)}
                      >
                        <option value="All">All Chapters ({activeDeck.cards.length})</option>
                        {activeDeck.chapters.map((ch) => {
                          const count = activeDeck.cards.filter((c) => c.chapterId === ch.id).length;
                          return (
                            <option key={ch.id} value={ch.id}>
                              {ch.title} ({count})
                            </option>
                          );
                        })}
                      </select>
                    </div>

                    <div>
                      <div className="mb-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        Type
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {TYPE_OPTIONS.map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap transition ${
                              typeFilter === opt.value
                                ? 'border-blue-600 bg-blue-600 text-white'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                            }`}
                            onClick={() => handleTypeChange(opt.value)}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="mb-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        Status
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        {STATUS_OPTIONS.map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            className={`rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                              statusFilter === opt.value
                                ? 'border-blue-600 bg-blue-600 text-white'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                            }`}
                            onClick={() => handleStatusChange(opt.value)}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1 border-t border-slate-100 pt-2.5 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      <div className="flex items-center justify-between tabular-nums">
                        <span className="font-medium text-red-600 dark:text-red-400">{`${deckStats.weak} weak`}</span>
                        <span className="font-medium text-amber-600 dark:text-amber-400">{`${deckStats.due} due`}</span>
                        <span>{`${deckStats.newCount} new`}</span>
                        <span className="font-medium text-emerald-600 dark:text-emerald-400">{`${deckStats.scheduled} scheduled`}</span>
                      </div>
                      <div className="flex items-center justify-between tabular-nums">
                        <span>{`Active queue: ${sessionQueue.length}`}</span>
                        <span className="font-semibold">
                          {deckStats.avgRetention !== null
                            ? `Est. ${deckStats.avgRetention}% retention`
                            : `${deckStats.mastered}/${deckStats.total} mastered`}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>

            {/* Searchable Card Browser Toggle */}
            <button
              type="button"
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2 sm:px-2.5 text-xs font-semibold transition ${
                viewMode === 'browse'
                  ? 'border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
              }`}
              onClick={() => {
                setPinCardId(null);
                setViewMode((prev) => (prev === 'browse' ? 'card' : 'browse'));
              }}
              title={viewMode === 'browse' ? 'Return to Card Mode' : 'Browse & search all cards'}
              aria-label={viewMode === 'browse' ? 'Return to Card Mode' : 'Browse and search cards in deck'}
              aria-pressed={viewMode === 'browse'}
              data-testid="recall-browse-btn"
            >
              <Search size={13} aria-hidden="true" />
              <span className="hidden md:inline">Browse</span>
            </button>

            {/* Compact Card / Sheet Toggle */}
            <button
              type="button"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 sm:px-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              onClick={() => {
                setPinCardId(null);
                setViewMode((prev) => (prev === 'sheet' ? 'card' : 'sheet'));
              }}
              title={viewMode === 'sheet' ? 'Switch to Card mode' : 'Switch to Blank Sheet mode'}
              aria-label={viewMode === 'sheet' ? 'Switch to Card mode' : 'Switch to Blank Sheet mode'}
              data-testid={viewMode === 'sheet' ? 'recall-mode-card' : 'recall-mode-sheet'}
            >
              {viewMode === 'sheet' ? <Layers size={13} aria-hidden="true" /> : <FileText size={13} aria-hidden="true" />}
              <span className="hidden md:inline">{viewMode === 'sheet' ? 'Card' : 'Sheet'}</span>
            </button>

            {/* Browser Fullscreen Toggle */}
            <button
              type="button"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              onClick={toggleBrowserFullscreen}
              title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
              aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
              data-testid="recall-fullscreen-btn"
            >
              {isFullscreen ? <Minimize2 size={14} aria-hidden="true" /> : <Maximize2 size={14} aria-hidden="true" />}
            </button>

            {/* Owner Mode + Add */}
            {isOwner && onSaveDeckJson ? (
              <button
                type="button"
                className="inline-flex h-8 items-center gap-1 rounded-lg bg-blue-600 px-2.5 text-xs font-semibold text-white transition hover:bg-blue-700"
                onClick={() => {
                  setEditingCard(null);
                  setEditorOpen(true);
                }}
                data-testid="recall-add-card-btn"
              >
                <Plus size={14} aria-hidden="true" />
                <span className="hidden sm:inline">Add</span>
              </button>
            ) : null}
          </div>

          {/* Unobtrusive thin session progress line along very bottom edge */}
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-slate-200/70 dark:bg-slate-800"
            aria-hidden="true"
          >
            <div
              className="h-full bg-blue-600 transition-all duration-200 dark:bg-blue-500"
              style={{ width: `${sessionProgressPct}%` }}
            />
          </div>
        </header>

        {/* CARD MODE — Full-Viewport Edge-to-Edge Split Focus Canvas */}
        {viewMode === 'card' ? (
          sessionQueue.length === 0 ? (
            <div className="flex flex-1 min-h-0 items-center justify-center bg-[#fffdf8] p-6 dark:bg-slate-950">
              <div className="w-full max-w-md rounded-2xl border border-[#e9e4d8] bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-300">
                  <BookOpen size={20} />
                </div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {queueMode === 'due'
                    ? 'No cards due right now!'
                    : queueMode === 'new'
                      ? 'All cards already seen!'
                      : 'No cards match these filters'}
                </h2>
                <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                  {deckStats.nextDueLabel
                    ? `Next review scheduled ${deckStats.nextDueLabel}. Switch to Smart or All Cards to study ahead.`
                    : 'Reset filters or switch queue mode to continue practicing.'}
                </p>
                <button
                  type="button"
                  className="btn btn-primary mt-5"
                  onClick={() => {
                    setChapterFilter('All');
                    setTypeFilter('All');
                    setStatusFilter('All');
                    setQueueMode('smart');
                    setSessionSize(DEFAULT_RECALL_SESSION_SIZE);
                    rebuildQueue(activeDeck, 'All', 'All', 'All', 'smart', DEFAULT_RECALL_SESSION_SIZE);
                  }}
                >
                  Open Smart Session
                </button>
              </div>
            </div>
          ) : sessionDone ? (
            <div className="flex flex-1 min-h-0 items-center justify-center bg-[#fffdf8] p-6 dark:bg-slate-950">
              <div className="recall-paper recall-done-panel w-full max-w-xl" data-testid="recall-session-done">
                <div className="recall-done-icon">
                  <Sparkles size={26} />
                </div>
                <h2 className="recall-hand-title">
                  {deckStats.actionableNow > 0 ? 'Batch Complete!' : 'All Caught Up!'}
                </h2>
                <p className="recall-done-desc">
                  {deckStats.actionableNow > 0
                    ? `Nice work! You finished ${sessionReviewedCount} recall checks this round (${sessionForgotCount} looped). ${deckStats.actionableNow} cards remain ready (${deckStats.weak + deckStats.due} due · ${deckStats.newCount} new).`
                    : `Every card in this deck is scheduled. ${deckStats.mastered} of ${deckStats.total} mastered${deckStats.nextDueLabel ? ` · Next review ${deckStats.nextDueLabel}` : ''}.`}
                </p>
                <div className="mb-5 grid grid-cols-3 gap-2 rounded-xl border border-[#e9e4d8] bg-[#faf5e8]/70 p-3 text-center dark:border-slate-800 dark:bg-slate-900/70">
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Mastered
                    </div>
                    <div className="mt-0.5 text-base font-bold tabular-nums text-slate-900 dark:text-slate-100">
                      {`${deckStats.mastered}/${deckStats.total}`}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Retention
                    </div>
                    <div className="mt-0.5 text-base font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                      {deckStats.avgRetention !== null ? `${deckStats.avgRetention}%` : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Due Next
                    </div>
                    <div className="mt-0.5 text-base font-bold tabular-nums text-amber-700 dark:text-amber-400">
                      {deckStats.weak + deckStats.due > 0
                        ? `${deckStats.weak + deckStats.due} now`
                        : deckStats.nextDueLabel || '—'}
                    </div>
                  </div>
                </div>
                <div className="recall-done-actions">
                  {deckStats.actionableNow > 0 ? (
                    <button
                      type="button"
                      className="btn btn-primary"
                      data-testid="recall-next-batch-btn"
                      onClick={() =>
                        rebuildQueue(
                          activeDeck,
                          chapterFilter,
                          typeFilter,
                          statusFilter,
                          queueMode,
                          sessionSize,
                          latestProgressRef.current[activeDeckItem.id],
                        )
                      }
                    >
                      <span>
                        {`Next ${sessionSize > 0 ? Math.min(sessionSize, deckStats.actionableNow) : deckStats.actionableNow} Cards →`}
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() =>
                        rebuildQueue(
                          activeDeck,
                          chapterFilter,
                          typeFilter,
                          statusFilter,
                          queueMode,
                          sessionSize,
                          latestProgressRef.current[activeDeckItem.id],
                        )
                      }
                    >
                      <RotateCcw size={14} aria-hidden="true" />
                      <span>Review Early</span>
                    </button>
                  )}
                  <button type="button" className="btn" onClick={() => setViewMode('sheet')}>
                    <FileText size={14} aria-hidden="true" />
                    <span>Blank Sheet</span>
                  </button>
                  <button type="button" className="btn" onClick={handleBackToLibrary}>
                    <ArrowLeft size={14} aria-hidden="true" />
                    <span>Library</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div
              className="flex flex-1 min-h-0 flex-col bg-[#fffdf8] dark:bg-slate-950"
              data-card-id={currentCard!.id}
              data-card-type={currentCard!.type}
            >
              {/* Full-Screen 2-Pane Split Canvas on Desktop, Seamless Stack on Mobile */}
              <div className="grid flex-1 min-h-0 grid-cols-1 overflow-y-auto lg:grid-cols-[minmax(320px,38%)_1fr] lg:overflow-hidden">
                {/* Left Pane: Prompt, Hint & Yaad Rakhna */}
                <section
                  className="flex flex-col justify-start border-b border-[#e9e4d8] bg-[#faf5e8]/80 px-6 py-6 sm:px-8 sm:py-7 lg:overflow-y-auto lg:border-b-0 lg:border-r lg:px-10 lg:py-9 dark:border-slate-800 dark:bg-slate-900/75"
                  aria-label="Recall prompt"
                >
                  <div className="mb-4 flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={getTypeBadgeClass(currentCard!.type)}>
                        {getTypeLabel(currentCard!.type)}
                      </span>
                      <span className={bucketBadge.className} data-testid="recall-card-bucket">
                        {bucketBadge.label}
                      </span>
                      <span className="recall-card-id">{currentCard!.id}</span>
                      {sessionIsEarlyReview ? (
                        <span className="inline-flex items-center rounded-full bg-blue-100 px-2 py-0.5 text-[11px] font-semibold text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                          Early review
                        </span>
                      ) : null}
                      {loopNotice ? (
                        <span className="recall-loop-toast sm:hidden">{loopNotice}</span>
                      ) : null}
                    </div>
                    <div className="qv-anchor-wrap flex shrink-0 items-center gap-1.5">
                      {onSaveConcept ? (
                        <>
                          <button
                            type="button"
                            className={`qv-pin-btn${pinCardId === currentCard!.id ? ' is-active' : ''}`}
                            aria-expanded={pinCardId === currentCard!.id}
                            aria-label={`Pin ${currentCard!.id} to Quick Revise`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setPinCardId((prev) => (prev === currentCard!.id ? null : currentCard!.id));
                            }}
                            data-testid="recall-pin-btn"
                          >
                            <Pin size={13} aria-hidden="true" />
                            <span className="hidden sm:inline">Pin</span>
                          </button>
                          {pinCardId === currentCard!.id ? (
                            <SaveConceptPopover
                              defaultSubject={resolveVaultSubject(
                                activeDeck.subject || activeDeckItem.subject,
                                chapterMap.get(currentCard!.chapterId),
                                activeDeck.title || activeDeckItem.title,
                              )}
                              initialHtml={
                                currentCard!.topic
                                  ? `<p><strong>${currentCard!.topic.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</strong></p>${currentCard!.answerHtml}`
                                  : currentCard!.answerHtml
                              }
                              initialSelectionUsed={false}
                              sourceLabel={`${activeDeck.title || activeDeckItem.title} · ${currentCard!.id}`}
                              onSave={async (item) => {
                                await onSaveConcept(item);
                                setPinCardId(null);
                              }}
                              onClose={() => setPinCardId(null)}
                            />
                          ) : null}
                        </>
                      ) : null}
                      {isOwner && onSaveDeckJson ? (
                        <button
                          type="button"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                          title="Edit card"
                          aria-label={`Edit card ${currentCard!.id}`}
                          onClick={() => {
                            setEditingCard(currentCard);
                            setEditorOpen(true);
                          }}
                        >
                          <Edit3 size={15} aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {currentCard!.topic ? (
                    <KaTeXText
                      as="h2"
                      text={currentCard!.topic}
                      className="recall-hand-title !text-[1.75rem] sm:!text-[2rem] !leading-[1.5] max-w-full break-words !mb-3"
                    />
                  ) : null}

                  <KaTeXBlock
                    html={currentCard!.prompt}
                    className="recall-prompt !text-[1.12rem] sm:!text-[1.2rem] !leading-[1.65]"
                    renderKey={`prompt-${currentCard!.id}-${sessionIndex}`}
                    onDiagramClick={onDiagramClick}
                  />

                  {currentCard!.hint ? (
                    <div className="mt-2">
                      <button
                        type="button"
                        className="recall-hint-toggle"
                        onClick={() => setShowHint((prev) => !prev)}
                        aria-expanded={showHint}
                      >
                        <Lightbulb size={13} aria-hidden="true" />
                        <span>{showHint ? 'Hide Hint' : 'Show Hint'}</span>
                      </button>
                      {showHint ? (
                        <KaTeXBlock
                          html={currentCard!.hint}
                          className="recall-hint-box"
                          renderKey={`hint-${currentCard!.id}`}
                          onDiagramClick={onDiagramClick}
                        />
                      ) : null}
                    </div>
                  ) : null}

                  {/* On Desktop, show Yaad Rakhna cleanly inside the left pane after reveal */}
                  {revealedCardMode && currentCard!.yaadRakhna ? (
                    <div className="recall-yaad-box mt-6 hidden lg:block">
                      <div className="recall-yaad-label">Yaad Rakhna</div>
                      <KaTeXBlock
                        html={currentCard!.yaadRakhna}
                        className="recall-yaad-text"
                        renderKey={`yaad-desktop-${currentCard!.id}`}
                        onDiagramClick={onDiagramClick}
                      />
                    </div>
                  ) : null}
                </section>

                {/* Right Pane: Expansive Full-Height Answer Sheet */}
                <section
                  className="flex flex-1 flex-col bg-[#fffdf8] px-6 py-6 sm:px-8 sm:py-7 lg:overflow-y-auto lg:px-12 lg:py-9 dark:bg-slate-950"
                  aria-label="Recall answer"
                >
                  {!revealedCardMode ? (
                    <button
                      type="button"
                      className="flex h-full min-h-[260px] w-full flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-blue-300/60 bg-white/55 px-6 py-10 text-center text-slate-600 transition hover:border-blue-500 hover:bg-blue-50/40 dark:border-blue-400/30 dark:bg-slate-900/40 dark:text-slate-300 dark:hover:border-blue-400 dark:hover:bg-blue-950/25"
                      onClick={() => setRevealedCardMode(true)}
                      data-testid="recall-reveal-btn"
                    >
                      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-blue-600 dark:bg-blue-950/70 dark:text-blue-400">
                        <Eye size={22} aria-hidden="true" />
                      </span>
                      <span className="text-base font-semibold text-slate-800 dark:text-slate-100">
                        Write on rough paper, then press{' '}
                        <kbd className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-xs font-bold dark:border-slate-600 dark:bg-slate-800">
                          Space
                        </kbd>{' '}
                        to reveal
                      </span>
                      <span className="text-sm text-slate-500 dark:text-slate-400">
                        or click anywhere in this answer sheet
                      </span>
                    </button>
                  ) : (
                    <div
                      className="flex h-full flex-col justify-start lg:justify-center"
                      data-testid="recall-answer-body"
                    >
                      <div className="mb-3 text-[11px] font-bold uppercase tracking-[0.08em] text-slate-400 dark:text-slate-500">
                        Answer
                      </div>
                      <KaTeXBlock
                        html={currentCard!.answerHtml}
                        className="recall-answer-ink is-focus-canvas"
                        renderKey={`ans-${currentCard!.id}`}
                        onDiagramClick={onDiagramClick}
                      />
                      {/* Mobile Yaad Rakhna below answer */}
                      {currentCard!.yaadRakhna ? (
                        <div className="recall-yaad-box mt-5 lg:hidden">
                          <div className="recall-yaad-label">Yaad Rakhna</div>
                          <KaTeXBlock
                            html={currentCard!.yaadRakhna}
                            className="recall-yaad-text"
                            renderKey={`yaad-mobile-${currentCard!.id}`}
                            onDiagramClick={onDiagramClick}
                          />
                        </div>
                      ) : null}
                    </div>
                  )}
                </section>
              </div>

              {/* Pinned Full-Width Bottom Action Dock with safe-area padding */}
              <footer
                className="flex min-h-16 shrink-0 items-center justify-center gap-2 border-t border-[#e9e4d8] bg-[#fffdf8]/95 px-3 py-2 backdrop-blur-sm sm:gap-3 sm:px-4 dark:border-slate-800 dark:bg-slate-900/95"
                style={{
                  paddingBottom: 'max(8px, env(safe-area-inset-bottom))',
                  paddingLeft: 'max(12px, env(safe-area-inset-left))',
                  paddingRight: 'max(12px, env(safe-area-inset-right))',
                }}
              >
                {!revealedCardMode ? (
                  <>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={handlePrevCard}
                      disabled={sessionIndex === 0}
                      aria-label="Previous card"
                    >
                      <ChevronLeft size={15} aria-hidden="true" />
                      <span className="hidden sm:inline">Prev</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary min-w-[180px] sm:min-w-[210px] flex-1 sm:flex-none justify-center"
                      onClick={() => setRevealedCardMode(true)}
                    >
                      <Eye size={15} aria-hidden="true" />
                      <span>Reveal <span className="hidden sm:inline">Answer (Space)</span></span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={handleNextCard}
                      disabled={sessionIndex >= sessionQueue.length - 1}
                      aria-label="Next card"
                    >
                      <span className="hidden sm:inline">Next</span>
                      <ChevronRight size={15} aria-hidden="true" />
                    </button>
                  </>
                ) : (
                  <div className="grid w-full max-w-xl grid-cols-3 gap-2 sm:flex sm:w-auto sm:items-center sm:gap-3">
                    <button
                      type="button"
                      className="btn recall-btn-forgot justify-center px-2 sm:px-4 text-xs sm:text-sm"
                      onClick={handleMarkForgot}
                      data-testid="recall-forgot-btn"
                    >
                      <RotateCcw size={13} aria-hidden="true" className="hidden sm:inline" />
                      <span>
                        Forgot <span className="hidden sm:inline">(1)</span>
                        <span className="ml-1.5 hidden font-mono text-[11px] opacity-80 sm:inline">
                          · {currentIntervalPreview.forgot}
                        </span>
                      </span>
                    </button>
                    <button
                      type="button"
                      className="btn recall-btn-gotit justify-center px-2 sm:px-4 text-xs sm:text-sm"
                      onClick={handleMarkGotIt}
                      data-testid="recall-gotit-btn"
                    >
                      <span>
                        Got It ✓ <span className="hidden sm:inline">(2)</span>
                        <span className="ml-1 hidden font-mono text-[11px] opacity-90 sm:inline">
                          · {currentIntervalPreview.good}
                        </span>
                      </span>
                    </button>
                    <button
                      type="button"
                      className="btn recall-btn-easy justify-center px-2 sm:px-4 text-xs sm:text-sm"
                      onClick={handleMarkEasy}
                      data-testid="recall-easy-btn"
                    >
                      <span>
                        Easy <span className="hidden sm:inline">(3)</span>
                        <span className="ml-1.5 hidden font-mono text-[11px] opacity-85 sm:inline">
                          · {currentIntervalPreview.easy}
                        </span>
                      </span>
                    </button>
                  </div>
                )}
              </footer>
            </div>
          )
        ) : viewMode === 'browse' ? (
          /* SEARCHABLE CARD BROWSER — Find, filter & jump to any card in this deck */
          <div
            className="flex-1 overflow-y-auto px-4 py-5 sm:px-6 lg:px-8"
            style={{ paddingBottom: 'max(24px, env(safe-area-inset-bottom))' }}
            data-testid="recall-browser-view"
          >
            <div className="mx-auto max-w-[1440px] space-y-4">
              <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs sm:p-4 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
                  <div className="relative flex-1">
                    <Search
                      size={15}
                      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-9 text-sm text-slate-900 outline-none focus:border-blue-500 focus:bg-white [&::-webkit-search-cancel-button]:hidden dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-900"
                      placeholder="Search cards by topic, formula, ID, chapter, or trap..."
                      value={browseQuery}
                      onChange={(e) => setBrowseQuery(e.target.value)}
                      data-testid="recall-browser-search"
                      autoComplete="off"
                    />
                    {browseQuery ? (
                      <button
                        type="button"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                        aria-label="Clear card search"
                        onClick={() => setBrowseQuery('')}
                      >
                        <X size={15} aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
                    <select
                      className="col-span-2 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium text-slate-800 outline-none focus:border-blue-500 sm:w-auto dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      value={browseChapter}
                      onChange={(e) => setBrowseChapter(e.target.value)}
                      aria-label="Filter cards by chapter"
                    >
                      <option value="All">All Chapters ({activeDeck.cards.length})</option>
                      {activeDeck.chapters.map((ch) => (
                        <option key={ch.id} value={ch.id}>
                          {ch.title}
                        </option>
                      ))}
                    </select>
                    <select
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium text-slate-800 outline-none focus:border-blue-500 sm:w-auto dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      value={browseType}
                      onChange={(e) => setBrowseType(e.target.value as 'All' | RecallCardType)}
                      aria-label="Filter cards by type"
                    >
                      {TYPE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label === 'All' ? 'All Types' : opt.label}
                        </option>
                      ))}
                    </select>
                    <select
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium text-slate-800 outline-none focus:border-blue-500 sm:w-auto dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      value={browseBucket}
                      onChange={(e) => setBrowseBucket(e.target.value as 'All' | RecallCardBucket)}
                      aria-label="Filter cards by review status"
                    >
                      {BROWSE_BUCKET_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    {(browseQuery || browseChapter !== 'All' || browseType !== 'All' || browseBucket !== 'All') ? (
                      <button
                        type="button"
                        className="col-span-2 justify-self-start text-xs font-semibold text-blue-600 hover:underline sm:col-span-1 sm:justify-self-auto dark:text-blue-400"
                        onClick={() => {
                          setBrowseQuery('');
                          setBrowseChapter('All');
                          setBrowseType('All');
                          setBrowseBucket('All');
                        }}
                      >
                        Reset
                      </button>
                    ) : null}
                  </div>
                </div>
                <div className="mt-2.5 flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
                  <span>{`Showing ${browsedCards.length} of ${activeDeck.cards.length} cards`}</span>
                  <span className="hidden sm:inline">Tap any card to study it in Focus Mode</span>
                </div>
              </div>

              {browsedCards.length === 0 ? (
                <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    No matching cards
                  </h2>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    Try a different keyword or reset the browser filters.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                  {browsedCards.map((card) => {
                    const b = classifyRecallCard(card.id, activeProgress);
                    const cState = getEffectiveCardState(activeProgress, card.id);
                    const badge = getBucketBadge(b, cState?.lapses ?? 0, null, formatTimeUntilDue(cState?.dueAt));
                    const isPinOpen = pinCardId === `browse-${card.id}`;
                    return (
                      <article
                        key={card.id}
                        className="group relative flex cursor-pointer flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-blue-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-700"
                        onClick={() => handleJumpToCardFromBrowser(card)}
                        data-testid={`recall-browse-card-${card.id}`}
                      >
                        <div className="mb-2 flex items-start justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="recall-card-id">{card.id}</span>
                            <span className={getTypeBadgeClass(card.type)}>
                              {getTypeLabel(card.type)}
                            </span>
                            <span className={badge.className}>{badge.label}</span>
                          </div>
                          {onSaveConcept ? (
                            <div
                              className="qv-anchor-wrap shrink-0"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border transition ${
                                  isPinOpen
                                    ? 'border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                                    : 'border-slate-200 text-slate-400 hover:bg-slate-50 hover:text-blue-600 dark:border-slate-700 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-blue-400'
                                }`}
                                title={`Pin ${card.id} to Quick Revise`}
                                aria-label={`Pin ${card.id} to Quick Revise`}
                                onClick={() => setPinCardId(isPinOpen ? null : `browse-${card.id}`)}
                              >
                                <Pin size={13} aria-hidden="true" />
                              </button>
                              {isPinOpen ? (
                                <SaveConceptPopover
                                  defaultSubject={resolveVaultSubject(
                                    activeDeck.subject || activeDeckItem.subject,
                                    chapterMap.get(card.chapterId),
                                    activeDeck.title || activeDeckItem.title,
                                  )}
                                  initialHtml={
                                    card.topic
                                      ? `<p><strong>${card.topic.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</strong></p>${card.answerHtml}`
                                      : card.answerHtml
                                  }
                                  initialSelectionUsed={false}
                                  sourceLabel={`${activeDeck.title || activeDeckItem.title} · ${card.id}`}
                                  onSave={async (item) => {
                                    await onSaveConcept(item);
                                    setPinCardId(null);
                                  }}
                                  onClose={() => setPinCardId(null)}
                                />
                              ) : null}
                            </div>
                          ) : null}
                        </div>

                        {card.topic ? (
                          <KaTeXText
                            as="h3"
                            text={card.topic}
                            className="mb-1 text-sm font-bold leading-snug text-slate-900 dark:text-slate-100"
                          />
                        ) : null}

                        <KaTeXBlock
                          html={card.prompt}
                          className="line-clamp-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300"
                          renderKey={`browse-prompt-${card.id}`}
                        />

                        <div className="mt-auto flex items-center justify-between pt-3 text-[11px] font-medium text-slate-400 dark:text-slate-500">
                          <span className="truncate">{chapterMap.get(card.chapterId) || ''}</span>
                          <span className="shrink-0 font-semibold text-blue-600 opacity-80 group-hover:opacity-100 dark:text-blue-400">
                            Open →
                          </span>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : (
          /* BLANK SHEET MODE — Full-Width 2-Column Sheet inside Full-Screen Shell */
          <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6 lg:px-8" style={{ paddingBottom: 'max(24px, env(safe-area-inset-bottom))' }}>
            <div className="mx-auto max-w-[1440px]">
              {filteredCards.length === 0 ? (
                <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    No cards match these filters
                  </h2>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    Reset filters to view the blank sheet.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
                  {filteredCards.map((card, idx) => {
                    const isRevealed = Boolean(sheetRevealedIds[card.id]);
                    const isMastered = masteredSet.has(card.id);
                    return (
                      <article
                        key={card.id}
                        className={`recall-paper recall-sheet-card${isRevealed ? ' is-revealed' : ''}`}
                        data-card-id={card.id}
                        onClick={() =>
                          setSheetRevealedIds((prev) => ({
                            ...prev,
                            [card.id]: !prev[card.id],
                          }))
                        }
                      >
                        <div className="recall-card-head">
                          <div className="recall-card-badges">
                            <span className="recall-sheet-num">#{idx + 1}</span>
                            <span className={getTypeBadgeClass(card.type)}>
                              {getTypeLabel(card.type)}
                            </span>
                            <KaTeXText
                              text={chapterMap.get(card.chapterId) || card.id}
                              className="recall-card-id"
                            />
                            {isMastered ? (
                              <span className="recall-mastered-tag">
                                <Check size={11} aria-hidden="true" /> Mastered
                              </span>
                            ) : null}
                          </div>
                          <div className="recall-sheet-head-actions qv-anchor-wrap">
                            {onSaveConcept ? (
                              <>
                                <button
                                  type="button"
                                  className={`qv-pin-btn${pinCardId === `sheet-${card.id}` ? ' is-active' : ''}`}
                                  aria-label={`Pin ${card.id} to Quick Revise`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setPinCardId((prev) => (prev === `sheet-${card.id}` ? null : `sheet-${card.id}`));
                                  }}
                                >
                                  <Pin size={12} aria-hidden="true" />
                                </button>
                                {pinCardId === `sheet-${card.id}` ? (
                                  <SaveConceptPopover
                                    defaultSubject={resolveVaultSubject(
                                      activeDeck.subject || activeDeckItem.subject,
                                      chapterMap.get(card.chapterId),
                                      activeDeck.title || activeDeckItem.title,
                                    )}
                                    initialHtml={
                                      card.topic
                                        ? `<p><strong>${card.topic.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</strong></p>${card.answerHtml}`
                                        : card.answerHtml
                                    }
                                    initialSelectionUsed={false}
                                    sourceLabel={`${activeDeck.title || activeDeckItem.title} · ${card.id}`}
                                    onSave={async (item) => {
                                      await onSaveConcept(item);
                                      setPinCardId(null);
                                    }}
                                    onClose={() => setPinCardId(null)}
                                  />
                                ) : null}
                              </>
                            ) : null}
                            <button
                              type="button"
                              className="recall-hint-toggle"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSheetRevealedIds((prev) => ({
                                  ...prev,
                                  [card.id]: !prev[card.id],
                                }));
                              }}
                            >
                              {isRevealed ? <EyeOff size={13} /> : <Eye size={13} />}
                              <span>{isRevealed ? 'Hide' : 'Reveal'}</span>
                            </button>
                            {isOwner && onSaveDeckJson ? (
                              <button
                                type="button"
                                className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                                title="Edit card"
                                aria-label={`Edit card ${card.id}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setEditingCard(card);
                                  setEditorOpen(true);
                                }}
                              >
                                <Edit3 size={13} aria-hidden="true" />
                              </button>
                            ) : null}
                          </div>
                        </div>

                        {card.topic ? (
                          <KaTeXText
                            as="h3"
                            text={card.topic}
                            className="recall-hand-title-sm"
                          />
                        ) : null}

                        <KaTeXBlock
                          html={card.prompt}
                          className="recall-prompt recall-prompt-sheet"
                          renderKey={`sheet-prompt-${card.id}`}
                          onDiagramClick={onDiagramClick}
                        />

                        <div className={`recall-sheet-answer${isRevealed ? ' is-revealed' : ' is-blurred'}`}>
                          <KaTeXBlock
                            html={card.answerHtml}
                            className="recall-answer-ink"
                            renderKey={`sheet-ans-${card.id}`}
                            onDiagramClick={onDiagramClick}
                          />
                          {card.yaadRakhna ? (
                            <div className="recall-yaad-box">
                              <div className="recall-yaad-label">Yaad Rakhna</div>
                              <KaTeXBlock
                                html={card.yaadRakhna}
                                className="recall-yaad-text"
                                renderKey={`sheet-yaad-${card.id}`}
                                onDiagramClick={onDiagramClick}
                              />
                            </div>
                          ) : null}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        <CardEditorModal
          open={editorOpen}
          deck={activeDeck}
          initialCard={editingCard}
          defaultChapterId={chapterFilter !== 'All' ? chapterFilter : activeDeck.chapters[0]?.id || ''}
          saving={savingDeck}
          onClose={() => {
            if (!savingDeck) {
              setEditorOpen(false);
              setEditingCard(null);
            }
          }}
          onSave={handleSaveCard}
        />
      </div>
    );

    return typeof document !== 'undefined' ? createPortal(focusOverlay, document.body) : focusOverlay;
  }

  // =========================================================
  // LIBRARY VIEW
  // =========================================================
  return (
    <div className="recall-shell">
      <section className="library-head" aria-label="Recall overview">
        <div>
          <h1 className="library-title">Recall Decks</h1>
          <p className="library-meta">
            {decks.length > 0
              ? `${decks.length} blank formula & process ${decks.length === 1 ? 'deck' : 'decks'} · Write on rough paper before revealing`
              : 'Blank formula & process decks for active recall on rough paper'}
          </p>
        </div>
        {isOwner && onOpenOwnerUpload ? (
          <button type="button" className="btn btn-primary" onClick={onOpenOwnerUpload}>
            <Plus size={15} aria-hidden="true" />
            <span>Upload Deck</span>
          </button>
        ) : null}
      </section>

      {loadError ? (
        <div className="alert alert-error" style={{ marginBottom: '16px' }}>
          {loadError}
        </div>
      ) : null}

      {/* Bordered Filter Toolbar Card (matching Starred & Quick Revise) */}
      <section className="filter-toolbar-card" aria-label="Filter Recall Decks">
        <div className="filter-toolbar-row">
          <nav className="subject-pills" aria-label="Filter decks by subject">
            {RECALL_SUBJECT_FILTERS.map((sub) => {
              const count =
                sub === 'All'
                  ? decks.length
                  : decks.filter((d) => matchesRecallSubjectFilter(d.subject, sub)).length;
              return (
                <button
                  key={sub}
                  type="button"
                  className="filter-pill"
                  aria-pressed={subjectFilter === sub}
                  onClick={() => setSubjectFilter(sub)}
                >
                  <span>{sub}</span>
                  <span className="pill-count">{count}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="filter-toolbar-search">
          <span className="search-icon" aria-hidden="true">
            <Search size={16} />
          </span>
          <input
            type="search"
            className="search-input"
            placeholder="Search recall decks by unit or topic..."
            aria-label="Search recall decks"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            autoComplete="off"
          />
          {searchQuery ? (
            <button
              type="button"
              className="search-clear"
              aria-label="Clear recall search"
              onClick={() => setSearchQuery('')}
            >
              <X size={15} aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </section>

      {filteredDecks.length > 0 ? (
        <section
          className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3"
          aria-label="Available Recall Decks"
        >
          {filteredDecks.map((item) => {
            const cached = deckCache[item.id];
            const prog = progressMap[item.id];
            const sched = cached ? computeDeckScheduleStats(cached.cards, prog) : null;
            const totalCards = cached
              ? sched!.total
              : Number(item.cards ?? item.cardCount ?? 0) || 0;
            const totalChapters = cached
              ? cached.chapters.length
              : Number(item.chapters ?? item.chapterCount ?? 0) || 0;
            const masteredCount = cached
              ? sched!.mastered
              : (prog?.masteredIds || []).length;
            const clampedMastered = totalCards > 0 ? Math.min(totalCards, masteredCount) : masteredCount;
            const pct = totalCards > 0 ? Math.round((clampedMastered / totalCards) * 100) : 0;
            const hasStarted = Boolean(
              prog &&
                ((prog.masteredIds || []).length > 0 ||
                  (prog.forgotIds || []).length > 0 ||
                  (prog.cardStates && Object.keys(prog.cardStates).length > 0)),
            );
            const fallbackRemaining = Math.max(0, totalCards - clampedMastered);
            const batchSize = sched
              ? sched.suggestedSessionSize
              : Math.min(DEFAULT_RECALL_SESSION_SIZE, fallbackRemaining || totalCards);
            const ctaLabel =
              loadingDeckId === item.id
                ? 'Opening…'
                : sched && sched.actionableNow === 0 && totalCards > 0
                  ? 'Review Early'
                  : hasStarted
                    ? `Resume Recall (${batchSize})`
                    : `Start Recall (${batchSize})`;

            return (
              <article
                key={item.id}
                className="flex flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-slate-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
              >
                {/* Top row: Subject badge left, muted Edit/Delete icons top-right (Owner Mode only) */}
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                      {item.subject || 'Other'}
                    </span>
                    {sched && sched.avgRetention !== null ? (
                      <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 tabular-nums dark:bg-emerald-950/50 dark:text-emerald-300">
                        {`${sched.avgRetention}% ret.`}
                      </span>
                    ) : null}
                  </div>
                  {isOwner ? (
                    <div className="flex items-center gap-1">
                      {onEditDeckMeta ? (
                        <button
                          type="button"
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                          title="Edit deck info"
                          aria-label={`Edit ${item.title}`}
                          onClick={() => onEditDeckMeta(item)}
                        >
                          <Edit3 size={14} aria-hidden="true" />
                        </button>
                      ) : null}
                      {onDeleteDeck ? (
                        <button
                          type="button"
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-red-50 hover:text-red-600 dark:text-slate-500 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                          title="Delete deck"
                          aria-label={`Delete ${item.title}`}
                          onClick={() => onDeleteDeck(item)}
                        >
                          <Trash2 size={14} aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </div>

                {/* Middle: Bold Unit Title, compact metadata, thin progress bar */}
                <KaTeXText
                  as="h2"
                  text={item.title}
                  className="text-base font-bold leading-snug text-slate-900 dark:text-slate-100"
                />
                <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                  {totalChapters > 0
                    ? `${totalChapters} ${totalChapters === 1 ? 'chapter' : 'chapters'}`
                    : 'Unit deck'}
                  {totalCards > 0 ? ` · ${totalCards} ${totalCards === 1 ? 'card' : 'cards'}` : ''}
                </p>

                {sched ? (
                  <p className="mt-1.5 text-[11px] font-semibold tabular-nums text-slate-600 dark:text-slate-300">
                    {sched.actionableNow === 0 ? (
                      <span className="text-emerald-600 dark:text-emerald-400">
                        {`All caught up${sched.nextDueLabel ? ` · Next review ${sched.nextDueLabel}` : ''}`}
                      </span>
                    ) : (
                      <>
                        {sched.weak > 0 ? (
                          <span className="text-red-600 dark:text-red-400">{`${sched.weak} weak`}</span>
                        ) : null}
                        {sched.weak > 0 && (sched.due > 0 || sched.newCount > 0) ? ' · ' : null}
                        {sched.due > 0 ? (
                          <span className="text-amber-600 dark:text-amber-400">{`${sched.due} due`}</span>
                        ) : null}
                        {sched.due > 0 && sched.newCount > 0 ? ' · ' : null}
                        {sched.newCount > 0 ? <span>{`${sched.newCount} new`}</span> : null}
                      </>
                    )}
                  </p>
                ) : hasStarted ? (
                  <p className="mt-1.5 text-[11px] font-semibold tabular-nums text-blue-600 dark:text-blue-400">
                    {`${fallbackRemaining} remaining to recall`}
                  </p>
                ) : null}

                <div className="mt-3.5 mb-5 space-y-1.5">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className="h-full rounded-full bg-blue-600 transition-all duration-200 dark:bg-blue-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs font-medium tabular-nums text-slate-500 dark:text-slate-400">
                    <span>{`${clampedMastered} / ${totalCards || '?'} mastered`}</span>
                    <span className="font-semibold text-slate-700 dark:text-slate-200">{`${pct}%`}</span>
                  </div>
                </div>

                {/* Bottom: Clean normal-sized Start / Resume Recall button */}
                <div className="mt-auto flex items-center justify-between border-t border-slate-100 pt-4 dark:border-slate-800">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={loadingDeckId === item.id}
                    onClick={() => openDeck(item)}
                    data-testid={`start-recall-${item.id}`}
                  >
                    {ctaLabel}
                  </button>
                </div>
              </article>
            );
          })}
        </section>
      ) : (
        <div className="state-panel">
          <div className="state-icon" aria-hidden="true">
            {decks.length > 0 ? <Search size={22} /> : <BookOpen size={22} />}
          </div>
          <h2 className="state-title">
            {decks.length > 0 ? 'No matching recall decks' : 'No recall decks yet'}
          </h2>
          <p className="state-desc">
            {decks.length > 0
              ? 'Try picking a different subject filter or clearing your search.'
              : 'Upload a studyhub-recall-v1 JSON deck in Owner Mode to practice blank-sheet recall for formulas, processes, and exam traps.'}
          </p>
          {decks.length > 0 ? (
            <button
              type="button"
              className="btn btn-primary"
              style={{ marginTop: '8px' }}
              onClick={() => {
                setSubjectFilter('All');
                setSearchQuery('');
              }}
            >
              Reset Filters
            </button>
          ) : isOwner && onOpenOwnerUpload ? (
            <button
              type="button"
              className="btn btn-primary"
              style={{ marginTop: '8px' }}
              onClick={onOpenOwnerUpload}
            >
              + Upload Recall Deck
            </button>
          ) : null}
        </div>
      )}
    </div>
  );
};
