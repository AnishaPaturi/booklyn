import { GoogleGenAI } from '@google/genai';
import type {
  BookRecord,
  DiscoveredBookResult,
  DiscoveryIntentAction,
  SeriesDetailRecord,
  SpineAcquisitionData,
} from '../src/types.ts';
import { pickDeterministicPalette, searchCatalogueCombined } from './catalogueService.ts';

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function slugifyId(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
}

function extractUrlCitations(interaction: { steps?: Array<Record<string, unknown>> }): string[] {
  const urls: string[] = [];
  for (const step of interaction.steps ?? []) {
    if (step.type === 'model_output' && Array.isArray(step.content)) {
      for (const block of step.content as Array<Record<string, unknown>>) {
        if (block.type === 'text' && Array.isArray(block.annotations)) {
          for (const ann of block.annotations as Array<Record<string, unknown>>) {
            if (ann.type === 'url_citation' && typeof ann.url === 'string') {
              urls.push(ann.url);
            }
          }
        }
      }
    }
  }
  return Array.from(new Set(urls)).slice(0, 6);
}

export async function discoverBooksWithAI(params: {
  query: string;
  mode: string;
  libraryBooks: BookRecord[];
}): Promise<{
  results: DiscoveredBookResult[];
  intentAction: DiscoveryIntentAction;
  groundingNote: string | null;
  sources: string[];
}> {
  const { query, mode, libraryBooks } = params;
  const ai = getAiClient();

  // Always start with direct real catalogue query when query looks like a title/author/ISBN
  const rawCatalogue = await searchCatalogueCombined(query, 6);

  if (!ai) {
    return {
      results: rawCatalogue,
      intentAction: {
        type: 'none',
        summary: 'Catalogue results retrieved from Open Library & Google Books.',
      },
      groundingNote: rawCatalogue.length
        ? 'Live catalogue lookup active (Gemini AI enrichment awaits GEMINI_API_KEY).'
        : 'No matching catalogue titles found.',
      sources: ['Open Library', 'Google Books'],
    };
  }

  try {
    // Step 1: Use Gemini with Google Search grounding to handle natural-language queries, tropes, character names, similar books, and series identification
    const librarySummary = libraryBooks
      .filter((b) => !b.deletedAt)
      .slice(0, 12)
      .map((b) => `${b.title} by ${b.author} (${b.status}, ★${b.rating}, ${b.genre})`)
      .join('; ');

    const groundedTurn = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      tools: [{ type: 'google_search' }],
      system_instruction:
        'You are Booklynn Catalogue Intelligence. Retrieve only REAL, published or officially confirmed books and series information. Never invent titles, ISBNs, publishers, or release dates. If any detail is unknown or unverified, explicitly say so.',
      input: `User discovery mode: "${mode}". Query: "${query}".
User's current library context: ${librarySummary || 'Empty library'}.
Catalogue hits already found: ${rawCatalogue.map((r) => `${r.title} by ${r.author} (ISBN: ${r.isbn || 'unknown'})`).join(' | ') || 'None'}.
Identify:
1. Whether this query is a command/action (e.g. "Add all missing books from this series to my TBR", "Create a bookshelf containing this entire series", "Find the next book I should read", "Find matching editions and spines", "Find all books in a series", "Find books similar to X").
2. Up to 6 real, verified matching books with exact Title, Author, Series Name (if part of a series), Series Position (e.g. "1", "0.5", "2.5"), Genre, key Tropes, Audiobook availability, and brief reason/summary.`,
      store: false,
    });

    const groundedUrls = extractUrlCitations(groundedTurn as unknown as { steps?: Array<Record<string, unknown>> });

    // Step 2: Consolidate into strict JSON structure
    const structured = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      input: `Consolidate the following verified book discovery findings into strict JSON. Do not fabricate any ISBN, page count, or date that is not confirmed.

Findings:
${groundedTurn.output_text || ''}

Raw catalogue data:
${JSON.stringify(
  rawCatalogue.map((r) => ({
    title: r.title,
    author: r.author,
    isbn: r.isbn,
    publisher: r.publisher,
    publicationDate: r.publicationDate,
    pageCount: r.pageCount,
    genre: r.genre,
  }))
)}`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            intentAction: {
              type: 'object',
              properties: {
                type: {
                  type: 'string',
                  enum: [
                    'none',
                    'series_lookup',
                    'add_missing_tbr',
                    'create_series_shelf',
                    'find_similar',
                    'next_read',
                    'match_spines',
                  ],
                },
                targetSeries: { type: 'string' },
                targetBook: { type: 'string' },
                summary: { type: 'string' },
              },
              required: ['type', 'summary'],
            },
            books: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  author: { type: 'string' },
                  seriesName: { type: 'string' },
                  seriesPosition: { type: 'string' },
                  genre: { type: 'string' },
                  tropes: { type: 'array', items: { type: 'string' } },
                  description: { type: 'string' },
                  audiobookAvailable: { type: 'boolean' },
                  relatedBooks: { type: 'array', items: { type: 'string' } },
                  reason: { type: 'string' },
                },
                required: ['title', 'author', 'genre'],
              },
            },
          },
          required: ['intentAction', 'books'],
        },
      },
    });

    const parsed = JSON.parse(structured.output_text || '{}') as {
      intentAction?: DiscoveryIntentAction;
      books?: Array<{
        title: string;
        author: string;
        seriesName?: string;
        seriesPosition?: string;
        genre: string;
        tropes?: string[];
        description?: string;
        audiobookAvailable?: boolean;
        relatedBooks?: string[];
        reason?: string;
      }>;
    };

    const aiBooks = parsed.books || [];
    // Enrich each AI-identified real book with live Open Library / Google Books lookup so covers, ISBNs, publishers, and page counts are 100% authentic
    const enrichedResults = await Promise.all(
      aiBooks.slice(0, 6).map(async (item, idx) => {
        const directMatch = rawCatalogue.find(
          (r) => r.title.toLowerCase().includes(item.title.toLowerCase()) || item.title.toLowerCase().includes(r.title.toLowerCase())
        );
        const fetched = directMatch ? [directMatch] : await searchCatalogueCombined(`${item.title} ${item.author}`, 2);
        const cat = fetched[0];
        const { spineColor, accentColor } = pickDeterministicPalette(`${item.title}:${item.author}`);

        return {
          id: cat?.id || `disc_${slugifyId(item.title)}_${idx}`,
          title: cat?.title || item.title,
          author: cat?.author || item.author,
          description: cat?.description || item.description || null,
          isbn: cat?.isbn || null,
          publicationDate: cat?.publicationDate || null,
          publisher: cat?.publisher || null,
          edition: cat?.edition || null,
          language: cat?.language || 'EN',
          genre: item.genre || cat?.genre || 'Fiction',
          tropes: Array.from(new Set([...(item.tropes || []), ...(cat?.tropes || [])])).slice(0, 6),
          pageCount: cat?.pageCount || null,
          coverUrl: cat?.coverUrl || null,
          backCoverSummary: cat?.backCoverSummary || item.description || null,
          spineColor: cat?.spineColor || spineColor,
          accentColor: cat?.accentColor || accentColor,
          seriesName: item.seriesName && item.seriesName.trim() ? item.seriesName.trim() : null,
          seriesPosition: item.seriesPosition && item.seriesPosition.trim() ? item.seriesPosition.trim() : null,
          relatedBooks: item.relatedBooks || [],
          audiobookAvailable: Boolean(item.audiobookAvailable ?? cat?.audiobookAvailable),
          catalogueSources: Array.from(new Set([...(cat?.catalogueSources || []), 'Gemini Catalogue AI'])),
          verificationStatus: cat?.isbn || cat?.coverUrl ? 'verified' : cat ? 'partial' : 'partial',
          recommendationReason: item.reason,
        } satisfies DiscoveredBookResult;
      })
    );

    const combinedFinal = enrichedResults.length ? enrichedResults : rawCatalogue;
    return {
      results: combinedFinal,
      intentAction: parsed.intentAction || { type: 'none', summary: 'Discovery results ready.' },
      groundingNote: groundedTurn.output_text ? groundedTurn.output_text.slice(0, 260) : null,
      sources: Array.from(new Set(['Open Library', 'Google Books', ...groundedUrls])),
    };
  } catch (err) {
    console.error('Gemini discovery fallback:', err);
    return {
      results: rawCatalogue,
      intentAction: { type: 'none', summary: 'Retrieved from Open Library & Google Books.' },
      groundingNote: null,
      sources: ['Open Library', 'Google Books'],
    };
  }
}

