import { api, query, resolveUrl } from './client';
import type { Page } from './admin';

export const CommissionRuleScope = {
  GlobalDefault: 1,
  Project: 2,
  BrokerageCompany: 3,
  UnitType: 4,
  SpecificUnit: 5,
  DealValueTier: 6,
} as const;

export type CommissionRuleScopeValue = (typeof CommissionRuleScope)[keyof typeof CommissionRuleScope];

export const CommissionCalculationType = {
  Percentage: 1,
  FixedAmount: 2,
} as const;

export type CommissionCalculationTypeValue =
  (typeof CommissionCalculationType)[keyof typeof CommissionCalculationType];

export const CommissionStatus = {
  Pending: 1,
  Eligible: 2,
  Approved: 3,
  PartiallyPaid: 4,
  Paid: 5,
  Cancelled: 6,
} as const;

export type CommissionStatusValue = (typeof CommissionStatus)[keyof typeof CommissionStatus];

export const CommissionPaymentMethod = {
  BankTransfer: 1,
  Cheque: 2,
  Cash: 3,
  WireTransfer: 4,
  Other: 5,
} as const;

export type CommissionPaymentMethodValue =
  (typeof CommissionPaymentMethod)[keyof typeof CommissionPaymentMethod];

export interface CreateCommissionPlanPayload {
  name: string;
  description?: string | null;
  projectId?: string | null;
  currencyCode?: string;
  eligibilityTerms?: string | null;
  effectiveFromUtc?: string | null;
  effectiveToUtc?: string | null;
  isActive?: boolean;
}

export interface CreateCommissionRulePayload {
  name: string;
  scopeType: CommissionRuleScopeValue;
  projectId?: string | null;
  brokerageTenantId?: string | null;
  unitType?: number | null;
  unitId?: string | null;
  minDealValue?: number | null;
  maxDealValue?: number | null;
  calculationType: CommissionCalculationTypeValue;
  ratePercent?: number | null;
  fixedAmount?: number | null;
  isTemporaryOffer?: boolean;
  bonusRatePercent?: number | null;
  bonusFixedAmount?: number | null;
  offerStartsAtUtc?: string | null;
  offerEndsAtUtc?: string | null;
  priority?: number;
  isActive?: boolean;
}

export interface CommissionRule {
  id: string;
  commissionPlanId: string;
  name: string;
  scopeType: CommissionRuleScopeValue;
  projectId: string | null;
  projectName: string | null;
  brokerageTenantId: string | null;
  brokerageName: string | null;
  unitType: number | null;
  unitId: string | null;
  unitCode: string | null;
  minDealValue: number | null;
  maxDealValue: number | null;
  calculationType: CommissionCalculationTypeValue;
  ratePercent: number | null;
  fixedAmount: number | null;
  isTemporaryOffer: boolean;
  bonusRatePercent: number | null;
  bonusFixedAmount: number | null;
  offerStartsAtUtc: string | null;
  offerEndsAtUtc: string | null;
  priority: number;
  isActive: boolean;
}

export interface CommissionPlan {
  id: string;
  name: string;
  description: string | null;
  projectId: string | null;
  projectName: string | null;
  currencyCode: string;
  eligibilityTerms: string | null;
  effectiveFromUtc: string | null;
  effectiveToUtc: string | null;
  isActive: boolean;
  rulesCount: number;
  createdAtUtc: string;
  rowVersion: string;
}

export interface CommissionPlanDetail {
  plan: CommissionPlan;
  rules: CommissionRule[];
}

export interface CommissionCalculationPreview {
  dealId: string;
  dealReference: string;
  projectName: string;
  unitCode: string | null;
  brokerageName: string;
  dealValue: number;
  currencyCode: string;
  matchedPlanId: string | null;
  matchedPlanName: string | null;
  matchedBaseRuleId: string | null;
  matchedOfferRuleId: string | null;
  calculationType: CommissionCalculationTypeValue;
  appliedRatePercent: number | null;
  baseCommissionAmount: number;
  bonusAmount: number;
  totalCommissionAmount: number;
  temporaryOfferApplied: boolean;
  ruleSummary: string;
}

export interface CreateCommissionRecordPayload {
  dealId: string;
  useAutoCalculation?: boolean;
  overrideCalculationType?: CommissionCalculationTypeValue | null;
  overrideRatePercent?: number | null;
  overrideBaseAmount?: number | null;
  overrideBonusAmount?: number | null;
  initialStatus?: CommissionStatusValue;
  isDisclosedToBrokerage?: boolean;
  eligibilityNotes?: string | null;
  internalFinanceNotes?: string | null;
}

export interface UpdateCommissionRecordPayload {
  baseCommissionAmount: number;
  bonusAmount: number;
  appliedRatePercent?: number | null;
  isDisclosedToBrokerage?: boolean;
  eligibilityNotes?: string | null;
  internalFinanceNotes?: string | null;
  rowVersion?: string | null;
}

export interface TransitionCommissionStatusPayload {
  targetStatus: CommissionStatusValue;
  reason?: string | null;
  rowVersion?: string | null;
}

