/**
 * Centralized, resilient date and time utilities for Routine Sathy Mobile.
 */

export const WEEKDAY_NAMES_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
export const WEEKDAY_CHARS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as const;

/**
 * Formats a JS Date to YYYY-MM-DD in local time zone.
 */
export function formatLocalDate(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Converts a 24-hour time string ("17:20", "06:00") into a clean 12-hour AM/PM string ("5:20 PM", "6:00 AM").
 */
export function formatTime12hr(timeStr?: string | null): string {
  if (!timeStr) return '--:--';
  const [hStr, mStr] = timeStr.split(':');
  const h = parseInt(hStr, 10);
  if (isNaN(h)) return timeStr;
  const m = mStr ? mStr.padStart(2, '0') : '00';
  const ampm = h >= 12 ? 'PM' : 'AM';
  const displayH = h % 12 || 12;
  return `${displayH}:${m} ${ampm}`;
}

/**
 * Parses a 24-hour "HH:mm" string into total minutes since midnight (0..1439).
 */
export function parseMinutesFromHHMM(hhmm?: string | null, fallback = '06:00'): number {
  const [hStr, mStr] = (hhmm || fallback).split(':');
  const h = Math.max(0, Math.min(23, parseInt(hStr, 10) || 0));
  const m = Math.max(0, Math.min(59, parseInt(mStr, 10) || 0));
  return h * 60 + m;
}

/**
 * Converts total minutes since midnight into a zero-padded 24-hour "HH:mm" string.
 */
export function toHHMM(totalMinutes: number): string {
  const norm = ((totalMinutes % 1440) + 1440) % 1440;
  const h = Math.floor(norm / 60);
  const m = norm % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
