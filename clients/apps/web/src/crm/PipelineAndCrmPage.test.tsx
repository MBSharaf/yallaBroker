import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  CompanyType,
  crmApi,
  DealStatus,
  LeadStatus,
  marketplace,
} from '@yallabroker/core';
import { LocaleProvider, ToastProvider } from '@yallabroker/ui';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CrmLeadsPage } from './CrmLeadsPage';
import { PipelinePage } from './PipelinePage';

vi.mock('../portal/permissions', () => ({
  usePermissions: () => ({
    can: () => true,
  }),
}));

afterEach(() => {
  vi.restoreAllMocks();
});

function renderInPortal(ui: React.ReactNode, initialPath: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <LocaleProvider>
      <ToastProvider>
        <QueryClientProvider client={qc}>
          <MemoryRouter initialEntries={[initialPath]}>
            <Routes>
              <Route path="/portal/pipeline" element={ui} />
              <Route path="/portal/crm/leads" element={ui} />
              <Route path="/portal/crm/deals/:dealId" element={<div>Deal detail view</div>} />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>
      </ToastProvider>
    </LocaleProvider>,
  );
}

const sampleLeadSummary = {
  id: 'lead-1',
  referenceCode: 'CIL-20261221-A1B2C3',
  developerTenantId: 'dev-1',
  developerName: 'Palm Crest Developments',
  brokerageTenantId: 'brk-1',
  brokerageName: 'Nile Horizon Properties',
  brokerUserId: 'usr-brk-1',
  brokerDisplayName: 'Salma Adel',
  projectId: 'proj-1',
  projectName: 'Palm Lagoon',
  unitId: 'unit-1',
  unitCode: 'PL-101',
  customerFullName: 'Tarek El-Sayed',
  customerPhone: '+201001112233',
  customerEmail: 'tarek@example.com',
  customerBudget: 7_500_000,
  currencyCode: 'EGP',
  leadSource: 'Broker Network',
  submittedAtUtc: '2026-12-21T10:00:00Z',
  status: LeadStatus.Accepted,
  canBrokerEditCoreFields: false,
  rejectionReason: null,
  updateRequestMessage: null,
  assignedEmployeeUserId: 'usr-dev-1',
  assignedEmployeeDisplayName: 'Karim Mansour',
  convertedDealId: null,
  lastNotePreview: 'Client ready for viewing',
  lastActivityAtUtc: '2026-12-21T10:30:00Z',
  rowVersion: 'AQ==',
};

