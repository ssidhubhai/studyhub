import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ClipboardPaste,
  ImagePlus,
  Maximize2,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { RevisionVaultItem, VaultStatus, VaultSubject } from '../lib/db';
import {
  compressImageToWebP,
  computeRevisionVaultCounts,
  createVaultId,
  escapePlainTextToHtml,
  filterRevisionVaultItems,
  getSubjectMonogram,
  isRedundantVaultTitle,
  VaultSubjectFilter,
} from '../lib/vault-helpers';
import { renderKaTeXInElement, sanitizeHtmlFragment } from '../lib/render-utils';
import { KaTeXText } from './KaTeXText';

export interface QuickReviseViewProps {
  items: RevisionVaultItem[];
  onAddItem: (item: RevisionVaultItem) => Promise<void> | void;
  onToggleStatus: (id: string, nextStatus: VaultStatus) => Promise<void> | void;
  onUpdateTitle?: (id: string, title: string) => Promise<void> | void;
  onDeleteItem: (id: string) => Promise<void> | void;
  onDiagramClick?: (target: HTMLElement) => void;
  onNotify?: (message: string, variant?: 'success' | 'error') => void;
}

const SUBJECT_FILTER_OPTIONS: VaultSubjectFilter[] = ['All', 'Physics', 'Chemistry', 'Maths'];
const VAULT_SUBJECTS: VaultSubject[] = ['Physics', 'Chemistry', 'Maths'];

interface VaultCardProps {
  item: RevisionVaultItem;
  onToggleStatus: (id: string, nextStatus: VaultStatus) => void;
  onUpdateTitle?: (id: string, title: string) => void;
  onDeleteItem: (id: string) => void;
  onDiagramClick?: (target: HTMLElement) => void;
  onExpandItem: (item: RevisionVaultItem) => void;
}

