import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { auth, homeAreaOf, isStrongPassword, type CurrentUser } from './auth';
import { billingApi } from './billing';
import { ApiError, configureApi, query } from './client';
import { errorMessage } from './errors';
import { AR_NOUNS, countAr, formatAgo, formatClock, formatCurrency, formatMoney, formatPercent, formatRegionName, initialsOf, keepSigns } from './format';
import { toMobileDeepLink } from './notifications';
import { pricing } from './pricing';

const refresh = vi.fn<() => Promise<boolean>>();
const onSignedOut = vi.fn();
const fetchMock = vi.fn<typeof fetch>();
const unauthenticated = () => Response.json({ errorCode: 'UNAUTHENTICATED' }, { status: 401 });

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  configureApi({ baseUrl: 'http://api', headers: () => ({}), refresh, onSignedOut });
});
afterEach(() => vi.resetAllMocks());

it('says which plan limit was reached', () => {
  expect(errorMessage(new ApiError('SEAT_LIMIT_REACHED'), 'ar')).toContain('الموظفين');
  expect(errorMessage(new ApiError('PROJECT_LIMIT_REACHED'), 'ar')).toContain('المشروعات');
  expect(errorMessage(new ApiError('PROJECT_LIMIT_REACHED'), 'en')).toContain('projects');
  expect(errorMessage(new ApiError('PLAN_REQUIRED'), 'ar')).toContain('اشتراك');
  expect(errorMessage(new ApiError('PLAN_FEATURE_LOCKED'), 'ar')).toContain('رقّي باقتك');
});

it('reads the empty answer for a company that never had a plan as no subscription', async () => {
  fetchMock.mockResolvedValueOnce(new Response('', { status: 200 }));
  await expect(billingApi.getSubscription()).resolves.toBeNull();
});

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

it('says how long ago without the part of Intl that phones do not have', () => {
  const full = Intl.RelativeTimeFormat;
  const now = Date.parse('2026-12-20T12:00:00Z');
  const ago = (ms: number, locale: 'en' | 'ar') => formatAgo(new Date(now - ms).toISOString(), locale, now);
  Reflect.deleteProperty(Intl, 'RelativeTimeFormat');
  try {
    expect([ago(5_000, 'en'), ago(3_600_000, 'en'), ago(3 * 86_400_000, 'en'), ago(-7_200_000, 'en')]).toEqual(['now', '1 hour ago', '3 days ago', 'in 2 hours']);
    expect([ago(5_000, 'ar'), ago(60_000, 'ar'), ago(7_200_000, 'ar'), ago(5 * 86_400_000, 'ar'), ago(12 * 86_400_000, 'ar')]).toEqual(['الآن', 'قبل دقيقة واحدة', 'قبل ساعتين', 'قبل 5 أيام', 'قبل 12 يوم']);
  } finally {
    Object.defineProperty(Intl, 'RelativeTimeFormat', { value: full, configurable: true, writable: true });
  }
});

it('applies the password rules of the API', () => {
  expect(isStrongPassword('Str0ng!Passw0rd')).toBe(true);
  expect(isStrongPassword('weakpassword')).toBe(false);
});

it('formats multi-region currencies with Intl.NumberFormat and resolves region names', () => {
  expect(formatCurrency(8550, 'EGP', 'en')).toContain('8,550');
  expect(formatCurrency(900, 'SAR', 'en')).toContain('900');
  expect(formatCurrency(240, 'USD', 'en')).toBe('$240');
  expect(formatCurrency(1050, 'USD', 'en', { startsAt: true })).toBe('$1,050+');
  expect(formatCurrency(8550, 'EGP', 'ar')).toContain('8,550');
  expect(formatRegionName('EG', 'en')).toBe('Egypt');
  expect(formatRegionName('SA', 'ar')).toContain('السعودية');
  expect(formatRegionName('DEFAULT', 'en')).toBe('International');
});

it('fetches regional plans with optional audience and development test country header', async () => {
  fetchMock.mockResolvedValueOnce(
    Response.json({
      detectedCountryCode: 'SA',
      resolvedCountryCode: 'SA',
      currency: 'SAR',
      isFallbackToDefault: false,
      plans: [],
    }),
  );

  const data = await pricing.getPlans('developer', { testCountry: 'SA' });
  expect(data.currency).toBe('SAR');
  expect(fetchMock).toHaveBeenCalledWith(
    'http://api/api/v1/pricing/plans?audience=developer',
    expect.objectContaining({
      method: 'GET',
      headers: expect.objectContaining({ 'X-Test-Country': 'SA' }) as Record<string, string>,
    }),
  );
});

