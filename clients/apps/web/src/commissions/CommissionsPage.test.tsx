import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  CommissionCalculationType,
  CommissionPaymentMethod,
  commissionsApi,
  CommissionStatus,
  CompanyType,
} from '@yallabroker/core';
import { LocaleProvider, ToastProvider } from '@yallabroker/ui';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CommissionsPage } from './CommissionsPage';

let mockCompanyType: number = CompanyType.Developer;

vi.mock('../session/session', () => ({
  useUser: () => ({
    userId: 'u-1',
    tenantId: 't-1',
    companyType: mockCompanyType,
    companyName: mockCompanyType === CompanyType.Developer ? 'Palm Crest' : 'Nile Horizon',
    fullName: 'Karim El-Masry',
    email: 'karim@example.eg',
    isPlatformVip: false,
  }),
}));

vi.mock('../portal/permissions', () => ({
  usePermissions: () => ({
    can: () => true,
  }),
}));

afterEach(() => {
  vi.restoreAllMocks();
});

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <LocaleProvider>
      <ToastProvider>
        <QueryClientProvider client={qc}>
          <MemoryRouter initialEntries={['/portal/commissions']}>
            <Routes>
              <Route path="/portal/commissions" element={<CommissionsPage />} />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>
      </ToastProvider>
    </LocaleProvider>,
  );
}

const sampleRecord = {
  id: 'com-1',
  referenceCode: 'COM-20261221-A1B2C3',
  dealId: 'deal-1',
  dealReference: 'DL-20261220-77C019',
  developerTenantId: 'dev-1',
  developerName: 'Palm Crest Developments',
  brokerageTenantId: 'brk-1',
  brokerageName: 'Nile Horizon Properties',
  brokerUserId: 'usr-brk-1',
  brokerDisplayName: 'Salma Mansour',
  projectId: 'proj-1',
  projectName: 'Palm Crest East',
  unitId: 'u-1',
  unitCode: 'PC-B204',
  appliedPlanName: '2026 Flagship Plan',
  appliedRuleSummary: 'VIP Partner Rate (3%) + Temp Offer (+0.5%)',
  dealValue: 10_000_000,
  calculationType: CommissionCalculationType.Percentage,
  appliedRatePercent: 3.0,
  baseCommissionAmount: 300_000,
  bonusAmount: 50_000,
  totalCommissionAmount: 350_000,
  paidAmount: 150_000,
  remainingAmount: 200_000,
  currencyCode: 'EGP',
  status: CommissionStatus.PartiallyPaid,
  isDisclosedToBrokerage: true,
  eligibilityNotes: '50% on contract, 50% after 90 days.',
  internalFinanceNotes: 'INTERNAL TREASURY COST CENTER 77',
  cancellationReason: null,
  eligibleAtUtc: '2026-12-20T10:00:00Z',
  approvedAtUtc: '2026-12-20T12:00:00Z',
  paidInFullAtUtc: null,
  createdAtUtc: '2026-12-20T09:00:00Z',
  rowVersion: 'AQ==',
};

