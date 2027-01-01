import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  FileDown,
  Layers,
  Play,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  MISTAKE_TAGS,
  getMistakeTagLabel,
  getMistakeTagMeta,
  isRecallEligibleMistakeTag,
  type MistakeTag,
} from '../lib/mistake-tags';
import {
  buildRulebookPrintHtml,
  compilePersonalRulebook,
  computeMistakeVaultStats,
  estimateMistakeReTestMinutes,
  getDueMistakes,
  getEffectiveMistakeStatus,
  getMistakeOutcome,
  groupMistakesByTag,
  groupMistakesByTaxonomy,
  type MistakeAttemptOutcome,
  type MistakeStatus,
  type MistakeVaultRecord,
} from '../lib/mistake-vault';
import { buildPortableReportHtml } from '../lib/pdf-export';
import { renderKaTeXInElement, sanitizeHtmlFragment, stripRedundantOptionPrefix } from '../lib/render-utils';

export type MistakeVaultTabId = 'mistakes' | 'rulebook' | 'schedule';
export type MistakeGroupMode = 'taxonomy' | 'tag' | 'status';

export interface MistakeVaultViewProps {
  records: MistakeVaultRecord[];
  onSaveRecord: (record: MistakeVaultRecord) => Promise<void> | void;
  onDeleteRecord: (id: string) => Promise<void> | void;
  onSendToRecall: (record: MistakeVaultRecord) => Promise<void> | void;
  onStartDueReTest: (dueRecords: MistakeVaultRecord[]) => void;
  onOpenRecallDeck?: () => void;
  onNotify?: (message: string, tone?: 'info' | 'success' | 'error') => void;
  initialTab?: MistakeVaultTabId;
  activeReTestSession?: { answered: number; total: number } | null;
}

function formatDueBadge(record: MistakeVaultRecord, nowMs: number): string {
  const eff = getEffectiveMistakeStatus(record, nowMs);
  if (eff === 'mastered') return 'Mastered';
  const dueMs = Date.parse(record.nextDueAt);
  if (!Number.isFinite(dueMs) || dueMs <= nowMs) return `Due · Day ${record.intervalDays}`;
  const diffDays = Math.ceil((dueMs - nowMs) / 86_400_000);
  return `In ${diffDays}d · Day ${record.intervalDays}`;
}

interface MistakeSnapshotCardProps {
  record: MistakeVaultRecord;
  nowMs: number;
  onSaveRecord: (next: MistakeVaultRecord) => Promise<void> | void;
  onDeleteRecord: (id: string) => Promise<void> | void;
  onSendToRecall: (record: MistakeVaultRecord) => Promise<void> | void;
}