it('maps CRM lead, deal, pipeline and chat web deep links to mobile routes and localizes CRM errors', () => {
  expect(toMobileDeepLink('/portal/pipeline?leadId=lead-42')).toBe('/crm/lead/lead-42');
  expect(toMobileDeepLink('/portal/pipeline?dealId=deal-77')).toBe('/crm/deal/deal-77');
  expect(toMobileDeepLink('/portal/marketplace/units/unit-9')).toBe('/marketplace/unit/unit-9');
  expect(toMobileDeepLink('/portal/projects/p-1')).toBe('/project/p-1');
  expect(toMobileDeepLink('/portal/holds')).toBe('/holds');
  expect(toMobileDeepLink('/portal/price-approvals')).toBe('/price-approvals');
  expect(toMobileDeepLink('/portal/support/ticket-3')).toBe('/support/ticket-3');
  expect(toMobileDeepLink('/portal/log')).toBe('/company-log');
  expect(toMobileDeepLink('/portal/crm/leads/lead-99')).toBe('/crm/lead/lead-99');
  expect(toMobileDeepLink('/portal/crm/deals/deal-88')).toBe('/crm/deal/deal-88');
  expect(toMobileDeepLink('/portal/pipeline')).toBe('/pipeline');
  expect(toMobileDeepLink('/portal/commissions?recordId=com-123')).toBe('/commissions/com-123');
  expect(toMobileDeepLink('/portal/commissions')).toBe('/commissions');
  expect(toMobileDeepLink('/portal/knowledge?docId=doc-55')).toBe('/knowledge/doc-55');
  expect(toMobileDeepLink('/portal/knowledge')).toBe('/knowledge');
  expect(toMobileDeepLink('/portal/reports')).toBe('/reports');
  expect(errorMessage(new ApiError('LEAD_CORE_LOCKED'), 'ar')).toContain('قفل');
  expect(errorMessage(new ApiError('UNIT_ALREADY_LOCKED'), 'en')).toContain('already reserved or sold');
  expect(errorMessage(new ApiError('PAYMENT_EXCEEDS_REMAINING'), 'ar')).toContain('المتبقي');
  expect(errorMessage(new ApiError('INVALID_FILE_SIGNATURE'), 'ar')).toContain('نوعه');
});

it('shows the hour on a 24-hour clock, and nothing for a value that is not a date', () => {
  expect(formatClock('2026-01-05T17:04:00', 'en')).toBe('17:04');
  expect(formatClock('not a date', 'en')).toBe('');
});

it.each([
  ['Mona Adel Samir', 'MS'],
  ['  mona ', 'MO'],
  ['منى سمير', 'مس'],
  ['', 'YB'],
])('makes the avatar letters of "%s"', (name, letters) => {
  expect(initialsOf(name)).toBe(letters);
});

it('gives a noun its right Arabic form after a number', () => {
  const units = [0, 1, 2, 3, 10, 11, 100, 105, 1_250].map((count) => countAr(count, AR_NOUNS.unit));
  expect(units).toEqual(['0 وحدة', 'وحدة واحدة', 'وحدتين', '3 وحدات', '10 وحدات', '11 وحدة', '100 وحدة', '105 وحدات', '1,250 وحدة']);
});

it('keeps the sign of a figure at its start inside Arabic', () => {
  const island = (figure: string) => `\u2066${figure}\u2069`;
  expect(formatPercent(-25)).toBe(island('-25%'));
  expect(formatPercent(2.5)).toBe('2.5%');
  expect(keepSigns('-25%')).toBe(island('-25%'));
  expect(keepSigns('خصم -25% لحد 2026-12-31')).toBe(`خصم ${island('-25%')} لحد 2026-12-31`);
  expect(formatMoney(-5_000, 'ar')).toBe(`${island('-5,000')} ج.م`);
  expect(formatMoney(-2_500_000, 'ar', true)).toBe(`${island('-2.5')} مليون ج.م`);
  expect(formatMoney(5_000, 'ar')).toBe('5,000 ج.م');
});
