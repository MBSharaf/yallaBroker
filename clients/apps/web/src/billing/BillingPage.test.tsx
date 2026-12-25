import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  developerAds,
  BillingAudienceType,
  CompanyStatus,
  CompanyType,
  PaymentTransactionStatus,
  ProjectStatus,
  SubscriptionStatus,
  VisibilityMode,
  api,
  billingApi,
  type BillingRegionalCatalog,
  type CurrentUser,
  type PaymentTransaction,
  type Project,
  type TenantSubscription,
} from '@yallabroker/core';
import { LocaleProvider, ToastProvider } from '@yallabroker/ui';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import { NewAdPage } from '../ads/NewAdPage';
import { BillingPage } from './BillingPage';
import { BillingReturnPage } from './BillingReturnPage';

const BROKERAGE_USER: CurrentUser = {
  userId: 'u-brok-1',
  email: 'owner@brok.eg',
  fullName: 'Nadia Hassan',
  actorType: 1,
  companyId: 'c-brok-1',
  companyName: 'Nile Brokerage',
  companyType: CompanyType.Brokerage,
  companyStatus: CompanyStatus.Approved,
  isCompanyOwner: true,
  isPlatformVip: false,
  platformRole: null,
  emailConfirmed: true,
  mfaEnabled: false,
};

const EG_CATALOG: BillingRegionalCatalog = {
  resolvedRegion: 'EG',
  currencyCode: 'EGP',
  currencySymbol: 'EGP',
  isGeoLocked: true,
  resolutionSource: 'KycCompanyCountry',
  developerPlans: [],
  brokeragePlans: [
    {
      planCode: 'BRK_VIP',
      audienceType: BillingAudienceType.Brokerage,
      nameEn: 'VIP',
      nameAr: 'VIP',
      descriptionEn: '40 seats + 48h Early Access.',
      descriptionAr: '40 مقعداً + إطلاق مبكر 48 ساعة.',
      includedSeats: 40,
      startsAt: false,
      isHighlighted: true,
      grantsPlatformVip: true,
      features: ['48h Platform VIP Early Access'],
      regionCode: 'EG',
      currencyCode: 'EGP',
      displayOriginalAmount: 15_200,
      actualAmount: 11_400,
      marketingDiscountBadge: '-25%',
    },
  ],
  addOns: [],
  launchBoosts: [],
};

afterEach(() => {
  vi.restoreAllMocks();
});

it('renders KYC-locked BillingPage and posts Paymob checkout with ZERO client-side amount or currency fields', async () => {
  vi.spyOn(billingApi, 'getPricing').mockResolvedValueOnce(EG_CATALOG);
  vi.spyOn(billingApi, 'getSubscription').mockResolvedValueOnce({
    id: 'sub-1',
    planCode: 'BRK_PRO',
    regionCode: 'EG',
    currencyCode: 'EGP',
    lockedActualAmount: 3_400,
    status: SubscriptionStatus.Active,
    currentPeriodStartUtc: '2026-12-01T00:00:00Z',
    currentPeriodEndUtc: '2027-01-01T00:00:00Z',
    autoRenew: true,
    extraSeatsPurchased: 2,
    extraAiMessagesBalance: 0,
    grantsPlatformVip: false,
  });
  vi.spyOn(billingApi, 'listTransactions').mockResolvedValueOnce({
    items: [],
    totalCount: 0,
    page: 1,
    pageSize: 20,
    hasNextPage: false,
  });

  const postSpy = vi.spyOn(api, 'post').mockResolvedValueOnce({
    transactionId: 'tx-eg-vip-1',
    planCode: 'BRK_VIP',
    regionCode: 'EG',
    currencyCode: 'EGP',
    amountCents: 1_140_000,
    paymobIntentionId: 'pi_sandbox_1',
    checkoutUrl: 'https://accept.paymob.com/unifiedcheckout/?clientSecret=sec_1',
    isSandbox: true,
  });

  // Prevent JSDOM navigation throw when window.location.assign is invoked
  const assignMock = vi.fn();
  Object.defineProperty(window, 'location', {
    value: { ...window.location, assign: assignMock },
    writable: true,
  });

  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <LocaleProvider>
        <ToastProvider>
        <MemoryRouter initialEntries={['/portal/billing']}>
          <Routes>
            <Route element={<Outlet context={BROKERAGE_USER} />}>
              <Route path="/portal/billing" element={<BillingPage />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </ToastProvider>
      </LocaleProvider>
    </QueryClientProvider>,
  );

  expect(await screen.findByText(/from your company papers/)).toBeVisible();
  expect(screen.getByText(/EGP\s*11,400/)).toBeVisible();
  expect(screen.getByText(/EGP\s*15,200/).closest('s')).not.toBeNull();

  await userEvent.click(screen.getByRole('button', { name: 'Choose this plan: VIP' }));

  await waitFor(() => expect(postSpy).toHaveBeenCalledOnce());
  const [endpoint, body] = postSpy.mock.calls[0] as [string, Record<string, unknown>];
  expect(endpoint).toBe('/billing/paymob/checkout');
  expect(body.planCode).toBe('BRK_VIP');
  expect(body.quantity).toBe(1);
  // SECURITY: Verify ZERO client-side amount, currency, or discount fields exist in the checkout payload!
  expect(body).not.toHaveProperty('amount');
  expect(body).not.toHaveProperty('amountCents');
  expect(body).not.toHaveProperty('currency');
  expect(body).not.toHaveProperty('currencyCode');
  expect(body).not.toHaveProperty('discount');
  expect(assignMock).toHaveBeenCalledWith(
    'https://accept.paymob.com/unifiedcheckout/?clientSecret=sec_1',
  );
});

