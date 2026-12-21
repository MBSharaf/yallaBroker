import { api, query, resolveUrl } from './client';
import type { Page } from './admin';

export const KnowledgeCategory = {
  CompanyBrochure: 1,
  ProjectBrochure: 2,
  PriceList: 3,
  PaymentPlan: 4,
  UnitDocument: 5,
  Faq: 6,
  SalesGuideline: 7,
  MarketingMaterial: 8,
  GeneralFile: 9,
} as const;

export type KnowledgeCategoryValue = (typeof KnowledgeCategory)[keyof typeof KnowledgeCategory];

export const KnowledgeVisibilityMode = {
  InternalOnly: 1,
  PublicApprovedBrokerages: 2,
  MyVipPartnersOnly: 3,
  PlatformVipOnly: 4,
} as const;

export type KnowledgeVisibilityModeValue =
  (typeof KnowledgeVisibilityMode)[keyof typeof KnowledgeVisibilityMode];

export const KnowledgeDocumentStatus = {
  Draft: 1,
  Active: 2,
  Archived: 3,
} as const;

export type KnowledgeDocumentStatusValue =
  (typeof KnowledgeDocumentStatus)[keyof typeof KnowledgeDocumentStatus];

export interface KnowledgeDocumentSummary {
  id: string;
  developerTenantId: string;
  developerName: string;
  title: string;
  description: string | null;
  category: KnowledgeCategoryValue;
  projectId: string | null;
  projectName: string | null;
  unitId: string | null;
  unitCode: string | null;
  visibilityMode: KnowledgeVisibilityModeValue;
  status: KnowledgeDocumentStatusValue;
  isAiSourceEnabled: boolean;
  languageCode: string;
  tagsCsv: string | null;
  faqQuestion: string | null;
  faqAnswerPreview: string | null;
  currentVersionNumber: number;
  currentFileName: string | null;
  currentContentType: string | null;
  currentFileSizeBytes: number | null;
  hasVerifiedFile: boolean;
  publishedAtUtc: string | null;
  createdAtUtc: string;
  updatedAtUtc: string | null;
}

export interface KnowledgeDocumentVersion {
  id: string;
  versionNumber: number;
  changeNote: string;
  fileName: string | null;
  contentType: string | null;
  fileSizeBytes: number | null;
  isFileVerified: boolean;
  textContentSnapshot: string | null;
  uploadedByDisplayName: string;
  publishedAtUtc: string;
}

export interface KnowledgeDocumentDetail {
  summary: KnowledgeDocumentSummary;
  faqAnswer: string | null;
  currentDownloadUrl: string | null;
  currentDownloadExpiresAtUtc: string | null;
  versions: KnowledgeDocumentVersion[];
  rowVersion: string;
}

export interface KnowledgeDownloadUrl {
  documentId: string;
  versionNumber: number;
  fileName: string;
  contentType: string;
  fileSizeBytes: number | null;
  downloadUrl: string;
  expiresAtUtc: string;
}

export interface KnowledgeFilter {
  category?: KnowledgeCategoryValue;
  visibilityMode?: KnowledgeVisibilityModeValue;
  status?: KnowledgeDocumentStatusValue;
  developerId?: string;
  projectId?: string;
  aiSourceOnly?: boolean;
  search?: string;
  page?: number;
  pageSize?: number;
}

export interface CreateKnowledgeDocumentPayload {
  title: string;
  description?: string | null;
  category: KnowledgeCategoryValue;
  projectId?: string | null;
  unitId?: string | null;
  visibilityMode: KnowledgeVisibilityModeValue;
  initialStatus: KnowledgeDocumentStatusValue;
  isAiSourceEnabled: boolean;
  languageCode?: string;
  tagsCsv?: string | null;
  faqQuestion?: string | null;
  faqAnswer?: string | null;
}

export interface UpdateKnowledgeDocumentPayload {
  title: string;
  description?: string | null;
  category: KnowledgeCategoryValue;
  projectId?: string | null;
  unitId?: string | null;
  visibilityMode: KnowledgeVisibilityModeValue;
  languageCode?: string;
  tagsCsv?: string | null;
  faqQuestion?: string | null;
  faqAnswer?: string | null;
  rowVersion?: string | null;
}

export interface PrepareKnowledgeVersionPayload {
  fileName: string;
  contentType: string;
  sizeBytes: number;
  changeNote?: string | null;
}

export interface PrepareKnowledgeVersionResponse {
  versionId: string;
  versionNumber: number;
  storageKey: string;
  uploadUrl: string;
  method: string;
  expiresAtUtc: string;
  requiredHeaders: Record<string, string>;
}

export interface CreateKnowledgeTextRevisionPayload {
  changeNote: string;
  faqQuestion?: string | null;
  faqAnswer: string;
}

// ===== Enterprise Reports (FR-28 — 100% Live DB Queries) =====

