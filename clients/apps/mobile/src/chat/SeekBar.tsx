import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useLocale, useTr } from '../session/locale';
import { colors } from '../ui/theme';

/** How far one step of a screen reader goes. */
const STEP_SECONDS = 5;

interface SeekBarProps {
  position: number;
  total: number;
  /** The same as words, for screen readers. */
  text: string;
  /** Not there when the file cannot be played from its middle. */
  onSeek?: (seconds: number) => void;
}

/** How much of a voice note is played. A press goes to that place. It starts at the right in Arabic. */
export function SeekBar({ position, total, text, onSeek }: SeekBarProps) {
  const { rtl } = useLocale();
  const tr = useTr();
  const [width, setWidth] = useState(0);
  const share = total > 0 ? Math.min(1, position / total) : 0;
  return (
    <Pressable
      accessibilityRole={onSeek ? 'adjustable' : 'progressbar'}
      accessibilityLabel={tr('Progress of the voice message', 'مكانك في الرسالة الصوتية')}
      accessibilityValue={{ min: 0, max: Math.round(total), now: Math.round(position), text }}
      accessibilityActions={onSeek && [{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={({ nativeEvent }) => onSeek?.(position + (nativeEvent.actionName === 'increment' ? STEP_SECONDS : -STEP_SECONDS))}
      disabled={!onSeek}
      onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
      onPress={({ nativeEvent }) => {
        if (width === 0) return;
        const place = nativeEvent.locationX / width;
        onSeek?.((rtl ? 1 - place : place) * total);
      }}
      style={styles.touch}
    >
      {/* A press on a child would be measured from that child. */}
      <View pointerEvents="none" style={styles.track}>
        <View style={[styles.fill, { width: `${share * 100}%` }]} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  touch: { height: 28, justifyContent: 'center' },
  track: { height: 5, borderRadius: 3, overflow: 'hidden', flexDirection: 'row', backgroundColor: colors.rim },
  fill: { height: 5, borderRadius: 3, backgroundColor: colors.green },
});
