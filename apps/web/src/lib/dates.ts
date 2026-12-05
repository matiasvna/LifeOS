import { Timestamp } from 'firebase/firestore';

/**
 * Converts a Firestore Timestamp, ISO string, or Date into a JS Date.
 * All timestamps in Firestore are UTC; JS Date natively stores UTC epoch ms
 * and formats into the user's local timezone on display.
 */
export function toDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  if (value instanceof Timestamp) {
    return value.toDate();
  }
  if (
    typeof value === 'object' &&
    value !== null &&
    'toDate' in value &&
    typeof (value as { toDate: unknown }).toDate === 'function'
  ) {
    return (value as { toDate: () => Date }).toDate();
  }
  if (typeof value === 'string' || typeof value === 'number') {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

/**
 * Converts a JS Date (or null) to a Firestore UTC Timestamp.
 */
export function toUtcTimestamp(date: Date | null): Timestamp | null {
  if (!date || Number.isNaN(date.getTime())) return null;
  return Timestamp.fromDate(date);
}

/**
 * Formats a Date into `YYYY-MM-DDTHH:mm` in the user's LOCAL timezone
 * for `<input type="datetime-local" />`.
 */
export function dateToLocalDateTimeInput(date: Date | null): string {
  if (!date || Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

/**
 * Parses a local `<input type="datetime-local" />` string into a JS Date
 * (whose `.toISOString()` and Firestore Timestamp are strictly UTC).
 */
export function localDateTimeInputToDate(value: string): Date | null {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function formatLocalDateTime(date: Date | null): string {
  if (!date) return 'Sin fecha';
  return new Intl.DateTimeFormat('es-AR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatLocalDate(date: Date | null): string {
  if (!date) return 'Sin fecha';
  return new Intl.DateTimeFormat('es-AR', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  }).format(date);
}

export function formatLocalTime(date: Date | null): string {
  if (!date) return '';
  return new Intl.DateTimeFormat('es-AR', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function isSameLocalDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function getLocalTimeZoneName(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return 'Local';
  }
}
