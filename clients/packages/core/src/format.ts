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
  const [unit, size] = UNITS.find(([, length]) => Math.abs(seconds) >= length) ?? ['second', 1];
  const count = Math.trunc(seconds / size);
  // The JavaScript engine of the phone app (Hermes) does not have this part of Intl.
  if (!('RelativeTimeFormat' in Intl)) return agoInWords(count, unit, locale);
  return new Intl.RelativeTimeFormat(TAG[locale], { numeric: 'auto' }).format(count, unit);
}

/** One, two, three to ten, and more: Arabic has a form for each. */
const AR_UNITS: Partial<Record<Intl.RelativeTimeFormatUnit, [string, string, string, string]>> = {
  day: ['يوم واحد', 'يومين', 'أيام', 'يوم'],
  hour: ['ساعة واحدة', 'ساعتين', 'ساعات', 'ساعة'],
  minute: ['دقيقة واحدة', 'دقيقتين', 'دقائق', 'دقيقة'],
};

/** The number with its noun in the right Arabic form: "وحدة واحدة", "وحدتين", "3 وحدات", "40 وحدة". */
export function countAr(count: number, [one, two, few, many]: readonly [string, string, string, string]) {
  if (count === 1) return one;
  if (count === 2) return two;
  const rest = count % 100;
  return `${count.toLocaleString('en-US')} ${rest >= 3 && rest <= 10 ? few : many}`;
}

export const AR_NOUNS = {
  unit: ['وحدة واحدة', 'وحدتين', 'وحدات', 'وحدة'],
  availableUnit: ['وحدة واحدة متاحة', 'وحدتين متاحين', 'وحدات متاحة', 'وحدة متاحة'],
  project: ['مشروع واحد', 'مشروعين', 'مشروعات', 'مشروع'],
  year: ['سنة واحدة', 'سنتين', 'سنين', 'سنة'],
  room: ['غرفة واحدة', 'غرفتين', 'غرف', 'غرفة'],
  photo: ['صورة واحدة', 'صورتين', 'صور', 'صورة'],
  post: ['منشور واحد', 'منشورين', 'منشورات', 'منشور'],
  offer: ['عرض واحد', 'عرضين', 'عروض', 'عرض'],
  employee: ['موظف واحد', 'موظفين اتنين', 'موظفين', 'موظف'],
  person: ['شخص واحد', 'شخصين', 'أشخاص', 'شخص'],
  push: ['إشعار واحد', 'إشعارين', 'إشعارات', 'إشعار'],
  minute: ['دقيقة واحدة', 'دقيقتين', 'دقائق', 'دقيقة'],
} as const;

function agoInWords(count: number, unit: Intl.RelativeTimeFormatUnit, locale: Locale) {
  const size = Math.abs(count);
  const arabic = AR_UNITS[unit];
  if (!arabic || size === 0) return locale === 'ar' ? 'الآن' : 'now';
  if (locale === 'en') {
    const words = `${size} ${unit}${size === 1 ? '' : 's'}`;
    return count < 0 ? `${words} ago` : `in ${words}`;
  }
  const words = size === 1 ? arabic[0] : size === 2 ? arabic[1] : `${size} ${size <= 10 ? arabic[2] : arabic[3]}`;
  return `${count < 0 ? 'قبل' : 'خلال'} ${words}`;
}

export const formatDate = (utc: string, locale: Locale) =>
  new Intl.DateTimeFormat(TAG[locale], { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(utc),
  );

export const formatDay = (date: string, locale: Locale) =>
  new Intl.DateTimeFormat(TAG[locale], { dateStyle: 'medium' }).format(new Date(date));

const FULL = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

/**
 * Keeps a figure in its own left-to-right island (the Unicode marks LRI and PDI, which nobody sees).
 * Without it, Arabic moves the sign to the other end: "-25%" reads "25%-".
 */
const ltr = (figure: string) => `\u2066${figure}\u2069`;

/** A number without a sign keeps its order by itself. */
const signed = (value: number, figure: string) => (value < 0 ? ltr(figure) : figure);

/** "25%", or "-25%" for a negative value, in the same order in both languages. */
export const formatPercent = (value: number) => signed(value, `${FULL.format(value)}%`);

/** The same care for the signed figures inside a text that comes ready, such as the badge of an offer. */
export const keepSigns = (text: string) => text.replace(/(?<![\d.,])[-+\u2212]\d[\d.,]*%?/g, ltr);

/** "EGP 7,450,000", or "EGP 24.5M" when `short`. */
export function formatMoney(value: number, locale: Locale, short = false) {
  const millions = short && Math.abs(value) >= 1_000_000;
  const amount = FULL.format(millions ? value / 1_000_000 : value);
  if (locale === 'ar') return `${signed(value, amount)}${millions ? ' مليون' : ''} ج.م`;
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
    return locale === 'ar' ? 'الأسعار الدولية' : 'International';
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
    return new Intl.DateTimeFormat(TAG[locale], {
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
  // A sign between two names, as in "Mona · Coast", is not a name.
  const parts = name.trim().split(/\s+/).filter((part) => /[\p{L}\p{N}]/u.test(part));
  const first = parts[0];
  const last = parts[parts.length - 1];
  if (!first) return 'YB';
  if (parts.length === 1 || !last) return first.slice(0, 2).toUpperCase();
  return `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();
}
