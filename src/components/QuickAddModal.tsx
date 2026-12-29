import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Check,
  Delete,
  Trash2,
} from 'lucide-react';
import { createId, db, setSetting } from '../db';
import type { Category, Transaction, TransactionType, Wallet } from '../types';
import { getFrequentNotes, sortCategoriesByFrequency } from '../utils/calculations';
import { formatDateShort, formatRp, todayYMD, yesterdayYMD } from '../utils/format';
import { BottomSheet } from './BottomSheet';
import { CategoryIcon } from './CategoryIcon';
import { DateSheetModal } from './DateSheetModal';

interface QuickAddModalProps {
  open: boolean;
  onClose: () => void;
  wallets: Wallet[];
  categories: Category[];
  transactions: Transaction[];
  defaultWalletId: string;
  editingTx?: Transaction | null;
  initialType?: TransactionType;
  onSaved?: (message: string) => void;
}

const QUICK_CHIPS = [
  { label: '+5rb', value: 5000 },
  { label: '+10rb', value: 10000 },
  { label: '+15rb', value: 15000 },
  { label: '+20rb', value: 20000 },
  { label: '+50rb', value: 50000 },
  { label: '+100rb', value: 100000 },
];

const TYPE_TABS: Array<{ key: TransactionType; label: string; activeClass: string }> = [
  { key: 'expense', label: 'Keluar', activeClass: 'bg-rose-500 text-white' },
  { key: 'income', label: 'Masuk', activeClass: 'bg-emerald-500 text-zinc-950' },
  { key: 'investment', label: 'Investasi', activeClass: 'bg-teal-500 text-zinc-950' },
  { key: 'transfer', label: 'Transfer', activeClass: 'bg-sky-500 text-zinc-950' },
  { key: 'adjustment', label: 'Koreksi', activeClass: 'bg-amber-500 text-zinc-950' },
];

