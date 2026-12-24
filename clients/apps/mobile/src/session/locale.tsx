import type { Locale } from '@yallabroker/core';
import { getLocales } from 'expo-localization';
import { createContext, use, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform, View } from 'react-native';
import { secureStore } from './secureStore';

const KEY = 'yb-locale';

interface LocaleValue {
  locale: Locale;
  rtl: boolean;
  setLocale: (locale: Locale) => void;
}

const LocaleContext = createContext<LocaleValue | null>(null);

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocale] = useState<Locale>(() =>
    getLocales()[0]?.languageCode === 'ar' ? 'ar' : 'en',
  );

  useEffect(() => {
    void secureStore.get(KEY).then((stored) => {
      if (stored === 'ar' || stored === 'en') setLocale(stored);
    });
  }, []);

  const value = useMemo(
    () => ({
      locale,
      rtl: locale === 'ar',
      setLocale: (next: Locale) => {
        setLocale(next);
        void secureStore.set(KEY, next);
      },
    }),
    [locale],
  );

  return (
    <LocaleContext value={value}>
      {/* `direction` flips the layout at once. I18nManager would need an app restart. */}
      <View {...directionOf(value.rtl)} style={{ flex: 1, direction: value.rtl ? 'rtl' : 'ltr' }}>{children}</View>
    </LocaleContext>
  );
}

/** In a browser, react-native-web needs the `dir` attribute as well, to know which side is the start. */
export const directionOf = (rtl: boolean) => (Platform.OS === 'web' ? { dir: rtl ? 'rtl' : 'ltr' } : {});

export function useLocale() {
  const value = use(LocaleContext);
  if (!value) throw new Error('useLocale must be used inside <LocaleProvider>');
  return value;
}

/** Picks the text for the current language. */
export function useTr() {
  const { locale } = useLocale();
  return (en: string, ar: string) => (locale === 'ar' ? ar : en);
}
