import fs from 'fs';
import path from 'path';
import type {
  BookRecord,
  Bookshelf,
  DiscoveryHistoryEntry,
  FollowedItem,
  ReadingAccountState,
  SeriesDetailRecord,
} from '../src/types.ts';

interface PersistedDatabase {
  sharedSeriesCatalog: Record<string, SeriesDetailRecord>;
  accounts: Record<string, ReadingAccountState>;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'booklynn-sync.json');

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function createSeedAccount(accountId: string): ReadingAccountState {
  const initialBooks: BookRecord[] = [
    {
      id: 'b1',
      title: 'The Secret History',
      author: 'Donna Tartt',
      series: '',
      genre: 'Dark Academia',
      status: 'reading',
      format: 'EPUB',
      formats: ['EPUB', 'PDF'],
      pages: 559,
      currentPage: 342,
      rating: 4.9,
      favourite: true,
      reread: true,
      color: '#6B2D25',
      isbn: '9781400031702',
      publisher: 'Vintage Contemporaries',
      publicationDate: '1992-09-16',
      edition: 'Trade Paperback',
      language: 'English',
      tropes: ['Secret Society', 'Unreliable Narrator', 'Academic Rivals'],
      moods: ['Atmospheric', 'Dark & Moody', 'Academic'],
      audiobookAvailable: true,
      catalogueSources: ['Open Library', 'Google Books'],
      verificationStatus: 'verified',
      deletedAt: null,
      dateAdded: 'Dec 02, 2026',
      dateStarted: 'Dec 05, 2026',
      notes: 'Hypnotic prose and autumnal Hampden atmosphere. Richard Papen narrates with chilling detachment.',
      spineData: {
        method: 'Method A (Auto Edition)',
        verifiedAuthentic: true,
        spineColor: '#6B2D25',
        accentColor: '#C29B47',
        textColor: '#FBF8F3',
        editionLabel: 'Vintage Paperback',
        physicalDimensions: { heightMm: 203, widthMm: 132, depthMm: 36, estimated: false },
        dominantColors: ['#6B2D25', '#C29B47', '#241812'],
        updatedAt: new Date().toISOString(),
      },
    },
    {
      id: 'b2',
      title: 'Piranesi',
      author: 'Susanna Clarke',
      series: '',
      genre: 'Fantasy',
      status: 'reading',
      format: 'EPUB',
      formats: ['EPUB'],
      pages: 272,
      currentPage: 190,
      rating: 4.8,
      favourite: true,
      reread: false,
      color: '#3F5765',
      isbn: '9781635575637',
      publisher: 'Bloomsbury Publishing',
      publicationDate: '2020-09-15',
      edition: 'First Hardcover',
      language: 'English',
      tropes: ['Labyrinthine World', 'Solitude', 'Mystery'],
      moods: ['Atmospheric', 'Whimsical', 'Philosophical'],
      audiobookAvailable: true,
      catalogueSources: ['Open Library', 'Google Books'],
      verificationStatus: 'verified',
      deletedAt: null,
      dateAdded: 'Dec 04, 2026',
      dateStarted: 'Dec 06, 2026',
      notes: 'The tides of the House and the albatross statues feel serene and sacred.',
      spineData: {
        method: 'Method A (Auto Edition)',
        verifiedAuthentic: true,
        spineColor: '#3F5765',
        accentColor: '#DCE5EB',
        textColor: '#FBF8F3',
        editionLabel: 'Bloomsbury Hardcover',
        physicalDimensions: { heightMm: 216, widthMm: 140, depthMm: 24, estimated: false },
        dominantColors: ['#3F5765', '#DCE5EB', '#C29B47'],
        updatedAt: new Date().toISOString(),
      },
    },
    {
      id: 'b3',
      title: 'The Shadow of the Wind',
      author: 'Carlos Ruiz Zafón',
      series: 'The Cemetery of Forgotten Books',
      seriesId: 'series_cemetery_of_forgotten_books',
      seriesPosition: '1',
      genre: 'Literary Fiction',
      status: 'completed',
      format: 'PDF',
      formats: ['PDF', 'EPUB'],
      pages: 487,
      currentPage: 487,
      rating: 5.0,
      favourite: true,
      reread: false,
      color: '#7A4E2E',
      isbn: '9780143034902',
      publisher: 'Penguin Books',
      publicationDate: '2004-04-12',
      edition: 'Penguin Paperback',
      language: 'English',
      tropes: ['Bookish Mystery', 'Gothic Barcelona', 'Forbidden Knowledge'],
      moods: ['Atmospheric', 'Melancholic', 'Poetic'],
      audiobookAvailable: true,
      catalogueSources: ['Open Library', 'Google Books'],
      verificationStatus: 'verified',
      deletedAt: null,
      dateAdded: 'Nov 12, 2026',
      dateStarted: 'Nov 14, 2026',
      dateCompleted: 'Dec 01, 2026',
      notes: 'Every book has a soul—the soul of the person who wrote it and of those who read it.',
      spineData: {
        method: 'Method A (Auto Edition)',
        verifiedAuthentic: true,
        spineColor: '#7A4E2E',
        accentColor: '#F1E3BF',
        textColor: '#FBF8F3',
        editionLabel: 'Penguin Paperback',
        physicalDimensions: { heightMm: 198, widthMm: 129, depthMm: 32, estimated: false },
        dominantColors: ['#7A4E2E', '#F1E3BF', '#241812'],
        updatedAt: new Date().toISOString(),
      },
    },
    {
      id: 'b4',
      title: 'Fourth Wing',
      author: 'Rebecca Yarros',
      series: 'The Empyrean',
      seriesId: 'series_the_empyrean',
      seriesPosition: '1',
      genre: 'Romantasy',
      status: 'completed',
      format: 'EPUB',
      formats: ['EPUB', 'M4B'],
      pages: 528,
      currentPage: 528,
      rating: 4.8,
      favourite: true,
      reread: false,
      color: '#2B2320',
      isbn: '9781649374042',
      publisher: 'Entangled: Red Tower Books',
      publicationDate: '2023-05-02',
      edition: 'First Edition Hardcover',
      language: 'English',
      tropes: ['Enemies to Lovers', 'Dragon Riders', 'War College', 'Morally Grey'],
      moods: ['Suspenseful', 'Romantic', 'Fast-Paced'],
      audiobookAvailable: true,
      catalogueSources: ['Open Library', 'Google Books'],
      verificationStatus: 'verified',
      deletedAt: null,
      dateAdded: 'Nov 20, 2026',
      dateStarted: 'Nov 21, 2026',
      dateCompleted: 'Dec 03, 2026',
      notes: 'Basgiath War College, bonded dragons, and crackling tension from chapter one.',
      spineData: {
        method: 'Method A (Auto Edition)',
        verifiedAuthentic: true,
        spineColor: '#2B2320',
        accentColor: '#C29B47',
        textColor: '#F3ECE1',
        editionLabel: 'Red Tower Hardcover',
        physicalDimensions: { heightMm: 235, widthMm: 156, depthMm: 42, estimated: false },
        dominantColors: ['#2B2320', '#C29B47', '#F3ECE1'],
        updatedAt: new Date().toISOString(),
      },
    },
    {
      id: 'b5',
      title: 'Babel',
      author: 'R. F. Kuang',
      series: '',
      genre: 'Dark Academia',
      status: 'tbr',
      format: 'EPUB',
      formats: ['EPUB'],
      pages: 545,
      currentPage: 0,
      rating: 4.6,
      favourite: false,
      reread: false,
      color: '#384F3E',
      isbn: '9780063021426',
      publisher: 'Harper Voyager',
      publicationDate: '2022-08-23',
      edition: 'Hardcover',
      language: 'English',
      tropes: ['Found Family', 'Academic Rivals', 'Silver-working'],
      moods: ['Academic', 'Bittersweet', 'Philosophical'],
      audiobookAvailable: true,
      catalogueSources: ['Open Library'],
      verificationStatus: 'verified',
      deletedAt: null,
      dateAdded: 'Dec 08, 2026',
      notes: 'Translation magic in 1830s Oxford.',
      spineData: {
        method: 'Method A (Auto Edition)',
        verifiedAuthentic: true,
        spineColor: '#384F3E',
        accentColor: '#D6E0D2',
        textColor: '#FBF8F3',
        editionLabel: 'Harper Voyager Hardcover',
        physicalDimensions: { heightMm: 234, widthMm: 155, depthMm: 40, estimated: false },
        dominantColors: ['#384F3E', '#D6E0D2', '#C29B47'],
        updatedAt: new Date().toISOString(),
      },
    },
    {
      id: 'a1',
      title: 'Circe',
      author: 'Madeline Miller',
      series: '',
      genre: 'Fantasy',
      status: 'listening',
      format: 'M4B',
      formats: ['M4B'],
      pages: 393,
      currentPage: 260,
      durationLeft: '2h 18m left',
      rating: 4.9,
      favourite: false,
      reread: false,
      color: '#C29B47',
      isbn: '9780316556347',
      publisher: 'Little, Brown and Company',
      publicationDate: '2018-04-10',
      edition: 'Unabridged Audio',
      language: 'English',
      tropes: ['Mythology Retelling', 'Found Agency', 'Island Exile'],
      moods: ['Poetic', 'Melancholic', 'Atmospheric'],
      audiobookAvailable: true,
      catalogueSources: ['Open Library', 'Google Books'],
      verificationStatus: 'verified',
      deletedAt: null,
      dateAdded: 'Dec 01, 2026',
      dateStarted: 'Dec 09, 2026',
      notes: "Perdita Weeks' narration is extraordinary.",
    },
    {
      id: 'a2',
      title: 'A Gentleman in Moscow',
      author: 'Amor Towles',
      series: '',
      genre: 'Classics',
      status: 'listening',
      format: 'M4A',
      formats: ['M4A'],
      pages: 462,
      currentPage: 145,
      durationLeft: '6h 40m left',
      rating: 4.8,
      favourite: false,
      reread: false,
      color: '#5C4766',
      isbn: '9780670026197',
      publisher: 'Viking',
      publicationDate: '2016-09-06',
      edition: 'Unabridged Audio',
      language: 'English',
      tropes: ['Found Family', 'Hotel Sanctuary', 'Historical'],
      moods: ['Heartwarming', 'Cozy', 'Philosophical'],
      audiobookAvailable: true,
      catalogueSources: ['Open Library'],
      verificationStatus: 'verified',
      deletedAt: null,
      dateAdded: 'Dec 07, 2026',
      dateStarted: 'Dec 11, 2026',
      notes: 'Warm, witty, and comforting.',
    },
  ];

  const initialShelves: Bookshelf[] = [
    {
      id: 's1',
      name: 'Autumn Dark Academia',
      desc: '3-tier walnut bookcase · Candlelit study',
      icon: '🕯️',
      layout: 'normal',
      light: 'strip',
      woodFinish: 'walnut',
      tiers: [
        { bookIds: ['b1', 'b4'], stackIds: ['b5'], decor: { type: 'candle', scale: 100 } },
        { bookIds: ['b3', 'b2'], stackIds: [], decor: { type: 'plant', scale: 105 } },
        { bookIds: ['a1', 'a2'], stackIds: [], decor: { type: 'rider', scale: 100 } },
      ],
      bookIds: ['b1', 'b4', 'b5', 'b3', 'b2', 'a1', 'a2'],
    },
    {
      id: 's2',
      name: 'Dreamlike Worlds',
      desc: 'Labyrinths, myth & folklore',
      icon: '🌿',
      layout: 'normal',
      light: 'fairy',
      woodFinish: 'oak',
      tiers: [
        { bookIds: ['b2', 'a1'], stackIds: ['b3'], decor: { type: 'bust', scale: 100 } },
        { bookIds: ['b1', 'b5'], stackIds: [], decor: { type: 'cat', scale: 100 } },
      ],
      bookIds: ['b2', 'a1', 'b3', 'b1', 'b5'],
    },
  ];

  const initialFollowed: FollowedItem[] = [
    {
      id: 'series_the_empyrean',
      kind: 'series',
      name: 'The Empyrean',
      author: 'Rebecca Yarros',
      notifyOnRelease: true,
      followedAt: '2026-12-10T10:00:00Z',
      nextConfirmedRelease: {
        title: 'Onyx Storm',
        releaseDate: '2025-01-21',
        status: 'Published',
      },
    },
    {
      id: 'author_rf_kuang',
      kind: 'author',
      name: 'R. F. Kuang',
      notifyOnRelease: true,
      followedAt: '2026-12-12T14:20:00Z',
      nextConfirmedRelease: {
        title: 'Katabasis',
        releaseDate: '2025-08-26',
        status: 'Published',
      },
    },
  ];

  return {
    accountId,
    user: {
      name: 'Anisha',
      email: accountId,
      avatar: '🦉',
      bio: 'Collecting rainy-afternoon classics, annotated paperbacks, and late-night audiobooks.',
    },
    books: initialBooks,
    shelves: initialShelves,
    bookHeights: { b1: 104, b2: 92, b3: 100, b4: 108, b5: 106, a1: 94, a2: 98 },
    bookPoses: { b5: 'stack', a2: 'slant' },
    hybridFlipped: { b1: true, b3: true, b2: true, b4: true },
    frozenBookIds: {},
    followed: initialFollowed,
    discoveryHistory: [
      {
        id: 'dh_1',
        query: 'The Empyrean series reading order',
        mode: 'Series',
        timestamp: '2026-12-15T18:10:00Z',
        resultCount: 3,
        topTitle: 'Fourth Wing',
      },
    ],
    weekDays: [
      { day: 'Mon', date: 14, opened: true },
      { day: 'Tue', date: 15, opened: true },
      { day: 'Wed', date: 16, opened: true },
      { day: 'Thu', date: 17, opened: false },
      { day: 'Fri', date: 18, opened: true },
      { day: 'Sat', date: 19, opened: true },
      { day: 'Sun', date: 20, opened: false },
    ],
    annualGoal: 40,
    lastSyncedAt: new Date().toISOString(),
  };
}

