import { LinearGradient } from 'expo-linear-gradient';
import type { LucideIcon } from 'lucide-react-native';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { colors, gradients, radius } from './theme';
import { Txt } from './Txt';

const looks = {
  primary: { ink: colors.white, fill: gradients.ink },
  /** The main action on a grey panel. */
  mint: { ink: '#002C14', fill: gradients.mint },
  /** The one action that brings business: a new client or a deal. */
  warm: { ink: '#14180F', fill: gradients.warm },
  glass: { ink: colors.slate900, fill: undefined },
  danger: { ink: colors.danger, fill: undefined },
} as const;

interface ButtonProps {
  label: string;
  /** Replaces the label for screen readers when the same label repeats in a list. */
  accessibilityLabel?: string;
  onPress: () => void;
  variant?: keyof typeof looks;
  small?: boolean;
  icon?: LucideIcon;
  busy?: boolean;
  disabled?: boolean;
  /** The one that is picked, among a few. */
  selected?: boolean;
}

export function Button({ label, accessibilityLabel, onPress, variant = 'primary', small = false, icon: Icon, busy = false, disabled = false, selected }: ButtonProps) {
  const blocked = busy || disabled;
  const { ink, fill } = looks[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: blocked, busy, selected }}
      aria-selected={selected}
      disabled={blocked}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        small && styles.small,
        !fill && styles.glass,
        { opacity: blocked ? 0.5 : pressed ? 0.8 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] },
      ]}
    >
      {fill && <LinearGradient colors={fill} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />}
      <View style={styles.content}>
        {busy ? <ActivityIndicator size="small" color={ink} /> : Icon && <Icon size={17} color={ink} />}
        <Txt bold look={small ? 'small' : 'body'} color={ink} style={styles.label}>{label}</Txt>
      </View>
    </Pressable>
  );
}

/** A round button with an icon only. The label is for screen readers. */
export function IconButton({ icon: Icon, label, onPress, badge = 0, flip = false, color = colors.slate900, disabled = false }: {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
  badge?: number;
  /** For arrows, which point the other way in Arabic. */
  flip?: boolean;
  color?: string;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={badge > 0 ? `${label}: ${badge}` : label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.round, { opacity: disabled ? 0.5 : pressed ? 0.7 : 1 }]}
    >
      <Icon size={20} color={color} style={flip ? { transform: [{ scaleX: -1 }] } : undefined} />
      {badge > 0 && (
        <View style={styles.badge}>
          <Txt look="small" bold color={colors.white} style={styles.badgeText}>{badge > 99 ? '99+' : badge}</Txt>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: 48, borderRadius: radius.button, overflow: 'hidden', justifyContent: 'center', paddingHorizontal: 18, paddingVertical: 6 },
  // 44 points is the smallest comfortable touch target.
  small: { minHeight: 44, paddingHorizontal: 15 },
  glass: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.rim },
  content: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  label: { flexShrink: 1, textAlign: 'center' },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  badge: { position: 'absolute', top: -3, end: -3, minWidth: 19, height: 19, borderRadius: 10, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.badge },
  badgeText: { fontSize: 11, lineHeight: 18, textAlign: 'center' },
});
