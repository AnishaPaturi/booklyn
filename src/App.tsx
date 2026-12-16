import { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, Compass, Headphones, Home, Library, Menu, User, X } from 'lucide-react';
import type {
  BookFormat,
  BookRecord,
  Bookshelf,
  DiscoveredBookResult,
  DiscoveryIntentAction,
  ReadingAccountState,
  SeriesBookEntry,
  SeriesDetailRecord,
} from './types.ts';
import {
  acquireR02SpineApi,
  discoverSeriesApi,
  fetchRecommendationsApi,
  fetchSyncedState,
  pushSyncedState,
  recognizeCoverApi,
  refreshUpcomingReleasesApi,
  searchDiscoverApi,
} from './services/api.ts';
import { createBookFromDiscovered, findMatchingLibraryBook } from './utils/libraryHelpers.ts';
import { HomeView } from './components/HomeView.tsx';
import { LibraryView } from './components/LibraryView.tsx';
import { DiscoverView, type DiscoverTab } from './components/DiscoverView.tsx';
import { BookDetailsView } from './components/BookDetailsView.tsx';
import { SeriesDetailsView } from './components/SeriesDetailsView.tsx';
import { Bookshelf3DView } from './components/Bookshelf3DView.tsx';
import { AudioView, FavouritesView, ProfileView, TrashView } from './components/AudioAndProfileViews.tsx';

type BottomTab = 'home' | 'library' | 'shelves' | 'audio' | 'profile';
type ScreenMode =
  | { kind: 'tab'; tab: BottomTab }
  | { kind: 'discover'; initialTab: DiscoverTab; presetQuery?: string }
  | { kind: 'bookDetails'; bookId: string }
  | { kind: 'seriesDetails'; series: SeriesDetailRecord }
  | { kind: 'favourites' }
  | { kind: 'trash' };

