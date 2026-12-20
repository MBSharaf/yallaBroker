import { queryOptions } from '@tanstack/react-query';
import { team } from '@yallabroker/core';

// Everything below "team" reloads together after a change: the lists count each other.
export const TEAM_KEY = ['team'];
export const rolesQuery = queryOptions({ queryKey: ['team', 'roles'], queryFn: team.roles });
export const groupsQuery = queryOptions({ queryKey: ['team', 'groups'], queryFn: team.groups });
export const invitationsQuery = queryOptions({
  queryKey: ['team', 'invitations'],
  queryFn: team.invitations,
});
export const membersQuery = (search: string) =>
  queryOptions({ queryKey: ['team', 'members', search], queryFn: () => team.members({ search }) });
export const memberQuery = (id: string) =>
  queryOptions({ queryKey: ['team', 'member', id], queryFn: () => team.member(id) });
export const activityQuery = (id: string) =>
  queryOptions({ queryKey: ['team', 'activity', id], queryFn: () => team.activity(id) });
export const catalogQuery = queryOptions({
  queryKey: ['permission-catalog'],
  queryFn: team.catalog,
  staleTime: Infinity,
});
