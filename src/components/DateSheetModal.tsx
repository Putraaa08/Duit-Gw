import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { MONTHS_ID, parseYMD, todayYMD, toYMD, yesterdayYMD } from '../utils/format';
import { BottomSheet } from './BottomSheet';

interface DateSheetModalProps {
  open: boolean;
  value: string; // YYYY-MM-DD
  onSelect: (ymd: string) => void;
  onClose: () => void;
}

const WEEKDAYS_ID = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

export function DateSheetModal({ open, value, onSelect, onClose }: DateSheetModalProps) {
  const initialDate = useMemo(() => parseYMD(value || todayYMD()), [value]);
  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth()); // 0..11

  useEffect(() => {
    if (!open) return;
    const d = parseYMD(value || todayYMD());
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
  }, [open, value]);

  const calendarCells = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const startOffset = (firstOfMonth.getDay() + 6) % 7;

    const cells: Array<{ ymd: string; day: number } | null> = [];
    for (let i = 0; i < startOffset; i++) cells.push(null);
    for (let day = 1; day <= daysInMonth; day++) {
      cells.push({
        ymd: toYMD(new Date(viewYear, viewMonth, day)),
        day,
      });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const today = todayYMD();
  const yesterday = yesterdayYMD();
  const twoDaysAgoDate = new Date();
  twoDaysAgoDate.setDate(twoDaysAgoDate.getDate() - 2);
  const twoDaysAgo = toYMD(twoDaysAgoDate);

  const stepMonth = (delta: -1 | 1) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const pick = (ymd: string) => {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(8);
    }
    onSelect(ymd);
    onClose();
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Pilih Tanggal"
      subtitle="Ketuk tanggal transaksi"
      zIndexClass="z-[110]"
      contentClassName="px-5 py-4 space-y-4"
    >
      {/* Quick Date Pills */}
      <div className="grid grid-cols-3 gap-2">
        {[
          { label: 'Hari ini', ymd: today },
          { label: 'Kemarin', ymd: yesterday },
          { label: '2 hari lalu', ymd: twoDaysAgo },
        ].map((q) => {
          const active = value === q.ymd;
          return (
            <button
              key={q.label}
              type="button"
              onClick={() => pick(q.ymd)}
              className={`py-2 rounded-2xl text-xs font-semibold border transition-all active:scale-95 ${
                active
                  ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-700 dark:text-emerald-300'
                  : 'bg-zinc-900/[0.04] dark:bg-white/[0.06] border-zinc-200/80 dark:border-white/10 text-zinc-700 dark:text-zinc-300'
              }`}
            >
              {q.label}
            </button>
          );
        })}
      </div>

      {/* Month Navigation */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => stepMonth(-1)}
          aria-label="Bulan sebelumnya"
          className="w-9 h-9 rounded-full bg-zinc-900/[0.05] dark:bg-white/[0.08] border border-zinc-200/70 dark:border-white/10 flex items-center justify-center text-zinc-700 dark:text-zinc-200 active:scale-90 transition-transform"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <span className="text-sm font-bold text-zinc-900 dark:text-white tracking-tight">
          {MONTHS_ID[viewMonth]} {viewYear}
        </span>

        <button
          type="button"
          onClick={() => stepMonth(1)}
          aria-label="Bulan berikutnya"
          className="w-9 h-9 rounded-full bg-zinc-900/[0.05] dark:bg-white/[0.08] border border-zinc-200/70 dark:border-white/10 flex items-center justify-center text-zinc-700 dark:text-zinc-200 active:scale-90 transition-transform"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Weekday Labels */}
      <div className="grid grid-cols-7 gap-1 text-center">
        {WEEKDAYS_ID.map((w) => (
          <span
            key={w}
            className="text-[11px] font-semibold text-zinc-400 dark:text-zinc-500 py-1"
          >
            {w}
          </span>
        ))}
      </div>

      {/* Day Grid */}
      <div className="grid grid-cols-7 gap-1.5">
        {calendarCells.map((cell, idx) => {
          if (!cell) return <div key={`empty-${idx}`} className="h-10" />;
          const isSelected = cell.ymd === value;
          const isToday = cell.ymd === today;
          return (
            <button
              key={cell.ymd}
              type="button"
              onClick={() => pick(cell.ymd)}
              className={`h-10 rounded-full text-sm font-semibold flex items-center justify-center transition-all active:scale-90 ${
                isSelected
                  ? 'bg-emerald-500 text-zinc-950 font-bold shadow-lg shadow-emerald-500/35'
                  : isToday
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 ring-1 ring-emerald-400/50'
                    : 'text-zinc-800 dark:text-zinc-200 hover:bg-zinc-900/5 dark:hover:bg-white/10'
              }`}
            >
              {cell.day}
            </button>
          );
        })}
      </div>
    </BottomSheet>
  );
}
