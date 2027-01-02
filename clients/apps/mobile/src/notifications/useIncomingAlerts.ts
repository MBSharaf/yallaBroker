import { focusManager, useQueryClient } from '@tanstack/react-query';
import { connectNotificationsHub, NotificationType, spread, throttle } from '@yallabroker/core';
import * as Notifications from 'expo-notifications';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { getCurrentAccessToken } from '../session/tokens';
import { ALERT_KEYS, NOTIFICATIONS_KEY, unreadCountQuery } from './queries';

/** Shows a notification that arrives while the app is open, and loads again what it is about. */
export function useIncomingAlerts(signedIn: boolean) {
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!signedIn) return;
    // Chats have their own connection, so a notification loads only the inbox again.
    const news = throttle(() => void queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_KEY, refetchType: focusManager.isFocused() ? 'active' : 'none' }), 3_000);
    const back = spread(news);
    const disconnect = connectNotificationsHub({
      accessTokenFactory: () => getCurrentAccessToken() ?? '',
      onNotification: (item) => {
        news();
        if (item.type === NotificationType.CompanyApproval) void queryClient.invalidateQueries({ queryKey: ['me'] });
      },
      onUnreadCount: (unreadCount) => queryClient.setQueryData(unreadCountQuery.queryKey, { unreadCount }),
      onLive: back,
    });
    return () => {
      news.cancel();
      back.cancel();
      disconnect();
    };
  }, [signedIn, queryClient]);

  useEffect(() => {
    if (!signedIn || Platform.OS === 'web') return;
    Notifications.setNotificationHandler({
      handleNotification: () => Promise.resolve({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
    });
    const refresh = () => {
      for (const queryKey of ALERT_KEYS) void queryClient.invalidateQueries({ queryKey });
    };
    const received = Notifications.addNotificationReceivedListener(refresh);
    // One that came while the app was closed is news only when it is tapped.
    const tapped = Notifications.addNotificationResponseReceivedListener(refresh);
    return () => {
      received.remove();
      tapped.remove();
    };
  }, [signedIn, queryClient]);
}
