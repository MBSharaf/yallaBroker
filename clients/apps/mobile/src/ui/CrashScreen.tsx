import { getLocales } from 'expo-localization';
import type { ErrorBoundaryProps } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { colors } from './theme';

/** Shown instead of a white screen when a screen fails. It stands outside the app's language and fonts, which may be what failed. */
export function CrashScreen({ retry }: ErrorBoundaryProps) {
  const isArabic = getLocales()[0]?.languageCode === 'ar';
  const text = { fontSize: 16, lineHeight: 26, textAlign: 'center' as const, color: colors.slate900 };
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 28, backgroundColor: colors.canvas }}>
      <Text accessibilityRole="header" style={[text, { fontSize: 20, lineHeight: 30, fontWeight: '700' }]}>{isArabic ? 'حصلت مشكلة' : 'Something went wrong'}</Text>
      <Text style={text}>{isArabic ? 'بياناتك محفوظة. جرّب تفتح الصفحة تاني.' : 'Your data is safe. Try to open the page again.'}</Text>
      <Pressable accessibilityRole="button" onPress={() => void retry()} style={{ minHeight: 48, justifyContent: 'center', borderRadius: 24, paddingHorizontal: 28, backgroundColor: colors.emeraldDeep }}>
        <Text style={[text, { color: colors.white, fontWeight: '700' }]}>{isArabic ? 'جرّب تاني' : 'Try again'}</Text>
      </Pressable>
    </View>
  );
}
