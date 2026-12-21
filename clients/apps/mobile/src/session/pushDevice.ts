import { notificationsApi, PushPlatform } from '@yallabroker/core';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { secureStore } from './secureStore';
import { getCurrentDeviceId } from './tokens';

const PUSH_TOKEN_KEY = 'yb-push-token';

/**
 * Registers this phone's push token (FCM/APNs/Expo) with the backend so VIP Early Access
 * and SponsoredLaunchBoost notifications reach the lock screen with deep links.
 * Accepts an explicit OS push token when provided by native push SDKs, or creates a stable device token.
 */
export async function registerMobilePushDevice(explicitOsToken?: string): Promise<string> {
  const deviceId = getCurrentDeviceId() || 'mobile-device';
  const stored = await secureStore.get(PUSH_TOKEN_KEY);
  const token = explicitOsToken?.trim() || stored || `ExponentPushToken[yb-${deviceId}]`;
  await secureStore.set(PUSH_TOKEN_KEY, token);

  const platform = Platform.OS === 'ios' ? PushPlatform.Ios : PushPlatform.Android;
  const appVersion = Constants.expoConfig?.version ?? '1.0.0';
  await notificationsApi.registerDevice({ platform, token, deviceId, appVersion });
  return token;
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
