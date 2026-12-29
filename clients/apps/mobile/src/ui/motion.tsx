import { useState, type ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, { cubicBezier, useReducedMotion } from 'react-native-reanimated';
import { colors } from './theme';

/** The same feeling as the website (packages/ui, motion.css): quick, with a small spring at the end. */
const SPRING = cubicBezier(0.3, 1.9, 0.5, 1);
const OUT = cubicBezier(0.16, 1, 0.3, 1);

/** Shrinks under the finger and springs back. Put it inside a Pressable and give it the button's own look. */
export function Squeeze({ pressed, amount = 0.95, style, children }: { pressed: boolean; amount?: number; style?: ViewStyle | (ViewStyle | false | undefined)[]; children: ReactNode }) {
  const still = useReducedMotion();
  return (
    <Animated.View
      style={[
        style,
        !still && {
          transform: [{ scale: pressed ? amount : 1 }],
          transitionProperty: 'transform',
          transitionDuration: pressed ? 90 : 380,
          transitionTimingFunction: pressed ? 'ease-out' : SPRING,
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

/** Rises into place when it first shows. */
export function Rise({ style, children }: { style?: ViewStyle | (ViewStyle | undefined)[]; children: ReactNode }) {
  const still = useReducedMotion();
  return (
    <Animated.View
      style={[
        style,
        !still && {
          animationName: { from: { opacity: 0, transform: [{ translateY: 14 }] }, to: { opacity: 1, transform: [{ translateY: 0 }] } },
          animationDuration: 480,
          animationTimingFunction: OUT,
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

/** Jumps in. Give it a `key` that changes to play it again. */
export function Pop({ children }: { children: ReactNode }) {
  const still = useReducedMotion();
  return (
    <Animated.View
      style={
        !still && {
          animationName: { from: { transform: [{ scale: 0.55 }] }, to: { transform: [{ scale: 1 }] } },
          animationDuration: 420,
          animationTimingFunction: SPRING,
        }
      }
    >
      {children}
    </Animated.View>
  );
}

/** Rings like a bell, twice. */
export function Swing({ children }: { children: ReactNode }) {
  const still = useReducedMotion();
  return (
    <Animated.View
      style={
        !still && {
          transformOrigin: 'top',
          animationName: {
            '0%': { transform: [{ rotate: '0deg' }] },
            '18%': { transform: [{ rotate: '16deg' }] },
            '38%': { transform: [{ rotate: '-13deg' }] },
            '58%': { transform: [{ rotate: '8deg' }] },
            '78%': { transform: [{ rotate: '-4deg' }] },
            '100%': { transform: [{ rotate: '0deg' }] },
          },
          animationDuration: 900,
          animationDelay: 400,
          animationIterationCount: 2,
        }
      }
    >
      {children}
    </Animated.View>
  );
}

/** Raises the open section's icon into the ball of the bar, once the ball has come. */
export function Lift({ up, children }: { up: number; children: ReactNode }) {
  const still = useReducedMotion();
  return (
    <Animated.View
      style={{
        transform: [{ translateY: -up }],
        transitionProperty: 'transform',
        transitionDuration: still ? 0 : up > 0 ? 420 : 260,
        transitionDelay: still || up === 0 ? 0 : 200,
        transitionTimingFunction: up > 0 ? SPRING : OUT,
      }}
    >
      {children}
    </Animated.View>
  );
}

const BUBBLES = [
  { x: -14, y: -44, size: 11, tint: '#65FAC3' },
  { x: 10, y: -52, size: 8, tint: '#A798F8' },
  { x: 22, y: -36, size: 10, tint: '#1FA97B' },
  { x: -24, y: -32, size: 7, tint: '#6F5DE6' },
  { x: 2, y: -64, size: 9, tint: '#65FAC3' },
  { x: 16, y: -66, size: 6, tint: '#A798F8' },
  { x: -10, y: -60, size: 7, tint: '#1FA97B' },
] as const;

/** Seven small rings rise one after another and pop. They play when `round` changes, not at the start. */
export function Bubbles({ round }: { round: number }) {
  const still = useReducedMotion();
  const [first] = useState(round);
  const [moved, setMoved] = useState(false);
  if (!moved && round !== first) setMoved(true);
  if (still || !moved) return null;
  return (
    <View key={round} pointerEvents="none" style={styles.bubbles}>
      {BUBBLES.map(({ x, y, size, tint }, index) => (
        <Animated.View
          key={index}
          style={{
            position: 'absolute',
            width: size,
            height: size,
            borderRadius: size / 2,
            borderWidth: 1.5,
            borderColor: tint,
            backgroundColor: `${tint}40`,
            opacity: 0,
            animationName: {
              '0%': { opacity: 0, transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 0.3 }] },
              '35%': { opacity: 1, transform: [{ translateX: x * 0.35 }, { translateY: y * 0.45 }, { scale: 0.9 }] },
              '85%': { opacity: 1, transform: [{ translateX: x }, { translateY: y }, { scale: 1.1 }] },
              '100%': { opacity: 0, transform: [{ translateX: x }, { translateY: y - 3 }, { scale: 1.7 }] },
            },
            animationDuration: 680,
            animationDelay: 480 + index * 45,
            animationTimingFunction: 'ease-out',
          }}
        />
      ))}
    </View>
  );
}

/** Three elastic dots: something is on its way. With less motion they only fade. */
export function Dots({ tints }: { tints: readonly [string, string, string] }) {
  const still = useReducedMotion();
  return (
    <View accessible={false} style={styles.dots}>
      {tints.map((tint, index) => (
        <Animated.View
          key={index}
          style={[
            styles.dot,
            { backgroundColor: tint },
            {
              animationName: still
                ? { '0%': { opacity: 1 }, '50%': { opacity: 0.35 }, '100%': { opacity: 1 } }
                : { '0%': { transform: [{ translateY: 0 }] }, '25%': { transform: [{ translateY: -6 }] }, '45%': { transform: [{ translateY: 1 }] }, '60%': { transform: [{ translateY: 0 }] }, '100%': { transform: [{ translateY: 0 }] } },
              animationDuration: 1050,
              animationDelay: index * 130,
              animationIterationCount: 'infinite',
              animationTimingFunction: 'ease-in-out',
            },
          ]}
        />
      ))}
    </View>
  );
}

const SPARKS = Array.from({ length: 10 }, (_, index) => {
  const angle = (index / 10) * Math.PI * 2;
  return { x: Math.cos(angle) * 30, y: Math.sin(angle) * 30, tint: [colors.emeraldAccent, colors.badge, '#DDF078'][index % 3] };
});

/** A ring of dots in our colours. It plays each time `on` turns true, and not when it is already true at the start. */
export function Sparks({ on }: { on: boolean }) {
  const still = useReducedMotion();
  const [was, setWas] = useState(on);
  const [round, setRound] = useState(0);
  if (on !== was) {
    setWas(on);
    if (on) setRound(round + 1);
  }
  if (still || round === 0) return null;
  return (
    <View key={round} pointerEvents="none" style={styles.sparks}>
      {SPARKS.map(({ x, y, tint }, index) => (
        <Animated.View
          key={index}
          style={[
            styles.spark,
            {
              backgroundColor: tint,
              opacity: 0,
              animationName: {
                '0%': { opacity: 1, transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 0.4 }] },
                '60%': { opacity: 1, transform: [{ translateX: x }, { translateY: y }, { scale: 1 }] },
                '100%': { opacity: 0, transform: [{ translateX: x * 1.2 }, { translateY: y * 1.2 }, { scale: 0 }] },
              },
              animationDuration: 620,
              animationTimingFunction: OUT,
            },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  dots: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 17 },
  dot: { width: 6.5, height: 6.5, borderRadius: 4 },
  sparks: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  bubbles: { position: 'absolute', left: 0, right: 0, top: 6, alignItems: 'center' },
  spark: { position: 'absolute', width: 6, height: 6, borderRadius: 3 },
});
