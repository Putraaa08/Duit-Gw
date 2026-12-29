import { useState } from 'react';
import { Delete, Lock, ShieldCheck, X } from 'lucide-react';
import { setupPin, verifyPin } from '../utils/pin';

interface PinLockScreenProps {
  mode: 'unlock' | 'setup';
  onSuccess: () => void;
  onCancel?: () => void;
}

const PIN_LENGTH = 4;

export function PinLockScreen({ mode, onSuccess, onCancel }: PinLockScreenProps) {
  const [pin, setPin] = useState('');
  const [firstPin, setFirstPin] = useState<string | null>(null);
  const [error, setError] = useState('');

  const handleDigit = async (digit: string) => {
    if (pin.length >= PIN_LENGTH) return;
    setError('');
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(10);
    }

    const next = `${pin}${digit}`;
    setPin(next);

    if (next.length === PIN_LENGTH) {
      if (mode === 'unlock') {
        const ok = await verifyPin(next);
        if (ok) {
          onSuccess();
        } else {
          if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
            navigator.vibrate([40, 40, 40]);
          }
          setError('PIN salah, coba lagi');
          setTimeout(() => setPin(''), 250);
        }
      } else {
        if (firstPin === null) {
          setFirstPin(next);
          setTimeout(() => setPin(''), 180);
        } else if (firstPin === next) {
          await setupPin(next);
          onSuccess();
        } else {
          setError('PIN tidak cocok, ulangi dari awal');
          setFirstPin(null);
          setTimeout(() => setPin(''), 250);
        }
      }
    }
  };

  const handleBackspace = () => {
    setError('');
    setPin((prev) => prev.slice(0, -1));
  };

  const title =
    mode === 'unlock'
      ? 'Masukkan PIN'
      : firstPin === null
        ? 'Buat PIN 4 Digit'
        : 'Konfirmasi PIN';

  const subtitle =
    mode === 'unlock'
      ? 'Data keuangan tersimpan aman di perangkat ini'
      : firstPin === null
        ? 'PIN menjaga catatan keuanganmu tetap privat di HP'
        : 'Ketik ulang 4 digit PIN yang sama';

  return (
    <div className="fixed inset-0 z-[140] bg-zinc-950 text-zinc-100 flex flex-col items-center justify-between px-6 py-10">
      <div className="w-full max-w-xs flex justify-end h-8">
        {mode === 'setup' && onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="p-2 rounded-xl text-zinc-400 hover:bg-zinc-900"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      <div className="flex flex-col items-center text-center">
        <div className="w-16 h-16 rounded-3xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mb-5 text-emerald-400">
          {mode === 'unlock' ? <Lock className="w-7 h-7" /> : <ShieldCheck className="w-7 h-7" />}
        </div>
        <h1 className="text-xl font-bold tracking-tight">{title}</h1>
        <p className="text-xs text-zinc-400 mt-1.5 max-w-[240px]">{subtitle}</p>

        {/* PIN Dots */}
        <div className="flex items-center gap-4 mt-8 mb-3">
          {Array.from({ length: PIN_LENGTH }).map((_, i) => (
            <div
              key={i}
              className={`w-4 h-4 rounded-full transition-all duration-150 ${
                i < pin.length
                  ? 'bg-emerald-400 scale-110 shadow-md shadow-emerald-400/40'
                  : 'bg-zinc-800 border border-zinc-700'
              }`}
            />
          ))}
        </div>

        <p className="text-xs text-rose-400 min-h-[18px]">{error}</p>
      </div>

      {/* Keypad */}
      <div className="w-full max-w-xs grid grid-cols-3 gap-3 pb-4">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => handleDigit(d)}
            className="h-16 rounded-2xl bg-zinc-900 hover:bg-zinc-800 active:scale-95 text-2xl font-bold transition-all"
          >
            {d}
          </button>
        ))}
        <div />
        <button
          type="button"
          onClick={() => handleDigit('0')}
          className="h-16 rounded-2xl bg-zinc-900 hover:bg-zinc-800 active:scale-95 text-2xl font-bold transition-all"
        >
          0
        </button>
        <button
          type="button"
          onClick={handleBackspace}
          aria-label="Hapus"
          className="h-16 rounded-2xl bg-zinc-900/60 hover:bg-zinc-800 active:scale-95 flex items-center justify-center text-zinc-300 transition-all"
        >
          <Delete className="w-6 h-6" />
        </button>
      </div>
    </div>
  );
}
