import { useCallback, useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { BottomNav, type TabKey } from './components/BottomNav';
import { PinLockScreen } from './components/PinLockScreen';
import { QuickAddModal } from './components/QuickAddModal';
import { SettingsModal } from './components/SettingsModal';
import { SheetProvider } from './context/SheetContext';
import { db, ensureInitialized, getSetting, setSetting } from './db';
import { AssetsPage } from './pages/AssetsPage';
import { DashboardPage } from './pages/DashboardPage';
import { TargetsPage } from './pages/TargetsPage';
import { TransactionsPage } from './pages/TransactionsPage';
import type {
  Category,
  SavingTarget,
  StockHolding,
  Transaction,
  TransactionType,
  Wallet,
} from './types';
import { isPinEnabled } from './utils/pin';

export default function App() {
  const [ready, setReady] = useState(false);
  const [activeTab, setActiveTab] = useState<TabKey>('dashboard');

  // Modals
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickAddType, setQuickAddType] = useState<TransactionType>('expense');
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Security & Preferences
  const [pinEnabled, setPinEnabled] = useState(false);
  const [locked, setLocked] = useState(false);
  const [settingUpPin, setSettingUpPin] = useState(false);
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [hideBalances, setHideBalances] = useState(false);
  const [includePortfolio, setIncludePortfolio] = useState(false);
  const [lastWalletId, setLastWalletId] = useState('wallet-cash');

  // Toast notification
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);
  const hiddenAtRef = useRef<number | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  const syncPinState = useCallback(async () => {
    const enabled = await isPinEnabled();
    setPinEnabled(enabled);
    return enabled;
  }, []);

  useEffect(() => {
    (async () => {
      await ensureInitialized();
      const [savedTheme, savedHide, savedInclude, savedWallet, hasPin] = await Promise.all([
        getSetting('theme', 'dark'),
        getSetting('hideBalances', 'false'),
        getSetting('includePortfolioInNetWorth', 'false'),
        getSetting('lastWalletId', 'wallet-cash'),
        isPinEnabled(),
      ]);

      setTheme(savedTheme === 'light' ? 'light' : 'dark');
      setHideBalances(savedHide === 'true');
      setIncludePortfolio(savedInclude === 'true');
      setLastWalletId(savedWallet);
      setPinEnabled(hasPin);
      if (hasPin) setLocked(true);
      setReady(true);
    })();
  }, []);

  // Apply Tailwind dark class & browser theme-color meta
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', theme === 'dark' ? '#09090b' : '#ffffff');
    }
  }, [theme]);

  // Auto-lock when app is backgrounded for more than 10 seconds
  useEffect(() => {
    if (!pinEnabled) return;
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAtRef.current = Date.now();
      } else if (document.visibilityState === 'visible' && hiddenAtRef.current) {
        if (Date.now() - hiddenAtRef.current > 10_000) {
          setLocked(true);
        }
        hiddenAtRef.current = null;
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [pinEnabled]);

  const wallets = useLiveQuery(() => db.wallets.orderBy('sortOrder').toArray(), [], [] as Wallet[]);
  const categories = useLiveQuery(
    () => db.categories.orderBy('sortOrder').toArray(),
    [],
    [] as Category[]
  );
  const transactions = useLiveQuery(() => db.transactions.toArray(), [], [] as Transaction[]);
  const stocks = useLiveQuery(() => db.stocks.toArray(), [], [] as StockHolding[]);
  const targets = useLiveQuery(
    () => db.targets.orderBy('createdAt').toArray(),
    [],
    [] as SavingTarget[]
  );

  const toggleTheme = async () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    await setSetting('theme', next);
  };

  const toggleHideBalances = async () => {
    const next = !hideBalances;
    setHideBalances(next);
    await setSetting('hideBalances', String(next));
  };

  const toggleIncludePortfolio = async () => {
    const next = !includePortfolio;
    setIncludePortfolio(next);
    await setSetting('includePortfolioInNetWorth', String(next));
  };

  const openQuickAdd = (type: TransactionType = 'expense') => {
    setEditingTx(null);
    setQuickAddType(type);
    setQuickAddOpen(true);
  };

  const openEditTx = (tx: Transaction) => {
    setEditingTx(tx);
    setQuickAddType(tx.type);
    setQuickAddOpen(true);
  };

  if (!ready) {
    return (
      <div className="min-h-dvh bg-zinc-950 text-zinc-200 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-emerald-500 text-zinc-950 font-black flex items-center justify-center text-lg animate-pulse">
            Rp
          </div>
          <span className="text-xs text-zinc-400">Memuat DUIT GW...</span>
        </div>
      </div>
    );
  }

  return (
    <SheetProvider>
      <div className="min-h-dvh overflow-x-clip bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 transition-colors relative">
      {/* Subtle Ambient Top Gradient Tint */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-72 z-0 ambient-top-glow"
      />

      {/* PIN Unlock Screen */}
      {locked && <PinLockScreen mode="unlock" onSuccess={() => setLocked(false)} />}

      {/* PIN Setup Screen */}
      {settingUpPin && (
        <PinLockScreen
          mode="setup"
          onSuccess={async () => {
            setSettingUpPin(false);
            await syncPinState();
            notify('Kunci PIN 4 digit aktif!');
          }}
          onCancel={() => setSettingUpPin(false)}
        />
      )}

      {/* Floating Toast */}
      {toast && (
        <div className="fixed top-4 inset-x-0 z-[130] flex justify-center px-4 pointer-events-none">
          <div className="max-w-sm px-4 py-2.5 rounded-2xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 text-xs font-semibold shadow-xl">
            {toast}
          </div>
        </div>
      )}

      {/* Main Mobile Container */}
      <main className="relative z-10 max-w-md mx-auto px-4 min-h-dvh">
        {activeTab === 'dashboard' && (
          <DashboardPage
            wallets={wallets}
            categories={categories}
            transactions={transactions}
            stocks={stocks}
            hideBalances={hideBalances}
            includePortfolioInNetWorth={includePortfolio}
            onToggleHideBalances={toggleHideBalances}
            onOpenSettings={() => setSettingsOpen(true)}
            onNavigateAssets={() => setActiveTab('assets')}
            onQuickAddInvestment={() => openQuickAdd('investment')}
          />
        )}

        {activeTab === 'transactions' && (
          <TransactionsPage
            wallets={wallets}
            categories={categories}
            transactions={transactions}
            hideBalances={hideBalances}
            onEditTransaction={openEditTx}
          />
        )}

        {activeTab === 'assets' && (
          <AssetsPage
            wallets={wallets}
            transactions={transactions}
            stocks={stocks}
            hideBalances={hideBalances}
            onNotify={notify}
          />
        )}

        {activeTab === 'targets' && (
          <TargetsPage targets={targets} hideBalances={hideBalances} onNotify={notify} />
        )}
      </main>

      {/* Bottom Navigation with Center Quick-Add FAB */}
      <BottomNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenQuickAdd={() => openQuickAdd('expense')}
      />

      {/* Quick-Add / Edit Bottom Sheet */}
      <QuickAddModal
        open={quickAddOpen}
        onClose={() => {
          setQuickAddOpen(false);
          setEditingTx(null);
        }}
        wallets={wallets}
        categories={categories}
        transactions={transactions}
        defaultWalletId={lastWalletId}
        editingTx={editingTx}
        initialType={quickAddType}
        onSaved={async (msg) => {
          notify(msg);
          const updatedLast = await getSetting('lastWalletId', 'wallet-cash');
          setLastWalletId(updatedLast);
        }}
      />

      {/* Settings & Data Management Drawer */}
      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        theme={theme}
        onToggleTheme={toggleTheme}
        pinEnabled={pinEnabled}
        onStartSetupPin={() => {
          setSettingsOpen(false);
          setSettingUpPin(true);
        }}
        onPinChanged={syncPinState}
        includePortfolioInNetWorth={includePortfolio}
        onToggleIncludePortfolio={toggleIncludePortfolio}
        onNotify={notify}
      />
      </div>
    </SheetProvider>
  );
}