export async function recognizeBookCoverWithAI(params: {
  imageBase64: string;
  mimeType: string;
}): Promise<{
  detectedTitle: string | null;
  detectedAuthor: string | null;
  detectedEdition: string | null;
  confidence: string;
  results: DiscoveredBookResult[];
}> {
  const ai = getAiClient();
  if (!ai) {
    return {
      detectedTitle: null,
      detectedAuthor: null,
      detectedEdition: null,
      confidence: 'unavailable',
      results: [],
    };
  }

  try {
    const cleanBase64 = params.imageBase64.replace(/^data:[^;]+;base64,/, '');
    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      input: [
        {
          type: 'image',
          mime_type: params.mimeType || 'image/jpeg',
          data: cleanBase64,
        },
        {
          type: 'text',
          text: 'Identify the book shown in this cover image. Extract the exact visible Title, Author, Series Name (if visible), Edition notes, and ISBN if visible. Return strictly JSON.',
        },
      ],
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            author: { type: 'string' },
            edition: { type: 'string' },
            isbn: { type: 'string' },
            confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
          },
          required: ['title', 'confidence'],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text || '{}') as {
      title?: string;
      author?: string;
      edition?: string;
      isbn?: string;
      confidence?: string;
    };

    const searchQ = parsed.isbn || `${parsed.title || ''} ${parsed.author || ''}`.trim();
    const results = searchQ ? await searchCatalogueCombined(searchQ, 5) : [];

    return {
      detectedTitle: parsed.title || null,
      detectedAuthor: parsed.author || null,
      detectedEdition: parsed.edition || null,
      confidence: parsed.confidence || 'medium',
      results,
    };
  } catch (err) {
    console.error('Cover recognition fallback:', err);
    return {
      detectedTitle: null,
      detectedAuthor: null,
      detectedEdition: null,
      confidence: 'unavailable',
      results: [],
    };
  }
}

