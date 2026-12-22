import { afterEach, expect, it, vi } from 'vitest';
import { connectChatHub } from './chat';
import { configureApi } from './client';
import { connectNotificationsHub } from './realtime';

afterEach(() => vi.unstubAllGlobals());

it.each([
  ['chat', connectChatHub],
  ['notifications', connectNotificationsHub],
])('sends the current request headers when the %s connection starts', async (hub, connect) => {
  const fetch = vi.fn<(url: string, init: RequestInit) => Promise<Response>>().mockRejectedValue(new Error('offline'));
  vi.stubGlobal('fetch', fetch);
  let csrf = 'before-renewal';
  configureApi({ baseUrl: 'http://api.test', headers: () => ({ 'X-CSRF-TOKEN': csrf }), refresh: () => Promise.resolve(false), onSignedOut: () => undefined });
  csrf = 'current';

  const disconnect = connect({});
  await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
  disconnect();

  const [url, init] = fetch.mock.calls[0] ?? [];
  expect(url).toContain(`http://api.test/hubs/${hub}/negotiate`);
  expect(init?.headers).toMatchObject({ 'X-CSRF-TOKEN': 'current' });
});

it('renews an expired session before it gives up on the live connection', async () => {
  const fetch = vi
    .fn<(url: string, init: RequestInit) => Promise<Response>>()
    .mockResolvedValueOnce(new Response(null, { status: 401 }))
    .mockRejectedValue(new Error('offline'));
  vi.stubGlobal('fetch', fetch);
  let csrf = 'expired';
  const refresh = vi.fn(() => {
    csrf = 'renewed';
    return Promise.resolve(true);
  });
  configureApi({ baseUrl: 'http://api.test', headers: () => ({ 'X-CSRF-TOKEN': csrf }), refresh, onSignedOut: () => undefined });

  const disconnect = connectNotificationsHub({});
  await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
  disconnect();

  expect(refresh).toHaveBeenCalledOnce();
  expect(fetch.mock.calls[1]?.[1].headers).toMatchObject({ 'X-CSRF-TOKEN': 'renewed' });
});