export interface RecordCommissionPaymentPayload {
  amount: number;
  paymentMethod: CommissionPaymentMethodValue;
  referenceNumber: string;
  paidAtUtc?: string | null;
  sharedNote?: string | null;
  internalFinanceNote?: string | null;
  rowVersion?: string | null;
}

export interface CommissionRecordSummary {
  id: string;
  referenceCode: string;
  dealId: string;
  dealReference: string;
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
  appliedPlanName: string | null;
  appliedRuleSummary: string | null;
  dealValue: number;
  calculationType: CommissionCalculationTypeValue;
  appliedRatePercent: number | null;
  baseCommissionAmount: number;
  bonusAmount: number;
  totalCommissionAmount: number;
  paidAmount: number;
  remainingAmount: number;
  currencyCode: string;
  status: CommissionStatusValue;
  isDisclosedToBrokerage: boolean;
  eligibilityNotes: string | null;
  internalFinanceNotes: string | null;
  cancellationReason: string | null;
  eligibleAtUtc: string | null;
  approvedAtUtc: string | null;
  paidInFullAtUtc: string | null;
  createdAtUtc: string;
  rowVersion: string;
}

export interface CommissionPayment {
  id: string;
  amount: number;
  currencyCode: string;
  paymentMethod: CommissionPaymentMethodValue;
  referenceNumber: string;
  paidAtUtc: string;
  sharedNote: string | null;
  internalFinanceNote: string | null;
  recordedByDisplayName: string;
  createdAtUtc: string;
}

export interface CommissionHistoryItem {
  id: string;
  actorDisplayName: string;
  eventType: string;
  fromStatus: CommissionStatusValue | null;
  toStatus: CommissionStatusValue | null;
  previousAmount: number | null;
  newAmount: number | null;
  summary: string;
  isInternalOnly: boolean;
  occurredAtUtc: string;
}

export interface CommissionRecordDetail {
  summary: CommissionRecordSummary;
  payments: CommissionPayment[];
  history: CommissionHistoryItem[];
}

export interface CommissionOverviewSummary {
  totalRecords: number;
  pendingCount: number;
  eligibleCount: number;
  approvedCount: number;
  partiallyPaidCount: number;
  paidCount: number;
  cancelledCount: number;
  totalCommissionAmount: number;
  totalPaidAmount: number;
  totalRemainingAmount: number;
  currencyCode: string;
}

export interface CommissionRecordQueryFilter {
  developerId?: string;
  brokerageId?: string;
  projectId?: string;
  dealId?: string;
  status?: CommissionStatusValue;
  search?: string;
  page?: number;
  pageSize?: number;
}

export const commissionsApi = {
  listPlans: () => api.get<CommissionPlan[]>('/commissions/plans'),
  getPlan: (planId: string) => api.get<CommissionPlanDetail>(`/commissions/plans/${planId}`),
  createPlan: (payload: CreateCommissionPlanPayload) => api.post<CommissionPlan>('/commissions/plans', payload),
  updatePlan: (planId: string, payload: CreateCommissionPlanPayload & { rowVersion?: string | null }) =>
    api.put<CommissionPlan>(`/commissions/plans/${planId}`, payload),
  deletePlan: (planId: string) => api.delete(`/commissions/plans/${planId}`),

  createRule: (planId: string, payload: CreateCommissionRulePayload) =>
    api.post<CommissionRule>(`/commissions/plans/${planId}/rules`, payload),
  updateRule: (ruleId: string, payload: CreateCommissionRulePayload) =>
    api.put<CommissionRule>(`/commissions/rules/${ruleId}`, payload),
  deleteRule: (ruleId: string) => api.delete(`/commissions/rules/${ruleId}`),

  previewForDeal: (dealId: string, evaluatedAtUtc?: string | null) =>
    api.post<CommissionCalculationPreview>('/commissions/preview', { dealId, evaluatedAtUtc: evaluatedAtUtc ?? null }),

  summary: () => api.get<CommissionOverviewSummary>('/commissions/summary'),
  listRecords: (filter: CommissionRecordQueryFilter = {}) =>
    api.get<Page<CommissionRecordSummary>>(`/commissions/records${query({ ...filter })}`),
  getRecord: (recordId: string) => api.get<CommissionRecordDetail>(`/commissions/records/${recordId}`),
  createRecord: (payload: CreateCommissionRecordPayload) =>
    api.post<CommissionRecordDetail>('/commissions/records', payload),
  updateRecord: (recordId: string, payload: UpdateCommissionRecordPayload) =>
    api.put<CommissionRecordSummary>(`/commissions/records/${recordId}`, payload),
  transitionStatus: (recordId: string, payload: TransitionCommissionStatusPayload) =>
    api.post<CommissionRecordSummary>(`/commissions/records/${recordId}/status`, payload),
  recordPayment: (recordId: string, payload: RecordCommissionPaymentPayload) =>
    api.post<CommissionRecordDetail>(`/commissions/records/${recordId}/payments`, payload),
  exportCsvUrl: (filter: Pick<CommissionRecordQueryFilter, 'brokerageId' | 'projectId' | 'status' | 'search'> = {}) => {
    const path = `/api/v1/commissions/records/export${query({ ...filter })}`;
    try {
      return resolveUrl(path);
    } catch {
      return path;
    }
  },
};
