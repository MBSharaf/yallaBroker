import { HubConnectionState, type HubConnection } from '@microsoft/signalr';
import { createHubConnection } from './hub';
import { keepLive } from './live';
import type { NotificationItem } from './notifications';

export interface NotificationsHubOptions {
  onNotification?: (item: NotificationItem) => void;
  onUnreadCount?: (count: number) => void;
  /** Runs when the connection opens and when it is lost. */
  onLive?: (live: boolean) => void;
  accessTokenFactory?: () => string | Promise<string>;
}

/**
 * Starts a resilient SignalR connection to `/hubs/notifications` using Web cookies
 * or a Mobile Bearer token factory, returning a clean teardown function.
 */
export function connectNotificationsHub(options: NotificationsHubOptions): () => void {
  let stop: (() => void) | undefined;
  let connection: HubConnection | null = null;

  try {
    connection = createHubConnection('/hubs/notifications', options.accessTokenFactory);

    if (options.onNotification) {
      connection.on('NotificationReceived', options.onNotification);
    }
    if (options.onUnreadCount) {
      connection.on('UnreadCountChanged', options.onUnreadCount);
    }

    stop = keepLive(connection, { hub: 'notifications', onLive: options.onLive });
  } catch {
    // Transport not yet configured (e.g. unit test without configureApi).
  }

  return () => {
    stop?.();
    if (connection && connection.state !== HubConnectionState.Disconnected) {
      void connection.stop().catch(() => undefined);
    } else if (connection) {
      connection.off('NotificationReceived');
      connection.off('UnreadCountChanged');
    }
  };
}