export interface ReportDateRange {
  fromUtc?: string;
  toUtc?: string;
}

export interface ProjectInventoryReportRow {
  projectId: string;
  projectName: string;
  city: string;
  projectStatus: number;
  visibilityMode: number;
  totalUnits: number;
  availableUnits: number;
  reservedUnits: number;
  soldUnits: number;
  unavailableUnits: number;
  minAvailablePrice: number | null;
  totalSoldInventoryValue: number;
  currencyCode: string;
  activeOffersCount: number;
}

export interface DeveloperInventoryReport {
  totalProjects: number;
  publishedProjects: number;
  totalUnits: number;
  availableUnits: number;
  reservedUnits: number;
  soldUnits: number;
  unavailableUnits: number;
  publishedPostsInPeriod: number;
  priceChangesInPeriod: number;
  activeOffersCount: number;
  privateVipPartnersCount: number;
  projects: ProjectInventoryReportRow[];
}

export interface StatusCountBucket {
  status: number;
  label: string;
  count: number;
}

export interface EmployeePerformanceReportRow {
  userId: string;
  displayName: string;
  assignedLeads: number;
  acceptedLeads: number;
  activeDeals: number;
  soldDeals: number;
  closedDealValue: number;
  conversionRatePercent: number;
}

export interface PartnerPerformanceReportRow {
  companyId: string;
  companyName: string;
  leadsCount: number;
  dealsCount: number;
  soldDealsCount: number;
  closedDealValue: number;
}

export interface ProjectCrmBreakdownRow {
  projectId: string;
  projectName: string;
  leadsCount: number;
  dealsCount: number;
  soldDealsCount: number;
  closedDealValue: number;
}

export interface DeveloperCrmReport {
  totalLeadsInPeriod: number;
  pendingLeads: number;
  acceptedLeads: number;
  rejectedLeads: number;
  convertedLeads: number;
  totalDealsInPeriod: number;
  activeDeals: number;
  reservedDeals: number;
  soldDeals: number;
  lostOrRejectedDeals: number;
  totalPipelineValue: number;
  closedSoldValue: number;
  currencyCode: string;
  leadToDealConversionPercent: number;
  dealWinRatePercent: number;
  leadsByStatus: StatusCountBucket[];
  dealsByStatus: StatusCountBucket[];
  employeePerformance: EmployeePerformanceReportRow[];
  topBrokerages: PartnerPerformanceReportRow[];
  projectBreakdown: ProjectCrmBreakdownRow[];
}

export interface BrokerageCrmReport {
  totalLeadsInPeriod: number;
  pendingLeads: number;
  acceptedLeads: number;
  rejectedLeads: number;
  convertedLeads: number;
  totalDealsInPeriod: number;
  activeDeals: number;
  reservedDeals: number;
  soldDeals: number;
  lostOrRejectedDeals: number;
  totalPipelineValue: number;
  closedSoldValue: number;
  currencyCode: string;
  leadToDealConversionPercent: number;
  dealWinRatePercent: number;
  leadsByStatus: StatusCountBucket[];
  dealsByStatus: StatusCountBucket[];
  brokerPerformance: EmployeePerformanceReportRow[];
  topDevelopers: PartnerPerformanceReportRow[];
  topProjects: ProjectCrmBreakdownRow[];
}

export interface CommissionReportSummary {
  totalRecords: number;
  pendingCount: number;
  eligibleCount: number;
  approvedCount: number;
  partiallyPaidCount: number;
  paidCount: number;
  cancelledCount: number;
  totalAccruedAmount: number;
  totalPaidAmount: number;
  totalRemainingAmount: number;
  currencyCode: string;
}

export interface DeveloperChatReport {
  conversationsInPeriod: number;
  aiActiveCount: number;
  waitingForHumanCount: number;
  humanActiveCount: number;
  closedOrArchivedCount: number;
  totalTakeoverEventsInPeriod: number;
  aiMessagesInPeriod: number;
  humanDeveloperMessagesInPeriod: number;
  brokerMessagesInPeriod: number;
  humanTakeoverRatePercent: number;
}

export interface BrokerageChatReport {
  conversationsInPeriod: number;
  humanAssistedCount: number;
  brokerMessagesInPeriod: number;
  aiRepliesReceivedInPeriod: number;
  humanRepliesReceivedInPeriod: number;
}

export interface WhatsAppEffectivenessProjectRow {
  projectId: string;
  projectName: string;
  broadcastsGenerated: number;
  teaserClicks: number;
  leadsGenerated: number;
  clickToLeadRatePercent: number;
}

export interface WhatsAppEffectivenessReport {
  totalBroadcastsGenerated: number;
  totalTeaserClicks: number;
  totalLeadsInPeriod: number;
  overallClickToLeadRatePercent: number;
  byProject: WhatsAppEffectivenessProjectRow[];
}

