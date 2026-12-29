import * as XLSX from 'xlsx';
import { createId, db, DEFAULT_CATEGORIES, DEFAULT_WALLETS } from '../db';
import type {
  Category,
  ImportReport,
  SavingTarget,
  StockHolding,
  Transaction,
  Wallet,
} from '../types';
import { calculateStockStats, calculateWalletSummaries } from './calculations';
import { formatDateShort } from './format';

const WALLET_PALETTE = ['#3b82f6', '#f97316', '#10b981', '#ef4444', '#a855f7', '#06b6d4', '#eab308'];
const TARGET_PALETTE = ['#10b981', '#3b82f6', '#a855f7', '#f43f5e', '#f97316', '#06b6d4'];

function excelSerialToYMD(serial: number): string {
  // Excel epoch is 1899-12-30 UTC (accounting for the 1900 leap-year bug)
  const utcMs = Date.UTC(1899, 11, 30) + Math.round(serial) * 86400 * 1000;
  const d = new Date(utcMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseExcelDate(raw: unknown): string | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 20000 && raw < 80000) {
    return excelSerialToYMD(raw);
  }
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const y = raw.getFullYear();
    const m = String(raw.getMonth() + 1).padStart(2, '0');
    const d = String(raw.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const str = String(raw).trim();
  // YYYY-MM-DD
  const isoMatch = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(str);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
  }
  // DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(str);
  if (dmyMatch) {
    return `${dmyMatch[3]}-${dmyMatch[2].padStart(2, '0')}-${dmyMatch[1].padStart(2, '0')}`;
  }
  return null;
}

