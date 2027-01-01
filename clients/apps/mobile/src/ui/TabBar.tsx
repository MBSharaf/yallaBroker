import { NOTCH, notchMove, notchPath } from '@yallabroker/core';
import type { Tabs } from 'expo-router';
import { useEffect, useState, type ComponentProps } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';
import { feel } from './feel';
import { Bubbles, Lift, Pop } from './motion';
import { useLocale } from '../session/locale';
import { colors } from './theme';
import { Txt } from './Txt';

type BottomTabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

const SIDE = 14;
/** How far the open section's icon rises to the middle of the ball. */
const RISE = 21;
/** The badge has room for two digits. */
const MOST = 99;
const AnimatedPath = Animated.createAnimatedComponent(Path);

/** The floating bar of the website on a phone: a ball holds the open section, and the bar makes room for it. */
export function TabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const { rtl } = useLocale();
  const [width, setWidth] = useState(0);
  const open = state.routes[state.index]?.key;
  const shown = state.routes.filter(({ key }) => descriptors[key]?.options.tabBarIcon !== undefined);
  // A page behind the menu lights the menu.
  const active = shown.some(({ key }) => key === open) ? open : shown.find(({ name }) => name === 'menu')?.key;
  const place = shown.findIndex(({ key }) => key === active);
  const each = (width - SIDE * 2) / Math.max(1, shown.length);
  return (
    <View pointerEvents="box-none" style={[styles.place, { bottom: Math.max(insets.bottom, 10) }]}>
      <View accessibilityRole="tablist" style={styles.bar} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
        {width > 0 && place >= 0 && <Shape width={width} to={SIDE + each * ((rtl ? shown.length - 1 - place : place) + 0.5)} />}
        {shown.map(({ key, name }) => {
          const { title = name, tabBarIcon, tabBarBadge, tabBarAccessibilityLabel = title } = descriptors[key]?.options ?? {};
          const isActive = key === active;
          return (
            <Pressable
              key={key}
              accessibilityRole="tab"
              accessibilityLabel={tabBarAccessibilityLabel}
              accessibilityState={{ selected: isActive }}
              aria-selected={isActive}
              onPress={() => {
                if (key !== open) feel('pick');
                const event = emitter.emit({ type: 'tabPress', target: key, canPreventDefault: true });
                if (key !== open && !event.defaultPrevented) navigateToTab(key);
              }}
              style={({ pressed }) => [styles.tab, { opacity: pressed ? 0.7 : 1 }]}
            >
              <Lift up={isActive ? RISE : 0}>
                {tabBarIcon?.({ focused: isActive, color: isActive ? '#002C14' : '#474B53', size: 21 })}
                {tabBarBadge !== undefined && <TabBadge value={Number(tabBarBadge)} />}
              </Lift>
              <Txt look="small" bold={isActive} color={isActive ? colors.slate900 : '#474B53'} numberOfLines={1} maxFontSizeMultiplier={1.15} style={styles.label}>{title}</Txt>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** How many wait in a section. It sits on the icon, and rises with it into the ball. */
function TabBadge({ value }: { value: number }) {
  return (
    <View style={styles.badge}>
      <Pop key={value}>
        <Txt look="small" bold color={colors.white} maxFontSizeMultiplier={1.1} style={styles.badgeText}>{value > MOST ? `${MOST}+` : value}</Txt>
      </Pop>
    </View>
  );
}

/** The drawn bar and its ball. `to` is the middle of the open section, from the left in both languages. */
function Shape({ width, to }: { width: number; to: number }) {
  const still = useReducedMotion();
  const from = useSharedValue(to);
  const goal = useSharedValue(to);
  const share = useSharedValue(1);

  useEffect(() => {
    if (goal.get() === to) return;
    from.set(still ? to : notchMove(from.get(), goal.get(), share.get()).x);
    goal.set(to);
    share.set(0);
    share.set(still ? 1 : withTiming(1, { duration: NOTCH.duration, easing: Easing.linear }));
  }, [to, still, from, goal, share]);

  const outline = useAnimatedProps(() => {
    const { x, open } = notchMove(from.get(), goal.get(), share.get());
    return { d: notchPath(width, x, open) };
  });
  const ball = useAnimatedStyle(() => {
    const { x, lift, stretch } = notchMove(from.get(), goal.get(), share.get());
    return { transform: [{ translateX: x - NOTCH.ball / 2 }, { translateY: -lift }, { scaleX: stretch }, { scaleY: 2 - stretch }] };
  });

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={styles.shade} />
      <Svg width={width} height={NOTCH.height}>
        <AnimatedPath animatedProps={outline} fill="#EBEBE8" stroke={colors.white} strokeWidth={1} />
      </Svg>
      <Animated.View style={[styles.ball, ball]}>
        <Svg width={NOTCH.ball} height={NOTCH.ball}>
          <Defs>
            <RadialGradient id="ball" cx="32%" cy="26%" r="80%">
              <Stop offset="0" stopColor="#F1FFF9" />
              <Stop offset="0.45" stopColor="#A9F9DC" />
              <Stop offset="1" stopColor="#65FAC3" />
            </RadialGradient>
          </Defs>
          <Circle cx={NOTCH.ball / 2} cy={NOTCH.ball / 2} r={NOTCH.ball / 2} fill="url(#ball)" />
        </Svg>
        <Bubbles round={to} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  place: { position: 'absolute', left: 12, right: 12, alignItems: 'center' },
  bar: { width: '100%', maxWidth: 560, height: NOTCH.height, flexDirection: 'row', paddingHorizontal: SIDE },
  shade: { position: 'absolute', left: 0, right: 0, top: 26, bottom: 0, borderRadius: NOTCH.corner, boxShadow: '0 18px 34px -14px rgba(17, 19, 24, 0.5)' },
  ball: { position: 'absolute', left: 0, top: -21, width: NOTCH.ball, height: NOTCH.ball, borderRadius: NOTCH.ball / 2, boxShadow: '0 10px 18px -8px rgba(31, 169, 123, 0.75)' },
  tab: { flex: 1, alignItems: 'center', paddingTop: 12, gap: 3 },
  badge: { position: 'absolute', top: -8, start: 12, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: colors.white, backgroundColor: colors.badge },
  badgeText: { fontSize: 11, lineHeight: 17, textAlign: 'center' },
  label: { fontSize: 12, lineHeight: 18, textAlign: 'center' },
});
