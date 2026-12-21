import { api, query } from './client';
import type { MarketplaceProjectCard, MarketplaceUnitCard } from './marketplace';

export interface BrokerageProfile {
  companyId: string;
  companyName: string;
  legalName: string;
  countryCode: string;
  goeicRegistryNo: string | null;
  isPlatformVip: boolean;
  verifiedAtUtc: string | null;
  about: string | null;
  website: string | null;
  phone: string | null;
  email: string | null;
  city: string | null;
  specialization: string | null;
}

export interface UpdateBrokerageProfilePayload {
  about: string | null;
  website: string | null;
  phone: string | null;
  email: string | null;
  city: string | null;
  specialization: string | null;
}

export interface BrokerActivityItem {
  id: number;
  userId: string | null;
  actorName: string;
  activityType: string;
  entityType: string;
  entityId: string;
  summary: string;
  occurredAtUtc: string;
}

export interface BrokerageFollowedDevItem {
  developerId: string;
  developerName: string;
  countryCode: string;
  followedAtUtc: string;
}

export interface BrokerageNotificationPreview {
  id: string;
  type: number;
  priority: number;
  titleEn: string;
  titleAr: string;
  bodyEn: string;
  bodyAr: string;
  deepLink: string;
  isRead: boolean;
  createdAtUtc: string;
}

export interface BrokerageTeamMemberSummary {
  userId: string;
  membershipId: string;
  fullName: string;
  email: string;
  jobTitle: string;
  teamId: string | null;
  teamName: string | null;
  dataScope: number;
  isCompanyOwner: boolean;
  followedDevelopersCount: number;
  savedProjectsCount: number;
  savedUnitsCount: number;
  recentActivityCount: number;
}

export interface BrokerageTeamSummary {
  appliedDataScope: number;
  scopedMembersCount: number;
  totalFollowedDevelopers: number;
  totalSavedProjects: number;
  totalSavedUnits: number;
  recentActivitiesLast7Days: number;
  members: BrokerageTeamMemberSummary[];
  recentActivity: BrokerActivityItem[];
}

export interface BrokerageOverview {
  companyId: string;
  companyName: string;
  isPlatformVip: boolean;
  verifiedAtUtc: string | null;
  effectiveDataScope: number;
  canViewTeamActivity: boolean;
  myFollowedDevelopersCount: number;
  totalApprovedDevelopers: number;
  totalProjectsDiscovered: number;
  activeOffersCount: number;
  mySavedProjectsCount: number;
  mySavedUnitsCount: number;
  unreadNotificationsCount: number;
  myLeadsCount: number;
  myDealsCount: number;
  myConversationsCount: number;
  followedDevelopers: BrokerageFollowedDevItem[];
  latestNotifications: BrokerageNotificationPreview[];
  myRecentActivity: BrokerActivityItem[];
  teamSummary: BrokerageTeamSummary | null;
}

export interface BrokerPersonalWorkspace {
  companyId: string;
  companyName: string;
  isPlatformVip: boolean;
  unreadNotificationsCount: number;
  followedDevelopers: BrokerageFollowedDevItem[];
  savedProjects: MarketplaceProjectCard[];
  savedUnits: MarketplaceUnitCard[];
  latestNotifications: BrokerageNotificationPreview[];
  myActivity: BrokerActivityItem[];
}

export const brokerageApi = {
  overview: () => api.get<BrokerageOverview>('/brokerage/overview'),
  workspace: () => api.get<BrokerPersonalWorkspace>('/brokerage/workspace'),
  teamActivity: (params?: { userId?: string; limit?: number }) =>
    api.get<BrokerageTeamSummary>(
      `/brokerage/team-activity${query({ userId: params?.userId, limit: params?.limit })}`,
    ),
  profile: () => api.get<BrokerageProfile>('/brokerage/profile'),
  updateProfile: (payload: UpdateBrokerageProfilePayload) =>
    api.put<BrokerageProfile>('/brokerage/profile', payload),
};
