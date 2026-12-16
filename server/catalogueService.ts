import type { DiscoveredBookResult } from '../src/types.ts';

const SPINE_PALETTE = ['#6B2D25', '#384F3E', '#7A4E2E', '#3F5765', '#5C4766', '#2B2320', '#8C6239'];

export function pickDeterministicPalette(seed: string): { spineColor: string; accentColor: string } {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  const spineColor = SPINE_PALETTE[hash % SPINE_PALETTE.length];
  const accentPalette = ['#C29B47', '#F1E3BF', '#D6E0D2', '#DCE5EB', '#E8CCC4'];
  const accentColor = accentPalette[hash % accentPalette.length];
  return { spineColor, accentColor };
}

function normalizeIsbn(raw?: string[] | string | null): string | null {
  if (!raw) return null;
  const list = Array.isArray(raw) ? raw : [raw];
  const isbn13 = list.find((v) => v && v.replace(/[^0-9Xx]/g, '').length === 13);
  if (isbn13) return isbn13.replace(/[^0-9Xx]/g, '');
  const isbn10 = list.find((v) => v && v.replace(/[^0-9Xx]/g, '').length === 10);
  return isbn10 ? isbn10.replace(/[^0-9Xx]/g, '') : null;
}

async function fetchWithTimeout(url: string, timeoutMs = 6000): Promise<Response | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    return res.ok ? res : null;
  } catch {
    clearTimeout(timer);
    return null;
  }
}

export async function searchOpenLibrary(query: string, limit = 8): Promise<DiscoveredBookResult[]> {
  const clean = query.trim();
  if (!clean) return [];
  const isIsbn = /^[0-9Xx-]{10,17}$/.test(clean.replace(/\s+/g, ''));
  const url = isIsbn
    ? `https://openlibrary.org/search.json?isbn=${encodeURIComponent(clean.replace(/[^0-9Xx]/g, ''))}&limit=${limit}`
    : `https://openlibrary.org/search.json?q=${encodeURIComponent(clean)}&limit=${limit}`;

  const res = await fetchWithTimeout(url);
  if (!res) return [];
  try {
    const data = (await res.json()) as { docs?: Array<Record<string, unknown>> };
    const docs = data.docs || [];
    return docs
      .filter((d) => typeof d.title === 'string' && d.title.trim().length > 0)
      .map((d, idx) => {
        const title = String(d.title).trim();
        const authors = Array.isArray(d.author_name) ? d.author_name.map(String) : [];
        const author = authors[0] || 'Unknown Author';
        const isbn = normalizeIsbn(d.isbn as string[] | undefined);
        const coverId = typeof d.cover_i === 'number' ? d.cover_i : null;
        const coverUrl = coverId
          ? `https://covers.openlibrary.org/b/id/${coverId}-L.jpg`
          : isbn
            ? `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg`
            : null;
        const subjects = Array.isArray(d.subject) ? d.subject.slice(0, 6).map(String) : [];
        const firstSentence = Array.isArray(d.first_sentence)
          ? String(d.first_sentence[0] || '')
          : typeof d.first_sentence === 'string'
            ? d.first_sentence
            : null;
        const { spineColor, accentColor } = pickDeterministicPalette(`${title}:${author}`);
        const pubYear = d.first_publish_year ? String(d.first_publish_year) : null;
        const publishers = Array.isArray(d.publisher) ? d.publisher.map(String) : [];
        const languages = Array.isArray(d.language) ? d.language.map(String) : [];
        const pages = typeof d.number_of_pages_median === 'number' ? d.number_of_pages_median : null;

        return {
          id: `ol_${isbn || d.key || idx}_${Date.now()}`,
          title,
          author,
          description: firstSentence || null,
          isbn,
          publicationDate: pubYear,
          publisher: publishers[0] || null,
          edition: d.edition_count ? `${d.edition_count} known editions` : null,
          language: languages[0] ? languages[0].toUpperCase() : null,
          genre: subjects[0] || 'Fiction',
          tropes: subjects.slice(1, 5),
          pageCount: pages,
          coverUrl,
          backCoverSummary: firstSentence || null,
          spineColor,
          accentColor,
          seriesName: null,
          seriesPosition: null,
          relatedBooks: [],
          audiobookAvailable: Boolean(d.ebook_access === 'public' || (d.edition_count && Number(d.edition_count) > 3)),
          catalogueSources: ['Open Library'],
          verificationStatus: isbn || coverUrl ? 'verified' : 'partial',
        };
      });
  } catch {
    return [];
  }
}

