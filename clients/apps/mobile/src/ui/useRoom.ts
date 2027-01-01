import { useWindowDimensions } from 'react-native';

/** A very large system font would break the bars and the buttons, so our text stops growing here. */
export const MAX_TEXT_SCALE = 1.4;
/** Below this width, measured in letters of the normal size, two things side by side break words in the middle. */
const TIGHT = 340;

/** How much the letters grow on this phone, and whether little fits beside them. */
export function useRoom() {
  const { width, fontScale } = useWindowDimensions();
  const scale = Math.min(MAX_TEXT_SCALE, Math.max(1, fontScale));
  return { scale, tight: width / scale < TIGHT };
}
