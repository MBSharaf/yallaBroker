import type { UploadFile } from './onboarding';

/** RFC 9457 body returned by the API for every error. */
interface ProblemDetails {
  errorCode?: string;
  correlationId?: string;
  errors?: Record<string, string[]>;
}

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly correlationId: string | undefined;
  /** Names of rejected request fields, in camelCase. */
  readonly invalidFields: string[];

  constructor(code: string, status = 0, problem: ProblemDetails = {}) {
    super(code);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.correlationId = problem.correlationId;
    this.invalidFields = Object.keys(problem.errors ?? {}).map(
      (field) => field.charAt(0).toLowerCase() + field.slice(1),
    );
  }
}

/** What differs between the web app (cookies) and the mobile app (bearer tokens). */
export interface ApiTransport {
  /** Origin of the API. Empty on the web, where it is served from the same origin. */
  baseUrl: string;
  headers: () => Record<string, string>;
  /** Renews an expired session. Returns false when the user has to sign in again. */
  refresh: () => Promise<boolean>;
  onSignedOut: () => void;
}

let transport: ApiTransport | undefined;

/** Call once at startup, before any request. */
export function configureApi(next: ApiTransport) {
  transport = next;
}

const UNAUTHENTICATED = 'UNAUTHENTICATED';

function currentTransport() {
  if (!transport) throw new Error('configureApi() has not been called');
  return transport;
}

async function toApiError(response: Response) {
  // Proxies and gateways answer without a JSON body.
  const problem = await response.json().then(
    (body: ProblemDetails) => body,
    () => ({}) as ProblemDetails,
  );
  return new ApiError(problem.errorCode ?? `HTTP_${response.status}`, response.status, problem);
}

async function send(path: string, init: RequestInit, extraHeaders?: Record<string, string>) {
  const { baseUrl, headers } = currentTransport();
  const response = await fetch(`${baseUrl}/api/v1${path}`, {
    ...init,
    // A form sets its own content type, with the boundary between its parts.
    headers: {
      ...(init.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...headers(),
      ...extraHeaders,
    },
  }).catch(() => {
    throw new ApiError('NETWORK');
  });
  if (!response.ok) throw await toApiError(response);
  return response;
}

const request = <T>(method: string, path: string, body?: unknown, extraHeaders?: Record<string, string>) =>
  sendWithRenewal<T>(path, { method, body: body === undefined ? undefined : JSON.stringify(body) }, extraHeaders);

async function sendWithRenewal<T>(path: string, init: RequestInit, extraHeaders?: Record<string, string>): Promise<T> {
  const text = await (await renewAndSend(path, init, extraHeaders)).text();
  return (text ? JSON.parse(text) : undefined) as T;
}

function renewAndSend(path: string, init: RequestInit, extraHeaders?: Record<string, string>): Promise<Response> {
  return send(path, init, extraHeaders).catch(async (error: unknown) => {
    if (!(error instanceof ApiError) || error.code !== UNAUTHENTICATED) throw error;
    const { refresh, onSignedOut } = currentTransport();
    if (await refresh()) return send(path, init, extraHeaders);
    onSignedOut();
    throw error;
  });
}

export const api = {
  get: <T>(path: string, extraHeaders?: Record<string, string>) => request<T>('GET', path, undefined, extraHeaders),
  post: <T = void>(path: string, body?: unknown) => request<T>('POST', path, body),
  put: <T = void>(path: string, body: unknown) => request<T>('PUT', path, body),
  patch: <T = void>(path: string, body: unknown) => request<T>('PATCH', path, body),
  delete: (path: string): Promise<void> => request('DELETE', path),
  upload: <T>(path: string, file: UploadFile) => {
    const form = new FormData();
    if (file.uri) form.append('file', { uri: file.uri, name: file.name, type: file.type } as unknown as Blob);
    else form.append('file', file.body, file.name);
    return sendWithRenewal<T>(path, { method: 'POST', body: form });
  },
  /** A file that the server makes, such as an Excel export. */
  file: async (path: string) => (await renewAndSend(path, { method: 'GET' })).blob(),
  /** Sends one request without the automatic session renewal. For renewing the session itself. */
  raw: send,
};

/** The headers of the app's requests, for a client that does not send through `api`. */
export const requestHeaders = () => currentTransport().headers();

/** Renews an expired session, for the same clients. Returns false when the user has to sign in again. */
export const renewSession = () => currentTransport().refresh();

/** Signed storage URLs are relative to the API in development and absolute in production. */
export const resolveUrl = (url: string) =>
  url.startsWith('/') ? `${currentTransport().baseUrl}${url}` : url;

export function query(params: Record<string, string | number | boolean | undefined>) {
  const entries = Object.entries(params).filter(([, value]) => value !== undefined && value !== '' && value !== false);
  return entries.length === 0
    ? ''
    : `?${new URLSearchParams(entries.map(([key, value]) => [key, String(value)])).toString()}`;
}
