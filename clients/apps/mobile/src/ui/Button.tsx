import { LinearGradient } from 'expo-linear-gradient';
import type { LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { feel } from './feel';
import { Dots, Pop, Squeeze, Swing } from './motion';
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
      style={small ? styles.placeSmall : styles.place}
      onPress={() => {
        if (variant !== 'glass') feel(variant === 'danger' ? 'careful' : 'tap');
        onPress();
      }}
    >
      {({ pressed }) => (
        <Squeeze pressed={pressed} style={[styles.button, small && styles.small, !fill && styles.glass, { opacity: busy ? 0.85 : disabled ? 0.5 : 1 }]}>
          {fill && <LinearGradient colors={fill} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />}
          <View style={styles.content}>
            {busy ? <Dots tints={[ink, ink, ink]} /> : Icon && <Icon size={17} color={ink} />}
            <Txt bold look={small ? 'small' : 'body'} color={ink} style={styles.label}>{label}</Txt>
          </View>
        </Squeeze>
      )}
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
      style={styles.placeRound}
      onPress={onPress}
    >
      {({ pressed }) => (
        <Squeeze pressed={pressed} amount={0.88} style={[styles.round, { opacity: disabled ? 0.5 : 1 }]}>
          {badge > 0 ? (
            <Swing key={badge}>
              <Icon size={20} color={color} />
            </Swing>
          ) : (
            <Icon size={20} color={color} style={flip ? { transform: [{ scaleX: -1 }] } : undefined} />
          )}
          {badge > 0 && (
            <View style={styles.badge}>
              <Pop key={badge}>
                <Txt look="small" bold color={colors.white} style={styles.badgeText}>{badge > 99 ? '99+' : badge}</Txt>
              </Pop>
            </View>
          )}
        </Squeeze>
      )}
    </Pressable>
  );
}

const HEIGHT = 48;
// 44 points is the smallest comfortable touch target.
const SMALL = 44;
/** Where a button stands. Something tall beside it never pulls it: it stays in the middle. In a row that is too short its words wrap. */
const place = { justifyContent: 'center', flexShrink: 1, maxWidth: '100%' } as const;

const styles = StyleSheet.create({
  place: { ...place, minHeight: HEIGHT },
  placeSmall: { ...place, minHeight: SMALL },
  placeRound: { justifyContent: 'center', flexShrink: 0 },
  button: { minHeight: HEIGHT, borderRadius: radius.button, overflow: 'hidden', justifyContent: 'center', paddingHorizontal: 18, paddingVertical: 6 },
  small: { minHeight: SMALL, paddingHorizontal: 15 },
  glass: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.rim },
  content: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  label: { flexShrink: 1, textAlign: 'center' },
  round: { width: SMALL, height: SMALL, borderRadius: SMALL / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  badge: { position: 'absolute', top: -3, end: -3, minWidth: 19, height: 19, borderRadius: 10, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.badge },
  badgeText: { fontSize: 11, lineHeight: 18, textAlign: 'center' },
});
