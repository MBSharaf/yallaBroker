import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { colors, emeraldGradient, radius } from './theme';

interface CardProps {
  /** The glossy emerald surface, for one headline card on a screen. */
  hero?: boolean;
  style?: ViewStyle;
  children: ReactNode;
}

export function Card({ hero = false, style, children }: CardProps) {
  if (hero) {
    return (
      <LinearGradient colors={emeraldGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.card, styles.hero, style]}>
        {children}
      </LinearGradient>
    );
  }
  return (
    <View style={styles.shadow}>
      <BlurView intensity={40} tint="light" style={[styles.card, styles.glass, style]}>
        {children}
      </BlurView>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.card, borderWidth: 1, padding: 20, gap: 12, overflow: 'hidden' },
  glass: { backgroundColor: colors.glassBg, borderColor: colors.glassBorder },
  hero: { borderColor: 'rgba(255, 255, 255, 0.18)', boxShadow: '0 18px 38px -10px rgba(15, 81, 50, 0.32)' },
  shadow: { borderRadius: radius.card, boxShadow: '0 12px 32px -8px rgba(15, 23, 42, 0.08)' },
});
