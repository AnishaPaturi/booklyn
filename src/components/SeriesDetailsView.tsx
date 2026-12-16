import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  BellOff,
  BookOpen,
  Check,
  CheckCircle2,
  Layers,
  Library,
  Palette,
  Plus,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import type {
  BookRecord,
  Bookshelf,
  FollowedItem,
  SeriesBookEntry,
  SeriesDetailRecord,
} from '../types.ts';
import { computeSeriesProgress } from '../utils/libraryHelpers.ts';

interface SeriesDetailsViewProps {
  series: SeriesDetailRecord;
  books: BookRecord[];
  shelves: Bookshelf[];
  followed: FollowedItem[];
  loadingRefresh: boolean;
  onBack: () => void;
  onRefreshSeries: () => Promise<void>;
  onOpenBookDetails: (bookId: string) => void;
  onOpenRelatedSeries: (seriesName: string, author: string) => void;
  onToggleFollowSeries: (series: SeriesDetailRecord) => void;
  onToggleNotify: (followId: string) => void;
  onBulkAddSeriesBooks: (params: {
    series: SeriesDetailRecord;
    entries: SeriesBookEntry[];
    shelfAction: 'none' | 'create_dedicated' | 'add_existing';
    existingShelfId?: string;
    runR02Pipeline: boolean;
  }) => Promise<void>;
  onArrangeShelfInSeriesOrder: (series: SeriesDetailRecord) => void;
}

type OrderMode = 'reading' | 'publication' | 'chronological';
type BulkModalMode =
  | null
  | 'selected'
  | 'missing_tbr'
  | 'entire_tbr'
  | 'create_shelf'
  | 'add_existing_shelf'
  | 'match_spines';

