import { adminBillingApi, billingApi, type BillingRegionCode, type SubscriptionStatusValue } from '@yallabroker/core';

const KEY = ['admin', 'billing'] as const;

export const adminBillingSummaryQuery = { queryKey: [...KEY, 'summary'] as const, queryFn: adminBillingApi.summary };
export const adminSubscriptionsQuery = (status?: SubscriptionStatusValue) => ({
  queryKey: [...KEY, 'subscriptions', status ?? 'all'] as const,
  queryFn: () => adminBillingApi.subscriptions({ status, pageSize: 100 }),
});
export const regionPricesQuery = (region: BillingRegionCode) => ({
  queryKey: [...KEY, 'prices', region] as const,
  queryFn: () => billingApi.getPricing({ previewRegion: region }),
});
