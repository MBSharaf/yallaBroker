import X from 'lucide-react-native/icons/x';
import { useEffect, useEffectEvent, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, PanResponder, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { directionOf, useLocale, useTr } from '../session/locale';
import { IconButton } from './Button';
import { feel } from './feel';
import { colors } from './theme';
import { Txt } from './Txt';

interface SheetProps {
  title: string;
  text?: string;
  onClose: () => void;
  children: ReactNode;
}

/** Quick, and past its place by a hair. */
const SPRING = { damping: 26, stiffness: 260, mass: 0.9 };
const LEAVE = 210;
/** Pulled this far, or thrown this fast, the sheet goes. Otherwise it springs back. */
const FAR = 110;
const FAST = 0.75;

/** A panel that comes up from the bottom, over the screen. The finger can pull it down by its head. */
export function Sheet({ title, text, onClose, children }: SheetProps) {
  const { rtl } = useLocale();
  const tr = useTr();
  const { bottom, top } = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const still = useReducedMotion();
  const y = useSharedValue(still ? 0 : height);
  const [leaving, setLeaving] = useState(false);
  const close = tr('Close', 'إغلاق');
  const leave = () => (still ? onClose() : setLeaving(true));

  useEffect(() => {
    if (!still) y.set(withSpring(0, SPRING));
  }, [still, y]);

  const gone = useEffectEvent(() => {
    setLeaving(false);
    onClose();
    // For a screen that keeps the sheet open.
    y.set(withSpring(0, SPRING));
  });
  useEffect(() => {
    if (!leaving) return;
    y.set(withTiming(height, { duration: LEAVE }));
    const timer = setTimeout(() => gone(), LEAVE);
    return () => clearTimeout(timer);
  }, [leaving, height, y]);

  const [pan] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponder: (_event, { dx, dy }) => dy > 4 && dy > Math.abs(dx),
      // Pulled up, it gives a little and no more.
      onPanResponderMove: (_event, { dy }) => y.set(dy > 0 ? dy : dy / 9),
      onPanResponderRelease: (_event, { dy, vy }) => {
        if (dy > FAR || vy > FAST) {
          feel('pick');
          setLeaving(true);
        } else y.set(withSpring(0, { ...SPRING, velocity: vy * 1000 }));
      },
      onPanResponderTerminate: () => y.set(withSpring(0, SPRING)),
    }),
  );

  const place = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));
  const shade = useAnimatedStyle(() => ({ opacity: 1 - Math.min(1, Math.max(0, y.get() / height)) }));
  return (
    <Modal transparent animationType="none" onRequestClose={leave} statusBarTranslucent navigationBarTranslucent>
      <Animated.View style={[StyleSheet.absoluteFill, styles.shade, shade]} />
      {/* A modal is outside the app's own view, so it needs the direction again. */}
      <KeyboardAvoidingView {...directionOf(rtl)} behavior="padding" style={[styles.back, { direction: rtl ? 'rtl' : 'ltr', paddingTop: top + 24 }]}>
        <Pressable accessibilityLabel={close} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" onPress={leave} style={StyleSheet.absoluteFill} />
        <Animated.View accessibilityViewIsModal style={[styles.sheet, place]}>
          <View {...pan.panHandlers}>
            <View style={styles.grip} />
            <View style={styles.head}>
              <View style={{ flex: 1 }}>
                <Txt look="heading">{title}</Txt>
                {text && <Txt look="small" color={colors.slate600}>{text}</Txt>}
              </View>
              <IconButton icon={X} label={close} onPress={leave} />
            </View>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12, padding: 18, paddingTop: 4, paddingBottom: bottom + 20 }}>{children}</ScrollView>
          {/* Shows for a moment when the spring lifts the sheet past its place. */}
          <View style={styles.below} />
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  shade: { backgroundColor: 'rgba(17, 19, 24, 0.5)' },
  back: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  sheet: { width: '100%', maxWidth: 600, maxHeight: '100%', flexShrink: 1, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: colors.canvas },
  grip: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, marginTop: 10, backgroundColor: 'rgba(17, 19, 24, 0.2)' },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: 18, paddingTop: 10, paddingBottom: 10 },
  below: { position: 'absolute', top: '100%', left: 0, right: 0, height: 80, backgroundColor: colors.canvas },
});