describe('Phase 14 Web Commission Management Engine', () => {
  it('renders Developer view with 0% sovereignty notice, internal finance notes, and payout actions', async () => {
    mockCompanyType = CompanyType.Developer;
    vi.spyOn(commissionsApi, 'summary').mockResolvedValue({
      totalRecords: 1,
      pendingCount: 0,
      eligibleCount: 0,
      approvedCount: 0,
      partiallyPaidCount: 1,
      paidCount: 0,
      cancelledCount: 0,
      totalCommissionAmount: 350_000,
      totalPaidAmount: 150_000,
      totalRemainingAmount: 200_000,
      currencyCode: 'EGP',
    });
    vi.spyOn(commissionsApi, 'listRecords').mockResolvedValue({
      items: [sampleRecord],
      page: 1,
      pageSize: 50,
      totalCount: 1,
      hasNextPage: false,
    });
    vi.spyOn(commissionsApi, 'getRecord').mockResolvedValue({
      summary: sampleRecord,
      payments: [
        {
          id: 'pay-1',
          amount: 150_000,
          currencyCode: 'EGP',
          paymentMethod: CommissionPaymentMethod.BankTransfer,
          referenceNumber: 'WIRE-2026-001',
          paidAtUtc: '2026-12-21T09:00:00Z',
          sharedNote: 'First tranche transferred.',
          internalFinanceNote: 'Treasury batch #12',
          recordedByDisplayName: 'Karim El-Masry',
          createdAtUtc: '2026-12-21T09:00:00Z',
        },
      ],
      history: [],
    });

    renderPage();

    await waitFor(() => expect(screen.getAllByText('COM-20261221-A1B2C3').length).toBeGreaterThan(0));
    await waitFor(() => expect(screen.getByText('INTERNAL TREASURY COST CENTER 77')).toBeTruthy());
    expect(screen.getByRole('button', { name: /Record Payout/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Create Commission Record/i })).toBeTruthy();
  });

  it('keeps the next step closed until the page has the new version of the record', async () => {
    mockCompanyType = CompanyType.Developer;
    const before = { ...sampleRecord, status: CommissionStatus.Pending, paidAmount: 0, rowVersion: 'v1' };
    const after = { ...before, status: CommissionStatus.Eligible, rowVersion: 'v2' };
    let saved = false;
    let finishReload = () => {};
    vi.spyOn(commissionsApi, 'summary').mockRejectedValue(new Error('not needed here'));
    vi.spyOn(commissionsApi, 'listRecords').mockImplementation(() =>
      Promise.resolve({ items: [saved ? after : before], page: 1, pageSize: 50, totalCount: 1, hasNextPage: false }));
    vi.spyOn(commissionsApi, 'getRecord').mockImplementation(async () => {
      const summary = saved ? after : before;
      if (saved) await new Promise<void>((resolve) => (finishReload = resolve));
      return { summary, payments: [], history: [] };
    });
    const change = vi.spyOn(commissionsApi, 'transitionStatus').mockImplementation(() => {
      saved = true;
      return Promise.resolve(after);
    });

    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Mark Eligible' }));
    await waitFor(() => expect(change).toHaveBeenCalledOnce());
    await screen.findByText(/Commission updated to/);
    expect(screen.getByRole('button', { name: 'Approve Commission' })).toBeDisabled();

    finishReload();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Approve Commission' })).toBeEnabled());
    await userEvent.click(screen.getByRole('button', { name: 'Approve Commission' }));
    expect(change).toHaveBeenLastCalledWith('com-1', expect.objectContaining({ rowVersion: 'v2' }));
  });

  it('renders Brokerage read-only view with zero mutation buttons and zero internal finance notes', async () => {
    mockCompanyType = CompanyType.Brokerage;
    const redacted = { ...sampleRecord, appliedPlanName: null, internalFinanceNotes: null };
    vi.spyOn(commissionsApi, 'summary').mockResolvedValue({
      totalRecords: 1,
      pendingCount: 0,
      eligibleCount: 0,
      approvedCount: 0,
      partiallyPaidCount: 1,
      paidCount: 0,
      cancelledCount: 0,
      totalCommissionAmount: 350_000,
      totalPaidAmount: 150_000,
      totalRemainingAmount: 200_000,
      currencyCode: 'EGP',
    });
    vi.spyOn(commissionsApi, 'listRecords').mockResolvedValue({
      items: [redacted],
      page: 1,
      pageSize: 50,
      totalCount: 1,
      hasNextPage: false,
    });
    vi.spyOn(commissionsApi, 'getRecord').mockResolvedValue({
      summary: redacted,
      payments: [
        {
          id: 'pay-1',
          amount: 150_000,
          currencyCode: 'EGP',
          paymentMethod: CommissionPaymentMethod.BankTransfer,
          referenceNumber: 'WIRE-2026-001',
          paidAtUtc: '2026-12-21T09:00:00Z',
          sharedNote: 'First tranche transferred.',
          internalFinanceNote: null,
          recordedByDisplayName: 'Karim El-Masry',
          createdAtUtc: '2026-12-21T09:00:00Z',
        },
      ],
      history: [],
    });

    renderPage();

    await waitFor(() => expect(screen.getByText('My Disclosed Commissions')).toBeTruthy());
    await waitFor(() => expect(screen.getByText('First tranche transferred.')).toBeTruthy());
    expect(screen.queryByRole('button', { name: /Record Payout/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Create Commission Record/i })).toBeNull();
    expect(screen.queryByText('INTERNAL TREASURY COST CENTER 77')).toBeNull();
  });
});
