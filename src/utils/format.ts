export const MONTHS_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export const MONTHS_SHORT_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

const DAYS_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

export function formatRp(amount: number, hide = false): string {
  if (hide) return 'Rp ••••••';
  const sign = amount < 0 ? '-' : '';
  const abs = Math.round(Math.abs(amount));
  return `${sign}Rp${abs.toLocaleString('id-ID')}`;
}

export function formatRpCompact(amount: number, hide = false): string {
  if (hide) return 'Rp •••';
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount);
  if (abs >= 1_000_000_000) {
    return `${sign}Rp${(abs / 1_000_000_000).toFixed(1).replace('.', ',')} M`;
  }
  if (abs >= 1_000_000) {
    return `${sign}Rp${(abs / 1_000_000).toFixed(1).replace('.', ',')} jt`;
  }
  if (abs >= 1_000) {
    return `${sign}Rp${Math.round(abs / 1_000)} rb`;
  }
  return `${sign}Rp${Math.round(abs)}`;
}

export function formatPercent(ratio: number): string {
  const pct = ratio * 100;
  const sign = pct > 0 ? '+' : '';
  return `${sign}${pct.toFixed(1).replace('.', ',')}%`;
}

export function toYMD(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function todayYMD(): string {
  return toYMD(new Date());
}

export function yesterdayYMD(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return toYMD(d);
}

export function parseYMD(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function formatDateHeader(ymd: string): string {
  const today = todayYMD();
  const yesterday = yesterdayYMD();
  const d = parseYMD(ymd);
  const label = `${DAYS_ID[d.getDay()]}, ${d.getDate()} ${MONTHS_SHORT_ID[d.getMonth()]} ${d.getFullYear()}`;
  if (ymd === today) return `Hari ini · ${label}`;
  if (ymd === yesterday) return `Kemarin · ${label}`;
  return label;
}

export function formatDateShort(ymd: string): string {
  const d = parseYMD(ymd);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${d.getFullYear()}`;
}

export function formatMonthKey(monthKey: string): string {
  if (monthKey === 'ALL') return 'Semua Periode';
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  return `${MONTHS_ID[m - 1]} ${y}`;
}

export interface WeekRange {
  start: string; // YYYY-MM-DD (Monday)
  end: string; // YYYY-MM-DD (Sunday)
  label: string;
}

export function getMondayOfWeek(ymd: string): Date {
  const d = parseYMD(ymd);
  const day = d.getDay(); // 0 = Sun, 1 = Mon ... 6 = Sat
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

export function getWeekRange(anchorYMD: string): WeekRange {
  const monday = getMondayOfWeek(anchorYMD);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);

  const sameMonth = monday.getMonth() === sunday.getMonth();
  const label = sameMonth
    ? `${monday.getDate()} – ${sunday.getDate()} ${MONTHS_SHORT_ID[sunday.getMonth()]} ${sunday.getFullYear()}`
    : `${monday.getDate()} ${MONTHS_SHORT_ID[monday.getMonth()]} – ${sunday.getDate()} ${MONTHS_SHORT_ID[sunday.getMonth()]} ${sunday.getFullYear()}`;

  return {
    start: toYMD(monday),
    end: toYMD(sunday),
    label,
  };
}

export function shiftWeek(anchorYMD: string, deltaWeeks: number): string {
  const d = getMondayOfWeek(anchorYMD);
  d.setDate(d.getDate() + deltaWeeks * 7);
  return toYMD(d);
}
