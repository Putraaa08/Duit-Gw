import { useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Lock,
  Moon,
  RotateCcw,
  ShieldOff,
  Sun,
  Upload,
} from 'lucide-react';
import { db, DEFAULT_CATEGORIES, DEFAULT_TARGETS, DEFAULT_WALLETS, setSetting } from '../db';
import type { ImportReport } from '../types';
import {
  exportJsonBackup,
  exportToExcel,
  importDuitGwExcel,
  restoreJsonBackup,
} from '../utils/excel';
import { disablePin } from '../utils/pin';
import { BottomSheet } from './BottomSheet';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  pinEnabled: boolean;
  onStartSetupPin: () => void;
  onPinChanged: () => void;
  includePortfolioInNetWorth: boolean;
  onToggleIncludePortfolio: () => void;
  onNotify: (msg: string) => void;
}

export function SettingsModal({
  open,
  onClose,
  theme,
  onToggleTheme,
  pinEnabled,
  onStartSetupPin,
  onPinChanged,
  includePortfolioInNetWorth,
  onToggleIncludePortfolio,
  onNotify,
}: SettingsModalProps) {
  const excelInputRef = useRef<HTMLInputElement>(null);
  const jsonInputRef = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);
  const [report, setReport] = useState<ImportReport | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const handleExcelFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    setReport(null);
    try {
      const res = await importDuitGwExcel(file, 'replace');
      setReport(res);
      onNotify(`Berhasil import ${res.transactionsImported} transaksi dari Excel!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal membaca file Excel');
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  };

  const handleJsonRestore = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await restoreJsonBackup(file);
      onNotify(`Restore berhasil: ${res.transactions} transaksi & ${res.wallets} dompet`);
      onClose();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'File backup JSON tidak valid');
    } finally {
      e.target.value = '';
    }
  };

  const handleDisablePin = async () => {
    await disablePin();
    onPinChanged();
    onNotify('Kunci PIN dinonaktifkan');
  };

  const handleResetAll = async () => {
    await db.transaction(
      'rw',
      [db.wallets, db.categories, db.transactions, db.stocks, db.targets],
      async () => {
        await db.wallets.clear();
        await db.categories.clear();
        await db.transactions.clear();
        await db.stocks.clear();
        await db.targets.clear();

        await db.wallets.bulkPut(DEFAULT_WALLETS);
        await db.categories.bulkPut(DEFAULT_CATEGORIES);
        await db.targets.bulkPut(DEFAULT_TARGETS);
      }
    );
    await setSetting('lastWalletId', 'wallet-cash');
    setConfirmReset(false);
    setReport(null);
    onNotify('Semua data di-reset ke kondisi awal');
    onClose();
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Pengaturan & Data Lokal"
      subtitle="100% tersimpan di HP (IndexedDB), tidak dikirim ke server"
      maxHeightClass="max-h-[90dvh]"
      contentClassName="px-5 py-4 space-y-5"
    >
      {/* Import / Export Excel */}
      <section className="space-y-2.5">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
          Excel (DUIT GW.xlsx) & Backup
        </h3>

        <input
          ref={excelInputRef}
          type="file"
          accept=".xlsx,.xls"
          onChange={handleExcelFile}
          className="hidden"
        />
        <input
          ref={jsonInputRef}
          type="file"
          accept=".json,application/json"
          onChange={handleJsonRestore}
          className="hidden"
        />

        <button
          type="button"
          disabled={importing}
          onClick={() => excelInputRef.current?.click()}
          className="w-full flex items-center gap-3 p-3.5 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-left hover:bg-emerald-500/20 transition-colors active:scale-[0.99]"
        >
          <div className="w-10 h-10 rounded-xl bg-emerald-500 text-zinc-950 flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-emerald-700 dark:text-emerald-300">
              {importing ? 'Mengimport file...' : 'Import DUIT GW.xlsx'}
            </p>
            <p className="text-[11px] text-zinc-600 dark:text-zinc-400">
              Otomatis baca TRANSAKSI, ASET, TARGET & Portofolio IDX
            </p>
          </div>
        </button>

        {report && (
          <div className="p-3.5 rounded-2xl bg-zinc-100/90 dark:bg-zinc-900/90 border border-zinc-200 dark:border-white/10 text-xs space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="w-4 h-4" />
              <span>Hasil Import Excel</span>
            </div>
            <p className="text-zinc-600 dark:text-zinc-300">
              • {report.walletsImported} dompet & saldo awal dimuat
            </p>
            <p className="text-zinc-600 dark:text-zinc-300">
              • {report.transactionsImported} transaksi tersimpan ({report.transfersPaired} pasang transfer otomatis digabung, {report.adjustmentsCreated} koreksi saldo)
            </p>
            <p className="text-zinc-600 dark:text-zinc-300">
              • {report.targetsImported} target tabungan & {report.stocksImported} saham IDX
              {report.duplicateStocksRemoved > 0
                ? ` (${report.duplicateStocksRemoved} baris saham duplikat dibersihkan)`
                : ''}
            </p>
            {report.skippedRows > 0 && (
              <p className="text-amber-600 dark:text-amber-400">
                • {report.skippedRows} baris tidak lengkap diabaikan
              </p>
            )}
          </div>
        )}

        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={async () => {
              await exportToExcel();
              onNotify('File Excel berhasil diunduh');
            }}
            className="flex flex-col items-center gap-1.5 p-3 rounded-2xl bg-zinc-100/90 dark:bg-zinc-900/90 border border-zinc-200 dark:border-white/10 text-xs font-semibold text-zinc-700 dark:text-zinc-200 active:scale-95 transition-transform"
          >
            <Download className="w-4 h-4 text-emerald-500" />
            <span>Export XLSX</span>
          </button>

          <button
            type="button"
            onClick={async () => {
              await exportJsonBackup();
              onNotify('Backup JSON berhasil diunduh');
            }}
            className="flex flex-col items-center gap-1.5 p-3 rounded-2xl bg-zinc-100/90 dark:bg-zinc-900/90 border border-zinc-200 dark:border-white/10 text-xs font-semibold text-zinc-700 dark:text-zinc-200 active:scale-95 transition-transform"
          >
            <Download className="w-4 h-4 text-sky-500" />
            <span>Backup JSON</span>
          </button>

          <button
            type="button"
            onClick={() => jsonInputRef.current?.click()}
            className="flex flex-col items-center gap-1.5 p-3 rounded-2xl bg-zinc-100/90 dark:bg-zinc-900/90 border border-zinc-200 dark:border-white/10 text-xs font-semibold text-zinc-700 dark:text-zinc-200 active:scale-95 transition-transform"
          >
            <Upload className="w-4 h-4 text-purple-500" />
            <span>Restore JSON</span>
          </button>
        </div>
      </section>

      {/* Security PIN */}
      <section className="space-y-2">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
          Keamanan
        </h3>
        <div className="p-3.5 rounded-2xl bg-zinc-100/90 dark:bg-zinc-900/90 border border-zinc-200 dark:border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-zinc-200 dark:bg-zinc-800 flex items-center justify-center text-emerald-500">
              <Lock className="w-4 h-4" />
            </div>
            <div>
              <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Kunci PIN 4 Digit
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                {pinEnabled ? 'Aktif — mengunci otomatis saat app ditutup' : 'Belum aktif'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            {pinEnabled ? (
              <>
                <button
                  type="button"
                  onClick={onStartSetupPin}
                  className="px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-zinc-200 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200"
                >
                  Ganti
                </button>
                <button
                  type="button"
                  onClick={handleDisablePin}
                  className="p-1.5 rounded-xl text-rose-500 hover:bg-rose-500/10"
                  title="Matikan PIN"
                >
                  <ShieldOff className="w-4 h-4" />
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onStartSetupPin}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-500 text-zinc-950"
              >
                Aktifkan
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Preferences */}
      <section className="space-y-2">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
          Preferensi
        </h3>
        <button
          type="button"
          onClick={onToggleTheme}
          className="w-full p-3.5 rounded-2xl bg-zinc-100/90 dark:bg-zinc-900/90 border border-zinc-200 dark:border-white/10 flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-zinc-200 dark:bg-zinc-800 flex items-center justify-center text-amber-500">
              {theme === 'dark' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </div>
            <div className="text-left">
              <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Tema Tampilan</p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                {theme === 'dark' ? 'Mode Gelap (hemat baterai OLED)' : 'Mode Terang'}
              </p>
            </div>
          </div>
          <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            Ubah
          </span>
        </button>

        <button
          type="button"
          onClick={onToggleIncludePortfolio}
          className="w-full p-3.5 rounded-2xl bg-zinc-100/90 dark:bg-zinc-900/90 border border-zinc-200 dark:border-white/10 flex items-center justify-between"
        >
          <div className="text-left">
            <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Gabungkan Saham di Total Saldo
            </p>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Tampilkan Net Worth (Dompet + Market Value IDX) di Beranda
            </p>
          </div>
          <div
            className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
              includePortfolioInNetWorth ? 'bg-emerald-500' : 'bg-zinc-300 dark:bg-zinc-700'
            }`}
          >
            <div
              className={`w-5 h-5 rounded-full bg-white transition-transform ${
                includePortfolioInNetWorth ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </div>
        </button>
      </section>

      {/* Danger Zone */}
      <section className="pt-1">
        {!confirmReset ? (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="w-full py-2.5 rounded-2xl border border-rose-500/30 text-rose-500 text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-rose-500/10"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Semua Data Lokal
          </button>
        ) : (
          <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 space-y-2">
            <p className="text-xs text-rose-600 dark:text-rose-300 font-medium">
              Yakin hapus semua transaksi, saham, dan kembalikan saldo awal ke Rp0? Pastikan sudah backup JSON/Excel dulu.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="py-2 rounded-xl text-xs font-semibold bg-zinc-200 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleResetAll}
                className="py-2 rounded-xl text-xs font-semibold bg-rose-500 text-white"
              >
                Ya, Reset Semua
              </button>
            </div>
          </div>
        )}
      </section>
    </BottomSheet>
  );
}
