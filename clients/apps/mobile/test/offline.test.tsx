import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { auth } from '@yallabroker/core';
import * as SecureStore from 'expo-secure-store';
import { Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { FreshQueryClient } from '../src/session/FreshQueryClient';
import { LocaleProvider } from '../src/session/locale';
import { SessionProvider, useCurrentUser, useSession } from '../src/session/session';
import { loadSession } from '../src/session/tokens';
import { useFreshData } from '../src/session/useFreshData';
import { QueryView } from '../src/ui/Screen';

jest.mock('expo-router', () => ({ router: {}, usePathname: () => '/', useIsFocused: () => true }));

type Answer = 'lost' | 'silent' | [number, unknown];
let server: (path: string, token?: string) => Answer = () => 'lost';
const asked: string[] = [];
const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };

beforeEach(async () => {
  jest.useFakeTimers();
  asked.length = 0;
  global.fetch = ((url: string, init: RequestInit = {}) => {
    const path = url.replace(/^https?:\/\/[^/]+(\/api\/v1)?/, '');
    asked.push(path);
    const answer = server(path, (init.headers as Record<string, string> | undefined)?.Authorization);
    if (answer === 'lost') return Promise.reject(new TypeError('Network request failed'));
    if (answer === 'silent') return new Promise(() => undefined);
    const [status, body] = answer;
    return Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(body), text: () => Promise.resolve(JSON.stringify(body)) });
  }) as unknown as typeof fetch;
  await SecureStore.setItemAsync('yb-access-token', 'old');
  await SecureStore.setItemAsync('yb-refresh-token', 'refresh-old');
});

let client: FreshQueryClient;
afterEach(() => {
  client.clear();
  jest.useRealTimers();
});

function Home() {
  useFreshData();
  const user = useCurrentUser();
  return (
    <>
      <Text>{useSession().signedIn ? 'signed in' : 'signed out'}</Text>
      <QueryView query={user}>{({ email }) => <Text>{email}</Text>}</QueryView>
    </>
  );
}

const open = async () => {
  client = new FreshQueryClient();
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <QueryClientProvider client={client}><LocaleProvider><SessionProvider><Home /></SessionProvider></LocaleProvider></QueryClientProvider>
    </SafeAreaProvider>,
  );
};
const pass = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));
const expired: Answer = [401, { errorCode: 'UNAUTHENTICATED' }];
const user: Answer = [200, { email: 'owner@example.com' }];

it.each<[string, Answer]>([['no connection', 'lost'], ['a silent server', 'silent'], ['a server that restarts', [503, {}]]])('keeps the person signed in when the session cannot be renewed: %s', async (_, renewal) => {
  server = (path) => (path === '/auth/refresh' ? renewal : expired);
  await open();
  await pass(61_000);
  expect(screen.getByText('signed in')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  expect(await SecureStore.getItemAsync('yb-refresh-token')).toBe('refresh-old');
});

it('signs out when the server refuses the session', async () => {
  server = (path) => (path === '/auth/refresh' ? [401, { errorCode: 'SESSION_EXPIRED' }] : expired);
  await open();
  await pass(100);
  await waitFor(() => expect(screen.getByText('signed out')).toBeTruthy());
  expect(await SecureStore.getItemAsync('yb-refresh-token')).toBeNull();
});

it('shows a message when the server says nothing for 15 seconds', async () => {
  server = () => 'silent';
  await open();
  await pass(14_000);
  expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  await pass(1_500);
  expect(screen.getByText(/^No connection/)).toBeTruthy();
});

it('loads by itself within seconds of the connection coming back, and not before', async () => {
  server = () => 'lost';
  await open();
  await pass(100);
  expect(screen.getByText(/^No connection/)).toBeTruthy();
  await pass(10_000);
  expect(screen.getByText(/^No connection/)).toBeTruthy();
  expect(asked.filter((path) => path === '/auth/me')).toHaveLength(1);
  server = (path) => (path === '/health/live' ? [200, 'Healthy'] : user);
  await pass(3_500);
  expect(screen.getByText('owner@example.com')).toBeTruthy();
});

it('loads again at a press too', async () => {
  server = () => 'lost';
  await open();
  await pass(100);
  server = () => user;
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  await pass(50);
  expect(screen.getByText('owner@example.com')).toBeTruthy();
});

it('opens without a session when the secure store cannot be read', async () => {
  server = () => user;
  await open();
  await pass(100);
  jest.mocked(SecureStore.getItemAsync).mockRejectedValueOnce(new Error('keystore'));
  await expect(loadSession()).resolves.toBe(false);
  await expect(auth.me()).resolves.toMatchObject({ email: 'owner@example.com' });
});
