import X from 'lucide-react-native/icons/x';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { directionOf, useLocale, useTr } from '../session/locale';
import { IconButton } from './Button';
import { colors } from './theme';
import { Txt } from './Txt';

interface SheetProps {
  title: string;
  text?: string;
  onClose: () => void;
  children: ReactNode;
}

/** A panel that comes up from the bottom, over the screen. */
export function Sheet({ title, text, onClose, children }: SheetProps) {
  const { rtl } = useLocale();
  const tr = useTr();
  const { bottom, top } = useSafeAreaInsets();
  const close = tr('Close', 'إغلاق');
  return (
    <Modal transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      {/* A modal is outside the app's own view, so it needs the direction again. */}
      <KeyboardAvoidingView {...directionOf(rtl)} behavior="padding" style={[styles.back, { direction: rtl ? 'rtl' : 'ltr', paddingTop: top + 24 }]}>
        <Pressable accessibilityLabel={close} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" onPress={onClose} style={StyleSheet.absoluteFill} />
        <View accessibilityViewIsModal style={styles.sheet}>
          <View style={styles.head}>
            <View style={{ flex: 1 }}>
              <Txt look="heading">{title}</Txt>
              {text && <Txt look="small" color={colors.slate600}>{text}</Txt>}
            </View>
            <IconButton icon={X} label={close} onPress={onClose} />
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12, padding: 18, paddingTop: 4, paddingBottom: bottom + 20 }}>{children}</ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  back: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', backgroundColor: 'rgba(17, 19, 24, 0.5)' },
  sheet: { width: '100%', maxWidth: 600, maxHeight: '100%', flexShrink: 1, borderTopLeftRadius: 26, borderTopRightRadius: 26, backgroundColor: colors.canvas },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: 18, paddingBottom: 10 },
});
