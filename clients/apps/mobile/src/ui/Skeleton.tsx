import type { ReactNode } from 'react';
import { StyleSheet, View, type DimensionValue } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { useTr } from '../session/locale';
import { colors, radius } from './theme';

/** `photo`: a page whose top is a photo, so its first lines are light on dark. */
export type SkeletonShape = 'list' | 'cards' | 'thread' | 'page' | 'photo';

function Bone({ width = '100%', height, round = 99, end = false, light = false }: { width?: DimensionValue; height: number; round?: number; end?: boolean; light?: boolean }) {
  return <View style={{ width, height, borderRadius: round, alignSelf: end ? 'flex-end' : 'flex-start', backgroundColor: light ? 'rgba(255, 255, 255, 0.26)' : 'rgba(17, 19, 24, 0.09)' }} />;
}

const Panel = ({ children }: { children: ReactNode }) => <View style={styles.panel}>{children}</View>;

function Row() {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <Bone width={42} height={42} />
      <View style={{ flex: 1, gap: 8 }}>
        <Bone width="45%" height={13} />
        <Bone width="82%" height={11} />
      </View>
    </View>
  );
}

function PhotoCard() {
  return (
    <Panel>
      <Bone height={168} round={16} />
      <Bone width="62%" height={16} />
      <Bone width="40%" height={12} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}><Bone height={44} /></View>
        <Bone width={96} height={44} />
      </View>
    </Panel>
  );
}

function Page({ onPhoto = false }: { onPhoto?: boolean }) {
  return (
    <>
      <View style={[{ gap: 12 }, onPhoto && { minHeight: 208 }]}>
        <Bone light={onPhoto} width="36%" height={13} />
        <Bone light={onPhoto} width="58%" height={54} round={16} />
      </View>
      <Panel>
        <View style={{ flexDirection: 'row', gap: 8 }}>{[0, 1, 2].map((box) => <View key={box} style={{ flex: 1 }}><Bone height={64} round={16} /></View>)}</View>
        <Bone height={48} />
      </Panel>
      <Panel><Row /><Row /><Row /></Panel>
    </>
  );
}

const SHAPES: Record<SkeletonShape, () => ReactNode> = {
  list: () => [0, 1, 2, 3].map((row) => <Panel key={row}><Row /></Panel>),
  cards: () => [0, 1].map((card) => <PhotoCard key={card} />),
  thread: () => (
    <>
      <Bone width="58%" height={48} round={18} />
      <Bone width="74%" height={76} round={18} end />
      <Bone width="44%" height={42} round={18} />
      <Bone width="66%" height={60} round={18} end />
    </>
  ),
  page: () => <Page />,
  photo: () => <Page onPhoto />,
};

/** The outline of what is coming, breathing slowly, so nothing jumps when it arrives. */
export function Skeleton({ shape }: { shape: SkeletonShape }) {
  const tr = useTr();
  const still = useReducedMotion();
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={tr('Loading', 'جارٍ التحميل')}>
      <Animated.View
        style={[
          { gap: 16 },
          !still && {
            animationName: { '0%': { opacity: 1 }, '50%': { opacity: 0.5 }, '100%': { opacity: 1 } },
            animationDuration: 1500,
            animationIterationCount: 'infinite',
            animationTimingFunction: 'ease-in-out',
          },
        ]}
      >
        {SHAPES[shape]()}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: 12, padding: 16, borderRadius: radius.card, backgroundColor: colors.white },
});