it('BillingReturnPage ignores URL query params and verifies status strictly via server polling + sandbox webhook', async () => {
  const pendingTx: PaymentTransaction = {
    id: 'tx-poll-1',
    planCode: 'BRK_VIP',
    quantity: 1,
    regionCode: 'EG',
    currencyCode: 'EGP',
    expectedAmountCents: 1_140_000,
    paidAmountCents: null,
    status: PaymentTransactionStatus.Pending,
    paymobIntentionId: 'pi_sandbox_poll',
    paymobTransactionId: null,
    failureReason: null,
    createdAtUtc: '2026-12-22T02:00:00Z',
    completedAtUtc: null,
  };
  const settledTx: PaymentTransaction = {
    ...pendingTx,
    status: PaymentTransactionStatus.Succeeded,
    paidAmountCents: 1_140_000,
    paymobTransactionId: '9001122',
    completedAtUtc: '2026-12-22T02:00:10Z',
  };

  vi.spyOn(billingApi, 'getTransactionById')
    .mockResolvedValueOnce(pendingTx)
    .mockResolvedValueOnce(settledTx);
  const sandboxSpy = vi.spyOn(billingApi, 'sandboxComplete').mockResolvedValueOnce({
    processed: true,
    duplicateIgnored: false,
    transactionId: 'tx-poll-1',
    status: 'Succeeded',
  });

  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <LocaleProvider>
        <ToastProvider>
        <MemoryRouter initialEntries={['/billing/success?tx=tx-poll-1&success=true&sandbox=1']}>
          <Routes>
            <Route path="/billing/success" element={<BillingReturnPage mode="success" />} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
      </LocaleProvider>
    </QueryClientProvider>,
  );

  // Even though URL has ?success=true, UI MUST stay Pending until server reports Succeeded!
  expect(await screen.findByRole('heading', { name: 'We are checking the payment' })).toBeVisible();

  await userEvent.click(screen.getByRole('button', { name: 'Go on without paying' }));
  await waitFor(() => expect(sandboxSpy).toHaveBeenCalledWith('tx-poll-1'));
  expect(await screen.findByRole('heading', { name: 'The payment arrived' })).toBeVisible();
});

const DEVELOPER_USER: CurrentUser = { ...BROKERAGE_USER, companyId: 'c-dev-1', companyType: CompanyType.Developer };

const NO_TRANSACTIONS = { items: [], totalCount: 0, page: 1, pageSize: 20, hasNextPage: false };

const SUBSCRIPTION: TenantSubscription = {
  id: 'sub-2',
  planCode: 'DEV_GROWTH',
  regionCode: 'EG',
  currencyCode: 'EGP',
  lockedActualAmount: 9_900,
  status: SubscriptionStatus.Expired,
  currentPeriodStartUtc: '2026-11-01T00:00:00Z',
  currentPeriodEndUtc: '2026-12-01T00:00:00Z',
  autoRenew: false,
  extraSeatsPurchased: 0,
  extraAiMessagesBalance: 0,
  grantsPlatformVip: false,
};

const project = (id: string, name: string, visibilityMode: number, status: number = ProjectStatus.Published) =>
  ({ id, name, visibilityMode, status }) as Project;

function renderPortal(path: string, user: CurrentUser) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <LocaleProvider>
        <ToastProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route element={<Outlet context={user} />}>
              <Route path="/portal/billing" element={<BillingPage />} />
              <Route path="/portal/ads/new" element={<NewAdPage />} />
            </Route>
            <Route path="/billing/success" element={<BillingReturnPage mode="success" />} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
      </LocaleProvider>
    </QueryClientProvider>,
  );
}

