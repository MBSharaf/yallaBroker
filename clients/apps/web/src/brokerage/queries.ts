import { queryOptions } from '@tanstack/react-query';
import { brokerageApi } from '@yallabroker/core';

export const BROKERAGE_KEY = ['brokerage'] as const;
export const BROKERAGE_PROFILE_KEY = ['brokerage', 'profile'] as const;

export const brokerageOverviewQuery = queryOptions({
  queryKey: ['brokerage', 'overview'],
  queryFn: () => brokerageApi.overview(),
});

export const brokerageProfileQuery = queryOptions({
  queryKey: BROKERAGE_PROFILE_KEY,
  queryFn: () => brokerageApi.profile(),
});
