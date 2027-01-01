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

/** Pages of the website and where the phone has them. The first match wins, and `$1` is the ID from the address. */
const MOBILE_PAGES: [web: RegExp, mobile: string][] = [
  [/^\/portal\/marketplace\/projects\/([^/?#]+)/, '/marketplace/project/$1'],
  [/^\/portal\/marketplace\/developers\/([^/?#]+)/, '/marketplace/developer/$1'],
  [/^\/portal\/marketplace\/units\/([^/?#]+)/, '/marketplace/unit/$1'],
  [/^\/portal\/marketplace/, '/marketplace'],
  [/^\/portal\/chat\/(?!dashboard|agent-settings)([^/?#]+)/, '/chat/$1'],
  [/^\/portal\/chat/, '/chat'],
  [/^\/portal\/crm\/leads\/([^/?#]+)/, '/crm/lead/$1'],
  [/^\/portal\/crm\/deals\/([^/?#]+)/, '/crm/deal/$1'],
  [/^\/portal\/pipeline.*[?&]leadId=([^&#]+)/, '/crm/lead/$1'],
  [/^\/portal\/pipeline.*[?&]dealId=([^&#]+)/, '/crm/deal/$1'],
  [/^\/portal\/(?:pipeline|crm)/, '/pipeline'],
  [/^\/portal\/commissions.*[?&]recordId=([^&#]+)/, '/commissions/$1'],
  [/^\/portal\/commissions\/([^/?#]+)/, '/commissions/$1'],
  [/^\/portal\/knowledge.*[?&]docId=([^&#]+)/, '/knowledge/$1'],
  [/^\/portal\/knowledge\/([^/?#]+)/, '/knowledge/$1'],
  [/^\/portal\/projects\/([^/?#]+)/, '/project/$1'],
  [/^\/portal\/support\/([^/?#]+)/, '/support/$1'],
  [/^\/portal\/brokerage\/profile/, '/brokerage/profile'],
  [/^\/portal\/brokerage/, '/broker-home'],
  [/^\/portal\/(?:developer|overview)/, '/overview'],
  [/^\/portal\/log/, '/company-log'],
  [/^\/portal\/billing/, '/plans'],
  [/^\/portal\/(commissions|knowledge|reports|holds|targets|price-approvals|support|team|projects|partners|posts|offers|saved|profile)/, '/$1'],
  // The start screen knows the home of each kind of user.
  [/^\/portal\/?(?:[?#]|$)/, '/'],
  [/^\/application/, '/application'],
  [/^\/admin\/(?:verification|companies)/, '/verification'],
  [/^\/admin\/campaigns/, '/admin-boost'],
];

/** Maps a web deep link like `/portal/marketplace/projects/{id}` to a mobile Expo Router path. A page that the phone does not have opens the notifications. */
export function toMobileDeepLink(deepLink: string): string {
  for (const [web, mobile] of MOBILE_PAGES) {
    const match = web.exec(deepLink);
    if (match) return mobile.replace('$1', () => match[1] ?? '');
  }
  return '/notifications';
}
