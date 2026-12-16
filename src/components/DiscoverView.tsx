import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  BellOff,
  BookOpen,
  Camera,
  CheckCircle2,
  Compass,
  History,
  Layers,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Volume2,
} from 'lucide-react';
import type {
  BookRecord,
  DiscoveredBookResult,
  DiscoveryHistoryEntry,
  DiscoveryIntentAction,
  FollowedItem,
  SeriesDetailRecord,
} from '../types.ts';
import { findMatchingLibraryBook } from '../utils/libraryHelpers.ts';

export type DiscoverTab = 'search' | 'forYou' | 'upcoming' | 'history';

interface DiscoverViewProps {
  books: BookRecord[];
  followed: FollowedItem[];
  discoveryHistory: DiscoveryHistoryEntry[];
  recommendations: DiscoveredBookResult[];
  preferenceSummary: string;
  recsLoading: boolean;
  initialTab?: DiscoverTab;
  initialQuery?: string;
  onBack: () => void;
  onSearch: (query: string, mode: string) => Promise<{
    results: DiscoveredBookResult[];
    intentAction: DiscoveryIntentAction;
    groundingNote: string | null;
    sources: string[];
  }>;
  onRecognizeCover: (imageBase64: string, mimeType: string) => Promise<{
    detectedTitle: string | null;
    detectedAuthor: string | null;
    detectedEdition: string | null;
    confidence: string;
    results: DiscoveredBookResult[];
  }>;
  onAddDiscoveredBook: (item: DiscoveredBookResult, status?: 'tbr' | 'reading') => void;
  onOpenBookDetails: (bookId: string) => void;
  onOpenSeriesDetails: (series: SeriesDetailRecord | { seriesName: string; bookTitle?: string; author?: string }) => void;
  onRefreshRecommendations: () => void;
  onToggleFollow: (item: { kind: 'series' | 'author'; name: string; author?: string }) => void;
  onToggleNotify: (followId: string) => void;
  onRefreshUpcoming: () => Promise<void>;
  onExecuteIntentAction: (action: DiscoveryIntentAction, results: DiscoveredBookResult[]) => void;
}

const SEARCH_MODES = [
  'Natural Language',
  'Title & Author',
  'ISBN',
  'Series Name',
  'Genre & Tropes',
  'Character Names',
  'Similar Books',
];

const QUICK_PROMPTS = [
  'Find all books in the Twisted series',
  'Find books similar to Fourth Wing',
  'Find interconnected romance series',
  'Find the next book I should read',
  'Add all missing books from this series to my TBR',
  'Create a bookshelf containing this entire series',
];

