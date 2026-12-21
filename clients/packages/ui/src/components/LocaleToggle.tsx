import { useLocale } from '../locale/LocaleProvider';
import { GlassButton } from './GlassButton';

/** Switches between Arabic and English. Labelled in the language it switches to. */
export function LocaleToggle() {
  const { locale, setLocale } = useLocale();
  const next = locale === 'ar' ? 'en' : 'ar';
  return (
    <GlassButton
      variant="glass"
      size="sm"
      lang={next}
      onClick={() => setLocale(next)}
      className="px-3.5 text-xs font-semibold"
    >
      {next === 'ar' ? 'العربية' : 'English'}
    </GlassButton>
  );
}
