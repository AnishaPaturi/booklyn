import React, { useMemo, useState } from 'react';
import { Compass, FolderOpen, Plus, Search, Trash2, Sparkles, BookPlus, Layers } from 'lucide-react';
import type { BookFormat, BookRecord, BookStatus, SeriesDetailRecord } from '../types.ts';

interface LibraryViewProps {
  books: BookRecord[];
  cachedSeries: SeriesDetailRecord[];
  onOpenBookDetails: (bookId: string) => void;
  onToggleFavourite: (bookId: string) => void;
  onTrashBook: (bookId: string) => void;
  onAddManualBook: (book: Omit<BookRecord, 'id' | 'deletedAt'>) => Promise<void>;
  onImportFiles: (files: File[]) => Promise<void>;
  onOpenTrash: () => void;
  onOpenDiscover: (initialTab?: 'search' | 'forYou' | 'upcoming', presetQuery?: string) => void;
  onOpenSeriesDetails: (series: SeriesDetailRecord | { seriesName: string; bookTitle?: string; author?: string }) => void;
}

type LibTab = 'all' | 'reading' | 'tbr' | 'completed' | 'reread' | 'authors' | 'series';

const COVER_PALETTE = ['#7A4E2E', '#6B2D25', '#384F3E', '#C29B47', '#3F5765', '#5C4766'];

