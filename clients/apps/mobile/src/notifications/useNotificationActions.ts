import { notificationsApi, readInstantly, toMobileDeepLink, type NotificationItem } from '@yallabroker/core';
import { router } from 'expo-router';
import { useAction } from '../session/useAction';
import { feel } from '../ui/feel';
import { NOTIFICATIONS_KEY } from './queries';

/** Both show at once, and open the page without waiting for the server. */
export function useNotificationActions() {
  const refresh = [NOTIFICATIONS_KEY];
  const markRead = useAction((id: string) => notificationsApi.markRead(id), { refresh, instant: { key: NOTIFICATIONS_KEY, change: readInstantly } });
  const markAllRead = useAction(() => notificationsApi.markAllRead(), {
    refresh,
    instant: { key: NOTIFICATIONS_KEY, change: (data) => readInstantly(data) },
    alertError: true,
  });
  return {
    open: (item: NotificationItem) => {
      if (!item.isRead) markRead.run(item.id);
      if (item.deepLink) router.push(toMobileDeepLink(item.deepLink) as never);
    },
    markAllRead: () => {
      feel('tap');
      markAllRead.run();
    },
  };
}
