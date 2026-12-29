import type { Page } from './admin';
import { api, query } from './client';
import type { Locale } from './errors';

export const BillingAudienceType = {
  Developer: 1,
  Brokerage: 2,
  AddOn: 3,
  LaunchBoost: 4,
} as const;
export type BillingAudienceTypeValue = (typeof BillingAudienceType)[keyof typeof BillingAudienceType];

export const PaymentTransactionStatus = {
  Pending: 1,
  Succeeded: 2,
  Failed: 3,
  Refunded: 4,
} as const;
export type PaymentTransactionStatusValue =
  (typeof PaymentTransactionStatus)[keyof typeof PaymentTransactionStatus];

export const SubscriptionStatus = {
  Active: 1,
  PastDue: 2,
  Cancelled: 3,
  Expired: 4,
} as const;
export type SubscriptionStatusValue = (typeof SubscriptionStatus)[keyof typeof SubscriptionStatus];

export type BillingRegionCode = 'EG' | 'SA' | 'AE' | 'INTL';

export interface RegionalPlanItem {
  planCode: string;
  audienceType: BillingAudienceTypeValue;
  nameEn: string;
  nameAr: string;
  descriptionEn: string;
  descriptionAr: string;
  includedSeats: number | null;
  startsAt: boolean;
  isHighlighted: boolean;
  grantsPlatformVip: boolean;
  features: string[];
  regionCode: BillingRegionCode;
  currencyCode: string;
  /** Strictly cosmetic strikethrough anchor (never discounted again!). */
  displayOriginalAmount: number | null;
  /** Authoritative final post-discount price billed via Paymob. */
  actualAmount: number;
  marketingDiscountBadge: string | null;
}

export interface BillingRegionalCatalog {
  resolvedRegion: BillingRegionCode;
  currencyCode: string;
  currencySymbol: string;
  isGeoLocked: boolean;
  resolutionSource: string;
  developerPlans: RegionalPlanItem[];
  brokeragePlans: RegionalPlanItem[];
  addOns: RegionalPlanItem[];
  launchBoosts: RegionalPlanItem[];
}

/**
 * Server-side price authority: clients NEVER send amount, currency, or discount!
 * Paymob amount is always computed server-side from RegionalPlanPrices.ActualAmount.
 */
export interface CreatePaymobCheckoutRequest {
  planCode: string;
  quantity?: number;
  idempotencyKey?: string;
  /** Required for a Launch Boost: the project it promotes. */
  targetProjectId?: string;
  discountCode?: string;
}

export interface PaymobCheckoutResponse {
  transactionId: string;
  planCode: string;
  regionCode: BillingRegionCode;
  currencyCode: string;
  amountCents: number;
  paymobIntentionId: string;
  checkoutUrl: string;
  isSandbox: boolean;
}

export interface PaymentTransaction {
  id: string;
  planCode: string;
  quantity: number;
  regionCode: BillingRegionCode;
  currencyCode: string;
  expectedAmountCents: number;
  paidAmountCents: number | null;
  status: PaymentTransactionStatusValue;
  paymobIntentionId: string | null;
  paymobTransactionId: string | null;
  failureReason: string | null;
  createdAtUtc: string;
  completedAtUtc: string | null;
  discountCode?: string | null;
}

export interface TenantSubscription {
  id: string;
  planCode: string;
  regionCode: BillingRegionCode;
  currencyCode: string;
  lockedActualAmount: number;
  status: SubscriptionStatusValue;
  currentPeriodStartUtc: string;
  currentPeriodEndUtc: string;
  autoRenew: boolean;
  extraSeatsPurchased: number;
  extraAiMessagesBalance: number;
  grantsPlatformVip: boolean;
}

export interface PaymobSandboxCompleteResponse {
  processed: boolean;
  duplicateIgnored: boolean;
  transactionId: string | null;
  status: string;
}

export interface GetBillingCatalogOptions {
  /** Strictly for Development / Platform Admin QA display preview (NEVER used during checkout). */
  previewRegion?: BillingRegionCode;
}

const CURRENCY_AR: Record<string, string> = { EGP: 'بالجنيه', SAR: 'بالريال', AED: 'بالدرهم', USD: 'بالدولار' };