it('sells a Launch Boost only for a chosen project that every brokerage can see', async () => {
  const [plan] = EG_CATALOG.brokeragePlans;
  if (!plan) throw new Error('fixture has no plan');
  const boost = { ...plan, planCode: 'BOOST_7D', audienceType: BillingAudienceType.LaunchBoost, nameEn: 'Boost 7 days' };
  vi.spyOn(billingApi, 'getPricing').mockResolvedValue({ ...EG_CATALOG, brokeragePlans: [], launchBoosts: [boost] });
  vi.spyOn(billingApi, 'getSubscription').mockResolvedValue(null);
  vi.spyOn(billingApi, 'listTransactions').mockResolvedValue(NO_TRANSACTIONS);
  vi.spyOn(developerAds, 'reach').mockResolvedValue({ followingCompanies: 1, followingBrokers: 4, reachableBrokers: 9 });
  vi.spyOn(api, 'get').mockResolvedValue([
    project('p-1', 'Palm One', VisibilityMode.Public),
    project('p-2', 'Private Two', VisibilityMode.MyVipPartnersOnly),
    project('p-3', 'Draft Three', VisibilityMode.Public, ProjectStatus.Draft),
  ]);
  const checkout = vi.spyOn(billingApi, 'createPaymobCheckout').mockRejectedValue(new Error('stop here'));
  renderPortal('/portal/ads/new', DEVELOPER_USER);

  await userEvent.click(await screen.findByRole('button', { name: 'Palm One' }));
  expect(screen.queryByRole('button', { name: 'Private Two' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Draft Three' })).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'Continue to payment' }));
  await waitFor(() => expect(checkout).toHaveBeenCalledWith({ planCode: 'BOOST_7D', quantity: 1, targetProjectId: 'p-1' }));
});

it('says an expired subscription has ended', async () => {
  vi.spyOn(billingApi, 'getPricing').mockResolvedValue(EG_CATALOG);
  vi.spyOn(billingApi, 'getSubscription').mockResolvedValue(SUBSCRIPTION);
  vi.spyOn(billingApi, 'listTransactions').mockResolvedValue(NO_TRANSACTIONS);
  vi.spyOn(api, 'get').mockResolvedValue([]);
  renderPortal('/portal/billing', DEVELOPER_USER);
  expect(await screen.findByText(/DEV_GROWTH ended on/)).toBeVisible();
});

it('shows a refunded payment as refunded, not as pending', async () => {
  vi.spyOn(billingApi, 'getTransactionById').mockResolvedValue({
    id: 'tx-9', planCode: 'DEV_GROWTH', quantity: 1, regionCode: 'EG', currencyCode: 'EGP',
    expectedAmountCents: 990_000, paidAmountCents: 990_000, status: PaymentTransactionStatus.Refunded,
    paymobIntentionId: 'pi_9', paymobTransactionId: '9', failureReason: null,
    createdAtUtc: '2026-12-01T00:00:00Z', completedAtUtc: '2026-12-01T00:01:00Z',
  });
  renderPortal('/billing/success?tx=tx-9', DEVELOPER_USER);
  expect(await screen.findByText('The money was returned')).toBeVisible();
});

it.each([
  [{ isStopped: true, worksUntilUtc: '2026-12-01T00:00:00Z' }, /Your account is paused/],
  [{ isStopped: false, worksUntilUtc: '2999-01-02T00:00:00Z' }, /You can keep working until/],
])('warns a developer without a running plan', async (state, warning) => {
  vi.spyOn(billingApi, 'getPricing').mockResolvedValue(EG_CATALOG);
  vi.spyOn(billingApi, 'getSubscription').mockResolvedValue(null);
  vi.spyOn(billingApi, 'listTransactions').mockResolvedValue(NO_TRANSACTIONS);
  vi.spyOn(api, 'get').mockImplementation((path: string) =>
    Promise.resolve(
      path === '/billing/usage'
        ? { planCode: 'DEV_STARTER', hasPaidPlan: false, maxSeats: 10, maxProjects: 2, monthlyAiMessages: 5_000, aiMessagesUsedThisMonth: 0, purchasedAiMessages: 0, usedSeats: 4, usedProjects: 1, ...state }
        : path.startsWith('/team/my-permissions')
          ? { dataScope: 1, isCompanyOwner: true, effectivePermissions: ['billing.manage'] }
          : [],
    ),
  );
  renderPortal('/portal/billing', DEVELOPER_USER);
  expect(await screen.findByText(warning)).toBeVisible();
  expect(screen.getByText('4 of 10')).toBeVisible();
  expect(screen.getByText('1 of 2')).toBeVisible();
});
