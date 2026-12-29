import { Text, type TextProps } from 'react-native';
import { useLocale } from '../session/locale';
import { colors } from './theme';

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
}

export function Txt({ look = 'body', bold = false, color = colors.slate900, code = false, style, ...props }: TxtProps) {
  const { locale, rtl } = useLocale();
  const fonts = FONTS[locale];
  const heading = look === 'title' || look === 'heading';
  return (
    <Text
      accessibilityRole={heading ? 'header' : undefined}
      // A very large system font would break the bars and the buttons.
      maxFontSizeMultiplier={1.4}
      style={[
        looks[look],
        {
          color,
          fontFamily: heading ? fonts.title : bold ? fonts.bold : fonts.normal,
          textAlign: rtl ? 'right' : 'left',
          writingDirection: rtl && !code ? 'rtl' : 'ltr',
        },
        style,
      ]}
      {...props}
    />
  );
}
