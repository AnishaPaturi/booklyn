import type {
  BookFormat,
  BookRecord,
  BookStatus,
  DiscoveredBookResult,
  SeriesBookEntry,
  SeriesDetailRecord,
} from '../types.ts';

export function normalizeBookKey(title: string, author?: string): string {
  const cleanTitle = (title || '')
    .toLowerCase()
    .replace(/\(unabridged\)|\(abridged\)|:.*$/g, '')
    .replace(/[^a-z0-9]/g, '');
  const cleanAuthor = (author || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  return `${cleanTitle}::${cleanAuthor}`;
}

export function findMatchingLibraryBook(
  books: BookRecord[],
  candidate: { title: string; author: string; isbn?: string | null }
): BookRecord | undefined {
  const active = books.filter((b) => !b.deletedAt);
  if (candidate.isbn) {
    const cleanIsbn = candidate.isbn.replace(/[^0-9Xx]/g, '');
    const byIsbn = active.find((b) => b.isbn && b.isbn.replace(/[^0-9Xx]/g, '') === cleanIsbn);
    if (byIsbn) return byIsbn;
  }
  const candTitle = candidate.title.toLowerCase().replace(/[^a-z0-9]/g, '');
  const candAuthor = candidate.author.toLowerCase().replace(/[^a-z0-9]/g, '');
  return active.find((b) => {
    const bTitle = b.title.toLowerCase().replace(/[^a-z0-9]/g, '');
    const bAuthor = b.author.toLowerCase().replace(/[^a-z0-9]/g, '');
    const titleMatch = bTitle === candTitle || (candTitle.length > 5 && (bTitle.includes(candTitle) || candTitle.includes(bTitle)));
    const authorMatch = !candAuthor || !bAuthor || bAuthor.includes(candAuthor) || candAuthor.includes(bAuthor);
    return titleMatch && authorMatch;
  });
}

export function createBookFromDiscovered(
  item: DiscoveredBookResult | SeriesBookEntry,
  status: BookStatus = 'tbr',
  seriesMeta?: { id: string; name: string }
): BookRecord {
  const isSeriesEntry = 'seriesPosition' in item && 'numericOrder' in item;
  const pageCount = item.pageCount || 340;
  const inferredDepth = Math.max(18, Math.min(54, Math.round(pageCount / 14 + 6)));

  const formats: BookFormat[] = item.audiobookAvailable ? ['EPUB', 'M4B'] : ['EPUB'];
  return {
    id: `bk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: item.title,
    author: item.author,
    series: seriesMeta?.name || ('seriesName' in item ? item.seriesName || '' : ''),
    seriesId: seriesMeta?.id,
    seriesPosition: item.seriesPosition || undefined,
    genre: item.genre || 'Fiction',
    status,
    format: formats[0],
    formats,
    pages: pageCount,
    currentPage: 0,
    rating: 0,
    favourite: false,
    reread: false,
    color: item.spineColor || '#7A4E2E',
    coverUrl: item.coverUrl || null,
    backCoverText: 'backCoverSummary' in item ? item.backCoverSummary : item.description,
    isbn: item.isbn || null,
    publisher: item.publisher || null,
    publicationDate: item.publicationDate || null,
    edition: item.edition || null,
    language: item.language || 'EN',
    tropes: item.tropes || [],
    moods: isSeriesEntry ? ['Series Journey'] : [],
    audiobookAvailable: item.audiobookAvailable,
    catalogueSources: item.catalogueSources || [],
    verificationStatus: item.verificationStatus || 'partial',
    spineData: {
      method: item.coverUrl ? 'Method A (Auto Edition)' : 'Method D (Designed Spine)',
      verifiedAuthentic: Boolean(item.coverUrl),
      spineColor: item.spineColor || '#7A4E2E',
      accentColor: item.accentColor || '#C29B47',
      textColor: '#FBF8F3',
      editionLabel: item.edition || item.publisher || 'Standard Edition',
      physicalDimensions: {
        heightMm: 224,
        widthMm: 148,
        depthMm: inferredDepth,
        estimated: !item.pageCount,
      },
      dominantColors: [item.spineColor || '#7A4E2E', item.accentColor || '#C29B47'],
      updatedAt: new Date().toISOString(),
    },
    deletedAt: null,
    dateAdded: new Date().toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }),
    notes: item.description || '',
    annotations: [],
    bookmarks: [],
    highlights: [],
  };
}

export interface SeriesProgressSummary {
  totalKnown: number;
  inLibraryCount: number;
  missingCount: number;
  completedCount: number;
  readingCount: number;
  remainingCount: number;
  progressPercent: number;
  recommendedNextBook: SeriesBookEntry | null;
  matchedByEntryId: Record<string, BookRecord>;
}

export function computeSeriesProgress(series: SeriesDetailRecord, books: BookRecord[]): SeriesProgressSummary {
  const matchedByEntryId: Record<string, BookRecord> = {};
  let inLibraryCount = 0;
  let completedCount = 0;
  let readingCount = 0;

  const sortedReadingOrder = [...series.books].sort((a, b) => a.numericOrder - b.numericOrder);

  for (const entry of sortedReadingOrder) {
    const match = findMatchingLibraryBook(books, {
      title: entry.title,
      author: entry.author,
      isbn: entry.isbn,
    });
    if (match) {
      matchedByEntryId[entry.id] = match;
      inLibraryCount++;
      if (match.status === 'completed') completedCount++;
      if (match.status === 'reading' || match.status === 'listening') readingCount++;
    }
  }

  const totalKnown = series.books.length;
  const missingCount = Math.max(0, totalKnown - inLibraryCount);
  const remainingCount = Math.max(0, totalKnown - completedCount);
  const progressPercent = totalKnown ? Math.round((completedCount / totalKnown) * 100) : 0;

  // Recommended next book: first currently-reading main book, or first unread/missing main book in reading order
  const currentlyReadingEntry = sortedReadingOrder.find((e) => {
    const m = matchedByEntryId[e.id];
    return m && (m.status === 'reading' || m.status === 'listening');
  });

  const nextUnreadMain = sortedReadingOrder.find((e) => {
    const m = matchedByEntryId[e.id];
    return e.category === 'main' && (!m || m.status !== 'completed');
  });

  const anyUnread = sortedReadingOrder.find((e) => {
    const m = matchedByEntryId[e.id];
    return !m || m.status !== 'completed';
  });

  const recommendedNextBook = currentlyReadingEntry || nextUnreadMain || anyUnread || null;

  return {
    totalKnown,
    inLibraryCount,
    missingCount,
    completedCount,
    readingCount,
    remainingCount,
    progressPercent,
    recommendedNextBook,
    matchedByEntryId,
  };
}

export function hexToHue(hex: string): number {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return 0;
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  if (max !== min) {
    const d = max - min;
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h /= 6;
  }
  return Math.round(h * 360);
}
