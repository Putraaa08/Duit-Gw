import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Briefcase,
  Check,
  Pencil,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Trash2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { BottomSheet } from '../components/BottomSheet';
import { PageHeader } from '../components/PageHeader';
import { createId, db, getSetting, setSetting } from '../db';
import type { StockHolding, Transaction, Wallet } from '../types';
import { calculateStockStats, calculateWalletSummaries } from '../utils/calculations';
import { formatPercent, formatRp, todayYMD } from '../utils/format';
import { refreshIdxPrices } from '../utils/idxPrice';

interface AssetsPageProps {
  wallets: Wallet[];
  transactions: Transaction[];
  stocks: StockHolding[];
  hideBalances: boolean;
  onNotify: (msg: string) => void;
}

const WALLET_COLORS = ['#3b82f6', '#f97316', '#10b981', '#ef4444', '#a855f7', '#06b6d4', '#eab308'];

export function AssetsPage({
  wallets,
  transactions,
  stocks,
  hideBalances,
  onNotify,
}: AssetsPageProps) {
  const summaries = useMemo(
    () => calculateWalletSummaries(wallets, transactions),
    [wallets, transactions]
  );
  const totalWalletBalance = useMemo(
    () => summaries.reduce((acc, s) => acc + s.balance, 0),
    [summaries]
  );
  const stockStats = useMemo(() => calculateStockStats(stocks), [stocks]);

  // Wallet modals
  const [editingWallet, setEditingWallet] = useState<Wallet | null>(null);
  const [walletName, setWalletName] = useState('');
  const [walletInitBal, setWalletInitBal] = useState('');
  const [walletColor, setWalletColor] = useState(WALLET_COLORS[0]);
  const [showAddWallet, setShowAddWallet] = useState(false);

  // Reconcile (Koreksi Saldo) modal
  const [reconcileWallet, setReconcileWallet] = useState<{ wallet: Wallet; balance: number } | null>(
    null
  );
  const [actualBalanceInput, setActualBalanceInput] = useState('');

  // Delete Wallet confirmation modal
  const [deletingWallet, setDeletingWallet] = useState<Wallet | null>(null);
  const [deleteStrategy, setDeleteStrategy] = useState<'migrate' | 'keep_orphan'>('migrate');
  const [migrateTargetId, setMigrateTargetId] = useState('');
  const [deletingBusy, setDeletingBusy] = useState(false);

  // Stock modal
  const [showStockModal, setShowStockModal] = useState(false);
  const [editingStock, setEditingStock] = useState<StockHolding | null>(null);
  const [ticker, setTicker] = useState('');
  const [lots, setLots] = useState('');
  const [avgPrice, setAvgPrice] = useState('');
  const [currentPrice, setCurrentPrice] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const otherWalletsForDelete = useMemo(
    () => (deletingWallet ? wallets.filter((w) => w.id !== deletingWallet.id) : []),
    [wallets, deletingWallet]
  );

  const affectedTxForDelete = useMemo(
    () =>
      deletingWallet
        ? transactions.filter(
            (tx) => tx.walletId === deletingWallet.id || tx.toWalletId === deletingWallet.id
          )
        : [],
    [transactions, deletingWallet]
  );

  const requestDeleteWallet = (w: Wallet) => {
    if (wallets.length <= 1) {
      onNotify('Minimal harus tersisa 1 dompet aktif');
      return;
    }
    const others = wallets.filter((x) => x.id !== w.id);
    setShowAddWallet(false);
    setDeletingWallet(w);
    setDeleteStrategy('migrate');
    setMigrateTargetId(others[0]?.id || '');
  };

  const confirmDeleteWallet = async () => {
    if (!deletingWallet || wallets.length <= 1) return;
    setDeletingBusy(true);
    try {
      const w = deletingWallet;
      const affected = transactions.filter(
        (tx) => tx.walletId === w.id || tx.toWalletId === w.id
      );
      const remainingWallets = wallets.filter((x) => x.id !== w.id);
      const fallbackWalletId = remainingWallets[0]?.id || '';

      await db.transaction('rw', [db.wallets, db.transactions, db.settings], async () => {
        if (affected.length > 0) {
          if (deleteStrategy === 'migrate' && migrateTargetId) {
            const updates = affected.map((tx) => ({
              ...tx,
              walletId: tx.walletId === w.id ? migrateTargetId : tx.walletId,
              toWalletId: tx.toWalletId === w.id ? migrateTargetId : tx.toWalletId,
              deletedWalletName: tx.walletId === w.id ? undefined : tx.deletedWalletName,
              deletedToWalletName: tx.toWalletId === w.id ? undefined : tx.deletedToWalletName,
            }));
            await db.transactions.bulkPut(updates);
          } else {
            const updates = affected.map((tx) => ({
              ...tx,
              deletedWalletName: tx.walletId === w.id ? w.name : tx.deletedWalletName,
              deletedToWalletName: tx.toWalletId === w.id ? w.name : tx.deletedToWalletName,
            }));
            await db.transactions.bulkPut(updates);
          }
        }

        await db.wallets.delete(w.id);

        const lastWallet = await getSetting('lastWalletId', '');
        if (lastWallet === w.id) {
          const nextDefault =
            deleteStrategy === 'migrate' && migrateTargetId ? migrateTargetId : fallbackWalletId;
          await setSetting('lastWalletId', nextDefault);
        }
      });

      if (affected.length === 0) {
        onNotify(`Dompet ${w.name} dihapus`);
      } else if (deleteStrategy === 'migrate' && migrateTargetId) {
        const destName = wallets.find((x) => x.id === migrateTargetId)?.name || 'dompet lain';
        onNotify(`Dompet ${w.name} dihapus · ${affected.length} transaksi dipindah ke ${destName}`);
      } else {
        onNotify(`Dompet ${w.name} dihapus · ${affected.length} riwayat tetap tersimpan`);
      }
      setDeletingWallet(null);
    } finally {
      setDeletingBusy(false);
    }
  };

  const openAddWallet = () => {
    setEditingWallet(null);
    setWalletName('');
    setWalletInitBal('0');
    setWalletColor(WALLET_COLORS[wallets.length % WALLET_COLORS.length]);
    setShowAddWallet(true);
  };

  const openEditWallet = (w: Wallet) => {
    setEditingWallet(w);
    setWalletName(w.name);
    setWalletInitBal(String(w.initialBalance));
    setWalletColor(w.color);
    setShowAddWallet(true);
  };

  const saveWallet = async () => {
    const cleanName = walletName.trim();
    if (!cleanName) return;
    const initBal = Math.round(Number(walletInitBal || '0'));

    if (editingWallet) {
      await db.wallets.update(editingWallet.id, {
        name: cleanName,
        initialBalance: initBal,
        color: walletColor,
      });
      onNotify(`Dompet ${cleanName} diperbarui`);
    } else {
      await db.wallets.put({
        id: createId('wallet'),
        name: cleanName,
        initialBalance: initBal,
        color: walletColor,
        sortOrder: wallets.length + 1,
      });
      onNotify(`Dompet ${cleanName} ditambahkan`);
    }
    setShowAddWallet(false);
  };

  const applyReconcile = async () => {
    if (!reconcileWallet) return;
    const target = Math.round(Number(actualBalanceInput || '0'));
    const diff = target - reconcileWallet.balance;
    if (diff === 0) {
      setReconcileWallet(null);
      return;
    }
    await db.transactions.put({
      id: createId('tx'),
      date: todayYMD(),
      type: 'adjustment',
      adjustmentDirection: diff > 0 ? 'in' : 'out',
      amount: Math.abs(diff),
      category: 'Penyesuaian',
      walletId: reconcileWallet.wallet.id,
      note: 'Penyesuaian saldo aktual',
      createdAt: Date.now(),
    });
    onNotify(`Saldo ${reconcileWallet.wallet.name} disesuaikan ke ${formatRp(target)}`);
    setReconcileWallet(null);
  };

  const openAddStock = () => {
    setEditingStock(null);
    setTicker('');
    setLots('');
    setAvgPrice('');
    setCurrentPrice('');
    setShowStockModal(true);
  };

  const openEditStock = (s: StockHolding) => {
    setEditingStock(s);
    setTicker(s.ticker);
    setLots(String(s.lots));
    setAvgPrice(String(s.avgPrice));
    setCurrentPrice(String(s.currentPrice));
    setShowStockModal(true);
  };

  const saveStock = async () => {
    const cleanTicker = ticker.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!cleanTicker) return;
    const parsedLots = Math.max(0, Number(lots || '0'));
    const parsedAvg = Math.max(0, Math.round(Number(avgPrice || '0')));
    const parsedCur = Math.max(0, Math.round(Number(currentPrice || String(parsedAvg))));

    const record: StockHolding = {
      id: editingStock ? editingStock.id : createId('stock'),
      ticker: cleanTicker,
      lots: parsedLots,
      avgPrice: parsedAvg,
      currentPrice: parsedCur,
      lastPriceUpdatedAt: new Date().toISOString(),
      priceSource: 'manual',
    };
    await db.stocks.put(record);
    setShowStockModal(false);
    onNotify(`Saham ${cleanTicker} tersimpan`);
  };

  const deleteStock = async (s: StockHolding) => {
    await db.stocks.delete(s.id);
    onNotify(`Saham ${s.ticker} dihapus`);
  };

  const handleRefreshPrices = async () => {
    if (stocks.length === 0) return;
    setRefreshing(true);
    try {
      const res = await refreshIdxPrices(stocks);
      if (res.offline) {
        onNotify('Sedang offline — menggunakan harga terakhir yang tersimpan');
      } else if (res.updated > 0) {
        onNotify(`Harga ${res.updated} emiten IDX diperbarui!`);
      } else {
        onNotify('Gagal fetch harga IDX live — kamu tetap bisa edit harga manual');
      }
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="space-y-5 pb-[calc(8.5rem+env(safe-area-inset-bottom))]">
      <PageHeader
        left={
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl brand-squircle text-white flex items-center justify-center shrink-0">
              <Briefcase className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-[17px] font-black tracking-tight text-zinc-900 dark:text-white leading-none">
                Aset & Saham
              </h1>
              <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mt-1 truncate">
                Net Worth {formatRp(totalWalletBalance + stockStats.totalMarketValue, hideBalances)}
              </p>
            </div>
          </div>
        }
        right={
          <button
            type="button"
            onClick={openAddWallet}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-full glass-icon-btn text-xs font-bold text-emerald-600 dark:text-emerald-400 active:scale-95 transition-transform whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            Dompet
          </button>
        }
      />

      {/* Wallets Section (ASET) */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Dompet ({formatRp(totalWalletBalance, hideBalances)})
            </h2>
          </div>
          <span className="text-[11px] font-medium text-zinc-400">
            {wallets.length} akun aktif
          </span>
        </div>

        <div className="space-y-2.5">
          {summaries.map(({ wallet, totalIn, totalOut, balance }) => (
            <div
              key={wallet.id}
              className="rounded-3xl glass-card p-4 space-y-2.5"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span
                    className="w-3 h-3 rounded-full"
                    style={{ backgroundColor: wallet.color }}
                  />
                  <span className="font-bold text-sm text-zinc-900 dark:text-white">
                    {wallet.name}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setReconcileWallet({ wallet, balance });
                      setActualBalanceInput(String(balance));
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-[11px] font-semibold text-zinc-600 dark:text-zinc-300"
                    title="Sesuaikan saldo jika beda dengan saldo fisik/aplikasi"
                  >
                    <SlidersHorizontal className="w-3 h-3" />
                    Koreksi
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditWallet(wallet)}
                    className="p-1.5 rounded-lg text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    title="Edit dompet"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => requestDeleteWallet(wallet)}
                    disabled={wallets.length <= 1}
                    className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                    title={
                      wallets.length <= 1
                        ? 'Minimal harus tersisa 1 dompet'
                        : `Hapus ${wallet.name}`
                    }
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <p className="text-xl font-black text-zinc-900 dark:text-white">
                {formatRp(balance, hideBalances)}
              </p>

              <div className="grid grid-cols-3 gap-2 pt-1.5 border-t border-zinc-100 dark:border-zinc-800/80 text-[11px]">
                <div>
                  <span className="text-zinc-400 block">Saldo Awal</span>
                  <span className="font-semibold text-zinc-700 dark:text-zinc-300">
                    {formatRp(wallet.initialBalance, hideBalances)}
                  </span>
                </div>
                <div>
                  <span className="text-emerald-500 block">Masuk</span>
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                    +{formatRp(totalIn, hideBalances)}
                  </span>
                </div>
                <div>
                  <span className="text-rose-500 block">Keluar</span>
                  <span className="font-semibold text-rose-600 dark:text-rose-400">
                    -{formatRp(totalOut, hideBalances)}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* IDX Portfolio Section */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-500">
            Portofolio Saham IDX
          </h2>
          <div className="flex items-center gap-1.5">
            {stocks.length > 0 && (
              <button
                type="button"
                disabled={refreshing}
                onClick={handleRefreshPrices}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-sky-600 dark:text-sky-400 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                Harga Live
              </button>
            )}
            <button
              type="button"
              onClick={openAddStock}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-bold"
            >
              <Plus className="w-3.5 h-3.5" />
              Saham
            </button>
          </div>
        </div>

        {/* Portfolio Summary Card */}
        <div className="rounded-2xl bg-gradient-to-br from-zinc-900 to-teal-950 text-white p-4 border border-zinc-800">
          <div className="grid grid-cols-3 gap-2">
            <div>
              <span className="text-[10px] uppercase tracking-wider text-zinc-400">Modal</span>
              <p className="text-sm font-bold mt-0.5">
                {formatRp(stockStats.totalInvested, hideBalances)}
              </p>
            </div>
            <div>
              <span className="text-[10px] uppercase tracking-wider text-zinc-400">Market Val</span>
              <p className="text-sm font-bold mt-0.5">
                {formatRp(stockStats.totalMarketValue, hideBalances)}
              </p>
            </div>
            <div className="text-right">
              <span className="text-[10px] uppercase tracking-wider text-zinc-400">PnL</span>
              <p
                className={`text-sm font-extrabold mt-0.5 ${
                  stockStats.totalPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {formatPercent(stockStats.totalPnlRatio)}
              </p>
              <p
                className={`text-[10px] font-semibold ${
                  stockStats.totalPnl >= 0 ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {stockStats.totalPnl >= 0 ? '+' : ''}
                {formatRp(stockStats.totalPnl, hideBalances)}
              </p>
            </div>
          </div>
        </div>

        {stockStats.items.length === 0 ? (
          <div className="rounded-3xl glass-card p-5 text-center text-xs text-zinc-500">
            Belum ada emiten saham IDX. Tap <b>+ Saham</b> atau import dari DUIT GW.xlsx.
          </div>
        ) : (
          <div className="space-y-2.5">
            {stockStats.items.map(({ stock, invested, marketValue, pnl, pnlRatio }) => {
              const isGain = pnl >= 0;
              return (
                <div
                  key={stock.id}
                  className="rounded-3xl glass-card p-4 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-1 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-black tracking-wide">
                        {stock.ticker}
                      </span>
                      <span className="text-xs font-semibold text-zinc-500">
                        {stock.lots} Lot
                      </span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-500">
                        {stock.priceSource === 'live' ? 'Live' : 'Tersimpan'}
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditStock(stock)}
                        className="p-1.5 rounded-lg text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteStock(stock)}
                        className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/10"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <span className="text-[10px] text-zinc-400 block">Invested</span>
                      <span className="font-bold text-zinc-800 dark:text-zinc-200">
                        {formatRp(invested, hideBalances)}
                      </span>
                      <span className="text-[10px] text-zinc-500 block">
                        Avg {formatRp(stock.avgPrice, hideBalances)}
                      </span>
                    </div>

                    <div>
                      <span className="text-[10px] text-zinc-400 block">Market Val</span>
                      <span className="font-bold text-zinc-900 dark:text-white">
                        {formatRp(marketValue, hideBalances)}
                      </span>
                      <span className="text-[10px] text-zinc-500 block">
                        Last {formatRp(stock.currentPrice, hideBalances)}
                      </span>
                    </div>

                    <div className="text-right">
                      <span className="text-[10px] text-zinc-400 block">PnL</span>
                      <span
                        className={`inline-flex items-center gap-0.5 font-extrabold ${
                          isGain ? 'text-emerald-500' : 'text-rose-500'
                        }`}
                      >
                        {isGain ? (
                          <TrendingUp className="w-3 h-3" />
                        ) : (
                          <TrendingDown className="w-3 h-3" />
                        )}
                        {formatPercent(pnlRatio)}
                      </span>
                      <span
                        className={`text-[10px] font-semibold block ${
                          isGain ? 'text-emerald-500' : 'text-rose-500'
                        }`}
                      >
                        {isGain ? '+' : ''}
                        {formatRp(pnl, hideBalances)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Add/Edit Wallet BottomSheet */}
      <BottomSheet
        open={showAddWallet}
        onClose={() => setShowAddWallet(false)}
        title={editingWallet ? `Edit ${editingWallet.name}` : 'Tambah Dompet Baru'}
        contentClassName="px-5 py-4 space-y-4"
      >
        <div className="space-y-3">
          <div>
            <label className="text-xs text-zinc-500 dark:text-zinc-400 block mb-1">Nama Dompet</label>
            <input
              type="text"
              value={walletName}
              onChange={(e) => setWalletName(e.target.value)}
              placeholder="Contoh: BCA, GoPay, Bibit"
              className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100"
            />
          </div>
          <div>
            <label className="text-xs text-zinc-500 dark:text-zinc-400 block mb-1">Saldo Awal (Rp)</label>
            <input
              type="number"
              inputMode="numeric"
              value={walletInitBal}
              onChange={(e) => setWalletInitBal(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100"
            />
          </div>
          <div>
            <label className="text-xs text-zinc-500 dark:text-zinc-400 block mb-1.5">Warna</label>
            <div className="flex gap-2">
              {WALLET_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setWalletColor(c)}
                  className={`w-7 h-7 rounded-full transition-transform ${
                    walletColor === c ? 'scale-125 ring-2 ring-white dark:ring-zinc-400' : ''
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>
        </div>
        <div className="space-y-2">
          <button
            type="button"
            onClick={saveWallet}
            className="w-full py-3 rounded-2xl bg-emerald-500 text-zinc-950 font-bold text-sm flex items-center justify-center gap-1.5"
          >
            <Check className="w-4 h-4" />
            Simpan Dompet
          </button>
          {editingWallet && (
            <button
              type="button"
              disabled={wallets.length <= 1}
              onClick={() => requestDeleteWallet(editingWallet)}
              className="w-full py-2.5 rounded-2xl border border-rose-500/30 bg-rose-500/10 text-rose-500 font-semibold text-xs flex items-center justify-center gap-1.5 disabled:opacity-35 disabled:cursor-not-allowed"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {wallets.length <= 1
                ? 'Tidak bisa hapus (dompet terakhir)'
                : `Hapus Dompet ${editingWallet.name}`}
            </button>
          )}
        </div>
      </BottomSheet>

      {/* Delete Wallet Confirmation BottomSheet */}
      <BottomSheet
        open={Boolean(deletingWallet)}
        onClose={() => !deletingBusy && setDeletingWallet(null)}
        disableDismiss={deletingBusy}
        zIndexClass="z-[105]"
        maxHeightClass="max-h-[85dvh]"
        contentClassName="px-5 py-4 space-y-4"
        title={deletingWallet ? `Hapus Dompet ${deletingWallet.name}?` : 'Hapus Dompet'}
        subtitle={
          affectedTxForDelete.length === 0
            ? 'Belum ada riwayat transaksi di dompet ini'
            : `Dipakai oleh ${affectedTxForDelete.length} riwayat transaksi`
        }
        headerLeft={
          <div className="w-9 h-9 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-500 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-4 h-4" />
          </div>
        }
      >
        {deletingWallet && (
          <>
            {affectedTxForDelete.length === 0 ? (
              <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                Dompet <b>{deletingWallet.name}</b> akan dihapus permanen dari daftar dompetmu.
              </p>
            ) : (
              <div className="space-y-2.5">
                <p className="text-xs text-zinc-600 dark:text-zinc-300">
                  Pilih perlakuan untuk <b>{affectedTxForDelete.length} transaksi</b> lama agar data tetap rapi:
                </p>

                {/* Option 1: Migrate to another wallet */}
                <button
                  type="button"
                  onClick={() => setDeleteStrategy('migrate')}
                  className={`w-full p-3.5 rounded-2xl border text-left transition-all ${
                    deleteStrategy === 'migrate'
                      ? 'border-emerald-500 bg-emerald-500/12'
                      : 'border-zinc-200 dark:border-white/10 bg-zinc-900/[0.03] dark:bg-white/[0.04]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ArrowRightLeft className="w-4 h-4 text-emerald-500 shrink-0" />
                      <span className="text-xs font-bold text-zinc-900 dark:text-white">
                        Pindahkan semua transaksi ke dompet lain
                      </span>
                    </div>
                    <span
                      className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                        deleteStrategy === 'migrate'
                          ? 'border-emerald-500 bg-emerald-500'
                          : 'border-zinc-400 dark:border-zinc-600'
                      }`}
                    >
                      {deleteStrategy === 'migrate' && (
                        <Check className="w-2.5 h-2.5 text-zinc-950 stroke-[3]" />
                      )}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
                    Rekomendasi — riwayat tetap utuh dan terhitung di dompet tujuan.
                  </p>
                </button>

                {deleteStrategy === 'migrate' && otherWalletsForDelete.length > 0 && (
                  <div className="pl-2 space-y-1.5">
                    <p className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                      Pindahkan ke dompet:
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {otherWalletsForDelete.map((w) => {
                        const active = migrateTargetId === w.id;
                        return (
                          <button
                            key={w.id}
                            type="button"
                            onClick={() => setMigrateTargetId(w.id)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 transition-all active:scale-95 ${
                              active
                                ? 'border-emerald-500 bg-emerald-500/20 text-emerald-700 dark:text-emerald-200'
                                : 'border-zinc-200 dark:border-white/10 bg-zinc-100 dark:bg-white/5 text-zinc-700 dark:text-zinc-300'
                            }`}
                          >
                            <span
                              className="w-2 h-2 rounded-full"
                              style={{ backgroundColor: w.color }}
                            />
                            {w.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Option 2: Delete wallet only, keep transactions labeled (dihapus) */}
                <button
                  type="button"
                  onClick={() => setDeleteStrategy('keep_orphan')}
                  className={`w-full p-3.5 rounded-2xl border text-left transition-all ${
                    deleteStrategy === 'keep_orphan'
                      ? 'border-rose-500 bg-rose-500/12'
                      : 'border-zinc-200 dark:border-white/10 bg-zinc-900/[0.03] dark:bg-white/[0.04]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Trash2 className="w-4 h-4 text-rose-500 shrink-0" />
                      <span className="text-xs font-bold text-zinc-900 dark:text-white">
                        Tetap hapus dompet saja
                      </span>
                    </div>
                    <span
                      className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                        deleteStrategy === 'keep_orphan'
                          ? 'border-rose-500 bg-rose-500'
                          : 'border-zinc-400 dark:border-zinc-600'
                      }`}
                    >
                      {deleteStrategy === 'keep_orphan' && (
                        <Check className="w-2.5 h-2.5 text-white stroke-[3]" />
                      )}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
                    Riwayat lama tetap aman dengan label <b>{deletingWallet.name} (dihapus)</b>, saldo dompet ini dikeluarkan dari Total Saldo.
                  </p>
                </button>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                disabled={deletingBusy}
                onClick={() => setDeletingWallet(null)}
                className="py-3 rounded-2xl bg-zinc-200 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 font-semibold text-sm"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={
                  deletingBusy ||
                  (affectedTxForDelete.length > 0 &&
                    deleteStrategy === 'migrate' &&
                    !migrateTargetId)
                }
                onClick={confirmDeleteWallet}
                className="py-3 rounded-2xl bg-rose-500 hover:bg-rose-400 disabled:opacity-50 text-white font-bold text-sm"
              >
                {deletingBusy ? 'Menghapus...' : 'Hapus Dompet'}
              </button>
            </div>
          </>
        )}
      </BottomSheet>

      {/* Reconcile Wallet BottomSheet */}
      <BottomSheet
        open={Boolean(reconcileWallet)}
        onClose={() => setReconcileWallet(null)}
        title={reconcileWallet ? `Koreksi Saldo ${reconcileWallet.wallet.name}` : 'Koreksi Saldo'}
        contentClassName="px-5 py-4 space-y-4"
      >
        {reconcileWallet && (
          <>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Saldo tercatat: <b>{formatRp(reconcileWallet.balance)}</b>. Masukkan saldo asli di aplikasi/dompetmu sekarang, selisihnya akan dicatat otomatis sebagai Penyesuaian.
            </p>
            <input
              type="number"
              inputMode="numeric"
              value={actualBalanceInput}
              onChange={(e) => setActualBalanceInput(e.target.value)}
              placeholder="Saldo aktual sekarang (Rp)"
              className="w-full px-3.5 py-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-base font-bold text-zinc-900 dark:text-zinc-100"
            />
            <button
              type="button"
              onClick={applyReconcile}
              className="w-full py-3 rounded-2xl bg-amber-500 text-zinc-950 font-bold text-sm"
            >
              Terapkan Koreksi
            </button>
          </>
        )}
      </BottomSheet>

      {/* Add/Edit Stock BottomSheet */}
      <BottomSheet
        open={showStockModal}
        onClose={() => setShowStockModal(false)}
        title={editingStock ? `Edit Saham ${editingStock.ticker}` : 'Tambah Saham IDX'}
        contentClassName="px-5 py-4 space-y-3.5"
      >
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="text-xs text-zinc-500 dark:text-zinc-400 block mb-1">Kode Emiten IDX</label>
            <input
              type="text"
              value={ticker}
              onChange={(e) => setTicker(e.target.value.toUpperCase())}
              placeholder="BBRI / BBCA"
              maxLength={6}
              className="w-full px-3 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm font-bold uppercase text-zinc-900 dark:text-zinc-100"
            />
          </div>
          <div>
            <label className="text-xs text-zinc-500 dark:text-zinc-400 block mb-1">Jumlah Lot (1 lot = 100 lbr)</label>
            <input
              type="number"
              inputMode="numeric"
              value={lots}
              onChange={(e) => setLots(e.target.value)}
              placeholder="3"
              className="w-full px-3 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100"
            />
          </div>
          <div>
            <label className="text-xs text-zinc-500 dark:text-zinc-400 block mb-1">Avg Buy / Lembar (Rp)</label>
            <input
              type="number"
              inputMode="numeric"
              value={avgPrice}
              onChange={(e) => setAvgPrice(e.target.value)}
              placeholder="4500"
              className="w-full px-3 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100"
            />
          </div>
          <div>
            <label className="text-xs text-zinc-500 dark:text-zinc-400 block mb-1">Harga Pasar (Rp)</label>
            <input
              type="number"
              inputMode="numeric"
              value={currentPrice}
              onChange={(e) => setCurrentPrice(e.target.value)}
              placeholder="Otomatis / manual"
              className="w-full px-3 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100"
            />
          </div>
        </div>

        <button
          type="button"
          onClick={saveStock}
          className="w-full py-3 rounded-2xl bg-emerald-500 text-zinc-950 font-bold text-sm"
        >
          Simpan Saham
        </button>
      </BottomSheet>
    </div>
  );
}
