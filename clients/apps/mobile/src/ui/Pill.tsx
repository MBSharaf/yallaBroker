import { View } from 'react-native';
import { colors } from './theme';
import { Txt } from './Txt';

const tones = {
  success: { background: colors.mintTint, ink: colors.emeraldDeep },
  gold: { background: colors.vipGoldBg, ink: colors.vipGoldInk },
  danger: { background: colors.dangerBg, ink: colors.danger },
  neutral: { background: 'rgba(15, 23, 42, 0.06)', ink: colors.slate600 },
} as const;

export function Pill({ tone = 'neutral', label }: { tone?: keyof typeof tones; label: string }) {
  const { background, ink } = tones[tone];
  return (
    <View style={{ alignSelf: 'flex-start', borderRadius: 99, paddingHorizontal: 10, paddingVertical: 3, backgroundColor: background }}>
      <Txt look="small" bold color={ink}>{label}</Txt>
    </View>
  );
}

export function Notice({ tone, children }: { tone: keyof typeof tones; children: string }) {
  const { background, ink } = tones[tone];
  return (
    <View accessibilityRole="alert" style={{ borderRadius: 14, padding: 14, backgroundColor: background }}>
      <Txt look="small" bold color={ink}>{children}</Txt>
    </View>
  );
}
