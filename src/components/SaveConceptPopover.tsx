import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pin, X } from 'lucide-react';
import type { RevisionVaultItem, VaultSubject } from '../lib/db';
import {
  createVaultId,
  escapePlainTextToHtml,
  stripHtmlToText,
} from '../lib/vault-helpers';
import { sanitizeHtmlFragment } from '../lib/render-utils';

export interface SaveConceptPopoverProps {
  defaultSubject: VaultSubject;
  initialHtml: string;
  initialSelectionUsed: boolean;
  sourceLabel?: string;
  onSave: (item: RevisionVaultItem) => void;
  onClose: () => void;
}

const VAULT_SUBJECTS: VaultSubject[] = ['Physics', 'Chemistry', 'Maths'];

export const SaveConceptPopover: React.FC<SaveConceptPopoverProps> = ({
  defaultSubject,
  initialHtml,
  initialSelectionUsed,
  sourceLabel,
  onSave,
  onClose,
}) => {
  const [subject, setSubject] = useState<VaultSubject>(defaultSubject);
  const [title, setTitle] = useState<string>('');
  const [useNoteOnly, setUseNoteOnly] = useState<boolean>(!initialHtml.trim());
  const [customNote, setCustomNote] = useState<string>('');
  const [saving, setSaving] = useState<boolean>(false);

  const popoverRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const previewText = useMemo(() => {
    const plain = stripHtmlToText(initialHtml);
    if (plain.length > 150) return plain.slice(0, 147) + '…';
    return plain;
  }, [initialHtml]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 20);
    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (popoverRef.current && target && !popoverRef.current.contains(target)) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('mousedown', handlePointerDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('mousedown', handlePointerDown);
    };
  }, [onClose]);

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (saving) return;

    const trimmedTitle = title.trim();
    const trimmedNote = customNote.trim();
    const sanitizedClip = sanitizeHtmlFragment(initialHtml);

    let htmlContent = '';
    let type: RevisionVaultItem['type'] = 'clip';

    if (useNoteOnly) {
      if (!trimmedNote && !trimmedTitle) return;
      type = 'note';
      htmlContent = trimmedNote ? escapePlainTextToHtml(trimmedNote) : '';
    } else {
      type = 'clip';
      htmlContent = sanitizedClip;
    }

    setSaving(true);
    const item: RevisionVaultItem = {
      id: createVaultId('rv'),
      subject,
      status: 'active',
      type,
      createdAt: Date.now(),
      ...(trimmedTitle ? { title: trimmedTitle } : {}),
      ...(htmlContent ? { htmlContent } : {}),
      ...(sourceLabel ? { sourceLabel } : {}),
    };

    try {
      await onSave(item);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const canSave = useNoteOnly
    ? Boolean(customNote.trim() || title.trim())
    : Boolean(initialHtml.trim() || title.trim());

  return (
    <div
      ref={popoverRef}
      className="qv-popover"
      role="dialog"
      aria-label="Save to Quick Revise"
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div className="qv-popover-head">
        <span className="qv-popover-heading">
          <Pin size={13} aria-hidden="true" />
          <span>Save to Quick Revise</span>
        </span>
        <button
          type="button"
          className="qv-popover-close"
          onClick={onClose}
          aria-label="Close save concept popover"
        >
          <X size={14} aria-hidden="true" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="qv-popover-body">
        <div className="qv-subject-pills" role="group" aria-label="Select subject">
          {VAULT_SUBJECTS.map((sub) => (
            <button
              key={sub}
              type="button"
              className={`qv-subject-pill${subject === sub ? ' is-active' : ''}`}
              aria-pressed={subject === sub}
              onClick={() => setSubject(sub)}
            >
              {sub}
            </button>
          ))}
        </div>

        <input
          ref={inputRef}
          type="text"
          className="qv-popover-input"
          placeholder="Optional 1-line trap / label (e.g. Check sign)"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={160}
        />

        {initialHtml.trim() ? (
          <div className="qv-popover-mode-row">
            <span className="qv-popover-mode-hint">
              {useNoteOnly
                ? 'Saving as text rule'
                : initialSelectionUsed
                  ? 'Captured highlighted selection'
                  : 'Captured full solution snippet'}
            </span>
            <button
              type="button"
              className="qv-popover-link"
              onClick={() => setUseNoteOnly((prev) => !prev)}
            >
              {useNoteOnly ? 'Use solution clip' : 'Write note instead'}
            </button>
          </div>
        ) : null}

        {useNoteOnly ? (
          <textarea
            className="qv-popover-textarea"
            rows={2}
            placeholder="Write rule or formula ($...$ renders with KaTeX)"
            value={customNote}
            onChange={(e) => setCustomNote(e.target.value)}
          />
        ) : (
          <div className="qv-popover-preview" title={previewText}>
            {previewText || 'Solution snippet ready to save'}
          </div>
        )}

        <div className="qv-popover-foot">
          <span className="qv-popover-source">{sourceLabel || 'Manual clip'}</span>
          <button
            type="submit"
            className="btn btn-primary btn-sm qv-popover-save"
            disabled={!canSave || saving}
          >
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </div>
  );
};
