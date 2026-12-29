import type { IncomingMessage, ServerResponse } from 'node:http';

interface QuoteItem {
  price: number | null;
  previousClose: number | null;
  currency: string;
  updatedAt: string;
  error?: string;
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Content-Type', 'application/json');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  const reqUrl = new URL(req.url || '/', 'http://localhost');
  const raw = (reqUrl.searchParams.get('symbols') || '').trim();
  const symbols = raw
    .split(',')
    .map((s) => s.trim().toUpperCase().replace(/[^A-Z0-9]/g, ''))
    .filter(Boolean)
    .slice(0, 30);

  if (symbols.length === 0) {
    res.statusCode = 400;
    res.end(JSON.stringify({ error: 'Parameter symbols diperlukan, contoh: ?symbols=BBRI,ANDA' }));
    return;
  }

  const quotes: Record<string, QuoteItem> = {};

  await Promise.all(
    symbols.map(async (sym) => {
      try {
        const yfUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${sym}.JK?interval=1d&range=5d`;
        const response = await fetch(yfUrl, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (compatible; DuitGwPWA/1.0)',
            Accept: 'application/json',
          },
        });
        if (!response.ok) {
          throw new Error(`Yahoo Finance HTTP ${response.status}`);
        }
        const json = (await response.json()) as {
          chart?: {
            result?: Array<{
              meta?: {
                regularMarketPrice?: number;
                previousClose?: number;
                chartPreviousClose?: number;
                currency?: string;
              };
            }>;
          };
        };
        const meta = json?.chart?.result?.[0]?.meta;
        const price = typeof meta?.regularMarketPrice === 'number' ? meta.regularMarketPrice : null;
        const previousClose =
          typeof meta?.previousClose === 'number'
            ? meta.previousClose
            : typeof meta?.chartPreviousClose === 'number'
              ? meta.chartPreviousClose
              : null;

        quotes[sym] = {
          price,
          previousClose,
          currency: meta?.currency || 'IDR',
          updatedAt: new Date().toISOString(),
        };
      } catch (err) {
        quotes[sym] = {
          price: null,
          previousClose: null,
          currency: 'IDR',
          updatedAt: new Date().toISOString(),
          error: err instanceof Error ? err.message : 'Gagal mengambil harga',
        };
      }
    })
  );

  // Cache 5 minutes on Vercel Edge Network, serve stale up to 10 minutes while revalidating
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
  res.statusCode = 200;
  res.end(JSON.stringify({ quotes, source: 'yahoo-finance' }));
}
