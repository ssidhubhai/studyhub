import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { RecallProgressRecord } from '../lib/db';
import {
  computeDeckMastery,
  filterRecallCards,
  getNextSequentialCardId,
  markCardForgot,
  markCardMastered,
  matchesRecallSubjectFilter,
  normalizeRecallCardType,
  RECALL_SUBJECT_FILTERS,
  requeueForgotCard,
  validateRecallDeck,
  type RecallCard,
  type RecallCardType,
  type RecallDeck,
} from '../lib/recall-helpers';
import { renderKaTeXInElement, sanitizeHtmlFragment } from '../lib/render-utils';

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
  onSaveDeckJson?: (item: RecallDeckManifestItem, updatedDeck: RecallDeck) => Promise<void>;
  onEditDeckMeta?: (item: RecallDeckManifestItem) => void;
  onDeleteDeck?: (item: RecallDeckManifestItem) => void;
  onOpenOwnerUpload?: () => void;
  onDiagramClick?: (target: HTMLElement) => void;
  onNotify?: (message: string, variant?: 'success' | 'error') => void;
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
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
  onSaveDeckJson,
  onEditDeckMeta,
  onDeleteDeck,
  onOpenOwnerUpload,
  onDiagramClick,
  onNotify,
}) => {
  const [subjectFilter, setSubjectFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [activeDeckItem, setActiveDeckItem] = useState<RecallDeckManifestItem | null>(null);
  const [activeDeck, setActiveDeck] = useState<RecallDeck | null>(null);
  const [loadingDeckId, setLoadingDeckId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string>('');

  // Workspace filters
  const [chapterFilter, setChapterFilter] = useState<string>('All');
  const [typeFilter, setTypeFilter] = useState<'All' | RecallCardType>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | 'to-learn' | 'mastered'>('All');
  const [viewMode, setViewMode] = useState<'card' | 'sheet'>('card');

  // Card Mode session queue
  const [sessionQueue, setSessionQueue] = useState<RecallCard[]>([]);
  const [sessionIndex, setSessionIndex] = useState<number>(0);
  const [showHint, setShowHint] = useState<boolean>(false);
  const [revealedCardMode, setRevealedCardMode] = useState<boolean>(false);
  const [loopNotice, setLoopNotice] = useState<string>('');

  // Blank Sheet Mode reveals
  const [sheetRevealedIds, setSheetRevealedIds] = useState<Record<string, boolean>>({});

  // Owner Mode card editor
  const [editorOpen, setEditorOpen] = useState<boolean>(false);
  const [editingCard, setEditingCard] = useState<RecallCard | null>(null);
  const [savingDeck, setSavingDeck] = useState<boolean>(false);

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
  const forgotSet = useMemo(
    () => new Set(activeProgress?.forgotIds || []),
    [activeProgress?.forgotIds],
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

  // Keep Card Mode queue initialized when deck or filters change (NOT on every single mastery toggle
  // so clicking "Got It" or "Forgot" keeps the active loop predictable).
  const rebuildQueue = useCallback(
    (deck: RecallDeck, ch: string, ty: 'All' | RecallCardType, st: 'All' | 'to-learn' | 'mastered') => {
      const mSet = new Set(progressMap[deck.id || activeDeckItem?.id || '']?.masteredIds || []);
      const nextList = filterRecallCards(deck.cards, mSet, {
        chapterId: ch,
        type: ty,
        status: st,
      });
      setSessionQueue(nextList);
      setSessionIndex(0);
      setShowHint(false);
      setRevealedCardMode(false);
      setLoopNotice('');
    },
    [progressMap, activeDeckItem?.id],
  );

  const openDeck = async (item: RecallDeckManifestItem) => {
    setLoadError('');
    setLoadingDeckId(item.id);
    try {
      const cached = deckCache[item.id];
      const loaded = cached || (await onLoadDeck(item));
      setActiveDeckItem(item);
      setActiveDeck(loaded);
      const savedProgress = progressMap[item.id];
      const initialChapter =
        savedProgress?.lastChapterId &&
        loaded.chapters.some((c) => c.id === savedProgress.lastChapterId)
          ? savedProgress.lastChapterId
          : 'All';
      setChapterFilter(initialChapter);
      setTypeFilter('All');
      setStatusFilter('All');
      setViewMode('card');
      setSheetRevealedIds({});
      const mSet = new Set(savedProgress?.masteredIds || []);
      const initialCards = filterRecallCards(loaded.cards, mSet, {
        chapterId: initialChapter,
        type: 'All',
        status: 'All',
      });
      setSessionQueue(initialCards);
      setSessionIndex(0);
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

  const handleBackToLibrary = () => {
    setActiveDeckItem(null);
    setActiveDeck(null);
    setSessionQueue([]);
    setSessionIndex(0);
    setShowHint(false);
    setRevealedCardMode(false);
    setSheetRevealedIds({});
    setEditorOpen(false);
    setEditingCard(null);
    setLoopNotice('');
  };

  const handleChapterChange = (nextChapterId: string) => {
    setChapterFilter(nextChapterId);
    if (activeDeck) {
      rebuildQueue(activeDeck, nextChapterId, typeFilter, statusFilter);
    }
    if (activeDeckItem) {
      const prev = progressMap[activeDeckItem.id] || {
        deckId: activeDeckItem.id,
        masteredIds: [],
        forgotIds: [],
        updatedAt: new Date().toISOString(),
      };
      onSaveProgress({
        ...prev,
        lastChapterId: nextChapterId === 'All' ? undefined : nextChapterId,
        updatedAt: new Date().toISOString(),
      });
    }
  };

  const handleTypeChange = (nextType: 'All' | RecallCardType) => {
    setTypeFilter(nextType);
    if (activeDeck) {
      rebuildQueue(activeDeck, chapterFilter, nextType, statusFilter);
    }
  };

  const handleStatusChange = (nextStatus: 'All' | 'to-learn' | 'mastered') => {
    setStatusFilter(nextStatus);
    if (activeDeck) {
      rebuildQueue(activeDeck, chapterFilter, typeFilter, nextStatus);
    }
  };

  const currentCard = sessionQueue[sessionIndex] || null;
  const sessionDone = sessionQueue.length > 0 && sessionIndex >= sessionQueue.length;

  const handleMarkForgot = useCallback(() => {
    if (!activeDeckItem || !currentCard) return;
    const updatedProgress = markCardForgot(activeProgress, activeDeckItem.id, currentCard.id);
    onSaveProgress(updatedProgress);

    const nextQueue = requeueForgotCard(sessionQueue, sessionIndex, { minGap: 3, maxGap: 5 });
    const reInsertedIndex = nextQueue.lastIndexOf(currentCard);
    const spotsAhead = Math.max(1, reInsertedIndex - sessionIndex);
    setSessionQueue(nextQueue);
    setSessionIndex((prev) => prev + 1);
    setShowHint(false);
    setRevealedCardMode(false);
    setLoopNotice(`Looping back in ${spotsAhead} card${spotsAhead === 1 ? '' : 's'}`);
    window.setTimeout(() => setLoopNotice(''), 2000);
  }, [activeDeckItem, activeProgress, currentCard, onSaveProgress, sessionIndex, sessionQueue]);

  const handleMarkGotIt = useCallback(() => {
    if (!activeDeckItem || !currentCard) return;
    const updatedProgress = markCardMastered(activeProgress, activeDeckItem.id, currentCard.id);
    onSaveProgress(updatedProgress);

    setSessionIndex((prev) => prev + 1);
    setShowHint(false);
    setRevealedCardMode(false);
    setLoopNotice('');
  }, [activeDeckItem, activeProgress, currentCard, onSaveProgress]);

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
    sessionDone,
    currentCard,
    revealedCardMode,
    handlePrevCard,
    handleNextCard,
    handleMarkForgot,
    handleMarkGotIt,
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
  // ACTIVE WORKSPACE VIEW (Notebook Aesthetic)
  // =========================================================
  if (activeDeckItem && activeDeck) {
    const mastery = computeDeckMastery(activeDeck.cards, activeProgress);

    return (
      <div className="recall-workspace">
        <div className="recall-ws-topbar">
          <div className="recall-ws-left">
            <button
              type="button"
              className="btn btn-sm"
              onClick={handleBackToLibrary}
              data-testid="recall-back-btn"
            >
              <ArrowLeft size={14} aria-hidden="true" />
              <span>Library</span>
            </button>
            <div className="recall-ws-title-group">
              <h1 className="recall-ws-title">{activeDeck.title || activeDeckItem.title}</h1>
              <span className="recall-ws-meta">
                {`${activeDeck.subject} · ${mastery.mastered}/${mastery.total} mastered · v${activeDeck.version || 1}`}
              </span>
            </div>
          </div>

          <div className="recall-ws-actions">
            <div className="segmented" role="group" aria-label="Recall mode">
              <button
                type="button"
                className="seg-btn"
                aria-pressed={viewMode === 'card'}
                onClick={() => setViewMode('card')}
                data-testid="recall-mode-card"
              >
                <Layers size={13} aria-hidden="true" />
                <span>Card Mode</span>
              </button>
              <button
                type="button"
                className="seg-btn"
                aria-pressed={viewMode === 'sheet'}
                onClick={() => setViewMode('sheet')}
                data-testid="recall-mode-sheet"
              >
                <FileText size={13} aria-hidden="true" />
                <span>Blank Sheet</span>
              </button>
            </div>

            {viewMode === 'sheet' && filteredCards.length > 0 ? (
              <button
                type="button"
                className="btn btn-sm"
                onClick={toggleAllSheet}
                data-testid="recall-toggle-all"
              >
                {allSheetRevealed ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
                <span>{allSheetRevealed ? 'Hide All' : 'Reveal All'}</span>
              </button>
            ) : null}

            {isOwner && onSaveDeckJson ? (
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => {
                  setEditingCard(null);
                  setEditorOpen(true);
                }}
                data-testid="recall-add-card-btn"
              >
                <Plus size={14} aria-hidden="true" />
                <span>Add Card</span>
              </button>
            ) : null}
          </div>
        </div>

        {/* Workspace Filters Bar */}
        <section className="recall-ws-filters" aria-label="Filter recall cards">
          <div className="recall-filter-row">
            <div className="recall-chapter-pills" role="group" aria-label="Filter by chapter">
              <button
                type="button"
                className="filter-pill"
                aria-pressed={chapterFilter === 'All'}
                onClick={() => handleChapterChange('All')}
              >
                All Chapters
              </button>
              {activeDeck.chapters.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  className="filter-pill"
                  aria-pressed={chapterFilter === ch.id}
                  onClick={() => handleChapterChange(ch.id)}
                >
                  {ch.title}
                </button>
              ))}
            </div>
          </div>

          <div className="recall-filter-row recall-filter-row-secondary">
            <div className="recall-inline-group" role="group" aria-label="Filter by card type">
              {TYPE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className="filter-pill filter-pill-sm"
                  aria-pressed={typeFilter === opt.value}
                  onClick={() => handleTypeChange(opt.value)}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="segmented" role="group" aria-label="Filter by mastery status">
              {STATUS_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className="seg-btn"
                  aria-pressed={statusFilter === opt.value}
                  onClick={() => handleStatusChange(opt.value)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* CARD MODE */}
        {viewMode === 'card' ? (
          sessionQueue.length === 0 ? (
            <div className="state-panel">
              <div className="state-icon">
                <BookOpen size={22} />
              </div>
              <h2 className="state-title">No cards match these filters</h2>
              <p className="state-desc">
                Try switching back to All Chapters, All Types, or All Statuses to practice again.
              </p>
              <button
                type="button"
                className="btn btn-primary"
                style={{ marginTop: '8px' }}
                onClick={() => {
                  setChapterFilter('All');
                  setTypeFilter('All');
                  setStatusFilter('All');
                  rebuildQueue(activeDeck, 'All', 'All', 'All');
                }}
              >
                Reset Filters
              </button>
            </div>
          ) : sessionDone ? (
            <div className="recall-paper recall-done-panel">
              <div className="recall-done-icon">
                <Sparkles size={28} />
              </div>
              <h2 className="recall-hand-title">Session Complete!</h2>
              <p className="recall-done-desc">
                {`You ran through ${sessionQueue.length} recall checks. ${mastery.mastered} of ${mastery.total} cards in this deck are now mastered.`}
              </p>
              <div className="recall-done-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => rebuildQueue(activeDeck, chapterFilter, typeFilter, statusFilter)}
                >
                  <RotateCcw size={14} aria-hidden="true" />
                  <span>Practice Again</span>
                </button>
                <button type="button" className="btn" onClick={() => setViewMode('sheet')}>
                  <FileText size={14} aria-hidden="true" />
                  <span>Review Blank Sheet</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="recall-card-stage">
              <div className="recall-stage-meta">
                <span>
                  {`Card ${sessionIndex + 1} of ${sessionQueue.length}`}
                  {chapterMap.get(currentCard!.chapterId)
                    ? ` · ${chapterMap.get(currentCard!.chapterId)}`
                    : ''}
                </span>
                <div className="recall-stage-meta-right">
                  {loopNotice ? <span className="recall-loop-toast">{loopNotice}</span> : null}
                  {masteredSet.has(currentCard!.id) ? (
                    <span className="recall-mastered-tag">
                      <Check size={12} aria-hidden="true" /> Mastered
                    </span>
                  ) : forgotSet.has(currentCard!.id) ? (
                    <span className="recall-forgot-tag">Looping</span>
                  ) : null}
                </div>
              </div>

              <article
                className="recall-paper recall-card"
                data-card-id={currentCard!.id}
                data-card-type={currentCard!.type}
              >
                <div className="recall-card-head">
                  <div className="recall-card-badges">
                    <span className={getTypeBadgeClass(currentCard!.type)}>
                      {getTypeLabel(currentCard!.type)}
                    </span>
                    <span className="recall-card-id">{currentCard!.id}</span>
                  </div>
                  {isOwner && onSaveDeckJson ? (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => {
                        setEditingCard(currentCard);
                        setEditorOpen(true);
                      }}
                    >
                      <Edit3 size={13} aria-hidden="true" />
                      <span>Edit</span>
                    </button>
                  ) : null}
                </div>

                {currentCard!.topic ? (
                  <h2 className="recall-hand-title">{currentCard!.topic}</h2>
                ) : null}

                <KaTeXBlock
                  html={currentCard!.prompt}
                  className="recall-prompt"
                  renderKey={`prompt-${currentCard!.id}-${sessionIndex}`}
                  onDiagramClick={onDiagramClick}
                />

                {currentCard!.hint ? (
                  <div className="recall-hint-wrap">
                    <button
                      type="button"
                      className="recall-hint-toggle"
                      onClick={() => setShowHint((prev) => !prev)}
                      aria-expanded={showHint}
                    >
                      <Lightbulb size={14} aria-hidden="true" />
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

                <div className={`recall-answer-zone${revealedCardMode ? ' is-revealed' : ''}`}>
                  {!revealedCardMode ? (
                    <button
                      type="button"
                      className="recall-reveal-mask"
                      onClick={() => setRevealedCardMode(true)}
                      data-testid="recall-reveal-btn"
                    >
                      <Eye size={18} aria-hidden="true" />
                      <span className="recall-reveal-mask-title">
                        Write on rough paper, then press <kbd>Space</kbd> to reveal
                      </span>
                      <span className="recall-reveal-mask-sub">or click here to check answer</span>
                    </button>
                  ) : (
                    <div className="recall-answer-body" data-testid="recall-answer-body">
                      <KaTeXBlock
                        html={currentCard!.answerHtml}
                        className="recall-answer-ink"
                        renderKey={`ans-${currentCard!.id}`}
                        onDiagramClick={onDiagramClick}
                      />
                      {currentCard!.yaadRakhna ? (
                        <div className="recall-yaad-box">
                          <div className="recall-yaad-label">Yaad Rakhna</div>
                          <KaTeXBlock
                            html={currentCard!.yaadRakhna}
                            className="recall-yaad-text"
                            renderKey={`yaad-${currentCard!.id}`}
                            onDiagramClick={onDiagramClick}
                          />
                        </div>
                      ) : null}
                    </div>
                  )}
                </div>
              </article>

              {/* Action Controls */}
              <div className="recall-controls-bar">
                <button
                  type="button"
                  className="btn"
                  onClick={handlePrevCard}
                  disabled={sessionIndex === 0}
                  aria-label="Previous card"
                >
                  <ChevronLeft size={16} aria-hidden="true" />
                  <span>Prev</span>
                </button>

                {!revealedCardMode ? (
                  <button
                    type="button"
                    className="btn btn-primary recall-cta-main"
                    onClick={() => setRevealedCardMode(true)}
                  >
                    <Eye size={15} aria-hidden="true" />
                    <span>Reveal Answer (Space)</span>
                  </button>
                ) : (
                  <div className="recall-grade-pair">
                    <button
                      type="button"
                      className="btn recall-btn-forgot"
                      onClick={handleMarkForgot}
                      data-testid="recall-forgot-btn"
                    >
                      <RotateCcw size={14} aria-hidden="true" />
                      <span>Forgot — Loop Again (1)</span>
                    </button>
                    <button
                      type="button"
                      className="btn recall-btn-gotit"
                      onClick={handleMarkGotIt}
                      data-testid="recall-gotit-btn"
                    >
                      <Check size={15} aria-hidden="true" />
                      <span>Got It ✓ (2)</span>
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  className="btn"
                  onClick={handleNextCard}
                  disabled={sessionIndex >= sessionQueue.length - 1}
                  aria-label="Next card"
                >
                  <span>Next</span>
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
              </div>
            </div>
          )
        ) : (
          /* BLANK SHEET MODE */
          <div className="recall-sheet-list">
            {filteredCards.length === 0 ? (
              <div className="state-panel">
                <h2 className="state-title">No cards match these filters</h2>
                <p className="state-desc">Reset filters to view the blank sheet.</p>
              </div>
            ) : (
              filteredCards.map((card, idx) => {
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
                        <span className="recall-card-id">
                          {chapterMap.get(card.chapterId) || card.id}
                        </span>
                        {isMastered ? (
                          <span className="recall-mastered-tag">
                            <Check size={11} aria-hidden="true" /> Mastered
                          </span>
                        ) : null}
                      </div>
                      <div className="recall-sheet-head-actions">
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
                            className="btn btn-sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingCard(card);
                              setEditorOpen(true);
                            }}
                          >
                            <Edit3 size={13} aria-hidden="true" />
                            <span>Edit</span>
                          </button>
                        ) : null}
                      </div>
                    </div>

                    {card.topic ? <h3 className="recall-hand-title-sm">{card.topic}</h3> : null}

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
              })
            )}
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
        <section className="card-grid" aria-label="Available Recall Decks">
          {filteredDecks.map((item) => {
            const cached = deckCache[item.id];
            const prog = progressMap[item.id];
            const totalCards = cached
              ? cached.cards.length
              : Number(item.cards ?? item.cardCount ?? 0) || 0;
            const totalChapters = cached
              ? cached.chapters.length
              : Number(item.chapters ?? item.chapterCount ?? 0) || 0;
            const masteredCount = cached
              ? computeDeckMastery(cached.cards, prog).mastered
              : (prog?.masteredIds || []).length;
            const clampedMastered = totalCards > 0 ? Math.min(totalCards, masteredCount) : masteredCount;
            const pct = totalCards > 0 ? Math.round((clampedMastered / totalCards) * 100) : 0;

            return (
              <article key={item.id} className="test-card recall-deck-card">
                <div className="card-top">
                  <span className="subject-badge">{item.subject || 'Other'}</span>
                  {isOwner ? (
                    <div className="owner-card-actions">
                      {onEditDeckMeta ? (
                        <button
                          type="button"
                          className="card-action-btn"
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
                          className="card-action-btn is-danger"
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

                <h2 className="card-title">{item.title}</h2>
                <p className="card-meta">
                  {totalChapters > 0 ? `${totalChapters} chapters` : 'Unit deck'}
                  {totalCards > 0 ? ` · ${totalCards} cards` : ''}
                </p>

                <div className="recall-deck-progress">
                  <div className="progress-track">
                    <div className="progress-fill" style={{ width: `${pct}%` }} />
                  </div>
                  <div className="recall-deck-progress-label">
                    <span>{`${clampedMastered} / ${totalCards || '?'} mastered`}</span>
                    <span>{`${pct}%`}</span>
                  </div>
                </div>

                <div className="card-footer">
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ width: '100%' }}
                    disabled={loadingDeckId === item.id}
                    onClick={() => openDeck(item)}
                  >
                    {loadingDeckId === item.id ? 'Opening…' : 'Start Recall'}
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
