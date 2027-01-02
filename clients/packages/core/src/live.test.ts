import type { HubConnection } from '@microsoft/signalr';
import { afterEach, expect, it, vi } from 'vitest';
import type { ChatMessage } from './chat';
import { isLive, keepLive, pollEvery, throttle, withMessage } from './live';

afterEach(() => vi.useRealTimers());

const message = (id: string, second: number, clientMessageId: string | null = null) =>
  ({ id, clientMessageId, createdAtUtc: `2026-12-29T10:00:0${second}Z` }) as ChatMessage;
const page = { items: [message('a', 1), message('c', 5, 'sent-1')], page: 1, pageSize: 80, totalCount: 2, hasNextPage: false };

it('puts a live message in its place by time and counts it', () => {
  const next = withMessage(page, message('b', 3));
  expect(next.items.map(({ id }) => id)).toEqual(['a', 'b', 'c']);
  expect(next.totalCount).toBe(3);
});

it('does not add the same message twice', () => {
  expect(withMessage(page, message('a', 1))).toBe(page);
  expect(withMessage(page, message('other', 6, 'sent-1'))).toBe(page);
});

it('asks rarely only while the connection that brings the news is open', async () => {
  const handlers: Record<string, () => void> = {};
  const connection = {
    state: 'Connected',
    start: () => Promise.resolve(),
    onreconnecting: (handler: () => void) => (handlers.lost = handler),
    onreconnected: (handler: () => void) => (handlers.back = handler),
    onclose: (handler: () => void) => (handlers.closed = handler),
  } as unknown as HubConnection;
  const onLive = vi.fn();
  const stop = keepLive(connection, { hub: 'chat', room: 'c-1', onLive });

  await vi.waitFor(() => expect(onLive).toHaveBeenLastCalledWith(true));
  expect(isLive('chat', 'c-1')).toBe(true);
  expect(isLive('chat', 'c-2')).toBe(false);
  expect(pollEvery(true, 6_000)).toBeGreaterThanOrEqual(60_000);
  expect(pollEvery(true, 6_000)).toBeLessThan(120_000);

  handlers.lost?.();
  expect(onLive).toHaveBeenLastCalledWith(false);
  expect(pollEvery(isLive('chat'), 6_000)).toBe(6_000);
  handlers.back?.();
  await vi.waitFor(() => expect(isLive('chat')).toBe(true));
  stop();
  expect(isLive('chat')).toBe(false);
});

it('groups the loads that many events cause', () => {
  vi.useFakeTimers();
  const run = vi.fn();
  const grouped = throttle(run, 2_000);
  grouped();
  grouped();
  grouped();
  expect(run).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(2_000);
  expect(run).toHaveBeenCalledTimes(2);
  vi.advanceTimersByTime(10_000);
  expect(run).toHaveBeenCalledTimes(2);
});
