import { api, ApiError, query, resolveUrl } from './client';
import type { Page } from './admin';
import type { UploadFile } from './onboarding';

export const LeadStatus = {
  Pending: 1,
  UnderReview: 2,
  Accepted: 3,
  Rejected: 4,
  UpdateRequested: 5,
  Converted: 6,
  Archived: 7,
} as const;

export type LeadStatusValue = (typeof LeadStatus)[keyof typeof LeadStatus];

export const DealStatus = {
  NewLead: 1,
  UnderReview: 2,
  Accepted: 3,
  Contacted: 4,
  Viewing: 5,
  Negotiation: 6,
  Reserved: 7,
  Contracted: 8,
  Sold: 9,
  Lost: 10,
  Rejected: 11,
} as const;

export type DealStatusValue = (typeof DealStatus)[keyof typeof DealStatus];

export const LeadReviewDecision = {
  UnderReview: 1,
  Accept: 2,
  Reject: 3,
  RequestUpdate: 4,
} as const;

export type LeadReviewDecisionValue = (typeof LeadReviewDecision)[keyof typeof LeadReviewDecision];

export const DealDocumentCategory = {
  ReservationForm: 1,
  Contract: 2,
  PaymentReceipt: 3,
  CustomerId: 4,
  Other: 5,
} as const;

export type DealDocumentCategoryValue = (typeof DealDocumentCategory)[keyof typeof DealDocumentCategory];

export interface RegisterLeadPayload {
  developerTenantId: string;
  projectId: string;
  unitId?: string | null;
  customerFullName: string;
  customerPhone: string;
  customerEmail?: string | null;
  customerBudget?: number | null;
  currencyCode?: string;
  leadSource?: string;
  initialNote?: string | null;
  brokerageTenantId?: string | null;
}

export interface UpdateLeadByBrokerPayload {
  customerFullName: string;
  customerPhone: string;
  customerEmail?: string | null;
  customerBudget?: number | null;
  leadSource?: string | null;
  rowVersion?: string | null;
}

export interface UpdateLeadByDeveloperPayload {
  customerFullName: string;
  customerPhone: string;
  customerEmail?: string | null;
  customerBudget?: number | null;
  leadSource?: string | null;
  unitId?: string | null;
  rowVersion?: string | null;
}

export interface ReviewLeadPayload {
  decision: LeadReviewDecisionValue;
  reasonOrMessage?: string | null;
}

export interface AddCrmNotePayload {
  content: string;
  isInternal?: boolean;
}

export interface CilReceipt {
  leadId: string;
  referenceCode: string;
  submittedAtUtc: string;
  developerName: string;
  projectName: string;
  unitCode: string | null;
  brokerageName: string;
  brokerDisplayName: string;
  customerFullName: string;
  status: LeadStatusValue;
  protectedUntilUtc?: string | null;
  responseDueAtUtc?: string | null;
}

export interface LeadSummary {
  id: string;
  referenceCode: string;
  developerTenantId: string;
  developerName: string;
  brokerageTenantId: string;
  brokerageName: string;
  brokerUserId: string;
  brokerDisplayName: string;
  projectId: string;
  projectName: string;
  unitId: string | null;
  unitCode: string | null;
  customerFullName: string;
  customerPhone: string;
  customerEmail: string | null;
  customerBudget: number | null;
  currencyCode: string;
  leadSource: string;
  submittedAtUtc: string;
  status: LeadStatusValue;
  canBrokerEditCoreFields: boolean;
  rejectionReason: string | null;
  updateRequestMessage: string | null;
  assignedEmployeeUserId: string | null;
  assignedEmployeeDisplayName: string | null;
  convertedDealId: string | null;
  lastNotePreview: string | null;
  lastActivityAtUtc: string;
  rowVersion: string;
  /** Null when the hold has no end date or there is none. */
  protectedUntilUtc?: string | null;
  /** Null once the developer answered. */
  responseDueAtUtc?: string | null;
}

export interface CrmNote {
  id: string;
  authorUserId: string;
  authorDisplayName: string;
  authorCompanyType: number;
  content: string;
  isInternal: boolean;
  createdAtUtc: string;
}

export interface LeadHistoryItem {
  id: string;
  actorUserId: string;
  actorDisplayName: string;
  actorCompanyType: number;
  eventType: string;
  fromStatus: LeadStatusValue | null;
  toStatus: LeadStatusValue | null;
  summary: string;
  occurredAtUtc: string;
}

export interface LeadDetail {
  summary: LeadSummary;
  notes: CrmNote[];
  history: LeadHistoryItem[];
}

export interface ConvertLeadToDealPayload {
  unitId?: string | null;
  dealValue: number;
  currencyCode?: string;
  initialStatus?: DealStatusValue;
  responsibleEmployeeUserId?: string | null;
  disclosedCommissionNote?: string | null;
  unitRowVersion?: string | null;
}

