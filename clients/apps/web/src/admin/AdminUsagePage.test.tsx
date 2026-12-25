import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { adminBillingApi, CompanyPlanState, CompanyType, type CompanyUsageRow } from '@yallabroker/core';
import { LocaleProvider, ToastProvider } from '@yallabroker/ui';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import { AdminUsagePage } from './AdminUsagePage';

afterEach(() => {
  vi.restoreAllMocks();
});

const DEVELOPER: CompanyUsageRow = {
  companyId: 'c-1', companyName: 'Palm Crest', companyType: CompanyType.Developer, planCode: 'DEV_STARTER', planNameEn: 'Starter', planNameAr: 'بداية',
  state: CompanyPlanState.Paid, monthlyAmount: 11_400, currencyCode: 'EGP', endsAtUtc: '2027-01-10T00:00:00Z',
  usedSeats: 4, maxSeats: 10, addedSeats: 3, usedProjects: 2, maxProjects: 2, addedProjects: 1, aiMessages: 1_250, monthlyAiMessages: 5_000, purchasedAiMessages: 700,
};
const BROKERAGE: CompanyUsageRow = {
  ...DEVELOPER, companyId: 'c-2', companyName: 'Nile Brokers', companyType: CompanyType.Brokerage, planCode: 'BRK_FREE', planNameEn: 'Free', planNameAr: 'مجانية',
  state: CompanyPlanState.Free, monthlyAmount: null, currencyCode: null, endsAtUtc: null, usedSeats: 1, maxSeats: 5, addedSeats: 0, usedProjects: 0, maxProjects: null, addedProjects: 0,
  aiMessages: 0, monthlyAiMessages: null, purchasedAiMessages: 0,
};

it('shows what each company used, and asks the server again for another month, kind and status', async () => {
  const load = vi.spyOn(adminBillingApi, 'companyUsage').mockResolvedValue({ items: [DEVELOPER, BROKERAGE], page: 1, pageSize: 25, totalCount: 2, hasNextPage: false });
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <LocaleProvider>
        <ToastProvider>
          <MemoryRouter>
            <AdminUsagePage />
          </MemoryRouter>
        </ToastProvider>
      </LocaleProvider>
    </QueryClientProvider>,
  );

  const developer = within((await screen.findByRole('link', { name: /Palm Crest/ })).closest('tr') as HTMLElement);
  expect(developer.getByText('4 of 10')).toBeVisible();
  expect(developer.getByText('3 added')).toBeVisible();
  expect(developer.getByText('At the limit')).toBeVisible();
  expect(developer.getByText('1,250 of 5,000')).toBeVisible();
  expect(developer.getByText('700 extra left')).toBeVisible();
  const brokerage = within(screen.getByRole('link', { name: /Nile Brokers/ }).closest('tr') as HTMLElement);
  expect(brokerage.getByText('1 of 5')).toBeVisible();
  expect(brokerage.queryByText(/no limit/i)).toBeNull();

  await userEvent.click(screen.getByRole('button', { name: 'Stopped' }));
  await userEvent.selectOptions(screen.getByLabelText('Kind of company'), 'Developers');
  await waitFor(() => expect(load).toHaveBeenLastCalledWith(expect.objectContaining({ state: CompanyPlanState.Stopped, type: CompanyType.Developer, page: 1 })));
});
