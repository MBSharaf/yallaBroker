import { api, query } from './client';

export const NotificationType = {
  NewProjectPublished: 1,
  NewUnitPublished: 2,
  UnitPriceUpdated: 3,
  UnitStatusChanged: 4,
  SpecialOfferPublished: 5,
  NewDeveloperPost: 6,
  VipEarlyAccess: 7,
  PrivateVipInventory: 8,
  SponsoredLaunchBoost: 9,
  NewChatMessage: 10,
  HumanReply: 11,
  LeadAccepted: 12,
  LeadRejected: 13,
  LeadUpdated: 14,
  DealStatusChanged: 15,
  NewActivity: 16,
  NewInvitation: 17,
  CompanyApproval: 18,
  PlatformAnnouncement: 19,
  SupportReply: 20,
} as const;

export type NotificationTypeValue = (typeof NotificationType)[keyof typeof NotificationType];

export const NotificationPriority = {
  Normal: 1,
  High: 2,
} as const;

export type NotificationPriorityValue = (typeof NotificationPriority)[keyof typeof NotificationPriority];

export const PushPlatform = {
  Ios: 1,
  Android: 2,
  Web: 3,
} as const;

export type PushPlatformValue = (typeof PushPlatform)[keyof typeof PushPlatform];

export interface NotificationItem {
  id: string;
  type: NotificationTypeValue;
  priority: NotificationPriorityValue;
  titleEn: string;
  titleAr: string;
  bodyEn: string;
  bodyAr: string;
  deepLink: string;
  entityType: string | null;
  entityId: string | null;
  sourceDeveloperTenantId: string | null;
  isRead: boolean;
  readAtUtc: string | null;
  createdAtUtc: string;
}

export interface NotificationPageResponse {
  items: NotificationItem[];
  page: number;
  pageSize: number;
  totalCount: number;
  unreadCount: number;
}

export interface UnreadCountResponse {
  unreadCount: number;
}

export interface NotificationPreference {
  notificationType: NotificationTypeValue;
  category: string;
  labelEn: string;
  labelAr: string;
  inAppEnabled: boolean;
  pushEnabled: boolean;
  emailEnabled: boolean;
}

export interface UpdateNotificationPreferenceItem {
  notificationType: NotificationTypeValue;
  inAppEnabled: boolean;
  pushEnabled: boolean;
  emailEnabled: boolean;
}

export interface RegisterPushDevicePayload {
  platform: PushPlatformValue;
  token: string;
  deviceId?: string | null;
  appVersion?: string | null;
  /** The language of the notifications on this phone. */
  language?: 'ar' | 'en';
}

export interface FollowedDeveloper {
  developerId: string;
  developerName: string;
  countryCode: string;
  followedAtUtc: string;
}

export interface FollowStatusResponse {
  followedDeveloperIds: string[];
}

export interface DispatchSponsoredBoostPayload {
  targetCommunityId?: string | null;
  customHeadlineEn?: string | null;
  customHeadlineAr?: string | null;
}

export interface SponsoredBoostDispatchResult {
  dispatchLogId: string;
  campaignId: string;
  projectId: string;
  targetCommunityId: string | null;
  recipientCount: number;
  pushAttemptCount: number;
  dailyUsedCount: number;
  dailyLimit: number;
  dispatchedAtUtc: string;
}

export interface SponsoredPushDispatchLogItem {
  id: string;
  campaignId: string;
  projectId: string;
  targetCommunityId: string | null;
  recipientCount: number;
  dispatchedAtUtc: string;
}

export interface SponsoredPushQuota {
  dateUtc: string;
  dailyLimit: number;
  usedToday: number;
  remainingToday: number;
  recentDispatches: SponsoredPushDispatchLogItem[];
}

export const notificationsApi = {
  list: (params?: { unreadOnly?: boolean; type?: NotificationTypeValue; page?: number; pageSize?: number }) =>
    api.get<NotificationPageResponse>(
      `/notifications${query({
        unreadOnly: params?.unreadOnly,
        type: params?.type,
        page: params?.page,
        pageSize: params?.pageSize,
      })}`,
    ),
  unreadCount: () => api.get<UnreadCountResponse>('/notifications/unread-count'),
  markRead: (id: string) => api.post(`/notifications/${id}/read`),
  markAllRead: () => api.post<{ markedRead: number }>('/notifications/read-all'),
  preferences: () => api.get<NotificationPreference[]>('/notifications/preferences'),
  updatePreferences: (preferences: UpdateNotificationPreferenceItem[]) =>
    api.put<NotificationPreference[]>('/notifications/preferences', { preferences }),
  registerDevice: (payload: RegisterPushDevicePayload) => api.post('/notifications/devices', payload),
  unregisterDevice: (params?: { token?: string; deviceId?: string }) =>
    api.delete(`/notifications/devices${query({ token: params?.token, deviceId: params?.deviceId })}`),
};

