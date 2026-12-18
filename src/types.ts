export type BookStatus = 'reading' | 'tbr' | 'completed' | 'onhold' | 'dnf' | 'listening';

export type BookFormat = 'PDF' | 'EPUB' | 'M4B' | 'M4A' | 'MP3' | 'TXT' | 'WORD';

export type SpineSourceMethod = 'Method A (Auto Edition)' | 'Method B (Spine Photo)' | 'Method C (Image Upload)' | 'Method D (Designed Spine)';

export interface SpineAcquisitionData {
  method: SpineSourceMethod;
  verifiedAuthentic: boolean;
  spineColor: string;
  accentColor: string;
  textColor: string;
  editionLabel: string;
  spineImageUrl?: string | null;
  physicalDimensions: {
    heightMm: number;
    widthMm: number;
    depthMm: number;
    estimated: boolean;
  };
  dominantColors: string[];
  updatedAt: string;
}

export interface BookRecord {
  importKey?: string;
  importModified?: number;
  id: string;
  title: string;
  author: string;
  series?: string;
  seriesId?: string;
  seriesPosition?: string;
  genre: string;
  status: BookStatus;
  format: BookFormat;
  formats: BookFormat[];
  pages: number;
  currentPage: number;
  rating: number;
  score100?: number;
  spice?: number;
  fluff?: number;
  tears?: number;
  humour?: number;
  recommendation?: string;
  favourite: boolean;
  reread: boolean;
  wouldReread?: 'Yes' | 'No';
  color: string;
  coverUrl?: string | null;
  backCoverText?: string | null;
  isbn?: string | null;
  publisher?: string | null;
  publicationDate?: string | null;
  edition?: string | null;
  language?: string | null;
  tropes?: string[];
  moods?: string[];
  audiobookAvailable?: boolean;
  durationLeft?: string;
  catalogueSources?: string[];
  verificationStatus?: 'verified' | 'partial' | 'unverified';
  spineData?: SpineAcquisitionData;
  deletedAt: number | null;
  dateAdded?: string;
  dateStarted?: string;
  dateCompleted?: string;
  notes: string;
  userReview?: string;
  annotations?: string[];
  bookmarks?: number[];
  highlights?: Array<{ page: number; text: string; color: string }>;
  timeline?: Array<{ label: string; date: string }>;
}

export type ShelfMode = 'covers' | 'spines' | 'hybrid';
export type BookPose = 'vertical' | 'stack' | 'slant';
export type DecorType = 'plant' | 'candle' | 'bust' | 'cat' | 'globe' | 'rider';

export interface ShelfTier {
  bookIds: string[];
  stackIds: string[];
  decor: { type: DecorType; scale: number } | null;
}

export interface Bookshelf {
  id: string;
  name: string;
  desc: string;
  icon: string;
  layout: 'normal' | 'gallery' | 'compact';
  light: 'none' | 'strip' | 'fairy';
  woodFinish?: 'walnut' | 'oak' | 'mahogany' | 'espresso';
  seriesId?: string;
  tiers: ShelfTier[];
  bookIds: string[];
}

export interface SeriesBookEntry {
  id: string;
  title: string;
  author: string;
  seriesPosition: string;
  numericOrder: number;
  publicationOrder: number;
  chronologicalOrder: number;
  category: 'main' | 'novella' | 'prequel' | 'spinoff' | 'companion' | 'bonus';
  publicationStatus: 'Published' | 'Upcoming (Confirmed)' | 'Announced';
  publicationDate: string | null;
  isbn: string | null;
  publisher: string | null;
  edition: string | null;
  language: string | null;
  pageCount: number | null;
  description: string | null;
  genre: string;
  tropes: string[];
  coverUrl: string | null;
  spineColor: string;
  accentColor: string;
  audiobookAvailable: boolean;
  catalogueSources: string[];
  verificationStatus: 'verified' | 'partial' | 'unverified';
}

export interface RelatedSeriesRef {
  id: string;
  name: string;
  author: string;
  relationship: string;
  description: string;
}

export interface SeriesDetailRecord {
  id: string;
  name: string;
  authors: string[];
  description: string;
  publicationStatus: 'Ongoing' | 'Completed' | 'Upcoming' | 'Unknown';
  totalKnownBooks: number;
  books: SeriesBookEntry[];
  relatedSeries: RelatedSeriesRef[];
  preferredEditionCollection: {
    name: string;
    publisher: string | null;
    format: string;
    trimSizeMm: { height: number; width: number };
    spinePalette: string[];
  };
  catalogueSources: string[];
  verificationStatus: 'verified' | 'partial' | 'unverified';
  lastUpdated: string;
}

export interface DiscoveredBookResult {
  id: string;
  title: string;
  author: string;
  description: string | null;
  isbn: string | null;
  publicationDate: string | null;
  publisher: string | null;
  edition: string | null;
  language: string | null;
  genre: string;
  tropes: string[];
  pageCount: number | null;
  coverUrl: string | null;
  backCoverSummary: string | null;
  spineColor: string;
  accentColor: string;
  seriesName: string | null;
  seriesPosition: string | null;
  relatedBooks: string[];
  audiobookAvailable: boolean;
  catalogueSources: string[];
  verificationStatus: 'verified' | 'partial' | 'unverified';
  recommendationReason?: string;
}

export interface DiscoveryIntentAction {
  type: 'none' | 'series_lookup' | 'add_missing_tbr' | 'create_series_shelf' | 'find_similar' | 'next_read' | 'match_spines';
  targetSeries?: string;
  targetBook?: string;
  summary: string;
}

export interface FollowedItem {
  id: string;
  kind: 'series' | 'author';
  name: string;
  author?: string;
  notifyOnRelease: boolean;
  followedAt: string;
  nextConfirmedRelease?: {
    title: string;
    releaseDate: string | null;
    status: string;
  } | null;
}

export interface DiscoveryHistoryEntry {
  id: string;
  query: string;
  mode: string;
  timestamp: string;
  resultCount: number;
  topTitle?: string;
}

export interface UserProfile {
  name: string;
  email: string;
  avatar: string;
  bio: string;
}

export interface ReadingAccountState {
  accountId: string;
  user: UserProfile;
  books: BookRecord[];
  shelves: Bookshelf[];
  bookHeights: Record<string, number>;
  bookPoses: Record<string, BookPose>;
  hybridFlipped: Record<string, boolean>;
  frozenBookIds: Record<string, boolean>;
  followed: FollowedItem[];
  discoveryHistory: DiscoveryHistoryEntry[];
  weekDays: Array<{ day: string; date: number; opened: boolean }>;
  annualGoal: number;
  lastSyncedAt: string;
}
