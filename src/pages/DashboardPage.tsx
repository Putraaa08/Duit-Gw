import { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Settings,
  TrendingUp,
  Wallet as WalletIcon,
} from 'lucide-react';
import { CategoryIcon } from '../components/CategoryIcon';
import { OptionSheetModal, type SheetOption } from '../components/OptionSheetModal';
import { PageHeader } from '../components/PageHeader';
import type { Category, StockHolding, Transaction, Wallet } from '../types';
import {
  calculatePeriodSummary,
  calculateStockStats,
  calculateWalletSummaries,
  filterTransactionsByDateRange,
  filterTransactionsByMonth,
  getAvailableMonthKeys,
} from '../utils/calculations';
import {
  formatMonthKey,
  formatPercent,
  formatRp,
  formatRpCompact,
  getWeekRange,
  shiftWeek,
  todayYMD,
} from '../utils/format';

interface DashboardPageProps {
  wallets: Wallet[];
  categories: Category[];
  transactions: Transaction[];
  stocks: StockHolding[];
  hideBalances: boolean;
  includePortfolioInNetWorth: boolean;
  onToggleHideBalances: () => void;
  onOpenSettings: () => void;
  onNavigateAssets: () => void;
  onQuickAddInvestment: () => void;
}

export function DashboardPage({
  wallets,
  categories,
  transactions,
  stocks,
  hideBalances,
  includePortfolioInNetWorth,
  onToggleHideBalances,
  onOpenSettings,
  onNavigateAssets,
  onQuickAddInvestment,
}: DashboardPageProps) {
  const availableMonths = useMemo(() => getAvailableMonthKeys(transactions), [transactions]);

  // Default to the latest month that has transactions, or current month
  const [periodMode, setPeriodMode] = useState<'monthly' | 'weekly'>('monthly');
  const [selectedMonth, setSelectedMonth] = useState<string>(() => availableMonths[0] || 'ALL');
  const [monthSheetOpen, setMonthSheetOpen] = useState(false);
  const [weekSheetOpen, setWeekSheetOpen] = useState(false);
  const [weekAnchor, setWeekAnchor] = useState<string>(() => {
    const latestDate = transactions.reduce(
      (max, tx) => (tx.date > max ? tx.date : max),
      ''
    );
    return latestDate || todayYMD();
  });

  const weekOptions: SheetOption[] = useMemo(() => {
    const map = new Map<string, { start: string; label: string; count: number }>();
    const current = getWeekRange(todayYMD());
    map.set(current.start, { start: current.start, label: current.label, count: 0 });

    const active = getWeekRange(weekAnchor);
    if (!map.has(active.start)) {
      map.set(active.start, { start: active.start, label: active.label, count: 0 });
    }

    for (const tx of transactions) {
      if (!tx.date) continue;
      const wr = getWeekRange(tx.date);
      const prev = map.get(wr.start);
      if (prev) {
        prev.count += 1;
      } else {
        map.set(wr.start, { start: wr.start, label: wr.label, count: 1 });
      }
    }

    return Array.from(map.values())
      .sort((a, b) => b.start.localeCompare(a.start))
      .map((w) => ({
        value: w.start,
        label: w.label,
        subtitle: w.start === current.start ? 'Minggu berjalan saat ini' : undefined,
        badge: `${w.count} tx`,
      }));
  }, [transactions, weekAnchor]);

  const monthOptions: SheetOption[] = useMemo(() => {
    const counts = new Map<string, number>();
    for (const tx of transactions) {
      if (tx.date && tx.date.length >= 7) {
        const mk = tx.date.slice(0, 7);
        counts.set(mk, (counts.get(mk) || 0) + 1);
      }
    }
    return [
      {
        value: 'ALL',
        label: 'Semua Periode',
        subtitle: 'Gabungan seluruh riwayat transaksi',
        badge: `${transactions.length} tx`,
      },
      ...availableMonths.map((mk) => ({
        value: mk,
        label: formatMonthKey(mk),
        badge: `${counts.get(mk) || 0} tx`,
      })),
    ];
  }, [availableMonths, transactions]);

  // Keep selectedMonth valid if data changes (e.g. right after Excel import)
  const effectiveMonth =
    selectedMonth === 'ALL' || availableMonths.includes(selectedMonth)
      ? selectedMonth
      : availableMonths[0] || 'ALL';

  const walletSummaries = useMemo(
    () => calculateWalletSummaries(wallets, transactions),
    [wallets, transactions]
  );

  const totalWalletBalance = useMemo(
    () => walletSummaries.reduce((acc, s) => acc + s.balance, 0),
    [walletSummaries]
  );

  const stockStats = useMemo(() => calculateStockStats(stocks), [stocks]);
  const heroTotal = includePortfolioInNetWorth
    ? totalWalletBalance + stockStats.totalMarketValue
    : totalWalletBalance;

  const weekRange = useMemo(() => getWeekRange(weekAnchor), [weekAnchor]);

  const filteredTx = useMemo(() => {
    if (periodMode === 'monthly') {
      return filterTransactionsByMonth(transactions, effectiveMonth);
    }
    return filterTransactionsByDateRange(transactions, weekRange.start, weekRange.end);
  }, [transactions, periodMode, effectiveMonth, weekRange]);

  const summary = useMemo(
    () => calculatePeriodSummary(filteredTx, categories),
    [filteredTx, categories]
  );

  const handleStepMonth = (dir: -1 | 1) => {
    if (effectiveMonth === 'ALL') {
      setSelectedMonth(availableMonths[0] || 'ALL');
      return;
    }
    const idx = availableMonths.indexOf(effectiveMonth);
    // availableMonths is sorted descending (newest first)
    const nextIdx = dir === -1 ? idx + 1 : idx - 1;
    if (nextIdx >= 0 && nextIdx < availableMonths.length) {
      setSelectedMonth(availableMonths[nextIdx]);
    }
  };

  return (
    <div className="space-y-4 pb-[calc(8.5rem+env(safe-area-inset-bottom))]">
      {/* Sticky Frosted Glass Header */}
      <PageHeader
        left={
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl brand-squircle flex items-center justify-center text-white font-black text-[15px] tracking-tight shrink-0">
              Rp
            </div>
            <div className="min-w-0">
              <h1 className="text-[17px] font-black tracking-tight text-zinc-900 dark:text-white leading-none">
                DUIT GW
              </h1>
              <div className="flex items-center gap-1.5 mt-1">
                <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 truncate">
                  Keuangan Pribadi
                </span>
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-500/12 border border-emerald-500/25 text-[9.5px] font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Lokal
                </span>
              </div>
            </div>
          </div>
        }
        right={
          <>
            <button
              type="button"
              onClick={onToggleHideBalances}
              aria-label={hideBalances ? 'Tampilkan saldo' : 'Sembunyikan saldo'}
              className="w-9 h-9 rounded-2xl glass-icon-btn flex items-center justify-center text-zinc-700 dark:text-zinc-200 active:scale-90 transition-transform"
            >
              {hideBalances ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="Pengaturan"
              className="w-9 h-9 rounded-2xl glass-icon-btn flex items-center justify-center text-zinc-700 dark:text-zinc-200 active:scale-90 transition-transform"
            >
              <Settings className="w-4 h-4" />
            </button>
          </>
        }
      />

      {/* Empty-State Quick Import Banner */}
      {transactions.length === 0 && (
        <button
          type="button"
          onClick={onOpenSettings}
          className="w-full p-3.5 rounded-2xl bg-emerald-500/15 border border-emerald-500/35 flex items-center gap-3 text-left active:scale-[0.99] transition-transform"
        >
          <div className="w-10 h-10 rounded-xl bg-emerald-500 text-zinc-950 flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
              Punya file DUIT GW.xlsx?
            </p>
            <p className="text-[11px] text-zinc-600 dark:text-zinc-400">
              Tap di sini untuk import semua transaksi, saldo awal, target & saham sekaligus.
            </p>
          </div>
        </button>
      )}

      {/* Hero Total Balance Card */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-zinc-900 via-zinc-900 to-emerald-950 dark:from-zinc-900 dark:via-zinc-900 dark:to-emerald-950/90 text-white p-5 border border-zinc-800 shadow-xl">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            {includePortfolioInNetWorth ? 'Total Net Worth' : 'Total Saldo Aktual'}
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 text-[10px] font-semibold">
            <WalletIcon className="w-3 h-3" />
            {wallets.length} Dompet
          </span>
        </div>

        <p className="text-3xl font-black tracking-tight mt-1.5">
          {formatRp(heroTotal, hideBalances)}
        </p>

        {includePortfolioInNetWorth && stockStats.totalMarketValue > 0 && (
          <p className="text-[11px] text-zinc-400 mt-1">
            Dompet {formatRp(totalWalletBalance, hideBalances)} + Saham IDX{' '}
            {formatRp(stockStats.totalMarketValue, hideBalances)}
          </p>
        )}

        {/* 4 Wallet Mini Grid */}
        <div className="grid grid-cols-2 gap-2 mt-4">
          {walletSummaries.map(({ wallet, balance }) => (
            <button
              key={wallet.id}
              type="button"
              onClick={onNavigateAssets}
              className="flex items-center justify-between px-3 py-2.5 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 text-left transition-colors"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: wallet.color }}
                  />
                  <span className="text-[11px] font-semibold text-zinc-300 truncate">
                    {wallet.name}
                  </span>
                </div>
                <p className="text-sm font-bold text-white mt-0.5 truncate">
                  {formatRp(balance, hideBalances)}
                </p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Period Filter: Monthly vs Weekly */}
      <section className="rounded-3xl glass-card p-4 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex p-1 rounded-2xl glass-segment shrink-0">
            <button
              type="button"
              onClick={() => setPeriodMode('monthly')}
              className={`px-2.5 py-1 rounded-xl text-[11px] font-bold transition-all ${
                periodMode === 'monthly'
                  ? 'bg-emerald-500/90 text-zinc-950 shadow-sm shadow-emerald-500/30'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              Bulanan
            </button>
            <button
              type="button"
              onClick={() => setPeriodMode('weekly')}
              className={`px-2.5 py-1 rounded-xl text-[11px] font-bold transition-all ${
                periodMode === 'weekly'
                  ? 'bg-emerald-500/90 text-zinc-950 shadow-sm shadow-emerald-500/30'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              Mingguan
            </button>
          </div>

          {periodMode === 'monthly' ? (
            <div className="flex items-center gap-1 ml-auto">
              <button
                type="button"
                onClick={() => handleStepMonth(-1)}
                className="w-7 h-7 rounded-xl glass-icon-btn flex items-center justify-center text-zinc-700 dark:text-zinc-200 active:scale-90 transition-transform shrink-0"
                aria-label="Bulan sebelumnya"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setMonthSheetOpen(true)}
                className="inline-flex items-center gap-1 text-[11.5px] font-semibold glass-icon-btn text-zinc-900 dark:text-zinc-100 px-3 py-1.5 rounded-xl whitespace-nowrap active:scale-95 transition-transform"
              >
                <span>{effectiveMonth === 'ALL' ? 'Semua' : formatMonthKey(effectiveMonth)}</span>
                <ChevronDown className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              </button>
              <button
                type="button"
                onClick={() => handleStepMonth(1)}
                className="w-7 h-7 rounded-xl glass-icon-btn flex items-center justify-center text-zinc-700 dark:text-zinc-200 active:scale-90 transition-transform shrink-0"
                aria-label="Bulan berikutnya"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1 ml-auto">
              <button
                type="button"
                onClick={() => setWeekAnchor((prev) => shiftWeek(prev, -1))}
                className="w-7 h-7 rounded-xl glass-icon-btn flex items-center justify-center text-zinc-700 dark:text-zinc-200 active:scale-90 transition-transform shrink-0"
                aria-label="Minggu sebelumnya"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setWeekSheetOpen(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl glass-icon-btn text-[11px] font-semibold text-zinc-900 dark:text-zinc-100 whitespace-nowrap active:scale-95 transition-transform"
              >
                <span>{weekRange.label}</span>
                <ChevronDown className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              </button>
              <button
                type="button"
                onClick={() => setWeekAnchor((prev) => shiftWeek(prev, 1))}
                className="w-7 h-7 rounded-xl glass-icon-btn flex items-center justify-center text-zinc-700 dark:text-zinc-200 active:scale-90 transition-transform shrink-0"
                aria-label="Minggu berikutnya"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Income vs Expense vs Sisa */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/20">
            <div className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 text-[11px] font-semibold">
              <ArrowDownLeft className="w-3.5 h-3.5" />
              <span>Pemasukan</span>
            </div>
            <p className="text-base font-extrabold text-zinc-900 dark:text-white mt-1">
              {formatRp(summary.income, hideBalances)}
            </p>
          </div>

          <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/20">
            <div className="flex items-center gap-1 text-rose-600 dark:text-rose-400 text-[11px] font-semibold">
              <ArrowUpRight className="w-3.5 h-3.5" />
              <span>Pengeluaran Harian</span>
            </div>
            <p className="text-base font-extrabold text-zinc-900 dark:text-white mt-1">
              {formatRp(summary.expense, hideBalances)}
            </p>
          </div>
        </div>

        {/* Separated Investment Allocation Row (Per User Choice A2) */}
        <div className="flex items-center justify-between px-3.5 py-2.5 rounded-2xl bg-teal-500/10 border border-teal-500/20">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-xl bg-teal-500/20 text-teal-600 dark:text-teal-400 flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-bold text-teal-700 dark:text-teal-300">
                Alokasi Investasi
              </p>
              <p className="text-[10px] text-zinc-500 dark:text-zinc-400">
                Dipisah dari pengeluaran harian
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-extrabold text-teal-700 dark:text-teal-300">
              {formatRp(summary.investment, hideBalances)}
            </span>
            <button
              type="button"
              onClick={onQuickAddInvestment}
              className="px-2 py-1 rounded-lg bg-teal-500/20 text-teal-700 dark:text-teal-300 text-[11px] font-bold"
            >
              +
            </button>
          </div>
        </div>

        {/* Net Remaining */}
        <div className="flex items-center justify-between px-3.5 py-2.5 rounded-2xl bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
          <div>
            <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-300">
              Sisa {periodMode === 'monthly' ? 'Periode Ini' : 'Minggu Ini'}
            </p>
            {summary.investment > 0 && (
              <p className="text-[10px] text-zinc-500">
                Sebelum investasi: {formatRp(summary.surplusBeforeInvestment, hideBalances)}
              </p>
            )}
          </div>
          <p
            className={`text-base font-extrabold ${
              summary.netRemaining >= 0
                ? 'text-violet-600 dark:text-violet-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {formatRp(summary.netRemaining, hideBalances)}
          </p>
        </div>

        {/* Spending Breakdown Bars (Replaces SPARKLINE) */}
        <div className="pt-1 space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-500">
              Breakdown Pengeluaran
            </h2>
            <span className="text-[11px] text-zinc-400">
              {summary.breakdown.length} kategori aktif
            </span>
          </div>

          {summary.breakdown.length === 0 ? (
            <p className="text-xs text-zinc-500 py-4 text-center">
              Belum ada pengeluaran di periode ini.
            </p>
          ) : (
            <div className="space-y-2.5">
              {summary.breakdown.map((item) => (
                <div key={item.category} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: `${item.color}20`,
                          color: item.color,
                        }}
                      >
                        <CategoryIcon name={item.icon} className="w-3.5 h-3.5" />
                      </span>
                      <span className="font-semibold text-zinc-800 dark:text-zinc-200 truncate">
                        {item.category}
                      </span>
                      <span className="text-[10px] text-zinc-400">
                        {item.count}x · {Math.round(item.shareOfTotal * 100)}%
                      </span>
                    </div>
                    <span className="font-bold text-zinc-900 dark:text-zinc-100 shrink-0">
                      {formatRp(item.amount, hideBalances)}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.max(4, Math.round(item.ratio * 100))}%`,
                        backgroundColor: item.color,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Compact IDX Portfolio Teaser */}
      {stocks.length > 0 && (
        <button
          type="button"
          onClick={onNavigateAssets}
          className="w-full text-left rounded-3xl glass-card p-4 flex items-center justify-between active:scale-[0.99] transition-transform"
        >
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
              Portofolio IDX ({stocks.length} Emiten)
            </p>
            <p className="text-lg font-extrabold text-zinc-900 dark:text-white mt-0.5">
              {formatRp(stockStats.totalMarketValue, hideBalances)}
            </p>
            <p className="text-[11px] text-zinc-500">
              Modal {formatRpCompact(stockStats.totalInvested, hideBalances)}
            </p>
          </div>
          <div className="text-right">
            <span
              className={`inline-block px-2.5 py-1 rounded-xl text-xs font-bold ${
                stockStats.totalPnl >= 0
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
              }`}
            >
              {formatPercent(stockStats.totalPnlRatio)}
            </span>
            <p
              className={`text-xs font-bold mt-1 ${
                stockStats.totalPnl >= 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {stockStats.totalPnl >= 0 ? '+' : ''}
              {formatRp(stockStats.totalPnl, hideBalances)}
            </p>
          </div>
        </button>
      )}
      {/* Custom Liquid Glass Month Picker Sheet */}
      <OptionSheetModal
        open={monthSheetOpen}
        title="Pilih Periode Bulan"
        subtitle="Filter ringkasan arus kas bulanan"
        options={monthOptions}
        selectedValue={effectiveMonth}
        onSelect={setSelectedMonth}
        onClose={() => setMonthSheetOpen(false)}
      />

      {/* Custom Liquid Glass Week Picker Sheet */}
      <OptionSheetModal
        open={weekSheetOpen}
        title="Pilih Rentang Minggu"
        subtitle="Minggu otomatis Senin – Minggu"
        options={weekOptions}
        selectedValue={weekRange.start}
        onSelect={setWeekAnchor}
        onClose={() => setWeekSheetOpen(false)}
      />
    </div>
  );
}
