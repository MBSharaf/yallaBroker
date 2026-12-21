import type { Locale } from './errors';

// Western digits in both languages, as in the approved design.
const TAG: Record<Locale, string> = { en: 'en-GB', ar: 'ar-EG-u-nu-latn' };

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['day', 86_400],
  ['hour', 3_600],
  ['minute', 60],
];

/** "2 hours ago", in the user's language. */
export function formatAgo(utc: string, locale: Locale, now = Date.now()) {
  const seconds = Math.round((Date.parse(utc) - now) / 1000);
  const format = new Intl.RelativeTimeFormat(TAG[locale], { numeric: 'auto' });
  const [unit, size] = UNITS.find(([, length]) => Math.abs(seconds) >= length) ?? ['second', 1];
  return format.format(Math.trunc(seconds / size), unit);
}

export const formatDate = (utc: string, locale: Locale) =>
  new Intl.DateTimeFormat(TAG[locale], { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(utc),
  );

export const formatDay = (date: string, locale: Locale) =>
  new Intl.DateTimeFormat(TAG[locale], { dateStyle: 'medium' }).format(new Date(date));

const FULL = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

/** "EGP 7,450,000", or "EGP 24.5M" when `short`. */
export function formatMoney(value: number, locale: Locale, short = false) {
  const millions = short && value >= 1_000_000;
  const amount = FULL.format(millions ? value / 1_000_000 : value);
  if (locale === 'ar') return `${amount}${millions ? ' مليون' : ''} ج.م`;
  return `EGP ${amount}${millions ? 'M' : ''}`;
}
