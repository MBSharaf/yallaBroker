import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { pricing, type RegionalPricingResponse } from '@yallabroker/core';
import { LocaleProvider } from '@yallabroker/ui';
import { useState } from 'react';
import { MemoryRouter } from 'react-router';
import { expect, it, vi } from 'vitest';
import { landingCopy } from './copy';
import { Pricing } from './Pricing';

const SA_CATALOG: RegionalPricingResponse = {
  detectedCountryCode: 'SA',
  resolvedCountryCode: 'SA',
  currency: 'SAR',
  isFallbackToDefault: false,
  plans: [
    {
      planCode: 'starter',
      audience: 'developer',
      displayNameEn: 'Starter',
      displayNameAr: 'بداية',
      amount: 900,
      regularAmount: 1200,
      currency: 'SAR',
      startsAt: false,
      isHighlighted: false,
      isFallbackPrice: false,
    },
    {
      planCode: 'vip',
      audience: 'brokerage',
      displayNameEn: 'VIP',
      displayNameAr: 'VIP',
      amount: 900,
      regularAmount: 1200,
      currency: 'SAR',
      startsAt: false,
      isHighlighted: true,
      isFallbackPrice: false,
    },
  ],
};

function renderPricing() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  function Harness() {
    const [audience, setAudience] = useState<'developer' | 'brokerage'>('developer');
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

it('shows loading skeleton, then renders Saudi regional prices and switches audience cleanly', async () => {
  let resolvePlans!: (value: RegionalPricingResponse) => void;
  const spy = vi.spyOn(pricing, 'getPlans').mockImplementation(
    () =>
      new Promise<RegionalPricingResponse>((resolve) => {
        resolvePlans = resolve;
      }),
  );

  renderPricing();

  // 1. Loading state
  expect(screen.getByRole('status')).toBeVisible();
  expect(screen.getByText('Loading regional plans…')).toBeInTheDocument();

  // 2. Success state (SA / SAR)
  resolvePlans(SA_CATALOG);
  await waitFor(() => expect(screen.getByText(/Prices for Saudi Arabia · SAR/)).toBeVisible());
  expect(screen.getByText(/SAR\s*900/)).toBeVisible();

  // Switch tab to Brokerages without triggering another API call
  await userEvent.click(screen.getByRole('tab', { name: 'Brokerages' }));
  expect(await screen.findByText('Choose VIP')).toBeVisible();
  expect(spy).toHaveBeenCalledOnce();
});

it('renders error state with retry button and recovers when retry succeeds', async () => {
  const spy = vi
    .spyOn(pricing, 'getPlans')
    .mockRejectedValueOnce(new Error('NETWORK'))
    .mockResolvedValueOnce({
      detectedCountryCode: 'FR',
      resolvedCountryCode: 'DEFAULT',
      currency: 'USD',
      isFallbackToDefault: true,
      plans: [
        {
          planCode: 'starter',
          audience: 'developer',
          displayNameEn: 'Starter',
          displayNameAr: 'بداية',
          amount: 240,
          regularAmount: 320,
          currency: 'USD',
          startsAt: false,
          isHighlighted: false,
          isFallbackPrice: true,
        },
      ],
    });

  renderPricing();

  const alert = await screen.findByRole('alert');
  expect(alert).toBeVisible();

  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
  await waitFor(() => expect(screen.getByText('International pricing · USD')).toBeVisible());
  expect(screen.getByText('$240')).toBeVisible();
  expect(spy).toHaveBeenCalledTimes(2);
});

it('renders empty state with apply call-to-action when no plans exist for the audience', async () => {
  vi.spyOn(pricing, 'getPlans').mockResolvedValueOnce({
    detectedCountryCode: 'EG',
    resolvedCountryCode: 'EG',
    currency: 'EGP',
    isFallbackToDefault: false,
    plans: [],
  });

  renderPricing();

  expect(await screen.findByText('No subscription plans available right now')).toBeVisible();
  expect(screen.getByRole('link', { name: 'Apply for Access' })).toHaveAttribute('href', '/apply?role=developer');
});
