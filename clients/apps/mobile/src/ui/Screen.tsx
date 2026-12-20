import type { UseQueryResult } from '@tanstack/react-query';
import { errorMessage } from '@yallabroker/core';
import type { ReactNode } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocale, useTr } from '../session/locale';
import { Button } from './Button';
import { Notice } from './Pill';
import { colors } from './theme';
import { Txt } from './Txt';

interface ScreenProps {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  onRefresh?: () => Promise<unknown>;
  refreshing?: boolean;
  children: ReactNode;
}

export function Screen({ title, subtitle, action, onRefresh, refreshing = false, children }: ScreenProps) {
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: colors.canvas }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 20, paddingTop: insets.top + 20, paddingBottom: insets.bottom + 110, gap: 16 }}
        refreshControl={onRefresh && <RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} />}
      >
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Txt look="title">{title}</Txt>
            {subtitle && <Txt color={colors.slate600}>{subtitle}</Txt>}
          </View>
          {action}
        </View>
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** Shows a spinner, an error with a retry button, or the data. */
export function QueryView<T>({ query, children }: { query: UseQueryResult<T>; children: (data: T) => ReactNode }) {
  const { locale } = useLocale();
  const tr = useTr();
  if (query.data !== undefined) return <>{children(query.data)}</>;
  if (query.isError) {
    return (
      <View style={{ gap: 12 }}>
        <Notice tone="danger">{errorMessage(query.error, locale)}</Notice>
        <Button variant="glass" label={tr('Try again', 'حاول مرة أخرى')} onPress={() => void query.refetch()} />
      </View>
    );
  }
  return <ActivityIndicator accessibilityLabel={tr('Loading', 'جارٍ التحميل')} color={colors.emeraldDeep} style={{ padding: 32 }} />;
}

export function LocaleButton() {
  const { locale, setLocale } = useLocale();
  return (
    <Button small variant="glass" label={locale === 'ar' ? 'English' : 'العربية'} onPress={() => setLocale(locale === 'ar' ? 'en' : 'ar')} />
  );
}
