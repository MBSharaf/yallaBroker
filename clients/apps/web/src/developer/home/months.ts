import type { Locale } from '@yallabroker/ui';

export const monthKey = (utc: string | null) => utc?.slice(0, 7) ?? '';

/** The last months, the current one at the end, with short names in the user's language. */
export function lastMonths(count: number, locale: Locale, now = new Date()) {
  const name = new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-GB', { month: 'short', timeZone: 'UTC' });
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (count - 1 - index), 1));
    return { key: date.toISOString().slice(0, 7), label: name.format(date) };
  });
}