const MistakeSnapshotCard: React.FC<MistakeSnapshotCardProps> = ({
  record,
  nowMs,
  onSaveRecord,
  onDeleteRecord,
  onSendToRecall,
}) => {
  const cardRef = useRef<HTMLElement | null>(null);
  const solRef = useRef<HTMLDivElement | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [solutionRevealed, setSolutionRevealed] = useState(false);
  const [ruleDraft, setRuleDraft] = useState(record.personalRule || '');
  const [ruleSavedPulse, setRuleSavedPulse] = useState(false);

  useEffect(() => {
    setRuleDraft(record.personalRule || '');
  }, [record.id, record.personalRule]);

  const effStatus = getEffectiveMistakeStatus(record, nowMs);
  const outcome = getMistakeOutcome(record);
  const tagMeta = getMistakeTagMeta(record.mistakeTag);
  const recallEligible = isRecallEligibleMistakeTag(record.mistakeTag);

  const questionHtml = useMemo(
    () => sanitizeHtmlFragment(record.questionHtml || ''),
    [record.id, record.questionHtml],
  );
  const solutionHtml = useMemo(
    () => sanitizeHtmlFragment(record.solutionHtml || ''),
    [record.id, record.solutionHtml],
  );
  const trapNoteHtml = useMemo(
    () => (record.trapNote ? sanitizeHtmlFragment(record.trapNote) : ''),
    [record.id, record.trapNote],
  );
  const safeOptions = useMemo(() => {
    if (!Array.isArray(record.options)) return [];
    return record.options.map((opt, idx) => ({
      id: opt.id || String.fromCharCode(65 + idx),
      label: opt.label || String.fromCharCode(65 + idx),
      html: sanitizeHtmlFragment(stripRedundantOptionPrefix(opt.html || '')),
    }));
  }, [record.id, record.options]);

  useEffect(() => {
    if (expanded && cardRef.current) {
      renderKaTeXInElement(cardRef.current);
    }
  }, [expanded, record.id, questionHtml]);

  useEffect(() => {
    if (expanded && solutionRevealed && solRef.current) {
      renderKaTeXInElement(solRef.current);
    }
  }, [expanded, solutionRevealed, record.id, solutionHtml]);

  const commitRule = async () => {
    const trimmed = ruleDraft.trim().slice(0, 400);
    if (trimmed === (record.personalRule || '').trim()) return;
    await onSaveRecord({
      ...record,
      personalRule: trimmed,
      updatedAt: new Date().toISOString(),
    });
    setRuleSavedPulse(true);
    window.setTimeout(() => setRuleSavedPulse(false), 1400);
  };

  const handleTagChange = async (nextTag: MistakeTag) => {
    if (nextTag === record.mistakeTag) return;
    await onSaveRecord({
      ...record,
      mistakeTag: nextTag,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleToggleMastered = async () => {
    const nowIso = new Date().toISOString();
    if (effStatus === 'mastered') {
      await onSaveRecord({
        ...record,
        status: 'open',
        intervalDays: 1,
        nextDueAt: new Date(Date.now() + 86_400_000).toISOString(),
        updatedAt: nowIso,
      });
    } else {
      await onSaveRecord({
        ...record,
        status: 'mastered',
        intervalDays: 15,
        nextDueAt: new Date(Date.now() + 30 * 86_400_000).toISOString(),
        updatedAt: nowIso,
      });
    }
  };

  const breadcrumb = [record.subject, record.chapter, record.subtopic].filter(Boolean).join(' → ');

  return (
    <article
      ref={cardRef}
      className={`mv-card is-status-${effStatus}`}
      data-testid={`mistake-card-${record.id}`}
    >
      <div className="mv-card-top">
        <button
          type="button"
          className="mv-card-expand-btn"
          aria-expanded={expanded}
          onClick={() => setExpanded((prev) => !prev)}
        >
          {expanded ? <ChevronDown size={16} aria-hidden="true" /> : <ChevronRight size={16} aria-hidden="true" />}
          <div className="mv-card-head-text">
            <div className="mv-card-meta-line">
              <strong className="mv-card-qnum tabular-nums">{`Q${record.number}`}</strong>
              <span className="mv-card-breadcrumb">{breadcrumb || record.testTitle}</span>
            </div>
            <div className="mv-card-subline">
              <span>{record.testTitle}</span>
              <span className="mv-sep">·</span>
              <span className={`mv-due-text is-${effStatus} tabular-nums`}>
                {formatDueBadge(record, nowMs)}
              </span>
            </div>
          </div>
        </button>

        <div className="mv-card-head-actions">
          <span
            className={`mv-outcome-pill is-${outcome}`}
            data-testid={`mv-outcome-${record.id}`}
          >
            {outcome === 'unattempted'
              ? '○ Unattempted'
              : outcome === 'overtime'
                ? '⏱ Overtime'
                : '✕ Wrong'}
          </span>
          <span className={`mv-tag-indicator is-tone-${tagMeta?.tone || 'slate'}`}>
            {tagMeta?.label || getMistakeTagLabel(record.mistakeTag)}
          </span>
          <button
            type="button"
            className="btn btn-sm"
            onClick={handleToggleMastered}
            title={effStatus === 'mastered' ? 'Re-open for spaced review' : 'Mark mastered'}
            data-testid={`mv-master-${record.id}`}
          >
            {effStatus === 'mastered' ? <RotateCcw size={13} aria-hidden="true" /> : <CheckCircle2 size={13} aria-hidden="true" />}
            <span className="mv-hide-xs">{effStatus === 'mastered' ? 'Reopen' : 'Master'}</span>
          </button>
        </div>
      </div>

      {/* Inline 1-line Personal Rule editor + Recall Bridge */}
      <div className="mv-card-rule-row">
        <input
          type="text"
          className="mv-rule-input"
          placeholder="1-line rule to never repeat this mistake..."
          value={ruleDraft}
          onChange={(e) => setRuleDraft(e.target.value)}
          onBlur={() => void commitRule()}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void commitRule();
              (e.target as HTMLInputElement).blur();
            }
          }}
          aria-label={`Personal rule for Q${record.number}`}
          data-testid={`mv-rule-input-${record.id}`}
        />
        {ruleSavedPulse ? <span className="mv-saved-hint">Saved</span> : null}
        {recallEligible ? (
          <button
            type="button"
            className={`mv-recall-btn${record.inRecallDeck ? ' is-added' : ''}`}
            onClick={() => void onSendToRecall(record)}
            disabled={Boolean(record.inRecallDeck)}
            data-testid={`mv-send-recall-${record.id}`}
          >
            {record.inRecallDeck ? (
              <>
                <Check size={13} aria-hidden="true" />
                <span>Added to Recall</span>
              </>
            ) : (
              <>
                <Sparkles size={13} aria-hidden="true" />
                <span>Send to Recall Deck</span>
              </>
            )}
          </button>
        ) : null}
      </div>

      {expanded ? (
        <div className="mv-card-detail">
          <div className="mv-tag-selector-row" role="group" aria-label="Change root-cause tag">
            <span className="mv-inline-lbl">Root cause:</span>
            {MISTAKE_TAGS.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`mistake-tag-btn is-${t.id}${record.mistakeTag === t.id ? ' is-active' : ''}`}
                aria-pressed={record.mistakeTag === t.id}
                onClick={() => void handleTagChange(t.id)}
              >
                {t.shortLabel}
              </button>
            ))}
          </div>

          {questionHtml ? (
            <div className="cbt-q-html question-body mv-q-body" dangerouslySetInnerHTML={{ __html: questionHtml }} />
          ) : (
            <p className="field-hint">Question snapshot text unavailable for this record.</p>
          )}

          {safeOptions.length > 0 ? (
            <div className="cbt-review-opts mv-opts-grid">
              {safeOptions.map((opt) => {
                const corrNorm = String(record.correctAnswer || '').trim().toLowerCase();
                const userNorm = String(record.userAnswer || '').trim().toLowerCase();
                const idNorm = String(opt.id || '').trim().toLowerCase();
                const lblNorm = String(opt.label || '').trim().toLowerCase();
                const isCorr = solutionRevealed && corrNorm && (corrNorm === idNorm || corrNorm === lblNorm);
                const isWrong = solutionRevealed && !isCorr && userNorm && (userNorm === idNorm || userNorm === lblNorm);
                return (
                  <div
                    key={opt.id || opt.label}
                    className={`cbt-review-opt option-card${isCorr ? ' is-correct-ans' : ''}${isWrong ? ' is-wrong-ans' : ''}`}
                  >
                    <span className="cbt-opt-key">{opt.label}</span>
                    <div className="cbt-opt-body option-content" dangerouslySetInnerHTML={{ __html: opt.html }} />
                  </div>
                );
              })}
            </div>
          ) : null}

          <div className="cbt-review-ans-row">
            {outcome === 'unattempted' ? (
              <span>
                Status: <strong className="mv-ans-unattempted">Left Unattempted</strong>
              </span>
            ) : (
              <span>
                Your Answer: <strong className="mv-ans-bad">{record.userAnswer || '—'}</strong>
              </span>
            )}
            <span>
              Correct Answer:{' '}
              {solutionRevealed ? (
                <strong className="mv-ans-good">{record.correctAnswer || '—'}</strong>
              ) : (
                <span className="cbt-hidden-ans-hint">Hidden until revealed</span>
              )}
            </span>
          </div>

          {trapNoteHtml ? (
            <div className="cbt-trap-callout">
              <div className="cbt-trap-copy">
                <span className="cbt-trap-kicker">Exam Trap Note</span>
                <div className="cbt-trap-body" dangerouslySetInnerHTML={{ __html: trapNoteHtml }} />
              </div>
            </div>
          ) : null}

          <div className="mv-sol-controls">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setSolutionRevealed((p) => !p)}
              data-testid={`mv-reveal-sol-${record.id}`}
            >
              {solutionRevealed ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
              <span>{solutionRevealed ? 'Hide Solution' : 'Reveal Solution'}</span>
            </button>
            {record.videoUrl ? (
              <a
                href={record.videoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="sh-video-btn"
              >
                <Play size={12} fill="currentColor" aria-hidden="true" />
                <span>Watch Video</span>
              </a>
            ) : null}
            <button
              type="button"
              className="btn btn-sm btn-ghost mv-delete-btn"
              onClick={() => void onDeleteRecord(record.id)}
              data-testid={`mv-delete-${record.id}`}
            >
              <Trash2 size={13} aria-hidden="true" />
              <span>Delete</span>
            </button>
          </div>

          {solutionRevealed && solutionHtml ? (
            <div className="cbt-solution-box">
              <div className="cbt-solution-title">Solution</div>
              <div ref={solRef} className="solution-body" dangerouslySetInnerHTML={{ __html: solutionHtml }} />
            </div>
          ) : null}
        </div>
      ) : null}
    </article>
  );
};

