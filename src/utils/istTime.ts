const IST_TZ = 'Asia/Kolkata';

/**
 * Formats any ISO/epoch timestamp strictly in IST (Asia/Kolkata, UTC+05:30),
 * regardless of the viewer's device timezone setting.
 */
export function formatIstDateTime(input: string | number | Date): string {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TZ,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(date);
}

export function formatIstClock(epochMs: number): string {
  const date = new Date(epochMs);
  if (Number.isNaN(date.getTime())) return '--:--:--';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: IST_TZ,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date);
}

export function getIstDateKey(epochMs: number): string {
  const date = new Date(epochMs);
  // en-CA produces ISO YYYY-MM-DD deterministically
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function formatCountdownToMidnightIst(epochMs: number): string {
  const istOffsetMs = 330 * 60 * 1000; // UTC+05:30 (India has no DST)
  const shifted = epochMs + istOffsetMs;
  const msInDay = 24 * 60 * 60 * 1000;
  const remaining = msInDay - (((shifted % msInDay) + msInDay) % msInDay);
  const totalSeconds = Math.floor(remaining / 1000);
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}
