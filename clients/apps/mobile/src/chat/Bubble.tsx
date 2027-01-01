import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { Rise } from '../ui/motion';
import { colors, gradients } from '../ui/theme';
import { Txt } from '../ui/Txt';

interface BubbleProps {
  /** `mine` is grey. The assistant is mint and lavender, a person is dark. */
  look: 'mine' | 'assistant' | 'person';
  /** `reader`: with the reader's own messages. Without it, only `mine` is there. */
  side?: 'reader' | 'other';
  name: string;
  /** Not there while the message is still being written. */
  time?: string;
  text?: string | null;
  /** They must have their own height and width: a bubble is as large as its content. */
  children?: ReactNode;
}

/** One message of a chat or a support ticket. */
export function Bubble({ look, side = look === 'mine' ? 'reader' : 'other', name, time, text, children }: BubbleProps) {
  const ink = look === 'person' ? colors.white : colors.slate900;
  const soft = look === 'person' ? 'rgba(255, 255, 255, 0.78)' : colors.slate600;
  return (
    <Rise style={[styles.bubble, side === 'reader' ? styles.reader : styles.other]}>
      {look !== 'mine' && <LinearGradient colors={look === 'assistant' ? gradients.assistant : gradients.ink} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />}
      <Txt look="small" bold color={soft}>{name}</Txt>
      {text ? <Txt written color={ink} selectable>{text}</Txt> : null}
      {children}
      {time && <Txt look="small" color={soft} style={{ fontSize: 12, lineHeight: 19 }}>{time}</Txt>}
    </Rise>
  );
}

const styles = StyleSheet.create({
  bubble: { maxWidth: '88%', borderRadius: 18, overflow: 'hidden', paddingHorizontal: 14, paddingVertical: 9, gap: 3, backgroundColor: colors.tile },
  // The same sides as on the website and in other chat apps.
  reader: { alignSelf: 'flex-end', borderBottomEndRadius: 6 },
  other: { alignSelf: 'flex-start', borderTopStartRadius: 6 },
});