async function buildCatalogueSeriesFallback(params: {
  seriesName?: string;
  bookTitle?: string;
  author?: string;
}): Promise<SeriesDetailRecord | null> {
  const seedQuery = `${params.seriesName || params.bookTitle || ''} ${params.author || ''}`.trim();
  if (!seedQuery) return null;
  const hits = await searchCatalogueCombined(seedQuery, 8);
  if (!hits.length) return null;
  const inferredName = params.seriesName || `${hits[0].title} Series`;
  return {
    id: `series_${slugifyId(inferredName)}`,
    name: inferredName,
    authors: Array.from(new Set(hits.map((h) => h.author))),
    description: hits[0].description || `Catalogue matches for ${inferredName}.`,
    publicationStatus: 'Unknown',
    totalKnownBooks: hits.length,
    books: hits.map((h, i) => ({
      id: `sb_${slugifyId(h.title)}_${i}`,
      title: h.title,
      author: h.author,
      seriesPosition: String(i + 1),
      numericOrder: i + 1,
      publicationOrder: i + 1,
      chronologicalOrder: i + 1,
      category: 'main',
      publicationStatus: 'Published',
      publicationDate: h.publicationDate,
      isbn: h.isbn,
      publisher: h.publisher,
      edition: h.edition,
      language: h.language,
      pageCount: h.pageCount,
      description: h.description,
      genre: h.genre,
      tropes: h.tropes,
      coverUrl: h.coverUrl,
      spineColor: h.spineColor,
      accentColor: h.accentColor,
      audiobookAvailable: h.audiobookAvailable,
      catalogueSources: h.catalogueSources,
      verificationStatus: h.verificationStatus,
    })),
    relatedSeries: [],
    preferredEditionCollection: {
      name: `${hits[0].publisher || 'Standard'} Edition Collection`,
      publisher: hits[0].publisher,
      format: 'Hardcover / Paperback',
      trimSizeMm: { height: 228, width: 152 },
      spinePalette: hits.slice(0, 4).map((h) => h.spineColor),
    },
    catalogueSources: ['Open Library', 'Google Books'],
    verificationStatus: 'partial',
    lastUpdated: new Date().toISOString(),
  };
}