export interface CreateDealPayload {
  projectId: string;
  unitId?: string | null;
  brokerageTenantId: string;
  brokerUserId?: string | null;
  customerFullName: string;
  customerPhone: string;
  dealValue: number;
  currencyCode?: string;
  initialStatus?: DealStatusValue;
  responsibleEmployeeUserId?: string | null;
  disclosedCommissionNote?: string | null;
  unitRowVersion?: string | null;
}

/** What a broker offers for a client they registered. Zero as the value takes the price of the unit. */
export interface OfferDealPayload {
  leadId: string;
  unitId?: string | null;
  dealValue?: number;
  note?: string | null;
}

export interface UpdateDealPayload {
  unitId?: string | null;
  dealValue: number;
  currencyCode?: string;
  disclosedCommissionNote?: string | null;
  responsibleEmployeeUserId?: string | null;
  rowVersion?: string | null;
}

export interface TransitionDealStatusPayload {
  targetStatus: DealStatusValue;
  reason?: string | null;
  rowVersion?: string | null;
  unitRowVersion?: string | null;
}

export interface DealSummary {
  id: string;
  dealReference: string;
  leadId: string | null;
  leadReferenceCode: string | null;
  developerTenantId: string;
  developerName: string;
  brokerageTenantId: string;
  brokerageName: string;
  brokerUserId: string;
  brokerDisplayName: string;
  projectId: string;
  projectName: string;
  unitId: string | null;
  unitCode: string | null;
  customerFullName: string;
  customerPhone: string;
  dealValue: number;
  currencyCode: string;
  disclosedCommissionNote: string | null;
  status: DealStatusValue;
  statusReason: string | null;
  responsibleEmployeeUserId: string | null;
  responsibleEmployeeDisplayName: string | null;
  reservedAtUtc: string | null;
  contractedAtUtc: string | null;
  closedAtUtc: string | null;
  lastNotePreview: string | null;
  lastActivityAtUtc: string;
  createdAtUtc: string;
  rowVersion: string;
  /** Null once the developer answered, and for a deal that no broker offered. */
  responseDueAtUtc?: string | null;
}

export interface DealHistoryItem {
  id: string;
  actorUserId: string;
  actorDisplayName: string;
  actorCompanyType: number;
  eventType: string;
  fromStatus: DealStatusValue | null;
  toStatus: DealStatusValue | null;
  summary: string;
  occurredAtUtc: string;
}

export interface PrepareDealDocumentPayload {
  fileName: string;
  contentType: string;
  sizeBytes: number;
  category?: DealDocumentCategoryValue;
  isInternal?: boolean;
}

export interface PrepareDealDocumentResponse {
  documentId: string;
  storageKey: string;
  uploadUrl: string;
  method: string;
  expiresAtUtc: string;
  requiredHeaders: Record<string, string>;
}

export interface DealDocument {
  id: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  category: DealDocumentCategoryValue;
  isInternal: boolean;
  uploaderDisplayName: string;
  downloadUrl: string;
  urlExpiresAtUtc: string;
  createdAtUtc: string;
}

export interface DealDetail {
  summary: DealSummary;
  notes: CrmNote[];
  history: DealHistoryItem[];
  documents: DealDocument[];
}

export interface MyBusinessPipeline {
  totalLeads: number;
  pendingLeads: number;
  acceptedLeads: number;
  totalDeals: number;
  activeDeals: number;
  reservedOrContractedDeals: number;
  soldDeals: number;
  totalSoldValue: number;
  leads: Page<LeadSummary>;
  deals: Page<DealSummary>;
}

export interface LeadQueryFilter {
  developerId?: string;
  brokerageId?: string;
  projectId?: string;
  unitId?: string;
  status?: LeadStatusValue;
  assignedEmployeeId?: string;
  submittedFromUtc?: string;
  submittedToUtc?: string;
  search?: string;
  page?: number;
  pageSize?: number;
}

export interface DealQueryFilter {
  developerId?: string;
  brokerageId?: string;
  projectId?: string;
  unitId?: string;
  status?: DealStatusValue;
  responsibleEmployeeId?: string;
  minValue?: number;
  maxValue?: number;
  createdFromUtc?: string;
  createdToUtc?: string;
  search?: string;
  page?: number;
  pageSize?: number;
}

export interface PipelineQueryFilter {
  developerId?: string;
  projectId?: string;
  unitId?: string;
  leadStatus?: LeadStatusValue;
  dealStatus?: DealStatusValue;
  assignedEmployeeId?: string;
  fromUtc?: string;
  toUtc?: string;
  minDealValue?: number;
  maxDealValue?: number;
  search?: string;
  page?: number;
  pageSize?: number;
}

