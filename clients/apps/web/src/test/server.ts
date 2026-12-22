import { configureApi } from '@yallabroker/core';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll } from 'vitest';

const ORIGIN = 'http://localhost';

/** The address of an API route, for `http.get(apiPath('/auth/me'), …)`. */
export const apiPath = (path: string) => `${ORIGIN}/api/v1${path}`;

/** The error body that the API sends. */
export const problem = (status: number, errorCode: string, extra: object = {}) =>
  HttpResponse.json({ errorCode, ...extra }, { status });

/** What `/team/my-permissions` answers. */
export const permissionsHandler = (effectivePermissions: string[], isCompanyOwner = false) =>
  http.get(apiPath('/team/my-permissions'), () =>
    HttpResponse.json({ dataScope: 3, isCompanyOwner, effectivePermissions }),
  );

/** Answers the test file's requests. A request that no test expects fails the test. */
export function startApiServer() {
  const server = setupServer();
  beforeAll(() => {
    configureApi({ baseUrl: ORIGIN, headers: () => ({}), refresh: () => Promise.resolve(false), onSignedOut: () => undefined });
    server.listen({ onUnhandledFrame: 'error' });
  });
  afterEach(() => server.resetHandlers());
  afterAll(() => server.close());
  return server;
}
