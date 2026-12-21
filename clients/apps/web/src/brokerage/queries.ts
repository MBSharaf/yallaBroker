import { queryOptions } from '@tanstack/react-query';
import { brokerageApi } from '@yallabroker/core';

export const BROKERAGE_KEY = ['brokerage'] as const;
export const BROKERAGE_PROFILE_KEY = ['brokerage', 'profile'] as const;

export const brokerageOverviewQuery = queryOptions({
  queryKey: ['brokerage', 'overview'],
  queryFn: () => brokerageApi.overview(),
});

export const brokerageWorkspaceQuery = queryOptions({
  queryKey: ['brokerage', 'workspace'],
  queryFn: () => brokerageApi.workspace(),
});

export const brokerageTeamActivityQuery = (userId?: string) =>
  queryOptions({
    queryKey: ['brokerage', 'team-activity', userId ?? 'all'],
    queryFn: () => brokerageApi.teamActivity({ userId, limit: 30 }),
  });

export const brokerageProfileQuery = queryOptions({
  queryKey: BROKERAGE_PROFILE_KEY,
  queryFn: () => brokerageApi.profile(),
});
