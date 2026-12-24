import type { Locale } from '@yallabroker/core';

const ROWS: Record<Locale, string[][]> = {
  ar: [
    ['كود الوحدة', 'نوع الوحدة', 'المساحة', 'السعر', 'المقدم', 'سنوات التقسيط', 'عمولة البروكر', 'الحالة', 'عدد الغرف', 'الحمامات', 'الدور', 'الإطلالة', 'التشطيب', 'لينكات الصور'],
    ['A-101', 'شقة', '130', '6000000', '600000', '8', '3%', 'متاحة', '3', '2', '1', 'حديقة', 'نص تشطيب', ''],
  ],
  en: [
    ['Unit code', 'Unit type', 'Area', 'Price', 'Down payment', 'Installment years', 'Broker commission', 'Status', 'Bedrooms', 'Bathrooms', 'Floor', 'View', 'Finishing', 'Photo links'],
    ['A-101', 'Apartment', '130', '6000000', '600000', '8', '3%', 'Available', '3', '2', '1', 'Garden', 'Semi-finished', ''],
  ],
};

/** A small sheet with every column that the import knows. The mark at the start lets Excel read the Arabic. */
export function saveTemplate(locale: Locale) {
  const text = `\uFEFF${ROWS[locale].map((row) => row.join(',')).join('\r\n')}`;
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  Object.assign(document.createElement('a'), { href: url, download: 'yallabroker-units.csv' }).click();
  URL.revokeObjectURL(url);
}
