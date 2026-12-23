import { api, query, resolveUrl } from './client';
import type { Page } from './admin';

export const AnnouncementAudience = {
  All: 1,
  Developers: 2,
  Brokerages: 3,
} as const;

export const AnnouncementSeverity = {
  Info: 1,
  Important: 2,
  Maintenance: 3,
} as const;

export interface DailyActivityPoint {
  dateUtc: string;
  auditEventsCount: number;
  adminActionsCount: number;
}

export interface PlatformAnalyticsOverview {
  totalCompanies: number;
  activeDevelopers: number;
  activeBrokerages: number;
  pendingCompanies: number;
  underReviewCompanies: number;
  suspendedCompanies: number;
  platformVipBrokerages: number;
  totalCompanyEmployees: number;
  activeBrokers: number;
  activePlatformAdmins: number;
  publishedProjects: number;
  draftProjects: number;
  publishedUnits: number;
  availableUnits: number;
  reservedUnits: number;
  soldUnits: number;
  publishedPosts: number;
  activeCommunities: number;
  activeCampaigns: number;
  scheduledCampaigns: number;
  totalCampaignImpressions: number;
  totalCampaignClicks: number;
  overallCampaignCtrPercent: number;
  activeConversations: number;
  aiActiveConversations: number;
  humanActiveConversations: number;
  waitingForHumanConversations: number;
  totalLeads: number;
  activeLeads: number;
  totalDeals: number;
  closedSoldDeals: number;
  failedWebhooksDlqCount: number;
  retryingWebhooksCount: number;
  pendingOutboxCount: number;
  failedOutboxCount: number;
  last7DaysActivity: DailyActivityPoint[];
  generatedAtUtc: string;
  openSupportTickets: number;
}

export interface SponsorablePostOption {
  postId: string;
  title: string;
  publishedAtUtc: string;
}

export interface SponsorableProjectOption {
  projectId: string;
  developerTenantId: string;
  developerName: string;
  projectName: string;
  city: string;
  district: string;
  visibilityMode: number;
  eligiblePosts: SponsorablePostOption[];
}

export interface SponsoredCampaignAdminItem {
  id: string;
  developerTenantId: string;
  targetType: number;
  targetId: string;
  pinnedPostId: string | null;
  targetCommunityId: string | null;
  badgeLabelEn: string;
  badgeLabelAr: string;
  startsAtUtc: string;
  endsAtUtc: string;
  status: number;
  totalImpressions: number;
  totalClicks: number;
  createdAtUtc: string;
  developerName?: string | null;
  projectName?: string | null;
  ctrPercent?: number;
  /** Sponsored pushes the developer paid for with this campaign. */
  includedPushes?: number;
  /** The developer paid for a pinned community post. An admin chooses the post and the community. */
  includesPinnedPost?: boolean;
}

/** What an admin still delivers by hand for a paid campaign. Empty when the campaign was not bought. */
export function paidCampaignExtras(
  campaign: SponsoredCampaignAdminItem,
  t: { paidPushes: (count: number) => string; paidPin: (isPinned: boolean) => string },
) {
  const pushes = campaign.includedPushes ?? 0;
  return [
    ...(pushes > 0 ? [t.paidPushes(pushes)] : []),
    ...(campaign.includesPinnedPost ? [t.paidPin(Boolean(campaign.pinnedPostId && campaign.targetCommunityId))] : []),
  ].join(' · ');
}

export interface CreateSponsoredCampaignInput {
  targetType: number;
  targetId: string;
  pinnedPostId?: string | null;
  targetCommunityId?: string | null;
  badgeLabelEn?: string | null;
  badgeLabelAr?: string | null;
  startsAtUtc: string;
  endsAtUtc: string;
  activateImmediately?: boolean;
}

export interface UpdateSponsoredCampaignInput {
  pinnedPostId?: string | null;
  targetCommunityId?: string | null;
  badgeLabelEn?: string | null;
  badgeLabelAr?: string | null;
  startsAtUtc: string;
  endsAtUtc: string;
}

export interface SponsoredCampaignDailyPoint {
  dateUtc: string;
  impressions: number;
  clicks: number;
  ctrPercent: number;
}

export interface SponsoredCampaignAnalytics {
  campaign: SponsoredCampaignAdminItem;
  dailySeries: SponsoredCampaignDailyPoint[];
}

export interface ModeratablePostItem {
  postId: string;
  developerTenantId: string;
  developerName: string;
  projectId: string | null;
  projectName: string | null;
  title: string;
  body: string;
  postType: number;
  status: number;
  visibilityMode: number;
  publishedAtUtc: string;
}

export interface PostModerationRecord {
  id: string;
  postId: string;
  developerTenantId: string;
  developerName: string;
  postTitle: string;
  reason: string;
  moderatedByAdminId: string;
  moderatedAtUtc: string;
}

