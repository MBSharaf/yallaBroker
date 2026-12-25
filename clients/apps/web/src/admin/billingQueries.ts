import { keepPreviousData } from '@tanstack/react-query';
import { adminBillingApi, billingApi, type BillingRegionCode, type CompanyUsageFilter, type SubscriptionStatusValue } from '@yallabroker/core';

export const ADMIN_BILLING_KEY = ['admin', 'billing'] as const;
const KEY = ADMIN_BILLING_KEY;

export const adminBillingSummaryQuery = { queryKey: [...KEY, 'summary'] as const, queryFn: adminBillingApi.summary };
export const adminSubscriptionsQuery = (status?: SubscriptionStatusValue) => ({
  queryKey: [...KEY, 'subscriptions', status ?? 'all'] as const,
  queryFn: () => adminBillingApi.subscriptions({ status, pageSize: 100 }),
});
export const regionPricesQuery = (region: BillingRegionCode) => ({
  queryKey: [...KEY, 'prices', region] as const,
  queryFn: () => billingApi.getPricing({ previewRegion: region }),
});
export const companyBillingQuery = (companyId: string) => ({
  queryKey: [...KEY, 'company', companyId] as const,
  queryFn: () => adminBillingApi.company(companyId),
});
export const companyUsageQuery = (params: CompanyUsageFilter & { page: number }) => ({
  queryKey: [...KEY, 'usage', params] as const,
  queryFn: () => adminBillingApi.companyUsage(params),
  placeholderData: keepPreviousData,
});
export const discountCodesQuery = { queryKey: [...KEY, 'discount-codes'] as const, queryFn: adminBillingApi.discountCodes };
