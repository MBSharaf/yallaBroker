import { useQueryClient } from '@tanstack/react-query';
import * as Notifications from 'expo-notifications';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { ALERT_KEYS } from './queries';

/** Shows a notification that arrives while the app is open, and loads again what it is about. */
export function useIncomingAlerts(signedIn: boolean) {
  const queryClient = useQueryClient();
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
