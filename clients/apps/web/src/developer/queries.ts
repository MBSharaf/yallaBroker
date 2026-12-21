import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { catalog } from '@yallabroker/core';

/** Every developer query starts with this key, so one refresh covers units, projects and totals. */
export const DEVELOPER_KEY = ['developer'] as const;

export const overviewQuery = queryOptions({ queryKey: [...DEVELOPER_KEY, 'overview'], queryFn: catalog.overview });
export const projectsQuery = queryOptions({ queryKey: [...DEVELOPER_KEY, 'projects'], queryFn: catalog.projects });
export const projectQuery = (id: string) =>
  queryOptions({ queryKey: [...DEVELOPER_KEY, 'project', id], queryFn: () => catalog.project(id) });
export const partnersQuery = queryOptions({ queryKey: [...DEVELOPER_KEY, 'partners'], queryFn: catalog.partners });
export const profileQuery = queryOptions({ queryKey: [...DEVELOPER_KEY, 'profile'], queryFn: catalog.profile });
export const postsQuery = queryOptions({ queryKey: [...DEVELOPER_KEY, 'posts'], queryFn: () => catalog.posts() });
export const offersQuery = queryOptions({ queryKey: [...DEVELOPER_KEY, 'offers'], queryFn: () => catalog.offers() });

export const unitsQuery = (filter: { projectId?: string; status?: number; search?: string; page?: number; pageSize?: number }) =>
  queryOptions({
    queryKey: [...DEVELOPER_KEY, 'units', filter],
    queryFn: () => catalog.units(filter),
    placeholderData: keepPreviousData,
  });

export const unitHistoryQuery = (unitId: string) =>
  queryOptions({ queryKey: [...DEVELOPER_KEY, 'history', unitId], queryFn: () => catalog.unitHistory(unitId) });

export const assetsQuery = (ownerKind: number, ownerId: string) =>
  queryOptions({
    queryKey: [...DEVELOPER_KEY, 'assets', ownerKind, ownerId],
    queryFn: () => catalog.assets(ownerKind, ownerId),
  });

export const grantsQuery = (targetKind: number, targetId: string) =>
  queryOptions({
    queryKey: [...DEVELOPER_KEY, 'grants', targetKind, targetId],
    queryFn: () => catalog.visibilityGrants(targetKind, targetId),
  });

export const brokerageSearchQuery = (name: string) =>
  queryOptions({
    queryKey: [...DEVELOPER_KEY, 'brokerages', name],
    queryFn: () => catalog.searchBrokerages(name),
  });

export const whatsAppQuery = (projectId: string, language: string) =>
  queryOptions({
    queryKey: [...DEVELOPER_KEY, 'whatsapp', projectId, language],
    queryFn: () => catalog.whatsApp(projectId, language),
    retry: false,
  });
