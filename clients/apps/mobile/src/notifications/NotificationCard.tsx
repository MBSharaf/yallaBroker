import { formatAgo, NotificationType, type NotificationItem } from '@yallabroker/core';
import { notificationsCopy } from '@yallabroker/core/copy';
import { Pressable, View } from 'react-native';
import { useLocale } from '../session/locale';
import { Card } from '../ui/Card';
import { Pill } from '../ui/Pill';
import { colors } from '../ui/theme';
import { Txt } from '../ui/Txt';

const PRESSED = 0.8;

/** One notification of the list or of the window. A press opens its page. */
export function NotificationCard({ item, onPress }: { item: NotificationItem; onPress: () => void }) {
  const { locale } = useLocale();
  const t = notificationsCopy[locale];
  const title = locale === 'ar' ? item.titleAr : item.titleEn;
  const special = {
    [NotificationType.VipEarlyAccess]: t.badges.vipEarlyAccess,
    [NotificationType.PrivateVipInventory]: t.badges.privateVip,
    [NotificationType.SponsoredLaunchBoost]: t.badges.sponsoredBoost,
  }[item.type as number];
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${t.actions.openLink}: ${title}`} onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? PRESSED : 1 })}>
      <Card style={{ gap: 6 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {!item.isRead && <Pill tone="success" label={t.badges.unread} />}
          <Pill tone={special ? 'gold' : 'neutral'} label={special ?? t.typeLabels[item.type]} />
        </View>
        <Txt bold>{title}</Txt>
        <Txt look="small" color={colors.slate600}>{locale === 'ar' ? item.bodyAr : item.bodyEn}</Txt>
        <Txt look="small" color={colors.slate500}>{formatAgo(item.createdAtUtc, locale)}</Txt>
      </Card>
    </Pressable>
  );
}