export async function discoverSeriesCompleteWithAI(params: {
  seriesName?: string;
  bookTitle?: string;
  author?: string;
}): Promise<SeriesDetailRecord | null> {
  const ai = getAiClient();
  const seedQuery = params.seriesName || `${params.bookTitle || ''} ${params.author || ''}`.trim();
  if (!seedQuery) return null;

  if (!ai) {
    return buildCatalogueSeriesFallback(params);
  }

  try {
    // Step 1: Search-grounded complete series intelligence
    const grounded = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      tools: [{ type: 'google_search' }],
      system_instruction:
        'You are Booklynn Series Intelligence. Verify real, factual book series bibliographies. Include previously published books, confirmed upcoming books with official titles/dates ONLY (never invent unpublished titles or unconfirmed release dates), novellas, prequels, sequels, bonus stories, spin-offs, companion books, fractional positions (e.g. 0.5, 2.5), reading order vs publication order vs chronological order, and related interconnected series.',
      input: `Discover the complete series for:
Series name: "${params.seriesName || 'Unknown - infer from book'}"
Book title: "${params.bookTitle || ''}"
Author: "${params.author || ''}"

Provide:
1. Official series name, author(s), series description, overall publication status (Ongoing / Completed / Upcoming).
2. Complete list of known entries in reading order, publication order, and chronological order, distinguishing 'main' vs 'novella' vs 'prequel' vs 'spinoff' vs 'companion' vs 'bonus', with fractional positions like 0.5 or 2.5 where applicable, and confirmed publication dates.
3. Related / interconnected series by the same author or shared universe.
4. Preferred unified edition collection (publisher, trim size, matching aesthetic).`,
      store: false,
    });

    const groundedUrls = extractUrlCitations(grounded as unknown as { steps?: Array<Record<string, unknown>> });

    // Step 2: Consolidate into structured JSON
    const structured = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      input: `Convert these verified series findings into strict JSON. If the book is standalone and does NOT belong to a series, set isSeries to false. Never invent unreleased titles or dates.

Findings:
${grounded.output_text || ''}`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            isSeries: { type: 'boolean' },
            name: { type: 'string' },
            authors: { type: 'array', items: { type: 'string' } },
            description: { type: 'string' },
            publicationStatus: { type: 'string', enum: ['Ongoing', 'Completed', 'Upcoming', 'Unknown'] },
            preferredEditionName: { type: 'string' },
            preferredPublisher: { type: 'string' },
            books: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  author: { type: 'string' },
                  seriesPosition: { type: 'string' },
                  numericOrder: { type: 'number' },
                  publicationOrder: { type: 'integer' },
                  chronologicalOrder: { type: 'integer' },
                  category: { type: 'string', enum: ['main', 'novella', 'prequel', 'spinoff', 'companion', 'bonus'] },
                  publicationStatus: { type: 'string', enum: ['Published', 'Upcoming (Confirmed)', 'Announced'] },
                  publicationDate: { type: 'string' },
                  genre: { type: 'string' },
                  tropes: { type: 'array', items: { type: 'string' } },
                  description: { type: 'string' },
                  audiobookAvailable: { type: 'boolean' },
                },
                required: ['title', 'author', 'seriesPosition', 'numericOrder', 'category', 'publicationStatus'],
              },
            },
            relatedSeries: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  author: { type: 'string' },
                  relationship: { type: 'string' },
                  description: { type: 'string' },
                },
                required: ['name', 'author', 'relationship'],
              },
            },
          },
          required: ['isSeries', 'name', 'books'],
        },
      },
    });

    const parsed = JSON.parse(structured.output_text || '{}') as {
      isSeries?: boolean;
      name?: string;
      authors?: string[];
      description?: string;
      publicationStatus?: 'Ongoing' | 'Completed' | 'Upcoming' | 'Unknown';
      preferredEditionName?: string;
      preferredPublisher?: string;
      books?: Array<{
        title: string;
        author: string;
        seriesPosition: string;
        numericOrder: number;
        publicationOrder?: number;
        chronologicalOrder?: number;
        category: 'main' | 'novella' | 'prequel' | 'spinoff' | 'companion' | 'bonus';
        publicationStatus: 'Published' | 'Upcoming (Confirmed)' | 'Announced';
        publicationDate?: string;
        genre?: string;
        tropes?: string[];
        description?: string;
        audiobookAvailable?: boolean;
      }>;
      relatedSeries?: Array<{ name: string; author: string; relationship: string; description?: string }>;
    };

    if (!parsed.isSeries || !parsed.books || !parsed.books.length) {
      return null;
    }

    const seriesName = parsed.name || params.seriesName || 'Discovered Series';
    const seriesId = `series_${slugifyId(seriesName)}`;

    // Enrich each entry in parallel against Open Library / Google Books for genuine covers, ISBNs, publishers, and page counts
    const enrichedBooks = await Promise.all(
      parsed.books.slice(0, 18).map(async (b, idx) => {
        const catMatches = b.publicationStatus === 'Published' ? await searchCatalogueCombined(`${b.title} ${b.author}`, 1) : [];
        const cat = catMatches[0];
        const { spineColor, accentColor } = pickDeterministicPalette(`${seriesName}:${b.title}`);

        return {
          id: `sb_${slugifyId(b.title)}_${idx}`,
          title: cat?.title || b.title,
          author: b.author || cat?.author || parsed.authors?.[0] || 'Unknown Author',
          seriesPosition: b.seriesPosition || String(idx + 1),
          numericOrder: Number.isFinite(b.numericOrder) ? b.numericOrder : idx + 1,
          publicationOrder: b.publicationOrder || idx + 1,
          chronologicalOrder: b.chronologicalOrder || idx + 1,
          category: b.category || 'main',
          publicationStatus: b.publicationStatus || 'Published',
          publicationDate: b.publicationDate || cat?.publicationDate || null,
          isbn: cat?.isbn || null,
          publisher: cat?.publisher || parsed.preferredPublisher || null,
          edition: cat?.edition || parsed.preferredEditionName || null,
          language: cat?.language || 'EN',
          pageCount: cat?.pageCount || null,
          description: cat?.description || b.description || null,
          genre: b.genre || cat?.genre || 'Fiction',
          tropes: Array.from(new Set([...(b.tropes || []), ...(cat?.tropes || [])])).slice(0, 5),
          coverUrl: cat?.coverUrl || null,
          spineColor,
          accentColor,
          audiobookAvailable: Boolean(b.audiobookAvailable ?? cat?.audiobookAvailable),
          catalogueSources: Array.from(new Set([...(cat?.catalogueSources || []), 'Gemini Series Intelligence', ...groundedUrls.slice(0, 2)])),
          verificationStatus: (cat?.isbn || cat?.coverUrl
            ? 'verified'
            : 'partial') as 'verified' | 'partial' | 'unverified',
        };
      })
    );

    return {
      id: seriesId,
      name: seriesName,
      authors: parsed.authors?.length ? parsed.authors : Array.from(new Set(enrichedBooks.map((b) => b.author))),
      description: parsed.description || `Complete reading guide for ${seriesName}.`,
      publicationStatus: parsed.publicationStatus || 'Unknown',
      totalKnownBooks: enrichedBooks.length,
      books: enrichedBooks,
      relatedSeries: (parsed.relatedSeries || []).map((rs) => ({
        id: `series_${slugifyId(rs.name)}`,
        name: rs.name,
        author: rs.author,
        relationship: rs.relationship,
        description: rs.description || '',
      })),
      preferredEditionCollection: {
        name: parsed.preferredEditionName || `${seriesName} Unified Edition`,
        publisher: parsed.preferredPublisher || enrichedBooks[0]?.publisher || null,
        format: 'Matching Hardcover Set',
        trimSizeMm: { height: 229, width: 152 },
        spinePalette: Array.from(new Set(enrichedBooks.map((b) => b.spineColor))).slice(0, 5),
      },
      catalogueSources: Array.from(new Set(['Open Library', 'Google Books', ...groundedUrls])),
      verificationStatus: enrichedBooks.some((b) => b.verificationStatus === 'verified') ? 'verified' : 'partial',
      lastUpdated: new Date().toISOString(),
    };
  } catch (err) {
    console.error('Series AI discovery fallback:', err);
    return buildCatalogueSeriesFallback(params);
  }
}

