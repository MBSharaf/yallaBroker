import type { UseQueryResult } from '@tanstack/react-query';
import { errorMessage } from '@yallabroker/core';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import ArrowLeft from 'lucide-react-native/icons/arrow-left';
import { useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AlertsButton } from '../notifications/AlertsButton';
import { useLocale, useTr } from '../session/locale';
import { Button, IconButton } from './Button';
import { Notice } from './Pill';
import { feel } from './feel';
import { SceneLight, ScenePhoto, SCENE_DARK } from './Scene';
import { Skeleton, type SkeletonShape } from './Skeleton';
import { colors } from './theme';
import { Txt } from './Txt';
import { useRoom } from './useRoom';

/** The page has moved this far: its words are about to reach the clock. */
const MOVED = 6;
/** And here the photo of a scene has left the top. */
const PHOTO_GONE = 300;

interface ScreenProps {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  /** `main`: a tab of the bar, with the bell. `more`: behind the menu, with a way back. Without it: a page over the tabs. */
  tab?: 'main' | 'more';
  /** Uses the whole width of a tablet, for lists of cards. */
  wide?: boolean;
  /** The first page of a visitor has nothing to go back to. */
  noBack?: boolean;
  /** Stays at the bottom while the rest scrolls. */
  footer?: ReactNode;
  /** The address of a photo that fills the top of the screen from edge to edge, with the title on it. Null while there is none. */
  scene?: string | null;
  onRefresh?: () => Promise<unknown>;
  refreshing?: boolean;
  children: ReactNode;
}

const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

export function Screen({ title, subtitle, action, tab, wide = false, noBack = false, footer, scene, onRefresh, refreshing = false, children }: ScreenProps) {
  const insets = useSafeAreaInsets();
  const { rtl } = useLocale();
  const tr = useTr();
  const onPhoto = scene !== undefined;
  const { tight } = useRoom();
  // What is under the clock and the battery. Their strip hides the words that scroll there; only a photo at rest has none.
  const [under, setUnder] = useState<'top' | 'photo' | 'page'>(onPhoto ? 'top' : 'page');
  const width = { width: '100%' as const, maxWidth: wide ? 1040 : 720, alignSelf: 'center' as const };
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: colors.canvas }}>
      {onPhoto && under !== 'page' && <SceneLight />}
      {/* The photo melts into the plain page colour. */}
      {!onPhoto && <LinearGradient pointerEvents="none" colors={['rgba(247, 246, 242, 0)', 'rgba(143, 249, 209, 0.22)']} start={{ x: 0.7, y: 0.45 }} end={{ x: 0, y: 1 }} style={StyleSheet.absoluteFill} />}
      <ScrollView
        scrollEventThrottle={32}
        onScroll={onPhoto ? ({ nativeEvent: { contentOffset } }) => setUnder(contentOffset.y > PHOTO_GONE ? 'page' : contentOffset.y > MOVED ? 'photo' : 'top') : undefined}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, paddingTop: insets.top + 12, paddingBottom: tab ? insets.bottom + 120 : footer ? 16 : insets.bottom + 32 }}
        refreshControl={onRefresh && <RefreshControl refreshing={refreshing} progressViewOffset={insets.top} onRefresh={() => {
          feel('tap');
          void onRefresh();
        }} />}
      >
        {onPhoto && <ScenePhoto url={scene} />}
        <View style={[width, { gap: 16 }]}>
          <View style={styles.head}>
            {tab !== 'main' && !noBack && <IconButton icon={ArrowLeft} flip={rtl} label={tr('Back', 'رجوع')} onPress={goBack} />}
            <View style={{ flex: 1, justifyContent: 'center', minHeight: 44 }}>
              <Txt look="title" color={onPhoto ? colors.white : undefined}>{title}</Txt>
              {subtitle && <Txt look="small" color={onPhoto ? 'rgba(255, 255, 255, 0.88)' : colors.slate600}>{subtitle}</Txt>}
            </View>
            {!tight && action}
            {tab === 'main' && <AlertsButton />}
          </View>
          {/* Beside a long title, a button would break the title's words. */}
          {tight && action && <View style={styles.action}>{action}</View>}
          {children}
        </View>
      </ScrollView>
      {(!onPhoto || under !== 'top') && <View testID="clock-strip" pointerEvents="none" style={[styles.clock, { height: insets.top, backgroundColor: onPhoto && under === 'photo' ? SCENE_DARK : colors.canvas }]} />}
      {footer && <View style={[styles.footer, { paddingBottom: insets.bottom + 10 }]}><View style={width}>{footer}</View></View>}
    </KeyboardAvoidingView>
  );
}

/** Shows the outline of the page, an error with a retry button, or the data. */
export function QueryView<T>({ query, shape = 'list', children }: { query: UseQueryResult<T>; shape?: SkeletonShape; children: (data: T) => ReactNode }) {
  const { locale } = useLocale();
  const tr = useTr();
  if (query.data !== undefined) return <>{children(query.data)}</>;
  if (query.isError) {
    return (
      <View style={{ gap: 12 }}>
        <Notice tone="danger">{errorMessage(query.error, locale)}</Notice>
        <Button variant="glass" label={tr('Try again', 'حاول تاني')} onPress={() => void query.refetch()} />
      </View>
    );
  }
  return <Skeleton shape={shape} />;
}

export function LocaleButton() {
  const { locale, setLocale } = useLocale();
  return (
    <Button small variant="glass" label={locale === 'ar' ? 'English' : 'العربية'} onPress={() => setLocale(locale === 'ar' ? 'en' : 'ar')} />
  );
}

const styles = StyleSheet.create({
  clock: { position: 'absolute', top: 0, left: 0, right: 0 },
  action: { flexDirection: 'row' },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  footer: { borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.white, paddingHorizontal: 12, paddingTop: 10 },
});
