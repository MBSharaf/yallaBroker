import { LinearGradient } from 'expo-linear-gradient';
import { gradients } from './theme';
import { Txt } from './Txt';

/** The first letters of a name on a dark tile. */
export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  const letters = (name.match(/[\p{L}\p{N}]+/gu) ?? []).slice(0, 2).map((word) => [...word][0]).join('');
  return (
    <LinearGradient colors={gradients.ink} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: size, height: size, borderRadius: size * 0.34, alignItems: 'center', justifyContent: 'center' }}>
      <Txt look="small" bold color="#fff" importantForAccessibility="no" accessibilityElementsHidden>{letters.toUpperCase()}</Txt>
    </LinearGradient>
  );
}