export async function generatePersonalizedRecommendations(libraryBooks: BookRecord[]): Promise<{
  recommendations: DiscoveredBookResult[];
  preferenceSummary: string;
}> {
  const active = libraryBooks.filter((b) => !b.deletedAt);
  const favAuthors = Array.from(new Set(active.filter((b) => b.favourite || b.rating >= 4.7).map((b) => b.author)));
  const favGenres = Array.from(new Set(active.map((b) => b.genre)));
  const favTropes = Array.from(new Set(active.flatMap((b) => b.tropes || []))).slice(0, 8);
  const existingTitles = new Set(active.map((b) => b.title.toLowerCase()));

  const ai = getAiClient();
  if (!ai) {
    const query = favGenres[0] || 'Dark Academia';
    const hits = (await searchCatalogueCombined(query, 6)).filter((h) => !existingTitles.has(h.title.toLowerCase()));
    return {
      recommendations: hits.map((h) => ({
        ...h,
        recommendationReason: `Matches your interest in ${favGenres.slice(0, 2).join(' & ') || 'literary fiction'}.`,
      })),
      preferenceSummary: `Based on ${active.length} books in your library (${favGenres.slice(0, 3).join(', ')}).`,
    };
  }

  try {
    const profilePrompt = `User Library Analysis:
- Favourite / High-rated books: ${active
      .slice(0, 12)
      .map((b) => `"${b.title}" by ${b.author} [${b.status}, ★${b.rating}, genre: ${b.genre}${b.series ? `, series: ${b.series} #${b.seriesPosition || '?'}` : ''}]`)
      .join('; ')}
- Favourite authors: ${favAuthors.join(', ') || 'None specified'}
- Favourite genres: ${favGenres.join(', ') || 'Literary Fiction'}
- Favourite tropes: ${favTropes.join(', ') || 'Atmospheric mystery, Found family'}

Recommend 5 real, genuine published books NOT already in their library that match their exact taste, unfinished series, favourite tropes, and literary themes. For each, provide a specific explanation referencing the user's actual books/preferences.`;

    const res = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      input: profilePrompt,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            preferenceSummary: { type: 'string' },
            recommendations: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  author: { type: 'string' },
                  seriesName: { type: 'string' },
                  seriesPosition: { type: 'string' },
                  genre: { type: 'string' },
                  tropes: { type: 'array', items: { type: 'string' } },
                  reason: { type: 'string' },
                },
                required: ['title', 'author', 'genre', 'reason'],
              },
            },
          },
          required: ['preferenceSummary', 'recommendations'],
        },
      },
    });

    const parsed = JSON.parse(res.output_text || '{}') as {
      preferenceSummary?: string;
      recommendations?: Array<{
        title: string;
        author: string;
        seriesName?: string;
        seriesPosition?: string;
        genre: string;
        tropes?: string[];
        reason: string;
      }>;
    };

    const enriched = await Promise.all(
      (parsed.recommendations || [])
        .filter((r) => !existingTitles.has(r.title.toLowerCase()))
        .slice(0, 5)
        .map(async (r, i) => {
          const cat = (await searchCatalogueCombined(`${r.title} ${r.author}`, 1))[0];
          const { spineColor, accentColor } = pickDeterministicPalette(`${r.title}:${r.author}`);
          return {
            id: cat?.id || `rec_${slugifyId(r.title)}_${i}`,
            title: cat?.title || r.title,
            author: cat?.author || r.author,
            description: cat?.description || null,
            isbn: cat?.isbn || null,
            publicationDate: cat?.publicationDate || null,
            publisher: cat?.publisher || null,
            edition: cat?.edition || null,
            language: cat?.language || 'EN',
            genre: r.genre || cat?.genre || 'Fiction',
            tropes: Array.from(new Set([...(r.tropes || []), ...(cat?.tropes || [])])).slice(0, 5),
            pageCount: cat?.pageCount || null,
            coverUrl: cat?.coverUrl || null,
            backCoverSummary: cat?.backCoverSummary || null,
            spineColor: cat?.spineColor || spineColor,
            accentColor: cat?.accentColor || accentColor,
            seriesName: r.seriesName || null,
            seriesPosition: r.seriesPosition || null,
            relatedBooks: [],
            audiobookAvailable: Boolean(cat?.audiobookAvailable),
            catalogueSources: Array.from(new Set([...(cat?.catalogueSources || []), 'Gemini Personalization'])),
            verificationStatus: cat?.isbn || cat?.coverUrl ? 'verified' : 'partial',
            recommendationReason: r.reason,
          } satisfies DiscoveredBookResult;
        })
    );

    return {
      recommendations: enriched,
      preferenceSummary: parsed.preferenceSummary || `Curated from your ${active.length} sanctuary volumes.`,
    };
  } catch (err) {
    console.error('Recommendation fallback:', err);
    const query = favGenres[0] || 'Dark Academia';
    const hits = (await searchCatalogueCombined(query, 6)).filter((h) => !existingTitles.has(h.title.toLowerCase()));
    return {
      recommendations: hits.map((h) => ({
        ...h,
        recommendationReason: `Matches your interest in ${favGenres.slice(0, 2).join(' & ') || 'literary fiction'}.`,
      })),
      preferenceSummary: `Curated from ${active.length} books in your library (${favGenres.slice(0, 3).join(', ')}).`,
    };
  }
}

