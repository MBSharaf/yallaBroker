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

const CURRENCY_LOCALE: Record<Locale, string> = { en: 'en-US', ar: 'ar-EG-u-nu-latn' };

/** Formats a regional SaaS price with Intl.NumberFormat using ISO-4217 currency and Western digits. */
export function formatCurrency(
  value: number,
  currency: string,
  locale: Locale,
  options?: { startsAt?: boolean },
): string {
  const code = currency.trim().toUpperCase();
  const fractionDigits = Number.isInteger(value) ? 0 : 2;
  let formatted: string;
  try {
    formatted = new Intl.NumberFormat(CURRENCY_LOCALE[locale], {
      style: 'currency',
      currency: code,
      maximumFractionDigits: fractionDigits,
      minimumFractionDigits: fractionDigits,
    }).format(value);
  } catch {
    formatted = `${FULL.format(value)} ${code}`;
  }
  return options?.startsAt ? `${formatted}+` : formatted;
}

/** Human-readable region name for a 2-letter ISO code (or International for DEFAULT). */
export function formatRegionName(countryCode: string, locale: Locale): string {
  const normalized = countryCode.trim().toUpperCase();
  if (!normalized || normalized === 'DEFAULT' || normalized === 'INTL') {
    return locale === 'ar' ? 'التسعير الدولي' : 'International';
  }
  try {
    const names = new Intl.DisplayNames([TAG[locale]], { type: 'region' });
    return names.of(normalized) ?? normalized;
  } catch {
    return normalized;
  }
}

/** Hour and minute, 24-hour clock. Empty for a value that is not a date. */
export function formatClock(iso: string, locale: Locale) {
  try {
    return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

/** Up to two letters that stand for a person in an avatar. */
export function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0];
  const last = parts[parts.length - 1];
  if (!first) return 'YB';
  if (parts.length === 1 || !last) return first.slice(0, 2).toUpperCase();
  return `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();
}
