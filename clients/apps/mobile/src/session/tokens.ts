import { api, ApiError, configureApi, type LoginOutcomeResponse } from '@yallabroker/core';
import { randomUUID } from 'expo-crypto';
import { Platform } from 'react-native';
import { secureStore } from './secureStore';

const ACCESS = 'yb-access-token';
const REFRESH = 'yb-refresh-token';
const DEVICE = 'yb-device-id';
const UNAUTHORIZED = 401;

/** Loaded once at startup, because request headers are built synchronously. */
let accessToken: string | null = null;
let deviceId = '';
let renewal: Promise<boolean> | undefined;

/** A store that cannot be read counts as empty, or the app would wait for it on a white screen forever. */
const read = (key: string) => secureStore.get(key).catch(() => null);

export async function loadSession() {
  accessToken = await read(ACCESS);
  const stored = await read(DEVICE);
  deviceId = stored ?? randomUUID();
  if (!stored) await secureStore.set(DEVICE, deviceId).catch(() => undefined);
  return accessToken !== null;
}

export async function saveSession(session: LoginOutcomeResponse) {
  if (!session.accessToken || !session.refreshToken) throw new Error('Login returned no tokens');
  accessToken = session.accessToken;
  // First the token that works once: a phone that stops between the two must not keep the used one.
  await secureStore.set(REFRESH, session.refreshToken);
  await secureStore.set(ACCESS, session.accessToken);
}

export async function clearSession() {
  accessToken = null;
  await Promise.all([secureStore.remove(ACCESS), secureStore.remove(REFRESH)]);
}

/** False only when the server refused the token. Without an answer it throws, and the session stays. */
async function renew() {
  const refreshToken = await secureStore.get(REFRESH);
  if (!refreshToken) return false;
  try {
    const response = await api.raw('/auth/refresh', { method: 'POST', body: JSON.stringify({ refreshToken }) });
    await saveSession((await response.json()) as LoginOutcomeResponse);
    return true;
  } catch (error) {
    if (error instanceof ApiError && error.status === UNAUTHORIZED) return false;
    throw error;
  }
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
