import { useMemo, useState } from 'react';
import { ArrowRight, ChevronDown, ListOrdered, Search, SlidersHorizontal, X } from 'lucide-react';
import { CategoryIcon } from '../components/CategoryIcon';
import { OptionSheetModal, type SheetOption } from '../components/OptionSheetModal';
import { PageHeader } from '../components/PageHeader';
import type { Category, Transaction, TransactionType, Wallet } from '../types';
import { formatDateHeader, formatRp } from '../utils/format';

interface TransactionsPageProps {
  wallets: Wallet[];
  categories: Category[];
  transactions: Transaction[];
  hideBalances: boolean;
  onEditTransaction: (tx: Transaction) => void;
}

const TYPE_FILTERS: Array<{ key: 'all' | TransactionType; label: string }> = [
  { key: 'all', label: 'Semua' },
  { key: 'expense', label: 'Keluar' },
  { key: 'income', label: 'Masuk' },
  { key: 'investment', label: 'Investasi' },
  { key: 'transfer', label: 'Transfer' },
  { key: 'adjustment', label: 'Koreksi' },
];

export function TransactionsPage({
  wallets,
  categories,
  transactions,
  hideBalances,
  onEditTransaction,
}: TransactionsPageProps) {
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [walletFilter, setWalletFilter] = useState<string>('all');
  const [walletSheetOpen, setWalletSheetOpen] = useState(false);
  const [visibleCount, setVisibleCount] = useState(80);

  const walletMap = useMemo(() => new Map(wallets.map((w) => [w.id, w])), [wallets]);
  const effectiveWalletFilter =
    walletFilter === 'all' || walletMap.has(walletFilter) ? walletFilter : 'all';

  const getWalletLabel = (id: string | undefined, deletedName?: string): string => {
    if (id && walletMap.has(id)) return walletMap.get(id)!.name;
    if (deletedName) return `${deletedName} (dihapus)`;
    return 'Dompet (dihapus)';
  };
  const walletOptions: SheetOption[] = useMemo(
    () => [
      {
        value: 'all',
        label: 'Semua Dompet',
        subtitle: 'Tampilkan mutasi dari seluruh akun',
        badge: `${transactions.length} tx`,
      },
      ...wallets.map((w) => ({
        value: w.id,
        label: w.name,
        colorDot: w.color,
        badge: `${transactions.filter((tx) => tx.walletId === w.id || tx.toWalletId === w.id).length} tx`,
      })),
    ],
    [wallets, transactions]
  );
  const catMap = useMemo(
    () => new Map(categories.map((c) => [c.name.toLowerCase(), c])),
    [categories]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...transactions]
      .filter((tx) => {
        if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
        if (
          effectiveWalletFilter !== 'all' &&
          tx.walletId !== effectiveWalletFilter &&
          tx.toWalletId !== effectiveWalletFilter
        ) {
          return false;
        }
        if (q) {
          const wName = getWalletLabel(tx.walletId, tx.deletedWalletName).toLowerCase();
          const toWName = tx.toWalletId
            ? getWalletLabel(tx.toWalletId, tx.deletedToWalletName).toLowerCase()
            : '';
          const hay = `${tx.note} ${tx.category} ${wName} ${toWName} ${tx.date}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  }, [transactions, query, typeFilter, effectiveWalletFilter, walletMap]);

  const sliced = useMemo(() => filtered.slice(0, visibleCount), [filtered, visibleCount]);

  const grouped = useMemo(() => {
    const groups: Array<{ date: string; items: Transaction[]; dayExpense: number }> = [];
    const byDate = new Map<string, { date: string; items: Transaction[]; dayExpense: number }>();

    for (const tx of sliced) {
      let g = byDate.get(tx.date);
      if (!g) {
        g = { date: tx.date, items: [], dayExpense: 0 };
        byDate.set(tx.date, g);
        groups.push(g);
      }
      g.items.push(tx);
      if (tx.type === 'expense') g.dayExpense += tx.amount;
    }
    return groups;
  }, [sliced]);

  return (
    <div className="space-y-3.5 pb-[calc(8.5rem+env(safe-area-inset-bottom))]">
      <PageHeader
        left={
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-sky-500 to-indigo-500 text-white flex items-center justify-center shrink-0 shadow-[0_8px_18px_-5px_rgba(14,165,233,0.45),inset_0_1px_0_rgba(255,255,255,0.4)]">
              <ListOrdered className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-[17px] font-black tracking-tight text-zinc-900 dark:text-white leading-none">
                Riwayat
              </h1>
              <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mt-1 truncate">
                {filtered.length} transaksi · Ketuk untuk edit
              </p>
            </div>
          </div>
        }
        right={
          <button
            type="button"
            onClick={() => setWalletSheetOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full glass-icon-btn text-xs font-semibold text-zinc-800 dark:text-zinc-200 active:scale-95 transition-transform whitespace-nowrap"
          >
            {effectiveWalletFilter !== 'all' && (
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: walletMap.get(effectiveWalletFilter)?.color || '#10b981' }}
              />
            )}
            <span>
              {effectiveWalletFilter === 'all'
                ? 'Semua Dompet'
                : walletMap.get(effectiveWalletFilter)?.name}
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-emerald-500" />
          </button>
        }
      />

      {/* Search Bar */}
      <div className="relative">
        <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cari makan, bensin, BRImo..."
          className="w-full pl-10 pr-9 py-2.5 rounded-2xl text-sm glass-card text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-1 focus:ring-emerald-500/60"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Type Filter Chips */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
        {TYPE_FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setTypeFilter(f.key)}
            className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
              typeFilter === f.key
                ? 'bg-emerald-500 border-emerald-500 text-zinc-950'
                : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Wallet Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        <SlidersHorizontal className="w-3.5 h-3.5 text-zinc-400 shrink-0 mr-0.5" />
        <button
          type="button"
          onClick={() => setWalletFilter('all')}
          className={`shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
            effectiveWalletFilter === 'all'
              ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950'
              : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-500 dark:text-zinc-400'
          }`}
        >
          Semua Dompet
        </button>
        {wallets.map((w) => (
          <button
            key={w.id}
            type="button"
            onClick={() => setWalletFilter(w.id)}
            className={`shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 ${
              effectiveWalletFilter === w.id
                ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950'
                : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: w.color }} />
            {w.name}
          </button>
        ))}
      </div>

      {/* Grouped Daily Feed */}
      {grouped.length === 0 ? (
        <div className="rounded-3xl glass-card p-8 text-center">
          <p className="text-sm font-semibold text-zinc-600 dark:text-zinc-300">
            Belum ada transaksi yang cocok
          </p>
          <p className="text-xs text-zinc-400 mt-1">
            Tap tombol + di bawah untuk catat transaksi pertama, atau import dari DUIT GW.xlsx di Pengaturan.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {grouped.map((group) => (
            <div key={group.date} className="space-y-1.5">
              <div className="flex items-center justify-between px-1">
                <span className="text-[11px] font-bold text-zinc-500 dark:text-zinc-400">
                  {formatDateHeader(group.date)}
                </span>
                {group.dayExpense > 0 && (
                  <span className="text-[11px] font-semibold text-rose-500">
                    -{formatRp(group.dayExpense, hideBalances)}
                  </span>
                )}
              </div>

              <div className="rounded-2xl glass-card divide-y divide-zinc-200/60 dark:divide-white/[0.06] overflow-hidden">
                {group.items.map((tx) => {
                  const cat = catMap.get(tx.category.toLowerCase());
                  const fromLabel = getWalletLabel(tx.walletId, tx.deletedWalletName);
                  const toLabel = tx.toWalletId
                    ? getWalletLabel(tx.toWalletId, tx.deletedToWalletName)
                    : undefined;
                  const fromDeleted = !walletMap.has(tx.walletId);
                  const toDeleted = Boolean(tx.toWalletId && !walletMap.has(tx.toWalletId));
                  const iconName =
                    tx.type === 'transfer'
                      ? 'ArrowLeftRight'
                      : tx.type === 'adjustment'
                        ? 'SlidersHorizontal'
                        : cat?.icon || 'Tag';
                  const color =
                    tx.type === 'transfer'
                      ? '#0ea5e9'
                      : tx.type === 'adjustment'
                        ? '#f59e0b'
                        : tx.type === 'investment'
                          ? '#14b8a6'
                          : tx.type === 'income'
                            ? '#22c55e'
                            : cat?.color || '#64748b';

                  const isPositive =
                    tx.type === 'income' ||
                    (tx.type === 'adjustment' && tx.adjustmentDirection === 'in');
                  const prefix = tx.type === 'transfer' ? '' : isPositive ? '+' : '-';
                  const amountClass =
                    tx.type === 'transfer'
                      ? 'text-sky-600 dark:text-sky-400'
                      : tx.type === 'investment'
                        ? 'text-teal-600 dark:text-teal-400'
                        : isPositive
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-zinc-900 dark:text-zinc-100';

                  return (
                    <button
                      key={tx.id}
                      type="button"
                      onClick={() => onEditTransaction(tx)}
                      className="w-full px-3.5 py-3 flex items-center gap-3 text-left hover:bg-zinc-50 dark:hover:bg-zinc-800/50 active:bg-zinc-100 dark:active:bg-zinc-800 transition-colors"
                    >
                      <div
                        className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                        style={{ backgroundColor: `${color}20`, color }}
                      >
                        <CategoryIcon name={iconName} className="w-4 h-4" />
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                          {tx.note || tx.category}
                        </p>
                        <div className="flex items-center gap-1.5 text-[11px] text-zinc-500 mt-0.5">
                          <span className="font-medium">{tx.category}</span>
                          <span>·</span>
                          {tx.type === 'transfer' ? (
                            <span className="inline-flex items-center gap-1">
                              <span className={fromDeleted ? 'italic text-zinc-400' : ''}>
                                {fromLabel}
                              </span>
                              <ArrowRight className="w-3 h-3" />
                              <span className={toDeleted ? 'italic text-zinc-400' : ''}>
                                {toLabel || 'Dompet (dihapus)'}
                              </span>
                            </span>
                          ) : (
                            <span className={fromDeleted ? 'italic text-zinc-400' : ''}>
                              {fromLabel}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className={`text-sm font-bold shrink-0 ${amountClass}`}>
                        {prefix}
                        {formatRp(tx.amount, hideBalances)}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          {filtered.length > visibleCount && (
            <button
              type="button"
              onClick={() => setVisibleCount((n) => n + 80)}
              className="w-full py-2.5 rounded-2xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-zinc-600 dark:text-zinc-300"
            >
              Muat lebih banyak ({filtered.length - visibleCount} lagi)
            </button>
          )}
        </div>
      )}
      <OptionSheetModal
        open={walletSheetOpen}
        title="Filter Dompet"
        subtitle="Pilih akun untuk menyaring riwayat transaksi"
        options={walletOptions}
        selectedValue={effectiveWalletFilter}
        onSelect={setWalletFilter}
        onClose={() => setWalletSheetOpen(false)}
      />
    </div>
  );
}
