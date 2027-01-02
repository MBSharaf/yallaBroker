import { HubConnectionState, type HubConnection } from '@microsoft/signalr';
import type { ChatMessage } from './chat';
import type { Page } from './admin';

export type HubName = 'chat' | 'notifications';

/** Each app gets its own pace, so thousands of phones do not ask at the same moment. */
const SAFETY_MS = 60_000 + Math.floor(Math.random() * 60_000);
const RESTART_MS = 30_000;

const up = new Set<{ hub: HubName; room?: string | null }>();

/** Whether a live connection is open now; with a room, one that joined that chat. */
export const isLive = (hub: HubName, room?: string) => [...up].some((link) => link.hub === hub && (room === undefined || link.room === room));

/** How long until a screen asks again: rarely while the connection brings the news. */
export const pollEvery = (live: boolean, ms: number) => (live ? SAFETY_MS : ms);

interface KeepLiveOptions {
  hub: HubName;
  room?: string | null;
  join?: () => Promise<unknown>;
  onLive?: (live: boolean) => void;
}

/** Starts the connection, tells when it is lost or back, and starts again after it gave up. Returns the stop. */
export function keepLive(connection: HubConnection, { hub, room, join, onLive }: KeepLiveOptions): () => void {
  const link = { hub, room };
  let active = true;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const lost = () => {
    if (up.delete(link) && active) onLive?.(false);
  };
  const opened = async () => {
    await join?.();
    if (!active || connection.state !== HubConnectionState.Connected) return;
    up.add(link);
    onLive?.(true);
  };
  const start = () => {
    void connection
      .start()
      // A refused room leaves the screen asking on its own.
      .then(() => opened().catch(() => undefined))
      // Offline, or no server: the screens keep asking on their own.
      .catch(restart);
  };
  function restart() {
    if (active) timer = setTimeout(start, RESTART_MS + Math.random() * RESTART_MS);
  }

  connection.onreconnecting(lost);
  connection.onreconnected(() => void opened().catch(() => undefined));
  connection.onclose(() => {
    lost();
    restart();
  });
  start();

  return () => {
    active = false;
    clearTimeout(timer);
    up.delete(link);
  };
}

/** Runs at once, and then at most once in each pause, with one run at its end for what came meanwhile. */
export function throttle(run: () => void, ms: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let again = false;
  const fire = () => {
    again = false;
    run();
    timer = setTimeout(() => {
      timer = undefined;
      if (again) fire();
    }, ms);
  };
  return Object.assign(
    () => {
      if (timer === undefined) fire();
      else again = true;
    },
    { cancel: () => clearTimeout(timer) },
  );
}

/** Runs after a short random wait, so that a server that comes back is not asked by everyone at once. */
export function spread(run: () => void, ms = 2_000) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Object.assign(
    () => {
      clearTimeout(timer);
      timer = setTimeout(run, Math.random() * ms);
    },
    { cancel: () => clearTimeout(timer) },
  );
}

/** A live message has no files or unit cards that this reader may trust: such a one is also loaded again. */
export const needsReload = (message: ChatMessage) => message.attachments.length > 0 || message.referencedUnits.length > 0;

const same = (a: ChatMessage, b: ChatMessage) => a.id === b.id || (b.clientMessageId !== null && a.clientMessageId === b.clientMessageId);

export const hasMessage = (items: readonly ChatMessage[], message: ChatMessage) => items.some((item) => same(item, message));

/** The newest page with a live message in its place by time. A message that is there already stays as it is. */
export function withMessage(page: Page<ChatMessage>, message: ChatMessage): Page<ChatMessage> {
  if (hasMessage(page.items, message)) return page;
  // The page is in order of time, so this counts the messages that stay before the new one.
  const at = page.items.filter((item) => Date.parse(item.createdAtUtc) <= Date.parse(message.createdAtUtc)).length;
  return { ...page, items: [...page.items.slice(0, at), message, ...page.items.slice(at)], totalCount: page.totalCount + 1 };
}
