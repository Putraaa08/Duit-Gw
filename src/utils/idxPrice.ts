import { db } from '../db';
import type { StockHolding } from '../types';

export interface IdxQuoteResponse {
  quotes: Record<
    string,
    {
      price: number | null;
      previousClose: number | null;
      currency: string;
      updatedAt: string;
      error?: string;
    }
  >;
  source?: string;
}

export async function refreshIdxPrices(
  stocks: StockHolding[]
): Promise<{ updated: number; failed: string[]; offline?: boolean }> {
  const tickers = Array.from(
    new Set(stocks.map((s) => s.ticker.trim().toUpperCase()).filter(Boolean))
  );
  if (tickers.length === 0) return { updated: 0, failed: [] };

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { updated: 0, failed: tickers, offline: true };
  }

  try {
    const res = await fetch(`/api/idx-price?symbols=${encodeURIComponent(tickers.join(','))}`);
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = (await res.json()) as IdxQuoteResponse;
    let updated = 0;
    const failed: string[] = [];

    for (const stock of stocks) {
      const sym = stock.ticker.trim().toUpperCase();
      const q = data.quotes?.[sym];
      if (q && typeof q.price === 'number' && q.price > 0) {
        await db.stocks.update(stock.id, {
          currentPrice: Math.round(q.price),
          previousClose: q.previousClose ? Math.round(q.previousClose) : null,
          lastPriceUpdatedAt: q.updatedAt || new Date().toISOString(),
          priceSource: 'live',
        });
        updated++;
      } else {
        failed.push(sym);
      }
    }

    return { updated, failed };
  } catch {
    return { updated: 0, failed: tickers };
  }
}
