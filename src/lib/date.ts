const JAKARTA_TIMEZONE = 'Asia/Jakarta';
const DEV_DAY_OFFSET_STORAGE_KEY = 'yura_dev_day_offset';

/**
 * Mengembalikan jumlah hari offset simulasi khusus mode pengembangan (DEV).
 * Selalu 0 di build produksi.
 */
export function getDevDayOffsetDays(): number {
  if (!import.meta.env.DEV) return 0;
  try {
    const raw = window.localStorage.getItem(DEV_DAY_OFFSET_STORAGE_KEY);
    if (!raw) return 0;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return 0;
    return Math.max(-365, Math.min(365, Math.trunc(parsed)));
  } catch {
    return 0;
  }
}

export function setDevDayOffsetDays(days: number): number {
  if (!import.meta.env.DEV) return 0;
  const clamped = Math.max(-365, Math.min(365, Math.trunc(days)));
  try {
    if (clamped === 0) {
      window.localStorage.removeItem(DEV_DAY_OFFSET_STORAGE_KEY);
    } else {
      window.localStorage.setItem(DEV_DAY_OFFSET_STORAGE_KEY, String(clamped));
    }
  } catch {
    // Abaikan jika penyimpanan lokal dibatasi
  }
  return clamped;
}

/**
 * Mengembalikan Date saat ini (dengan offset simulasi bila berada di mode DEV).
 */
export function getEffectiveNow(): Date {
  const now = new Date();
  if (!import.meta.env.DEV) return now;
  const offset = getDevDayOffsetDays();
  if (offset === 0) return now;
  return new Date(now.getTime() + offset * 24 * 60 * 60 * 1000);
}

/**
 * Mengembalikan tanggal kalender YYYY-MM-DD pada zona Asia/Jakarta (WIB).
 */
export function dayKey(date: Date = getEffectiveNow()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: JAKARTA_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(date);
}

/**
 * Mengembalikan dayKey hari sebelumnya dari suatu string YYYY-MM-DD.
 */
export function previousDayKeyFor(dayKeyStr: string): string {
  const [y, m, d] = dayKeyStr.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  utc.setUTCDate(utc.getUTCDate() - 1);
  return utc.toISOString().slice(0, 10);
}

/**
 * Mengembalikan dayKey hari sebelumnya (kemarin) pada zona Asia/Jakarta (WIB).
 */
export function previousDayKey(date: Date = getEffectiveNow()): string {
  return previousDayKeyFor(dayKey(date));
}

/**
 * Mengembalikan ISO week key 'YYYY-Www' pada zona Asia/Jakarta (WIB).
 */
export function weekKey(date: Date = getEffectiveNow()): string {
  const ymd = dayKey(date);
  const [yearStr, monthStr, dayStr] = ymd.split('-');
  const utcDate = new Date(
    Date.UTC(Number(yearStr), Number(monthStr) - 1, Number(dayStr)),
  );

  const dayNum = utcDate.getUTCDay() || 7;
  utcDate.setUTCDate(utcDate.getUTCDate() + 4 - dayNum);

  const isoYear = utcDate.getUTCFullYear();
  const yearStart = new Date(Date.UTC(isoYear, 0, 1));
  const weekNo = Math.ceil(
    ((utcDate.getTime() - yearStart.getTime()) / 86400000 + 1) / 7,
  );

  return `${isoYear}-W${String(weekNo).padStart(2, '0')}`;
}

export function formatJakartaDateLabel(date: Date = getEffectiveNow()): string {
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: JAKARTA_TIMEZONE,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(date);
}

/**
 * Menghitung sisa milidetik menuju tengah malam berikutnya (00:00:00 WIB / UTC+7).
 */
export function msUntilMidnightWib(now: Date = new Date()): number {
  const wibOffsetMs = 7 * 60 * 60 * 1000;
  const wibMs = now.getTime() + wibOffsetMs;
  const msInDay = 24 * 60 * 60 * 1000;
  const elapsedToday = ((wibMs % msInDay) + msInDay) % msInDay;
  const remaining = msInDay - elapsedToday;
  return remaining === 0 ? msInDay : remaining;
}

export function formatCountdownHms(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds]
    .map((v) => String(v).padStart(2, '0'))
    .join(':');
}
