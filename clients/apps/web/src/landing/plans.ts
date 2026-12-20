import type { CompanyRole } from '@yallabroker/core';

/** Approved launch prices, EGP per month. Source: docs/BUSINESS_AND_MARKET_STUDY.md */
export interface Plan {
  id: 'starter' | 'growth' | 'enterprise' | 'free' | 'pro' | 'business' | 'vip';
  price: number;
  regularPrice?: number;
  /** "From" pricing, shown as 36,000+. */
  startsAt?: boolean;
  /** The one emerald card of the row. */
  highlighted?: boolean;
}

export const PLANS: Record<CompanyRole, Plan[]> = {
  developer: [
    { id: 'starter', price: 8_550, regularPrice: 11_400 },
    { id: 'growth', price: 16_500, regularPrice: 22_000, highlighted: true },
    { id: 'enterprise', price: 36_000, regularPrice: 48_000, startsAt: true },
  ],
  brokerage: [
    { id: 'free', price: 0 },
    { id: 'pro', price: 2_550, regularPrice: 3_400 },
    { id: 'business', price: 5_550, regularPrice: 7_400 },
    { id: 'vip', price: 8_550, regularPrice: 11_400, highlighted: true },
  ],
};

const amount = new Intl.NumberFormat('en-US');

export const formatAmount = (value: number, startsAt = false) =>
  `${amount.format(value)}${startsAt ? '+' : ''}`;
