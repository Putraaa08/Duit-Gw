import { Check } from 'lucide-react';
import { BottomSheet } from './BottomSheet';

export interface SheetOption {
  value: string;
  label: string;
  subtitle?: string;
  badge?: string;
  colorDot?: string;
}

interface OptionSheetModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  options: SheetOption[];
  selectedValue: string;
  onSelect: (value: string) => void;
  onClose: () => void;
}

export function OptionSheetModal({
  open,
  title,
  subtitle,
  options,
  selectedValue,
  onSelect,
  onClose,
}: OptionSheetModalProps) {
  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={title}
      subtitle={subtitle}
      zIndexClass="z-[105]"
      maxHeightClass="max-h-[78dvh]"
      contentClassName="px-4 py-3 space-y-2"
    >
      {options.map((opt) => {
        const active = opt.value === selectedValue;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => {
              if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
                navigator.vibrate(8);
              }
              onSelect(opt.value);
              onClose();
            }}
            className={`w-full flex items-center justify-between gap-3 px-4 py-3.5 rounded-2xl border text-left transition-all active:scale-[0.98] ${
              active
                ? 'bg-emerald-500/18 border-emerald-400/50 text-emerald-700 dark:text-emerald-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.25)]'
                : 'bg-zinc-900/[0.04] dark:bg-white/[0.05] border-zinc-200/80 dark:border-white/10 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-900/[0.08] dark:hover:bg-white/[0.09]'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              {opt.colorDot && (
                <span
                  className="w-3 h-3 rounded-full shrink-0 ring-2 ring-white/20"
                  style={{ backgroundColor: opt.colorDot }}
                />
              )}
              <div className="min-w-0">
                <p className="text-sm font-semibold truncate">{opt.label}</p>
                {opt.subtitle && (
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                    {opt.subtitle}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {opt.badge && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-zinc-900/10 dark:bg-white/10 text-zinc-600 dark:text-zinc-300">
                  {opt.badge}
                </span>
              )}
              <span
                className={`w-6 h-6 rounded-full flex items-center justify-center transition-all ${
                  active
                    ? 'bg-emerald-500 text-zinc-950 scale-100'
                    : 'bg-transparent border border-zinc-300 dark:border-white/15 scale-90'
                }`}
              >
                {active && <Check className="w-3.5 h-3.5 stroke-[3]" />}
              </span>
            </div>
          </button>
        );
      })}
    </BottomSheet>
  );
}
