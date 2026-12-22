import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  CompanyType,
  knowledgeApi,
  KnowledgeCategory,
  KnowledgeDocumentStatus,
  KnowledgeVisibilityMode,
  reportsApi,
} from '@yallabroker/core';
import { LocaleProvider, ToastProvider } from '@yallabroker/ui';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ReportsPage } from '../reports/ReportsPage';
import { KnowledgeCenterPage } from './KnowledgeCenterPage';

let mockCompanyType: number = CompanyType.Developer;
let mockCanExport = true;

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
    can: (perm: string) => (perm === 'reports.export' ? mockCanExport : true),
  }),
}));

afterEach(() => {
  vi.restoreAllMocks();
});

function renderAt(path: string, element: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <LocaleProvider>
      <ToastProvider>
        <QueryClientProvider client={qc}>
          <MemoryRouter initialEntries={[path]}>
            <Routes>
              <Route path={path} element={element} />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>
      </ToastProvider>
    </LocaleProvider>,
  );
}

const sampleDocSummary = {
  id: 'doc-1',
  developerTenantId: 'dev-1',
  developerName: 'Palm Crest Developments',
  title: 'Palm Crest East Official Brochure 2026',
  description: 'Updated master plan, floor plans, and 8-year payment schedule.',
  category: KnowledgeCategory.ProjectBrochure,
  projectId: 'proj-1',
  projectName: 'Palm Crest East',
  unitId: null,
  unitCode: null,
  visibilityMode: KnowledgeVisibilityMode.PublicApprovedBrokerages,
  status: KnowledgeDocumentStatus.Active,
  isAiSourceEnabled: true,
  languageCode: 'both',
  tagsCsv: 'brochure, payment-plan',
  faqQuestion: 'What is the down payment?',
  faqAnswerPreview: '10% down payment over 8 years.',
  currentVersionNumber: 2,
  currentFileName: 'palm-crest-brochure-v2.pdf',
  currentContentType: 'application/pdf',
  currentFileSizeBytes: 2_450_000,
  hasVerifiedFile: true,
  publishedAtUtc: '2026-12-20T10:00:00Z',
  createdAtUtc: '2026-12-18T10:00:00Z',
  updatedAtUtc: '2026-12-20T10:00:00Z',
};