export const SeriesDetailsView: React.FC<SeriesDetailsViewProps> = ({
  series,
  books,
  shelves,
  followed,
  loadingRefresh,
  onBack,
  onRefreshSeries,
  onOpenBookDetails,
  onOpenRelatedSeries,
  onToggleFollowSeries,
  onToggleNotify,
  onBulkAddSeriesBooks,
  onArrangeShelfInSeriesOrder,
}) => {
  const [orderMode, setOrderMode] = useState<OrderMode>('reading');
  const [includeCompanion, setIncludeCompanion] = useState(true);
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [previewEntry, setPreviewEntry] = useState<SeriesBookEntry | null>(null);

  // Bulk confirmation modal state
  const [bulkMode, setBulkMode] = useState<BulkModalMode>(null);
  const [targetShelfId, setTargetShelfId] = useState<string>(shelves[0]?.id || '');
  const [runR02, setRunR02] = useState(true);
  const [bulkExecuting, setBulkExecuting] = useState(false);

  const progress = useMemo(() => computeSeriesProgress(series, books), [series, books]);

  const followRecord = followed.find(
    (f) => f.kind === 'series' && f.name.toLowerCase() === series.name.toLowerCase()
  );

  const orderedEntries = useMemo(() => {
    const filtered = includeCompanion
      ? series.books
      : series.books.filter((b) => b.category === 'main');
    const copy = [...filtered];
    if (orderMode === 'reading') {
      copy.sort((a, b) => a.numericOrder - b.numericOrder);
    } else if (orderMode === 'publication') {
      copy.sort((a, b) => a.publicationOrder - b.publicationOrder);
    } else {
      copy.sort((a, b) => a.chronologicalOrder - b.chronologicalOrder);
    }
    return copy;
  }, [series.books, includeCompanion, orderMode]);

  const entriesForBulkModal = useMemo(() => {
    if (!bulkMode) return [];
    if (bulkMode === 'selected') {
      return orderedEntries.filter((e) => selectedIds[e.id]);
    }
    if (bulkMode === 'missing_tbr') {
      return orderedEntries.filter((e) => !progress.matchedByEntryId[e.id]);
    }
    return orderedEntries;
  }, [bulkMode, orderedEntries, selectedIds, progress.matchedByEntryId]);

  const bulkAlreadyInLibrary = entriesForBulkModal.filter((e) => Boolean(progress.matchedByEntryId[e.id]));
  const bulkToAdd = entriesForBulkModal.filter((e) => !progress.matchedByEntryId[e.id]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const selectedCount = Object.values(selectedIds).filter(Boolean).length;

  const handleConfirmBulk = async () => {
    if (!bulkMode) return;
    setBulkExecuting(true);
    try {
      const shelfAction =
        bulkMode === 'create_shelf'
          ? 'create_dedicated'
          : bulkMode === 'add_existing_shelf'
            ? 'add_existing'
            : 'none';
      await onBulkAddSeriesBooks({
        series,
        entries: entriesForBulkModal,
        shelfAction,
        existingShelfId: targetShelfId || shelves[0]?.id,
        runR02Pipeline:
          runR02 ||
          bulkMode === 'create_shelf' ||
          bulkMode === 'add_existing_shelf' ||
          bulkMode === 'match_spines',
      });
      setBulkMode(null);
      setSelectedIds({});
    } finally {
      setBulkExecuting(false);
    }
  };

  const handleContinueSeries = () => {
    const next = progress.recommendedNextBook;
    if (!next) return;
    const owned = progress.matchedByEntryId[next.id];
    if (owned) {
      onOpenBookDetails(owned.id);
    } else {
      setPreviewEntry(next);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="clay-press px-3.5 py-2 rounded-2xl text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onToggleFollowSeries(series)}
            className={`px-3.5 py-2 rounded-2xl text-xs font-semibold inline-flex items-center gap-1.5 ${
              followRecord ? 'clay-sage' : 'clay-press'
            }`}
          >
            <Bell className="w-3.5 h-3.5" />
            <span>{followRecord ? 'Following Series' : 'Follow Series'}</span>
          </button>
          {followRecord && (
            <button
              type="button"
              onClick={() => onToggleNotify(followRecord.id)}
              className="clay-press p-2 rounded-2xl"
              title="Toggle future release notifications"
            >
              {followRecord.notifyOnRelease ? (
                <Bell className="w-4 h-4 text-[var(--accent-walnut)]" />
              ) : (
                <BellOff className="w-4 h-4 text-[var(--text-muted)]" />
              )}
            </button>
          )}
          <button
            type="button"
            disabled={loadingRefresh}
            onClick={() => void onRefreshSeries()}
            className="clay-press px-3.5 py-2 rounded-2xl text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingRefresh ? 'animate-spin' : ''}`} />
            <span>{loadingRefresh ? 'Refreshing...' : 'Refresh Series'}</span>
          </button>
        </div>
      </div>

      {/* Series Header & Overall Progress */}
      <div className="clay-surface p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="clay-honey px-2.5 py-0.5 rounded-lg text-[10.5px] font-bold uppercase text-[var(--accent-walnut)]">
                {series.publicationStatus} Series
              </span>
              <span className="font-mono-stat text-[10px] text-[var(--text-muted)] uppercase">
                Verified: {series.verificationStatus}
              </span>
            </div>
            <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-[var(--text-heading)]">
              {series.name}
            </h1>
            <p className="text-xs font-semibold text-[var(--accent-walnut)]">
              by {series.authors.join(', ')}
            </p>
            <p className="text-xs leading-relaxed text-[var(--text-body)] pt-1">{series.description}</p>
          </div>

          {progress.recommendedNextBook && (
            <div className="clay-sand rounded-2xl p-3.5 w-full sm:w-64 space-y-2 shrink-0">
              <p className="font-mono-stat text-[10px] uppercase text-[var(--accent-walnut)] font-bold">
                Recommended Next Book
              </p>
              <p className="font-editorial font-bold text-sm text-[var(--text-heading)] leading-snug">
                #{progress.recommendedNextBook.seriesPosition} · {progress.recommendedNextBook.title}
              </p>
              <button
                type="button"
                onClick={handleContinueSeries}
                className="clay-walnut-press w-full py-2 rounded-xl text-xs font-semibold"
              >
                Continue Series →
              </button>
            </div>
          )}
        </div>

        {/* 6 Progress Stat Pills + Progress Bar */}
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center">
          {[
            { label: 'Total Known', val: progress.totalKnown },
            { label: 'In Library', val: progress.inLibraryCount },
            { label: 'Missing', val: progress.missingCount },
            { label: 'Completed', val: progress.completedCount },
            { label: 'Reading', val: progress.readingCount },
            { label: 'Remaining', val: progress.remainingCount },
          ].map((stat) => (
            <div key={stat.label} className="clay-recess rounded-2xl py-2.5 px-2">
              <p className="font-mono-stat text-lg font-bold text-[var(--text-heading)]">{stat.val}</p>
              <p className="text-[10px] text-[var(--text-muted)] font-medium">{stat.label}</p>
            </div>
          ))}
        </div>

        <div className="space-y-1.5">
          <div className="flex justify-between text-xs">
            <span className="font-semibold text-[var(--text-heading)]">Overall Series Progress</span>
            <span className="font-mono-stat font-bold text-[#384F3E] dark:text-[#6D8C74]">
              {progress.progressPercent}% ({progress.completedCount}/{progress.totalKnown})
            </span>
          </div>
          <div className="w-full h-2.5 rounded-full clay-recess overflow-hidden">
            <div
              className="h-full bg-[#384F3E] rounded-full transition-all"
              style={{ width: `${progress.progressPercent}%` }}
            />
          </div>
        </div>
      </div>

      {/* Series Bulk & Bookshelf Action Controls */}
      <div className="clay-surface p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-editorial font-bold text-base text-[var(--text-heading)]">
            Series Library &amp; 3D Bookshelf Actions
          </p>
          <span className="font-mono-stat text-[10px] text-[var(--text-muted)]">
            Edition: {series.preferredEditionCollection.name} (
            {series.preferredEditionCollection.trimSizeMm.height}×{series.preferredEditionCollection.trimSizeMm.width}mm)
          </span>
        </div>

        <div className="flex flex-wrap gap-2 text-xs">
          <button
            type="button"
            disabled={progress.missingCount === 0}
            onClick={() => setBulkMode('missing_tbr')}
            className="clay-walnut-press px-3.5 py-2 rounded-xl font-semibold disabled:opacity-45 inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add All Missing to TBR ({progress.missingCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setBulkMode('entire_tbr')}
            className="clay-press px-3.5 py-2 rounded-xl font-semibold"
          >
            Add Entire Series to TBR
          </button>

          {selectedCount > 0 && (
            <button
              type="button"
              onClick={() => setBulkMode('selected')}
              className="clay-honey px-3.5 py-2 rounded-xl font-semibold text-[var(--accent-walnut)]"
            >
              Add Selected ({selectedCount})
            </button>
          )}

          <button
            type="button"
            onClick={() => setBulkMode('create_shelf')}
            className="clay-press px-3.5 py-2 rounded-xl font-semibold inline-flex items-center gap-1.5"
          >
            <Library className="w-3.5 h-3.5 text-[var(--accent-walnut)]" />
            <span>Create Dedicated Series Bookshelf</span>
          </button>

          <button
            type="button"
            onClick={() => setBulkMode('add_existing_shelf')}
            className="clay-press px-3.5 py-2 rounded-xl font-semibold"
          >
            Add Series to Existing Bookshelf
          </button>

          <button
            type="button"
            onClick={() => onArrangeShelfInSeriesOrder(series)}
            className="clay-press px-3.5 py-2 rounded-xl font-semibold"
          >
            Arrange Books in Reading Order
          </button>

          <button
            type="button"
            onClick={() => setBulkMode('match_spines')}
            className="clay-press px-3.5 py-2 rounded-xl font-semibold inline-flex items-center gap-1.5"
          >
            <Palette className="w-3.5 h-3.5 text-[var(--accent-walnut)]" />
            <span>Match Editions &amp; R02 Spines</span>
          </button>
        </div>
      </div>

      {/* Order & Companion Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1.5">
          {(
            [
              { id: 'reading', label: 'Reading Order' },
              { id: 'publication', label: 'Publication Order' },
              { id: 'chronological', label: 'Chronological Order' },
            ] as const
          ).map((o) => (
            <button
              key={o.id}
              type="button"
              onClick={() => setOrderMode(o.id)}
              className={`px-3.5 py-2 rounded-full text-xs ${
                orderMode === o.id ? 'clay-walnut-press font-semibold' : 'clay-press font-medium'
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setIncludeCompanion((v) => !v)}
          className={`px-3.5 py-2 rounded-full text-xs font-semibold ${
            includeCompanion ? 'clay-sage' : 'clay-press'
          }`}
        >
          {includeCompanion ? 'Showing Main + Novellas / Companions' : 'Main Series Only'}
        </button>
      </div>

      {/* Complete Book Collection */}
      <div className="space-y-3">
        {orderedEntries.map((entry) => {
          const owned = progress.matchedByEntryId[entry.id];
          const checked = Boolean(selectedIds[entry.id]);
          return (
            <div
              key={entry.id}
              className="clay-surface p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5"
            >
              <div className="flex items-start gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => toggleSelect(entry.id)}
                  className={`mt-1 w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                    checked ? 'clay-walnut-press' : 'clay-recess'
                  }`}
                  aria-label={`Select ${entry.title}`}
                >
                  {checked && <Check className="w-3.5 h-3.5" />}
                </button>

                <div
                  onClick={() => (owned ? onOpenBookDetails(owned.id) : setPreviewEntry(entry))}
                  className="book-25d relative w-14 h-20 shrink-0 flex items-end p-1.5 text-[#FBF8F3] cursor-pointer"
                  style={{ background: entry.spineColor }}
                >
                  {entry.coverUrl ? (
                    <img
                      src={entry.coverUrl}
                      alt={entry.title}
                      referrerPolicy="no-referrer"
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                  ) : (
                    <span className="font-mono-stat text-[9px] font-bold">#{entry.seriesPosition}</span>
                  )}
                </div>

                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="clay-honey px-2 py-0.5 rounded-lg font-mono-stat text-[10px] font-bold text-[var(--accent-walnut)]">
                      Book {entry.seriesPosition}
                    </span>
                    <span className="clay-recess px-2 py-0.5 rounded-lg text-[10px] uppercase font-semibold text-[var(--text-muted)]">
                      {entry.category}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold ${
                        entry.publicationStatus === 'Published'
                          ? 'clay-sage'
                          : 'clay-lavender text-[var(--accent-plum)]'
                      }`}
                    >
                      {entry.publicationStatus}
                    </span>
                  </div>

                  <h3
                    onClick={() => (owned ? onOpenBookDetails(owned.id) : setPreviewEntry(entry))}
                    className="font-editorial font-bold text-base text-[var(--text-heading)] cursor-pointer hover:underline"
                  >
                    {entry.title}
                  </h3>

                  <p className="text-[11px] text-[var(--text-muted)]">
                    {entry.author}
                    {entry.publicationDate ? ` · ${entry.publicationDate}` : ''}
                    {entry.pageCount ? ` · ${entry.pageCount} pp.` : ''}
                    {entry.isbn ? ` · ISBN ${entry.isbn}` : ''}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 pl-9 sm:pl-0">
                {owned ? (
                  <button
                    type="button"
                    onClick={() => onOpenBookDetails(owned.id)}
                    className="clay-sage px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>In Library · {owned.status.toUpperCase()}</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => setPreviewEntry(entry)}
                      className="clay-press px-3 py-2 rounded-xl text-xs font-semibold"
                    >
                      Preview
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void onBulkAddSeriesBooks({
                          series,
                          entries: [entry],
                          shelfAction: 'none',
                          runR02Pipeline: true,
                        })
                      }
                      className="clay-walnut-press px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add to TBR</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Related / Interconnected Series */}
      {series.relatedSeries.length > 0 && (
        <div className="clay-surface p-5 space-y-3">
          <h2 className="font-editorial text-lg font-bold text-[var(--text-heading)] flex items-center gap-2">
            <Layers className="w-4 h-4 text-[var(--accent-walnut)]" />
            <span>Related &amp; Interconnected Series</span>
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {series.relatedSeries.map((rel) => (
              <button
                key={rel.id}
                type="button"
                onClick={() => onOpenRelatedSeries(rel.name, rel.author)}
                className="clay-sand rounded-2xl p-3.5 text-left space-y-1 hover:brightness-95 transition"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-editorial font-bold text-sm text-[var(--text-heading)]">{rel.name}</p>
                  <span className="font-mono-stat text-[10px] text-[var(--accent-walnut)] font-semibold">
                    {rel.relationship}
                  </span>
                </div>
                <p className="text-[11px] text-[var(--text-muted)]">by {rel.author}</p>
                {rel.description && <p className="text-[11px] text-[var(--text-body)] line-clamp-2">{rel.description}</p>}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* PRE-BULK CONFIRMATION & R02 BOOKSHELF INTEGRATION MODAL */}
      {bulkMode && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="clay-surface w-full max-w-[540px] max-h-[88vh] overflow-y-auto p-5 sm:p-6 space-y-4 text-xs">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-editorial text-xl font-bold text-[var(--text-heading)]">
                  {bulkMode === 'create_shelf'
                    ? 'Create Dedicated Series Bookshelf'
                    : bulkMode === 'add_existing_shelf'
                      ? 'Add Series to Existing Bookshelf'
                      : bulkMode === 'match_spines'
                        ? 'Match Preferred Edition & R02 Spines'
                        : 'Confirm Bulk TBR Addition'}
                </h3>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Duplicates are skipped automatically. Full book files are never auto-downloaded.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBulkMode(null)}
                className="clay-press w-8 h-8 rounded-xl font-bold"
              >
                ✕
              </button>
            </div>

            {bulkMode === 'add_existing_shelf' && (
              <div className="space-y-1">
                <label className="font-semibold">Select Target Bookshelf</label>
                <select
                  value={targetShelfId}
                  onChange={(e) => setTargetShelfId(e.target.value)}
                  className="clay-recess w-full rounded-xl px-3 py-2.5 outline-none font-medium"
                >
                  {shelves.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.icon} {s.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="clay-honey rounded-2xl p-3 space-y-1">
              <p className="font-semibold text-[var(--accent-walnut)] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Unified Edition &amp; R02 Spine Pipeline</span>
              </p>
              <p className="text-[11px] text-[var(--text-body)]">
                Edition Set: {series.preferredEditionCollection.name} ·{' '}
                {series.preferredEditionCollection.trimSizeMm.height}×
                {series.preferredEditionCollection.trimSizeMm.width}mm · Preserves consistent artwork in reading order.
              </p>
              <label className="flex items-center gap-2 pt-1 font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={runR02}
                  onChange={(e) => setRunR02(e.target.checked)}
                />
                <span>Execute R02 spine &amp; physical dimension normalization</span>
              </label>
            </div>

            <div className="space-y-2">
              <p className="font-semibold text-[var(--text-heading)]">
                Books To Add to TBR ({bulkToAdd.length})
              </p>
              {bulkToAdd.length === 0 ? (
                <p className="clay-recess rounded-xl p-3 text-[var(--text-muted)]">
                  All selected books are already in your library (0 duplicates will be created).
                </p>
              ) : (
                <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                  {bulkToAdd.map((b) => (
                    <div key={b.id} className="clay-sand rounded-xl px-3 py-2 flex items-center justify-between">
                      <span className="font-medium truncate">
                        #{b.seriesPosition} · {b.title}
                      </span>
                      <span className="font-mono-stat text-[10px] text-[var(--accent-walnut)] ml-2 shrink-0">
                        {b.publicationStatus}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {bulkAlreadyInLibrary.length > 0 && (
              <div className="space-y-1.5">
                <p className="font-semibold text-[#384F3E] dark:text-[#6D8C74]">
                  Already Present in Library ({bulkAlreadyInLibrary.length} preserved)
                </p>
                <div className="space-y-1 max-h-28 overflow-y-auto pr-1">
                  {bulkAlreadyInLibrary.map((b) => (
                    <div key={b.id} className="clay-recess rounded-xl px-3 py-1.5 flex items-center justify-between">
                      <span className="truncate">
                        #{b.seriesPosition} · {b.title}
                      </span>
                      <span className="font-mono-stat text-[10px] uppercase">
                        {progress.matchedByEntryId[b.id]?.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setBulkMode(null)}
                className="clay-press flex-1 py-2.5 rounded-2xl font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={bulkExecuting}
                onClick={() => void handleConfirmBulk()}
                className="clay-walnut-press flex-1 py-2.5 rounded-2xl font-semibold"
              >
                {bulkExecuting ? 'Processing & Syncing...' : 'Confirm & Execute'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DISCOVERY PREVIEW MODAL FOR UNOWNED SERIES BOOK */}
      {previewEntry && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="clay-surface w-full max-w-[480px] p-5 space-y-4 text-xs">
            <div className="flex items-start justify-between gap-2">
              <div className="flex gap-3">
                <div
                  className="book-25d relative w-16 h-24 shrink-0"
                  style={{ background: previewEntry.spineColor }}
                >
                  {previewEntry.coverUrl && (
                    <img
                      src={previewEntry.coverUrl}
                      alt={previewEntry.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  )}
                </div>
                <div>
                  <span className="font-mono-stat text-[10px] uppercase text-[var(--accent-walnut)] font-bold">
                    {series.name} · Book {previewEntry.seriesPosition}
                  </span>
                  <h3 className="font-editorial text-xl font-bold text-[var(--text-heading)]">
                    {previewEntry.title}
                  </h3>
                  <p className="text-[var(--text-muted)]">{previewEntry.author}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewEntry(null)}
                className="clay-press w-8 h-8 rounded-xl font-bold"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 font-mono-stat text-[10px]">
              <div className="clay-recess rounded-xl p-2">Status: {previewEntry.publicationStatus}</div>
              <div className="clay-recess rounded-xl p-2">Release: {previewEntry.publicationDate || 'TBA'}</div>
              <div className="clay-recess rounded-xl p-2">ISBN: {previewEntry.isbn || 'Unavailable'}</div>
              <div className="clay-recess rounded-xl p-2">Pages: {previewEntry.pageCount || 'Unavailable'}</div>
            </div>

            <p className="leading-relaxed text-[var(--text-body)]">
              {previewEntry.description || 'Verified series volume ready to add to your TBR list.'}
            </p>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPreviewEntry(null)}
                className="clay-press flex-1 py-2.5 rounded-2xl font-semibold inline-flex items-center justify-center gap-1"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Close</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  const target = previewEntry;
                  setPreviewEntry(null);
                  await onBulkAddSeriesBooks({
                    series,
                    entries: [target],
                    shelfAction: 'none',
                    runR02Pipeline: true,
                  });
                }}
                className="clay-walnut-press flex-1 py-2.5 rounded-2xl font-semibold"
              >
                Add to TBR (No Auto-Download)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