export default function App() {
  const [accountId, setAccountId] = useState<string>(() => {
    return localStorage.getItem('booklynn_account_id') || 'anisha@booklynn.app';
  });
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    return localStorage.getItem('booklynn_dark_mode') === 'true';
  });

  const [accountState, setAccountState] = useState<ReadingAccountState | null>(null);
  const [cachedSeries, setCachedSeries] = useState<SeriesDetailRecord[]>([]);
  const [activeTab, setActiveTab] = useState<BottomTab>('home');
  const [screen, setScreen] = useState<ScreenMode>({ kind: 'tab', tab: 'home' });
  const [activeShelfId, setActiveShelfId] = useState<string>('sh_1');
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Audio playback tracker
  const [activeAudioId, setActiveAudioId] = useState<string | null>(null);

  // AI Recommendations
  const [recommendations, setRecommendations] = useState<DiscoveredBookResult[]>([]);
  const [preferenceSummary, setPreferenceSummary] = useState('');
  const [recsLoading, setRecsLoading] = useState(false);

  // Loading & toast feedback
  const [seriesLoading, setSeriesLoading] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const syncTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((curr) => (curr === msg ? null : curr));
    }, 3600);
  }, []);

  // Apply Dark Mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark-theme');
    else root.classList.remove('dark-theme');
    localStorage.setItem('booklynn_dark_mode', String(darkMode));
  }, [darkMode]);

  // Initial state load & account switch sync
  useEffect(() => {
    let cancelled = false;
    localStorage.setItem('booklynn_account_id', accountId);
    fetchSyncedState(accountId)
      .then(({ state, seriesCatalog }) => {
        if (cancelled) return;
        setAccountState(state);
        setCachedSeries(seriesCatalog);
        if (state.shelves[0]) setActiveShelfId(state.shelves[0].id);
      })
      .catch(() => {
        if (!cancelled) showToast('Could not connect to sync server.');
      });
    return () => {
      cancelled = true;
    };
  }, [accountId, showToast]);

  // Debounced server persistence whenever accountState mutates
  const updateAccountState = useCallback(
    (updater: (prev: ReadingAccountState) => ReadingAccountState) => {
      setAccountState((prev) => {
        if (!prev) return prev;
        const next = updater(prev);
        if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
        syncTimerRef.current = window.setTimeout(() => {
          void pushSyncedState(accountId, next).catch(() => {});
        }, 450);
        return next;
      });
    },
    [accountId]
  );

  // Fetch personalized recommendations once library is loaded
  const handleRefreshRecommendations = useCallback(async () => {
    if (!accountState) return;
    setRecsLoading(true);
    try {
      const res = await fetchRecommendationsApi({ accountId, books: accountState.books });
      setRecommendations(res.recommendations);
      setPreferenceSummary(res.preferenceSummary);
    } catch {
      showToast('Unable to refresh AI recommendations right now.');
    } finally {
      setRecsLoading(false);
    }
  }, [accountId, accountState, showToast]);

  useEffect(() => {
    if (accountState && recommendations.length === 0 && !recsLoading) {
      void handleRefreshRecommendations();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Boolean(accountState)]);

  // Helper: Merge/cache SeriesDetailRecord
  const upsertCachedSeries = useCallback((series: SeriesDetailRecord) => {
    setCachedSeries((prev) => {
      const idx = prev.findIndex((s) => s.id === series.id || s.name.toLowerCase() === series.name.toLowerCase());
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = series;
        return copy;
      }
      return [series, ...prev];
    });
  }, []);

  // Automatic Series Recognition (8.4.B) when any book is added
  const runAutoSeriesRecognitionForBook = useCallback(
    async (book: BookRecord) => {
      try {
        const res = await discoverSeriesApi({
          accountId,
          seriesName: book.series || undefined,
          bookTitle: book.title,
          author: book.author,
        });
        if (res.series) {
          const foundSeries = res.series;
          upsertCachedSeries(foundSeries);
          const matchedEntry = foundSeries.books.find(
            (e) =>
              e.title.toLowerCase() === book.title.toLowerCase() ||
              e.title.toLowerCase().includes(book.title.toLowerCase()) ||
              book.title.toLowerCase().includes(e.title.toLowerCase())
          );
          updateAccountState((prev) => ({
            ...prev,
            books: prev.books.map((b) =>
              b.id === book.id
                ? {
                    ...b,
                    series: foundSeries.name,
                    seriesId: foundSeries.id,
                    seriesPosition: matchedEntry?.seriesPosition || b.seriesPosition,
                    coverUrl: b.coverUrl || matchedEntry?.coverUrl || null,
                    isbn: b.isbn || matchedEntry?.isbn || null,
                  }
                : b
            ),
          }));
          showToast(`Series recognized: ${foundSeries.name} (${foundSeries.totalKnownBooks} books)`);
        }
      } catch {
        // Silent fallback if book is standalone or offline
      }
    },
    [accountId, upsertCachedSeries, updateAccountState, showToast]
  );

  // Open Series Details (resolves from cache or live discovery)
  const handleOpenSeriesDetails = useCallback(
    async (
      target: SeriesDetailRecord | { seriesName?: string; bookTitle?: string; author?: string },
      forceRefresh = false
    ) => {
      if ('books' in target && !forceRefresh) {
        setScreen({ kind: 'seriesDetails', series: target });
        return;
      }
      setSeriesLoading(true);
      try {
        const name = 'books' in target ? target.name : target.seriesName;
        const bookTitle = 'books' in target ? undefined : target.bookTitle;
        const author = 'books' in target ? target.authors[0] : target.author;

        const res = await discoverSeriesApi({
          accountId,
          seriesName: name,
          bookTitle,
          author,
          forceRefresh,
        });
        if (!res.series) {
          showToast('Confirmed standalone title (not part of a series).');
          return;
        }
        upsertCachedSeries(res.series);
        setScreen({ kind: 'seriesDetails', series: res.series });
      } catch {
        showToast('Could not load series information.');
      } finally {
        setSeriesLoading(false);
      }
    },
    [accountId, upsertCachedSeries, showToast]
  );

  // Add discovered book without duplicates & without auto-downloading files
  const handleAddDiscoveredBook = useCallback(
    (item: DiscoveredBookResult, status: 'tbr' | 'reading' = 'tbr') => {
      if (!accountState) return;
      const existing = findMatchingLibraryBook(accountState.books, {
        title: item.title,
        author: item.author,
        isbn: item.isbn,
      });
      if (existing) {
        showToast(`"${existing.title}" is already in your library (${existing.status.toUpperCase()}).`);
        return;
      }
      const newBook = createBookFromDiscovered(item, status);
      updateAccountState((prev) => ({
        ...prev,
        books: [newBook, ...prev.books],
      }));
      showToast(`Added "${newBook.title}" to TBR.`);
      void runAutoSeriesRecognitionForBook(newBook);
    },
    [accountState, updateAccountState, showToast, runAutoSeriesRecognitionForBook]
  );

  // Add manual book -> triggers auto series recognition
  const handleAddManualBook = async (draft: Omit<BookRecord, 'id' | 'deletedAt'>) => {
    const existing = accountState
      ? findMatchingLibraryBook(accountState.books, { title: draft.title, author: draft.author, isbn: draft.isbn })
      : undefined;
    if (existing) {
      showToast(`"${existing.title}" is already in your library.`);
      return;
    }
    const newBook: BookRecord = {
      ...draft,
      id: `bk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      deletedAt: null,
      dateAdded: new Date().toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }),
    };
    updateAccountState((prev) => ({
      ...prev,
      books: [newBook, ...prev.books],
    }));
    showToast(`Added "${newBook.title}" to Library.`);
    void runAutoSeriesRecognitionForBook(newBook);
  };

  // Import files / folder scan -> triggers auto series recognition for each volume
  const handleImportFiles = async (files: File[]) => {
    if (!accountState || !files.length) return;
    const added: BookRecord[] = [];
    for (const file of files.slice(0, 12)) {
      const ext = (file.name.split('.').pop() || 'EPUB').toUpperCase();
      const fmt: BookFormat = (['PDF', 'EPUB', 'M4B', 'M4A', 'MP3', 'TXT', 'WORD'].includes(ext) ? ext : 'EPUB') as BookFormat;
      const baseTitle = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
      const existing = findMatchingLibraryBook(accountState.books, { title: baseTitle, author: '' });
      if (existing) continue;

      const bk: BookRecord = {
        id: `bk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: baseTitle || 'Imported Volume',
        author: 'Imported File',
        genre: 'Literary Fiction',
        status: fmt === 'M4B' || fmt === 'M4A' || fmt === 'MP3' ? 'listening' : 'tbr',
        format: fmt,
        formats: [fmt],
        pages: 320,
        currentPage: 0,
        rating: 0,
        favourite: false,
        reread: false,
        color: '#7A4E2E',
        deletedAt: null,
        notes: `Imported from local file "${file.name}".`,
      };
      added.push(bk);
    }
    if (!added.length) {
      showToast('All scanned files already match books in your library.');
      return;
    }
    updateAccountState((prev) => ({
      ...prev,
      books: [...added, ...prev.books],
    }));
    showToast(`Imported ${added.length} file(s); checking series metadata...`);
    for (const bk of added) {
      void runAutoSeriesRecognitionForBook(bk);
    }
  };

  // Bulk Series Addition & 3D Bookshelf + R02 Integration (8.4.D & 8.4.E)
  const handleBulkAddSeriesBooks = async ({
    series,
    entries,
    shelfAction,
    existingShelfId,
    runR02Pipeline,
  }: {
    series: SeriesDetailRecord;
    entries: SeriesBookEntry[];
    shelfAction: 'none' | 'create_dedicated' | 'add_existing';
    existingShelfId?: string;
    runR02Pipeline: boolean;
  }) => {
    if (!accountState) return;
    const sortedEntries = [...entries].sort((a, b) => a.numericOrder - b.numericOrder);
    const newlyCreated: BookRecord[] = [];
    const targetBookIdsInOrder: string[] = [];

    for (const entry of sortedEntries) {
      const existing = findMatchingLibraryBook(accountState.books, {
        title: entry.title,
        author: entry.author,
        isbn: entry.isbn,
      });

      if (existing) {
        targetBookIdsInOrder.push(existing.id);
        continue;
      }

      const book = createBookFromDiscovered(entry, 'tbr', { id: series.id, name: series.name });
      // Apply consistent edition & trim size across the series
      book.edition = series.preferredEditionCollection.name;
      if (book.spineData) {
        book.spineData.editionLabel = series.preferredEditionCollection.name;
        book.spineData.physicalDimensions.heightMm = series.preferredEditionCollection.trimSizeMm.height;
        book.spineData.physicalDimensions.widthMm = series.preferredEditionCollection.trimSizeMm.width;
      }

      if (runR02Pipeline) {
        try {
          const r02 = await acquireR02SpineApi({
            accountId,
            title: book.title,
            author: book.author,
            isbn: book.isbn,
            pageCount: book.pages,
            edition: series.preferredEditionCollection.name,
            sourceMethod: 'auto',
            fallbackColor: entry.spineColor,
          });
          book.spineData = r02;
          book.color = r02.spineColor;
        } catch {
          // Keep initialized R02 fallback
        }
      }

      newlyCreated.push(book);
      targetBookIdsInOrder.push(book.id);
    }

    updateAccountState((prev) => {
      let nextBooks = [...newlyCreated, ...prev.books];
      // Also align existing series books if matching spines
      if (runR02Pipeline) {
        nextBooks = nextBooks.map((b) => {
          const isSeriesBook =
            b.series?.toLowerCase() === series.name.toLowerCase() || targetBookIdsInOrder.includes(b.id);
          if (!isSeriesBook) return b;
          const matchingEntry = series.books.find((e) => e.title.toLowerCase() === b.title.toLowerCase());
          return {
            ...b,
            series: series.name,
            seriesId: series.id,
            seriesPosition: matchingEntry?.seriesPosition || b.seriesPosition,
            edition: b.edition || series.preferredEditionCollection.name,
          };
        });
      }

      let nextShelves = [...prev.shelves];
      if (shelfAction === 'create_dedicated') {
        const newShelfId = `sh_${Date.now()}`;
        const createdShelf: Bookshelf = {
          id: newShelfId,
          name: `${series.name} Shelf`,
          desc: `Unified ${series.preferredEditionCollection.name} · Reading order`,
          icon: '✨',
          layout: 'normal',
          light: 'strip',
          woodFinish: 'walnut',
          seriesId: series.id,
          tiers: [
            { bookIds: targetBookIdsInOrder.slice(0, 6), stackIds: [], decor: { type: 'plant', scale: 1 } },
            { bookIds: targetBookIdsInOrder.slice(6), stackIds: [], decor: { type: 'candle', scale: 1 } },
          ],
          bookIds: targetBookIdsInOrder,
        };
        nextShelves = [createdShelf, ...nextShelves];
        setActiveShelfId(newShelfId);
      } else if (shelfAction === 'add_existing' && existingShelfId) {
        nextShelves = nextShelves.map((s) => {
          if (s.id !== existingShelfId) return s;
          const merged = Array.from(new Set([...s.bookIds, ...targetBookIdsInOrder]));
          return { ...s, bookIds: merged };
        });
        setActiveShelfId(existingShelfId);
      }

      return { ...prev, books: nextBooks, shelves: nextShelves };
    });

    if (shelfAction === 'create_dedicated') {
      showToast(`Created 3D "${series.name} Shelf" with ${targetBookIdsInOrder.length} aligned volumes.`);
      setActiveTab('shelves');
      setScreen({ kind: 'tab', tab: 'shelves' });
    } else if (shelfAction === 'add_existing') {
      showToast(`Placed ${targetBookIdsInOrder.length} series volumes onto your bookshelf.`);
    } else {
      showToast(
        newlyCreated.length > 0
          ? `Added ${newlyCreated.length} book(s) to TBR (${targetBookIdsInOrder.length - newlyCreated.length} already owned).`
          : 'All selected volumes are already in your library.'
      );
    }
  };

  // Handle Natural-Language Intent Actions from DiscoverView
  const handleExecuteIntentAction = async (action: DiscoveryIntentAction, resList: DiscoveredBookResult[]) => {
    const targetSeriesName = action.targetSeries || resList.find((r) => r.seriesName)?.seriesName;
    if (action.type === 'next_read') {
      if (recommendations[0]) {
        handleAddDiscoveredBook(recommendations[0], 'tbr');
      } else {
        setScreen({ kind: 'discover', initialTab: 'forYou' });
      }
      return;
    }
    if (targetSeriesName) {
      await handleOpenSeriesDetails({ seriesName: targetSeriesName, author: resList[0]?.author });
      return;
    }
    if (resList[0]) {
      handleAddDiscoveredBook(resList[0], 'tbr');
    }
  };

  // Switch bottom tabs cleanly
  const navigateToTab = (tab: BottomTab) => {
    setActiveTab(tab);
    setScreen({ kind: 'tab', tab });
    setDrawerOpen(false);
  };

  if (!accountState) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="clay-surface p-8 text-center space-y-2 max-w-sm w-full">
          <p className="font-editorial text-2xl font-bold text-[var(--text-heading)]">Booklynn</p>
          <p className="text-xs text-[var(--text-muted)]">Warming up your reading sanctuary...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col pb-24">
      {/* Top Header Bar */}
      <header className="sticky top-0 z-30 bg-[var(--bg-primary)]/92 backdrop-blur-sm border-b border-[var(--warm-border)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="clay-press w-10 h-10 rounded-2xl flex items-center justify-center"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => navigateToTab('home')}
              className="flex items-center gap-2 text-left"
            >
              <span className="font-editorial text-2xl font-bold tracking-tight text-[var(--text-heading)]">
                Booklynn
              </span>
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setScreen({ kind: 'discover', initialTab: 'search' })}
              className="clay-press px-3 py-2 rounded-2xl text-xs font-semibold flex items-center gap-1.5"
              title="Open AI Book & Series Discovery"
            >
              <Compass className="w-4 h-4 text-[var(--accent-walnut)]" />
              <span className="hidden sm:inline">Discover</span>
            </button>

            {/* Hanging Warm Study Lamp Dark/Light Mode Switch */}
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              className="hanging-lamp-accent clay-press px-2.5 py-1.5 rounded-2xl flex items-center gap-1.5 text-xs"
              title={darkMode ? 'Switch to Warm Morning Light' : 'Switch to Night Library'}
              aria-label="Toggle night reading lamp"
            >
              <span className="text-base">{darkMode ? '🏮' : '🕯️'}</span>
              <span className="hidden md:inline font-medium text-[11px]">
                {darkMode ? 'Night' : 'Day'}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-5">
        {seriesLoading && (
          <div className="clay-surface clay-honey p-4 mb-4 flex items-center justify-between text-xs font-semibold text-[var(--accent-walnut)]">
            <span>Discovering complete series order, editions &amp; upcoming releases...</span>
            <span className="font-mono-stat animate-pulse">SYNCING</span>
          </div>
        )}

        {screen.kind === 'discover' ? (
          <DiscoverView
            books={accountState.books}
            followed={accountState.followed}
            discoveryHistory={accountState.discoveryHistory}
            recommendations={recommendations}
            preferenceSummary={preferenceSummary}
            recsLoading={recsLoading}
            initialTab={screen.initialTab}
            initialQuery={screen.presetQuery}
            onBack={() => setScreen({ kind: 'tab', tab: activeTab })}
            onSearch={async (q, m) => searchDiscoverApi({ accountId, query: q, mode: m })}
            onRecognizeCover={async (imageBase64, mimeType) =>
              recognizeCoverApi({ accountId, imageBase64, mimeType })
            }
            onAddDiscoveredBook={handleAddDiscoveredBook}
            onOpenBookDetails={(bookId) => setScreen({ kind: 'bookDetails', bookId })}
            onOpenSeriesDetails={(seriesTarget) => void handleOpenSeriesDetails(seriesTarget)}
            onRefreshRecommendations={() => void handleRefreshRecommendations()}
            onToggleFollow={({ kind, name, author }) => {
              updateAccountState((prev) => {
                const exists = prev.followed.find(
                  (f) => f.kind === kind && f.name.toLowerCase() === name.toLowerCase()
                );
                if (exists) {
                  return { ...prev, followed: prev.followed.filter((f) => f.id !== exists.id) };
                }
                return {
                  ...prev,
                  followed: [
                    {
                      id: `fol_${Date.now()}`,
                      kind,
                      name,
                      author,
                      notifyOnRelease: true,
                      followedAt: new Date().toISOString(),
                    },
                    ...prev.followed,
                  ],
                };
              });
            }}
            onToggleNotify={(followId) => {
              updateAccountState((prev) => ({
                ...prev,
                followed: prev.followed.map((f) =>
                  f.id === followId ? { ...f, notifyOnRelease: !f.notifyOnRelease } : f
                ),
              }));
            }}
            onRefreshUpcoming={async () => {
              const updated = await refreshUpcomingReleasesApi(accountId);
              updateAccountState((prev) => ({ ...prev, followed: updated }));
              showToast('Refreshed confirmed upcoming releases.');
            }}
            onExecuteIntentAction={(action, resList) => void handleExecuteIntentAction(action, resList)}
          />
        ) : screen.kind === 'bookDetails' ? (
          (() => {
            const book = accountState.books.find((b) => b.id === screen.bookId);
            if (!book) {
              return (
                <div className="clay-surface p-8 text-center space-y-3">
                  <p className="font-editorial text-lg">Volume not found.</p>
                  <button
                    type="button"
                    onClick={() => navigateToTab('library')}
                    className="clay-press px-4 py-2 rounded-xl text-xs font-semibold"
                  >
                    Return to Library
                  </button>
                </div>
              );
            }
            const matchingSeries = book.series
              ? cachedSeries.find((s) => s.name.toLowerCase() === book.series!.toLowerCase())
              : undefined;
            return (
              <BookDetailsView
                book={book}
                cachedSeries={matchingSeries}
                activeAudioId={activeAudioId}
                onBack={() => setScreen({ kind: 'tab', tab: activeTab })}
                onUpdateBook={(bookId, updates) => {
                  updateAccountState((prev) => ({
                    ...prev,
                    books: prev.books.map((b) => (b.id === bookId ? { ...b, ...updates } : b)),
                  }));
                }}
                onToggleFavourite={(bookId) => {
                  updateAccountState((prev) => ({
                    ...prev,
                    books: prev.books.map((b) => (b.id === bookId ? { ...b, favourite: !b.favourite } : b)),
                  }));
                }}
                onTrashBook={(bookId) => {
                  updateAccountState((prev) => ({
                    ...prev,
                    books: prev.books.map((b) => (b.id === bookId ? { ...b, deletedAt: Date.now() } : b)),
                  }));
                  showToast('Moved volume to Trash.');
                }}
                onToggleAudio={(bookId) => {
                  setActiveAudioId((curr) => (curr === bookId ? null : bookId));
                }}
                onOpenSeriesDetails={(target) => void handleOpenSeriesDetails(target)}
                onFindSimilar={(bk) =>
                  setScreen({
                    kind: 'discover',
                    initialTab: 'search',
                    presetQuery: `Find books similar to ${bk.title} by ${bk.author}`,
                  })
                }
                onRunR02Spine={async (bk, method, file) => {
                  let imageBase64: string | null = null;
                  let mimeType: string | null = null;
                  if (file) {
                    imageBase64 = await new Promise<string>((resolve) => {
                      const reader = new FileReader();
                      reader.onload = () => resolve(String(reader.result || ''));
                      reader.readAsDataURL(file);
                    });
                    mimeType = file.type;
                  }
                  const spineData = await acquireR02SpineApi({
                    accountId,
                    title: bk.title,
                    author: bk.author,
                    isbn: bk.isbn,
                    pageCount: bk.pages,
                    edition: bk.edition,
                    imageBase64,
                    mimeType,
                    sourceMethod: method,
                    fallbackColor: bk.color,
                  });
                  updateAccountState((prev) => ({
                    ...prev,
                    books: prev.books.map((b) =>
                      b.id === bk.id ? { ...b, spineData, color: spineData.spineColor } : b
                    ),
                  }));
                  showToast(`R02 Spine updated (${spineData.method}).`);
                  return spineData;
                }}
              />
            );
          })()
        ) : screen.kind === 'seriesDetails' ? (
          <SeriesDetailsView
            series={screen.series}
            books={accountState.books}
            shelves={accountState.shelves}
            followed={accountState.followed}
            loadingRefresh={seriesLoading}
            onBack={() => setScreen({ kind: 'tab', tab: activeTab })}
            onRefreshSeries={() => handleOpenSeriesDetails(screen.series, true)}
            onOpenBookDetails={(bookId) => setScreen({ kind: 'bookDetails', bookId })}
            onOpenRelatedSeries={(sName, author) =>
              void handleOpenSeriesDetails({ seriesName: sName, author })
            }
            onToggleFollowSeries={(series) => {
              updateAccountState((prev) => {
                const exists = prev.followed.find(
                  (f) => f.kind === 'series' && f.name.toLowerCase() === series.name.toLowerCase()
                );
                if (exists) {
                  return { ...prev, followed: prev.followed.filter((f) => f.id !== exists.id) };
                }
                const upcoming = series.books.find((b) => b.publicationStatus !== 'Published');
                return {
                  ...prev,
                  followed: [
                    {
                      id: `fol_${Date.now()}`,
                      kind: 'series',
                      name: series.name,
                      author: series.authors[0],
                      notifyOnRelease: true,
                      followedAt: new Date().toISOString(),
                      nextConfirmedRelease: upcoming
                        ? {
                            title: upcoming.title,
                            releaseDate: upcoming.publicationDate,
                            status: upcoming.publicationStatus,
                          }
                        : null,
                    },
                    ...prev.followed,
                  ],
                };
              });
            }}
            onToggleNotify={(followId) => {
              updateAccountState((prev) => ({
                ...prev,
                followed: prev.followed.map((f) =>
                  f.id === followId ? { ...f, notifyOnRelease: !f.notifyOnRelease } : f
                ),
              }));
            }}
            onBulkAddSeriesBooks={handleBulkAddSeriesBooks}
            onArrangeShelfInSeriesOrder={(series) => {
              const orderMap = new Map<string, number>();
              series.books.forEach((e) => orderMap.set(e.title.toLowerCase(), e.numericOrder));
              updateAccountState((prev) => ({
                ...prev,
                shelves: prev.shelves.map((s) => {
                  const sortedIds = [...s.bookIds].sort((idA, idB) => {
                    const bA = prev.books.find((b) => b.id === idA);
                    const bB = prev.books.find((b) => b.id === idB);
                    const oA = bA ? orderMap.get(bA.title.toLowerCase()) ?? 999 : 999;
                    const oB = bB ? orderMap.get(bB.title.toLowerCase()) ?? 999 : 999;
                    return oA - oB;
                  });
                  return { ...s, bookIds: sortedIds };
                }),
              }));
              showToast(`Arranged "${series.name}" books in reading order on bookshelves.`);
            }}
          />
        ) : screen.kind === 'favourites' ? (
          <FavouritesView
            books={accountState.books}
            onOpenBookDetails={(bookId) => setScreen({ kind: 'bookDetails', bookId })}
            onToggleFavourite={(bookId) => {
              updateAccountState((prev) => ({
                ...prev,
                books: prev.books.map((b) => (b.id === bookId ? { ...b, favourite: !b.favourite } : b)),
              }));
            }}
          />
        ) : screen.kind === 'trash' ? (
          <TrashView
            books={accountState.books}
            onRestore={(bookId) => {
              updateAccountState((prev) => ({
                ...prev,
                books: prev.books.map((b) => (b.id === bookId ? { ...b, deletedAt: null } : b)),
              }));
              showToast('Restored book to Library.');
            }}
            onPermanentDelete={(bookId) => {
              updateAccountState((prev) => ({
                ...prev,
                books: prev.books.filter((b) => b.id !== bookId),
              }));
            }}
            onBack={() => navigateToTab('library')}
          />
        ) : activeTab === 'home' ? (
          <HomeView
            user={accountState.user}
            weekDays={accountState.weekDays}
            books={accountState.books}
            followed={accountState.followed}
            cachedSeries={cachedSeries}
            recommendations={recommendations}
            recsLoading={recsLoading}
            activeAudioId={activeAudioId}
            onToggleStreakDay={(idx) => {
              updateAccountState((prev) => ({
                ...prev,
                weekDays: prev.weekDays.map((d, i) => (i === idx ? { ...d, opened: !d.opened } : d)),
              }));
            }}
            onLogPages={(bookId, delta) => {
              updateAccountState((prev) => ({
                ...prev,
                books: prev.books.map((b) => {
                  if (b.id !== bookId) return b;
                  const nextPage = Math.min(b.pages, b.currentPage + delta);
                  return {
                    ...b,
                    currentPage: nextPage,
                    status: nextPage >= b.pages ? 'completed' : b.status,
                  };
                }),
              }));
            }}
            onToggleAudio={(bookId) => setActiveAudioId((curr) => (curr === bookId ? null : bookId))}
            onOpenBookDetails={(bookId) => setScreen({ kind: 'bookDetails', bookId })}
            onOpenDiscover={(tab = 'search', presetQuery) =>
              setScreen({ kind: 'discover', initialTab: tab, presetQuery })
            }
            onOpenSeriesDetails={(target) => void handleOpenSeriesDetails(target)}
            onRefreshRecommendations={() => void handleRefreshRecommendations()}
          />
        ) : activeTab === 'library' ? (
          <LibraryView
            books={accountState.books}
            cachedSeries={cachedSeries}
            onOpenBookDetails={(bookId) => setScreen({ kind: 'bookDetails', bookId })}
            onToggleFavourite={(bookId) => {
              updateAccountState((prev) => ({
                ...prev,
                books: prev.books.map((b) => (b.id === bookId ? { ...b, favourite: !b.favourite } : b)),
              }));
            }}
            onTrashBook={(bookId) => {
              updateAccountState((prev) => ({
                ...prev,
                books: prev.books.map((b) => (b.id === bookId ? { ...b, deletedAt: Date.now() } : b)),
              }));
              showToast('Moved volume to Trash.');
            }}
            onAddManualBook={handleAddManualBook}
            onImportFiles={handleImportFiles}
            onOpenTrash={() => setScreen({ kind: 'trash' })}
            onOpenDiscover={(tab = 'search', presetQuery) =>
              setScreen({ kind: 'discover', initialTab: tab, presetQuery })
            }
            onOpenSeriesDetails={(target) => void handleOpenSeriesDetails(target)}
          />
        ) : activeTab === 'shelves' ? (
          <Bookshelf3DView
            books={accountState.books}
            shelves={accountState.shelves}
            activeShelfId={activeShelfId}
            onSelectShelf={setActiveShelfId}
            onCreateShelf={(shelf) => {
              const id = `sh_${Date.now()}`;
              updateAccountState((prev) => ({
                ...prev,
                shelves: [{ ...shelf, id }, ...prev.shelves],
              }));
              setActiveShelfId(id);
            }}
            onUpdateShelf={(shelfId, updates) => {
              updateAccountState((prev) => ({
                ...prev,
                shelves: prev.shelves.map((s) => (s.id === shelfId ? { ...s, ...updates } : s)),
              }));
            }}
            onOpenBookDetails={(bookId) => setScreen({ kind: 'bookDetails', bookId })}
            onOpenSeriesByIdOrName={(seriesName) => void handleOpenSeriesDetails({ seriesName })}
          />
        ) : activeTab === 'audio' ? (
          <AudioView
            books={accountState.books}
            activeAudioId={activeAudioId}
            onToggleAudio={(bookId) => setActiveAudioId((curr) => (curr === bookId ? null : bookId))}
            onOpenBookDetails={(bookId) => setScreen({ kind: 'bookDetails', bookId })}
            onOpenDiscover={() => setScreen({ kind: 'discover', initialTab: 'search', presetQuery: 'Audiobook fantasy romance' })}
          />
        ) : (
          <ProfileView
            user={accountState.user}
            accountId={accountId}
            books={accountState.books}
            followed={accountState.followed}
            annualGoal={accountState.annualGoal}
            darkMode={darkMode}
            onToggleDarkMode={() => setDarkMode((d) => !d)}
            onSwitchAccount={(newId) => {
              setAccountId(newId);
              showToast(`Switched synced sanctuary to ${newId}`);
            }}
            onUpdateUser={(updates) => {
              updateAccountState((prev) => ({
                ...prev,
                user: { ...prev.user, ...updates },
              }));
            }}
            onRestoreBook={(bookId) => {
              updateAccountState((prev) => ({
                ...prev,
                books: prev.books.map((b) => (b.id === bookId ? { ...b, deletedAt: null } : b)),
              }));
            }}
            onPermanentDeleteBook={(bookId) => {
              updateAccountState((prev) => ({
                ...prev,
                books: prev.books.filter((b) => b.id !== bookId),
              }));
            }}
            onOpenBookDetails={(bookId) => setScreen({ kind: 'bookDetails', bookId })}
          />
        )}
      </main>

      {/* Slide-Over Navigation Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex">
          <div className="clay-surface w-72 h-full rounded-l-none p-5 flex flex-col justify-between">
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <span className="font-editorial text-2xl font-bold text-[var(--text-heading)]">Booklynn</span>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="clay-press w-9 h-9 rounded-xl flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <nav className="space-y-1.5 text-sm">
                {[
                  { label: 'Home', action: () => navigateToTab('home') },
                  { label: 'Library', action: () => navigateToTab('library') },
                  { label: 'Bookshelves (3D)', action: () => navigateToTab('shelves') },
                  { label: 'Audio', action: () => navigateToTab('audio') },
                  {
                    label: 'Discover Books & Series',
                    action: () => {
                      setScreen({ kind: 'discover', initialTab: 'search' });
                      setDrawerOpen(false);
                    },
                  },
                  {
                    label: 'Favourites',
                    action: () => {
                      setScreen({ kind: 'favourites' });
                      setDrawerOpen(false);
                    },
                  },
                  {
                    label: 'Trash',
                    action: () => {
                      setScreen({ kind: 'trash' });
                      setDrawerOpen(false);
                    },
                  },
                  { label: 'Profile & Settings', action: () => navigateToTab('profile') },
                ].map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={item.action}
                    className="clay-press w-full text-left px-4 py-2.5 rounded-2xl font-medium"
                  >
                    {item.label}
                  </button>
                ))}
              </nav>
            </div>

            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              className="clay-sand w-full px-4 py-3 rounded-2xl text-xs font-semibold flex items-center justify-between"
            >
              <span>{darkMode ? 'Night Library Mode' : 'Morning Study Light'}</span>
              <span>{darkMode ? '🏮' : '🕯️'}</span>
            </button>
          </div>
          <div className="flex-1" onClick={() => setDrawerOpen(false)} />
        </div>
      )}

      {/* Toast Notification Banner */}
      {toastMsg && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 clay-walnut-press px-4 py-2.5 rounded-2xl text-xs font-semibold shadow-lg max-w-[90vw] text-center">
          {toastMsg}
        </div>
      )}

      {/* Exact 5-Item Bottom Navigation Bar (Discover deliberately excluded as a 6th tab) */}
      <nav className="fixed bottom-0 inset-x-0 z-40 bg-[var(--bg-surface)]/95 backdrop-blur-sm border-t border-[var(--warm-border)]">
        <div className="max-w-3xl mx-auto px-2 h-18 grid grid-cols-5 items-center">
          {(
            [
              { id: 'home', label: 'Home', icon: Home },
              { id: 'library', label: 'Library', icon: BookOpen },
              { id: 'shelves', label: 'Bookshelves', icon: Library },
              { id: 'audio', label: 'Audio', icon: Headphones },
              { id: 'profile', label: 'Profile', icon: User },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const isSelected = screen.kind === 'tab' && activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateToTab(item.id)}
                className={`flex flex-col items-center justify-center gap-1 py-1.5 rounded-2xl transition ${
                  isSelected
                    ? 'text-[var(--accent-walnut)] font-bold'
                    : 'text-[var(--text-muted)] font-medium'
                }`}
              >
                <div
                  className={`px-3 py-1 rounded-full transition ${
                    isSelected ? 'clay-honey shadow-xs' : ''
                  }`}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <span className="text-[10.5px] leading-none">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
