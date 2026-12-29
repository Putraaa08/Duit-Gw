# DUIT GW — Mobile-First Personal Finance PWA

Aplikasi web **PWA (Progressive Web App)** untuk pencatatan keuangan pribadi super cepat dari HP, diadaptasi dari workbook `DUIT GW.xlsx`.

## Struktur Folder Proyek
```text
Apk Financial Record/
├── DATA/                 # File pribadi Excel/backup (diabaikan oleh .gitignore)
│   └── DUIT GW.xlsx
└── APK/                  # Seluruh kode aplikasi PWA (Root Directory untuk Vercel)
    ├── api/              # Vercel Serverless Function (/api/idx-price)
    ├── public/           # Ikon PWA
    ├── src/              # Source code React + TypeScript + Dexie IndexedDB
    ├── package.json
    ├── vercel.json
    └── vite.config.ts
```

## Fitur Utama
- **100% Lokal & Offline-First (IndexedDB / Dexie)**: Semua data transaksi, saldo, saham, dan target tersimpan langsung di perangkatmu.
- **Input Harian Super Cepat (< 5 detik)**: Numpad bawaan, chip nominal cepat, kategori 1-tap urut frekuensi, transfer 1 langkah, dan saran catatan otomatis.
- **Alokasi Investasi Terpisah**: Pengeluaran harian dipisah dari alokasi `Investasi` di ringkasan bulanan & mingguan.
- **Multi-Dompet (`BRImo`, `ShopeePay`, `StockBit`, `Cash`)**: Tambah, edit, koreksi saldo, dan hapus dompet aman (opsi migrasi transaksi atau simpan riwayat berlabel `(dihapus)`).
- **Portofolio Saham IDX**: Hitung `Invested`, `Market Value`, `PnL (Rp & %)` + refresh harga live via `/api/idx-price`.
- **Target Tabungan**: Progres visual + tombol cepat tambah/tarik dana.
- **Import `DUIT GW.xlsx` & Export Excel/JSON**: Import langsung dari HP + backup/restore JSON & export `.xlsx`.
- **Kunci PIN 4 Digit**: SHA-256 salted hash lokal + auto-lock otomatis saat app ditinggal ke background.

## Menjalankan Lokal
Jalankan perintah di dalam folder `APK/`:

```powershell
cd APK
npm install
npm run dev -- --host
```

## Deploy Gratis ke Vercel (PENTING!)
1. Push repository `Apk Financial Record` ke GitHub (`DATA/` dan `*.xlsx` otomatis diabaikan oleh `.gitignore`).
2. Import repository di [Vercel](https://vercel.com):
   - **Root Directory**: wajib diisi **`APK`** (klik *Edit* pada bagian Root Directory lalu pilih folder `APK`).
   - **Framework Preset**: otomatis terdeteksi **Vite** (Build Command: `npm run build`, Output Directory: `dist`).
3. Deploy → buka URL Vercel di Chrome (Android) atau Safari (iOS) → pilih **"Install App" / "Add to Home Screen"**.
4. Di HP, buka **Pengaturan → Import `DUIT GW.xlsx`** (dari salinan file di `DATA/DUIT GW.xlsx`), lalu aktifkan **Kunci PIN 4 Digit**.