describe('Phase 13 Web CRM & My Business Pipeline', () => {
  it('renders Brokerage My Business Pipeline with KPIs, locked-core banner, and CIL receipt modal', async () => {
    vi.spyOn(crmApi, 'pipeline').mockResolvedValue({
      totalLeads: 4,
      pendingLeads: 1,
      acceptedLeads: 2,
      totalDeals: 2,
      activeDeals: 1,
      reservedOrContractedDeals: 1,
      soldDeals: 1,
      totalSoldValue: 14_200_000,
      leads: {
        items: [sampleLeadSummary],
        page: 1,
        pageSize: 50,
        totalCount: 1,
        hasNextPage: false,
      },
      deals: {
        items: [
          {
            id: 'deal-1',
            dealReference: 'DL-20261221-D99999',
            leadId: 'lead-1',
            leadReferenceCode: 'CIL-20261221-A1B2C3',
            developerTenantId: 'dev-1',
            developerName: 'Palm Crest Developments',
            brokerageTenantId: 'brk-1',
            brokerageName: 'Nile Horizon Properties',
            brokerUserId: 'usr-brk-1',
            brokerDisplayName: 'Salma Adel',
            projectId: 'proj-1',
            projectName: 'Palm Lagoon',
            unitId: 'unit-1',
            unitCode: 'PL-101',
            customerFullName: 'Tarek El-Sayed',
            customerPhone: '+201001112233',
            dealValue: 7_500_000,
            currencyCode: 'EGP',
            disclosedCommissionNote: null,
            status: DealStatus.Reserved,
            statusReason: null,
            responsibleEmployeeUserId: 'usr-dev-1',
            responsibleEmployeeDisplayName: 'Karim Mansour',
            reservedAtUtc: '2026-12-21T11:00:00Z',
            contractedAtUtc: null,
            closedAtUtc: null,
            lastNotePreview: 'Unit reserved',
            lastActivityAtUtc: '2026-12-21T11:00:00Z',
            createdAtUtc: '2026-12-21T10:40:00Z',
            rowVersion: 'Ag==',
          },
        ],
        page: 1,
        pageSize: 50,
        totalCount: 1,
        hasNextPage: false,
      },
    });

    vi.spyOn(crmApi, 'getLead').mockResolvedValue({
      summary: sampleLeadSummary,
      notes: [
        {
          id: 'note-1',
          authorUserId: 'usr-brk-1',
          authorDisplayName: 'Salma Adel',
          authorCompanyType: CompanyType.Brokerage,
          content: 'Client ready for viewing this Friday.',
          isInternal: false,
          createdAtUtc: '2026-12-21T10:15:00Z',
        },
      ],
      history: [
        {
          id: 'hist-1',
          actorUserId: 'usr-brk-1',
          actorDisplayName: 'Salma Adel',
          actorCompanyType: CompanyType.Brokerage,
          eventType: 'LEAD_REGISTERED',
          fromStatus: null,
          toStatus: LeadStatus.Pending,
          summary: 'Registered client (CIL-20261221-A1B2C3).',
          occurredAtUtc: '2026-12-21T10:00:00Z',
        },
      ],
    });
    vi.spyOn(marketplace, 'developers').mockResolvedValue({
      items: [],
      page: 1,
      pageSize: 30,
      totalCount: 0,
    });

    renderInPortal(<PipelinePage />, '/portal/pipeline');

    await waitFor(() => expect(screen.getByText('My Business Pipeline')).toBeTruthy());
    expect(screen.getAllByText('CIL-20261221-A1B2C3').length).toBeGreaterThan(0);
    await waitFor(() =>
      expect(
        screen.getByText('Core client fields are locked after developer decision. You can still post follow-up notes.'),
      ).toBeTruthy(),
    );
    expect(screen.getByText('Client ready for viewing this Friday.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Register Lead \(CIL\)/i }));
    await waitFor(() => expect(screen.getByText('Register Client (CIL)')).toBeTruthy());
  });

  it('renders Developer CRM Leads with sovereignty notice and Internal Only note badge', async () => {
    vi.spyOn(crmApi, 'listLeads').mockResolvedValue({
      items: [sampleLeadSummary],
      page: 1,
      pageSize: 50,
      totalCount: 1,
      hasNextPage: false,
    });
    vi.spyOn(crmApi, 'getLead').mockResolvedValue({
      summary: sampleLeadSummary,
      notes: [
        {
          id: 'note-secret',
          authorUserId: 'usr-dev-1',
          authorDisplayName: 'Karim Mansour',
          authorCompanyType: CompanyType.Developer,
          content: 'INTERNAL FLOOR PRICE MARGIN: 5% max discount.',
          isInternal: true,
          createdAtUtc: '2026-12-21T10:25:00Z',
        },
      ],
      history: [],
    });

    renderInPortal(<CrmLeadsPage />, '/portal/crm/leads');

    await waitFor(() =>
      expect(
        screen.getByText('Developer Sovereignty: your company decides every lead acceptance, deal stage, and commission term.'),
      ).toBeTruthy(),
    );
    await waitFor(() => expect(screen.getByText('INTERNAL FLOOR PRICE MARGIN: 5% max discount.')).toBeTruthy());
    expect(screen.getByText('Internal Only')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Convert to Deal/i })).toBeTruthy();
  });
});