function parseNumber(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (raw === null || raw === undefined) return 0;
  const cleaned = String(raw)
    .replace(/Rp/gi, '')
    .replace(/\s+/g, '')
    .replace(/,/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

function getCellValue(sheet: XLSX.WorkSheet, row1: number, col0: number): unknown {
  const addr = XLSX.utils.encode_cell({ r: row1 - 1, c: col0 });
  const cell = sheet[addr];
  return cell ? cell.v : undefined;
}

function normalizeNameKey(name: string): string {
  return name.trim().toLowerCase();
}

export async function importDuitGwExcel(
  file: File,
  mode: 'replace' | 'merge' = 'replace'
): Promise<ImportReport> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array', cellDates: false });

  // 1. Parse Wallets from ASET sheet
  const walletMap = new Map<string, Wallet>();
  for (const w of DEFAULT_WALLETS) {
    walletMap.set(normalizeNameKey(w.name), { ...w });
  }

  let walletsImported = 0;
  const asetSheet = wb.Sheets['ASET'];
  if (asetSheet) {
    const range = XLSX.utils.decode_range(asetSheet['!ref'] || 'A1:F20');
    let headerRow = -1;
    let nameCol = 1; // B
    let initCol = 2; // C

    for (let r = range.s.r + 1; r <= Math.min(range.e.r + 1, 15); r++) {
      for (let c = range.s.c; c <= Math.min(range.e.c, 6); c++) {
        const v = String(getCellValue(asetSheet, r, c) || '').trim().toLowerCase();
        if (v === 'akun') {
          headerRow = r;
          nameCol = c;
          initCol = c + 1;
          break;
        }
      }
      if (headerRow !== -1) break;
    }

    if (headerRow !== -1) {
      let sortOrder = 1;
      for (let r = headerRow + 1; r <= range.e.r + 1; r++) {
        const rawName = String(getCellValue(asetSheet, r, nameCol) || '').trim();
        if (!rawName) continue;
        if (rawName.toLowerCase().includes('total')) break;
        const initBal = Math.round(parseNumber(getCellValue(asetSheet, r, initCol)));
        const key = normalizeNameKey(rawName);
        const existing = walletMap.get(key);
        if (existing) {
          existing.name = rawName;
          existing.initialBalance = initBal;
          existing.sortOrder = sortOrder++;
        } else {
          walletMap.set(key, {
            id: createId('wallet'),
            name: rawName,
            initialBalance: initBal,
            color: WALLET_PALETTE[(sortOrder - 1) % WALLET_PALETTE.length],
            sortOrder: sortOrder++,
          });
        }
        walletsImported++;
      }
    }
  }

  // Prepare categories map
  const categoryMap = new Map<string, Category>();
  for (const c of DEFAULT_CATEGORIES) {
    categoryMap.set(normalizeNameKey(c.name), { ...c });
  }

  // 2. Parse Transactions from TRANSAKSI sheet
  const transactions: Transaction[] = [];
  let skippedRows = 0;
  let transfersPaired = 0;
  let adjustmentsCreated = 0;

  interface RawTransferLeg {
    idx: number;
    date: string;
    note: string;
    direction: 'out' | 'in';
    walletId: string;
    amount: number;
    paired: boolean;
  }

  const transferLegs: RawTransferLeg[] = [];
  const txSheet = wb.Sheets['TRANSAKSI'];
  const baseTs = Date.now() - 10_000_000;

  if (txSheet) {
    const range = XLSX.utils.decode_range(txSheet['!ref'] || 'A1:G10');
    for (let r = 2; r <= range.e.r + 1; r++) {
      const rawDate = getCellValue(txSheet, r, 0); // A
      const rawNote = String(getCellValue(txSheet, r, 1) || '').trim(); // B
      const rawCat = String(getCellValue(txSheet, r, 2) || '').trim(); // C
      const rawAcc = String(getCellValue(txSheet, r, 3) || '').trim(); // D
      const rawAmt = parseNumber(getCellValue(txSheet, r, 4)); // E

      // Skip totally blank rows silently
      if (rawDate === undefined && !rawNote && !rawCat && !rawAcc && rawAmt === 0) {
        continue;
      }

      const date = parseExcelDate(rawDate);
      if (!date || !rawCat || !rawAcc || rawAmt <= 0) {
        skippedRows++;
        continue;
      }

      // Ensure wallet exists
      const accKey = normalizeNameKey(rawAcc);
      let wallet = walletMap.get(accKey);
      if (!wallet) {
        wallet = {
          id: createId('wallet'),
          name: rawAcc,
          initialBalance: 0,
          color: WALLET_PALETTE[walletMap.size % WALLET_PALETTE.length],
          sortOrder: walletMap.size + 1,
        };
        walletMap.set(accKey, wallet);
      }

      const catKey = normalizeNameKey(rawCat);
      const amount = Math.round(rawAmt);

      if (catKey === 'tf keluar' || catKey === 'tf masuk') {
        transferLegs.push({
          idx: r,
          date,
          note: rawNote,
          direction: catKey === 'tf keluar' ? 'out' : 'in',
          walletId: wallet.id,
          amount,
          paired: false,
        });
        continue;
      }

      if (catKey === 'saku') {
        transactions.push({
          id: createId('tx'),
          date,
          type: 'income',
          amount,
          category: 'Saku',
          walletId: wallet.id,
          note: rawNote,
          createdAt: baseTs + r * 1000,
        });
      } else if (catKey === 'investasi') {
        transactions.push({
          id: createId('tx'),
          date,
          type: 'investment',
          amount,
          category: 'Investasi',
          walletId: wallet.id,
          note: rawNote,
          createdAt: baseTs + r * 1000,
        });
      } else {
        // Ensure custom expense category exists
        if (!categoryMap.has(catKey)) {
          categoryMap.set(catKey, {
            id: createId('cat'),
            name: rawCat,
            kind: 'expense',
            icon: 'Tag',
            color: WALLET_PALETTE[categoryMap.size % WALLET_PALETTE.length],
            sortOrder: categoryMap.size + 1,
          });
        }
        const canonicalName = categoryMap.get(catKey)!.name;
        transactions.push({
          id: createId('tx'),
          date,
          type: 'expense',
          amount,
          category: canonicalName,
          walletId: wallet.id,
          note: rawNote,
          createdAt: baseTs + r * 1000,
        });
      }
    }

    // Smart-pair matching Tf keluar + Tf masuk (same date, same amount, different wallet)
    for (let i = 0; i < transferLegs.length; i++) {
      const leg = transferLegs[i];
      if (leg.paired || leg.direction !== 'out') continue;

      const match = transferLegs.find(
        (other) =>
          !other.paired &&
          other.direction === 'in' &&
          other.date === leg.date &&
          other.amount === leg.amount &&
          other.walletId !== leg.walletId
      );

      if (match) {
        leg.paired = true;
        match.paired = true;
        transfersPaired++;
        transactions.push({
          id: createId('tx'),
          date: leg.date,
          type: 'transfer',
          amount: leg.amount,
          category: 'Transfer',
          walletId: leg.walletId,
          toWalletId: match.walletId,
          note: leg.note || match.note || 'Transfer antar dompet',
          createdAt: baseTs + leg.idx * 1000,
        });
      }
    }

    // Remaining unpaired Tf keluar / Tf masuk become clean Balance Adjustments (keeps exact ASET math!)
    for (const leg of transferLegs) {
      if (leg.paired) continue;
      adjustmentsCreated++;
      transactions.push({
        id: createId('tx'),
        date: leg.date,
        type: 'adjustment',
        adjustmentDirection: leg.direction,
        amount: leg.amount,
        category: 'Penyesuaian',
        walletId: leg.walletId,
        note: leg.note || (leg.direction === 'in' ? 'Penyesuaian masuk' : 'Penyesuaian keluar'),
        createdAt: baseTs + leg.idx * 1000,
      });
    }
  }

  // 3. Parse TARGET sheet
  const targets: SavingTarget[] = [];
  const targetSheet = wb.Sheets['TARGET'];
  if (targetSheet) {
    const range = XLSX.utils.decode_range(targetSheet['!ref'] || 'A1:F20');
    for (let r = 2; r <= range.e.r + 1; r++) {
      const name = String(getCellValue(targetSheet, r, 0) || '').trim();
      const targetAmount = Math.round(parseNumber(getCellValue(targetSheet, r, 1)));
      const collectedAmount = Math.round(parseNumber(getCellValue(targetSheet, r, 2)));
      if (!name || name === '-' || targetAmount <= 0) continue;
      targets.push({
        id: createId('target'),
        name,
        targetAmount,
        collectedAmount: Math.max(0, collectedAmount),
        color: TARGET_PALETTE[targets.length % TARGET_PALETTE.length],
        createdAt: Date.now() + r,
      });
    }
  }

  // 4. Parse IDX Portfolio from DUIT GW sheet (header row where col B == "Code")
  const stocks: StockHolding[] = [];
  let duplicateStocksRemoved = 0;
  const dashSheet = wb.Sheets['DUIT GW'];
  if (dashSheet) {
    const range = XLSX.utils.decode_range(dashSheet['!ref'] || 'A1:E80');
    let codeHeaderRow = -1;
    for (let r = 1; r <= Math.min(range.e.r + 1, 80); r++) {
      const bVal = String(getCellValue(dashSheet, r, 1) || '').trim().toLowerCase();
      if (bVal === 'code') {
        codeHeaderRow = r;
        break;
      }
    }

    if (codeHeaderRow !== -1) {
      const seenExact = new Set<string>();
      for (let r = codeHeaderRow + 1; r <= range.e.r + 1; r += 2) {
        const ticker = String(getCellValue(dashSheet, r, 1) || '')
          .trim()
          .toUpperCase();
        if (!ticker || !/^[A-Z0-9]{2,6}$/.test(ticker)) break;

        const rawLots = String(getCellValue(dashSheet, r + 1, 1) || '0');
        const lotMatch = /\d+/.exec(rawLots);
        const lots = lotMatch ? Number(lotMatch[0]) : 0;
        const avgPrice = Math.round(parseNumber(getCellValue(dashSheet, r + 1, 2)));
        const currentPrice = Math.round(parseNumber(getCellValue(dashSheet, r + 1, 3)));

        const sig = `${ticker}|${lots}|${avgPrice}`;
        if (seenExact.has(sig)) {
          duplicateStocksRemoved++;
          continue;
        }
        seenExact.add(sig);

        stocks.push({
          id: createId('stock'),
          ticker,
          lots,
          avgPrice,
          currentPrice,
          lastPriceUpdatedAt: new Date().toISOString(),
          priceSource: 'import',
        });
      }
    }
  }

  // 5. Commit to IndexedDB atomically
  await db.transaction(
    'rw',
    [db.wallets, db.categories, db.transactions, db.targets, db.stocks],
    async () => {
      if (mode === 'replace') {
        await db.wallets.clear();
        await db.categories.clear();
        await db.transactions.clear();
        if (targets.length > 0) await db.targets.clear();
        if (stocks.length > 0) await db.stocks.clear();
      }
      await db.wallets.bulkPut(Array.from(walletMap.values()));
      await db.categories.bulkPut(Array.from(categoryMap.values()));
      await db.transactions.bulkPut(transactions);
      if (targets.length > 0) await db.targets.bulkPut(targets);
      if (stocks.length > 0) await db.stocks.bulkPut(stocks);
    }
  );

  return {
    walletsImported,
    transactionsImported: transactions.length,
    transfersPaired,
    adjustmentsCreated,
    skippedRows,
    targetsImported: targets.length,
    stocksImported: stocks.length,
    duplicateStocksRemoved,
  };
}

export async function exportToExcel(): Promise<void> {
  const [wallets, transactions, targets, stocks] = await Promise.all([
    db.wallets.toArray(),
    db.transactions.toArray(),
    db.targets.toArray(),
    db.stocks.toArray(),
  ]);

  const walletById = new Map(wallets.map((w) => [w.id, w.name]));
  const summaries = calculateWalletSummaries(wallets, transactions);
  const stockStats = calculateStockStats(stocks);

  const wb = XLSX.utils.book_new();

  // Sheet 1: TRANSAKSI (expand transfers to Tf keluar + Tf masuk so compatible with DUIT GW.xlsx!)
  const txRows: Array<Record<string, string | number>> = [];
  const sortedTx = [...transactions].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt);

  for (const tx of sortedTx) {
    const dateStr = formatDateShort(tx.date);
    const fromName =
      walletById.get(tx.walletId) ||
      (tx.deletedWalletName ? `${tx.deletedWalletName} (dihapus)` : tx.walletId);
    const toName =
      (tx.toWalletId && walletById.get(tx.toWalletId)) ||
      (tx.deletedToWalletName ? `${tx.deletedToWalletName} (dihapus)` : tx.toWalletId || '');

    if (tx.type === 'transfer') {
      txRows.push({
        Tanggal: dateStr,
        Keterangan: tx.note || 'Transfer',
        Kategori: 'Tf keluar',
        Akun: fromName,
        Nominal: tx.amount,
      });
      txRows.push({
        Tanggal: dateStr,
        Keterangan: tx.note || 'Transfer',
        Kategori: 'Tf masuk',
        Akun: toName,
        Nominal: tx.amount,
      });
    } else if (tx.type === 'adjustment') {
      txRows.push({
        Tanggal: dateStr,
        Keterangan: tx.note || 'Penyesuaian',
        Kategori: tx.adjustmentDirection === 'in' ? 'Tf masuk' : 'Tf keluar',
        Akun: fromName,
        Nominal: tx.amount,
      });
    } else {
      txRows.push({
        Tanggal: dateStr,
        Keterangan: tx.note,
        Kategori: tx.category,
        Akun: fromName,
        Nominal: tx.amount,
      });
    }
  }
  const wsTx = XLSX.utils.json_to_sheet(txRows);
  XLSX.utils.book_append_sheet(wb, wsTx, 'TRANSAKSI');

  // Sheet 2: ASET
  const asetRows = summaries.map((s) => ({
    Akun: s.wallet.name,
    'Saldo Awal': s.wallet.initialBalance,
    In: s.totalIn,
    Out: s.totalOut,
    'Saldo Aktual': s.balance,
  }));
  const wsAset = XLSX.utils.json_to_sheet(asetRows);
  XLSX.utils.book_append_sheet(wb, wsAset, 'ASET');

  // Sheet 3: TARGET
  const targetRows = targets.map((t) => ({
    Target: t.name,
    Dana: t.targetAmount,
    Terkumpul: t.collectedAmount,
    Kekurangan: Math.max(0, t.targetAmount - t.collectedAmount),
    'Progres %': t.targetAmount > 0 ? Number(((t.collectedAmount / t.targetAmount) * 100).toFixed(2)) : 0,
  }));
  const wsTarget = XLSX.utils.json_to_sheet(targetRows);
  XLSX.utils.book_append_sheet(wb, wsTarget, 'TARGET');

  // Sheet 4: PORTOFOLIO
  const stockRows = stockStats.items.map((item) => ({
    Kode: item.stock.ticker,
    Lot: item.stock.lots,
    'Avg Price': item.stock.avgPrice,
    'Harga Pasar': item.stock.currentPrice,
    Invested: item.invested,
    'Market Value': item.marketValue,
    'PnL (Rp)': item.pnl,
    'PnL (%)': Number((item.pnlRatio * 100).toFixed(2)),
  }));
  const wsStock = XLSX.utils.json_to_sheet(stockRows);
  XLSX.utils.book_append_sheet(wb, wsStock, 'PORTOFOLIO');

  const today = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `DUIT-GW-Export-${today}.xlsx`);
}