export const followsApi = {
  list: () => api.get<FollowedDeveloper[]>('/marketplace/follows'),
  status: (developerIds?: string[]) =>
    api.get<FollowStatusResponse>(
      `/marketplace/follows/status${developerIds && developerIds.length > 0 ? `?developerIds=${encodeURIComponent(developerIds.join(','))}` : ''}`,
    ),
  follow: (developerId: string) => api.post(`/marketplace/follows/${developerId}`),
  unfollow: (developerId: string) => api.delete(`/marketplace/follows/${developerId}`),
};

export const adminBoostPush = {
  quota: () => api.get<SponsoredPushQuota>('/admin/sponsored-campaigns/push-quota'),
  dispatch: (campaignId: string, payload?: DispatchSponsoredBoostPayload) =>
    api.post<SponsoredBoostDispatchResult>(`/admin/sponsored-campaigns/${campaignId}/push-boost`, payload ?? {}),
  updateAntiSpamLimit: (dailyLimit: number) =>
    api.put<SponsoredPushQuota>('/admin/sponsored-campaigns/anti-spam-limit', { dailyLimit }),
};

/** Maps a web deep link like `/portal/marketplace/projects/{id}` to a mobile Expo Router path. */
export function toMobileDeepLink(deepLink: string): string {
  const projectMatch = /^\/portal\/marketplace\/projects\/([^/?#]+)/.exec(deepLink);
  if (projectMatch) return `/marketplace/project/${projectMatch[1]}`;
  const devMatch = /^\/portal\/marketplace\/developers\/([^/?#]+)/.exec(deepLink);
  if (devMatch) return `/marketplace/developer/${devMatch[1]}`;
  const chatMatch = /^\/portal\/chat\/([^/?#]+)/.exec(deepLink);
  if (chatMatch && chatMatch[1] !== 'dashboard' && chatMatch[1] !== 'agent-settings') {
    return `/chat/${chatMatch[1]}`;
  }
  if (deepLink.startsWith('/portal/chat')) return '/chat';
  const crmLeadMatch = /^\/portal\/crm\/leads\/([^/?#]+)/.exec(deepLink);
  if (crmLeadMatch) return `/crm/lead/${crmLeadMatch[1]}`;
  const crmDealMatch = /^\/portal\/crm\/deals\/([^/?#]+)/.exec(deepLink);
  if (crmDealMatch) return `/crm/deal/${crmDealMatch[1]}`;
  const pipelineLeadMatch = /[?&]leadId=([^&#]+)/.exec(deepLink);
  if (deepLink.startsWith('/portal/pipeline') && pipelineLeadMatch) {
    return `/crm/lead/${pipelineLeadMatch[1]}`;
  }
  const pipelineDealMatch = /[?&]dealId=([^&#]+)/.exec(deepLink);
  if (deepLink.startsWith('/portal/pipeline') && pipelineDealMatch) {
    return `/crm/deal/${pipelineDealMatch[1]}`;
  }
  if (deepLink.startsWith('/portal/pipeline') || deepLink.startsWith('/portal/crm')) {
    return '/pipeline';
  }
  const comParamMatch = /[?&]recordId=([^&#]+)/.exec(deepLink);
  if (deepLink.startsWith('/portal/commissions') && comParamMatch) {
    return `/commissions/${comParamMatch[1]}`;
  }
  const comPathMatch = /^\/portal\/commissions\/([^/?#]+)/.exec(deepLink);
  if (comPathMatch) return `/commissions/${comPathMatch[1]}`;
  if (deepLink.startsWith('/portal/commissions')) return '/commissions';
  const knwParamMatch = /[?&]docId=([^&#]+)/.exec(deepLink);
  if (deepLink.startsWith('/portal/knowledge') && knwParamMatch) {
    return `/knowledge/${knwParamMatch[1]}`;
  }
  const knwPathMatch = /^\/portal\/knowledge\/([^/?#]+)/.exec(deepLink);
  if (knwPathMatch) return `/knowledge/${knwPathMatch[1]}`;
  if (deepLink.startsWith('/portal/knowledge')) return '/knowledge';
  if (deepLink.startsWith('/portal/reports')) return '/reports';
  const unitMatch = /^\/portal\/marketplace\/units\/([^/?#]+)/.exec(deepLink);
  if (unitMatch) return `/marketplace/unit/${unitMatch[1]}`;
  const ownProjectMatch = /^\/portal\/projects\/([^/?#]+)/.exec(deepLink);
  if (ownProjectMatch) return `/project/${ownProjectMatch[1]}`;
  const ticketMatch = /^\/portal\/support\/([^/?#]+)/.exec(deepLink);
  if (ticketMatch) return `/support/${ticketMatch[1]}`;
  for (const page of ['holds', 'targets', 'price-approvals', 'support', 'team', 'projects', 'partners', 'posts', 'offers']) {
    if (deepLink.startsWith(`/portal/${page}`)) return `/${page}`;
  }
  if (deepLink.startsWith('/portal/developer') || deepLink.startsWith('/portal/overview')) return '/overview';
  if (deepLink.startsWith('/portal/log')) return '/company-log';
  if (deepLink.startsWith('/portal/billing')) return '/plans';
  if (deepLink.startsWith('/portal/marketplace')) return '/marketplace';
  if (deepLink.startsWith('/portal/saved')) return '/saved';
  return '/notifications';
}
