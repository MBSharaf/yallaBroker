import { formatDate } from '@yallabroker/core';
import { crmCopy } from '@yallabroker/core/copy';
import { View } from 'react-native';
import { useLocale } from '../session/locale';
import { Card } from '../ui/Card';
import { colors } from '../ui/theme';
import { Txt } from '../ui/Txt';

/** Everything that happened to a client or a deal, newest first. */
export function HistoryCard({ items }: { items: { id: string | number; actorDisplayName: string; summary: string; occurredAtUtc: string }[] }) {
  const { locale } = useLocale();
  return (
    <Card>
      <Txt look="heading">{crmCopy[locale].timeline.title}</Txt>
      {items.map((item) => (
        <View key={item.id} style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ width: 8, height: 8, marginTop: 7, borderRadius: 4, backgroundColor: colors.green }} />
          <View style={{ flex: 1 }}>
            <Txt look="small"><Txt look="small" bold>{item.actorDisplayName}</Txt>: {item.summary}</Txt>
            <Txt look="small" color={colors.slate600}>{formatDate(item.occurredAtUtc, locale)}</Txt>
          </View>
        </View>
      ))}
    </Card>
  );
}
