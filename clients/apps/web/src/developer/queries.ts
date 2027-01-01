import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { catalog, drawings, isReading } from '@yallabroker/core';

const ALL_UNITS_PAGE = 100;
const MAX_UNIT_PAGES = 10;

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

const READING_MS = 8_000;

/** Asks again by itself while pages are being read. */
export const drawingsQuery = (projectId: string) =>
  queryOptions({
    queryKey: [...DEVELOPER_KEY, 'drawings', projectId],
    queryFn: () => drawings.get(projectId),
    refetchInterval: ({ state }) => (state.data && isReading(state.data) ? READING_MS : false),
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

export const whatsAppQuery = (projectId: string, language: string, unitId?: string) =>
  queryOptions({
    queryKey: [...DEVELOPER_KEY, 'whatsapp', projectId, language, unitId ?? 'project'],
    queryFn: () => catalog.whatsApp(projectId, language, unitId),
    retry: false,
  });

/** Every unit of a project, for the building and the totals. The server gives at most 100 at a time. */
export const allUnitsQuery = (projectId: string) =>
  queryOptions({
    queryKey: [...DEVELOPER_KEY, 'all-units', projectId],
    queryFn: async () => {
      const first = await catalog.units({ projectId, page: 1, pageSize: ALL_UNITS_PAGE });
      const pages = Math.min(MAX_UNIT_PAGES, Math.ceil(first.totalCount / ALL_UNITS_PAGE));
      const rest = await Promise.all(
        Array.from({ length: Math.max(0, pages - 1) }, (_, i) => catalog.units({ projectId, page: i + 2, pageSize: ALL_UNITS_PAGE })),
      );
      return [first, ...rest].flatMap((page) => page.items);
    },
  });
