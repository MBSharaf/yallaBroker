import { DirectionProvider } from '@base-ui/react/direction-provider';
import { createContext, use, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';

export type Locale = 'ar' | 'en';

const STORAGE_KEY = 'yb-locale';
const DIRECTION = { ar: 'rtl', en: 'ltr' } as const;

interface LocaleContextValue {
  locale: Locale;
  dir: 'rtl' | 'ltr';
  setLocale: (locale: Locale) => void;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

function initialLocale(): Locale {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored === 'ar' || stored === 'en') return stored;
  return navigator.language.startsWith('ar') ? 'ar' : 'en';
}

/** Owns the language. Keeps `<html lang dir>`, Base UI and the saved choice in step. */
export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocale] = useState(initialLocale);
  const dir = DIRECTION[locale];

  useLayoutEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = dir;
    localStorage.setItem(STORAGE_KEY, locale);
  }, [locale, dir]);

  const value = useMemo(() => ({ locale, dir, setLocale }), [locale, dir]);

  return (
    <LocaleContext value={value}>
      <DirectionProvider direction={dir}>{children}</DirectionProvider>
    </LocaleContext>
  );
}

export function useLocale() {
  const value = use(LocaleContext);
  if (!value) throw new Error('useLocale must be used inside <LocaleProvider>');
  return value;
}
