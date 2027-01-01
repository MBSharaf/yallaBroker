import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react-native';
import { auth, notificationsApi } from '@yallabroker/core';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { useEffect } from 'react';
import { AppState, Platform, Text, type AppStateStatus } from 'react-native';
import { useIncomingAlerts } from '../src/notifications/useIncomingAlerts';
import { usePushDevice } from '../src/notifications/usePushDevice';
import { LocaleProvider } from '../src/session/locale';
import { forgetPushDevice, preparePushChannel, PUSH_CHANNEL, readPushState, syncPushDevice, turnOnPush } from '../src/session/pushDevice';
import { SessionProvider, useSession } from '../src/session/session';
import { clearSession, saveSession } from '../src/session/tokens';

const TOKEN = 'ExponentPushToken[real]';
const mockRemove = jest.fn();
jest.mock('expo-notifications', () => ({
  AndroidImportance: { HIGH: 6 },
  setNotificationChannelAsync: jest.fn(() => Promise.resolve(null)),
  setNotificationHandler: jest.fn(),
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  getExpoPushTokenAsync: jest.fn(),
  addPushTokenListener: jest.fn(() => ({ remove: mockRemove })),
  addNotificationReceivedListener: jest.fn(() => ({ remove: mockRemove })),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: mockRemove })),
}));

const register = jest.spyOn(notificationsApi, 'registerDevice');
const unregister = jest.spyOn(notificationsApi, 'unregisterDevice');
const logout = jest.spyOn(auth, 'logout');
const allow = (granted: boolean, canAskAgain = true) =>
  jest.mocked(Notifications.getPermissionsAsync).mockResolvedValue({ granted, canAskAgain } as Notifications.NotificationPermissionsStatus);
const setProjectId = (projectId?: string) => {
  if (!Constants.expoConfig) throw new Error('app.json was not loaded');
  Constants.expoConfig.extra = projectId ? { eas: { projectId } } : {};
};
const session = { accessToken: 'access', refreshToken: 'refresh' } as Parameters<typeof saveSession>[0];
let appStateChanged: (status: AppStateStatus) => void = () => undefined;

beforeEach(async () => {
  jest.clearAllMocks();
  register.mockReset().mockResolvedValue(undefined as never);
  unregister.mockReset().mockResolvedValue(undefined);
  logout.mockReset().mockResolvedValue(undefined as never);
  jest.mocked(Notifications.getExpoPushTokenAsync).mockReset().mockResolvedValue({ type: 'expo', data: TOKEN });
  jest.mocked(Notifications.requestPermissionsAsync).mockReset().mockResolvedValue({ granted: false } as never);
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
    appStateChanged = listener as typeof appStateChanged;
    return { remove: jest.fn() } as never;
  });
  setProjectId('project-1');
  allow(true);
  await forgetPushDevice();
  await SecureStore.deleteItemAsync('yb-push-asked');
  await saveSession(session);
});

it('registers nothing when the build has no EAS project ID', async () => {
  setProjectId();
  await turnOnPush('ar');
  expect(register).not.toHaveBeenCalled();
  expect((await readPushState()).state).toBe('unavailable');
});

