import { addDays, format, parseISO } from 'date-fns';

export const IST_TIMEZONE = 'Asia/Kolkata';

/**
 * Returns current date in Asia/Kolkata as YYYY-MM-DD.
 */
export function getIstToday(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);

  const year = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

/**
 * Formats a YYYY-MM-DD date string nicely (e.g. "02 Dec 2026").
 */
export function formatDisplayDate(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  try {
    return format(parseISO(isoDate), 'dd MMM yyyy');
  } catch {
    return isoDate;
  }
}

/**
 * Checks if a YYYY-MM-DD date is a Sunday (weekly off).
 */
export function isSundayIso(isoDate: string): boolean {
  const [y, m, d] = isoDate.split('-').map(Number);
  const utcDay = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return utcDay === 0;
}

/**
 * Computes next working day in IST, skipping Sundays and holiday/leave dates.
 */
export function nextWorkingDayIso(
  isoDate: string,
  holidayDates: Set<string> = new Set(),
  leaveDates: Set<string> = new Set()
): string {
  let cursor = parseISO(isoDate);
  for (let i = 0; i < 30; i += 1) {
    const candidate = format(cursor, 'yyyy-MM-dd');
    if (!isSundayIso(candidate) && !holidayDates.has(candidate) && !leaveDates.has(candidate)) {
      return candidate;
    }
    cursor = addDays(cursor, 1);
  }
  return isoDate;
}
