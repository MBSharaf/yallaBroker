import { StyleSheet, useWindowDimensions } from 'react-native';

const WIDEST = 260;
/** The padding of the screen on both sides, with a little to spare. */
const SCREEN_EDGES = 40;
/** The widest part of the screen that a bubble takes, and its own padding on both sides. */
const BUBBLE_SHARE = 0.88;
const BUBBLE_EDGES = 28;

/** How wide a file or a unit is inside a bubble. In points, because a bubble has no width before its content has one. */
export function useTileWidth() {
  const { width } = useWindowDimensions();
  return Math.min(WIDEST, Math.floor((width - SCREEN_EDGES) * BUBBLE_SHARE - BUBBLE_EDGES));
}

/** The light box around a file or a unit. It is readable on all the colours of a bubble. */
export const tileStyles = StyleSheet.create({
  tile: { borderRadius: 14, padding: 8, marginVertical: 3, backgroundColor: 'rgba(255, 255, 255, 0.9)' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  pressed: { opacity: 0.75 },
});
