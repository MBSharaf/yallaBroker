import {
  KnowledgeCategory,
  KnowledgeDocumentStatus,
  KnowledgeVisibilityMode,
  type BrokerageEnterpriseReport,
  type DeveloperEnterpriseReport,
  type KnowledgeDocumentDetail,
} from '@yallabroker/core';
import type { DemoState } from './demoData';

const json = (data: unknown, status = 200) =>
  new Response(data === undefined ? null : JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const problem = (status: number, errorCode: string, detail: string) =>
  json({ status, title: errorCode, detail, errorCode, correlationId: 'demo-knw' }, status);

const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();

function createInitialDocs(): KnowledgeDocumentDetail[] {
  return [
    {
      summary: {
        id: 'knw-1',
        developerTenantId: 'c-palm-crest',
        developerName: 'Palm Crest Developments',
        title: 'Palm Crest East — Official Brochure & Master Plan 2026',
        description: 'Official 2026 architectural brochure, lagoon phases, delivery milestones, and standard 8-year payment plan.',
        category: KnowledgeCategory.ProjectBrochure,
        projectId: 'p-palm-crest',
        projectName: 'Palm Crest East',
        unitId: null,
        unitCode: null,
        visibilityMode: KnowledgeVisibilityMode.PublicApprovedBrokerages,
        status: KnowledgeDocumentStatus.Active,
        isAiSourceEnabled: true,
        languageCode: 'both',
        tagsCsv: 'brochure, new-cairo, payment-plan, 2026',
        faqQuestion: 'What are the standard down payment and delivery terms for Palm Crest East?',
        faqAnswerPreview: '10% down payment, equal installments over 8 years, delivery Q4 2028, maintenance deposit 8%.',
        currentVersionNumber: 2,
        currentFileName: 'Palm-Crest-East-Official-Brochure-v2.pdf',
        currentContentType: 'application/pdf',
        currentFileSizeBytes: 3_420_000,
        hasVerifiedFile: true,
        publishedAtUtc: ago(48),
        createdAtUtc: ago(96),
        updatedAtUtc: ago(12),
      },
      faqAnswer: '10% down payment, equal quarterly installments over 8 years, zero interest. Delivery is scheduled for Q4 2028 with an 8% maintenance deposit due 6 months prior to handover.',
      currentDownloadUrl: '#demo-knowledge-brochure-v2',
      currentDownloadExpiresAtUtc: ago(-1),
      versions: [
        {
          id: 'kver-2',
          versionNumber: 2,
          changeNote: 'Updated Q4 payment plan to 8 years equal installments',
          fileName: 'Palm-Crest-East-Official-Brochure-v2.pdf',
          contentType: 'application/pdf',
          fileSizeBytes: 3_420_000,
          isFileVerified: true,
          textContentSnapshot: null,
          uploadedByDisplayName: 'Karim El-Masry',
          publishedAtUtc: ago(12),
        },
        {
          id: 'kver-1',
          versionNumber: 1,
          changeNote: 'Initial Phase 1 launch brochure',
          fileName: 'Palm-Crest-East-Brochure-v1.pdf',
          contentType: 'application/pdf',
          fileSizeBytes: 2_980_000,
          isFileVerified: true,
          textContentSnapshot: null,
          uploadedByDisplayName: 'Karim El-Masry',
          publishedAtUtc: ago(96),
        },
      ],
      rowVersion: 'AQ==',
    },
    {
      summary: {
        id: 'knw-2',
        developerTenantId: 'c-palm-crest',
        developerName: 'Palm Crest Developments',
        title: 'VIP Partners Pre-Launch Lagoon Villas Price Sheet',
        description: 'Exclusive early-release lagoon villas pricing shared strictly with approved Private VIP Partners.',
        category: KnowledgeCategory.PriceList,
        projectId: 'p-palm-crest',
        projectName: 'Palm Crest East',
        unitId: null,
        unitCode: null,
        visibilityMode: KnowledgeVisibilityMode.MyVipPartnersOnly,
        status: KnowledgeDocumentStatus.Active,
        isAiSourceEnabled: true,
        languageCode: 'both',
        tagsCsv: 'vip, villas, price-list',
        faqQuestion: 'Are lagoon villas eligible for the 5% cash launch discount?',
        faqAnswerPreview: 'Yes — VIP partner reservations closed within 14 days receive 5% instant cash-back discount.',
        currentVersionNumber: 1,
        currentFileName: 'VIP-Lagoon-Villas-Prices-v1.xlsx',
        currentContentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        currentFileSizeBytes: 412_000,
        hasVerifiedFile: true,
        publishedAtUtc: ago(18),
        createdAtUtc: ago(18),
        updatedAtUtc: ago(18),
      },
      faqAnswer: 'Yes — VIP partner reservations closed within 14 days receive 5% instant launch discount plus priority corner view allocation.',
      currentDownloadUrl: '#demo-vip-price-sheet',
      currentDownloadExpiresAtUtc: ago(-1),
      versions: [
        {
          id: 'kver-3',
          versionNumber: 1,
          changeNote: 'VIP Phase 2 release price list',
          fileName: 'VIP-Lagoon-Villas-Prices-v1.xlsx',
          contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          fileSizeBytes: 412_000,
          isFileVerified: true,
          textContentSnapshot: null,
          uploadedByDisplayName: 'Karim El-Masry',
          publishedAtUtc: ago(18),
        },
      ],
      rowVersion: 'AQ==',
    },
    {
      summary: {
        id: 'knw-3',
        developerTenantId: 'c-palm-crest',
        developerName: 'Palm Crest Developments',
        title: 'Internal Sales Negotiation & Floor Margin Playbook (Confidential)',
        description: 'Developer internal approval thresholds for custom installment extensions. Hidden from brokerages and brokerage AI.',
        category: KnowledgeCategory.SalesGuideline,
        projectId: null,
        projectName: null,
        unitId: null,
        unitCode: null,
        visibilityMode: KnowledgeVisibilityMode.InternalOnly,
        status: KnowledgeDocumentStatus.Active,
        isAiSourceEnabled: false,
        languageCode: 'en',
        tagsCsv: 'internal, confidential, margin',
        faqQuestion: 'Maximum discretionary discount without CFO sign-off?',
        faqAnswerPreview: 'Up to 2% only with Sales Director approval; never disclose externally.',
        currentVersionNumber: 1,
        currentFileName: null,
        currentContentType: null,
        currentFileSizeBytes: null,
        hasVerifiedFile: false,
        publishedAtUtc: ago(72),
        createdAtUtc: ago(72),
        updatedAtUtc: ago(72),
      },
      faqAnswer: 'Up to 2% discretionary discount with Sales Director sign-off. Anything higher requires CFO written approval. Strictly internal.',
      currentDownloadUrl: null,
      currentDownloadExpiresAtUtc: null,
      versions: [
        {
          id: 'kver-4',
          versionNumber: 1,
          changeNote: 'Initial confidential sales playbook',
          fileName: null,
          contentType: null,
          fileSizeBytes: null,
          isFileVerified: true,
          textContentSnapshot: 'Confidential internal margin guidelines.',
          uploadedByDisplayName: 'Karim El-Masry',
          publishedAtUtc: ago(72),
        },
      ],
      rowVersion: 'AQ==',
    },
  ];
}

let docs: KnowledgeDocumentDetail[] = createInitialDocs();

export function resetDemoKnowledgeAndReports() {
  docs = createInitialDocs();
}

export function handleDemoKnowledgeAndReports(
  method: string,
  path: string,
  url: URL,
  state: DemoState,
  body: Record<string, unknown>,
): Response | null {
  const isDeveloper = state.persona === 'developer';
  const isBrokerage = state.persona === 'brokerage';

  // ===== Knowledge Center =====
  if (path === '/knowledge/developer/documents' && method === 'GET') {
    if (!isDeveloper) return problem(403, 'DEVELOPER_ONLY', 'Developers only.');
    const filtered = filterDocs(docs, url);
    return json({ items: filtered.map((d) => d.summary), page: 1, pageSize: 25, totalCount: filtered.length, hasNextPage: false });
  }

  if (path === '/knowledge/developer/documents' && method === 'POST') {
    if (!isDeveloper) return problem(403, 'DEVELOPER_ONLY', 'Developers only.');
    const id = `knw-${Date.now()}`;
    const now = new Date().toISOString();
    const proj = state.projects.find((p) => p.id === body.projectId);
    const created: KnowledgeDocumentDetail = {
      summary: {
        id,
        developerTenantId: 'c-palm-crest',
        developerName: state.profile.companyName,
        title: String(body.title ?? 'New Knowledge Item'),
        description: body.description ? String(body.description) : null,
        category: Number(body.category ?? KnowledgeCategory.ProjectBrochure) as KnowledgeDocumentDetail['summary']['category'],
        projectId: proj?.id ?? null,
        projectName: proj?.name ?? null,
        unitId: null,
        unitCode: null,
        visibilityMode: Number(body.visibilityMode ?? KnowledgeVisibilityMode.PublicApprovedBrokerages) as KnowledgeDocumentDetail['summary']['visibilityMode'],
        status: Number(body.initialStatus ?? KnowledgeDocumentStatus.Active) as KnowledgeDocumentDetail['summary']['status'],
        isAiSourceEnabled: Boolean(body.isAiSourceEnabled),
        languageCode: String(body.languageCode ?? 'both'),
        tagsCsv: body.tagsCsv ? String(body.tagsCsv) : null,
        faqQuestion: body.faqQuestion ? String(body.faqQuestion) : null,
        faqAnswerPreview: body.faqAnswer ? String(body.faqAnswer).slice(0, 200) : null,
        currentVersionNumber: body.faqAnswer ? 1 : 0,
        currentFileName: null,
        currentContentType: null,
        currentFileSizeBytes: null,
        hasVerifiedFile: false,
        publishedAtUtc: now,
        createdAtUtc: now,
        updatedAtUtc: now,
      },
      faqAnswer: body.faqAnswer ? String(body.faqAnswer) : null,
      currentDownloadUrl: null,
      currentDownloadExpiresAtUtc: null,
      versions: body.faqAnswer
        ? [{
            id: `kver-${Date.now()}`,
            versionNumber: 1,
            changeNote: 'Initial content',
            fileName: null,
            contentType: null,
            fileSizeBytes: null,
            isFileVerified: true,
            textContentSnapshot: String(body.faqAnswer),
            uploadedByDisplayName: 'Karim El-Masry',
            publishedAtUtc: now,
          }]
        : [],
      rowVersion: 'AQ==',
    };
    docs = [created, ...docs];
    return json(created, 201);
  }

  const devDocMatch = /^\/knowledge\/developer\/documents\/([^/]+)$/.exec(path);
  if (devDocMatch) {
    if (!isDeveloper) return problem(403, 'DEVELOPER_ONLY', 'Developers only.');
    const id = devDocMatch[1];
    const found = docs.find((d) => d.summary.id === id);
    if (!found) return problem(404, 'KNOWLEDGE_DOC_NOT_FOUND', 'Document not found.');
    if (method === 'GET') return json(found);
    if (method === 'DELETE') {
      docs = docs.filter((d) => d.summary.id !== id);
      return new Response(null, { status: 204 });
    }
  }

  const aiToggleMatch = /^\/knowledge\/developer\/documents\/([^/]+)\/ai-source$/.exec(path);
  if (aiToggleMatch && method === 'PATCH') {
    if (!isDeveloper) return problem(403, 'DEVELOPER_ONLY', 'Developers only.');
    const found = docs.find((d) => d.summary.id === aiToggleMatch[1]);
    if (!found) return problem(404, 'KNOWLEDGE_DOC_NOT_FOUND', 'Document not found.');
    found.summary.isAiSourceEnabled = Boolean(body.isAiSourceEnabled);
    return json(found.summary);
  }

  const statusMatch = /^\/knowledge\/developer\/documents\/([^/]+)\/status$/.exec(path);
  if (statusMatch && method === 'PATCH') {
    if (!isDeveloper) return problem(403, 'DEVELOPER_ONLY', 'Developers only.');
    const found = docs.find((d) => d.summary.id === statusMatch[1]);
    if (!found) return problem(404, 'KNOWLEDGE_DOC_NOT_FOUND', 'Document not found.');
    found.summary.status = Number(body.status) as KnowledgeDocumentDetail['summary']['status'];
    return json(found.summary);
  }

  const textRevMatch = /^\/knowledge\/developer\/documents\/([^/]+)\/versions\/text$/.exec(path);
  if (textRevMatch && method === 'POST') {
    if (!isDeveloper) return problem(403, 'DEVELOPER_ONLY', 'Developers only.');
    const found = docs.find((d) => d.summary.id === textRevMatch[1]);
    if (!found) return problem(404, 'KNOWLEDGE_DOC_NOT_FOUND', 'Document not found.');
    const nextVer = found.summary.currentVersionNumber + 1;
    const now = new Date().toISOString();
    found.summary.currentVersionNumber = nextVer;
    found.faqAnswer = String(body.faqAnswer ?? '');
    found.summary.faqAnswerPreview = found.faqAnswer.slice(0, 200);
    if (body.faqQuestion) found.summary.faqQuestion = String(body.faqQuestion);
    found.versions.unshift({
      id: `kver-${Date.now()}`,
      versionNumber: nextVer,
      changeNote: String(body.changeNote ?? `v${nextVer}`),
      fileName: null,
      contentType: null,
      fileSizeBytes: null,
      isFileVerified: true,
      textContentSnapshot: found.faqAnswer,
      uploadedByDisplayName: 'Karim El-Masry',
      publishedAtUtc: now,
    });
    return json(found);
  }

  if (path === '/knowledge/library' && method === 'GET') {
    const visible = isDeveloper
      ? docs
      : docs.filter(
          (d) =>
            d.summary.status === KnowledgeDocumentStatus.Active &&
            d.summary.visibilityMode !== KnowledgeVisibilityMode.InternalOnly,
        );
    const filtered = filterDocs(visible, url);
    return json({ items: filtered.map((d) => d.summary), page: 1, pageSize: 25, totalCount: filtered.length, hasNextPage: false });
  }

  const libDocMatch = /^\/knowledge\/library\/([^/]+)$/.exec(path);
  if (libDocMatch && method === 'GET') {
    const found = docs.find((d) => d.summary.id === libDocMatch[1]);
    if (
      !found ||
      (isBrokerage &&
        (found.summary.visibilityMode === KnowledgeVisibilityMode.InternalOnly ||
          found.summary.status !== KnowledgeDocumentStatus.Active))
    ) {
      return problem(404, 'KNOWLEDGE_DOC_NOT_FOUND', 'Document not found.');
    }
    return json(found);
  }

  const dlMatch = /^\/knowledge\/library\/([^/]+)\/download$/.exec(path);
  if (dlMatch && method === 'GET') {
    const found = docs.find((d) => d.summary.id === dlMatch[1]);
    if (!found || !found.summary.hasVerifiedFile) {
      return problem(404, 'KNOWLEDGE_FILE_NOT_FOUND', 'No downloadable file.');
    }
    return json({
      documentId: found.summary.id,
      versionNumber: found.summary.currentVersionNumber,
      fileName: found.summary.currentFileName ?? 'brochure.pdf',
      contentType: found.summary.currentContentType ?? 'application/pdf',
      fileSizeBytes: found.summary.currentFileSizeBytes,
      downloadUrl: found.currentDownloadUrl ?? '#demo-download',
      expiresAtUtc: ago(-1),
    });
  }

  // ===== Enterprise Reports =====
  if (path === '/reports/developer' && method === 'GET') {
    if (!isDeveloper) return problem(403, 'DEVELOPER_ONLY', 'Developers only.');
    const now = new Date().toISOString();
    const report: DeveloperEnterpriseReport = {
      developerTenantId: 'c-palm-crest',
      companyName: state.profile.companyName,
      fromUtc: url.searchParams.get('fromUtc') ?? ago(24 * 30),
      toUtc: url.searchParams.get('toUtc') ?? now,
      appliedDataScope: 3,
      generatedAtUtc: now,
      inventory: {
        totalProjects: state.projects.length,
        publishedProjects: state.projects.filter((p) => p.status === 2).length,
        totalUnits: state.units.length,
        availableUnits: state.units.filter((u) => u.status === 1).length,
        reservedUnits: state.units.filter((u) => u.status === 2).length,
        soldUnits: state.units.filter((u) => u.status === 3).length,
        unavailableUnits: state.units.filter((u) => u.status === 4).length,
        publishedPostsInPeriod: state.posts.length,
        priceChangesInPeriod: 6,
        activeOffersCount: state.offers.filter((o) => o.isActive).length,
        privateVipPartnersCount: state.partners.length,
        projects: state.projects.map((p) => {
          const pu = state.units.filter((u) => u.projectId === p.id);
          return {
            projectId: p.id,
            projectName: p.name,
            city: p.city,
            projectStatus: p.status,
            visibilityMode: p.visibilityMode,
            totalUnits: pu.length,
            availableUnits: pu.filter((u) => u.status === 1).length,
            reservedUnits: pu.filter((u) => u.status === 2).length,
            soldUnits: pu.filter((u) => u.status === 3).length,
            unavailableUnits: pu.filter((u) => u.status === 4).length,
            minAvailablePrice: p.fromPrice,
            totalSoldInventoryValue: 26_800_000,
            currencyCode: 'EGP',
            activeOffersCount: state.offers.filter((o) => o.projectId === p.id && o.isActive).length,
          };
        }),
      },
      crm: {
        totalLeadsInPeriod: 28,
        pendingLeads: 5,
        acceptedLeads: 11,
        rejectedLeads: 2,
        convertedLeads: 10,
        totalDealsInPeriod: 10,
        activeDeals: 5,
        reservedDeals: 2,
        soldDeals: 3,
        lostOrRejectedDeals: 0,
        totalPipelineValue: 54_200_000,
        closedSoldValue: 26_800_000,
        currencyCode: 'EGP',
        leadToDealConversionPercent: 35.7,
        dealWinRatePercent: 30.0,
        leadsByStatus: [],
        dealsByStatus: [],
        employeePerformance: [
          { userId: 'u-dev-owner', displayName: 'Karim El-Masry', assignedLeads: 15, acceptedLeads: 12, activeDeals: 3, soldDeals: 2, closedDealValue: 18_400_000, conversionRatePercent: 40.0 },
          { userId: 'm-2', displayName: 'Nourhan Adel', assignedLeads: 13, acceptedLeads: 9, activeDeals: 2, soldDeals: 1, closedDealValue: 8_400_000, conversionRatePercent: 30.8 },
        ],
        topBrokerages: [
          { companyId: 'c-nile-horizon', companyName: 'Nile Horizon Properties', leadsCount: 16, dealsCount: 6, soldDealsCount: 2, closedDealValue: 18_400_000 },
          { companyId: 'c-cairo-key', companyName: 'Cairo Key Realty', leadsCount: 12, dealsCount: 4, soldDealsCount: 1, closedDealValue: 8_400_000 },
        ],
        projectBreakdown: [
          { projectId: 'p-palm-crest', projectName: 'Palm Crest East', leadsCount: 22, dealsCount: 8, soldDealsCount: 3, closedDealValue: 26_800_000 },
        ],
      },
      commissions: {
        totalRecords: 3,
        pendingCount: 0,
        eligibleCount: 1,
        approvedCount: 0,
        partiallyPaidCount: 1,
        paidCount: 1,
        cancelledCount: 0,
        totalAccruedAmount: 940_000,
        totalPaidAmount: 490_000,
        totalRemainingAmount: 450_000,
        currencyCode: 'EGP',
      },
      chat: {
        conversationsInPeriod: 44,
        aiActiveCount: 24,
        waitingForHumanCount: 3,
        humanActiveCount: 5,
        closedOrArchivedCount: 12,
        totalTakeoverEventsInPeriod: 9,
        aiMessagesInPeriod: 218,
        humanDeveloperMessagesInPeriod: 42,
        brokerMessagesInPeriod: 196,
        humanTakeoverRatePercent: 20.5,
      },
      whatsAppEffectiveness: {
        totalBroadcastsGenerated: 14,
        totalTeaserClicks: 192,
        totalLeadsInPeriod: 28,
        overallClickToLeadRatePercent: 14.6,
        byProject: [
          { projectId: 'p-palm-crest', projectName: 'Palm Crest East', broadcastsGenerated: 9, teaserClicks: 138, leadsGenerated: 22, clickToLeadRatePercent: 15.9 },
          { projectId: 'p-zayed-walk', projectName: 'Zayed Business Walk', broadcastsGenerated: 5, teaserClicks: 54, leadsGenerated: 6, clickToLeadRatePercent: 11.1 },
        ],
      },
      knowledge: {
        totalDocuments: docs.length,
        activeDocuments: docs.filter((d) => d.summary.status === KnowledgeDocumentStatus.Active).length,
        aiEnabledDocuments: docs.filter((d) => d.summary.isAiSourceEnabled && d.summary.status === KnowledgeDocumentStatus.Active).length,
        publicDocuments: docs.filter((d) => d.summary.visibilityMode === KnowledgeVisibilityMode.PublicApprovedBrokerages).length,
        vipRestrictedDocuments: docs.filter((d) => d.summary.visibilityMode === KnowledgeVisibilityMode.MyVipPartnersOnly || d.summary.visibilityMode === KnowledgeVisibilityMode.PlatformVipOnly).length,
        internalOnlyDocuments: docs.filter((d) => d.summary.visibilityMode === KnowledgeVisibilityMode.InternalOnly).length,
      },
    };
    return json(report);
  }

  if (path === '/reports/brokerage' && method === 'GET') {
    if (!isBrokerage) return problem(403, 'BROKERAGE_ONLY', 'Brokerages only.');
    const now = new Date().toISOString();
    const report: BrokerageEnterpriseReport = {
      brokerageTenantId: 'c-nile-horizon',
      companyName: 'Nile Horizon Properties',
      fromUtc: url.searchParams.get('fromUtc') ?? ago(24 * 30),
      toUtc: url.searchParams.get('toUtc') ?? now,
      appliedDataScope: 3,
      isPlatformVip: true,
      generatedAtUtc: now,
      crm: {
        totalLeadsInPeriod: 16,
        pendingLeads: 3,
        acceptedLeads: 7,
        rejectedLeads: 0,
        convertedLeads: 6,
        totalDealsInPeriod: 6,
        activeDeals: 4,
        reservedDeals: 2,
        soldDeals: 2,
        lostOrRejectedDeals: 0,
        totalPipelineValue: 32_500_000,
        closedSoldValue: 18_400_000,
        currencyCode: 'EGP',
        leadToDealConversionPercent: 37.5,
        dealWinRatePercent: 33.3,
        leadsByStatus: [],
        dealsByStatus: [],
        brokerPerformance: [
          { userId: 'u-brk-owner', displayName: 'Salma Mansour', assignedLeads: 10, acceptedLeads: 8, activeDeals: 2, soldDeals: 2, closedDealValue: 18_400_000, conversionRatePercent: 40.0 },
          { userId: 'u-brk-2', displayName: 'Omar Tarek', assignedLeads: 6, acceptedLeads: 5, activeDeals: 2, soldDeals: 0, closedDealValue: 0, conversionRatePercent: 33.3 },
        ],
        topDevelopers: [
          { companyId: 'c-palm-crest', companyName: 'Palm Crest Developments', leadsCount: 16, dealsCount: 6, soldDealsCount: 2, closedDealValue: 18_400_000 },
        ],
        topProjects: [
          { projectId: 'p-palm-crest', projectName: 'Palm Crest East', leadsCount: 16, dealsCount: 6, soldDealsCount: 2, closedDealValue: 18_400_000 },
        ],
      },
      disclosedCommissions: {
        totalRecords: 2,
        pendingCount: 0,
        eligibleCount: 0,
        approvedCount: 0,
        partiallyPaidCount: 1,
        paidCount: 1,
        cancelledCount: 0,
        totalAccruedAmount: 650_000,
        totalPaidAmount: 450_000,
        totalRemainingAmount: 200_000,
        currencyCode: 'EGP',
      },
      chat: {
        conversationsInPeriod: 19,
        humanAssistedCount: 5,
        brokerMessagesInPeriod: 88,
        aiRepliesReceivedInPeriod: 74,
        humanRepliesReceivedInPeriod: 22,
      },
      accessibleKnowledgeDocsCount: docs.filter(
        (d) => d.summary.visibilityMode !== KnowledgeVisibilityMode.InternalOnly,
      ).length,
    };
    return json(report);
  }

  if (path === '/reports/export' && method === 'GET') {
    const csv = 'Section,Metric,Value,Detail\nSummary,DemoReport,LIVE,Audited Export\n';
    return new Response(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="yallabroker-report.csv"',
      },
    });
  }

  return null;
}

function filterDocs(items: KnowledgeDocumentDetail[], url: URL) {
  const cat = url.searchParams.get('category');
  const vis = url.searchParams.get('visibilityMode');
  const aiOnly = url.searchParams.get('aiSourceOnly');
  const search = url.searchParams.get('search')?.toLowerCase().trim();
  return items.filter((d) => {
    if (cat && String(d.summary.category) !== cat) return false;
    if (vis && String(d.summary.visibilityMode) !== vis) return false;
    if (aiOnly === 'true' && !d.summary.isAiSourceEnabled) return false;
    if (
      search &&
      !d.summary.title.toLowerCase().includes(search) &&
      !(d.summary.projectName?.toLowerCase().includes(search)) &&
      !(d.summary.tagsCsv?.toLowerCase().includes(search))
    ) {
      return false;
    }
    return true;
  });
}
