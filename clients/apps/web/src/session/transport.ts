import { api, ApiError, configureApi } from '@yallabroker/core';

/** The server refused the session. Any other failure says nothing about it. */
const REFUSED = [401, 403];
const CSRF_COOKIE = 'XSRF-TOKEN';

function csrfToken() {
  const entry = document.cookie.split('; ').find((cookie) => cookie.startsWith(`${CSRF_COOKIE}=`));
  return entry ? decodeURIComponent(entry.slice(CSRF_COOKIE.length + 1)) : undefined;
}

function headers(): Record<string, string> {
  const token = csrfToken();
  return {
    'X-Client-Platform': 'web',
    'Accept-Language': document.documentElement.lang,
    ...(token && { 'X-CSRF-TOKEN': token }),
  };
}

/**
 * Refresh tokens work once, and reusing one ends the session. The lock lets a single tab renew
 * the shared cookies. A new CSRF cookie shows the others that it is already done.
 */
function refresh() {
  const before = csrfToken();
  if (!before) return Promise.resolve(false);
  return navigator.locks.request('yb-session-refresh', async () => {
    if (csrfToken() !== before) return true;
    return api.raw('/auth/refresh', { method: 'POST', body: '{}' }).then(
      () => true,
      (error: unknown) => {
        if (error instanceof ApiError && REFUSED.includes(error.status)) return false;
        // No answer: the session stays, and the page shows its message with a retry.
        throw error;
      },
    );
  });
}

/** The session lives in HttpOnly cookies, so the app never holds a token. */
export function configureWebApi(onSignedOut: () => void) {
  configureApi({ baseUrl: '', headers, refresh, onSignedOut });
}
