import { useLocale } from '@yallabroker/ui';

/** Picks the text for the current language. Design screens keep both versions side by side. */
export function useTr() {
  const { locale } = useLocale();
  return (en: string, ar: string) => (locale === 'ar' ? ar : en);
}

const amount = new Intl.NumberFormat('en-US');

export function useMoney() {
  const tr = useTr();
  return (value: number) =>
    value >= 1_000_000
      ? tr(`EGP ${value / 1_000_000}M`, `${value / 1_000_000} مليون ج.م`)
      : tr(`EGP ${amount.format(value)}`, `${amount.format(value)} ج.م`);
}