export const LibraryView: React.FC<LibraryViewProps> = ({
  books,
  cachedSeries,
  onOpenBookDetails,
  onToggleFavourite,
  onTrashBook,
  onAddManualBook,
  onImportFiles,
  onOpenTrash,
  onOpenDiscover,
  onOpenSeriesDetails,
}) => {
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [tab, setTab] = useState<LibTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'recent' | 'title' | 'author' | 'rating' | 'series'>('recent');
  const [formatFilter, setFormatFilter] = useState<string>('all');
  const [showManualModal, setShowManualModal] = useState(false);

  // Manual book form state
  const [mTitle, setMTitle] = useState('');
  const [mAuthor, setMAuthor] = useState('');
  const [mIsbn, setMIsbn] = useState('');
  const [mGenre, setMGenre] = useState('Literary Fiction');
  const [mStatus, setMStatus] = useState<BookStatus>('tbr');
  const [mPages, setMPages] = useState(340);
  const [mSeries, setMSeries] = useState('');
  const [mNotes, setMNotes] = useState('');
  const [mColor, setMColor] = useState(COVER_PALETTE[0]);
  const [addingManual, setAddingManual] = useState(false);

  const activeBooks = useMemo(() => books.filter((b) => !b.deletedAt), [books]);
  const trashedCount = useMemo(() => books.filter((b) => Boolean(b.deletedAt)).length, [books]);

  const filteredBooks = useMemo(() => {
    let list = [...activeBooks];
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (b) =>
          b.title.toLowerCase().includes(q) ||
          b.author.toLowerCase().includes(q) ||
          (b.series && b.series.toLowerCase().includes(q)) ||
          (b.isbn && b.isbn.toLowerCase().includes(q))
      );
    }

    if (tab === 'reading') list = list.filter((b) => b.status === 'reading');
    if (tab === 'tbr') list = list.filter((b) => b.status === 'tbr');
    if (tab === 'completed') list = list.filter((b) => b.status === 'completed');
    if (tab === 'reread') list = list.filter((b) => b.reread);

    if (formatFilter !== 'all') {
      list = list.filter((b) => (b.formats || [b.format]).includes(formatFilter as BookFormat));
    }

    if (sortBy === 'title') list.sort((a, b) => a.title.localeCompare(b.title));
    if (sortBy === 'author') list.sort((a, b) => a.author.localeCompare(b.author));
    if (sortBy === 'rating') list.sort((a, b) => b.rating - a.rating);
    if (sortBy === 'series') list.sort((a, b) => (a.series || 'zzz').localeCompare(b.series || 'zzz'));

    return list;
  }, [activeBooks, searchQuery, tab, formatFilter, sortBy]);

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mTitle.trim() || !mAuthor.trim()) return;
    setAddingManual(true);
    try {
      await onAddManualBook({
        title: mTitle.trim(),
        author: mAuthor.trim(),
        isbn: mIsbn.trim() || null,
        series: mSeries.trim(),
        genre: mGenre,
        status: mStatus,
        format: 'EPUB',
        formats: ['EPUB'],
        pages: Number(mPages) || 320,
        currentPage: mStatus === 'completed' ? Number(mPages) || 320 : 0,
        rating: 0,
        favourite: false,
        reread: false,
        color: mColor,
        notes: mNotes.trim(),
      });
      setMTitle('');
      setMAuthor('');
      setMIsbn('');
      setMSeries('');
      setMNotes('');
      setShowManualModal(false);
    } finally {
      setAddingManual(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length) {
      await onImportFiles(files);
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-editorial text-2xl font-semibold text-[var(--text-heading)]">Library</h2>
          <p className="text-xs text-[var(--text-muted)]">
            {filteredBooks.length} volumes · Imported files stay in this browser
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenDiscover('search')}
            className="clay-walnut-press px-3.5 py-2.5 rounded-2xl text-xs font-semibold flex items-center gap-1.5 min-h-[42px]"
          >
            <Compass className="w-4 h-4" />
            <span>Discover</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode((m) => (m === 'grid' ? 'list' : 'grid'))}
            className="clay-press px-3.5 py-2.5 rounded-2xl text-xs font-semibold min-h-[42px]"
          >
            {viewMode === 'grid' ? 'List View' : 'Grid View'}
          </button>
        </div>
      </div>

      {/* Primary Acquisition Actions */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <button
          type="button"
          onClick={() => setShowManualModal(true)}
          className="clay-press py-2.5 px-3 rounded-2xl text-xs font-semibold flex items-center justify-center gap-1.5 min-h-[44px]"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Manually</span>
        </button>

        <label className="clay-press py-2.5 px-3 rounded-2xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer min-h-[44px]">
          <BookPlus className="w-3.5 h-3.5" />
          <span>Import Files</span>
          <input
            type="file"
            multiple
            accept=".pdf,.epub,.mp3,.m4a,.m4b,.txt,.doc,.docx"
            onChange={handleFileChange}
            className="hidden"
          />
        </label>

        <label className="clay-press py-2.5 px-3 rounded-2xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer min-h-[44px]">
          <FolderOpen className="w-3.5 h-3.5" />
          <span>Scan Folder</span>
          <input
            type="file"
            multiple
            ref={input => { input?.setAttribute('webkitdirectory', ''); }}
            onChange={handleFileChange}
            className="hidden"
          />
        </label>

        <button
          type="button"
          onClick={onOpenTrash}
          className="clay-press py-2.5 px-3 rounded-2xl text-xs font-semibold flex items-center justify-center gap-1.5 text-[var(--accent-oxblood)] min-h-[44px]"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Trash ({trashedCount})</span>
        </button>
      </div>

      {/* Search, Sort & Format Filter */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="clay-recess flex-1 min-w-[200px] rounded-2xl px-3.5 py-2.5 flex items-center gap-2">
          <Search className="w-4 h-4 text-[var(--text-muted)]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search title, author, ISBN, series..."
            className="bg-transparent w-full text-xs outline-none text-[var(--text-heading)]"
          />
        </div>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
          aria-label="Sort library"
          className="clay-press rounded-2xl px-3 py-2.5 text-xs font-medium outline-none min-h-[40px]"
        >
          <option value="recent">Recently Added</option>
          <option value="title">Title A–Z</option>
          <option value="author">Author</option>
          <option value="rating">Highest Rated</option>
          <option value="series">Series</option>
        </select>
        <select
          value={formatFilter}
          onChange={(e) => setFormatFilter(e.target.value)}
          aria-label="Filter format"
          className="clay-press rounded-2xl px-3 py-2.5 text-xs font-medium outline-none min-h-[40px]"
        >
          <option value="all">All Formats</option>
          <option value="EPUB">EPUB</option>
          <option value="PDF">PDF</option>
          <option value="M4B">M4B</option>
          <option value="M4A">M4A</option>
          <option value="MP3">MP3</option>
        </select>
      </div>

      {/* Category Tabs */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {(
          [
            { id: 'all', label: 'All Books' },
            { id: 'reading', label: 'Reading' },
            { id: 'tbr', label: 'TBR' },
            { id: 'completed', label: 'Completed' },
            { id: 'reread', label: 'Reread' },
            { id: 'authors', label: 'Authors' },
            { id: 'series', label: 'Series' },
          ] as Array<{ id: LibTab; label: string }>
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-2 rounded-full text-xs shrink-0 whitespace-nowrap ${
              tab === t.id ? 'clay-walnut-press font-semibold' : 'clay-press font-medium'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Series Grouping View */}
      {tab === 'series' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {Object.entries(
            filteredBooks.reduce<Record<string, BookRecord[]>>((acc, b) => {
              const key = b.series?.trim() || 'Standalone Volumes';
              acc[key] = acc[key] || [];
              acc[key].push(b);
              return acc;
            }, {})
          ).map(([sName, items]) => {
            const cached = cachedSeries.find((c) => c.name.toLowerCase() === sName.toLowerCase());
            return (
              <div key={sName} className="clay-surface p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-editorial font-bold text-base text-[var(--text-heading)]">{sName}</h3>
                    <p className="text-xs text-[var(--text-muted)]">
                      {items.length} {items.length === 1 ? 'volume' : 'volumes'} in library
                      {cached ? ` · ${cached.totalKnownBooks} total known` : ''}
                    </p>
                  </div>
                  {sName !== 'Standalone Volumes' && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenSeriesDetails(
                          cached || {
                            seriesName: sName,
                            bookTitle: items[0]?.title,
                            author: items[0]?.author,
                          }
                        )
                      }
                      className="clay-walnut-press px-3 py-1.5 rounded-xl text-[11px] font-semibold shrink-0 flex items-center gap-1"
                    >
                      <Layers className="w-3.5 h-3.5" />
                      <span>Series Details</span>
                    </button>
                  )}
                </div>
                <div className="text-xs text-[var(--text-body)] space-y-1">
                  {items.map((bk) => (
                    <button
                      key={bk.id}
                      type="button"
                      onClick={() => onOpenBookDetails(bk.id)}
                      className="clay-recess w-full px-3 py-2 rounded-xl flex items-center justify-between text-left"
                    >
                      <span className="font-medium truncate">
                        {bk.seriesPosition ? `#${bk.seriesPosition} · ` : ''}
                        {bk.title}
                      </span>
                      <span className="font-mono-stat text-[10px] uppercase text-[var(--text-muted)] ml-2">
                        {bk.status}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : tab === 'authors' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {Array.from(new Set(filteredBooks.map((b) => b.author))).map((author) => {
            const count = filteredBooks.filter((b) => b.author === author).length;
            return (
              <div key={author} className="clay-surface p-4 flex items-center justify-between gap-2">
                <div>
                  <p className="font-editorial font-semibold text-base text-[var(--text-heading)]">{author}</p>
                  <p className="font-mono-stat text-xs text-[var(--text-muted)]">{count} book(s) in library</p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenDiscover('search', `Books by ${author}`)}
                  className="clay-press px-3 py-1.5 rounded-xl text-xs font-semibold"
                >
                  Discover More
                </button>
              </div>
            );
          })}
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {filteredBooks.map((b) => {
            const fmtLabel = (b.formats && b.formats.length > 1 ? b.formats.join(' · ') : b.format) || 'EPUB';
            return (
              <div
                key={b.id}
                onClick={() => onOpenBookDetails(b.id)}
                className="clay-surface min-w-0 p-3 flex flex-col space-y-2.5 cursor-pointer hover:translate-y-[-1px] transition-transform"
              >
                <div
                  className="book-25d relative w-full overflow-hidden h-40 flex flex-col justify-between p-2.5 text-[#FBF8F3]"
                  style={{ background: b.color }}
                >
                  {b.coverUrl ? (
                    <img
                      src={b.coverUrl}
                      alt={b.title}
                      referrerPolicy="no-referrer"
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                  ) : null}
                  <span className="relative z-10 font-mono-stat text-[9px] uppercase bg-black/45 px-1.5 py-0.5 rounded self-start">
                    {fmtLabel}
                  </span>
                  {!b.coverUrl && (
                    <span className="relative z-10 font-editorial font-semibold text-xs leading-tight line-clamp-3">
                      {b.title}
                    </span>
                  )}
                </div>

                <div className="space-y-0.5 flex-1 min-w-0">
                  <p className="font-editorial font-semibold text-sm text-[var(--text-heading)] truncate">{b.title}</p>
                  <p className="text-[11px] text-[var(--text-muted)] truncate">{b.author}</p>
                  {b.series ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        const cached = cachedSeries.find((c) => c.name.toLowerCase() === b.series!.toLowerCase());
                        onOpenSeriesDetails(
                          cached || { seriesName: b.series!, bookTitle: b.title, author: b.author }
                        );
                      }}
                      className="text-[10px] font-medium text-[var(--accent-walnut)] hover:underline truncate block max-w-full text-left"
                    >
                      {b.series}
                      {b.seriesPosition ? ` #${b.seriesPosition}` : ''}
                    </button>
                  ) : (
                    <p className="font-mono-stat text-[10px] text-[var(--text-muted)] uppercase">{b.status}</p>
                  )}
                </div>

                <div className="flex items-center flex-wrap gap-1 justify-between pt-1 border-t border-[var(--warm-border)]">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleFavourite(b.id);
                    }}
                    className={`text-sm px-1.5 py-1 ${b.favourite ? 'text-[#6B2D25]' : 'text-[var(--text-muted)]'}`}
                    aria-label="Toggle favourite"
                  >
                    {b.favourite ? '♥' : '♡'}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onTrashBook(b.id);
                    }}
                    className="text-[11px] text-[var(--text-muted)] hover:text-[#6B2D25] px-1.5 py-1"
                  >
                    Trash
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredBooks.map((b) => (
            <div
              key={b.id}
              onClick={() => onOpenBookDetails(b.id)}
              className="clay-surface p-3.5 flex items-center justify-between gap-3 cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="book-25d relative w-10 h-14 shrink-0" style={{ background: b.color }}>
                  {b.coverUrl && (
                    <img
                      src={b.coverUrl}
                      alt={b.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="font-editorial font-semibold text-sm text-[var(--text-heading)] truncate">{b.title}</p>
                  <p className="text-[11px] text-[var(--text-muted)] truncate">
                    {b.author} · {(b.formats || [b.format]).join('/')} · {b.status.toUpperCase()}
                    {b.series ? ` · ${b.series} #${b.seriesPosition || '?'}` : ''}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleFavourite(b.id);
                  }}
                  className={`text-base px-2 ${b.favourite ? 'text-[#6B2D25]' : 'text-[var(--text-muted)]'}`}
                >
                  {b.favourite ? '♥' : '♡'}
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onTrashBook(b.id);
                  }}
                  className="clay-press px-2.5 py-1.5 rounded-xl text-[11px] text-[var(--accent-oxblood)]"
                >
                  Trash
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Manual Book Entry Modal (triggers automatic series recognition on save!) */}
      {showManualModal && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleManualSubmit}
            className="clay-surface w-full max-w-[460px] max-h-[90vh] overflow-y-auto p-5 space-y-3.5 text-xs"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-editorial text-xl font-bold text-[var(--text-heading)]">Add Book Manually</h3>
                <p className="text-[11px] text-[var(--text-muted)] flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-[var(--accent-brass)]" />
                  <span>Automatically checks series &amp; edition metadata on save</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowManualModal(false)}
                className="clay-press w-8 h-8 rounded-xl font-bold"
              >
                ✕
              </button>
            </div>

            <div>
              <label className="block font-semibold mb-1">Book Title *</label>
              <input
                required
                type="text"
                value={mTitle}
                onChange={(e) => setMTitle(e.target.value)}
                placeholder="e.g., Iron Flame or Twisted Love"
                className="clay-recess w-full rounded-xl px-3 py-2.5 outline-none"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Author *</label>
              <input
                required
                type="text"
                value={mAuthor}
                onChange={(e) => setMAuthor(e.target.value)}
                placeholder="e.g., Rebecca Yarros or Ana Huang"
                className="clay-recess w-full rounded-xl px-3 py-2.5 outline-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-semibold mb-1">ISBN (Optional)</label>
                <input
                  type="text"
                  value={mIsbn}
                  onChange={(e) => setMIsbn(e.target.value)}
                  placeholder="978..."
                  className="clay-recess w-full rounded-xl px-3 py-2.5 outline-none"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Genre</label>
                <select
                  value={mGenre}
                  onChange={(e) => setMGenre(e.target.value)}
                  className="clay-recess w-full rounded-xl px-3 py-2.5 outline-none"
                >
                  <option>Literary Fiction</option>
                  <option>Dark Academia</option>
                  <option>Fantasy</option>
                  <option>Romantasy</option>
                  <option>Romance</option>
                  <option>Mystery &amp; Thriller</option>
                  <option>Classics</option>
                  <option>Non-Fiction</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-semibold mb-1">Status</label>
                <select
                  value={mStatus}
                  onChange={(e) => setMStatus(e.target.value as BookStatus)}
                  className="clay-recess w-full rounded-xl px-3 py-2.5 outline-none"
                >
                  <option value="tbr">TBR</option>
                  <option value="reading">Currently Reading</option>
                  <option value="completed">Completed</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Pages</label>
                <input
                  type="number"
                  min={1}
                  value={mPages}
                  onChange={(e) => setMPages(Number(e.target.value))}
                  className="clay-recess w-full rounded-xl px-3 py-2.5 font-mono-stat outline-none"
                />
              </div>
            </div>
            <div>
              <label className="block font-semibold mb-1">Series (Leave blank for AI auto-recognition)</label>
              <input
                type="text"
                value={mSeries}
                onChange={(e) => setMSeries(e.target.value)}
                placeholder="Auto-detected if part of a series"
                className="clay-recess w-full rounded-xl px-3 py-2.5 outline-none"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1.5">Fallback Cover Palette</label>
              <div className="flex gap-2">
                {COVER_PALETTE.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setMColor(c)}
                    style={{ background: c }}
                    className={`w-7 h-7 rounded-full border-2 ${
                      mColor === c ? 'border-[var(--text-heading)] scale-110' : 'border-transparent'
                    }`}
                  />
                ))}
              </div>
            </div>
            <div>
              <label className="block font-semibold mb-1">Notes</label>
              <textarea
                rows={2}
                value={mNotes}
                onChange={(e) => setMNotes(e.target.value)}
                className="clay-recess w-full rounded-xl px-3 py-2 outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={addingManual}
              className="clay-walnut-press w-full py-3 rounded-2xl font-semibold"
            >
              {addingManual ? 'Adding & Checking Series...' : 'Add to Library'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
