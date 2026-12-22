import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  BillingAudienceType,
  billingApi,
  type BillingRegionalCatalog,
} from '@yallabroker/core';
import { LocaleProvider } from '@yallabroker/ui';
import { useState } from 'react';
import { MemoryRouter } from 'react-router';
import { expect, it, vi } from 'vitest';
import { landingCopy } from './copy';
import { Pricing } from './Pricing';
import type { PricingTab } from './useRegionalPricing';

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

  function Harness() {
    const [audience, setAudience] = useState<PricingTab>('developer');
    return (
      <Pricing copy={landingCopy.en.pricing} audience={audience} onAudience={setAudience} />
    );
  }

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <LocaleProvider>
          <Harness />
        </LocaleProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

it('shows loading skeleton, renders SA regional prices with -25% strikethrough anchor, and switches tabs without extra fetches', async () => {
  let resolvePlans!: (value: BillingRegionalCatalog) => void;
  const spy = vi.spyOn(billingApi, 'getPricing').mockImplementation(
    () =>
      new Promise<BillingRegionalCatalog>((resolve) => {
        resolvePlans = resolve;
      }),
  );

  renderPricing();

  // 1. Loading state
  expect(screen.getByRole('status')).toBeVisible();
  expect(screen.getByText('Loading regional plans…')).toBeInTheDocument();

  // 2. Success state (SA / SAR) — ActualAmount (2,500) + Strikethrough DisplayOriginalAmount (3,350)
  resolvePlans(SA_CATALOG);
  await waitFor(() => expect(screen.getByText(/Prices for Saudi Arabia \(SAR\)/)).toBeVisible());
  expect(screen.getByText(/SAR\s*2,500/)).toBeVisible();
  expect(screen.getByText(/SAR\s*3,350/).closest('s')).not.toBeNull();
  expect(screen.getByText('-25%')).toBeVisible();

  // Switch tab to Brokerages & Add-Ons without triggering another API call
  await userEvent.click(screen.getByRole('tab', { name: 'Brokerages' }));
  expect(await screen.findByText('Choose VIP')).toBeVisible();
  expect(screen.getByText(/SAR\s*1,990/)).toBeVisible();

  await userEvent.click(screen.getByRole('tab', { name: 'Add-Ons & Launch Boost' }));
  expect(await screen.findByText('AI Agent Top-Up (5,000 msgs)')).toBeVisible();
  expect(screen.getByText(/SAR\s*6,000/)).toBeVisible();
  expect(spy).toHaveBeenCalledOnce();
});

it('renders error state with retry button and recovers with International USD fallback', async () => {
  const spy = vi
    .spyOn(billingApi, 'getPricing')
    .mockRejectedValueOnce(new Error('NETWORK'))
    .mockResolvedValueOnce({
      resolvedRegion: 'INTL',
      currencyCode: 'USD',
      currencySymbol: '$',
      isGeoLocked: false,
      resolutionSource: 'InternationalUsdFallback',
      developerPlans: [
        {
          planCode: 'DEV_STARTER',
          audienceType: BillingAudienceType.Developer,
          nameEn: 'Starter',
          nameAr: 'بداية',
          descriptionEn: 'Up to 2 projects.',
          descriptionAr: 'حتى مشروعين.',
          includedSeats: 10,
          startsAt: false,
          isHighlighted: false,
          grantsPlatformVip: false,
          features: ['Up to 2 Projects'],
          regionCode: 'INTL',
          currencyCode: 'USD',
          displayOriginalAmount: 920,
          actualAmount: 690,
          marketingDiscountBadge: '-25%',
        },
      ],
      brokeragePlans: [],
      addOns: [],
      launchBoosts: [],
    });

  renderPricing();

  expect(await screen.findByRole('alert')).toBeVisible();

  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
  await waitFor(() => expect(screen.getByText('International Pricing (USD)')).toBeVisible());
  expect(screen.getByText('$690')).toBeVisible();
  expect(screen.getByText('$920').closest('s')).not.toBeNull();
  expect(spy).toHaveBeenCalledTimes(2);
});

it('renders empty state with apply CTA when no plans exist for the selected audience', async () => {
  vi.spyOn(billingApi, 'getPricing').mockResolvedValueOnce({
    resolvedRegion: 'EG',
    currencyCode: 'EGP',
    currencySymbol: 'EGP',
    isGeoLocked: false,
    resolutionSource: 'CdnHeader',
    developerPlans: [],
    brokeragePlans: [],
    addOns: [],
    launchBoosts: [],
  });

  renderPricing();

  expect(await screen.findByText('No subscription plans available right now')).toBeVisible();
  expect(screen.getByRole('link', { name: 'Apply for Access' })).toHaveAttribute(
    'href',
    '/apply?role=developer',
  );
});