it('tells a phone that was never asked from one that refused, and from one that only its settings can change', async () => {
  allow(false);
  expect((await readPushState()).state).toBe('unasked');
  await turnOnPush('ar');
  expect(Notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
  expect(register).not.toHaveBeenCalled();
  expect((await readPushState()).state).toBe('refused');
  allow(false, false);
  expect((await readPushState()).state).toBe('blocked');
});

it('sends the token that Expo issued, and still knows it after a restart', async () => {
  expect((await readPushState()).state).toBe('off');
  await syncPushDevice('ar');
  expect(Notifications.getExpoPushTokenAsync).toHaveBeenLastCalledWith({ projectId: 'project-1' });
  expect(register).toHaveBeenCalledWith(expect.objectContaining({ token: TOKEN, language: 'ar', deviceId: expect.any(String) as string }));
  expect(await readPushState()).toEqual({ state: 'on', failure: null });
});

it('never throws, keeps the reason of a failure, and forgets it after the next success', async () => {
  jest.mocked(Notifications.getExpoPushTokenAsync).mockRejectedValueOnce(Object.assign(new Error('no'), { code: 'ERR_NOTIFICATIONS_NETWORK_ERROR' }));
  await syncPushDevice('ar');
  expect(register).not.toHaveBeenCalled();
  expect(await readPushState()).toEqual({ state: 'failed', failure: 'ERR_NOTIFICATIONS_NETWORK_ERROR' });
  await syncPushDevice('ar');
  expect((await readPushState()).state).toBe('on');
});

it('registers nobody while signed out', async () => {
  await clearSession();
  await syncPushDevice('ar');
  expect(register).not.toHaveBeenCalled();
});

it('makes the channel that the server names, in the language of the app', async () => {
  const os = jest.replaceProperty(Platform, 'OS', 'android');
  await preparePushChannel('ar');
  os.restore();
  expect(PUSH_CHANNEL).toBe('yallabroker-alerts-v1');
  expect(Notifications.setNotificationChannelAsync).toHaveBeenCalledWith(PUSH_CHANNEL, expect.objectContaining({ name: 'إشعارات YallaBroker', importance: 6, enableVibrate: true }));
  // A name that is not a file of the app makes the channel silent, for good.
  expect(jest.mocked(Notifications.setNotificationChannelAsync).mock.calls[0]?.[1]).not.toHaveProperty('sound');
});

let client: QueryClient;
let current: ReturnType<typeof useSession>;
function Phone() {
  const value = useSession();
  useEffect(() => {
    current = value;
  }, [value]);
  usePushDevice(value.ready && value.signedIn);
  useIncomingAlerts(value.ready && value.signedIn);
  return <Text>{!value.ready ? 'loading' : value.signedIn ? 'in' : 'out'}</Text>;
}
async function start() {
  client = new QueryClient({ defaultOptions: { queries: { gcTime: 0 } } });
  await render(<QueryClientProvider client={client}><LocaleProvider><SessionProvider><Phone /></SessionProvider></LocaleProvider></QueryClientProvider>);
}

it('registers by itself at the start of the app, and again after a new sign-in', async () => {
  await start();
  await waitFor(() => expect(register).toHaveBeenCalled());
  await act(() => current.signOut());
  expect(screen.getByText('out')).toBeTruthy();
  expect(unregister).toHaveBeenCalledWith(expect.objectContaining({ token: TOKEN }));
  expect(logout).toHaveBeenCalledTimes(1);
  register.mockClear();
  await act(() => current.signIn(session));
  await waitFor(() => expect(register).toHaveBeenCalledTimes(1));
  expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
});

it('signs out without internet, and never signs the next person out', async () => {
  await start();
  await waitFor(() => expect(register).toHaveBeenCalled());
  let answer: () => void = () => undefined;
  unregister.mockImplementation(() => new Promise<void>((resolve) => { answer = resolve; }));
  jest.useFakeTimers();
  const out = act(async () => {
    const leaving = current.signOut();
    await jest.advanceTimersByTimeAsync(5_000);
    await leaving;
  });
  await out;
  jest.useRealTimers();
  expect(screen.getByText('out')).toBeTruthy();
  await act(async () => answer());
  expect(logout).not.toHaveBeenCalled();
});

it('sends a token that the phone changed, and ignores the event about the token it has', async () => {
  await start();
  await waitFor(() => expect(register).toHaveBeenCalledTimes(1));
  const changed = jest.mocked(Notifications.addPushTokenListener).mock.lastCall?.[0];
  const device = { type: 'android', data: 'fcm-2' } as Notifications.DevicePushToken;
  await act(async () => changed?.(device));
  await waitFor(() => expect(Notifications.getExpoPushTokenAsync).toHaveBeenLastCalledWith({ projectId: 'project-1', devicePushToken: device }));
  expect(register).toHaveBeenCalledTimes(1);
  jest.mocked(Notifications.getExpoPushTokenAsync).mockResolvedValue({ type: 'expo', data: 'ExponentPushToken[new]' });
  await act(async () => changed?.(device));
  await waitFor(() => expect(register).toHaveBeenLastCalledWith(expect.objectContaining({ token: 'ExponentPushToken[new]' })));
});

it('registers when the person comes back from the settings of the phone', async () => {
  allow(false, false);
  await start();
  await waitFor(() => expect(screen.getByText('in')).toBeTruthy());
  expect(register).not.toHaveBeenCalled();
  allow(true);
  await act(async () => appStateChanged('active'));
  await waitFor(() => expect(register).toHaveBeenCalledTimes(1));
});

it('shows a notification while the app is open, and loads the inbox and the chats again', async () => {
  await start();
  await waitFor(() => expect(Notifications.setNotificationHandler).toHaveBeenCalled());
  const handler = jest.mocked(Notifications.setNotificationHandler).mock.lastCall?.[0];
  await expect(handler?.handleNotification({} as never)).resolves.toMatchObject({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true });
  const invalidate = jest.spyOn(client, 'invalidateQueries');
  await act(async () => jest.mocked(Notifications.addNotificationReceivedListener).mock.lastCall?.[0]({} as never));
  expect(invalidate).toHaveBeenCalledWith({ queryKey: ['notifications'] });
  expect(invalidate).toHaveBeenCalledWith({ queryKey: ['mobile', 'chat'] });
});
