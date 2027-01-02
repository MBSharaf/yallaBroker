import { queryOptions, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  adminBoostPush,
  connectNotificationsHub,
  followsApi,
  isLive,
  pollEvery,
  spread,
  throttle,
  notificationsApi,
  NotificationPriority,
  NotificationType,
  withPending,
  type NotificationTypeValue,
} from '@yallabroker/core';
import { useLocale, useToast } from '@yallabroker/ui';
import { useEffect } from 'react';
import { reload } from '../chat/queries';
import { usePending } from '../session/useAction';

export const NOTIFICATIONS_KEY = ['notifications'] as const;
export const UNREAD_COUNT_KEY = ['notifications', 'unread-count'] as const;
export const FOLLOWS_KEY = ['marketplace', 'follows'] as const;
export const ADMIN_BOOST_QUOTA_KEY = ['admin', 'sponsored-campaigns', 'push-quota'] as const;

export const unreadCountQuery = queryOptions({
  queryKey: UNREAD_COUNT_KEY,
  queryFn: () => notificationsApi.unreadCount(),
  refetchInterval: () => pollEvery(isLive('notifications'), 30_000),
});

export const notificationsListQuery = (params: { unreadOnly?: boolean; type?: NotificationTypeValue; page?: number }) =>
  queryOptions({
    queryKey: ['notifications', 'list', params],
    queryFn: () => notificationsApi.list({ ...params, pageSize: 25 }),
  });

export const notificationPreferencesQuery = queryOptions({
  queryKey: ['notifications', 'preferences'],
  queryFn: () => notificationsApi.preferences(),
});

export const followedDevelopersQuery = queryOptions({
  queryKey: FOLLOWS_KEY,
  queryFn: () => followsApi.list(),
});

export const followStatusQuery = queryOptions({
  queryKey: ['marketplace', 'follows', 'status'],
  queryFn: () => followsApi.status(),
});

export const FOLLOW_QUEUE = ['follow'];

/** The developers that the broker follows, with the button pressed a moment ago. */
export function useFollowedIds(enabled: boolean) {
  const { data } = useQuery({ ...followStatusQuery, enabled });
  return withPending(data?.followedDeveloperIds ?? [], usePending(FOLLOW_QUEUE));
}

export const adminBoostQuotaQuery = queryOptions({
  queryKey: ADMIN_BOOST_QUOTA_KEY,
  queryFn: () => adminBoostPush.quota(),
});

/**
 * Keeps the Web Notification Bell unread counter and inbox synchronized in real time
 * over SignalR (`/hubs/notifications`), with automatic teardown on unmount.
 */
export function useNotificationsRealtime(enabled: boolean) {
  const queryClient = useQueryClient();
  const { locale } = useLocale();
  const toast = useToast();

  useEffect(() => {
    if (!enabled) return;
    const chats = throttle(() => reload(queryClient, ['chat', 'conversations']), 10_000);
    const back = spread(() => reload(queryClient, NOTIFICATIONS_KEY));
    const disconnect = connectNotificationsHub({
      onLive: back,
      onNotification: (item) => {
        void queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_KEY });
        // A chat that needs an employee pops up at once instead of at the next refresh.
        if (item.type === NotificationType.NewChatMessage) chats();
        if (item.priority === NotificationPriority.High) {
          toast(locale === 'ar' ? item.titleAr : item.titleEn);
        }
      },
      onUnreadCount: (unreadCount) => {
        queryClient.setQueryData(UNREAD_COUNT_KEY, { unreadCount });
      },
    });
    return () => {
      chats.cancel();
      back.cancel();
      disconnect();
    };
  }, [enabled, locale, queryClient, toast]);
}
