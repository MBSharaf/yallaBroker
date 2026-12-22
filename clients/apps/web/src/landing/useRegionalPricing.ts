import { queryOptions, useQuery } from '@tanstack/react-query';
import {
  billingApi,
  type BillingRegionCode,
  type BillingRegionalCatalog,
  type CompanyRole,
  type RegionalPlanItem,
} from '@yallabroker/core';

export type PricingTab = CompanyRole | 'addons';

function readDevPreviewRegion(): BillingRegionCode | undefined {
  if (!import.meta.env.DEV || typeof window === 'undefined') return undefined;
  const params = new URLSearchParams(window.location.search);
  const raw = (params.get('previewRegion') ?? params.get('testCountry'))?.trim().toUpperCase();
  if (raw === 'EG' || raw === 'SA' || raw === 'AE' || raw === 'INTL') return raw;
  return undefined;
}

export function billingPricingQuery(previewRegion?: BillingRegionCode) {
  return queryOptions({
    queryKey: ['billing', 'pricing', previewRegion ?? 'auto'] as const,
    queryFn: () => billingApi.getPricing(previewRegion ? { previewRegion } : undefined),
    staleTime: 5 * 60_000,
  });
}

export interface UseRegionalPricingResult {
  catalog: BillingRegionalCatalog | undefined;
  plans: readonly RegionalPlanItem[];
  addOns: readonly RegionalPlanItem[];
  launchBoosts: readonly RegionalPlanItem[];
  resolvedRegion: BillingRegionCode | undefined;
  currencyCode: string | undefined;
  isGeoLocked: boolean;
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  refetch: () => Promise<unknown>;
}

/** Fetches 4-region Geo-Pricing catalog once via TanStack Query and derives active tab items during render. */
export function useRegionalPricing(tab: PricingTab): UseRegionalPricingResult {
  const previewRegion = readDevPreviewRegion();
  const query = useQuery(billingPricingQuery(previewRegion));
  const data = query.data;

  const plans =
    tab === 'developer'
      ? (data?.developerPlans ?? [])
      : tab === 'brokerage'
        ? (data?.brokeragePlans ?? [])
        : [...(data?.addOns ?? []), ...(data?.launchBoosts ?? [])];

  return {
    catalog: data,
    plans,
    addOns: data?.addOns ?? [],
    launchBoosts: data?.launchBoosts ?? [],
    resolvedRegion: data?.resolvedRegion,
    currencyCode: data?.currencyCode,
    isGeoLocked: data?.isGeoLocked ?? false,
    isLoading: query.isPending,
    isError: query.isError,
    error: query.error,
    refetch: () => query.refetch(),
  };
}
