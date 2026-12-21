import { HubConnectionBuilder, HubConnectionState, LogLevel, type HubConnection } from '@microsoft/signalr';
import { resolveUrl } from './client';
import type { NotificationItem } from './notifications';

export interface NotificationsHubOptions {
  onNotification?: (item: NotificationItem) => void;
  onUnreadCount?: (count: number) => void;
  accessTokenFactory?: () => string | Promise<string>;
}

/**
 * Starts a resilient SignalR connection to `/hubs/notifications` using Web cookies
 * or a Mobile Bearer token factory, returning a clean teardown function.
 */
export function connectNotificationsHub(options: NotificationsHubOptions): () => void {
  let stopped = false;
  let connection: HubConnection | null = null;

  try {
    const hubUrl = resolveUrl('/hubs/notifications');
    connection = new HubConnectionBuilder()
      .withUrl(hubUrl, {
        ...(options.accessTokenFactory
          ? { accessTokenFactory: options.accessTokenFactory, withCredentials: false }
          : { withCredentials: true }),
      })
      .withAutomaticReconnect([0, 2000, 5000, 15000, 30000])
      .configureLogging(LogLevel.None)
      .build();

    if (options.onNotification) {
      connection.on('NotificationReceived', options.onNotification);
    }
    if (options.onUnreadCount) {
      connection.on('UnreadCountChanged', options.onUnreadCount);
    }

    void connection.start().catch(() => {
      // Offline, demo mode, or server restarting — automatic reconnect / TanStack Query polling still works.
    });
  } catch {
    // Transport not yet configured (e.g. unit test without configureApi).
  }

  return () => {
    stopped = true;
    if (connection && connection.state !== HubConnectionState.Disconnected) {
      void connection.stop().catch(() => undefined);
    } else if (connection && stopped) {
      connection.off('NotificationReceived');
      connection.off('UnreadCountChanged');
    }
  };
}
