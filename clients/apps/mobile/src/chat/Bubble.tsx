import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { colors, gradients } from '../ui/theme';
import { Txt } from '../ui/Txt';

interface BubbleProps {
  /** `mine`: grey, on the reader's side. The assistant is mint and lavender, a person is dark. */
  look: 'mine' | 'assistant' | 'person';
  name: string;
  time: string;
  text?: string | null;
  children?: ReactNode;
}

/** One message of a chat or a support ticket. */
export function Bubble({ look, name, time, text, children }: BubbleProps) {
  const ink = look === 'person' ? colors.white : colors.slate900;
  const soft = look === 'person' ? 'rgba(255, 255, 255, 0.78)' : colors.slate600;
  return (
    <View style={[styles.bubble, look === 'mine' ? styles.mine : styles.other]}>
      {look !== 'mine' && <LinearGradient colors={look === 'assistant' ? gradients.assistant : gradients.ink} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />}
      <Txt look="small" bold color={soft}>{name}</Txt>
      {text ? <Txt color={ink} selectable>{text}</Txt> : null}
      {children}
      <Txt look="small" color={soft} style={{ fontSize: 12, lineHeight: 19 }}>{time}</Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  bubble: { maxWidth: '88%', borderRadius: 18, overflow: 'hidden', paddingHorizontal: 14, paddingVertical: 9, gap: 3 },
  mine: { alignSelf: 'flex-start', borderTopStartRadius: 6, backgroundColor: colors.tile },
  other: { alignSelf: 'flex-end', borderBottomEndRadius: 6 },
});
