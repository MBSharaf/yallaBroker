import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import {
  adminCommunities,
  marketplace,
  type ProjectSearchParams,
  type UnitSearchParams,
} from '@yallabroker/core';

export const MARKETPLACE_KEY = ['marketplace'] as const;
export const ADMIN_COMMUNITIES_KEY = ['admin-communities'] as const;

export const overviewQuery = queryOptions({
  queryKey: [...MARKETPLACE_KEY, 'overview'] as const,
  queryFn: () => marketplace.overview(),
});

export const projectsSearchQuery = (params: ProjectSearchParams) =>
  queryOptions({
    queryKey: [...MARKETPLACE_KEY, 'projects', params] as const,
    queryFn: () => marketplace.projects(params),
    placeholderData: keepPreviousData,
  });

export const projectDetailQuery = (projectId: string) =>
  queryOptions({
    queryKey: [...MARKETPLACE_KEY, 'project', projectId] as const,
    queryFn: () => marketplace.project(projectId),
  });

export const unitsSearchQuery = (params: UnitSearchParams) =>
  queryOptions({
    queryKey: [...MARKETPLACE_KEY, 'units', params] as const,
    queryFn: () => marketplace.units(params),
    placeholderData: keepPreviousData,
  });

export const unitDetailQuery = (unitId: string) =>
  queryOptions({
    queryKey: [...MARKETPLACE_KEY, 'unit', unitId] as const,
    queryFn: () => marketplace.unit(unitId),
  });

export const shareCardQuery = (unitId: string) =>
  queryOptions({
    queryKey: [...MARKETPLACE_KEY, 'share-card', unitId] as const,
    queryFn: () => marketplace.shareCard(unitId),
  });

export const developersQuery = (search: string) =>
  queryOptions({
    queryKey: [...MARKETPLACE_KEY, 'developers', search] as const,
    queryFn: () => marketplace.developers({ search: search || undefined, pageSize: 30 }),
  });

export const developerProfileQuery = (developerId: string) =>
  queryOptions({
    queryKey: [...MARKETPLACE_KEY, 'developer', developerId] as const,
    queryFn: () => marketplace.developer(developerId),
  });

export const offersListQuery = queryOptions({
  queryKey: [...MARKETPLACE_KEY, 'offers'] as const,
  queryFn: () => marketplace.offers({ pageSize: 30 }),
});

export const communitiesQuery = queryOptions({
  queryKey: [...MARKETPLACE_KEY, 'communities'] as const,
  queryFn: () => marketplace.communities(),
});

export const communityDetailQuery = (slug: string) =>
  queryOptions({
    queryKey: [...MARKETPLACE_KEY, 'community', slug] as const,
    queryFn: () => marketplace.community(slug),
  });

export const feedQuery = (communityId?: string) =>
  queryOptions({
    queryKey: [...MARKETPLACE_KEY, 'feed', communityId ?? 'all'] as const,
    queryFn: () => marketplace.feed({ communityId: communityId || undefined, pageSize: 25 }),
  });

export const savedQuery = queryOptions({
  queryKey: [...MARKETPLACE_KEY, 'saved'] as const,
  queryFn: () => marketplace.saved(),
});

export const adminCommunitiesListQuery = queryOptions({
  queryKey: ADMIN_COMMUNITIES_KEY,
  queryFn: () => adminCommunities.list(),
});
