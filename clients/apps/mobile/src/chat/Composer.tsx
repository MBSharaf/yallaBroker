import SendHorizontal from 'lucide-react-native/icons/send-horizontal';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useLocale } from '../session/locale';
import { inputSide } from '../ui/direction';
import { colors } from '../ui/theme';
import { MAX_TEXT_SCALE } from '../ui/useRoom';

interface ComposerProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  sendLabel: string;
  busy: boolean;
  /** Something can be sent without text, such as a file. */
  hasFile?: boolean;
  onSend: () => void;
  /** Buttons before the field. */
  children?: ReactNode;
  /** Takes the place of the send button while there is nothing to send. */
  idle?: ReactNode;
}

/** The writing line at the bottom of a chat. */
export function Composer({ value, onChange, placeholder, sendLabel, busy, hasFile = false, onSend, children, idle }: ComposerProps) {
  const { rtl, locale } = useLocale();
  const isEmpty = !value.trim() && !hasFile;
  const blocked = busy || isEmpty;
  return (
    <View style={styles.row}>
      {children}
      <TextInput
        accessibilityLabel={placeholder}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.slate500}
        maxFontSizeMultiplier={MAX_TEXT_SCALE}
        multiline
        rows={1}
        style={[styles.input, { ...inputSide(rtl), fontFamily: locale === 'ar' ? 'Cairo_500Medium' : 'PlusJakartaSans_500Medium' }]}
      />
      {idle && isEmpty && !busy ? (
        idle
      ) : (
        <Pressable accessibilityRole="button" accessibilityLabel={sendLabel} accessibilityState={{ disabled: blocked, busy }} disabled={blocked} onPress={onSend} style={[styles.send, { opacity: blocked ? 0.45 : 1 }]}>
          {busy ? <ActivityIndicator size="small" color={colors.white} /> : <SendHorizontal size={20} color={colors.white} style={rtl ? { transform: [{ scaleX: -1 }] } : undefined} />}
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  input: { flex: 1, minHeight: 46, maxHeight: 130, borderWidth: 1, borderColor: colors.rim, borderRadius: 22, backgroundColor: colors.canvas, paddingHorizontal: 15, paddingVertical: 11, fontSize: 16, lineHeight: 22, color: colors.slate900 },
  send: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.emeraldDeep },
});
