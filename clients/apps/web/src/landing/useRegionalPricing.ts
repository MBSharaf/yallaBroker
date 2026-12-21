import { queryOptions, useQuery } from '@tanstack/react-query';
import { pricing, type CompanyRole, type PlanPriceItem } from '@yallabroker/core';

function readDevTestCountry(): string | undefined {
  if (!import.meta.env.DEV || typeof window === 'undefined') return undefined;
  const raw = new URLSearchParams(window.location.search).get('testCountry')?.trim();
  return raw ? raw.toUpperCase() : undefined;
}

export function regionalPricingQuery(testCountry?: string) {
  return queryOptions({
    queryKey: ['pricing', 'plans', testCountry ?? 'auto'] as const,
    queryFn: () => pricing.getPlans(undefined, testCountry ? { testCountry } : undefined),
    staleTime: 5 * 60_000,
  });
}

export interface UseRegionalPricingResult {
  plans: readonly PlanPriceItem[];
  detectedCountryCode: string | undefined;
  resolvedCountryCode: string | undefined;
  currency: string | undefined;
  isFallbackToDefault: boolean;
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  refetch: () => Promise<unknown>;
}

/** Fetches Geo-IP regional plans once via TanStack Query and derives the active audience slice during render. */
export function useRegionalPricing(audience: CompanyRole): UseRegionalPricingResult {
  const testCountry = readDevTestCountry();
  const query = useQuery(regionalPricingQuery(testCountry));
  const plans = (query.data?.plans ?? []).filter((plan) => plan.audience === audience);

  return {
    plans,
    detectedCountryCode: query.data?.detectedCountryCode,
    resolvedCountryCode: query.data?.resolvedCountryCode,
    currency: query.data?.currency,
    isFallbackToDefault: query.data?.isFallbackToDefault ?? false,
    isLoading: query.isPending,
    isError: query.isError,
    error: query.error,
    refetch: () => query.refetch(),
  };
}
