import type {
  Category,
  CategoryBreakdownItem,
  PeriodSummary,
  StockHolding,
  Transaction,
  Wallet,
  WalletSummary,
} from '../types';

export function calculateWalletSummaries(
  wallets: Wallet[],
  transactions: Transaction[]
): WalletSummary[] {
  const inMap = new Map<string, number>();
  const outMap = new Map<string, number>();

  for (const tx of transactions) {
    const amt = Math.max(0, Number(tx.amount) || 0);
    if (amt === 0) continue;

    if (tx.type === 'income') {
      inMap.set(tx.walletId, (inMap.get(tx.walletId) || 0) + amt);
    } else if (tx.type === 'expense' || tx.type === 'investment') {
      outMap.set(tx.walletId, (outMap.get(tx.walletId) || 0) + amt);
    } else if (tx.type === 'transfer') {
      outMap.set(tx.walletId, (outMap.get(tx.walletId) || 0) + amt);
      if (tx.toWalletId) {
        inMap.set(tx.toWalletId, (inMap.get(tx.toWalletId) || 0) + amt);
      }
    } else if (tx.type === 'adjustment') {
      if (tx.adjustmentDirection === 'in') {
        inMap.set(tx.walletId, (inMap.get(tx.walletId) || 0) + amt);
      } else {
        outMap.set(tx.walletId, (outMap.get(tx.walletId) || 0) + amt);
      }
    }
  }

  return [...wallets]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((wallet) => {
      const totalIn = inMap.get(wallet.id) || 0;
      const totalOut = outMap.get(wallet.id) || 0;
      const balance = wallet.initialBalance + totalIn - totalOut;
      return { wallet, totalIn, totalOut, balance };
    });
}

export function calculatePeriodSummary(
  transactions: Transaction[],
  categories: Category[]
): PeriodSummary {
  let income = 0;
  let expense = 0;
  let investment = 0;

  const catMeta = new Map<string, Category>();
  for (const c of categories) {
    catMeta.set(c.name.toLowerCase(), c);
  }

  const expenseMap = new Map<string, { amount: number; count: number }>();

  for (const tx of transactions) {
    const amt = Math.max(0, Number(tx.amount) || 0);
    if (amt === 0) continue;

    if (tx.type === 'income') {
      income += amt;
    } else if (tx.type === 'investment') {
      investment += amt;
    } else if (tx.type === 'expense') {
      expense += amt;
      const prev = expenseMap.get(tx.category) || { amount: 0, count: 0 };
      expenseMap.set(tx.category, { amount: prev.amount + amt, count: prev.count + 1 });
    }
  }

  // Ensure all defined expense categories show up if desired, or sort active ones first
  const entries = Array.from(expenseMap.entries()).sort((a, b) => b[1].amount - a[1].amount);
  const maxVal = entries.reduce((m, [, v]) => Math.max(m, v.amount), 0);

  const breakdown: CategoryBreakdownItem[] = entries.map(([name, info]) => {
    const meta = catMeta.get(name.toLowerCase());
    return {
      category: name,
      amount: info.amount,
      count: info.count,
      color: meta?.color || '#64748b',
      icon: meta?.icon || 'Tag',
      ratio: maxVal > 0 ? info.amount / maxVal : 0,
      shareOfTotal: expense > 0 ? info.amount / expense : 0,
    };
  });

  return {
    income,
    expense,
    investment,
    surplusBeforeInvestment: income - expense,
    netRemaining: income - expense - investment,
    breakdown,
    transactionCount: transactions.length,
  };
}

export function getAvailableMonthKeys(transactions: Transaction[]): string[] {
  const set = new Set<string>();
  const now = new Date();
  set.add(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`);
  for (const tx of transactions) {
    if (tx.date && tx.date.length >= 7) {
      set.add(tx.date.slice(0, 7));
    }
  }
  return Array.from(set).sort((a, b) => b.localeCompare(a));
}

export function filterTransactionsByMonth(
  transactions: Transaction[],
  monthKey: string
): Transaction[] {
  if (monthKey === 'ALL') return transactions;
  return transactions.filter((tx) => tx.date.startsWith(monthKey));
}

export function filterTransactionsByDateRange(
  transactions: Transaction[],
  startYMD: string,
  endYMD: string
): Transaction[] {
  return transactions.filter((tx) => tx.date >= startYMD && tx.date <= endYMD);
}

export function calculateStockStats(stocks: StockHolding[]) {
  let totalInvested = 0;
  let totalMarketValue = 0;

  const items = stocks.map((s) => {
    const shares = Math.max(0, s.lots) * 100;
    const invested = shares * Math.max(0, s.avgPrice);
    const marketValue = shares * Math.max(0, s.currentPrice);
    const pnl = marketValue - invested;
    const pnlRatio = invested > 0 ? pnl / invested : 0;
    totalInvested += invested;
    totalMarketValue += marketValue;
    return {
      stock: s,
      shares,
      invested,
      marketValue,
      pnl,
      pnlRatio,
    };
  });

  const totalPnl = totalMarketValue - totalInvested;
  const totalPnlRatio = totalInvested > 0 ? totalPnl / totalInvested : 0;

  return {
    items,
    totalInvested,
    totalMarketValue,
    totalPnl,
    totalPnlRatio,
  };
}

export function sortCategoriesByFrequency(
  categories: Category[],
  transactions: Transaction[]
): Category[] {
  const counts = new Map<string, number>();
  for (const tx of transactions) {
    counts.set(tx.category.toLowerCase(), (counts.get(tx.category.toLowerCase()) || 0) + 1);
  }
  return [...categories].sort((a, b) => {
    const diff = (counts.get(b.name.toLowerCase()) || 0) - (counts.get(a.name.toLowerCase()) || 0);
    if (diff !== 0) return diff;
    return a.sortOrder - b.sortOrder;
  });
}

export function getFrequentNotes(
  transactions: Transaction[],
  category: string,
  limit = 6
): string[] {
  const freq = new Map<string, number>();
  for (const tx of transactions) {
    if (tx.category.toLowerCase() !== category.toLowerCase()) continue;
    const clean = tx.note.trim();
    if (!clean) continue;
    freq.set(clean, (freq.get(clean) || 0) + 1);
  }
  return Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([note]) => note);
}