function readDb(): PersistedDatabase {
  ensureDataDir();
  if (!fs.existsSync(DB_FILE)) {
    const seeded: PersistedDatabase = {
      sharedSeriesCatalog: {},
      accounts: {
        'anisha@booklynn.app': createSeedAccount('anisha@booklynn.app'),
      },
    };
    writeDb(seeded);
    return seeded;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    return JSON.parse(raw) as PersistedDatabase;
  } catch {
    return {
      sharedSeriesCatalog: {},
      accounts: {
        'anisha@booklynn.app': createSeedAccount('anisha@booklynn.app'),
      },
    };
  }
}

function writeDb(db: PersistedDatabase): void {
  ensureDataDir();
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf-8');
  fs.renameSync(tmpFile, DB_FILE);
}

export function getAccountState(accountId: string): ReadingAccountState {
  const safeId = (accountId || 'anisha@booklynn.app').trim().toLowerCase();
  const db = readDb();
  if (!db.accounts[safeId]) {
    db.accounts[safeId] = createSeedAccount(safeId);
    writeDb(db);
  }
  return db.accounts[safeId];
}

export function saveAccountState(accountId: string, nextState: ReadingAccountState): ReadingAccountState {
  const safeId = (accountId || 'anisha@booklynn.app').trim().toLowerCase();
  const db = readDb();
  const updated: ReadingAccountState = {
    ...nextState,
    accountId: safeId,
    lastSyncedAt: new Date().toISOString(),
  };
  db.accounts[safeId] = updated;
  writeDb(db);
  return updated;
}