export async function exportJsonBackup(): Promise<void> {
  const [wallets, categories, transactions, stocks, targets] = await Promise.all([
    db.wallets.toArray(),
    db.categories.toArray(),
    db.transactions.toArray(),
    db.stocks.toArray(),
    db.targets.toArray(),
  ]);

  const payload = {
    app: 'DUIT-GW-PWA',
    version: 1,
    exportedAt: new Date().toISOString(),
    data: { wallets, categories, transactions, stocks, targets },
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `DUIT-GW-Backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function restoreJsonBackup(file: File): Promise<{ transactions: number; wallets: number }> {
  const text = await file.text();
  const parsed = JSON.parse(text) as {
    app?: string;
    data?: {
      wallets?: Wallet[];
      categories?: Category[];
      transactions?: Transaction[];
      stocks?: StockHolding[];
      targets?: SavingTarget[];
    };
  };

  if (!parsed?.data || !Array.isArray(parsed.data.wallets) || !Array.isArray(parsed.data.transactions)) {
    throw new Error('Format file backup JSON tidak valid.');
  }

  const { wallets, categories = DEFAULT_CATEGORIES, transactions, stocks = [], targets = [] } = parsed.data;

  await db.transaction(
    'rw',
    [db.wallets, db.categories, db.transactions, db.stocks, db.targets],
    async () => {
      await db.wallets.clear();
      await db.categories.clear();
      await db.transactions.clear();
      await db.stocks.clear();
      await db.targets.clear();

      if (wallets.length) await db.wallets.bulkPut(wallets);
      if (categories.length) await db.categories.bulkPut(categories);
      if (transactions.length) await db.transactions.bulkPut(transactions);
      if (stocks.length) await db.stocks.bulkPut(stocks);
      if (targets.length) await db.targets.bulkPut(targets);
    }
  );

  return { transactions: transactions.length, wallets: wallets.length };
}
