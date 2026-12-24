import { resolveUrl } from '@yallabroker/core';
import { LinearGradient } from 'expo-linear-gradient';
import Building2 from 'lucide-react-native/icons/building-2';
import { useState } from 'react';
import { Image, View, type ViewStyle } from 'react-native';
import { colors, gradients } from './theme';

interface PhotoProps {
  /** The picture the company uploaded. Without one, a neutral placeholder shows instead of somebody else's building. */
  url: string | null | undefined;
  label: string;
  style?: ViewStyle;
}

export function Photo({ url, label, style }: PhotoProps) {
  const [broken, setBroken] = useState<string>();
  const box = [{ width: '100%' as const, aspectRatio: 16 / 10, borderRadius: 16, overflow: 'hidden' as const, backgroundColor: colors.tile }, style];
  if (!url || broken === url) {
    return (
      <LinearGradient accessible accessibilityRole="image" accessibilityLabel={label} colors={gradients.empty} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[box, { alignItems: 'center', justifyContent: 'center' }]}>
        <Building2 size={30} color={colors.slate500} />
      </LinearGradient>
    );
  }
  return (
    <View style={box}>
      <Image source={{ uri: resolveUrl(url) }} accessibilityLabel={label} onError={() => setBroken(url)} resizeMode="cover" style={{ width: '100%', height: '100%' }} />
    </View>
  );
}
