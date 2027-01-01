import { chatCopy } from '@yallabroker/core/copy';
import { Pressable, StyleSheet } from 'react-native';
import { useLocale } from '../session/locale';
import { colors } from '../ui/theme';
import { Txt } from '../ui/Txt';

/** A small "try again" for a bubble. `ui/Button` grows to fill its place, and a bubble must not. */
export function RetryButton({ onPress }: { onPress: () => void }) {
  const { locale } = useLocale();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
      <Txt look="small" bold>{chatCopy(locale).actions.retry}</Txt>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // 44 points is the smallest comfortable touch target.
  button: { alignSelf: 'flex-start', height: 44, justifyContent: 'center', borderRadius: 22, paddingHorizontal: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.rim },
  pressed: { opacity: 0.7 },
});
