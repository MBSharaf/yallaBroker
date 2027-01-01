import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { useLocale } from '../session/locale';
import { inputSide } from './direction';
import { colors, radius } from './theme';
import { Txt } from './Txt';
import { MAX_TEXT_SCALE } from './useRoom';

interface FieldProps extends Omit<TextInputProps, 'style'> {
  label: string;
  error?: string;
  hint?: string;
  /** For emails, phone numbers and codes. */
  code?: boolean;
}

export function Field({ label, error, hint, code = false, ...input }: FieldProps) {
  const { rtl, locale } = useLocale();
  return (
    <View style={styles.field}>
      <Txt look="small" bold>{label}</Txt>
      <TextInput
        accessibilityLabel={label}
        accessibilityHint={error ?? hint}
        maxFontSizeMultiplier={MAX_TEXT_SCALE}
        placeholderTextColor={colors.slate500}
        autoCapitalize={code ? 'none' : undefined}
        autoCorrect={!code}
        style={[
          styles.input,
          {
            borderColor: error ? colors.danger : colors.rim,
            ...(input.multiline ? { minHeight: 96, paddingTop: 12, textAlignVertical: 'top' as const } : {}),
            ...inputSide(rtl, code),
            fontFamily: locale === 'ar' && !code ? 'Cairo_500Medium' : 'PlusJakartaSans_500Medium',
          },
        ]}
        {...input}
      />
      {error ? (
        <Txt look="small" bold color={colors.danger} accessibilityRole="alert">{error}</Txt>
      ) : (
        hint && <Txt look="small" color={colors.slate600}>{hint}</Txt>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: radius.input,
    backgroundColor: colors.white,
    paddingHorizontal: 14,
    // A phone browser zooms into a field with smaller text.
    fontSize: 16,
    color: colors.slate900,
  },
});
