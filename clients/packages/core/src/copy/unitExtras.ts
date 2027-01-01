import type { Locale } from '../errors';
import { formatMoney } from '../format';
import { PaymentFrequency, UNIT_EXTRA_FIELDS, type UnitExtraField, type UnitExtras } from '../unitExtras';

const en = {
  place: 'Place of the unit',
  payment: 'Payment plan',
  labels: {
    phase: 'Phase', building: 'Building', modelCode: 'Model code', floorPosition: 'Place on the floor', facesStreet: 'On a street', facing: 'Facing', outdoorAreaSqm: 'Garden or roof area',
    maintenanceDeposit: 'Maintenance deposit', deliveryPayment: 'Payment on delivery', paymentFrequency: 'Installments are paid',
  } as Record<UnitExtraField, string>,
  inMoney: (label: string) => `${label} (EGP)`,
  sqm: (area: string) => `${area} m²`,
  yes: 'Yes',
  no: 'No',
  notSet: 'Not set',
  monthly: 'Monthly',
  quarterly: 'Quarterly',
};

const ar: typeof en = {
  place: 'مكان الوحدة',
  payment: 'نظام السداد',
  labels: {
    phase: 'المرحلة', building: 'المبنى', modelCode: 'كود النموذج', floorPosition: 'مكانها في الدور', facesStreet: 'على شارع', facing: 'الواجهة', outdoorAreaSqm: 'مساحة الحديقة أو الروف',
    maintenanceDeposit: 'وديعة الصيانة', deliveryPayment: 'دفعة الاستلام', paymentFrequency: 'تكرار القسط',
  },
  inMoney: (label) => `${label} (ج.م)`,
  sqm: (area) => `${area} م²`,
  yes: 'نعم',
  no: 'لا',
  notSet: 'مش محدد',
  monthly: 'شهري',
  quarterly: 'ربع سنوي',
};

export const unitExtrasCopy: Record<Locale, typeof en> = { en, ar };

/** One value in words. A price sheet sends every value as text. */
export function unitExtraText(field: UnitExtraField, value: string | number | boolean, locale: Locale) {
  const t = unitExtrasCopy[locale];
  if (field === 'facesStreet') return String(value) === 'true' ? t.yes : t.no;
  if (field === 'paymentFrequency') return Number(value) === PaymentFrequency.Quarterly ? t.quarterly : t.monthly;
  if (field === 'maintenanceDeposit' || field === 'deliveryPayment') return formatMoney(Number(value), locale);
  if (field === 'outdoorAreaSqm') return t.sqm(String(value));
  return String(value);
}

/** The filled values with their labels. Both apps show them the same way. */
export const unitExtraFacts = (extras: UnitExtras | null | undefined, locale: Locale): { label: string; value: string }[] =>
  UNIT_EXTRA_FIELDS.flatMap((field) => {
    const value = extras?.[field] ?? null;
    return value === null ? [] : [{ label: unitExtrasCopy[locale].labels[field], value: unitExtraText(field, value, locale) }];
  });

/** Choices for the two values that are picked, with "not set" first. */
export const unitExtraOptions = (field: 'facesStreet' | 'paymentFrequency', locale: Locale) => {
  const t = unitExtrasCopy[locale];
  const choices = field === 'facesStreet' ? { true: t.yes, false: t.no } : { [PaymentFrequency.Monthly]: t.monthly, [PaymentFrequency.Quarterly]: t.quarterly };
  return [{ value: '', label: t.notSet }, ...Object.entries(choices).map(([value, label]) => ({ value, label }))];
};