export function formatBillingRegionLabel(regionCode: string, currencyCode: string, locale: Locale): string {
  const code = regionCode.trim().toUpperCase();
  const currencyAr = CURRENCY_AR[currencyCode] ?? currencyCode;
  const labels: Record<string, { en: string; ar: string }> = {
    EG: { en: `Prices for Egypt (${currencyCode})`, ar: `أسعار مصر (${currencyAr})` },
    SA: { en: `Prices for Saudi Arabia (${currencyCode})`, ar: `أسعار السعودية (${currencyAr})` },
    AE: { en: `Prices for UAE (${currencyCode})`, ar: `أسعار الإمارات (${currencyAr})` },
    INTL: { en: `International Pricing (${currencyCode})`, ar: `الأسعار الدولية (${currencyAr})` },
  };
  const entry = labels[code] ?? labels.INTL;
  return entry ? entry[locale] : `${code} (${currencyCode})`;
}

export function generateBillingIdempotencyKey(planCode: string): string {
  const rand = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `yb-${planCode.toLowerCase()}-${rand}`;
}

/** Grace: a developer without a running plan that still has days to pay. */
export const CompanyPlanState = { Paid: 1, Grace: 2, Stopped: 3, Free: 4, Trial: 5 } as const;
export type CompanyPlanStateValue = (typeof CompanyPlanState)[keyof typeof CompanyPlanState];

/** One company in the platform team's table. The added numbers and the messages belong to the chosen month. */
export interface CompanyUsageRow {
  companyId: string;
  companyName: string;
  companyType: number;
  planCode: string;
  planNameEn: string | null;
  planNameAr: string | null;
  state: CompanyPlanStateValue;
  monthlyAmount: number | null;
  currencyCode: string | null;
  endsAtUtc: string | null;
  /** When the running plan or free month began. */
  startsAtUtc?: string | null;
  /** Empty when no money was received for the running plan. */
  lastPaidAtUtc?: string | null;
  usedSeats: number;
  maxSeats: number | null;
  addedSeats: number;
  usedProjects: number;
  maxProjects: number | null;
  addedProjects: number;
  aiMessages: number;
  monthlyAiMessages: number | null;
  purchasedAiMessages: number;
}

export interface CompanyUsageFilter {
  /** The first day of the month, as 2026-12-01. */
  month?: string;
  type?: number;
  state?: CompanyPlanStateValue;
  search?: string;
}

/** What the company may use and what it used. A null limit means unlimited. */
export interface CompanyUsage {
  planCode: string;
  hasPaidPlan: boolean;
  /** Set during a developer's free first month. */
  trialStartedAtUtc?: string | null;
  maxSeats: number | null;
  maxProjects: number | null;
  monthlyAiMessages: number | null;
  aiMessagesUsedThisMonth: number;
  purchasedAiMessages: number;
  /** A developer without a running plan stops adding anything new at this time. */
  worksUntilUtc: string | null;
  isStopped: boolean;
  state: CompanyPlanStateValue;
  /** Working employees and open invitations. */
  usedSeats: number;
  usedProjects: number;
}

export interface AdminSubscription {
  id: string;
  companyId: string;
  companyName: string | null;
  planCode: string;
  planNameEn: string | null;
  planNameAr: string | null;
  regionCode: BillingRegionCode;
  currencyCode: string;
  monthlyAmount: number;
  status: SubscriptionStatusValue;
  currentPeriodStartUtc?: string;
  currentPeriodEndUtc: string;
}

export interface AdminBillingSummary {
  activeSubscriptions: number;
  endingThisWeek: number;
  expiredSubscriptions: number;
  failedPaymentsLast30Days: number;
  regions: { regionCode: BillingRegionCode; activeSubscriptions: number }[];
  /** `month` is the first day of the month. */
  revenue: { month: string; currencyCode: string; amount: number }[];
}

export interface AdminCompanyBilling {
  usage: CompanyUsage;
  subscription: AdminSubscription | null;
  payments: PaymentTransaction[];
  /** Newest first. */
  aiMonths: { month: string; messages: number }[];
}

