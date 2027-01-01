import type { ReactNode } from 'react';
import { View } from 'react-native';
import { colors } from './theme';
import { Txt } from './Txt';
import { useRoom } from './useRoom';

const TILE = 128;

/** Small grey tiles with a value and its name, two or more in a row. */
export function Facts({ items, onHero = false }: { items: { label: string; value: string | number }[]; onHero?: boolean }) {
  const { scale } = useRoom();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {items.map(({ label, value }) => (
        <View key={label} style={{ flexGrow: 1, flexBasis: TILE * scale, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: onHero ? 'rgba(255, 255, 255, 0.62)' : colors.tile }}>
          <Txt bold>{value}</Txt>
          <Txt look="small" color={colors.slate600}>{label}</Txt>
        </View>
      ))}
    </View>
  );
}

/** A name on one side and its value on the other, or below it when both do not fit. */
export function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', columnGap: 14 }}>
      <Txt look="small" color={colors.slate600} style={{ flexShrink: 1 }}>{label}</Txt>
      {typeof children === 'string' || typeof children === 'number' ? <Txt look="small" bold style={{ flexShrink: 1 }}>{children}</Txt> : children}
    </View>
  );
}

export function Meter({ percent }: { percent: number }) {
  const done = Math.max(0, Math.min(100, percent));
  return (
    <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(done) }} style={{ height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: 'rgba(17, 19, 24, 0.08)' }}>
      <View style={{ width: `${done}%`, height: 8, borderRadius: 4, backgroundColor: colors.green }} />
    </View>
  );
}
