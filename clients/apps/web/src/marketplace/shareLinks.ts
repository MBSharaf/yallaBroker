import { formatMoney, type Locale, type MarketplaceProjectDetail } from '@yallabroker/core';

/** The site without a server keeps its pages behind a "#". */
const pagePrefix = import.meta.env.VITE_SAMPLE_DATA === 'true' ? '#/' : '';

/** Opens WhatsApp with a project and the link that anyone may open. */
export function projectShareUrl({ summary }: MarketplaceProjectDetail, locale: Locale) {
  const link = `${window.location.origin}${import.meta.env.BASE_URL}${pagePrefix}p/${summary.id}`;
  const isArabic = locale === 'ar';
  const place = [summary.district, summary.city].join(isArabic ? '، ' : ', ');
  const price = summary.fromPrice === null ? [] : [`${isArabic ? 'الأسعار تبدأ من' : 'Prices from'} ${formatMoney(summary.fromPrice, locale)}`];
  const text = [`*${summary.name}* ${isArabic ? 'من' : 'by'} ${summary.developerName}`, place, ...price, '', isArabic ? 'الصور والتفاصيل:' : 'Photos and details:', link].join('\n');
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
