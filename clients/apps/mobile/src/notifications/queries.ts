import { queryOptions } from '@tanstack/react-query';
import { isLive, notificationsApi, pollEvery } from '@yallabroker/core';
import { readPushState } from '../session/pushDevice';

export const NOTIFICATIONS_KEY = ['notifications'];
/** Everything that a new notification can change: the inbox, the chats, and the account when a company is approved. */
export const ALERT_KEYS = [NOTIFICATIONS_KEY, ['mobile', 'chat'], ['me']];
export const PHONE_ALERTS_KEY = ['phone-alerts'];

const PAGE_SIZE = 25;
const COUNT_REFRESH_MS = 30_000;

export const inboxQuery = (unreadOnly: boolean) =>
  queryOptions({
    queryKey: [...NOTIFICATIONS_KEY, 'list', unreadOnly],
    queryFn: () => notificationsApi.list({ unreadOnly, pageSize: PAGE_SIZE }),
  });

export const unreadCountQuery = queryOptions({
  queryKey: [...NOTIFICATIONS_KEY, 'unread-count'],
  queryFn: () => notificationsApi.unreadCount(),
  refetchInterval: () => pollEvery(isLive('notifications'), COUNT_REFRESH_MS),
});

/** Whether this phone gets notifications. It lives on the phone, so reading it again costs nothing. */
export const phoneAlertsQuery = queryOptions({
  queryKey: PHONE_ALERTS_KEY,
  queryFn: readPushState,
  staleTime: 0,
});
