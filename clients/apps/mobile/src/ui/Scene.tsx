import { daylightAt, resolveUrl } from '@yallabroker/core';
import { useIsFocused } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useState, type ReactNode } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { colors } from './theme';
import { Rise } from './motion';
import { Txt } from './Txt';

const HEIGHT = 560;
/** Behind the photo, and behind the clock once the page moves. */
export const SCENE_DARK = '#14171F';
/** The light of the hour over the photo. */
const SUN = {
  dawn: 'rgba(255, 196, 160, 0.3)',
  day: 'rgba(255, 255, 255, 0.12)',
  sunset: 'rgba(255, 150, 80, 0.34)',
  night: 'rgba(92, 74, 214, 0.32)',
} as const;

/** Dark enough down to the last word that a photo with its own writing, or a white one, leaves our words readable. */
const SHADE = ['rgba(10, 12, 18, 0.86)', 'rgba(10, 12, 18, 0.74)', 'rgba(10, 12, 18, 0.62)', 'rgba(247, 246, 242, 0)', colors.canvas] as const;

/** The photo under the top of a screen. It darkens behind the words and melts into the page. `Screen` draws it. */
export function ScenePhoto({ url }: { url: string | null }) {
  const [light] = useState(() => daylightAt(new Date().getHours()));
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.scene}>
      <LinearGradient colors={[SCENE_DARK, '#343A49']} style={styles.dark} />
      {url && <Image source={{ uri: resolveUrl(url) }} resizeMode="cover" style={styles.dark} />}
      <LinearGradient colors={[SUN[light], 'transparent']} start={{ x: 1, y: 0 }} end={{ x: 0.2, y: 0.7 }} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={SHADE} locations={[0, 0.42, 0.6, 0.78, 1]} style={StyleSheet.absoluteFill} />
    </View>
  );
}

/** White clock and battery over a photo, and only while its screen is the one in front. */
export function SceneLight() {
  return useIsFocused() ? <StatusBar style="light" /> : null;
}

/** What stands on the photo itself. Leaves some of the photo to be seen below it. */
export function OnPhoto({ children }: { children: ReactNode }) {
  return <View style={styles.top}>{children}</View>;
}

/** Details on a pane of glass, over the lower part of the photo. */
export function Glass({ children }: { children: ReactNode }) {
  return <Rise style={styles.glass}>{children}</Rise>;
}

/** The one number of a screen: its digits are large and its words small, as in "6.18 million". */
export function BigFigure({ label, value }: { label: string; value: string | number }) {
  const text = String(value);
  const long = text.replace(/[^\d.,]/g, '').length > 7;
  return (
    <View accessible accessibilityLabel={`${label}: ${text}`}>
      <Txt look="small" color="rgba(255, 255, 255, 0.88)">{label}</Txt>
      <Txt look="figure" bold color={colors.white} maxFontSizeMultiplier={1.1} adjustsFontSizeToFit numberOfLines={1} style={long && { fontSize: 42, lineHeight: 60 }}>
        {text.split(/([\d.,]*\d)/).map((part, index) =>
          index % 2 === 1 ? part : part.trim() ? <Txt key={part} look="heading" accessibilityRole="text" color="rgba(255, 255, 255, 0.88)">{part}</Txt> : part,
        )}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  // From the top edge of the scrolled page, whatever its padding is.
  scene: { position: 'absolute', top: 0, left: 0, right: 0, height: HEIGHT, overflow: 'hidden' },
  // Ends a little before the page colour over it does, or a dark hairline shows on some screens.
  dark: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 3 },
  top: { minHeight: 208, gap: 8, alignItems: 'flex-start' },
  glass: { gap: 12, padding: 16, borderRadius: 24, borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.95)', backgroundColor: 'rgba(255, 255, 255, 0.84)', boxShadow: '0 24px 44px -26px rgba(17, 19, 24, 0.55)' },
});
