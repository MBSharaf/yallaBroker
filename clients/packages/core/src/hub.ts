import {
  DefaultHttpClient,
  HubConnectionBuilder,
  LogLevel,
  NullLogger,
  type HttpRequest,
  type HubConnection,
} from '@microsoft/signalr';
import { renewSession, requestHeaders, resolveUrl } from './client';

const UNAUTHORIZED = 401;

/**
 * Sends the app's current headers, which the API needs for the CSRF check. A connection ends together with
 * the session it started with, so a refused request renews the session once before it gives up.
 */
class HubHttpClient extends DefaultHttpClient {
  constructor() {
    super(NullLogger.instance);
  }

  override async send(request: HttpRequest) {
    const sendNow = () => super.send({ ...request, headers: { ...request.headers, ...requestHeaders() } });
    const response = await sendNow();
    return response.statusCode === UNAUTHORIZED && (await renewSession()) ? sendNow() : response;
  }
}

/** A SignalR connection that signs in with the web cookies, or with a bearer token on mobile, and reconnects by itself. */
export function createHubConnection(path: string, accessTokenFactory?: () => string | Promise<string>): HubConnection {
  return new HubConnectionBuilder()
    .withUrl(resolveUrl(path), {
      httpClient: new HubHttpClient(),
      ...(accessTokenFactory ? { accessTokenFactory, withCredentials: false } : { withCredentials: true }),
    })
    .withAutomaticReconnect([0, 2000, 5000, 15000, 30000])
    .configureLogging(LogLevel.None)
    .build();
}
