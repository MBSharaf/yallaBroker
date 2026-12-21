import { queryOptions } from '@tanstack/react-query';
import { catalog } from '@yallabroker/core';

/** Every developer query starts with this key, so one refresh covers units, projects and totals. */
export const DEVELOPER_KEY = ['developer'];

export const overviewQuery = queryOptions({ queryKey: [...DEVELOPER_KEY, 'overview'], queryFn: catalog.overview });
export const projectsQuery = queryOptions({ queryKey: [...DEVELOPER_KEY, 'projects'], queryFn: catalog.projects });
export const projectQuery = (id: string) =>
  queryOptions({ queryKey: [...DEVELOPER_KEY, 'project', id], queryFn: () => catalog.project(id) });
export const partnersQuery = queryOptions({ queryKey: [...DEVELOPER_KEY, 'partners'], queryFn: catalog.partners });
export const profileQuery = queryOptions({ queryKey: [...DEVELOPER_KEY, 'profile'], queryFn: catalog.profile });
