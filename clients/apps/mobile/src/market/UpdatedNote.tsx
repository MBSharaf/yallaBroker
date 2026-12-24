import { formatAgo, formatDate } from '@yallabroker/core';
import { marketplaceCopy } from '@yallabroker/core/copy';
import RefreshCw from 'lucide-react-native/icons/refresh-cw';
import { View } from 'react-native';
import { useLocale } from '../session/locale';
import { colors } from '../ui/theme';
import { Txt } from '../ui/Txt';

/** When the developer last changed it, so a broker knows how fresh the price is. */
export function UpdatedNote({ at, exact = false }: { at: string; exact?: boolean }) {
  const { locale } = useLocale();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <RefreshCw size={13} color={colors.slate600} />
      <Txt look="small" color={colors.slate600} style={{ flexShrink: 1 }}>{`${marketplaceCopy[locale].updated}: ${formatAgo(at, locale)}${exact ? ` · ${formatDate(at, locale)}` : ''}`}</Txt>
    </View>
  );
}
