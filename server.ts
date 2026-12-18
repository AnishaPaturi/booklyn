import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import type { BookRecord, ReadingAccountState } from './src/types.ts';
import {
  appendDiscoveryHistory,
  getAccountState,
  getCachedSeries,
  listCachedSeries,
  saveAccountState,
  saveCachedSeries,
} from './server/store.ts';
import {
  castLines,
  discoverBooksWithAI,
  discoverSeriesCompleteWithAI,
  generatePersonalizedRecommendations,
  recognizeBookCoverWithAI,
  runR02SpineAcquisition,
} from './server/geminiDiscovery.ts';
import { searchCatalogueCombined } from './server/catalogueService.ts';

const PORT = 3000;

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  app.post('/api/cast', async (req, res) => {
    const lines = req.body?.lines;
    if (!Array.isArray(lines) || !lines.length || lines.length > 16 ||
        lines.some(line => typeof line !== 'string' || line.length > 200)) {
      res.sendStatus(400);
      return;
    }
    const roles = await castLines(lines).catch(() => null);
    if (roles) res.json(roles);
    else res.sendStatus(503);
  });

  const getAccountId = (req: Request): string => {
    const headerId = req.header('x-booklynn-account');
    const queryId = typeof req.query.accountId === 'string' ? req.query.accountId : '';
    const bodyId = req.body && typeof req.body.accountId === 'string' ? req.body.accountId : '';
    return (headerId || bodyId || queryId || 'anisha@booklynn.app').trim().toLowerCase();
  };

  // ==================== ACCOUNT SYNC & PERSISTENCE ====================
  app.get('/api/sync', (req: Request, res: Response) => {
    const accountId = getAccountId(req);
    const state = getAccountState(accountId);
    const cachedSeries = listCachedSeries();
    res.json({
      state,
      seriesCatalogCount: cachedSeries.length,
      seriesCatalog: cachedSeries,
    });
  });

  app.post('/api/sync', (req: Request, res: Response) => {
    const accountId = getAccountId(req);
    const payload = req.body?.state as ReadingAccountState | undefined;
    if (!payload || !Array.isArray(payload.books) || !Array.isArray(payload.shelves)) {
      res.status(400).json({ error: 'Invalid account sync payload.' });
      return;
    }
    const saved = saveAccountState(accountId, payload);
    res.json({ state: saved });
  });

  // ==================== 8.4.A BOOK DISCOVERY (TEXT / NL / ISBN / SIMILAR) ====================
  app.post('/api/discover/search', async (req: Request, res: Response) => {
    try {
      const accountId = getAccountId(req);
      const query = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
      const mode = typeof req.body?.mode === 'string' ? req.body.mode : 'Natural Language';
      if (!query || query.length > 300) {
        res.status(400).json({ error: 'Please enter a search query (1-300 characters).' });
        return;
      }

      const acc = getAccountState(accountId);
      const discovery = await discoverBooksWithAI({
        query,
        mode,
        libraryBooks: acc.books,
      });

      appendDiscoveryHistory(accountId, {
        id: `dh_${Date.now()}`,
        query,
        mode,
        timestamp: new Date().toISOString(),
        resultCount: discovery.results.length,
        topTitle: discovery.results[0]?.title,
      });

      res.json(discovery);
    } catch (err) {
      console.error('Discover search error:', err);
      res.status(500).json({ error: 'Discovery service encountered an error. Please try again.' });
    }
  });

  // ==================== 8.4.A COVER IMAGE RECOGNITION ====================
  app.post('/api/discover/cover-recognize', async (req: Request, res: Response) => {
    try {
      const accountId = getAccountId(req);
      const imageBase64 = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64 : '';
      const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType : 'image/jpeg';
      if (!imageBase64 || !mimeType.startsWith('image/')) {
        res.status(400).json({ error: 'Valid image data is required for cover recognition.' });
        return;
      }

      const recognition = await recognizeBookCoverWithAI({ imageBase64, mimeType });
      if (recognition.detectedTitle) {
        appendDiscoveryHistory(accountId, {
          id: `dh_${Date.now()}`,
          query: `Cover Scan: ${recognition.detectedTitle}`,
          mode: 'Cover Recognition',
          timestamp: new Date().toISOString(),
          resultCount: recognition.results.length,
          topTitle: recognition.detectedTitle,
        });
      }
      res.json(recognition);
    } catch (err) {
      console.error('Cover recognition error:', err);
      res.status(500).json({ error: 'Could not analyze the cover image.' });
    }
  });

  // ==================== 8.4.B / C / D / G SERIES RECOGNITION & DETAILS ====================
  app.post('/api/discover/series', async (req: Request, res: Response) => {
    try {
      const seriesName = typeof req.body?.seriesName === 'string' ? req.body.seriesName.trim() : '';
      const bookTitle = typeof req.body?.bookTitle === 'string' ? req.body.bookTitle.trim() : '';
      const author = typeof req.body?.author === 'string' ? req.body.author.trim() : '';
      const forceRefresh = Boolean(req.body?.forceRefresh);

      if (!seriesName && !bookTitle) {
        res.status(400).json({ error: 'Provide a seriesName or bookTitle.' });
        return;
      }

      if (!forceRefresh && seriesName) {
        const cached = getCachedSeries(seriesName);
        if (cached) {
          res.json({ series: cached, fromCache: true });
          return;
        }
      }

      const series = await discoverSeriesCompleteWithAI({ seriesName, bookTitle, author });
      if (!series) {
        res.json({ series: null, isStandalone: true });
        return;
      }

      saveCachedSeries(series);
      res.json({ series, fromCache: false });
    } catch (err) {
      console.error('Series discovery error:', err);
      res.status(500).json({ error: 'Failed to discover series metadata.' });
    }
  });

  app.get('/api/discover/series/list', (_req: Request, res: Response) => {
    res.json({ series: listCachedSeries() });
  });

  // ==================== 8.4.F PERSONALIZED AI RECOMMENDATIONS ====================
  app.post('/api/discover/recommendations', async (req: Request, res: Response) => {
    try {
      const accountId = getAccountId(req);
      const clientBooks = Array.isArray(req.body?.books) ? (req.body.books as BookRecord[]) : null;
      const acc = getAccountState(accountId);
      const recs = await generatePersonalizedRecommendations(clientBooks || acc.books);
      res.json(recs);
    } catch (err) {
      console.error('Recommendations error:', err);
      res.status(500).json({ error: 'Could not generate personalized recommendations.' });
    }
  });

  // ==================== 8.4.E / 10 R02 SPINE ACQUISITION PIPELINE ====================
  app.post('/api/discover/r02-spine', async (req: Request, res: Response) => {
    try {
      const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      const author = typeof req.body?.author === 'string' ? req.body.author.trim() : '';
      if (!title) {
        res.status(400).json({ error: 'Book title is required for R02 spine acquisition.' });
        return;
      }
      const spineData = await runR02SpineAcquisition({
        title,
        author: author || 'Unknown Author',
        isbn: typeof req.body?.isbn === 'string' ? req.body.isbn : null,
        pageCount: typeof req.body?.pageCount === 'number' ? req.body.pageCount : null,
        edition: typeof req.body?.edition === 'string' ? req.body.edition : null,
        imageBase64: typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64 : null,
        mimeType: typeof req.body?.mimeType === 'string' ? req.body.mimeType : null,
        sourceMethod: req.body?.sourceMethod || 'auto',
        fallbackColor: typeof req.body?.fallbackColor === 'string' ? req.body.fallbackColor : undefined,
      });
      res.json({ spineData });
    } catch (err) {
      console.error('R02 spine error:', err);
      res.status(500).json({ error: 'R02 spine acquisition failed.' });
    }
  });

  // ==================== 8.4.G FOLLOWED RELEASES REFRESH ====================
  app.post('/api/discover/upcoming-refresh', async (req: Request, res: Response) => {
    try {
      const accountId = getAccountId(req);
      const acc = getAccountState(accountId);
      const updatedFollowed = await Promise.all(
        (acc.followed || []).map(async (item) => {
          if (item.kind === 'series') {
            const freshSeries = await discoverSeriesCompleteWithAI({
              seriesName: item.name,
              author: item.author,
            });
            if (freshSeries) {
              saveCachedSeries(freshSeries);
              const upcoming = freshSeries.books.find((b) => b.publicationStatus !== 'Published');
              const latest = upcoming || freshSeries.books[freshSeries.books.length - 1];
              return {
                ...item,
                nextConfirmedRelease: latest
                  ? {
                      title: latest.title,
                      releaseDate: latest.publicationDate,
                      status: latest.publicationStatus,
                    }
                  : item.nextConfirmedRelease,
              };
            }
          } else {
            const hits = await searchCatalogueCombined(`inauthor:${item.name}`, 3);
            if (hits[0]) {
              return {
                ...item,
                nextConfirmedRelease: {
                  title: hits[0].title,
                  releaseDate: hits[0].publicationDate,
                  status: 'Published',
                },
              };
            }
          }
          return item;
        })
      );
      acc.followed = updatedFollowed;
      saveAccountState(accountId, acc);
      res.json({ followed: updatedFollowed });
    } catch (err) {
      console.error('Upcoming refresh error:', err);
      res.status(500).json({ error: 'Failed to refresh upcoming releases.' });
    }
  });

  // ==================== VITE DEV / STATIC PROD SERVING ====================
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Booklynn sanctuary server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Booklynn server:', err);
  process.exit(1);
});
