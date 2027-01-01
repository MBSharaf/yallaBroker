import type { UseQueryResult } from '@tanstack/react-query';
import type { NotificationPageResponse } from '@yallabroker/core';
import { notificationsCopy } from '@yallabroker/core/copy';
import { useLocale } from '../session/locale';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { QueryView } from '../ui/Screen';
import { colors } from '../ui/theme';
import { Txt } from '../ui/Txt';
import { NotificationCard } from './NotificationCard';
import { useNotificationActions } from './useNotificationActions';

/** The notifications, or only the new ones. */
export function InboxList({ inbox, empty }: { inbox: UseQueryResult<NotificationPageResponse>; empty: string }) {
  const { locale } = useLocale();
  const t = notificationsCopy[locale];
  const { open, markAllRead } = useNotificationActions();
  return (
    <>
      {(inbox.data?.unreadCount ?? 0) > 0 && <Button small variant="glass" label={t.actions.markAllRead} onPress={markAllRead} />}
      <QueryView query={inbox}>
        {({ items }) =>
          items.length === 0 ? (
            <Card><Txt color={colors.slate600}>{empty}</Txt></Card>
          ) : (
            items.map((item) => <NotificationCard key={item.id} item={item} onPress={() => open(item)} />)
          )
        }
      </QueryView>
    </>
  );
}
