import Dexie, { type EntityTable } from 'dexie';
import type {
  AppSetting,
  Category,
  SavingTarget,
  StockHolding,
  Transaction,
  Wallet,
} from '../types';

export const DEFAULT_WALLETS: Wallet[] = [
  { id: 'wallet-brimo', name: 'BRImo', initialBalance: 0, color: '#3b82f6', sortOrder: 1 },
  { id: 'wallet-shopeepay', name: 'ShopeePay', initialBalance: 0, color: '#f97316', sortOrder: 2 },
  { id: 'wallet-stockbit', name: 'StockBit', initialBalance: 0, color: '#10b981', sortOrder: 3 },
  { id: 'wallet-cash', name: 'Cash', initialBalance: 0, color: '#ef4444', sortOrder: 4 },
];

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'cat-makan', name: 'Makan', kind: 'expense', hint: 'Nasi, Masak', icon: 'Utensils', color: '#f97316', sortOrder: 1 },
  { id: 'cat-minum', name: 'Minum', kind: 'expense', hint: 'Air, Indomaret', icon: 'Coffee', color: '#06b6d4', sortOrder: 2 },
  { id: 'cat-hiburan', name: 'Hiburan', kind: 'expense', hint: 'Nongkrong, Game, Healing', icon: 'Gamepad2', color: '#a855f7', sortOrder: 3 },
  { id: 'cat-tagihan', name: 'Tagihan', kind: 'expense', hint: 'Listrik, WiFi, PDAM, Pulsa', icon: 'Receipt', color: '#ef4444', sortOrder: 4 },
  { id: 'cat-transportasi', name: 'Transportasi', kind: 'expense', hint: 'Bensin, Parkir, Ojol', icon: 'Bike', color: '#eab308', sortOrder: 5 },
  { id: 'cat-kebutuhan', name: 'Kebutuhan', kind: 'expense', hint: 'Sabun, Skincare, Laundry', icon: 'ShoppingBag', color: '#3b82f6', sortOrder: 6 },
  { id: 'cat-kuliah', name: 'Kuliah', kind: 'expense', hint: 'Print, Maket, dll', icon: 'GraduationCap', color: '#6366f1', sortOrder: 7 },
  { id: 'cat-belanja', name: 'Belanja', kind: 'expense', hint: 'Outfit, Barang random', icon: 'Package', color: '#ec4899', sortOrder: 8 },
  { id: 'cat-relationship', name: 'Relationship', kind: 'expense', hint: 'Gift, Traktiran', icon: 'Heart', color: '#f43f5e', sortOrder: 9 },
  { id: 'cat-kesehatan', name: 'Kesehatan', kind: 'expense', hint: 'Obat, Vitamin, Klinik', icon: 'HeartPulse', color: '#14b8a6', sortOrder: 10 },
  { id: 'cat-investasi', name: 'Investasi', kind: 'investment', hint: 'Saham IDX, Reksadana, RDN', icon: 'TrendingUp', color: '#10b981', sortOrder: 11 },
  { id: 'cat-saku', name: 'Saku', kind: 'income', hint: 'Uang saku, Gaji, Bonus', icon: 'Wallet', color: '#22c55e', sortOrder: 12 },
];

export const DEFAULT_TARGETS: SavingTarget[] = [
  { id: 'target-darurat', name: 'Dana Darurat', targetAmount: 5000000, collectedAmount: 0, color: '#10b981', createdAt: 1 },
  { id: 'target-device', name: 'Device Baru', targetAmount: 5000000, collectedAmount: 0, color: '#3b82f6', createdAt: 2 },
  { id: 'target-healing', name: 'Healing', targetAmount: 3000000, collectedAmount: 0, color: '#a855f7', createdAt: 3 },
  { id: 'target-relationship', name: 'Relationship', targetAmount: 700000, collectedAmount: 0, color: '#f43f5e', createdAt: 4 },
];

class DuitGwDatabase extends Dexie {
  wallets!: EntityTable<Wallet, 'id'>;
  categories!: EntityTable<Category, 'id'>;
  transactions!: EntityTable<Transaction, 'id'>;
  stocks!: EntityTable<StockHolding, 'id'>;
  targets!: EntityTable<SavingTarget, 'id'>;
  settings!: EntityTable<AppSetting, 'key'>;

  constructor() {
    super('DuitGwDB');
    this.version(1).stores({
      wallets: 'id, name, sortOrder',
      categories: 'id, name, kind, sortOrder',
      transactions: 'id, date, type, category, walletId, toWalletId, createdAt',
      stocks: 'id, ticker',
      targets: 'id, name, createdAt',
      settings: 'key',
    });
  }
}

export const db = new DuitGwDatabase();

let initPromise: Promise<void> | null = null;

export function ensureInitialized(): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      const walletCount = await db.wallets.count();
      if (walletCount === 0) {
        await db.wallets.bulkPut(DEFAULT_WALLETS);
      }
      const categoryCount = await db.categories.count();
      if (categoryCount === 0) {
        await db.categories.bulkPut(DEFAULT_CATEGORIES);
      }
      const seededFlag = await db.settings.get('initialized');
      if (!seededFlag) {
        const targetCount = await db.targets.count();
        if (targetCount === 0) {
          await db.targets.bulkPut(DEFAULT_TARGETS);
        }
        await db.settings.bulkPut([
          { key: 'initialized', value: 'true' },
          { key: 'theme', value: 'dark' },
          { key: 'lastWalletId', value: 'wallet-cash' },
          { key: 'hideBalances', value: 'false' },
          { key: 'includePortfolioInNetWorth', value: 'false' },
        ]);
      }
    })();
  }
  return initPromise;
}

export async function getSetting(key: string, fallback = ''): Promise<string> {
  const row = await db.settings.get(key);
  return row ? row.value : fallback;
}

export async function setSetting(key: string, value: string): Promise<void> {
  await db.settings.put({ key, value });
}

export function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
