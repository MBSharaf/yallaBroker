import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { auth, homeAreaOf, isStrongPassword, type CurrentUser } from './auth';
import { ApiError, configureApi, query } from './client';
import { errorMessage } from './errors';
import { formatAgo } from './format';

const refresh = vi.fn<() => Promise<boolean>>();
const onSignedOut = vi.fn();
const fetchMock = vi.fn<typeof fetch>();
const unauthenticated = () => Response.json({ errorCode: 'UNAUTHENTICATED' }, { status: 401 });

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  configureApi({ baseUrl: 'http://api', headers: () => ({}), refresh, onSignedOut });
});
afterEach(() => vi.resetAllMocks());

it('renews an expired session once and repeats the request', async () => {
  fetchMock.mockResolvedValueOnce(unauthenticated());
  fetchMock.mockResolvedValueOnce(Response.json({ email: 'a@b.eg' }));
  refresh.mockResolvedValue(true);
  await expect(auth.me()).resolves.toMatchObject({ email: 'a@b.eg' });
  expect(refresh).toHaveBeenCalledOnce();
  expect(onSignedOut).not.toHaveBeenCalled();
});

it('signs out when the session cannot be renewed', async () => {
  fetchMock.mockResolvedValue(unauthenticated());
  refresh.mockResolvedValue(false);
  await expect(auth.me()).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
  expect(onSignedOut).toHaveBeenCalledOnce();
});

it('does not treat a wrong password as an expired session', async () => {
  fetchMock.mockResolvedValue(Response.json({ errorCode: 'INVALID_CREDENTIALS' }, { status: 401 }));
  await expect(auth.login('a@b.eg', 'x', 'web')).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
  expect(refresh).not.toHaveBeenCalled();
});

it('accepts empty success responses and reports lost connections', async () => {
  fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
  await expect(auth.logout()).resolves.toBeUndefined();
  fetchMock.mockRejectedValueOnce(new TypeError('failed'));
  await expect(auth.me()).rejects.toMatchObject({ code: 'NETWORK' });
});

it('sends each kind of user to the right area', () => {
  const user = { actorType: 1, companyStatus: 3 } as CurrentUser;
  expect(homeAreaOf(user)).toBe('workspace');
  expect(homeAreaOf({ ...user, companyStatus: 4 })).toBe('application');
  expect(homeAreaOf({ ...user, actorType: 2, companyStatus: null })).toBe('admin');
});

it('explains errors, with a reference for unknown ones', () => {
  expect(errorMessage(new ApiError('ROLE_IN_USE'), 'ar')).toMatch(/^انقل/);
  expect(errorMessage(new ApiError('HTTP_500', 500, { correlationId: 'abc' }), 'en')).toContain('abc');
});

it('builds queries without empty values and formats relative time', () => {
  expect(query({ search: '', page: 2, status: undefined })).toBe('?page=2');
  expect(formatAgo('2026-12-20T10:00:00Z', 'en', Date.parse('2026-12-20T12:30:00Z'))).toBe('2 hours ago');
});

it('applies the password rules of the API', () => {
  expect(isStrongPassword('Str0ng!Passw0rd')).toBe(true);
  expect(isStrongPassword('weakpassword')).toBe(false);
});
