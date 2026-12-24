import { toMobileDeepLink } from '@yallabroker/core';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { useLocale } from './locale';
import { updatePushLanguage } from './pushDevice';

/** Keeps the language of the notifications the same as the language of the app. */
export function usePushLanguage(enabled: boolean) {
  const { locale } = useLocale();
  useEffect(() => {
    if (enabled) void updatePushLanguage(locale);
  }, [enabled, locale]);
}

/** Opens the page a tapped push points to, also when the tap started the app. */
export function usePushLinks(enabled: boolean) {
  useEffect(() => {
    if (!enabled || Platform.OS === 'web') return;
    const open = (response: Notifications.NotificationResponse | null) => {
      const link = response?.notification.request.content.data?.deepLink;
      if (typeof link !== 'string' || link === '') return;
      Notifications.clearLastNotificationResponse();
      router.push(toMobileDeepLink(link) as never);
    };
    open(Notifications.getLastNotificationResponse());
    const subscription = Notifications.addNotificationResponseReceivedListener(open);
    return () => subscription.remove();
  }, [enabled]);
}