export const MistakeVaultView: React.FC<MistakeVaultViewProps> = ({
  records,
  onSaveRecord,
  onDeleteRecord,
  onSendToRecall,
  onStartDueReTest,
  onOpenRecallDeck,
  onNotify,
  initialTab = 'mistakes',
  activeReTestSession = null,
}) => {
  const [activeTab, setActiveTab] = useState<MistakeVaultTabId>(initialTab);
  const [groupMode, setGroupMode] = useState<MistakeGroupMode>('taxonomy');
  const [statusFilter, setStatusFilter] = useState<'all' | MistakeStatus>('all');
  const [outcomeFilter, setOutcomeFilter] = useState<'all' | MistakeAttemptOutcome>('all');
  const [tagFilter, setTagFilter] = useState<'all' | MistakeTag>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const nowMs = Date.now();
  const stats = useMemo(() => computeMistakeVaultStats(records, nowMs), [records, nowMs]);
  const dueRecords = useMemo(() => getDueMistakes(records, nowMs), [records, nowMs]);
  const reTestMin = useMemo(() => estimateMistakeReTestMinutes(dueRecords.length), [dueRecords.length]);
  const rulebookGroups = useMemo(() => compilePersonalRulebook(records), [records]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (records || []).filter((r) => {
      const eff = getEffectiveMistakeStatus(r, nowMs);
      if (statusFilter !== 'all' && eff !== statusFilter) return false;
      if (outcomeFilter !== 'all' && getMistakeOutcome(r) !== outcomeFilter) return false;
      if (tagFilter !== 'all' && r.mistakeTag !== tagFilter) return false;
      if (q) {
        const hay = `${r.subject} ${r.chapter} ${r.subtopic} ${r.testTitle} ${r.personalRule} ${r.questionHtml} ${getMistakeTagLabel(r.mistakeTag)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [records, statusFilter, outcomeFilter, tagFilter, searchQuery, nowMs]);

  const taxonomyGroups = useMemo(() => groupMistakesByTaxonomy(filteredRecords), [filteredRecords]);
  const tagGroups = useMemo(() => groupMistakesByTag(filteredRecords), [filteredRecords]);
  const statusGroups = useMemo(() => {
    const buckets: Record<MistakeStatus, MistakeVaultRecord[]> = { due: [], open: [], mastered: [] };
    for (const r of filteredRecords) {
      buckets[getEffectiveMistakeStatus(r, nowMs)].push(r);
    }
    return ([
      { status: 'due' as const, label: 'Due Today', items: buckets.due },
      { status: 'open' as const, label: 'Scheduled (Open)', items: buckets.open },
      { status: 'mastered' as const, label: 'Mastered', items: buckets.mastered },
    ]).filter((g) => g.items.length > 0);
  }, [filteredRecords, nowMs]);

  const handleExportRulebookPdf = () => {
    if (rulebookGroups.length === 0) {
      onNotify?.('Add at least one personal rule before exporting.', 'info');
      return;
    }
    const innerHtml = buildRulebookPrintHtml(rulebookGroups);
    const portableHtml = buildPortableReportHtml('Personal Exam-Day Rulebook', innerHtml);
    const blob = new Blob([portableHtml], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `StudyHub-Personal-Rulebook-${new Date().toISOString().slice(0, 10)}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    onNotify?.('Rulebook exported — open it and choose Print / Save as PDF.', 'success');
  };

  return (
    <div className="mv-shell" data-testid="mistake-vault-view">
      <div className="mv-header-card">
        <div className="mv-header-top">
          <div>
            <div className="mv-kicker">Spaced-Repetition Mistake Notebook</div>
            <h1 className="mv-title">Mistake Vault</h1>
            <p className="mv-subtitle">
              Track root causes, lock in never-repeat rules, and re-test weak questions on a 1 → 3 → 7 → 15 day loop.
            </p>
          </div>
          <div className="mv-header-actions">
            {activeReTestSession ? (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => onStartDueReTest(dueRecords)}
                data-testid="mv-start-retest-btn"
              >
                <Play size={14} aria-hidden="true" />
                <span className="tabular-nums">{`Resume Mistake Re-Test (${activeReTestSession.answered}/${activeReTestSession.total} answered)`}</span>
              </button>
            ) : dueRecords.length > 0 ? (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => onStartDueReTest(dueRecords)}
                data-testid="mv-start-retest-btn"
              >
                <Play size={14} aria-hidden="true" />
                <span className="tabular-nums">{`Start Due Re-Test (${dueRecords.length} · ~${reTestMin}m)`}</span>
              </button>
            ) : null}
            {stats.recallCardsCount > 0 && onOpenRecallDeck ? (
              <button
                type="button"
                className="btn"
                onClick={onOpenRecallDeck}
                data-testid="mv-open-recall-deck-btn"
              >
                <Sparkles size={14} aria-hidden="true" />
                <span className="tabular-nums">{`Recall Deck (${stats.recallCardsCount})`}</span>
              </button>
            ) : null}
          </div>
        </div>

        <div className="mv-stats-grid" role="region" aria-label="Mistake Vault Metrics">
          <div className="mv-stat-cell">
            <span className="mv-stat-lbl">Total Logged</span>
            <span className="mv-stat-val tabular-nums">{stats.total}</span>
          </div>
          <div className="mv-stat-cell is-due">
            <span className="mv-stat-lbl">Due Today</span>
            <span className="mv-stat-val tabular-nums">{stats.due}</span>
          </div>
          <div className="mv-stat-cell">
            <span className="mv-stat-lbl">Open Loop</span>
            <span className="mv-stat-val tabular-nums">{stats.open}</span>
          </div>
          <div className="mv-stat-cell is-mastered">
            <span className="mv-stat-lbl">Mastered</span>
            <span className="mv-stat-val tabular-nums">{stats.mastered}</span>
          </div>
          <div className="mv-stat-cell">
            <span className="mv-stat-lbl">Rules Compiled</span>
            <span className="mv-stat-val tabular-nums">{stats.rulesCount}</span>
          </div>
          <div className="mv-stat-cell">
            <span className="mv-stat-lbl">In Recall Deck</span>
            <span className="mv-stat-val tabular-nums">{stats.recallCardsCount}</span>
          </div>
        </div>

        <div className="mv-tabs-row" role="tablist" aria-label="Mistake Vault sections">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'mistakes'}
            className={`mv-tab-btn${activeTab === 'mistakes' ? ' is-active' : ''}`}
            onClick={() => setActiveTab('mistakes')}
            data-testid="mv-tab-mistakes"
          >
            <Layers size={14} aria-hidden="true" />
            <span>{`Mistakes (${stats.total})`}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'rulebook'}
            className={`mv-tab-btn${activeTab === 'rulebook' ? ' is-active' : ''}`}
            onClick={() => setActiveTab('rulebook')}
            data-testid="mv-tab-rulebook"
          >
            <BookOpen size={14} aria-hidden="true" />
            <span>{`Personal Rulebook (${stats.rulesCount})`}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'schedule'}
            className={`mv-tab-btn${activeTab === 'schedule' ? ' is-active' : ''}`}
            onClick={() => setActiveTab('schedule')}
            data-testid="mv-tab-schedule"
          >
            <Clock size={14} aria-hidden="true" />
            <span>Schedule &amp; Breakdown</span>
          </button>
        </div>
      </div>

      {activeTab === 'mistakes' ? (
        <div className="mv-content-stack">
          <div className="mv-toolbar-card">
            <div className="mv-toolbar-row">
              <div className="mv-search-wrap">
                <Search size={14} className="mv-search-icon" aria-hidden="true" />
                <input
                  type="search"
                  className="mv-search-input"
                  placeholder="Search chapter, subtopic, test, or personal rule..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  aria-label="Search mistakes"
                />
              </div>
              <div className="mv-group-switcher" role="group" aria-label="Group mistakes by">
                <button
                  type="button"
                  className={`mv-seg-btn${groupMode === 'taxonomy' ? ' is-active' : ''}`}
                  onClick={() => setGroupMode('taxonomy')}
                >
                  Subject → Chapter
                </button>
                <button
                  type="button"
                  className={`mv-seg-btn${groupMode === 'tag' ? ' is-active' : ''}`}
                  onClick={() => setGroupMode('tag')}
                >
                  Mistake Tag
                </button>
                <button
                  type="button"
                  className={`mv-seg-btn${groupMode === 'status' ? ' is-active' : ''}`}
                  onClick={() => setGroupMode('status')}
                >
                  Due / Open / Mastered
                </button>
              </div>
            </div>

            <div className="mv-filter-row">
              <div className="mv-pill-group" role="group" aria-label="Filter by status">
                {(['all', 'due', 'open', 'mastered'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    className={`pr-filter-pill${statusFilter === st ? ' is-active' : ''}`}
                    aria-pressed={statusFilter === st}
                    onClick={() => setStatusFilter(st)}
                  >
                    <span>{st === 'all' ? 'All' : st.charAt(0).toUpperCase() + st.slice(1)}</span>
                    <span className="pr-pill-count tabular-nums">
                      {st === 'all' ? stats.total : stats[st]}
                    </span>
                  </button>
                ))}
              </div>
              <div className="mv-pill-group" role="group" aria-label="Filter by attempt outcome">
                {([
                  { id: 'all' as const, label: 'All Outcomes', count: stats.total },
                  { id: 'wrong' as const, label: 'Wrong', count: stats.byOutcome.wrong },
                  { id: 'unattempted' as const, label: 'Unattempted', count: stats.byOutcome.unattempted },
                  ...(stats.byOutcome.overtime > 0
                    ? [{ id: 'overtime' as const, label: 'Overtime', count: stats.byOutcome.overtime }]
                    : []),
                ]).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`pr-filter-pill mv-outcome-filter-${opt.id}${outcomeFilter === opt.id ? ' is-active' : ''}`}
                    aria-pressed={outcomeFilter === opt.id}
                    onClick={() => setOutcomeFilter(opt.id)}
                    data-testid={`mv-outcome-filter-${opt.id}`}
                  >
                    <span>{opt.label}</span>
                    <span className="pr-pill-count tabular-nums">{opt.count}</span>
                  </button>
                ))}
              </div>
              <select
                className="mv-tag-select"
                value={tagFilter}
                onChange={(e) => setTagFilter(e.target.value as 'all' | MistakeTag)}
                aria-label="Filter by mistake tag"
              >
                <option value="all">All Root Causes</option>
                {MISTAKE_TAGS.map((t) => (
                  <option key={t.id} value={t.id}>
                    {`${t.label} (${stats.byTag[t.id] || 0})`}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {filteredRecords.length === 0 ? (
            <div className="mv-empty-card">
              <p className="mv-empty-title">
                {records.length === 0 ? 'Your Mistake Vault is empty' : 'No mistakes match these filters'}
              </p>
              <p className="field-hint">
                {records.length === 0
                  ? 'Run the 15-Minute Debrief after any mock test or tag mistakes in Deep Review to start your spaced-repetition loop.'
                  : 'Try clearing the search query or switching status/tag filters.'}
              </p>
            </div>
          ) : groupMode === 'taxonomy' ? (
            <div className="mv-groups-stack">
              {taxonomyGroups.map((sub) => (
                <section key={sub.subject} className="mv-group-section">
                  <div className="mv-group-heading">
                    <h2>{sub.subject}</h2>
                    <span className="mv-group-count tabular-nums">{sub.count}</span>
                  </div>
                  {sub.chapters.map((ch) => (
                    <div key={`${sub.subject}-${ch.chapter}`} className="mv-chapter-block">
                      <div className="mv-chapter-heading">
                        <span>{ch.chapter}</span>
                        <span className="tabular-nums">{ch.count}</span>
                      </div>
                      {ch.subtopics.map((st) => (
                        <div key={`${ch.chapter}-${st.subtopic}`} className="mv-subtopic-block">
                          {ch.subtopics.length > 1 || st.subtopic !== 'Core Topic' ? (
                            <div className="mv-subtopic-label">{st.subtopic}</div>
                          ) : null}
                          <div className="mv-cards-list">
                            {st.items.map((rec) => (
                              <MistakeSnapshotCard
                                key={rec.id}
                                record={rec}
                                nowMs={nowMs}
                                onSaveRecord={onSaveRecord}
                                onDeleteRecord={onDeleteRecord}
                                onSendToRecall={onSendToRecall}
                              />
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  ))}
                </section>
              ))}
            </div>
          ) : groupMode === 'tag' ? (
            <div className="mv-groups-stack">
              {tagGroups.map((g) => (
                <section key={g.tag} className="mv-group-section">
                  <div className="mv-group-heading">
                    <h2>{g.label}</h2>
                    <span className="mv-group-count tabular-nums">{g.items.length}</span>
                  </div>
                  <div className="mv-cards-list">
                    {g.items.map((rec) => (
                      <MistakeSnapshotCard
                        key={rec.id}
                        record={rec}
                        nowMs={nowMs}
                        onSaveRecord={onSaveRecord}
                        onDeleteRecord={onDeleteRecord}
                        onSendToRecall={onSendToRecall}
                      />
                    ))}
                  </div>
                </section>
              ))}
            </div>
          ) : (
            <div className="mv-groups-stack">
              {statusGroups.map((g) => (
                <section key={g.status} className="mv-group-section">
                  <div className="mv-group-heading">
                    <h2>{g.label}</h2>
                    <span className="mv-group-count tabular-nums">{g.items.length}</span>
                  </div>
                  <div className="mv-cards-list">
                    {g.items.map((rec) => (
                      <MistakeSnapshotCard
                        key={rec.id}
                        record={rec}
                        nowMs={nowMs}
                        onSaveRecord={onSaveRecord}
                        onDeleteRecord={onDeleteRecord}
                        onSendToRecall={onSendToRecall}
                      />
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {activeTab === 'rulebook' ? (
        <div className="mv-content-stack" data-testid="mv-rulebook-panel">
          <div className="mv-rulebook-bar">
            <div>
              <h2 className="mv-rulebook-title">Personal Exam-Day Rulebook</h2>
              <p className="field-hint">
                Compiled automatically from every never-repeat rule saved in your Mistake Vault.
              </p>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={handleExportRulebookPdf}
              disabled={rulebookGroups.length === 0}
              data-testid="mv-export-rulebook-pdf"
            >
              <FileDown size={14} aria-hidden="true" />
              <span>Export PDF</span>
            </button>
          </div>

          {rulebookGroups.length === 0 ? (
            <div className="mv-empty-card">
              <p className="mv-empty-title">No personal rules written yet</p>
              <p className="field-hint">
                Write a 1-line &ldquo;Rule to Never Repeat&rdquo; during the 15-Minute Debrief or on any card in the Mistakes tab to build your exam-day checklist.
              </p>
            </div>
          ) : (
            <div className="mv-rulebook-grid">
              {rulebookGroups.map((group) => (
                <section key={group.subject} className="mv-rulebook-subject-card">
                  <div className="mv-group-heading">
                    <h3>{group.subject}</h3>
                    <span className="mv-group-count tabular-nums">{group.entries.length}</span>
                  </div>
                  <ol className="mv-rulebook-list">
                    {group.entries.map((entry) => (
                      <li key={entry.key} className="mv-rulebook-item">
                        <div className="mv-rulebook-text">{entry.rule}</div>
                        <div className="mv-rulebook-meta">
                          {entry.chapters.length > 0 ? <span>{entry.chapters.join(', ')}</span> : null}
                          <span>{entry.tags.map(getMistakeTagLabel).join(' · ')}</span>
                          {entry.frequency > 1 ? (
                            <strong className="mv-freq-flag tabular-nums">{`${entry.frequency}× repeated`}</strong>
                          ) : null}
                        </div>
                      </li>
                    ))}
                  </ol>
                </section>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {activeTab === 'schedule' ? (
        <div className="mv-content-stack" data-testid="mv-schedule-panel">
          <div className="mv-schedule-grid">
            <section className="pr-glass-card">
              <h2 className="mv-section-title">Spaced-Repetition Loop</h2>
              <p className="field-hint" style={{ marginBottom: 14 }}>
                Solving a due mistake correctly advances its interval (1 → 3 → 7 → 15 → Mastered). Missing resets it to Day 1.
              </p>
              <div className="mv-ladder-grid">
                {[1, 3, 7, 15].map((days) => {
                  const count = records.filter(
                    (r) => getEffectiveMistakeStatus(r, nowMs) !== 'mastered' && r.intervalDays === days,
                  ).length;
                  return (
                    <div key={days} className="mv-ladder-step">
                      <span className="mv-ladder-day tabular-nums">{`Day ${days}`}</span>
                      <span className="mv-ladder-count tabular-nums">{count}</span>
                    </div>
                  );
                })}
                <div className="mv-ladder-step is-mastered">
                  <span className="mv-ladder-day">Mastered</span>
                  <span className="mv-ladder-count tabular-nums">{stats.mastered}</span>
                </div>
              </div>
              {activeReTestSession ? (
                <div style={{ marginTop: 14 }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => onStartDueReTest(dueRecords)}
                  >
                    <Play size={14} aria-hidden="true" />
                    <span className="tabular-nums">{`Resume Mistake Re-Test (${activeReTestSession.answered}/${activeReTestSession.total} answered)`}</span>
                  </button>
                </div>
              ) : dueRecords.length > 0 ? (
                <div style={{ marginTop: 14 }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => onStartDueReTest(dueRecords)}
                  >
                    <Play size={14} aria-hidden="true" />
                    <span className="tabular-nums">{`Re-Test ${dueRecords.length} Due Mistakes (~${reTestMin} min)`}</span>
                  </button>
                </div>
              ) : (
                <p className="field-hint" style={{ marginTop: 14 }}>
                  All caught up — no mistakes are due right now.
                </p>
              )}
            </section>

            <section className="pr-glass-card">
              <h2 className="mv-section-title">Root-Cause Distribution</h2>
              <div className="mv-dist-list">
                {MISTAKE_TAGS.map((t) => {
                  const cnt = stats.byTag[t.id] || 0;
                  const pct = stats.total > 0 ? Math.round((cnt / stats.total) * 100) : 0;
                  return (
                    <div key={t.id} className="mv-dist-row">
                      <div className="mv-dist-head">
                        <span>{t.label}</span>
                        <span className="tabular-nums">{`${cnt} (${pct}%)`}</span>
                      </div>
                      <div className="mv-dist-track">
                        <div className={`mv-dist-fill is-tone-${t.tone}`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      ) : null}
    </div>
  );
};