export interface PlatformAnnouncement {
  id: string;
  titleEn: string;
  titleAr: string;
  bodyEn: string;
  bodyAr: string;
  audience: number;
  severity: number;
  startsAtUtc: string;
  endsAtUtc: string | null;
  isActive: boolean;
  createdByAdminId: string;
  broadcastRecipientCount: number;
  createdAtUtc: string;
  updatedAtUtc: string | null;
}

export interface SavePlatformAnnouncementInput {
  titleEn: string;
  titleAr: string;
  bodyEn: string;
  bodyAr: string;
  audience: number;
  severity: number;
  startsAtUtc: string;
  endsAtUtc?: string | null;
  isActive?: boolean;
  notifyAudience?: boolean;
}

export interface PlatformAdminStaffMember {
  id: string;
  email: string;
  fullName: string;
  platformRole: string;
  isActive: boolean;
  mfaEnabled: boolean;
  lastLoginAtUtc: string | null;
  createdAtUtc: string;
}

export interface CreatePlatformAdminInput {
  email: string;
  fullName: string;
  platformRole: string;
  password: string;
}

export interface PlatformAdminRole {
  id: string;
  name: string;
  description: string;
  isSystemRole: boolean;
  isSuperAdmin: boolean;
  assignedAdminsCount: number;
  permissions: string[];
  createdAtUtc: string;
}

export interface SavePlatformAdminRoleInput {
  name: string;
  description: string;
  permissions: string[];
}

export interface PlatformPermissionCatalogItem {
  key: string;
  module: string;
  action: string;
  scope: number;
  supportsDataScope: boolean;
  displayNameEn: string;
  displayNameAr: string;
}

export interface RecurringJobStatus {
  id: string;
  cron: string;
  lastExecutionUtc: string | null;
  nextExecutionUtc: string | null;
  lastState: string;
}

export interface PlatformSystemHealth {
  overallStatus: 'Healthy' | 'Degraded' | 'Unhealthy' | string;
  databaseHealthy: boolean;
  databaseProvider: string;
  storageProvider: string;
  hangfireEnabled: boolean;
  pendingOutboxMessages: number;
  failedOutboxMessages: number;
  deadLetterOutboxMessages: number;
  processedOutboxLast24h: number;
  failedWebhooksDlqCount: number;
  retryingWebhooksCount: number;
  totalWebhookDeliveries: number;
  recurringJobs: RecurringJobStatus[];
  serverUtcNow: string;
}

export interface AdminWebhookDelivery {
  id: string;
  developerTenantId: string;
  developerName: string;
  eventId: string;
  eventType: string;
  conversationId: string | null;
  correlationId: string;
  targetUrl: string;
  status: number;
  attemptCount: number;
  maxAttempts: number;
  lastHttpStatusCode: number | null;
  lastLatencyMs: number | null;
  lastError: string | null;
  nextRetryAtUtc: string | null;
  lastAttemptAtUtc: string | null;
  replayedCount: number;
  createdAtUtc: string;
}

export interface AdminAuditLogItem {
  id: number;
  userId: string | null;
  tenantId: string | null;
  actorType: number;
  action: string;
  entityType: string;
  entityId: string;
  previousValuesJson: string | null;
  newValuesJson: string | null;
  timestampUtc: string;
  ipAddress: string | null;
  correlationId: string;
  operationResult: number;
}

export interface PlatformSettingItem {
  key: string;
  value: string;
  description: string;
  updatedAtUtc: string;
  updatedByUserId: string | null;
}

export interface ModeratableProject {
  projectId: string;
  developerTenantId: string;
  developerName: string;
  name: string;
  city: string;
  hiddenReason: string | null;
  hiddenAtUtc: string | null;
}

