import { LinearGradient } from 'expo-linear-gradient';
import type { LucideIcon } from 'lucide-react-native';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { colors, emeraldGradient, radius } from './theme';
import { Txt } from './Txt';

interface ButtonProps {
  label: string;
  /** Replaces the label for screen readers when the same label repeats in a list. */
  accessibilityLabel?: string;
  onPress: () => void;
  variant?: 'primary' | 'glass' | 'danger';
  small?: boolean;
  icon?: LucideIcon;
  busy?: boolean;
  disabled?: boolean;
}

export function Button({ label, accessibilityLabel, onPress, variant = 'primary', small = false, icon: Icon, busy = false, disabled = false }: ButtonProps) {
  const blocked = busy || disabled;
  const color = variant === 'primary' ? colors.white : variant === 'danger' ? colors.danger : colors.slate900;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: blocked, busy }}
      disabled={blocked}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        small && styles.small,
        variant !== 'primary' && styles.glass,
        { opacity: blocked ? 0.5 : pressed ? 0.85 : 1 },
      ]}
    >
      {variant === 'primary' && <LinearGradient colors={emeraldGradient} style={StyleSheet.absoluteFill} />}
      <View style={styles.content}>
        {busy ? <ActivityIndicator color={color} /> : Icon && <Icon size={18} color={color} />}
        <Txt bold look={small ? 'small' : 'body'} color={color}>{label}</Txt>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: 50, borderRadius: radius.button, overflow: 'hidden', justifyContent: 'center', paddingHorizontal: 18 },
  // 44 points is the smallest comfortable touch target.
  small: { minHeight: 44, paddingHorizontal: 14 },
  glass: { backgroundColor: colors.white, borderWidth: 1, borderColor: 'rgba(15, 23, 42, 0.14)' },
  content: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
});
