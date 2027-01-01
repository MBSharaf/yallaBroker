import { View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import { useLocale } from '../session/locale';
import { colors } from '../ui/theme';
import { Txt } from '../ui/Txt';
import { placeOf, spoken, textOf, type ChartItem } from './parts';

const HEIGHT = 10;
const ROUND = 4;

/** Values to compare, each with its name and its number over a bar. The largest one fills the line. */
export function BarRows({ title, items }: { title: string; items: ChartItem[] }) {
  const { locale, rtl } = useLocale();
  const largest = Math.max(1, ...items.map(({ value }) => value));
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={spoken(title, items, locale === 'ar' ? '، ' : ', ')} style={{ gap: 12 }}>
      {items.map((item) => (
        <View key={item.label} style={{ gap: 5 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 14 }}>
            <Txt look="small" color={colors.slate600} style={{ flexShrink: 1 }}>{item.label}</Txt>
            <Txt look="small" bold>{textOf(item)}</Txt>
          </View>
          <Svg width="100%" height={HEIGHT}>
            <Rect x={0} y={0} width="100%" height={HEIGHT} rx={ROUND} fill={colors.tile} />
            {item.value > 0 && <Rect {...placeOf(0, item.value / largest, rtl)} y={0} height={HEIGHT} rx={ROUND} fill={item.color} />}
          </Svg>
        </View>
      ))}
    </View>
  );
}