export const platformAdminApi = {
  moderationProjects: (search?: string) => api.get<Page<ModeratableProject>>(`/admin/moderation/projects${query({ search, pageSize: 50 })}`),
  hideProject: (projectId: string, reason: string) => api.post<ModeratableProject>(`/admin/moderation/projects/${projectId}/hide`, { reason }),
  showProject: (projectId: string) => api.post<ModeratableProject>(`/admin/moderation/projects/${projectId}/show`),
  analyticsOverview: () => api.get<PlatformAnalyticsOverview>('/admin/analytics/overview'),

  // Sponsored / Launch Boost Campaigns
  campaigns: (params: { page?: number; pageSize?: number; status?: number } = {}) =>
    api.get<Page<SponsoredCampaignAdminItem>>(`/admin/sponsored-campaigns${query({ ...params })}`),
  eligibleTargets: (search?: string, take = 50) =>
    api.get<SponsorableProjectOption[]>(`/admin/sponsored-campaigns/eligible-targets${query({ search, take })}`),
  createCampaign: (body: CreateSponsoredCampaignInput) =>
    api.post<SponsoredCampaignAdminItem>('/admin/sponsored-campaigns', body),
  updateCampaign: (campaignId: string, body: UpdateSponsoredCampaignInput) =>
    api.put<SponsoredCampaignAdminItem>(`/admin/sponsored-campaigns/${campaignId}`, body),
  updateCampaignStatus: (campaignId: string, status: number) =>
    api.patch<SponsoredCampaignAdminItem>(`/admin/sponsored-campaigns/${campaignId}/status`, { status }),
  campaignAnalytics: (campaignId: string) =>
    api.get<SponsoredCampaignAnalytics>(`/admin/sponsored-campaigns/${campaignId}/analytics`),
  campaignAnalyticsCsvUrl: (campaignId: string) =>
    resolveUrl(`/api/v1/admin/sponsored-campaigns/${campaignId}/analytics/export`),

  // Content Moderation & Announcements
  moderationPosts: (params: { search?: string; developerId?: string; page?: number; pageSize?: number } = {}) =>
    api.get<Page<ModeratablePostItem>>(`/admin/moderation/posts${query({ ...params })}`),
  removeViolatingPost: (postId: string, reason: string) =>
    api.post<PostModerationRecord>(`/admin/moderation/posts/${postId}/remove`, { reason }),
  moderationHistory: (page = 1, pageSize = 25) =>
    api.get<Page<PostModerationRecord>>(`/admin/moderation/history${query({ page, pageSize })}`),
  announcements: () => api.get<PlatformAnnouncement[]>('/admin/announcements'),
  activeAnnouncements: () => api.get<PlatformAnnouncement[]>('/announcements/active'),
  createAnnouncement: (body: SavePlatformAnnouncementInput) =>
    api.post<PlatformAnnouncement>('/admin/announcements', body),
  updateAnnouncement: (id: string, body: SavePlatformAnnouncementInput) =>
    api.put<PlatformAnnouncement>(`/admin/announcements/${id}`, body),
  deleteAnnouncement: (id: string) => api.delete(`/admin/announcements/${id}`),

  // Platform Staff & Custom Admin Roles
  staff: (params: { search?: string; page?: number; pageSize?: number } = {}) =>
    api.get<Page<PlatformAdminStaffMember>>(`/admin/staff${query({ ...params })}`),
  createStaff: (body: CreatePlatformAdminInput) =>
    api.post<PlatformAdminStaffMember>('/admin/staff', body),
  updateStaffRole: (userId: string, platformRole: string) =>
    api.patch<PlatformAdminStaffMember>(`/admin/staff/${userId}/role`, { platformRole }),
  resetStaffMfa: (userId: string) => api.post<PlatformAdminStaffMember>(`/admin/staff/${userId}/reset-mfa`),
  setStaffStatus: (userId: string, isActive: boolean, reason?: string) =>
    api.patch<PlatformAdminStaffMember>(`/admin/staff/${userId}/status`, { isActive, reason }),
  roles: () => api.get<PlatformAdminRole[]>('/admin/roles'),
  permissionsCatalog: () => api.get<PlatformPermissionCatalogItem[]>('/admin/roles/permissions-catalog'),
  createRole: (body: SavePlatformAdminRoleInput) => api.post<PlatformAdminRole>('/admin/roles', body),
  updateRole: (roleId: string, body: SavePlatformAdminRoleInput) =>
    api.put<PlatformAdminRole>(`/admin/roles/${roleId}`, body),
  deleteRole: (roleId: string) => api.delete(`/admin/roles/${roleId}`),

  // System Operations, DLQ, Audit Logs & Platform Settings
  systemHealth: () => api.get<PlatformSystemHealth>('/admin/system/health'),
  webhooksDlq: (params: { status?: number; developerId?: string; page?: number; pageSize?: number } = {}) =>
    api.get<Page<AdminWebhookDelivery>>(`/admin/system/webhooks-dlq${query({ ...params })}`),
  replayWebhook: (deliveryId: string) =>
    api.post<AdminWebhookDelivery>(`/admin/system/webhooks-dlq/${deliveryId}/replay`),
  auditLogs: (params: {
    search?: string;
    action?: string;
    entityType?: string;
    actorType?: number;
    page?: number;
    pageSize?: number;
  } = {}) => api.get<Page<AdminAuditLogItem>>(`/admin/system/audit-logs${query({ ...params })}`),
  settings: () => api.get<PlatformSettingItem[]>('/admin/system/settings'),
  updateSetting: (key: string, value: string, description?: string) =>
    api.put<PlatformSettingItem>(`/admin/system/settings/${encodeURIComponent(key)}`, { value, description }),
};
