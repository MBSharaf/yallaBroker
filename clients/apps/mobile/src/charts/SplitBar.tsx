import { View } from 'react-native';
import Svg, { Line, Rect } from 'react-native-svg';
import { useLocale } from '../session/locale';
import { colors } from '../ui/theme';
import { Txt } from '../ui/Txt';
import { piecesOf, spoken, textOf, type ChartItem } from './parts';

const HEIGHT = 16;
const GAP = 2;
const DOT = 10;

/** One whole and its parts, as one bar with the name and the number of each part below it. */
export function SplitBar({ title, items }: { title: string; items: ChartItem[] }) {
  const { locale, rtl } = useLocale();
  const pieces = piecesOf(items, rtl);
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={spoken(title, items, locale === 'ar' ? '، ' : ', ')} style={{ gap: 12 }}>
      <View style={{ height: HEIGHT, borderRadius: HEIGHT / 2, overflow: 'hidden', backgroundColor: colors.tile }}>
        <Svg width="100%" height={HEIGHT}>
          {pieces.map(({ label, x, width, color }) => <Rect key={label} x={x} y={0} width={width} height={HEIGHT} fill={color} />)}
          {pieces.map(({ label, edge, first }) => !first && <Line key={label} x1={edge} x2={edge} y1={0} y2={HEIGHT} stroke={colors.white} strokeWidth={GAP} />)}
        </Svg>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 18, rowGap: 6 }}>
        {items.map((item) => (
          <View key={item.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
            <View style={{ width: DOT, height: DOT, borderRadius: DOT / 2, backgroundColor: item.color }} />
            <Txt look="small" color={colors.slate600}>{item.label}</Txt>
            <Txt look="small" bold>{textOf(item)}</Txt>
          </View>
        ))}
      </View>
    </View>
  );
}
