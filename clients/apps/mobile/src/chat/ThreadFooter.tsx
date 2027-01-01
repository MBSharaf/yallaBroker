import { useEffect, useState, type ReactNode } from 'react';
import { Keyboard, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Notice } from '../ui/Pill';
import { colors } from '../ui/theme';

/** The keyboard covers the system's own bar, so the room for that bar is needed only without it. */
function useKeyboardOpen() {
  const [open, setOpen] = useState(() => Keyboard.isVisible());
  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', () => setOpen(true));
    const hidden = Keyboard.addListener('keyboardDidHide', () => setOpen(false));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);
  return open;
}

/** The fixed bottom of a chat, under the messages and never over them. */
export function ThreadFooter({ error, children }: { error?: string; children: ReactNode }) {
  const { bottom } = useSafeAreaInsets();
  const open = useKeyboardOpen();
  return (
    <View testID="thread-footer" style={[styles.footer, { paddingBottom: (open ? 0 : bottom) + 8 }]}>
      <View style={styles.inside}>
        {error && <Notice tone="danger">{error}</Notice>}
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  footer: { borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.white, paddingHorizontal: 12, paddingTop: 8 },
  inside: { width: '100%', maxWidth: 720, alignSelf: 'center', gap: 8 },
});
