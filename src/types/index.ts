export type TransactionType =
  | 'expense'
  | 'income'
  | 'investment'
  | 'transfer'
  | 'adjustment';

export interface Wallet {
  id: string;
  name: string;
  initialBalance: number;
  color: string;
  sortOrder: number;
}

export interface Category {
  id: string;
  name: string;
  kind: 'expense' | 'income' | 'investment';
  hint?: string;
  icon: string;
  color: string;
  sortOrder: number;
}

export interface Transaction {
  id: string;
  date: string; // YYYY-MM-DD
  type: TransactionType;
  amount: number; // Always positive
  adjustmentDirection?: 'in' | 'out'; // Used when type === 'adjustment'
  category: string;
  walletId: string; // Source wallet for transfer, target wallet otherwise
  toWalletId?: string; // Destination wallet when type === 'transfer'
  deletedWalletName?: string; // Preserved label if original wallet was deleted
  deletedToWalletName?: string; // Preserved label if original destination wallet was deleted
  note: string;
  createdAt: number;
}

export interface StockHolding {
  id: string;
  ticker: string; // IDX code e.g. BBRI, ANDA
  lots: number; // 1 lot = 100 shares
  avgPrice: number; // Average buy price per share (IDR)
  currentPrice: number; // Latest market price per share (IDR)
  previousClose?: number | null;
  lastPriceUpdatedAt?: string | null;
  priceSource?: 'live' | 'manual' | 'import';
}

export interface SavingTarget {
  id: string;
  name: string;
  targetAmount: number;
  collectedAmount: number;
  color: string;
  createdAt: number;
}

export interface AppSetting {
  key: string;
  value: string;
}

export interface WalletSummary {
  wallet: Wallet;
  totalIn: number;
  totalOut: number;
  balance: number;
}

export interface CategoryBreakdownItem {
  category: string;
  amount: number;
  count: number;
  color: string;
  icon: string;
  ratio: number; // 0..1 relative to max item
  shareOfTotal: number; // 0..1 relative to sum of expenses
}

export interface PeriodSummary {
  income: number;
  expense: number; // Daily spending ONLY (excludes Investasi)
  investment: number; // Separated per user preference
  surplusBeforeInvestment: number; // income - expense
  netRemaining: number; // income - expense - investment
  breakdown: CategoryBreakdownItem[];
  transactionCount: number;
}

export interface ImportReport {
  walletsImported: number;
  transactionsImported: number;
  transfersPaired: number;
  adjustmentsCreated: number;
  skippedRows: number;
  targetsImported: number;
  stocksImported: number;
  duplicateStocksRemoved: number;
}