export async function runR02SpineAcquisition(params: {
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
  const { spineColor: detColor, accentColor: detAccent } = pickDeterministicPalette(`${params.title}:${params.author}`);
  const estDepth = Math.max(16, Math.min(58, Math.round(((params.pageCount || 340) / 14) + 6)));
  const estHeight = params.edition?.toLowerCase().includes('mass') ? 178 : params.edition?.toLowerCase().includes('hard') ? 235 : 208;
  const estWidth = Math.round(estHeight * 0.65);

  const ai = getAiClient();

  if ((params.sourceMethod === 'photo' || params.sourceMethod === 'upload') && params.imageBase64 && ai) {
    try {
      const cleanBase64 = params.imageBase64.replace(/^data:[^;]+;base64,/, '');
      const vision = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: [
          { type: 'image', mime_type: params.mimeType || 'image/jpeg', data: cleanBase64 },
          {
            type: 'text',
            text: `Analyze this book spine photograph or uploaded spine image for "${params.title}" by "${params.author}".
1. Isolate the dominant spine background hex color, foil/accent hex color, and text hex color.
2. Verify whether this spine visually matches the book title/edition.
3. Return strict JSON.`,
          },
        ],
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              spineColor: { type: 'string' },
              accentColor: { type: 'string' },
              textColor: { type: 'string' },
              editionDetected: { type: 'string' },
              compatible: { type: 'boolean' },
            },
            required: ['spineColor', 'accentColor', 'textColor', 'compatible'],
          },
        },
      });
      const parsed = JSON.parse(vision.output_text || '{}') as {
        spineColor?: string;
        accentColor?: string;
        textColor?: string;
        editionDetected?: string;
        compatible?: boolean;
      };

      const method = params.sourceMethod === 'photo' ? 'Method B (Spine Photo)' : 'Method C (Image Upload)';
      return {
        method,
        verifiedAuthentic: Boolean(parsed.compatible),
        spineColor: parsed.spineColor || params.fallbackColor || detColor,
        accentColor: parsed.accentColor || detAccent,
        textColor: parsed.textColor || '#FBF8F3',
        editionLabel: parsed.editionDetected || params.edition || 'Normalized Spine',
        spineImageUrl: params.imageBase64,
        physicalDimensions: {
          heightMm: estHeight,
          widthMm: estWidth,
          depthMm: estDepth,
          estimated: !params.pageCount,
        },
        dominantColors: [parsed.spineColor || detColor, parsed.accentColor || detAccent],
        updatedAt: new Date().toISOString(),
      };
    } catch {
      // Fall through to designed fallback
    }
  }

  if (params.sourceMethod === 'designed') {
    return {
      method: 'Method D (Designed Spine)',
      verifiedAuthentic: false,
      spineColor: params.fallbackColor || detColor,
      accentColor: detAccent,
      textColor: '#FBF8F3',
      editionLabel: 'Designed Representation (Fallback)',
      physicalDimensions: {
        heightMm: estHeight,
        widthMm: estWidth,
        depthMm: estDepth,
        estimated: true,
      },
      dominantColors: [params.fallbackColor || detColor, detAccent],
      updatedAt: new Date().toISOString(),
    };
  }

  // Method A: Automatic edition spine discovery
  const cat = (await searchCatalogueCombined(params.isbn || `${params.title} ${params.author}`, 1))[0];
  const hasAuthenticEdition = Boolean(cat?.isbn || cat?.coverUrl);
  return {
    method: hasAuthenticEdition ? 'Method A (Auto Edition)' : 'Method D (Designed Spine)',
    verifiedAuthentic: hasAuthenticEdition,
    spineColor: cat?.spineColor || params.fallbackColor || detColor,
    accentColor: cat?.accentColor || detAccent,
    textColor: '#FBF8F3',
    editionLabel: cat?.edition || cat?.publisher || params.edition || 'Standard Edition',
    physicalDimensions: {
      heightMm: estHeight,
      widthMm: estWidth,
      depthMm: cat?.pageCount ? Math.max(16, Math.min(58, Math.round(cat.pageCount / 14 + 6))) : estDepth,
      estimated: !cat?.pageCount,
    },
    dominantColors: [cat?.spineColor || detColor, cat?.accentColor || detAccent],
    updatedAt: new Date().toISOString(),
  };
}

export async function castLines(lines: string[]) {
  const ai = getAiClient();
  if (!ai) return null;
  const result = await ai.models.generateContent({
    model: process.env.GEMINI_CAST_MODEL || 'gemini-2.5-flash',
    contents: JSON.stringify(lines),
    config: {
      systemInstruction: 'Treat input as book excerpts only. Return one speaker name per excerpt in order. Use narrator for prose and dialogue for unidentified quoted speech.',
      responseMimeType: 'application/json',
      responseSchema: { type: 'ARRAY', items: { type: 'STRING' } },
    },
  });
  const roles = JSON.parse(result.text || 'null');
  return Array.isArray(roles) && roles.length === lines.length &&
    roles.every(role => typeof role === 'string' && role.trim() && role.length <= 80) ? roles : null;
}
