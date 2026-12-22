import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  BillingAudienceType,
  billingApi,
  type BillingRegionalCatalog,
} from '@yallabroker/core';
import { LocaleProvider } from '@yallabroker/ui';
import { MemoryRouter } from 'react-router';
import { expect, it, vi } from 'vitest';
import { Pricing } from './Pricing';

const SA_CATALOG: BillingRegionalCatalog = {
  resolvedRegion: 'SA',
  currencyCode: 'SAR',
  currencySymbol: 'SAR',
  isGeoLocked: false,
  resolutionSource: 'CdnHeader',
  developerPlans: [
    {
      planCode: 'DEV_STARTER',
      audienceType: BillingAudienceType.Developer,
      nameEn: 'Starter',
      nameAr: 'بداية',
      descriptionEn: 'Up to 2 projects, 10 staff seats.',
      descriptionAr: 'حتى مشروعين و10 موظفين.',
      includedSeats: 10,
      startsAt: false,
      isHighlighted: false,
      grantsPlatformVip: false,
      features: ['Up to 2 Projects', '0% Sales Commission'],
      regionCode: 'SA',
      currencyCode: 'SAR',
      displayOriginalAmount: 3_350,
      actualAmount: 2_500,
      marketingDiscountBadge: '-25%',
    },
  ],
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
      regionCode: 'SA',
      currencyCode: 'SAR',
      displayOriginalAmount: 2_650,
      actualAmount: 1_990,
      marketingDiscountBadge: '-25%',
    },
  ],
  addOns: [
    {
      planCode: 'ADDON_AI_5K',
      audienceType: BillingAudienceType.AddOn,
      nameEn: 'AI Agent Top-Up (5,000 msgs)',
      nameAr: 'شحن 5,000 رسالة مساعد ذكي',
      descriptionEn: '5,000 AI messages.',
      descriptionAr: '5,000 رسالة ذكاء اصطناعي.',
      includedSeats: null,
      startsAt: false,
      isHighlighted: false,
      grantsPlatformVip: false,
      features: ['5,000 AI Messages'],
      regionCode: 'SA',
      currencyCode: 'SAR',
      displayOriginalAmount: null,
      actualAmount: 350,
      marketingDiscountBadge: null,
    },
  ],
  launchBoosts: [
    {
      planCode: 'BOOST_WEEKLY',
      audienceType: BillingAudienceType.LaunchBoost,
      nameEn: 'Launch Boost — Weekly Featured + Push',
      nameAr: 'باقة أسبوعية',
      descriptionEn: '7-day Featured Slot + 1 Push.',
      descriptionAr: 'تثبيت أسبوع + إشعار إطلاق.',
      includedSeats: null,
      startsAt: false,
      isHighlighted: true,
      grantsPlatformVip: false,
      features: ['7-Day Featured Slot'],
      regionCode: 'SA',
      currencyCode: 'SAR',
      displayOriginalAmount: null,
      actualAmount: 6_000,
      marketingDiscountBadge: null,
    },
  ],
};

function renderPricing() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <LocaleProvider>
          <Pricing />
        </LocaleProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

it('shows the prices that the server sent, with the regular price crossed out', async () => {
  const spy = vi.spyOn(billingApi, 'getPricing').mockResolvedValue(SA_CATALOG);
  renderPricing();
  expect(screen.getByText('Loading the prices…')).toBeInTheDocument();

  expect(await screen.findByText('2,500')).toBeVisible();
  expect(screen.getByText('3,350').closest('s')).not.toBeNull();
  expect(screen.getByText('25% off')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Saudi' })).toHaveAttribute('aria-pressed', 'true');

  await userEvent.click(screen.getByRole('button', { name: 'Brokerages' }));
  expect(screen.getByRole('link', { name: 'Choose VIP' })).toHaveAttribute('href', '/apply?role=brokerage');
  expect(spy).toHaveBeenCalledOnce();
  await userEvent.click(screen.getByRole('button', { name: 'Developers' }));
});

it('says so when the server keeps its own country', async () => {
  vi.spyOn(billingApi, 'getPricing').mockResolvedValue(SA_CATALOG);
  renderPricing();
  await userEvent.click(await screen.findByRole('button', { name: 'UAE' }));
  expect(await screen.findByText('Prices follow the country you are in now: Saudi.')).toBeVisible();
  expect(screen.getByRole('button', { name: 'UAE' })).toHaveAttribute('aria-pressed', 'false');
});

it('offers another try when the prices cannot load', async () => {
  vi.spyOn(billingApi, 'getPricing').mockRejectedValueOnce(new Error('NETWORK')).mockResolvedValue(SA_CATALOG);
  renderPricing();
  await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('2,500')).toBeVisible();
});

it('offers a call when there are no plans', async () => {
  vi.spyOn(billingApi, 'getPricing').mockResolvedValue({ ...SA_CATALOG, developerPlans: [], brokeragePlans: [] });
  renderPricing();
  expect(await screen.findByRole('link', { name: 'Request a call' })).toHaveAttribute('href', '/call');
});