const VaultCardInner: React.FC<VaultCardProps> = ({
  item,
  onToggleStatus,
  onUpdateTitle,
  onDeleteItem,
  onDiagramClick,
  onExpandItem,
}) => {
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const renderedForIdRef = useRef<string | null>(null);
  const [isOverflowing, setIsOverflowing] = useState<boolean>(false);
  const [editingLabel, setEditingLabel] = useState<boolean>(false);
  const [labelDraft, setLabelDraft] = useState<string>('');

  const sanitizedHtml = useMemo(
    () => sanitizeHtmlFragment(item.htmlContent),
    [item.id, item.htmlContent],
  );

  // Run KaTeX once per item.id + sanitizedHtml signature
  useEffect(() => {
    const el = bodyRef.current;
    if (!el || !sanitizedHtml) return;
    const renderKey = `${item.id}::${sanitizedHtml.length}::${sanitizedHtml.slice(0, 64)}`;
    if (renderedForIdRef.current === renderKey) return;

    const tryRender = () => {
      if (!bodyRef.current) return false;
      const ok = renderKaTeXInElement(bodyRef.current);
      if (ok) renderedForIdRef.current = renderKey;
      return ok;
    };

    if (!tryRender()) {
      const timer = window.setInterval(() => {
        if (tryRender()) window.clearInterval(timer);
      }, 150);
      return () => window.clearInterval(timer);
    }
  }, [item.id, sanitizedHtml]);

  // Detect clipped solutions tall enough to warrant a subtle expand toggle
  useEffect(() => {
    const el = bodyRef.current;
    if (!el || !sanitizedHtml) {
      setIsOverflowing(false);
      return;
    }
    const raf = window.requestAnimationFrame(() => {
      if (bodyRef.current) {
        setIsOverflowing(bodyRef.current.scrollHeight > 144);
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [item.id, sanitizedHtml]);

  const handleMediaClick = (e: React.MouseEvent<HTMLElement>) => {
    if (!onDiagramClick) return;
    const rawTarget = e.target as HTMLElement | null;
    const media = rawTarget?.closest
      ? (rawTarget.closest('img, svg') as HTMLElement | null)
      : null;
    if (!media || media.closest('.katex')) return;
    e.preventDefault();
    e.stopPropagation();
    onDiagramClick(media);
  };

  const isMastered = item.status === 'mastered';
  const subjectCode = getSubjectMonogram(item.subject);
  const subjectClass =
    item.subject === 'Chemistry'
      ? 'is-chem'
      : item.subject === 'Maths'
        ? 'is-maths'
        : 'is-phy';

  const hasUsefulTitle = Boolean(
    item.title && !isRedundantVaultTitle(item.title, item.htmlContent),
  );
  const hasUsefulSource = Boolean(
    item.sourceLabel &&
      !/^(photo upload|screenshot paste|image upload)$/i.test(item.sourceLabel.trim()),
  );

  const commitLabel = () => {
    setEditingLabel(false);
    const clean = labelDraft.trim();
    if (onUpdateTitle && clean !== (item.title || '').trim()) {
      onUpdateTitle(item.id, clean);
    }
  };

  return (
    <article
      className={`qv-card flex flex-col justify-between h-full transition-all duration-200 hover:-translate-y-0.5${isMastered ? ' is-mastered' : ''}`}
      data-vault-id={item.id}
      data-subject={item.subject}
    >
      <div className="qv-card-head">
        <div className="qv-card-meta">
          <span
            className={`qv-sub-badge ${subjectClass}`}
            title={item.subject}
            aria-label={item.subject}
          >
            {subjectCode}
          </span>
          {editingLabel ? (
            <input
              type="text"
              className="qv-inline-label-input"
              value={labelDraft}
              autoFocus
              maxLength={140}
              placeholder="Short trap label..."
              onChange={(e) => setLabelDraft(e.target.value)}
              onBlur={commitLabel}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  commitLabel();
                } else if (e.key === 'Escape') {
                  setEditingLabel(false);
                }
              }}
            />
          ) : hasUsefulTitle ? (
            <KaTeXText
              text={item.title || ''}
              className="qv-card-title"
              title={onUpdateTitle ? `${item.title} (click to edit label)` : item.title}
              onClick={() => {
                if (!onUpdateTitle) return;
                setLabelDraft(item.title || '');
                setEditingLabel(true);
              }}
              style={onUpdateTitle ? { cursor: 'text' } : undefined}
            />
          ) : hasUsefulSource && !sanitizedHtml ? (
            <span className="qv-card-source-inline" title={item.sourceLabel}>
              {item.sourceLabel}
            </span>
          ) : item.imageDataUrl && !sanitizedHtml && onUpdateTitle ? (
            <button
              type="button"
              className="qv-add-label-btn"
              onClick={() => {
                setLabelDraft('');
                setEditingLabel(true);
              }}
            >
              + Add label
            </button>
          ) : null}
        </div>

        <div className="qv-card-actions">
          <button
            type="button"
            className={`qv-icon-action${isMastered ? ' is-restore' : ' is-check'}`}
            onClick={() => onToggleStatus(item.id, isMastered ? 'active' : 'mastered')}
            aria-label={isMastered ? 'Restore to To Learn' : 'Mark as learned'}
            title={isMastered ? 'Restore to To Learn' : 'Mark learned'}
          >
            {isMastered ? <RotateCcw size={14} aria-hidden="true" /> : <Check size={15} aria-hidden="true" />}
          </button>
          <button
            type="button"
            className="qv-icon-action is-delete"
            onClick={() => onDeleteItem(item.id)}
            aria-label="Delete concept"
            title="Delete"
          >
            <Trash2 size={14} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="flex flex-1 flex-col">
        {item.imageDataUrl ? (
          <div
            className="qv-card-image-wrap group relative cursor-zoom-in bg-zinc-50 dark:bg-zinc-900/70"
            onClick={handleMediaClick}
            title="Click to zoom screenshot"
          >
            <img
              src={item.imageDataUrl}
              alt={hasUsefulTitle ? item.title : `${item.subject} revision snapshot`}
              className="qv-card-image h-44 max-h-44 w-full object-contain rounded-lg bg-zinc-50 dark:bg-zinc-900/70"
              loading="lazy"
              decoding="async"
            />
            <span className="qv-zoom-hint" aria-hidden="true">
              Click to zoom
            </span>
          </div>
        ) : null}

        {sanitizedHtml ? (
          <div className="qv-card-content-wrap flex-1">
            <div
              ref={bodyRef}
              onClick={handleMediaClick}
              className={`qv-card-html solution-body${isOverflowing ? ' is-clamped line-clamp-5 cursor-pointer' : ''}`}
              dangerouslySetInnerHTML={{ __html: sanitizedHtml }}
            />
            {isOverflowing ? (
              <button
                type="button"
                className="qv-expand-btn"
                onClick={() => onExpandItem(item)}
              >
                <Maximize2 size={12} aria-hidden="true" />
                <span>Click to expand</span>
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      {hasUsefulSource && (hasUsefulTitle || Boolean(sanitizedHtml)) ? (
        <div className="qv-card-foot">
          <span className="qv-card-source">{item.sourceLabel}</span>
        </div>
      ) : (
        <div className="qv-card-foot qv-card-foot-quiet">
          <span className="qv-card-source">{item.subject}</span>
          {item.imageDataUrl || isOverflowing ? (
            <button
              type="button"
              className="qv-expand-btn"
              onClick={() => onExpandItem(item)}
            >
              <span>View full</span>
            </button>
          ) : null}
        </div>
      )}
    </article>
  );
};

const VaultCard = React.memo(VaultCardInner, (prev, next) => {
  return (
    prev.item.id === next.item.id &&
    prev.item.status === next.item.status &&
    prev.item.subject === next.item.subject &&
    prev.item.title === next.item.title &&
    prev.item.htmlContent === next.item.htmlContent &&
    prev.item.imageDataUrl === next.item.imageDataUrl &&
    prev.item.sourceLabel === next.item.sourceLabel
  );
});

export const QuickReviseView: React.FC<QuickReviseViewProps> = ({
  items,
  onAddItem,
  onToggleStatus,
  onUpdateTitle,
  onDeleteItem,
  onDiagramClick,
  onNotify,
}) => {
  const [subjectFilter, setSubjectFilter] = useState<VaultSubjectFilter>('All');
  const [statusFilter, setStatusFilter] = useState<VaultStatus>('active');
  const [query, setQuery] = useState<string>('');
  const [addOpen, setAddOpen] = useState<boolean>(false);

  const [draftSubject, setDraftSubject] = useState<VaultSubject>('Physics');
  const [draftTitle, setDraftTitle] = useState<string>('');
  const [draftText, setDraftText] = useState<string>('');
  const [draftImageUrl, setDraftImageUrl] = useState<string>('');
  const [compressing, setCompressing] = useState<boolean>(false);
  const [pasteNotice, setPasteNotice] = useState<string>('');
  const [expandedItem, setExpandedItem] = useState<RevisionVaultItem | null>(null);
  const modalBodyRef = useRef<HTMLDivElement | null>(null);

  const expandedSanitizedHtml = useMemo(
    () => (expandedItem ? sanitizeHtmlFragment(expandedItem.htmlContent) : ''),
    [expandedItem],
  );

  useEffect(() => {
    if (!expandedItem) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpandedItem(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [expandedItem]);

  useEffect(() => {
    if (!expandedItem || !expandedSanitizedHtml || !modalBodyRef.current) return;
    renderKaTeXInElement(modalBodyRef.current);
  }, [expandedItem, expandedSanitizedHtml]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const noteInputRef = useRef<HTMLInputElement | null>(null);

  // Sync draft subject nicely when user switches subject filter tab
  useEffect(() => {
    if (subjectFilter !== 'All') {
      setDraftSubject(subjectFilter);
    }
  }, [subjectFilter]);

  const counts = useMemo(
    () => computeRevisionVaultCounts(items, statusFilter),
    [items, statusFilter],
  );

  const filteredItems = useMemo(
    () => filterRevisionVaultItems(items, { subject: subjectFilter, status: statusFilter, query }),
    [items, subjectFilter, statusFilter, query],
  );

  const processImageFile = useCallback(
    async (file: Blob, opts?: { instantSave?: boolean; sourceLabel?: string }) => {
      setCompressing(true);
      try {
        const webpDataUrl = await compressImageToWebP(file, 1200, 0.78);
        if (opts?.instantSave) {
          const targetSubject: VaultSubject =
            subjectFilter !== 'All' ? subjectFilter : draftSubject;
          const newItem: RevisionVaultItem = {
            id: createVaultId('rv'),
            subject: targetSubject,
            status: 'active',
            type: 'image',
            createdAt: Date.now(),
            imageDataUrl: webpDataUrl,
          };
          await onAddItem(newItem);
          setStatusFilter('active');
          setPasteNotice(`Saved screenshot to ${targetSubject}`);
          window.setTimeout(() => setPasteNotice(''), 2600);
          onNotify?.(`Saved screenshot to Quick Revise (${targetSubject})`, 'success');
        } else {
          setDraftImageUrl(webpDataUrl);
          setAddOpen(true);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to compress image.';
        onNotify?.(msg, 'error');
      } finally {
        setCompressing(false);
      }
    },
    [draftSubject, onAddItem, onNotify, subjectFilter],
  );

  // Listen for Ctrl+V / Cmd+V screenshot paste anywhere while Quick Revise tab is visible
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const hostView = document.getElementById('quickReviseView');
      if (!hostView || hostView.hidden) return;
      const clipboardItems = e.clipboardData?.items;
      if (!clipboardItems) return;

      for (let i = 0; i < clipboardItems.length; i++) {
        const clip = clipboardItems[i];
        if (clip.type && clip.type.startsWith('image/')) {
          const blob = clip.getAsFile();
          if (blob) {
            e.preventDefault();
            // If the composer drawer is already open, attach preview so user can add title/subject.
            // Otherwise zero-typing instant save directly into Quick Revise!
            processImageFile(blob, {
              instantSave: !addOpen,
              sourceLabel: 'Screenshot paste',
            });
            return;
          }
        }
      }
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [addOpen, processImageFile]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    processImageFile(file, { instantSave: false });
  };

  const resetComposer = () => {
    setDraftTitle('');
    setDraftText('');
    setDraftImageUrl('');
  };

  const handleSaveComposer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (compressing) return;

    const cleanTitle = draftTitle.trim();
    const cleanText = draftText.trim();
    if (!cleanTitle && !cleanText && !draftImageUrl) return;

    const type: RevisionVaultItem['type'] = draftImageUrl
      ? 'image'
      : 'note';

    const newItem: RevisionVaultItem = {
      id: createVaultId('rv'),
      subject: draftSubject,
      status: 'active',
      type,
      createdAt: Date.now(),
      ...(cleanTitle ? { title: cleanTitle } : {}),
      ...(cleanText ? { htmlContent: escapePlainTextToHtml(cleanText) } : {}),
      ...(draftImageUrl ? { imageDataUrl: draftImageUrl } : {}),
    };

    await onAddItem(newItem);
    setStatusFilter('active');
    resetComposer();
    setAddOpen(false);
    onNotify?.('Saved to Quick Revise', 'success');
  };

  const handleToggleOpenComposer = () => {
    setAddOpen((prev) => {
      const next = !prev;
      if (next) {
        window.setTimeout(() => noteInputRef.current?.focus(), 30);
      }
      return next;
    });
  };

  const hasAnyItems = items.length > 0;

  return (
    <div className="qv-shell">
      <section className="qv-head" aria-label="Quick Revise overview">
        <div>
          <h1 className="library-title">Quick Revise</h1>
          <p className="library-meta">
            {`${counts.activeTotal} to learn · ${counts.masteredTotal} mastered · Press Ctrl+V anywhere to paste a screenshot`}
          </p>
        </div>
        <div className="qv-head-actions">
          <button
            type="button"
            className="btn"
            onClick={() => fileInputRef.current?.click()}
            disabled={compressing}
            title="Upload image or take a photo"
          >
            <ImagePlus size={15} aria-hidden="true" />
            <span>{compressing ? 'Compressing…' : 'Photo'}</span>
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleToggleOpenComposer}
            aria-expanded={addOpen}
            data-testid="qv-add-toggle"
          >
            {addOpen ? <X size={15} aria-hidden="true" /> : <Plus size={15} aria-hidden="true" />}
            <span>{addOpen ? 'Close' : 'Add / Paste'}</span>
          </button>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="sr-only"
          aria-label="Upload image or photo to Quick Revise"
          onChange={handleFileChange}
        />
      </section>

      {pasteNotice ? (
        <div className="qv-paste-banner" role="status">
          <ClipboardPaste size={14} aria-hidden="true" />
          <span>{pasteNotice}</span>
        </div>
      ) : null}

      {addOpen ? (
        <form
          className="qv-composer"
          onSubmit={handleSaveComposer}
          aria-label="Add formula, note, or screenshot"
        >
          <div className="qv-composer-top">
            <div className="qv-subject-pills" role="group" aria-label="Select subject">
              {VAULT_SUBJECTS.map((sub) => (
                <button
                  key={sub}
                  type="button"
                  className={`qv-subject-pill${draftSubject === sub ? ' is-active' : ''}`}
                  aria-pressed={draftSubject === sub}
                  onClick={() => setDraftSubject(sub)}
                >
                  {sub}
                </button>
              ))}
            </div>
            <span className="qv-paste-hint">
              <ClipboardPaste size={13} aria-hidden="true" />
              <span>Ctrl+V screenshot</span>
            </span>
          </div>

          <input
            ref={noteInputRef}
            type="text"
            className="qv-composer-input"
            placeholder="Quick rule, exception, or trap (e.g. Check sign before integrating)"
            value={draftTitle}
            onChange={(e) => setDraftTitle(e.target.value)}
            maxLength={200}
            data-testid="qv-draft-title"
          />

          <textarea
            className="qv-composer-textarea"
            rows={2}
            placeholder="Optional details or formula — $...$ renders automatically with KaTeX"
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
          />

          {draftImageUrl ? (
            <div className="qv-draft-image-row">
              <img
                src={draftImageUrl}
                alt="Compressed image preview"
                className="qv-draft-thumb"
                loading="lazy"
                decoding="async"
              />
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setDraftImageUrl('')}
              >
                Remove image
              </button>
            </div>
          ) : null}

          <div className="qv-composer-foot">
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => fileInputRef.current?.click()}
              disabled={compressing}
            >
              <ImagePlus size={14} aria-hidden="true" />
              <span>{compressing ? 'Compressing…' : 'Upload / Take Photo'}</span>
            </button>
            <div className="qv-composer-save-pair">
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  resetComposer();
                  setAddOpen(false);
                }}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-sm btn-primary"
                disabled={compressing || (!draftTitle.trim() && !draftText.trim() && !draftImageUrl)}
                data-testid="qv-save-btn"
              >
                Save to Vault
              </button>
            </div>
          </div>
        </form>
      ) : null}

      <section className="qv-toolbar" aria-label="Filter Quick Revise vault">
        <div className="qv-toolbar-top">
          <nav className="subject-pills" aria-label="Filter by subject">
            {SUBJECT_FILTER_OPTIONS.map((sub) => (
              <button
                key={sub}
                type="button"
                className="filter-pill"
                aria-pressed={subjectFilter === sub}
                onClick={() => setSubjectFilter(sub)}
              >
                <span>{sub}</span>
                <span className="pill-count">{counts.bySubject[sub]}</span>
              </button>
            ))}
          </nav>

          <div className="segmented" role="group" aria-label="Filter by mastery status">
            <button
              type="button"
              className="seg-btn"
              aria-pressed={statusFilter === 'active'}
              onClick={() => setStatusFilter('active')}
              data-testid="qv-status-active"
            >
              {`To Learn (${counts.activeTotal})`}
            </button>
            <button
              type="button"
              className="seg-btn"
              aria-pressed={statusFilter === 'mastered'}
              onClick={() => setStatusFilter('mastered')}
              data-testid="qv-status-mastered"
            >
              {`Mastered (${counts.masteredTotal})`}
            </button>
          </div>
        </div>

        <div className="qv-search-wrap">
          <span className="search-icon" aria-hidden="true">
            <Search size={16} />
          </span>
          <input
            type="search"
            className="search-input"
            placeholder="Search formulas, traps, or source..."
            aria-label="Search Quick Revise vault"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoComplete="off"
          />
          {query ? (
            <button
              type="button"
              className="search-clear"
              aria-label="Clear Quick Revise search"
              onClick={() => setQuery('')}
            >
              <X size={15} aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </section>

      {filteredItems.length > 0 ? (
        <section
          className="qv-grid grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 items-stretch"
          aria-label="Saved formulas and concepts"
        >
          {filteredItems.map((item) => (
            <VaultCard
              key={item.id}
              item={item}
              onToggleStatus={onToggleStatus}
              onUpdateTitle={onUpdateTitle}
              onDeleteItem={onDeleteItem}
              onDiagramClick={onDiagramClick}
              onExpandItem={setExpandedItem}
            />
          ))}
        </section>
      ) : (
        <div className="state-panel qv-empty">
          <div className="state-icon" aria-hidden="true">
            {hasAnyItems ? <Search size={22} /> : <ClipboardPaste size={22} />}
          </div>
          <h2 className="state-title">
            {!hasAnyItems
              ? 'Your formula vault is empty'
              : statusFilter === 'mastered' && counts.masteredTotal === 0
                ? 'Nothing marked learned yet'
                : 'No matching concepts'}
          </h2>
          <p className="state-desc">
            {!hasAnyItems
              ? 'Pin key derivations directly from any Report or Study Reader solution, or press Ctrl+V right here to paste a screenshot.'
              : statusFilter === 'mastered' && counts.masteredTotal === 0
                ? 'Tap the checkmark on any card in To Learn once you have memorized it before a mock.'
                : 'Try switching subject filters or clearing your search.'}
          </p>
          {!hasAnyItems ? (
            <button
              type="button"
              className="btn btn-primary"
              style={{ marginTop: '8px' }}
              onClick={handleToggleOpenComposer}
            >
              + Add Your First Formula
            </button>
          ) : query || subjectFilter !== 'All' ? (
            <button
              type="button"
              className="btn btn-primary"
              style={{ marginTop: '8px' }}
              onClick={() => {
                setSubjectFilter('All');
                setQuery('');
              }}
            >
              Reset Filters
            </button>
          ) : null}
        </div>
      )}

      {expandedItem ? (
        <div
          className="qv-modal-backdrop fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-md dark:bg-slate-950/65"
          role="dialog"
          aria-modal="true"
          aria-label="Expanded Quick Revise note"
          onClick={() => setExpandedItem(null)}
        >
          <div
            className="qv-modal-card flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/90 bg-white/92 shadow-[0_24px_60px_-16px_rgba(30,64,175,0.22)] ring-1 ring-slate-900/[0.05] backdrop-blur-xl dark:border-white/10 dark:bg-slate-900/90 dark:ring-white/5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-200/70 px-5 py-3.5 dark:border-white/10">
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className={`qv-sub-badge ${
                    expandedItem.subject === 'Chemistry'
                      ? 'is-chem'
                      : expandedItem.subject === 'Maths'
                        ? 'is-maths'
                        : 'is-phy'
                  }`}
                >
                  {getSubjectMonogram(expandedItem.subject)}
                </span>
                <span className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {expandedItem.title || expandedItem.sourceLabel || expandedItem.subject}
                </span>
              </div>
              <button
                type="button"
                className="qv-icon-action"
                onClick={() => setExpandedItem(null)}
                aria-label="Close expanded view"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              {expandedItem.imageDataUrl ? (
                <div className="flex justify-center rounded-xl border border-slate-200/60 bg-slate-50/80 p-3 dark:border-white/5 dark:bg-slate-950/60">
                  <img
                    src={expandedItem.imageDataUrl}
                    alt={expandedItem.title || `${expandedItem.subject} snapshot`}
                    className="max-h-[60vh] w-auto max-w-full rounded-lg object-contain"
                  />
                </div>
              ) : null}
              {expandedSanitizedHtml ? (
                <div
                  ref={modalBodyRef}
                  className="qv-card-html solution-body text-[15px] leading-relaxed"
                  dangerouslySetInnerHTML={{ __html: expandedSanitizedHtml }}
                />
              ) : null}
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-slate-200/70 bg-white/60 px-5 py-3 dark:border-white/10 dark:bg-slate-950/50">
              <span className="truncate text-xs text-slate-500 dark:text-slate-400">
                {expandedItem.sourceLabel || expandedItem.subject}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    onToggleStatus(
                      expandedItem.id,
                      expandedItem.status === 'mastered' ? 'active' : 'mastered',
                    );
                    setExpandedItem(null);
                  }}
                >
                  {expandedItem.status === 'mastered' ? 'Restore to To Learn' : 'Mark Learned'}
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => setExpandedItem(null)}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
