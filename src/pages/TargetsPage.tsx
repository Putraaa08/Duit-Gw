import { useMemo, useState } from 'react';
import { Check, Minus, Pencil, Plus, Target as TargetIcon, Trash2 } from 'lucide-react';
import { BottomSheet } from '../components/BottomSheet';
import { PageHeader } from '../components/PageHeader';
import { createId, db } from '../db';
import type { SavingTarget } from '../types';
import { formatRp } from '../utils/format';

interface TargetsPageProps {
  targets: SavingTarget[];
  hideBalances: boolean;
  onNotify: (msg: string) => void;
}

const COLORS = ['#10b981', '#3b82f6', '#a855f7', '#f43f5e', '#f97316', '#06b6d4'];
const QUICK_TOPUP = [50000, 100000, 250000, 500000];

export function TargetsPage({ targets, hideBalances, onNotify }: TargetsPageProps) {
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<SavingTarget | null>(null);
  const [name, setName] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [collectedAmount, setCollectedAmount] = useState('');
  const [color, setColor] = useState(COLORS[0]);

  const [adjustingTarget, setAdjustingTarget] = useState<{
    target: SavingTarget;
    mode: 'add' | 'sub';
  } | null>(null);
  const [deltaAmount, setDeltaAmount] = useState('');

  const totals = useMemo(() => {
    const sumTarget = targets.reduce((a, t) => a + t.targetAmount, 0);
    const sumCollected = targets.reduce((a, t) => a + t.collectedAmount, 0);
    return {
      sumTarget,
      sumCollected,
      ratio: sumTarget > 0 ? Math.min(1, sumCollected / sumTarget) : 0,
    };
  }, [targets]);

  const openAdd = () => {
    setEditing(null);
    setName('');
    setTargetAmount('');
    setCollectedAmount('0');
    setColor(COLORS[targets.length % COLORS.length]);
    setShowForm(true);
  };

  const openEdit = (t: SavingTarget) => {
    setEditing(t);
    setName(t.name);
    setTargetAmount(String(t.targetAmount));
    setCollectedAmount(String(t.collectedAmount));
    setColor(t.color);
    setShowForm(true);
  };

  const saveTarget = async () => {
    const clean = name.trim();
    const tAmt = Math.max(0, Math.round(Number(targetAmount || '0')));
    const cAmt = Math.max(0, Math.round(Number(collectedAmount || '0')));
    if (!clean || tAmt <= 0) return;

    if (editing) {
      await db.targets.update(editing.id, {
        name: clean,
        targetAmount: tAmt,
        collectedAmount: cAmt,
        color,
      });
      onNotify(`Target "${clean}" diperbarui`);
    } else {
      await db.targets.put({
        id: createId('target'),
        name: clean,
        targetAmount: tAmt,
        collectedAmount: cAmt,
        color,
        createdAt: Date.now(),
      });
      onNotify(`Target "${clean}" ditambahkan`);
    }
    setShowForm(false);
  };

  const deleteTarget = async (t: SavingTarget) => {
    await db.targets.delete(t.id);
    onNotify(`Target "${t.name}" dihapus`);
  };

  const applyDelta = async () => {
    if (!adjustingTarget) return;
    const amt = Math.max(0, Math.round(Number(deltaAmount || '0')));
    if (amt <= 0) return;
    const next =
      adjustingTarget.mode === 'add'
        ? adjustingTarget.target.collectedAmount + amt
        : Math.max(0, adjustingTarget.target.collectedAmount - amt);

    await db.targets.update(adjustingTarget.target.id, { collectedAmount: next });
    onNotify(
      adjustingTarget.mode === 'add'
        ? `+${formatRp(amt)} ke ${adjustingTarget.target.name}`
        : `-${formatRp(amt)} dari ${adjustingTarget.target.name}`
    );
    setAdjustingTarget(null);
    setDeltaAmount('');
  };

  return (
    <div className="space-y-4 pb-[calc(8.5rem+env(safe-area-inset-bottom))]">
      <PageHeader
        left={
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white flex items-center justify-center shrink-0 shadow-[0_8px_18px_-5px_rgba(139,92,246,0.45),inset_0_1px_0_rgba(255,255,255,0.4)]">
              <TargetIcon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-[17px] font-black tracking-tight text-zinc-900 dark:text-white leading-none">
                Target Tabungan
              </h1>
              <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mt-1 truncate">
                {targets.length} target · {(totals.ratio * 100).toFixed(0)}% tercapai
              </p>
            </div>
          </div>
        }
        right={
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-full glass-icon-btn text-xs font-bold text-emerald-600 dark:text-emerald-400 active:scale-95 transition-transform whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            Target
          </button>
        }
      />

      {/* Overall Target Progress Card */}
      <section className="rounded-3xl bg-gradient-to-br from-zinc-900 to-zinc-800 text-white p-4 border border-zinc-800 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <TargetIcon className="w-4 h-4 text-emerald-400" />
            <span className="text-xs font-semibold text-zinc-300">Total Progres Target</span>
          </div>
          <span className="text-xs font-black text-emerald-400">
            {(totals.ratio * 100).toFixed(1)}%
          </span>
        </div>

        <p className="text-2xl font-black">
          {formatRp(totals.sumCollected, hideBalances)}{' '}
          <span className="text-xs font-medium text-zinc-400">
            / {formatRp(totals.sumTarget, hideBalances)}
          </span>
        </p>

        <div className="h-2.5 rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full rounded-full bg-emerald-400 transition-all duration-300"
            style={{ width: `${Math.round(totals.ratio * 100)}%` }}
          />
        </div>
      </section>

      {/* Target Cards */}
      <div className="space-y-2.5">
        {targets.length === 0 ? (
          <div className="rounded-3xl glass-card p-6 text-center text-xs text-zinc-500">
            Belum ada target tabungan. Tap <b>+ Target</b> untuk mulai.
          </div>
        ) : (
          targets.map((t) => {
            const pct = t.targetAmount > 0 ? Math.min(1, t.collectedAmount / t.targetAmount) : 0;
            const remaining = Math.max(0, t.targetAmount - t.collectedAmount);
            return (
              <div
                key={t.id}
                className="rounded-3xl glass-card p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: t.color }}
                      />
                      <h3 className="font-bold text-sm text-zinc-900 dark:text-white">
                        {t.name}
                      </h3>
                    </div>
                    <p className="text-[11px] text-zinc-500 mt-0.5">
                      Kurang {formatRp(remaining, hideBalances)} lagi
                    </p>
                  </div>

                  <div className="flex items-center gap-1">
                    <span className="text-xs font-black mr-1" style={{ color: t.color }}>
                      {(pct * 100).toFixed(0)}%
                    </span>
                    <button
                      type="button"
                      onClick={() => openEdit(t)}
                      className="p-1.5 rounded-lg text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteTarget(t)}
                      className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/10"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="font-bold text-zinc-900 dark:text-zinc-100">
                      {formatRp(t.collectedAmount, hideBalances)}
                    </span>
                    <span className="text-zinc-500">
                      {formatRp(t.targetAmount, hideBalances)}
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.round(pct * 100)}%`,
                        backgroundColor: t.color,
                      }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setAdjustingTarget({ target: t, mode: 'add' });
                      setDeltaAmount('');
                    }}
                    className="py-2 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center justify-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tambah Dana
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAdjustingTarget({ target: t, mode: 'sub' });
                      setDeltaAmount('');
                    }}
                    className="py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 text-xs font-semibold flex items-center justify-center gap-1"
                  >
                    <Minus className="w-3.5 h-3.5" />
                    Tarik
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Add/Edit Target BottomSheet */}
      <BottomSheet
        open={showForm}
        onClose={() => setShowForm(false)}
        title={editing ? 'Edit Target' : 'Tambah Target Baru'}
        contentClassName="px-5 py-4 space-y-3.5"
      >
        <div className="space-y-3">
          <div>
            <label className="text-xs text-zinc-500 dark:text-zinc-400 block mb-1">Nama Target</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Dana Darurat, Laptop"
              className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="text-xs text-zinc-500 dark:text-zinc-400 block mb-1">Target Dana (Rp)</label>
              <input
                type="number"
                inputMode="numeric"
                value={targetAmount}
                onChange={(e) => setTargetAmount(e.target.value)}
                placeholder="5000000"
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100"
              />
            </div>
            <div>
              <label className="text-xs text-zinc-500 dark:text-zinc-400 block mb-1">Sudah Terkumpul (Rp)</label>
              <input
                type="number"
                inputMode="numeric"
                value={collectedAmount}
                onChange={(e) => setCollectedAmount(e.target.value)}
                placeholder="0"
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100"
              />
            </div>
          </div>
          <div className="flex gap-2">
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                className={`w-7 h-7 rounded-full ${
                  color === c ? 'scale-125 ring-2 ring-white dark:ring-zinc-400' : ''
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        </div>
        <button
          type="button"
          onClick={saveTarget}
          className="w-full py-3 rounded-2xl bg-emerald-500 text-zinc-950 font-bold text-sm flex items-center justify-center gap-1.5"
        >
          <Check className="w-4 h-4" />
          Simpan Target
        </button>
      </BottomSheet>

      {/* Quick Top-Up / Withdraw BottomSheet */}
      <BottomSheet
        open={Boolean(adjustingTarget)}
        onClose={() => setAdjustingTarget(null)}
        title={
          adjustingTarget
            ? `${adjustingTarget.mode === 'add' ? 'Tambah Dana ke' : 'Tarik Dana dari'} ${adjustingTarget.target.name}`
            : 'Atur Dana Target'
        }
        contentClassName="px-5 py-4 space-y-3.5"
      >
        {adjustingTarget && (
          <>
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
              {QUICK_TOPUP.map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() =>
                    setDeltaAmount((prev) => String(Number(prev || '0') + v))
                  }
                  className="shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200"
                >
                  +{v / 1000}rb
                </button>
              ))}
            </div>
            <input
              type="number"
              inputMode="numeric"
              value={deltaAmount}
              onChange={(e) => setDeltaAmount(e.target.value)}
              placeholder="Nominal (Rp)"
              className="w-full px-3.5 py-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-base font-bold text-zinc-900 dark:text-zinc-100"
            />
            <button
              type="button"
              onClick={applyDelta}
              className={`w-full py-3 rounded-2xl font-bold text-sm ${
                adjustingTarget.mode === 'add'
                  ? 'bg-emerald-500 text-zinc-950'
                  : 'bg-rose-500 text-white'
              }`}
            >
              {adjustingTarget.mode === 'add' ? 'Simpan Tambahan' : 'Tarik Dana'}
            </button>
          </>
        )}
      </BottomSheet>
    </div>
  );
}
