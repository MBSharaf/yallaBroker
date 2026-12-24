import CircleCheck from 'lucide-react-native/icons/circle-check';
import Info from 'lucide-react-native/icons/info';
import TriangleAlert from 'lucide-react-native/icons/triangle-alert';
import { View } from 'react-native';
import { colors } from './theme';
import { Txt } from './Txt';

const tones = {
  success: { background: colors.mint, ink: colors.mintInk, icon: CircleCheck },
  gold: { background: colors.vipGoldBg, ink: colors.vipGoldInk, icon: Info },
  lime: { background: colors.lime, ink: colors.limeInk, icon: Info },
  danger: { background: colors.dangerBg, ink: colors.danger, icon: TriangleAlert },
  neutral: { background: colors.tile, ink: colors.slate600, icon: Info },
} as const;

export type Tone = keyof typeof tones;

export function Pill({ tone = 'neutral', label }: { tone?: Tone; label: string }) {
  if (!label) return null;
  const { background, ink } = tones[tone];
  return (
    <View style={{ alignSelf: 'flex-start', maxWidth: '100%', borderRadius: 99, paddingHorizontal: 11, paddingVertical: 2, backgroundColor: background }}>
      <Txt look="small" bold color={ink}>{label}</Txt>
    </View>
  );
}

export function Notice({ tone, children }: { tone: Tone; children: string }) {
  const { background, ink, icon: Icon } = tones[tone];
  return (
    <View accessibilityRole="alert" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 11, backgroundColor: background }}>
      <Icon size={18} color={ink} />
      <Txt look="small" bold color={ink} style={{ flex: 1 }}>{children}</Txt>
    </View>
  );
}
