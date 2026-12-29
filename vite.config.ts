import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import type { Plugin } from 'vite';

function localIdxPriceDevPlugin(): Plugin {
  return {
    name: 'local-idx-price-api',
    configureServer(server) {
      server.middlewares.use('/api/idx-price', async (req, res) => {
        try {
          const url = new URL(req.url || '/', 'http://localhost');
          const raw = (url.searchParams.get('symbols') || '').trim();
          const symbols = raw
            .split(',')
            .map((s) => s.trim().toUpperCase().replace(/[^A-Z0-9]/g, ''))
            .filter(Boolean)
            .slice(0, 30);

          if (symbols.length === 0) {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: 'Parameter symbols diperlukan' }));
            return;
          }

          const results: Record<string, { price: number | null; previousClose: number | null; currency: string; updatedAt: string; error?: string }> = {};

          await Promise.all(
            symbols.map(async (sym) => {
              try {
                const yfUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${sym}.JK?interval=1d&range=5d`;
                const r = await fetch(yfUrl, {
                  headers: { 'User-Agent': 'Mozilla/5.0' },
                });
                if (!r.ok) throw new Error(`HTTP ${r.status}`);
                const json = (await r.json()) as {
                  chart?: {
                    result?: Array<{
                      meta?: {
                        regularMarketPrice?: number;
                        chartPreviousClose?: number;
                        previousClose?: number;
                        currency?: string;
                      };
                    }>;
                  };
                };
                const meta = json?.chart?.result?.[0]?.meta;
                const price = meta?.regularMarketPrice ?? null;
                const previousClose = meta?.previousClose ?? meta?.chartPreviousClose ?? null;
                results[sym] = {
                  price,
                  previousClose,
                  currency: meta?.currency || 'IDR',
                  updatedAt: new Date().toISOString(),
                };
              } catch (err) {
                results[sym] = {
                  price: null,
                  previousClose: null,
                  currency: 'IDR',
                  updatedAt: new Date().toISOString(),
                  error: err instanceof Error ? err.message : 'Fetch gagal',
                };
              }
            })
          );

          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ quotes: results, source: 'yahoo-finance-dev' }));
        } catch (err) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: err instanceof Error ? err.message : 'Server error' }));
        }
      });
    },
  };
}

export default defineConfig({
  server: {
    watch: {
      ignored: ['**/DATA/**', '**/Data/**', '../DATA/**', '**/*.xlsx', '**/*.xls', '**/*.csv'],
    },
  },
  plugins: [
    react(),
    localIdxPriceDevPlugin(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'pwa-192x192.png', 'pwa-512x512.png', 'apple-touch-icon.png'],
      manifest: {
        name: 'DUIT GW — Keuangan Pribadi',
        short_name: 'DUIT GW',
        description: 'Aplikasi PWA pencatatan keuangan pribadi super cepat, 100% offline-first di HP.',
        theme_color: '#09090b',
        background_color: '#09090b',
        display: 'standalone',
        orientation: 'portrait',
        scope: '/',
        start_url: '/',
        lang: 'id',
        icons: [
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//],
      },
    }),
  ],
});
