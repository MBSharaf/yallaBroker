import { platformAdminApi } from '@yallabroker/core';

export const ADMIN_ANALYTICS_KEY = ['admin', 'analytics', 'overview'] as const;
export const ADMIN_CAMPAIGNS_KEY = ['admin', 'campaigns'] as const;
export const ADMIN_ELIGIBLE_TARGETS_KEY = ['admin', 'campaigns', 'eligible-targets'] as const;
export const ADMIN_MODERATION_POSTS_KEY = ['admin', 'moderation', 'posts'] as const;
export const ADMIN_MODERATION_HISTORY_KEY = ['admin', 'moderation', 'history'] as const;
export const ADMIN_ANNOUNCEMENTS_KEY = ['admin', 'announcements'] as const;
export const ACTIVE_ANNOUNCEMENTS_KEY = ['announcements', 'active'] as const;
export const ADMIN_STAFF_KEY = ['admin', 'staff'] as const;
export const ADMIN_ROLES_KEY = ['admin', 'roles'] as const;
export const ADMIN_PERMS_CATALOG_KEY = ['admin', 'roles', 'permissions-catalog'] as const;
export const ADMIN_SYSTEM_HEALTH_KEY = ['admin', 'system', 'health'] as const;
export const ADMIN_WEBHOOKS_DLQ_KEY = ['admin', 'system', 'webhooks-dlq'] as const;
export const ADMIN_AUDIT_LOGS_KEY = ['admin', 'system', 'audit-logs'] as const;
export const ADMIN_SETTINGS_KEY = ['admin', 'system', 'settings'] as const;

export const adminAnalyticsQuery = {
  queryKey: ADMIN_ANALYTICS_KEY,
  queryFn: () => platformAdminApi.analyticsOverview(),
};

export const adminStaffQuery = {
  queryKey: ADMIN_STAFF_KEY,
  queryFn: () => platformAdminApi.staff({ pageSize: 50 }),
};

export const adminEligibleTargetsQuery = {
  queryKey: ADMIN_ELIGIBLE_TARGETS_KEY,
  queryFn: () => platformAdminApi.eligibleTargets(),
};

export const adminAnnouncementsQuery = {
  queryKey: ADMIN_ANNOUNCEMENTS_KEY,
  queryFn: () => platformAdminApi.announcements(),
};

export const adminRolesQuery = {
  queryKey: ADMIN_ROLES_KEY,
  queryFn: () => platformAdminApi.roles(),
};

export const adminPermsCatalogQuery = {
  queryKey: ADMIN_PERMS_CATALOG_KEY,
  queryFn: () => platformAdminApi.permissionsCatalog(),
};

export const adminSystemHealthQuery = {
  queryKey: ADMIN_SYSTEM_HEALTH_KEY,
  queryFn: () => platformAdminApi.systemHealth(),
};

export const adminSettingsQuery = {
  queryKey: ADMIN_SETTINGS_KEY,
  queryFn: () => platformAdminApi.settings(),
};
