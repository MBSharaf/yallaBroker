import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { colors, gradients, radius, shadow } from './theme';

interface CardProps {
  /** The grey panel with mint and lavender corners, for one headline card on a screen. */
  hero?: boolean;
  style?: ViewStyle;
  children: ReactNode;
}

export function Card({ hero = false, style, children }: CardProps) {
  if (hero) {
    return (
      <LinearGradient colors={gradients.deep} locations={[0, 0.4, 0.65, 1]} start={{ x: 1, y: 0 }} end={{ x: 0, y: 1 }} style={[styles.card, styles.hero, style]}>
        {children}
      </LinearGradient>
    );
  }
  return <View style={[styles.card, styles.plain, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.card, padding: 16, gap: 10, boxShadow: shadow },
  plain: { backgroundColor: colors.white },
  hero: { borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.95)' },
});