describe('Phase 15 Web Knowledge Center & Enterprise Reports', () => {
  it('renders Developer Knowledge Center with AI Source controls and version history', async () => {
    mockCompanyType = CompanyType.Developer;
    vi.spyOn(knowledgeApi, 'listDeveloperDocuments').mockResolvedValue({
      items: [sampleDocSummary],
      page: 1,
      pageSize: 25,
      totalCount: 1,
      hasNextPage: false,
    });
    vi.spyOn(knowledgeApi, 'getDeveloperDocument').mockResolvedValue({
      summary: sampleDocSummary,
      faqAnswer: '10% down payment over 8 years with zero interest.',
      currentDownloadUrl: 'https://storage.local/v2.pdf',
      currentDownloadExpiresAtUtc: '2026-12-21T20:00:00Z',
      versions: [
        {
          id: 'ver-2',
          versionNumber: 2,
          changeNote: 'Updated Q4 payment schedule',
          fileName: 'palm-crest-brochure-v2.pdf',
          contentType: 'application/pdf',
          fileSizeBytes: 2_450_000,
          isFileVerified: true,
          textContentSnapshot: null,
          uploadedByDisplayName: 'Sara Admin',
          publishedAtUtc: '2026-12-20T10:00:00Z',
        },
      ],
      rowVersion: 'AQ==',
    });

    renderAt('/portal/knowledge', <KnowledgeCenterPage />);

    expect(await screen.findByText('Palm Crest East Official Brochure 2026')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText('Updated Q4 payment schedule')).toBeInTheDocument();
      expect(screen.getByText('Stop the assistant using it')).toBeInTheDocument();
    });
  });

  it('renders Brokerage Knowledge Library strictly read-only without Developer mutation buttons', async () => {
    mockCompanyType = CompanyType.Brokerage;
    vi.spyOn(knowledgeApi, 'listLibrary').mockResolvedValue({
      items: [sampleDocSummary],
      page: 1,
      pageSize: 25,
      totalCount: 1,
      hasNextPage: false,
    });
    vi.spyOn(knowledgeApi, 'getLibraryDocument').mockResolvedValue({
      summary: sampleDocSummary,
      faqAnswer: '10% down payment over 8 years.',
      currentDownloadUrl: 'https://storage.local/v2.pdf',
      currentDownloadExpiresAtUtc: '2026-12-21T20:00:00Z',
      versions: [],
      rowVersion: 'AQ==',
    });

    renderAt('/portal/knowledge', <KnowledgeCenterPage />);

    expect(await screen.findByText('Palm Crest East Official Brochure 2026')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText(/Download File/i)).toBeInTheDocument();
    });
    expect(screen.queryByText('Add a file or an answer')).not.toBeInTheDocument();
    expect(screen.queryByText('Stop the assistant using it')).not.toBeInTheDocument();
  });

  it('renders Developer Enterprise Reports live KPIs, WhatsApp effectiveness, and enforces reports.export permission', async () => {
    mockCompanyType = CompanyType.Developer;
    mockCanExport = false;

    vi.spyOn(reportsApi, 'getDeveloperReport').mockResolvedValue({
      developerTenantId: 'dev-1',
      companyName: 'Palm Crest',
      fromUtc: '2026-11-21T00:00:00Z',
      toUtc: '2026-12-21T00:00:00Z',
      appliedDataScope: 3,
      generatedAtUtc: '2026-12-21T18:00:00Z',
      inventory: {
        totalProjects: 3,
        publishedProjects: 3,
        totalUnits: 120,
        availableUnits: 74,
        reservedUnits: 18,
        soldUnits: 28,
        unavailableUnits: 0,
        publishedPostsInPeriod: 9,
        priceChangesInPeriod: 14,
        activeOffersCount: 4,
        privateVipPartnersCount: 6,
        projects: [
          {
            projectId: 'p-1',
            projectName: 'Palm Crest East',
            city: 'New Cairo',
            projectStatus: 2,
            visibilityMode: 1,
            totalUnits: 60,
            availableUnits: 34,
            reservedUnits: 10,
            soldUnits: 16,
            unavailableUnits: 0,
            minAvailablePrice: 5_400_000,
            totalSoldInventoryValue: 142_000_000,
            currencyCode: 'EGP',
            activeOffersCount: 2,
          },
        ],
      },
      crm: {
        totalLeadsInPeriod: 42,
        pendingLeads: 6,
        acceptedLeads: 18,
        rejectedLeads: 3,
        convertedLeads: 15,
        totalDealsInPeriod: 15,
        activeDeals: 7,
        reservedDeals: 4,
        soldDeals: 8,
        lostOrRejectedDeals: 0,
        totalPipelineValue: 86_000_000,
        closedSoldValue: 74_500_000,
        currencyCode: 'EGP',
        leadToDealConversionPercent: 35.7,
        dealWinRatePercent: 53.3,
        leadsByStatus: [],
        dealsByStatus: [],
        employeePerformance: [
          {
            userId: 'e-1',
            displayName: 'Tarek Hassan',
            assignedLeads: 19,
            acceptedLeads: 15,
            activeDeals: 4,
            soldDeals: 5,
            closedDealValue: 48_000_000,
            conversionRatePercent: 47.4,
          },
        ],
        topBrokerages: [],
        projectBreakdown: [],
      },
      commissions: {
        totalRecords: 8,
        pendingCount: 1,
        eligibleCount: 1,
        approvedCount: 2,
        partiallyPaidCount: 2,
        paidCount: 2,
        cancelledCount: 0,
        totalAccruedAmount: 2_100_000,
        totalPaidAmount: 950_000,
        totalRemainingAmount: 1_150_000,
        currencyCode: 'EGP',
      },
      chat: {
        conversationsInPeriod: 64,
        aiActiveCount: 38,
        waitingForHumanCount: 4,
        humanActiveCount: 6,
        closedOrArchivedCount: 16,
        totalTakeoverEventsInPeriod: 14,
        aiMessagesInPeriod: 312,
        humanDeveloperMessagesInPeriod: 58,
        brokerMessagesInPeriod: 290,
        humanTakeoverRatePercent: 21.9,
      },
      whatsAppEffectiveness: {
        totalBroadcastsGenerated: 18,
        totalTeaserClicks: 245,
        totalLeadsInPeriod: 42,
        overallClickToLeadRatePercent: 17.1,
        byProject: [
          {
            projectId: 'p-1',
            projectName: 'Palm Crest East',
            broadcastsGenerated: 11,
            teaserClicks: 168,
            leadsGenerated: 29,
            clickToLeadRatePercent: 17.3,
          },
        ],
      },
      knowledge: {
        totalDocuments: 14,
        activeDocuments: 12,
        aiEnabledDocuments: 9,
        publicDocuments: 8,
        vipRestrictedDocuments: 3,
        internalOnlyDocuments: 3,
      },
    });

    renderAt('/portal/reports', <ReportsPage />);

    expect(await screen.findByText('Tarek Hassan')).toBeInTheDocument();
    expect(screen.getByText('245')).toBeInTheDocument();
    expect(screen.queryByText('Download for Excel')).not.toBeInTheDocument();
  });
});
