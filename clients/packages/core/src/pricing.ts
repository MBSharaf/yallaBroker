import { api, query } from './client';
import type { CompanyRole } from './onboarding';

export type PlanCode = 'starter' | 'growth' | 'enterprise' | 'free' | 'pro' | 'business' | 'vip';

export interface PlanPriceItem {
  planCode: PlanCode;
  audience: CompanyRole;
  displayNameEn: string;
  displayNameAr: string;
  amount: number;
  regularAmount: number | null;
  currency: string;
  startsAt: boolean;
  isHighlighted: boolean;
  isFallbackPrice: boolean;
}

export interface RegionalPricingResponse {
  detectedCountryCode: string;
  resolvedCountryCode: string;
  currency: string;
  isFallbackToDefault: boolean;
  plans: PlanPriceItem[];
}

export interface CheckoutQuoteRequest {
  planCode: PlanCode;
  paymentBillingCountryCode?: string | null;
}

export interface CheckoutQuoteResponse {
  planCode: PlanCode;
  audience: CompanyRole;
  authoritativeCountryCode: string;
  resolvedPriceCountryCode: string;
  currency: string;
  amount: number;
  regularAmount: number | null;
  startsAt: boolean;
  pricingSource: string;
}

export interface GetPlansOptions {
  /** Optional development-only override sent via X-Test-Country header. */
  testCountry?: string;
}

export const pricing = {
  getPlans(audience?: CompanyRole, options?: GetPlansOptions) {
    const extraHeaders = options?.testCountry ? { 'X-Test-Country': options.testCountry } : undefined;
    return api.get<RegionalPricingResponse>(`/pricing/plans${query({ audience })}`, extraHeaders);
  },

  quoteCheckout(body: CheckoutQuoteRequest) {
    return api.post<CheckoutQuoteResponse>('/pricing/checkout-quote', body);
  },
};