export interface DiscountCode {
  id: string;
  code: string;
  percentOff: number;
  planCode: string | null;
  maxUses: number | null;
  uses: number;
  startsAtUtc: string;
  endsAtUtc: string;
  isStopped: boolean;
  isOpen: boolean;
}

export type DiscountCodeInput = Pick<DiscountCode, 'code' | 'percentOff' | 'planCode' | 'maxUses' | 'startsAtUtc' | 'endsAtUtc'>;

export const adminBillingApi = {
  companyUsage: (params: CompanyUsageFilter & { page?: number; pageSize?: number }) =>
    api.get<Page<CompanyUsageRow>>(`/admin/billing/companies${query({ ...params })}`),
  exportCompanyUsage: (params: CompanyUsageFilter, lang: string) => api.file(`/admin/billing/companies/export${query({ ...params, lang })}`),
  company: (companyId: string) => api.get<AdminCompanyBilling>(`/admin/billing/companies/${companyId}`),
  /** The same plan adds months. Another plan starts now, and the unused time is carried over by its value. */
  grantPlan: (companyId: string, body: { planCode: string; months: number; reason: string }) =>
    api.post<AdminCompanyBilling>(`/admin/billing/companies/${companyId}/plan`, body),
  grantAiMessages: (companyId: string, body: { messages: number; reason: string }) =>
    api.post<AdminCompanyBilling>(`/admin/billing/companies/${companyId}/ai-messages`, body),
  savePrice: (planCode: string, region: string, body: { actualAmount: number; originalAmount: number | null }) =>
    api.put(`/admin/billing/prices/${planCode}/${region}`, body),
  discountCodes: () => api.get<DiscountCode[]>('/admin/billing/discount-codes'),
  createDiscountCode: (body: DiscountCodeInput) => api.post<DiscountCode>('/admin/billing/discount-codes', body),
  stopDiscountCode: (id: string) => api.post(`/admin/billing/discount-codes/${id}/stop`),
  exportRevenue: (lang: string) => api.file(`/admin/billing/revenue/export?lang=${lang}`),
  summary: () => api.get<AdminBillingSummary>('/admin/billing/summary'),
  subscriptions: (params: { status?: SubscriptionStatusValue; page?: number; pageSize?: number } = {}) =>
    api.get<Page<AdminSubscription>>(`/admin/billing/subscriptions${query({ ...params })}`),
};

export const billingApi = {
  getPricing(options?: GetBillingCatalogOptions) {
    return api.get<BillingRegionalCatalog>(
      `/billing/pricing${query({ previewRegion: options?.previewRegion })}`,
    );
  },

  /** Null for a company that never had a plan. The server then answers with an empty body. */
  async getSubscription() {
    return (await api.get<TenantSubscription | undefined>('/billing/subscription')) ?? null;
  },

  getUsage() {
    return api.get<CompanyUsage>('/billing/usage');
  },

  listTransactions(page = 1, pageSize = 20) {
    return api.get<Page<PaymentTransaction>>(`/billing/transactions${query({ page, pageSize })}`);
  },

  getTransactionById(transactionId: string) {
    return api.get<PaymentTransaction>(`/billing/transactions/${encodeURIComponent(transactionId)}`);
  },

  createPaymobCheckout(request: CreatePaymobCheckoutRequest) {
    // Strictly sanitize payload so client-side code can never accidentally forward a price or currency.
    const safePayload: CreatePaymobCheckoutRequest = {
      planCode: request.planCode,
      quantity: request.quantity ?? 1,
      idempotencyKey: request.idempotencyKey ?? generateBillingIdempotencyKey(request.planCode),
      targetProjectId: request.targetProjectId,
      discountCode: request.discountCode,
    };
    return api.post<PaymobCheckoutResponse>('/billing/paymob/checkout', safePayload);
  },

  /** Null `planCode` means every plan. */
  checkDiscount(code: string) {
    return api.post<{ code: string; percentOff: number; planCode: string | null }>('/billing/discount-codes/check', { code });
  },

  sandboxComplete(transactionId: string) {
    return api.post<PaymobSandboxCompleteResponse>(
      `/billing/paymob/sandbox-complete/${encodeURIComponent(transactionId)}`,
    );
  },
};
