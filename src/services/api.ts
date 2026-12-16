import type {
  BookRecord,
  DiscoveredBookResult,
  DiscoveryIntentAction,
  FollowedItem,
  ReadingAccountState,
  SeriesDetailRecord,
  SpineAcquisitionData,
} from '../types.ts';

function headersForAccount(accountId: string): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    'x-booklynn-account': accountId,
  };
}

export async function fetchSyncedState(accountId: string): Promise<{
  state: ReadingAccountState;
  seriesCatalog: SeriesDetailRecord[];
}> {
  const res = await fetch(`/api/sync?accountId=${encodeURIComponent(accountId)}`, {
    headers: { 'x-booklynn-account': accountId },
  });
  if (!res.ok) throw new Error('Failed to load synchronized Booklynn state.');
  return (await res.json()) as { state: ReadingAccountState; seriesCatalog: SeriesDetailRecord[] };
}

export async function pushSyncedState(accountId: string, state: ReadingAccountState): Promise<ReadingAccountState> {
  const res = await fetch('/api/sync', {
    method: 'POST',
    headers: headersForAccount(accountId),
    body: JSON.stringify({ accountId, state }),
  });
  if (!res.ok) throw new Error('Sync failed.');
  const data = (await res.json()) as { state: ReadingAccountState };
  return data.state;
}

export async function searchDiscoverApi(params: {
  accountId: string;
  query: string;
  mode: string;
}): Promise<{
  results: DiscoveredBookResult[];
  intentAction: DiscoveryIntentAction;
  groundingNote: string | null;
  sources: string[];
}> {
  const res = await fetch('/api/discover/search', {
    method: 'POST',
    headers: headersForAccount(params.accountId),
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Discovery search failed.');
  return data;
}

export async function recognizeCoverApi(params: {
  accountId: string;
  imageBase64: string;
  mimeType: string;
}): Promise<{
  detectedTitle: string | null;
  detectedAuthor: string | null;
  detectedEdition: string | null;
  confidence: string;
  results: DiscoveredBookResult[];
}> {
  const res = await fetch('/api/discover/cover-recognize', {
    method: 'POST',
    headers: headersForAccount(params.accountId),
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Cover recognition failed.');
  return data;
}

export async function discoverSeriesApi(params: {
  accountId: string;
  seriesName?: string;
  bookTitle?: string;
  author?: string;
  forceRefresh?: boolean;
}): Promise<{ series: SeriesDetailRecord | null; isStandalone?: boolean; fromCache?: boolean }> {
  const res = await fetch('/api/discover/series', {
    method: 'POST',
    headers: headersForAccount(params.accountId),
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Series discovery failed.');
  return data;
}

export async function fetchRecommendationsApi(params: {
  accountId: string;
  books: BookRecord[];
}): Promise<{ recommendations: DiscoveredBookResult[]; preferenceSummary: string }> {
  const res = await fetch('/api/discover/recommendations', {
    method: 'POST',
    headers: headersForAccount(params.accountId),
    body: JSON.stringify({ books: params.books }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Could not fetch AI recommendations.');
  return data;
}

export async function acquireR02SpineApi(params: {
  accountId: string;
  title: string;
  author: string;
  isbn?: string | null;
  pageCount?: number | null;
  edition?: string | null;
  imageBase64?: string | null;
  mimeType?: string | null;
  sourceMethod?: 'auto' | 'photo' | 'upload' | 'designed';
  fallbackColor?: string;
}): Promise<SpineAcquisitionData> {
  const res = await fetch('/api/discover/r02-spine', {
    method: 'POST',
    headers: headersForAccount(params.accountId),
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'R02 spine acquisition failed.');
  return data.spineData as SpineAcquisitionData;
}

export async function refreshUpcomingReleasesApi(accountId: string): Promise<FollowedItem[]> {
  const res = await fetch('/api/discover/upcoming-refresh', {
    method: 'POST',
    headers: headersForAccount(accountId),
    body: JSON.stringify({ accountId }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to refresh upcoming releases.');
  return data.followed as FollowedItem[];
}