export async function searchGoogleBooks(query: string, limit = 8): Promise<DiscoveredBookResult[]> {
  const clean = query.trim();
  if (!clean) return [];
  const isIsbn = /^[0-9Xx-]{10,17}$/.test(clean.replace(/\s+/g, ''));
  const qParam = isIsbn ? `isbn:${clean.replace(/[^0-9Xx]/g, '')}` : clean;
  const url = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(qParam)}&maxResults=${limit}`;

  const res = await fetchWithTimeout(url);
  if (!res) return [];
  try {
    const data = (await res.json()) as { items?: Array<{ id: string; volumeInfo?: Record<string, unknown>; saleInfo?: Record<string, unknown> }> };
    const items = data.items || [];
    return items
      .filter((item) => item.volumeInfo && typeof item.volumeInfo.title === 'string')
      .map((item) => {
        const info = item.volumeInfo!;
        const title = String(info.title).trim();
        const authors = Array.isArray(info.authors) ? info.authors.map(String) : [];
        const author = authors[0] || 'Unknown Author';
        const identifiers = Array.isArray(info.industryIdentifiers)
          ? (info.industryIdentifiers as Array<{ type?: string; identifier?: string }>)
          : [];
        const isbn13 = identifiers.find((x) => x.type === 'ISBN_13')?.identifier;
        const isbn10 = identifiers.find((x) => x.type === 'ISBN_10')?.identifier;
        const isbn = isbn13 || isbn10 || null;
        const imageLinks = (info.imageLinks as Record<string, string> | undefined) || {};
        const rawCover = imageLinks.thumbnail || imageLinks.smallThumbnail || null;
        const coverUrl = rawCover ? rawCover.replace(/^http:\/\//i, 'https://') : null;
        const categories = Array.isArray(info.categories) ? info.categories.map(String) : [];
        const { spineColor, accentColor } = pickDeterministicPalette(`${title}:${author}`);

        return {
          id: `gb_${item.id}`,
          title,
          author,
          description: typeof info.description === 'string' ? info.description : null,
          isbn,
          publicationDate: typeof info.publishedDate === 'string' ? info.publishedDate : null,
          publisher: typeof info.publisher === 'string' ? info.publisher : null,
          edition: typeof info.printType === 'string' ? info.printType : null,
          language: typeof info.language === 'string' ? info.language.toUpperCase() : null,
          genre: categories[0] || 'Fiction',
          tropes: categories.slice(1, 4),
          pageCount: typeof info.pageCount === 'number' ? info.pageCount : null,
          coverUrl,
          backCoverSummary: typeof info.description === 'string' ? info.description.slice(0, 320) : null,
          spineColor,
          accentColor,
          seriesName: null,
          seriesPosition: null,
          relatedBooks: [],
          audiobookAvailable: Boolean(info.readingModes && (info.readingModes as Record<string, unknown>).text),
          catalogueSources: ['Google Books'],
          verificationStatus: isbn || coverUrl ? 'verified' : 'partial',
        };
      });
  } catch {
    return [];
  }
}

export async function searchCatalogueCombined(query: string, limit = 8): Promise<DiscoveredBookResult[]> {
  const [gbResults, olResults] = await Promise.all([
    searchGoogleBooks(query, limit),
    searchOpenLibrary(query, limit),
  ]);

  const merged = new Map<string, DiscoveredBookResult>();
  const makeKey = (b: DiscoveredBookResult) =>
    `${b.title.toLowerCase().replace(/[^a-z0-9]/g, '')}::${b.author.toLowerCase().replace(/[^a-z0-9]/g, '')}`;

  for (const item of [...gbResults, ...olResults]) {
    const key = makeKey(item);
    const existing = merged.get(key);
    if (!existing) {
      merged.set(key, item);
    } else {
      merged.set(key, {
        ...existing,
        description: existing.description || item.description,
        isbn: existing.isbn || item.isbn,
        publicationDate: existing.publicationDate || item.publicationDate,
        publisher: existing.publisher || item.publisher,
        edition: existing.edition || item.edition,
        language: existing.language || item.language,
        pageCount: existing.pageCount || item.pageCount,
        coverUrl: existing.coverUrl || item.coverUrl,
        backCoverSummary: existing.backCoverSummary || item.backCoverSummary,
        tropes: Array.from(new Set([...existing.tropes, ...item.tropes])).slice(0, 6),
        audiobookAvailable: existing.audiobookAvailable || item.audiobookAvailable,
        catalogueSources: Array.from(new Set([...existing.catalogueSources, ...item.catalogueSources])),
        verificationStatus: existing.isbn || item.isbn ? 'verified' : existing.verificationStatus,
      });
    }
  }

  return Array.from(merged.values()).slice(0, limit);
}
