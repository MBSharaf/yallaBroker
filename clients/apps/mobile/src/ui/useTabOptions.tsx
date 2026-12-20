import { BlurView } from 'expo-blur';
import { StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocale } from '../session/locale';
import { colors, radius } from './theme';

/** The frosted tab bar, shared by every set of tabs. */
export function useTabOptions() {
  const { locale } = useLocale();
  const { bottom } = useSafeAreaInsets();
  return {
    headerShown: false,
    tabBarActiveTintColor: colors.emeraldDeep,
    tabBarInactiveTintColor: colors.slate600,
    // Arabic letters need a taller line than the default, or they are cut off.
    tabBarLabelStyle: {
      fontSize: 12,
      lineHeight: 20,
      fontFamily: locale === 'ar' ? 'IBMPlexSansArabic_500Medium' : 'PlusJakartaSans_500Medium',
    },
    tabBarStyle: {
      position: 'absolute' as const,
      height: 64 + bottom,
      paddingTop: 6,
      backgroundColor: 'transparent',
      borderTopWidth: 0,
      elevation: 0,
    },
    tabBarBackground: () => <BlurView intensity={60} tint="light" style={styles.glass} />,
  };
}

const styles = StyleSheet.create({
  glass: {
    ...StyleSheet.absoluteFill,
    overflow: 'hidden',
    borderTopLeftRadius: radius.card,
    borderTopRightRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.glassBorder,
    backgroundColor: 'rgba(255, 255, 255, 0.86)',
  },
});
