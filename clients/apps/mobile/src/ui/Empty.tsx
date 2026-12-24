import type { LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { Card } from './Card';
import { colors } from './theme';
import { Txt } from './Txt';

/** Nothing to show yet: says why, and what to do. */
export function Empty({ icon: Icon, title, text, children }: { icon: LucideIcon; title: string; text?: string; children?: ReactNode }) {
  return (
    <Card style={{ alignItems: 'center', paddingVertical: 28 }}>
      <View style={{ width: 54, height: 54, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.vipGoldBg }}>
        <Icon size={25} color={colors.vipGoldInk} />
      </View>
      <Txt look="heading" style={{ textAlign: 'center' }}>{title}</Txt>
      {text && <Txt look="small" color={colors.slate600} style={{ textAlign: 'center' }}>{text}</Txt>}
      {children}
    </Card>
  );
}
