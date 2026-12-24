import { notificationsApi, PushPlatform, type Locale } from '@yallabroker/core';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { secureStore } from './secureStore';
import { getCurrentDeviceId } from './tokens';

const PUSH_TOKEN_KEY = 'yb-push-token';

/** `unavailable`: this build or device cannot receive pushes (web, or no EAS project ID). */
export type PushRegistration = 'registered' | 'denied' | 'unavailable';

/**
 * Asks for permission, then registers this phone's real Expo push token with the backend.
 * Throws when Expo or the API fails, so the screen can offer another try.
 */
export async function registerMobilePushDevice(locale: Locale): Promise<PushRegistration> {
  const projectId = (Constants.expoConfig?.extra?.eas as { projectId?: string } | undefined)?.projectId ?? Constants.easConfig?.projectId;
  if (Platform.OS === 'web' || !projectId) return 'unavailable';

  if (Platform.OS === 'android') {
    // Android 13 shows the permission prompt only after the app has a channel.
    await Notifications.setNotificationChannelAsync('default', {
      name: 'YallaBroker',
      importance: Notifications.AndroidImportance.HIGH,
    });
  }

  const current = await Notifications.getPermissionsAsync();
  const permission = current.granted ? current : await Notifications.requestPermissionsAsync();
  if (!permission.granted) return 'denied';

  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
  await sendToken(token, locale);
  await secureStore.set(PUSH_TOKEN_KEY, token);
  return 'registered';
}

const sendToken = (token: string, language: Locale) =>
  notificationsApi.registerDevice({
    platform: Platform.OS === 'ios' ? PushPlatform.Ios : PushPlatform.Android,
    token,
    deviceId: getCurrentDeviceId() || 'mobile-device',
    appVersion: Constants.expoConfig?.version ?? '1.0.0',
    language,
  });

/** Tells the server which language this phone reads. Does nothing on a phone that never asked for notifications. */
export async function updatePushLanguage(locale: Locale): Promise<void> {
  const token = await secureStore.get(PUSH_TOKEN_KEY);
  // The next app start or language change tries again.
  if (token) await sendToken(token, locale).catch(() => undefined);
}

/** Revokes this device's push token immediately on sign-out so stale accounts never receive pushes. */
export async function unregisterMobilePushDevice(): Promise<void> {
  const token = await secureStore.get(PUSH_TOKEN_KEY);
  const deviceId = getCurrentDeviceId();
  if (token || deviceId) {
    await notificationsApi.unregisterDevice({ token: token ?? undefined, deviceId: deviceId || undefined }).catch(() => undefined);
  }
  await secureStore.remove(PUSH_TOKEN_KEY);
}
