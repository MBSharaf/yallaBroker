import { notificationsApi, PushPlatform, type Locale } from '@yallabroker/core';
import { notificationsCopy } from '@yallabroker/core/copy';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { within } from '../notifications/within';
import { secureStore } from './secureStore';
import { getCurrentAccessToken, getCurrentDeviceId } from './tokens';

/** The server names the same channel. Android never lets an app change the sound of an old channel, hence the version. */
export const PUSH_CHANNEL = 'yallabroker-alerts-v1';

const TOKEN_KEY = 'yb-push-token';
const FAILURE_KEY = 'yb-push-failure';
const ASKED_KEY = 'yb-push-asked';
const REGISTER_LIMIT_MS = 30_000;
const VIBRATION = [0, 250, 150, 250];

/**
 * `unasked`: the app never asked for the permission. `off`: allowed, and not registered yet. `refused`: the app may ask
 * again. `blocked`: only the phone's settings can change it. `unavailable`: a build that cannot receive pushes.
 */
export type PushState = 'on' | 'off' | 'failed' | 'unasked' | 'refused' | 'blocked' | 'unavailable';
export interface PushStatus {
  state: PushState;
  /** The technical reason of the last failure, for support. */
  failure: string | null;
}

const projectIdOf = () =>
  Platform.OS === 'web' ? undefined : ((Constants.expoConfig?.extra?.eas as { projectId?: string } | undefined)?.projectId ?? Constants.easConfig?.projectId);

/** One change at a time, so a sign-out can never be overtaken by a registration that began before it. */
let line: Promise<unknown> = Promise.resolve();
function inLine(work: () => Promise<void>) {
  const next = line.then(work);
  line = next.catch(() => undefined);
  return next;
}

/** Android shows nothing without a channel. Calling it again only changes the name to the app's language. */
export async function preparePushChannel(locale: Locale): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(PUSH_CHANNEL, {
    name: notificationsCopy[locale].phone.channel,
    importance: Notifications.AndroidImportance.HIGH,
    // No `sound` here: without one the channel has the phone's own sound, and 'default' looks for a file of that name.
    enableVibrate: true,
    vibrationPattern: VIBRATION,
  });
}

/** The truth from the phone, so it is the same after a restart. */
export async function readPushState(): Promise<PushStatus> {
  if (!projectIdOf()) return { state: 'unavailable', failure: null };
  const permission = await Notifications.getPermissionsAsync();
  if (!permission.granted) {
    const asked = await secureStore.get(ASKED_KEY);
    return { state: permission.canAskAgain === false ? 'blocked' : asked ? 'refused' : 'unasked', failure: null };
  }
  const failure = await secureStore.get(FAILURE_KEY);
  if (failure) return { state: 'failed', failure };
  return { state: (await secureStore.get(TOKEN_KEY)) ? 'on' : 'off', failure: null };
}

/** The person saw our question. The app asks by itself only once. */
export const markPushAsked = () => secureStore.set(ASKED_KEY, '1');

/** Shows the phone's own question. Only for a press of the person. */
export async function askForPush(locale: Locale): Promise<void> {
  if (!projectIdOf()) return;
  try {
    // Android 13 shows its question only after the app has a channel.
    await preparePushChannel(locale);
    if (!(await Notifications.getPermissionsAsync()).granted) await Notifications.requestPermissionsAsync();
  } finally {
    await markPushAsked();
  }
}

/** Asks for the permission if it is missing, then registers this phone. */
export async function turnOnPush(locale: Locale): Promise<void> {
  await askForPush(locale);
  await syncPushDevice(locale);
}

/**
 * Registers this phone for the signed-in account, when the person allowed notifications. It never asks and never throws:
 * a failure is kept for the settings, and the next start tries again. `changed` is a new token from the phone.
 */
export const syncPushDevice = (locale: Locale, changed?: Notifications.DevicePushToken) =>
  inLine(async () => {
    const projectId = projectIdOf();
    if (!projectId || !getCurrentAccessToken()) return;
    try {
      if (!(await Notifications.getPermissionsAsync()).granted) return;
      await within(REGISTER_LIMIT_MS, register(projectId, locale, changed));
    } catch (error) {
      await secureStore.set(FAILURE_KEY, reasonOf(error));
    }
  });

async function register(projectId: string, locale: Locale, changed?: Notifications.DevicePushToken) {
  // Without the token of the event, Expo would read it again and start the same event again.
  const { data: token } = await Notifications.getExpoPushTokenAsync(changed ? { projectId, devicePushToken: changed } : { projectId });
  const known = changed !== undefined && token === (await secureStore.get(TOKEN_KEY)) && !(await secureStore.get(FAILURE_KEY));
  // Signed out in the meantime.
  if (known || !getCurrentAccessToken()) return;
  await notificationsApi.registerDevice({
    platform: Platform.OS === 'ios' ? PushPlatform.Ios : PushPlatform.Android,
    token,
    deviceId: getCurrentDeviceId() || 'mobile-device',
    appVersion: Constants.expoConfig?.version ?? '1.0.0',
    language: locale,
  });
  await secureStore.set(TOKEN_KEY, token);
  await secureStore.remove(FAILURE_KEY);
}

function reasonOf(error: unknown) {
  if (!(error instanceof Error)) return 'UNKNOWN';
  return 'code' in error && typeof error.code === 'string' ? error.code : error.message;
}

/** Takes this phone off the account on the server, so the next person never receives its notifications. */
export const unregisterPushDevice = () =>
  inLine(async () => {
    if (!getCurrentAccessToken()) return;
    const token = await secureStore.get(TOKEN_KEY);
    const deviceId = getCurrentDeviceId();
    if (token || deviceId) await notificationsApi.unregisterDevice({ token: token ?? undefined, deviceId: deviceId || undefined });
  });

/** Forgets the registration on the phone itself. The permission belongs to the phone, so that answer stays. */
export async function forgetPushDevice(): Promise<void> {
  await Promise.all([secureStore.remove(TOKEN_KEY), secureStore.remove(FAILURE_KEY)]);
}
