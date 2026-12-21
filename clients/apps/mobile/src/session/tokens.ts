import { api, configureApi, type LoginOutcomeResponse } from '@yallabroker/core';
import { randomUUID } from 'expo-crypto';
import { Platform } from 'react-native';
import { secureStore } from './secureStore';

const ACCESS = 'yb-access-token';
const REFRESH = 'yb-refresh-token';
const DEVICE = 'yb-device-id';

/** Loaded once at startup, because request headers are built synchronously. */
let accessToken: string | null = null;
let deviceId = '';
let renewal: Promise<boolean> | undefined;

export async function loadSession() {
  accessToken = await secureStore.get(ACCESS);
  const stored = await secureStore.get(DEVICE);
  deviceId = stored ?? randomUUID();
  if (!stored) await secureStore.set(DEVICE, deviceId);
  return accessToken !== null;
}

export async function saveSession(session: LoginOutcomeResponse) {
  if (!session.accessToken || !session.refreshToken) throw new Error('Login returned no tokens');
  accessToken = session.accessToken;
  await secureStore.set(ACCESS, session.accessToken);
  await secureStore.set(REFRESH, session.refreshToken);
}

export async function clearSession() {
  accessToken = null;
  await Promise.all([secureStore.remove(ACCESS), secureStore.remove(REFRESH)]);
}

async function renew() {
  const refreshToken = await secureStore.get(REFRESH);
  if (!refreshToken) return false;
  return api
    .raw('/auth/refresh', { method: 'POST', body: JSON.stringify({ refreshToken }) })
    .then(async (response) => {
      await saveSession((await response.json()) as LoginOutcomeResponse);
      return true;
    })
    .catch(() => false);
}

export function getCurrentAccessToken() {
  return accessToken;
}

export function getCurrentDeviceId() {
  return deviceId;
}

export function configureMobileApi(onSignedOut: () => void) {
  configureApi({
    baseUrl: process.env.EXPO_PUBLIC_API_URL ?? 'http://10.0.2.2:5080',
    headers: () => ({
      // The API hands tokens to phones and cookies to browsers, so this must name a phone.
      'X-Client-Platform': Platform.OS === 'ios' ? 'ios' : 'android',
      'X-Device-Id': deviceId,
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    }),
    // A refresh token works once, so requests that expire together share one renewal.
    refresh: () => (renewal ??= renew().finally(() => (renewal = undefined))),
    onSignedOut,
  });
}