export interface KnowledgeSummaryMetrics {
  totalDocuments: number;
  activeDocuments: number;
  aiEnabledDocuments: number;
  publicDocuments: number;
  vipRestrictedDocuments: number;
  internalOnlyDocuments: number;
}

export interface DeveloperEnterpriseReport {
  developerTenantId: string;
  companyName: string;
  fromUtc: string;
  toUtc: string;
  appliedDataScope: number;
  generatedAtUtc: string;
  inventory: DeveloperInventoryReport;
  crm: DeveloperCrmReport;
  commissions: CommissionReportSummary;
  chat: DeveloperChatReport;
  whatsAppEffectiveness: WhatsAppEffectivenessReport;
  knowledge: KnowledgeSummaryMetrics;
}

export interface BrokerageEnterpriseReport {
  brokerageTenantId: string;
  companyName: string;
  fromUtc: string;
  toUtc: string;
  appliedDataScope: number;
  isPlatformVip: boolean;
  generatedAtUtc: string;
  crm: BrokerageCrmReport;
  disclosedCommissions: CommissionReportSummary;
  chat: BrokerageChatReport;
  accessibleKnowledgeDocsCount: number;
}

export const knowledgeApi = {
  listDeveloperDocuments(filter: KnowledgeFilter = {}) {
    return api.get<Page<KnowledgeDocumentSummary>>(
      `/knowledge/developer/documents${query({ ...filter })}`,
    );
  },

  getDeveloperDocument(documentId: string) {
    return api.get<KnowledgeDocumentDetail>(
      `/knowledge/developer/documents/${encodeURIComponent(documentId)}`,
    );
  },

  createDocument(body: CreateKnowledgeDocumentPayload) {
    return api.post<KnowledgeDocumentDetail>('/knowledge/developer/documents', body);
  },

  updateDocument(documentId: string, body: UpdateKnowledgeDocumentPayload) {
    return api.put<KnowledgeDocumentDetail>(
      `/knowledge/developer/documents/${encodeURIComponent(documentId)}`,
      body,
    );
  },

  toggleAiSource(documentId: string, isAiSourceEnabled: boolean) {
    return api.patch<KnowledgeDocumentSummary>(
      `/knowledge/developer/documents/${encodeURIComponent(documentId)}/ai-source`,
      { isAiSourceEnabled },
    );
  },

  setStatus(documentId: string, status: KnowledgeDocumentStatusValue) {
    return api.patch<KnowledgeDocumentSummary>(
      `/knowledge/developer/documents/${encodeURIComponent(documentId)}/status`,
      { status },
    );
  },

  deleteDocument(documentId: string) {
    return api.delete(`/knowledge/developer/documents/${encodeURIComponent(documentId)}`);
  },

  prepareVersionUpload(documentId: string, body: PrepareKnowledgeVersionPayload) {
    return api.post<PrepareKnowledgeVersionResponse>(
      `/knowledge/developer/documents/${encodeURIComponent(documentId)}/versions/prepare`,
      body,
    );
  },

  confirmVersionUpload(documentId: string, versionId: string) {
    return api.post<KnowledgeDocumentDetail>(
      `/knowledge/developer/documents/${encodeURIComponent(documentId)}/versions/${encodeURIComponent(versionId)}/confirm`,
    );
  },

  createTextRevision(documentId: string, body: CreateKnowledgeTextRevisionPayload) {
    return api.post<KnowledgeDocumentDetail>(
      `/knowledge/developer/documents/${encodeURIComponent(documentId)}/versions/text`,
      body,
    );
  },

  listLibrary(filter: KnowledgeFilter = {}) {
    return api.get<Page<KnowledgeDocumentSummary>>(
      `/knowledge/library${query({ ...filter })}`,
    );
  },

  getLibraryDocument(documentId: string) {
    return api.get<KnowledgeDocumentDetail>(
      `/knowledge/library/${encodeURIComponent(documentId)}`,
    );
  },

  getDownloadUrl(documentId: string, versionNumber?: number) {
    return api.get<KnowledgeDownloadUrl>(
      `/knowledge/library/${encodeURIComponent(documentId)}/download${query({ versionNumber })}`,
    );
  },
};

export const reportsApi = {
  getDeveloperReport(range: ReportDateRange = {}) {
    return api.get<DeveloperEnterpriseReport>(`/reports/developer${query({ ...range })}`);
  },

  getBrokerageReport(range: ReportDateRange = {}) {
    return api.get<BrokerageEnterpriseReport>(`/reports/brokerage${query({ ...range })}`);
  },

  exportCsvUrl(range: ReportDateRange = {}) {
    const path = `/api/v1/reports/export${query({ ...range })}`;
    try {
      return resolveUrl(path);
    } catch {
      return path;
    }
  },
};