export function getCachedSeries(seriesKey: string): SeriesDetailRecord | null {
  const db = readDb();
  const normalized = seriesKey.trim().toLowerCase();
  return (
    db.sharedSeriesCatalog[normalized] ||
    Object.values(db.sharedSeriesCatalog).find(
      (s) => s.id.toLowerCase() === normalized || s.name.toLowerCase() === normalized
    ) ||
    null
  );
}

export function saveCachedSeries(series: SeriesDetailRecord): void {
  const db = readDb();
  const key = series.name.trim().toLowerCase();
  db.sharedSeriesCatalog[key] = series;
  db.sharedSeriesCatalog[series.id.toLowerCase()] = series;
  writeDb(db);
}

export function listCachedSeries(): SeriesDetailRecord[] {
  const db = readDb();
  const unique = new Map<string, SeriesDetailRecord>();
  for (const s of Object.values(db.sharedSeriesCatalog)) {
    unique.set(s.id, s);
  }
  return Array.from(unique.values());
}

export function appendDiscoveryHistory(accountId: string, entry: DiscoveryHistoryEntry): void {
  const acc = getAccountState(accountId);
  acc.discoveryHistory = [entry, ...(acc.discoveryHistory || [])].slice(0, 25);
  saveAccountState(accountId, acc);
}