/** The clients a broker can still offer a deal for. */
export const canOfferDealFor = (lead: Pick<LeadSummary, 'status'>) =>
  lead.status !== LeadStatus.Rejected && lead.status !== LeadStatus.Archived && lead.status !== LeadStatus.Converted;

export const DEAL_STAGES_ORDERED: DealStatusValue[] = [
  DealStatus.NewLead,
  DealStatus.UnderReview,
  DealStatus.Accepted,
  DealStatus.Contacted,
  DealStatus.Viewing,
  DealStatus.Negotiation,
  DealStatus.Reserved,
  DealStatus.Contracted,
  DealStatus.Sold,
  DealStatus.Lost,
  DealStatus.Rejected,
];

export const crmApi = {
  registerLead: (payload: RegisterLeadPayload) => api.post<CilReceipt>('/crm/leads', payload),

  listLeads: (filter: LeadQueryFilter = {}) =>
    api.get<Page<LeadSummary>>(`/crm/leads${query({ ...filter })}`),

  getLead: (leadId: string) => api.get<LeadDetail>(`/crm/leads/${leadId}`),

  updateLeadByBroker: (leadId: string, payload: UpdateLeadByBrokerPayload) =>
    api.put<LeadSummary>(`/crm/leads/${leadId}/broker-update`, payload),

  updateLeadByDeveloper: (leadId: string, payload: UpdateLeadByDeveloperPayload) =>
    api.put<LeadSummary>(`/crm/leads/${leadId}`, payload),

  reviewLead: (leadId: string, payload: ReviewLeadPayload) =>
    api.post<LeadSummary>(`/crm/leads/${leadId}/review`, payload),

  assignLead: (leadId: string, employeeUserId: string) =>
    api.post<LeadSummary>(`/crm/leads/${leadId}/assign`, { employeeUserId }),

  addLeadNote: (leadId: string, payload: AddCrmNotePayload) =>
    api.post<CrmNote>(`/crm/leads/${leadId}/notes`, payload),

  archiveLead: (leadId: string) => api.delete(`/crm/leads/${leadId}`),

  convertLeadToDeal: (leadId: string, payload: ConvertLeadToDealPayload) =>
    api.post<DealDetail>(`/crm/leads/${leadId}/convert`, payload),

  createDeal: (payload: CreateDealPayload) => api.post<DealDetail>('/crm/deals', payload),

  offerDeal: (payload: OfferDealPayload) => api.post<DealDetail>('/crm/deals/offers', payload),

  listDeals: (filter: DealQueryFilter = {}) =>
    api.get<Page<DealSummary>>(`/crm/deals${query({ ...filter })}`),

  getDeal: (dealId: string) => api.get<DealDetail>(`/crm/deals/${dealId}`),

  updateDeal: (dealId: string, payload: UpdateDealPayload) =>
    api.put<DealSummary>(`/crm/deals/${dealId}`, payload),

  transitionDealStatus: (dealId: string, payload: TransitionDealStatusPayload) =>
    api.post<DealSummary>(`/crm/deals/${dealId}/status`, payload),

  addDealNote: (dealId: string, payload: AddCrmNotePayload) =>
    api.post<CrmNote>(`/crm/deals/${dealId}/notes`, payload),

  prepareDealDocument: (dealId: string, payload: PrepareDealDocumentPayload) =>
    api.post<PrepareDealDocumentResponse>(`/crm/deals/${dealId}/documents/prepare`, payload),

  confirmDealDocument: (dealId: string, documentId: string) =>
    api.post<DealDocument>(`/crm/deals/${dealId}/documents/${documentId}/confirm`),

  async uploadDealDocument(
    dealId: string,
    file: UploadFile,
    category: DealDocumentCategoryValue = DealDocumentCategory.Other,
    isInternal = false,
  ): Promise<DealDocument> {
    const contentType = file.type || 'application/octet-stream';
    const prepared = await crmApi.prepareDealDocument(dealId, {
      fileName: file.name,
      contentType,
      sizeBytes: file.size,
      category,
      isInternal,
    });
    const uploaded = await fetch(resolveUrl(prepared.uploadUrl), {
      method: prepared.method,
      headers: prepared.requiredHeaders,
      body: file.body,
    }).catch(() => {
      throw new ApiError('NETWORK');
    });
    if (!uploaded.ok) throw new ApiError('STORAGE_REJECTED', uploaded.status);
    return crmApi.confirmDealDocument(dealId, prepared.documentId);
  },

  pipeline: (filter: PipelineQueryFilter = {}) =>
    api.get<MyBusinessPipeline>(`/crm/pipeline${query({ ...filter })}`),
};
