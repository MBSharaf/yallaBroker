import { Text, type TextProps } from 'react-native';
import { useLocale } from '../session/locale';
import { ordered, textSide } from './direction';
import { colors } from './theme';
import { MAX_TEXT_SCALE } from './useRoom';

/** Five sizes of text, and `figure` for the one number that a screen is about. */
const looks = {
  figure: { fontSize: 56, lineHeight: 76 },
  title: { fontSize: 24, lineHeight: 36 },
  heading: { fontSize: 18, lineHeight: 28 },
  body: { fontSize: 15, lineHeight: 24 },
  small: { fontSize: 13, lineHeight: 20 },
} as const;

const FONTS = {
  en: { normal: 'PlusJakartaSans_500Medium', bold: 'PlusJakartaSans_700Bold', title: 'PlusJakartaSans_700Bold' },
  ar: { normal: 'Cairo_500Medium', bold: 'Cairo_700Bold', title: 'Cairo_700Bold' },
} as const;

interface TxtProps extends TextProps {
  look?: keyof typeof looks;
  bold?: boolean;
  color?: string;
  /** For emails, phone numbers and codes: keeps their order inside Arabic. */
  code?: boolean;
  /** Words that a person wrote: their own language decides the order. */
  written?: boolean;
}

export function Txt({ look = 'body', bold = false, color = colors.slate900, code = false, written = false, style, children, ...props }: TxtProps) {
  const { locale, rtl } = useLocale();
  const fonts = FONTS[locale];
  const heading = look === 'title' || look === 'heading';
  return (
    <Text
      accessibilityRole={heading ? 'header' : undefined}
      maxFontSizeMultiplier={MAX_TEXT_SCALE}
      style={[
        looks[look],
        {
          color,
          fontFamily: heading ? fonts.title : bold ? fonts.bold : fonts.normal,
          ...textSide(rtl, code),
        },
        style,
      ]}
      {...props}
    >
      {written ? children : ordered(children, rtl, code)}
    </Text>
  );
}
