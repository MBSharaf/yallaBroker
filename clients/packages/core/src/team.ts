import { api, query } from './client';

export const DataScope = { Own: 1, Team: 2, Company: 3 } as const;
export const MembershipStatus = { Active: 1, Deactivated: 2 } as const;
export const InvitationStatus = { Pending: 1, Accepted: 2, Cancelled: 3, Expired: 4 } as const;

/** Features that some plans do not include. The same names as on the server. */
export type PlanFeature = 'commissions' | 'vip_partners' | 'reports' | 'team_supervision' | 'custom_permissions';

export interface MyPermissions {
  dataScope: number;
  isCompanyOwner: boolean;
  effectivePermissions: string[];
  /** What the company's plan does not include. Left out by a server that is older than the app. */
  lockedFeatures?: PlanFeature[];
}

export interface PermissionItem {
  key: string;
  module: string;
  displayNameEn: string;
  displayNameAr: string;
}

export interface TeamGroup {
  id: string;
  name: string;
  description: string | null;
  leaderMembershipId: string | null;
  membersCount: number;
}

export interface RoleSummary {
  id: string;
  name: string;
  isOwnerRole: boolean;
}

export interface Role extends RoleSummary {
  description: string;
  isSystemDefault: boolean;
  activeMembersCount: number;
  permissions: string[];
}

export interface Member {
  membershipId: string;
  userId: string;
  email: string;
  fullName: string;
  phoneNumber: string | null;
  jobTitle: string;
  teamId: string | null;
  teamName: string | null;
  dataScope: number;
  isCompanyOwner: boolean;
  status: number;
  joinedAtUtc: string;
  roles: RoleSummary[];
}

export interface PermissionOverride {
  permissionKey: string;
  isGranted: boolean;
  reason?: string | null;
}

export interface MemberDetail extends Member {
  permissionOverrides: PermissionOverride[];
  effectivePermissions: string[];
}

export interface MemberUpdate {
  fullName: string;
  phoneNumber: string | null;
  jobTitle: string;
  teamId: string | null;
  dataScope: number;
  roleIds: string[];
}

export interface ActivityEntry {
  id: number;
  summary: string;
  occurredAtUtc: string;
}

export interface Invitation {
  id: string;
  email: string;
  fullName: string;
  jobTitle: string;
  roleName: string;
  status: number;
  expiresAtUtc: string;
}

export interface NewInvitation {
  email: string;
  fullName: string;
  jobTitle: string;
  roleId: string;
  teamId: string | null;
  dataScope: number;
}

export interface RoleInput {
  name: string;
  description: string;
  permissions: string[];
}

export interface TeamGroupInput {
  name: string;
  description: string | null;
  leaderMembershipId: string | null;
}

const member = (id: string) => `/team/members/${id}`;

export const team = {
  myPermissions: () => api.get<MyPermissions>('/team/my-permissions'),
  catalog: () => api.get<PermissionItem[]>('/team/permissions/catalog'),

  members: (filter: { search?: string; status?: number } = {}) =>
    api.get<Member[]>(`/team/members${query(filter)}`),
  member: (id: string) => api.get<MemberDetail>(member(id)),
  updateMember: (id: string, update: MemberUpdate) => api.patch<MemberDetail>(member(id), update),
  deactivate: (id: string) => api.post(`${member(id)}/deactivate`),
  reactivate: (id: string) => api.post(`${member(id)}/reactivate`),
  remove: (id: string) => api.delete(member(id)),
  activity: (id: string) => api.get<ActivityEntry[]>(`${member(id)}/activity`),
  setOverrides: (id: string, overrides: PermissionOverride[]) =>
    api.put<MemberDetail>(`${member(id)}/permission-overrides`, { overrides }),

  invitations: () =>
    api.get<Invitation[]>(`/team/invitations${query({ status: InvitationStatus.Pending })}`),
  invite: (invitation: NewInvitation) => api.post<Invitation>('/team/invitations', invitation),
  resendInvitation: (id: string) => api.post<Invitation>(`/team/invitations/${id}/resend`),
  cancelInvitation: (id: string) => api.delete(`/team/invitations/${id}`),
  acceptInvitation: (token: string, password: string) =>
    api.post<{ email: string }>('/team/invitations/accept', { token, password }),

  roles: () => api.get<Role[]>('/team/roles'),
  createRole: (role: RoleInput) => api.post<Role>('/team/roles', role),
  updateRole: (id: string, role: RoleInput) => api.put<Role>(`/team/roles/${id}`, role),
  deleteRole: (id: string) => api.delete(`/team/roles/${id}`),

  groups: () => api.get<TeamGroup[]>('/team/groups'),
  createGroup: (group: TeamGroupInput) => api.post<TeamGroup>('/team/groups', group),
  updateGroup: (id: string, group: TeamGroupInput) =>
    api.put<TeamGroup>(`/team/groups/${id}`, group),
  deleteGroup: (id: string) => api.delete(`/team/groups/${id}`),
};