export function QuickAddModal({
  open,
  onClose,
  wallets,
  categories,
  transactions,
  defaultWalletId,
  editingTx,
  initialType = 'expense',
  onSaved,
}: QuickAddModalProps) {
  const sortedWallets = useMemo(
    () => [...wallets].sort((a, b) => a.sortOrder - b.sortOrder),
    [wallets]
  );

  const expenseCategories = useMemo(
    () =>
      sortCategoriesByFrequency(
        categories.filter((c) => c.kind === 'expense'),
        transactions
      ),
    [categories, transactions]
  );

  const [type, setType] = useState<TransactionType>('expense');
  const [amountStr, setAmountStr] = useState('');
  const [category, setCategory] = useState('Makan');
  const [walletId, setWalletId] = useState('');
  const [toWalletId, setToWalletId] = useState('');
  const [adjustmentDirection, setAdjustmentDirection] = useState<'in' | 'out'>('in');
  const [date, setDate] = useState(todayYMD());
  const [note, setNote] = useState('');
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError('');
    setShowDatePicker(false);

    const fallbackWallet =
      sortedWallets.find((w) => w.id === defaultWalletId)?.id ||
      sortedWallets.find((w) => w.name.toLowerCase() === 'cash')?.id ||
      sortedWallets[0]?.id ||
      '';

    if (editingTx) {
      const validFrom = sortedWallets.some((w) => w.id === editingTx.walletId)
        ? editingTx.walletId
        : fallbackWallet;
      const validTo =
        editingTx.toWalletId && sortedWallets.some((w) => w.id === editingTx.toWalletId)
          ? editingTx.toWalletId
          : sortedWallets.find((w) => w.id !== validFrom)?.id || validFrom;

      setType(editingTx.type);
      setAmountStr(String(Math.round(editingTx.amount)));
      setCategory(editingTx.category);
      setWalletId(validFrom);
      setToWalletId(validTo);
      setAdjustmentDirection(editingTx.adjustmentDirection || 'in');
      setDate(editingTx.date);
      setNote(editingTx.note);
      return;
    }

    const otherWallet = sortedWallets.find((w) => w.id !== fallbackWallet)?.id || fallbackWallet;

    setType(initialType);
    setAmountStr('');
    setCategory(expenseCategories[0]?.name || 'Makan');
    setWalletId(fallbackWallet);
    setToWalletId(otherWallet);
    setAdjustmentDirection('in');
    setDate(todayYMD());
    setNote('');
  }, [open, editingTx, initialType, defaultWalletId, sortedWallets, expenseCategories]);

  const activeCategoryName =
    type === 'expense'
      ? category
      : type === 'income'
        ? 'Saku'
        : type === 'investment'
          ? 'Investasi'
          : type === 'transfer'
            ? 'Transfer'
            : 'Penyesuaian';

  const noteSuggestions = useMemo(() => {
    const dynamic = getFrequentNotes(transactions, activeCategoryName, 5);
    if (dynamic.length > 0) return dynamic;
    if (type === 'expense' && category === 'Makan') return ['pagi', 'siang', 'malam', 'jajan'];
    if (type === 'expense' && category === 'Minum') return ['air', 'es', 'kopi'];
    if (type === 'expense' && category === 'Transportasi') return ['bensin', 'parkir', 'ojol'];
    if (type === 'income') return ['saku', 'bonus'];
    if (type === 'investment') return ['top up RDN', 'beli saham'];
    if (type === 'transfer') return ['tarik tunai', 'top up'];
    return ['penyesuaian saldo'];
  }, [transactions, activeCategoryName, type, category]);

  const numericAmount = Number(amountStr || '0');

  const handleDigit = (d: string) => {
    setError('');
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(8);
    }
    setAmountStr((prev) => {
      const next = prev === '0' ? d : `${prev}${d}`;
      if (next.length > 11) return prev;
      return next.replace(/^0+(?=\d)/, '');
    });
  };

  const handleBackspace = () => {
    setError('');
    setAmountStr((prev) => prev.slice(0, -1));
  };

  const handleQuickAddChip = (val: number) => {
    setError('');
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(8);
    }
    setAmountStr((prev) => String(Number(prev || '0') + val));
  };

  const handleSave = async () => {
    if (numericAmount <= 0) {
      setError('Masukkan nominal dulu');
      return;
    }
    if (!walletId) {
      setError('Pilih dompet dulu');
      return;
    }
    if (type === 'transfer' && (!toWalletId || toWalletId === walletId)) {
      setError('Dompet asal & tujuan harus berbeda');
      return;
    }

    setSaving(true);
    try {
      const record: Transaction = {
        id: editingTx ? editingTx.id : createId('tx'),
        date,
        type,
        amount: Math.round(numericAmount),
        adjustmentDirection: type === 'adjustment' ? adjustmentDirection : undefined,
        category: activeCategoryName,
        walletId,
        toWalletId: type === 'transfer' ? toWalletId : undefined,
        deletedWalletName: undefined,
        deletedToWalletName: undefined,
        note: note.trim(),
        createdAt: editingTx ? editingTx.createdAt : Date.now(),
      };

      await db.transactions.put(record);
      if (type !== 'transfer') {
        await setSetting('lastWalletId', walletId);
      }

      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate([12, 30, 12]);
      }

      onSaved?.(
        editingTx
          ? 'Transaksi diperbarui'
          : `${activeCategoryName} ${formatRp(record.amount)} tersimpan`
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editingTx) return;
    await db.transactions.delete(editingTx.id);
    onSaved?.('Transaksi dihapus');
    onClose();
  };

  const isToday = date === todayYMD();
  const isYesterday = date === yesterdayYMD();

  return (
    <>
      <BottomSheet
        open={open}
        onClose={onClose}
        title={editingTx ? 'Edit Transaksi' : 'Catat Cepat'}
        maxHeightClass="max-h-[94dvh]"
        contentClassName="px-4 py-3 space-y-3"
        headerRight={
          editingTx ? (
            <button
              type="button"
              onClick={handleDelete}
              className="w-8 h-8 rounded-full text-rose-500 hover:bg-rose-500/10 flex items-center justify-center"
              title="Hapus transaksi"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          ) : undefined
        }
        headerExtra={
          <div className="grid grid-cols-5 gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900">
            {TYPE_TABS.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => {
                  setType(t.key);
                  setError('');
                }}
                className={`py-1.5 rounded-lg text-[11px] font-semibold transition-all ${
                  type === t.key
                    ? `${t.activeClass} shadow-sm`
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        }
        footer={
          <div className="px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-zinc-100/70 dark:bg-black/30 border-t border-zinc-200/70 dark:border-white/10">
            <div className="grid grid-cols-4 gap-1.5">
              {['1', '2', '3'].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => handleDigit(d)}
                  className="h-11 rounded-xl bg-white dark:bg-zinc-800/90 text-base font-bold text-zinc-900 dark:text-zinc-100 active:scale-95 transition-transform shadow-sm"
                >
                  {d}
                </button>
              ))}
              <button
                type="button"
                onClick={handleBackspace}
                aria-label="Hapus digit"
                className="h-11 rounded-xl bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 flex items-center justify-center active:scale-95 transition-transform"
              >
                <Delete className="w-5 h-5" />
              </button>

              {['4', '5', '6'].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => handleDigit(d)}
                  className="h-11 rounded-xl bg-white dark:bg-zinc-800/90 text-base font-bold text-zinc-900 dark:text-zinc-100 active:scale-95 transition-transform shadow-sm"
                >
                  {d}
                </button>
              ))}
              <button
                type="button"
                onClick={() => handleDigit('000')}
                className="h-11 rounded-xl bg-zinc-200 dark:bg-zinc-800 text-sm font-bold text-zinc-800 dark:text-zinc-200 active:scale-95 transition-transform"
              >
                000
              </button>

              {['7', '8', '9'].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => handleDigit(d)}
                  className="h-11 rounded-xl bg-white dark:bg-zinc-800/90 text-base font-bold text-zinc-900 dark:text-zinc-100 active:scale-95 transition-transform shadow-sm"
                >
                  {d}
                </button>
              ))}
              <button
                type="button"
                onClick={() => handleDigit('0')}
                className="h-11 rounded-xl bg-white dark:bg-zinc-800/90 text-base font-bold text-zinc-900 dark:text-zinc-100 active:scale-95 transition-transform shadow-sm"
              >
                0
              </button>
            </div>

            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="mt-2 w-full h-12 rounded-2xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.99] disabled:opacity-50 text-zinc-950 font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 transition-all"
            >
              <Check className="w-5 h-5 stroke-[2.5]" />
              {saving ? 'Menyimpan...' : editingTx ? 'Simpan Perubahan' : 'Simpan Transaksi'}
            </button>
          </div>
        }
      >
        {/* Amount Display */}
        <div className="flex items-center justify-between bg-zinc-100 dark:bg-zinc-900/90 rounded-2xl px-4 py-3">
          <div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 uppercase tracking-wider font-medium">
              Nominal
            </p>
            <p
              className={`text-2xl font-extrabold tracking-tight ${
                numericAmount === 0
                  ? 'text-zinc-400 dark:text-zinc-600'
                  : type === 'income'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : type === 'investment'
                      ? 'text-teal-600 dark:text-teal-400'
                      : type === 'transfer'
                        ? 'text-sky-600 dark:text-sky-400'
                        : 'text-zinc-900 dark:text-white'
              }`}
            >
              {formatRp(numericAmount)}
            </p>
          </div>
          {amountStr.length > 0 && (
            <button
              type="button"
              onClick={() => setAmountStr('')}
              className="text-xs font-medium px-2.5 py-1 rounded-lg bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300"
            >
              Reset
            </button>
          )}
        </div>

        {/* Quick Amount Chips */}
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {QUICK_CHIPS.map((chip) => (
            <button
              key={chip.value}
              type="button"
              onClick={() => handleQuickAddChip(chip.value)}
              className="shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 active:scale-95 transition-transform"
            >
              {chip.label}
            </button>
          ))}
        </div>

        {/* Category Grid (only for Expense) */}
        {type === 'expense' && (
          <div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 font-medium mb-1.5">
              Kategori (urut paling sering)
            </p>
            <div className="grid grid-cols-4 gap-1.5">
              {expenseCategories.map((cat) => {
                const active = category === cat.name;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategory(cat.name)}
                    className={`flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-xl border text-[11px] font-medium transition-all active:scale-95 ${
                      active
                        ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/70 text-zinc-700 dark:text-zinc-300'
                    }`}
                  >
                    <span
                      className="w-6 h-6 rounded-lg flex items-center justify-center"
                      style={{
                        backgroundColor: active ? `${cat.color}30` : `${cat.color}18`,
                        color: cat.color,
                      }}
                    >
                      <CategoryIcon name={cat.icon} className="w-3.5 h-3.5" />
                    </span>
                    <span className="truncate w-full text-center">{cat.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Adjustment Direction */}
        {type === 'adjustment' && (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setAdjustmentDirection('in')}
              className={`py-2 rounded-xl text-xs font-semibold border ${
                adjustmentDirection === 'in'
                  ? 'border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : 'border-zinc-200 dark:border-zinc-800 text-zinc-500'
              }`}
            >
              + Tambah Saldo
            </button>
            <button
              type="button"
              onClick={() => setAdjustmentDirection('out')}
              className={`py-2 rounded-xl text-xs font-semibold border ${
                adjustmentDirection === 'out'
                  ? 'border-rose-500 bg-rose-500/15 text-rose-600 dark:text-rose-400'
                  : 'border-zinc-200 dark:border-zinc-800 text-zinc-500'
              }`}
            >
              - Kurangi Saldo
            </button>
          </div>
        )}

        {/* Wallet Selector */}
        {type === 'transfer' ? (
          <div className="space-y-2">
            <div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 font-medium mb-1">Dari Dompet</p>
              <div className="grid grid-cols-4 gap-1.5">
                {sortedWallets.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => {
                      setWalletId(w.id);
                      if (toWalletId === w.id) {
                        const alt = sortedWallets.find((x) => x.id !== w.id);
                        if (alt) setToWalletId(alt.id);
                      }
                    }}
                    className={`py-2 px-2 rounded-xl text-xs font-semibold border truncate transition-all ${
                      walletId === w.id
                        ? 'border-sky-500 bg-sky-500/15 text-sky-600 dark:text-sky-300'
                        : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300'
                    }`}
                  >
                    {w.name}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-center text-zinc-400">
              <ArrowRight className="w-4 h-4 rotate-90" />
            </div>
            <div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 font-medium mb-1">Ke Dompet</p>
              <div className="grid grid-cols-4 gap-1.5">
                {sortedWallets.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    disabled={w.id === walletId}
                    onClick={() => setToWalletId(w.id)}
                    className={`py-2 px-2 rounded-xl text-xs font-semibold border truncate transition-all ${
                      w.id === walletId
                        ? 'opacity-30 border-zinc-200 dark:border-zinc-800 cursor-not-allowed'
                        : toWalletId === w.id
                          ? 'border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                          : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300'
                    }`}
                  >
                    {w.name}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 font-medium mb-1.5">Dompet</p>
            <div className="grid grid-cols-4 gap-1.5">
              {sortedWallets.map((w) => {
                const active = walletId === w.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => setWalletId(w.id)}
                    className={`py-2 px-2 rounded-xl text-xs font-semibold border truncate transition-all active:scale-95 ${
                      active
                        ? 'text-white shadow-sm'
                        : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300'
                    }`}
                    style={
                      active
                        ? { backgroundColor: w.color, borderColor: w.color }
                        : undefined
                    }
                  >
                    {w.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Date + Note Row */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setDate(todayYMD());
                setShowDatePicker(false);
              }}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-medium border ${
                isToday
                  ? 'border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : 'border-zinc-200 dark:border-zinc-800 text-zinc-500'
              }`}
            >
              Hari ini
            </button>
            <button
              type="button"
              onClick={() => {
                setDate(yesterdayYMD());
                setShowDatePicker(false);
              }}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-medium border ${
                isYesterday
                  ? 'border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : 'border-zinc-200 dark:border-zinc-800 text-zinc-500'
              }`}
            >
              Kemarin
            </button>
            <button
              type="button"
              onClick={() => setShowDatePicker(true)}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-medium border flex items-center gap-1 transition-all active:scale-95 ${
                !isToday && !isYesterday
                  ? 'border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : 'border-zinc-200 dark:border-zinc-800 text-zinc-500'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              {!isToday && !isYesterday ? formatDateShort(date) : 'Kalender'}
            </button>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Catatan (opsional)"
              className="flex-1 min-w-0 px-3 py-1.5 rounded-xl text-xs bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
            {noteSuggestions.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setNote(s)}
                className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] border transition-colors ${
                  note === s
                    ? 'border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    : 'border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <p className="text-xs font-medium text-rose-500 text-center">{error}</p>
        )}
      </BottomSheet>

      <DateSheetModal
        open={showDatePicker}
        value={date}
        onSelect={setDate}
        onClose={() => setShowDatePicker(false)}
      />
    </>
  );
}
