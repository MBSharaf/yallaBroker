import X from 'lucide-react-native/icons/x';
import { useState } from 'react';
import { ActivityIndicator, Image, Modal, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { directionOf, useLocale, useTr } from '../session/locale';
import { IconButton } from '../ui/Button';
import { colors } from '../ui/theme';

const EDGE = 12;

interface PhotoViewerProps {
  /** A full address. */
  uri: string;
  label: string;
  onClose: () => void;
  onError: () => void;
}

/** One photo over the whole screen, inside the app. */
export function PhotoViewer({ uri, label, onClose, onError }: PhotoViewerProps) {
  const { rtl } = useLocale();
  const tr = useTr();
  const insets = useSafeAreaInsets();
  const [isLoading, setLoading] = useState(true);
  return (
    <Modal animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      {/* A modal is outside the app's own view, so it needs the direction again. */}
      <View {...directionOf(rtl)} accessibilityViewIsModal style={[styles.screen, { direction: rtl ? 'rtl' : 'ltr', paddingTop: insets.top + EDGE, paddingBottom: insets.bottom + EDGE }]}>
        <View style={styles.bar}>
          <IconButton icon={X} label={tr('Close', 'إغلاق')} onPress={onClose} />
        </View>
        <Image source={{ uri }} accessibilityLabel={label} resizeMode="contain" onLoadEnd={() => setLoading(false)} onError={onError} style={styles.photo} />
        {isLoading && <ActivityIndicator pointerEvents="none" size="large" color={colors.white} style={StyleSheet.absoluteFill} />}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, gap: EDGE, backgroundColor: colors.slate900 },
  bar: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: EDGE },
  photo: { flex: 1 },
});