export const DiscoverView: React.FC<DiscoverViewProps> = ({
  books,
  followed,
  discoveryHistory,
  recommendations,
  preferenceSummary,
  recsLoading,
  initialTab = 'search',
  initialQuery = '',
  onBack,
  onSearch,
  onRecognizeCover,
  onAddDiscoveredBook,
  onOpenBookDetails,
  onOpenSeriesDetails,
  onRefreshRecommendations,
  onToggleFollow,
  onToggleNotify,
  onRefreshUpcoming,
  onExecuteIntentAction,
}) => {
  const [activeTab, setActiveTab] = useState<DiscoverTab>(initialTab);
  const [query, setQuery] = useState(initialQuery);
  const [mode, setMode] = useState<string>('Natural Language');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<DiscoveredBookResult[]>([]);
  const [intentAction, setIntentAction] = useState<DiscoveryIntentAction | null>(null);
  const [groundingNote, setGroundingNote] = useState<string | null>(null);
  const [sources, setSources] = useState<string[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Cover scan state
  const [scanningCover, setScanningCover] = useState(false);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [coverDetection, setCoverDetection] = useState<{
    title: string | null;
    author: string | null;
    edition: string | null;
    confidence: string;
  } | null>(null);

  // Preview modal
  const [previewItem, setPreviewItem] = useState<DiscoveredBookResult | null>(null);

  // Follow & upcoming controls
  const [followInput, setFollowInput] = useState('');
  const [followKind, setFollowKind] = useState<'series' | 'author'>('series');
  const [refreshingUpcoming, setRefreshingUpcoming] = useState(false);

  const coverInputRef = useRef<HTMLInputElement | null>(null);

  const runQuery = async (qText: string, mText = mode) => {
    const clean = qText.trim();
    if (!clean) return;
    setSearching(true);
    setErrorMsg(null);
    try {
      const res = await onSearch(clean, mText);
      setResults(res.results);
      setIntentAction(res.intentAction);
      setGroundingNote(res.groundingNote);
      setSources(res.sources);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Discovery search failed.');
    } finally {
      setSearching(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runQuery(query, mode);
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setScanningCover(true);
    setErrorMsg(null);
    try {
      const reader = new FileReader();
      reader.onload = async () => {
        const dataUrl = String(reader.result || '');
        setCoverPreview(dataUrl);
        try {
          const out = await onRecognizeCover(dataUrl, file.type || 'image/jpeg');
          setCoverDetection({
            title: out.detectedTitle,
            author: out.detectedAuthor,
            edition: out.detectedEdition,
            confidence: out.confidence,
          });
          if (out.results.length) {
            setResults(out.results);
            setSources(['Cover Vision AI', 'Open Library', 'Google Books']);
            setIntentAction({
              type: 'none',
              summary: `Matched ${out.results.length} verified edition(s) from cover scan.`,
            });
          }
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : 'Cover recognition failed.');
        } finally {
          setScanningCover(false);
        }
      };
      reader.readAsDataURL(file);
    } catch {
      setScanningCover(false);
    }
    e.target.value = '';
  };

  const renderBookCard = (item: DiscoveredBookResult) => {
    const existing = findMatchingLibraryBook(books, {
      title: item.title,
      author: item.author,
      isbn: item.isbn,
    });

    return (
      <div key={item.id} className="clay-surface p-4 flex flex-col justify-between gap-3">
        <div className="flex gap-3.5">
          <div
            onClick={() => setPreviewItem(item)}
            className="book-25d relative w-20 h-28 shrink-0 flex flex-col justify-end p-2 text-[#FBF8F3] cursor-pointer"
            style={{ background: item.spineColor }}
          >
            {item.coverUrl ? (
              <img
                src={item.coverUrl}
                alt={item.title}
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover"
              />
            ) : (
              <span className="font-editorial font-bold text-[10px] leading-tight line-clamp-4">{item.title}</span>
            )}
          </div>

          <div className="flex-1 min-w-0 space-y-1.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3
                  onClick={() => setPreviewItem(item)}
                  className="font-editorial font-bold text-base text-[var(--text-heading)] leading-snug cursor-pointer hover:underline"
                >
                  {item.title}
                </h3>
                <p className="text-xs text-[var(--text-muted)] truncate">{item.author}</p>
              </div>
              <span
                className={`font-mono-stat text-[9px] uppercase px-2 py-0.5 rounded-full shrink-0 ${
                  item.verificationStatus === 'verified'
                    ? 'bg-[#384F3E] text-[#FBF8F3]'
                    : 'clay-recess text-[var(--text-muted)]'
                }`}
              >
                {item.verificationStatus}
              </span>
            </div>

            {item.seriesName && (
              <button
                type="button"
                onClick={() =>
                  onOpenSeriesDetails({
                    seriesName: item.seriesName!,
                    bookTitle: item.title,
                    author: item.author,
                  })
                }
                className="clay-honey px-2.5 py-1 rounded-xl text-[11px] font-semibold text-[var(--accent-walnut)] inline-flex items-center gap-1"
              >
                <Layers className="w-3 h-3" />
                <span>
                  {item.seriesName}
                  {item.seriesPosition ? ` · Book ${item.seriesPosition}` : ''}
                </span>
              </button>
            )}

            <div className="flex flex-wrap gap-1.5 text-[10px]">
              <span className="clay-sand px-2 py-0.5 rounded-lg font-medium">{item.genre}</span>
              {item.audiobookAvailable && (
                <span className="clay-lavender px-2 py-0.5 rounded-lg font-medium inline-flex items-center gap-1">
                  <Volume2 className="w-3 h-3" /> Audio
                </span>
              )}
              {item.tropes.slice(0, 3).map((t) => (
                <span key={t} className="clay-recess px-2 py-0.5 rounded-lg text-[var(--text-muted)]">
                  {t}
                </span>
              ))}
            </div>

            <div className="font-mono-stat text-[10px] text-[var(--text-muted)] flex flex-wrap gap-x-3 gap-y-0.5">
              <span>ISBN: {item.isbn || 'Unavailable'}</span>
              <span>Pages: {item.pageCount || 'Unavailable'}</span>
              <span>Pub: {item.publicationDate || 'Unavailable'}</span>
              {item.publisher && <span>{item.publisher}</span>}
            </div>

            {item.recommendationReason && (
              <p className="text-[11px] italic text-[var(--accent-walnut)] leading-snug pt-0.5">
                &ldquo;{item.recommendationReason}&rdquo;
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--warm-border)]">
          <div className="text-[10px] text-[var(--text-muted)] truncate">
            Sources: {item.catalogueSources.join(', ') || 'Catalogue'}
          </div>
          <div className="flex items-center gap-2">
            {item.seriesName && (
              <button
                type="button"
                onClick={() =>
                  onOpenSeriesDetails({
                    seriesName: item.seriesName!,
                    bookTitle: item.title,
                    author: item.author,
                  })
                }
                className="clay-press px-3 py-1.5 rounded-xl text-[11px] font-semibold"
              >
                View Series
              </button>
            )}
            <button
              type="button"
              onClick={() => setPreviewItem(item)}
              className="clay-press px-3 py-1.5 rounded-xl text-[11px] font-semibold"
            >
              Preview
            </button>
            {existing ? (
              <button
                type="button"
                onClick={() => onOpenBookDetails(existing.id)}
                className="clay-sage px-3 py-1.5 rounded-xl text-[11px] font-semibold text-[#241812] inline-flex items-center gap-1"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>In Library · {existing.status.toUpperCase()}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onAddDiscoveredBook(item, 'tbr')}
                className="clay-walnut-press px-3 py-1.5 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add to TBR</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <div className="clay-surface p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="clay-press w-10 h-10 rounded-2xl flex items-center justify-center shrink-0"
            aria-label="Back"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="font-editorial text-xl sm:text-2xl font-bold text-[var(--text-heading)] flex items-center gap-2">
              <Compass className="w-5 h-5 text-[var(--accent-walnut)]" />
              <span>Booklynn Discover</span>
            </h1>
            <p className="text-xs text-[var(--text-muted)]">
              Verified catalogue search, cover recognition, series discovery &amp; AI guidance
            </p>
          </div>
        </div>

        <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'search', label: 'Search & NL', icon: Search },
              { id: 'forYou', label: 'For You (AI)', icon: Sparkles },
              { id: 'upcoming', label: 'Upcoming & Followed', icon: Bell },
              { id: 'history', label: 'History', icon: History },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`px-3.5 py-2 rounded-full text-xs flex items-center gap-1.5 shrink-0 ${
                  activeTab === t.id ? 'clay-walnut-press font-semibold' : 'clay-press font-medium'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: SEARCH & NATURAL LANGUAGE + COVER RECOGNITION */}
      {activeTab === 'search' && (
        <div className="space-y-4">
          <form onSubmit={handleSubmit} className="clay-surface p-4 sm:p-5 space-y-3.5">
            <div className="flex flex-wrap gap-1.5">
              {SEARCH_MODES.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={`px-3 py-1.5 rounded-full text-[11px] transition ${
                    mode === m ? 'clay-walnut-press font-semibold' : 'clay-recess font-medium text-[var(--text-muted)]'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="clay-recess flex-1 rounded-2xl px-4 py-2.5 flex items-center gap-2.5">
                <Search className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Title, author, ISBN, tropes, character names, or natural request..."
                  className="bg-transparent w-full text-sm outline-none text-[var(--text-heading)]"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={searching || !query.trim()}
                  className="clay-walnut-press px-5 py-2.5 rounded-2xl text-xs font-semibold min-h-[44px] flex-1 sm:flex-none"
                >
                  {searching ? 'Searching...' : 'Discover'}
                </button>
                <button
                  type="button"
                  onClick={() => coverInputRef.current?.click()}
                  disabled={scanningCover}
                  className="clay-press px-3.5 py-2.5 rounded-2xl text-xs font-semibold flex items-center gap-1.5 min-h-[44px]"
                  title="Identify a book from its cover photo"
                >
                  <Camera className="w-4 h-4 text-[var(--accent-walnut)]" />
                  <span className="hidden sm:inline">{scanningCover ? 'Scanning...' : 'Scan Cover'}</span>
                </button>
                <input
                  ref={coverInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleCoverUpload}
                  className="hidden"
                />
              </div>
            </div>

            {/* Natural-Language Quick Prompts */}
            <div className="flex flex-wrap gap-1.5 pt-1">
              {QUICK_PROMPTS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    setQuery(p);
                    setMode('Natural Language');
                    void runQuery(p, 'Natural Language');
                  }}
                  className="clay-sand px-3 py-1.5 rounded-xl text-[11px] font-medium text-[var(--text-body)] hover:brightness-95 transition text-left"
                >
                  &ldquo;{p}&rdquo;
                </button>
              ))}
            </div>
          </form>

          {errorMsg && (
            <div className="clay-rose p-3.5 rounded-2xl text-xs font-medium text-[#6B2D25]">
              {errorMsg}
            </div>
          )}

          {/* Cover Scan Recognition Banner */}
          {(coverPreview || scanningCover) && (
            <div className="clay-surface clay-lavender p-4 flex items-center gap-4">
              {coverPreview && (
                <img
                  src={coverPreview}
                  alt="Scanned cover"
                  className="w-16 h-22 object-cover rounded-xl shadow shrink-0"
                />
              )}
              <div className="space-y-1 text-xs">
                <p className="font-editorial font-bold text-sm text-[var(--text-heading)]">
                  {scanningCover
                    ? 'Analyzing uploaded book cover...'
                    : `Cover Recognition: ${coverDetection?.title || 'Could not isolate title'}`}
                </p>
                {coverDetection && (
                  <p className="text-[var(--text-muted)]">
                    Author: {coverDetection.author || 'Unknown'} · Confidence: {coverDetection.confidence.toUpperCase()}
                    {coverDetection.edition ? ` · ${coverDetection.edition}` : ''}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Actionable AI Intent Banner */}
          {intentAction && intentAction.type !== 'none' && (
            <div className="clay-surface clay-honey p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="font-mono-stat text-[10px] uppercase tracking-wider text-[var(--accent-walnut)] font-bold">
                  AI Discovery Action Detected
                </p>
                <p className="text-xs font-semibold text-[var(--text-heading)]">{intentAction.summary}</p>
              </div>
              <button
                type="button"
                onClick={() => onExecuteIntentAction(intentAction, results)}
                className="clay-walnut-press px-4 py-2 rounded-xl text-xs font-semibold shrink-0"
              >
                {intentAction.type === 'create_series_shelf'
                  ? 'Open Series & Create Shelf'
                  : intentAction.type === 'add_missing_tbr'
                    ? 'Review Missing Series Books'
                    : intentAction.type === 'series_lookup'
                      ? 'Open Complete Series'
                      : 'Run Action'}
              </button>
            </div>
          )}

          {groundingNote && (
            <div className="clay-recess rounded-2xl px-4 py-2.5 text-[11px] text-[var(--text-muted)] flex flex-wrap items-center justify-between gap-2">
              <span className="line-clamp-2">{groundingNote}</span>
              {sources.length > 0 && (
                <span className="font-mono-stat text-[10px] shrink-0">
                  Verified via: {sources.slice(0, 3).join(' · ')}
                </span>
              )}
            </div>
          )}

          {results.length > 0 ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">{results.map(renderBookCard)}</div>
          ) : (
            !searching && (
              <div className="clay-surface p-8 text-center space-y-2">
                <BookOpen className="w-8 h-8 mx-auto text-[var(--accent-walnut)] opacity-75" />
                <p className="font-editorial text-lg font-semibold text-[var(--text-heading)]">
                  Explore Genuine Books &amp; Series
                </p>
                <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto">
                  Search by title, author, ISBN, tropes, character names, natural language, or upload a cover photo.
                  Booklynn verifies metadata against live catalogues and never fabricates missing fields.
                </p>
              </div>
            )
          )}
        </div>
      )}

      {/* TAB 2: PERSONALIZED AI RECOMMENDATIONS */}
      {activeTab === 'forYou' && (
        <div className="space-y-4">
          <div className="clay-surface clay-sand p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <h2 className="font-editorial text-lg font-bold text-[var(--text-heading)]">
                Curated From Your Reading Life
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                {preferenceSummary || 'Matches your favourite authors, completed ratings, tropes, and unfinished series.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onRefreshRecommendations}
              disabled={recsLoading}
              className="clay-walnut-press px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${recsLoading ? 'animate-spin' : ''}`} />
              <span>{recsLoading ? 'Analyzing...' : 'Refresh Recommendations'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {recommendations.map(renderBookCard)}
          </div>
        </div>
      )}

      {/* TAB 3: UPCOMING RELEASES & FOLLOWED AUTHORS / SERIES */}
      {activeTab === 'upcoming' && (
        <div className="space-y-4">
          <div className="clay-surface p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-editorial text-lg font-bold text-[var(--text-heading)]">
                  Followed Series &amp; Authors
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Track confirmed upcoming releases and add pre-release books to your TBR without downloading files.
                </p>
              </div>
              <button
                type="button"
                disabled={refreshingUpcoming}
                onClick={async () => {
                  setRefreshingUpcoming(true);
                  try {
                    await onRefreshUpcoming();
                  } finally {
                    setRefreshingUpcoming(false);
                  }
                }}
                className="clay-walnut-press px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshingUpcoming ? 'animate-spin' : ''}`} />
                <span>{refreshingUpcoming ? 'Refreshing...' : 'Refresh Catalogue'}</span>
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!followInput.trim()) return;
                onToggleFollow({ kind: followKind, name: followInput.trim() });
                setFollowInput('');
              }}
              className="flex flex-wrap gap-2"
            >
              <select
                value={followKind}
                onChange={(e) => setFollowKind(e.target.value as 'series' | 'author')}
                className="clay-press rounded-xl px-3 py-2 text-xs font-semibold outline-none"
              >
                <option value="series">Series</option>
                <option value="author">Author</option>
              </select>
              <input
                type="text"
                value={followInput}
                onChange={(e) => setFollowInput(e.target.value)}
                placeholder={`Follow a ${followKind} (e.g. The Empyrean or Ana Huang)`}
                className="clay-recess flex-1 min-w-[200px] rounded-xl px-3.5 py-2 text-xs outline-none"
              />
              <button type="submit" className="clay-press px-4 py-2 rounded-xl text-xs font-semibold">
                Follow
              </button>
            </form>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {followed.map((f) => {
              const release = f.nextConfirmedRelease;
              const releaseInLib = release
                ? findMatchingLibraryBook(books, { title: release.title, author: f.author || f.name })
                : undefined;

              return (
                <div key={f.id} className="clay-surface p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono-stat text-[10px] uppercase text-[var(--accent-walnut)] font-bold">
                        {f.kind}
                      </span>
                      <h3 className="font-editorial font-bold text-base text-[var(--text-heading)]">{f.name}</h3>
                      {f.author && <p className="text-xs text-[var(--text-muted)]">by {f.author}</p>}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onToggleNotify(f.id)}
                        className={`clay-press w-8 h-8 rounded-xl flex items-center justify-center ${
                          f.notifyOnRelease ? 'text-[var(--accent-walnut)]' : 'text-[var(--text-muted)]'
                        }`}
                        title={f.notifyOnRelease ? 'Release notifications on' : 'Notifications muted'}
                      >
                        {f.notifyOnRelease ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleFollow({ kind: f.kind, name: f.name, author: f.author })}
                        className="clay-press px-2.5 py-1.5 rounded-xl text-[11px] text-[var(--accent-oxblood)]"
                      >
                        Unfollow
                      </button>
                    </div>
                  </div>

                  {release ? (
                    <div className="clay-sand rounded-2xl p-3 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-mono-stat text-[10px] uppercase text-[var(--accent-forest)] font-semibold">
                          {release.status} · {release.releaseDate || 'Date TBA'}
                        </p>
                        <p className="font-editorial font-semibold text-sm text-[var(--text-heading)] truncate">
                          {release.title}
                        </p>
                      </div>
                      {releaseInLib ? (
                        <button
                          type="button"
                          onClick={() => onOpenBookDetails(releaseInLib.id)}
                          className="clay-sage px-2.5 py-1.5 rounded-xl text-[10px] font-semibold shrink-0"
                        >
                          In TBR
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            onAddDiscoveredBook(
                              {
                                id: `up_${Date.now()}`,
                                title: release.title,
                                author: f.author || f.name,
                                description: `${release.status} release in ${f.name}.`,
                                isbn: null,
                                publicationDate: release.releaseDate,
                                publisher: null,
                                edition: null,
                                language: 'EN',
                                genre: 'Fiction',
                                tropes: ['Upcoming Release'],
                                pageCount: null,
                                coverUrl: null,
                                backCoverSummary: null,
                                spineColor: '#7A4E2E',
                                accentColor: '#C29B47',
                                seriesName: f.kind === 'series' ? f.name : null,
                                seriesPosition: null,
                                relatedBooks: [],
                                audiobookAvailable: false,
                                catalogueSources: ['Followed Release Tracker'],
                                verificationStatus: 'partial',
                              },
                              'tbr'
                            )
                          }
                          className="clay-walnut-press px-2.5 py-1.5 rounded-xl text-[10px] font-semibold shrink-0"
                        >
                          + Add to TBR
                        </button>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-[var(--text-muted)]">
                      No upcoming release queued yet. Refresh catalogue to check.
                    </p>
                  )}

                  {f.kind === 'series' && (
                    <button
                      type="button"
                      onClick={() => onOpenSeriesDetails({ seriesName: f.name, author: f.author })}
                      className="clay-press w-full py-2 rounded-xl text-xs font-semibold"
                    >
                      Open Series Details
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 4: DISCOVERY HISTORY */}
      {activeTab === 'history' && (
        <div className="clay-surface p-4 sm:p-5 space-y-3">
          <h2 className="font-editorial text-lg font-bold text-[var(--text-heading)]">Discovery History</h2>
          {discoveryHistory.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">Your discovery searches will appear here across devices.</p>
          ) : (
            <div className="space-y-2">
              {discoveryHistory.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => {
                    setActiveTab('search');
                    setQuery(h.query);
                    setMode(h.mode);
                    void runQuery(h.query, h.mode);
                  }}
                  className="clay-recess w-full rounded-2xl px-4 py-3 flex items-center justify-between gap-3 text-left hover:brightness-95 transition"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-xs text-[var(--text-heading)] truncate">{h.query}</p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {h.mode} · {h.resultCount} matches {h.topTitle ? `· Top: ${h.topTitle}` : ''}
                    </p>
                  </div>
                  <span className="font-mono-stat text-[10px] text-[var(--text-muted)] shrink-0">
                    {new Date(h.timestamp).toLocaleDateString()}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* DISCOVERY PREVIEW MODAL */}
      {previewItem && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="clay-surface w-full max-w-[540px] max-h-[88vh] overflow-y-auto p-5 sm:p-6 space-y-4 text-xs">
            <div className="flex items-start justify-between gap-3">
              <div className="flex gap-3.5">
                <div
                  className="book-25d relative w-20 h-28 shrink-0 flex items-end p-2 text-[#FBF8F3]"
                  style={{ background: previewItem.spineColor }}
                >
                  {previewItem.coverUrl && (
                    <img
                      src={previewItem.coverUrl}
                      alt={previewItem.title}
                      referrerPolicy="no-referrer"
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                  )}
                </div>
                <div className="space-y-1">
                  <h3 className="font-editorial text-xl font-bold text-[var(--text-heading)]">{previewItem.title}</h3>
                  <p className="text-sm text-[var(--text-muted)]">{previewItem.author}</p>
                  {previewItem.seriesName && (
                    <p className="text-xs font-semibold text-[var(--accent-walnut)]">
                      {previewItem.seriesName}
                      {previewItem.seriesPosition ? ` · Book ${previewItem.seriesPosition}` : ''}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="clay-press w-8 h-8 rounded-xl font-bold shrink-0"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 font-mono-stat text-[10px]">
              <div className="clay-recess rounded-xl p-2">ISBN: {previewItem.isbn || 'Unavailable'}</div>
              <div className="clay-recess rounded-xl p-2">Pages: {previewItem.pageCount || 'Unavailable'}</div>
              <div className="clay-recess rounded-xl p-2">Language: {previewItem.language || 'EN'}</div>
              <div className="clay-recess rounded-xl p-2">Publisher: {previewItem.publisher || 'Unavailable'}</div>
              <div className="clay-recess rounded-xl p-2">Published: {previewItem.publicationDate || 'Unavailable'}</div>
              <div className="clay-recess rounded-xl p-2">
                Audiobook: {previewItem.audiobookAvailable ? 'Available' : 'Unconfirmed'}
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="font-semibold text-[var(--text-heading)]">Synopsis &amp; Back Cover</p>
              <p className="leading-relaxed text-[var(--text-body)]">
                {previewItem.description ||
                  previewItem.backCoverSummary ||
                  'No verified synopsis was provided by the catalogue source.'}
              </p>
            </div>

            {previewItem.relatedBooks.length > 0 && (
              <div className="space-y-1">
                <p className="font-semibold text-[var(--text-heading)]">Related Books</p>
                <div className="flex flex-wrap gap-1.5">
                  {previewItem.relatedBooks.map((rb) => (
                    <span key={rb} className="clay-sand px-2.5 py-1 rounded-xl">
                      {rb}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-2">
              {previewItem.seriesName && (
                <button
                  type="button"
                  onClick={() => {
                    setPreviewItem(null);
                    onOpenSeriesDetails({
                      seriesName: previewItem.seriesName!,
                      bookTitle: previewItem.title,
                      author: previewItem.author,
                    });
                  }}
                  className="clay-press flex-1 py-2.5 rounded-2xl font-semibold"
                >
                  Open Complete Series
                </button>
              )}
              {(() => {
                const match = findMatchingLibraryBook(books, previewItem);
                if (match) {
                  return (
                    <button
                      type="button"
                      onClick={() => {
                        setPreviewItem(null);
                        onOpenBookDetails(match.id);
                      }}
                      className="clay-sage flex-1 py-2.5 rounded-2xl font-semibold"
                    >
                      Open in Library
                    </button>
                  );
                }
                return (
                  <button
                    type="button"
                    onClick={() => {
                      onAddDiscoveredBook(previewItem, 'tbr');
                      setPreviewItem(null);
                    }}
                    className="clay-walnut-press flex-1 py-2.5 rounded-2xl font-semibold"
                  >
                    Add to TBR (No Auto-Download)
                  </button>
                );
              })()}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
