import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import {
  marketplace,
  team,
  type MarketplaceProjectDetail,
} from '@yallabroker/core';
import { LocaleProvider, ToastProvider } from '@yallabroker/ui';
import { MemoryRouter, Route, Routes } from 'react-router';
import { expect, it, vi } from 'vitest';
import { MarketplaceProjectPage } from './MarketplaceProjectPage';
import { UpdatedNote } from './UpdatedNote';

const SUMMARY_ONLY_DETAIL: MarketplaceProjectDetail = {
  summary: {
    id: 'proj-summary',
    developerId: 'dev-1',
    developerName: 'Palm Hills',
    name: 'Hacienda Secret',
    type: 5,
    city: 'Matrouh',
    district: 'North Coast',
    coverImageUrl: null,
    deliveryDate: null,
    downPaymentPercent: 10,
    installmentYears: 8,
    visibilityMode: 2,
    earlyAccessEndsAtUtc: null,
    isPrivateVipAccess: false,
    isEarlyAccessActive: false,
    isSummaryOnly: true,
    fromPrice: 12_000_000,
    currencyCode: 'EGP',
    availableUnitsCount: null,
    activeOfferCount: 0,
    updatedAtUtc: '2026-12-21T10:00:00Z',
  },
  description: 'Coastal luxury residences',
  facilities: 'Private beach',
  developerAbout: 'Leading Egyptian developer',
  developerWebsite: 'https://example.eg',
  developerPhone: null,
  developerEmail: null,
  assets: [],
  offers: [],
  units: [],
  summaryOnlyModels: [
    {
      unitType: 8,
      bedrooms: 3,
      minAreaSqm: 150,
      maxAreaSqm: 210,
      fromPrice: 12_000_000,
      currencyCode: 'EGP',
    },
  ],
};

it('renders Summary Only models without leaking exact counts or unit codes', async () => {
  vi.spyOn(team, 'myPermissions').mockResolvedValueOnce({
    dataScope: 3,
    isCompanyOwner: true,
    effectivePermissions: ['marketplace.view', 'marketplace.saved.manage'],
  });
  vi.spyOn(marketplace, 'project').mockResolvedValueOnce(SUMMARY_ONLY_DETAIL);
  vi.spyOn(marketplace, 'saved').mockResolvedValueOnce({ projects: [], units: [] });

  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <LocaleProvider>
        <ToastProvider>
          <MemoryRouter initialEntries={['/portal/marketplace/projects/proj-summary']}>
            <Routes>
              <Route path="/portal/marketplace/projects/:projectId" element={<MarketplaceProjectPage />} />
            </Routes>
          </MemoryRouter>
        </ToastProvider>
      </LocaleProvider>
    </QueryClientProvider>,
  );

  await waitFor(() => expect(screen.getByText('Hacienda Secret')).toBeVisible());
  expect(screen.getByText('Summary Only')).toBeVisible();
  expect(screen.getByText('Available Unit Models (Summary Only)')).toBeVisible();
  expect(screen.queryByText('Available & Listed Units')).not.toBeInTheDocument();
});

it('tells a broker when the developer last changed a price', () => {
  const twoHoursAgo = new Date(Date.now() - 2 * 3_600_000).toISOString();
  render(<LocaleProvider><UpdatedNote at={twoHoursAgo} /></LocaleProvider>);
  expect(screen.getByText('Updated: 2 hours ago')).toHaveAttribute('datetime', twoHoursAgo);
});
