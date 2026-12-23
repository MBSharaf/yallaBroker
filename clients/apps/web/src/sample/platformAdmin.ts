import {
  AnnouncementAudience,
  AnnouncementSeverity,
  CompanyStatus,
  CompanyType,
  PostStatus,
  SponsoredCampaignStatus,
  SponsoredTargetType,
  WebhookDeliveryStatus,
  type AdminAuditLogItem,
  type AdminWebhookDelivery,
  type ModeratablePostItem,
  type PlatformAdminRole,
  type PlatformAdminStaffMember,
  type PlatformAnalyticsOverview,
  type PlatformAnnouncement,
  type PlatformPermissionCatalogItem,
  type PlatformSettingItem,
  type PlatformSystemHealth,
  type PostModerationRecord,
  type SponsoredCampaignAdminItem,
  type SponsoredCampaignAnalytics,
  type SponsorableProjectOption,
} from '@yallabroker/core';
import { SAMPLE_USERS, type SampleState } from './data';
import { done, json, problem } from './respond';
import { openTickets } from './support';

const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
const daysAhead = (d: number) => new Date(Date.now() + d * 24 * 3_600_000).toISOString();
const uid = (p: string) => `${p}-${Math.random().toString(36).slice(2, 8)}`;

const PLATFORM_PERMISSIONS_CATALOG: PlatformPermissionCatalogItem[] = [
  { key: 'platform.companies.view', module: 'platform.companies', action: 'view', scope: 0, supportsDataScope: false, displayNameEn: 'View Companies', displayNameAr: 'عرض الشركات' },
  { key: 'platform.companies.verify', module: 'platform.companies', action: 'manage', scope: 0, supportsDataScope: false, displayNameEn: 'Review Verification Docs', displayNameAr: 'مراجعة مستندات التوثيق' },
  { key: 'platform.companies.approve', module: 'platform.companies', action: 'approve', scope: 0, supportsDataScope: false, displayNameEn: 'Approve Companies', displayNameAr: 'قبول الشركات' },
  { key: 'platform.companies.reject', module: 'platform.companies', action: 'reject', scope: 0, supportsDataScope: false, displayNameEn: 'Reject Companies', displayNameAr: 'رفض الشركات' },
  { key: 'platform.companies.suspend', module: 'platform.companies', action: 'manage', scope: 0, supportsDataScope: false, displayNameEn: 'Suspend / Reactivate Companies', displayNameAr: 'تعليق وإعادة تفعيل الشركات' },
  { key: 'platform.companies.vip_badge.manage', module: 'platform.companies', action: 'manage', scope: 0, supportsDataScope: false, displayNameEn: 'Manage Platform VIP Badge', displayNameAr: 'إدارة شارة VIP المنصة' },
  { key: 'platform.verification_docs.manage', module: 'platform.companies', action: 'manage', scope: 0, supportsDataScope: false, displayNameEn: 'Configure Verification Rules', displayNameAr: 'إدارة قواعد مستندات التوثيق' },
  { key: 'platform.communities.view', module: 'platform.communities', action: 'view', scope: 0, supportsDataScope: false, displayNameEn: 'View Communities', displayNameAr: 'عرض المجتمعات' },
  { key: 'platform.communities.create', module: 'platform.communities', action: 'create', scope: 0, supportsDataScope: false, displayNameEn: 'Create Communities', displayNameAr: 'إنشاء المجتمعات' },
  { key: 'platform.communities.edit', module: 'platform.communities', action: 'edit', scope: 0, supportsDataScope: false, displayNameEn: 'Edit Communities', displayNameAr: 'تعديل المجتمعات' },
  { key: 'platform.communities.delete', module: 'platform.communities', action: 'delete', scope: 0, supportsDataScope: false, displayNameEn: 'Archive Communities', displayNameAr: 'أرشفة المجتمعات' },
  { key: 'platform.communities.pin', module: 'platform.communities', action: 'manage', scope: 0, supportsDataScope: false, displayNameEn: 'Pin Community Posts', displayNameAr: 'تثبيت المنشورات' },
  { key: 'platform.posts.view', module: 'platform.content', action: 'view', scope: 0, supportsDataScope: false, displayNameEn: 'View Platform Content', displayNameAr: 'عرض المحتوى' },
  { key: 'platform.posts.moderate_delete', module: 'platform.content', action: 'delete', scope: 0, supportsDataScope: false, displayNameEn: 'Moderate Violating Posts', displayNameAr: 'إزالة المنشورات المخالفة' },
  { key: 'platform.announcements.manage', module: 'platform.content', action: 'manage', scope: 0, supportsDataScope: false, displayNameEn: 'Publish Platform Announcements', displayNameAr: 'نشر الإعلانات الإدارية' },
  { key: 'platform.campaigns.view', module: 'platform.campaigns', action: 'view', scope: 0, supportsDataScope: false, displayNameEn: 'View Launch Boost Campaigns', displayNameAr: 'عرض حملات Launch Boost' },
  { key: 'platform.campaigns.create', module: 'platform.campaigns', action: 'create', scope: 0, supportsDataScope: false, displayNameEn: 'Create Launch Boost Campaigns', displayNameAr: 'إنشاء حملات Launch Boost' },
  { key: 'platform.campaigns.edit', module: 'platform.campaigns', action: 'edit', scope: 0, supportsDataScope: false, displayNameEn: 'Edit Launch Boost Campaigns', displayNameAr: 'تعديل حملات Launch Boost' },
  { key: 'platform.campaigns.activate_stop', module: 'platform.campaigns', action: 'manage', scope: 0, supportsDataScope: false, displayNameEn: 'Activate / Pause / End Campaigns', displayNameAr: 'تفعيل وإيقاف الحملات' },
  { key: 'platform.campaigns.analytics.view', module: 'platform.campaigns', action: 'view', scope: 0, supportsDataScope: false, displayNameEn: 'View Campaign Analytics', displayNameAr: 'عرض إحصائيات الحملات' },
  { key: 'platform.campaigns.antispam.manage', module: 'platform.campaigns', action: 'manage', scope: 0, supportsDataScope: false, displayNameEn: 'Manage Anti-Spam Daily Limit', displayNameAr: 'إدارة حد الإشعارات اليومي' },
  { key: 'platform.users.view', module: 'platform.users', action: 'view', scope: 0, supportsDataScope: false, displayNameEn: 'View Platform Admins', displayNameAr: 'عرض مسؤولي المنصة' },
  { key: 'platform.users.manage', module: 'platform.users', action: 'manage', scope: 0, supportsDataScope: false, displayNameEn: 'Manage Platform Admins', displayNameAr: 'إدارة مسؤولي المنصة' },
  { key: 'platform.roles.manage', module: 'platform.users', action: 'manage', scope: 0, supportsDataScope: false, displayNameEn: 'Manage Admin Roles', displayNameAr: 'إدارة أدوار الإدارة' },
  { key: 'platform.analytics.view', module: 'platform.system', action: 'view', scope: 0, supportsDataScope: false, displayNameEn: 'View Platform Analytics', displayNameAr: 'عرض تحليلات المنصة' },
  { key: 'platform.settings.manage', module: 'platform.system', action: 'manage', scope: 0, supportsDataScope: false, displayNameEn: 'Manage Platform Settings', displayNameAr: 'إدارة إعدادات المنصة' },
  { key: 'platform.webhooks_dlq.manage', module: 'platform.system', action: 'manage', scope: 0, supportsDataScope: false, displayNameEn: 'Manage Failed Webhooks & DLQ', displayNameAr: 'إدارة الـ Webhooks الفاشلة' },
  { key: 'platform.jobs.view', module: 'platform.system', action: 'view', scope: 0, supportsDataScope: false, displayNameEn: 'View Background Jobs', displayNameAr: 'متابعة المهام الخلفية' },
  { key: 'platform.logs.view', module: 'platform.system', action: 'view', scope: 0, supportsDataScope: false, displayNameEn: 'View System Logs', displayNameAr: 'عرض سجلات النظام' },
  { key: 'platform.support.manage', module: 'platform.support', action: 'manage', scope: 0, supportsDataScope: false, displayNameEn: 'Answer support tickets', displayNameAr: 'الرد على تذاكر الدعم' },
  { key: 'platform.billing.view', module: 'platform.billing', action: 'view', scope: 0, supportsDataScope: false, displayNameEn: 'See subscriptions and prices', displayNameAr: 'متابعة الاشتراكات والأسعار' },
  { key: 'platform.billing.manage', module: 'platform.billing', action: 'manage', scope: 0, supportsDataScope: false, displayNameEn: 'Change Prices, Plans & Discount Codes', displayNameAr: 'تعديل الأسعار والاشتراكات وأكواد الخصم' },
  { key: 'platform.projects.hide', module: 'platform.content', action: 'manage', scope: 0, supportsDataScope: false, displayNameEn: 'Hide Violating Projects', displayNameAr: 'إخفاء المشروعات المخالفة' },
  { key: 'platform.audit.view', module: 'platform.system', action: 'view', scope: 0, supportsDataScope: false, displayNameEn: 'View Admin Audit Logs', displayNameAr: 'عرض سجل التدقيق الإداري' },
];

interface PlatformAdminSampleStore {
  campaigns: SponsoredCampaignAdminItem[];
  moderationHistory: PostModerationRecord[];
  announcements: PlatformAnnouncement[];
  staff: PlatformAdminStaffMember[];
  roles: PlatformAdminRole[];
  webhooksDlq: AdminWebhookDelivery[];
  auditLogs: AdminAuditLogItem[];
  settings: PlatformSettingItem[];
  nextAuditId: number;
}

function createInitialStore(): PlatformAdminSampleStore {
  const allKeys = PLATFORM_PERMISSIONS_CATALOG.map((p) => p.key);
  return {
    campaigns: [
      {
        id: 'cmp-palm-launch',
        developerTenantId: 'c-palm-crest',
        developerName: 'Palm Crest Developments',
        targetType: SponsoredTargetType.Project,
        targetId: 'p-palm-crest',
        projectName: 'Palm Crest East',
        pinnedPostId: 'post-1',
        targetCommunityId: 'comm-new-cairo',
        badgeLabelEn: 'Featured · New Launch',
        badgeLabelAr: 'مميز · إطلاق جديد',
        startsAtUtc: hoursAgo(24),
        endsAtUtc: daysAhead(12),
        status: SponsoredCampaignStatus.Active,
        totalImpressions: 1842,
        totalClicks: 247,
        ctrPercent: 13.41,
        createdAtUtc: hoursAgo(26),
      },
      {
        id: 'cmp-sidi-summer',
        developerTenantId: 'c-palm-crest',
        developerName: 'Palm Crest Developments',
        targetType: SponsoredTargetType.Project,
        targetId: 'p-sidi-cove',
        projectName: 'Sidi Cove Ras El Hekma',
        pinnedPostId: null,
        targetCommunityId: 'comm-north-coast',
        badgeLabelEn: 'Coastal Premiere',
        badgeLabelAr: 'طرح ساحلي مميز',
        startsAtUtc: daysAhead(2),
        endsAtUtc: daysAhead(16),
        status: SponsoredCampaignStatus.Scheduled,
        totalImpressions: 0,
        totalClicks: 0,
        ctrPercent: 0,
        createdAtUtc: hoursAgo(6),
      },
    ],
    moderationHistory: [
      {
        id: 'mod-1',
        postId: 'post-archived-99',
        developerTenantId: 'c-palm-crest',
        developerName: 'Palm Crest Developments',
        postTitle: 'انضم لجروب العروض',
        reason: 'لينك جروب بره المنصة.',
        moderatedByAdminId: 'u-super-admin',
        moderatedAtUtc: hoursAgo(30),
      },
    ],
    announcements: [
      {
        id: 'ann-1',
        titleEn: 'Support tickets are open',
        titleAr: 'الدعم بقى من جوه الموقع',
        bodyEn: 'If you have a question or a problem, open a ticket on the Support page and our team will answer.',
        bodyAr: 'لو عندك سؤال أو مشكلة، افتح تذكرة من صفحة الدعم وفريقنا هيرد عليك.',
        audience: AnnouncementAudience.All,
        severity: AnnouncementSeverity.Important,
        startsAtUtc: hoursAgo(12),
        endsAtUtc: daysAhead(14),
        isActive: true,
        createdByAdminId: 'u-super-admin',
        broadcastRecipientCount: 128,
        createdAtUtc: hoursAgo(12),
        updatedAtUtc: null,
      },
    ],
    staff: [
      {
        id: 'u-super-admin',
        email: SAMPLE_USERS.admin.email,
        fullName: SAMPLE_USERS.admin.fullName,
        platformRole: 'المدير العام',
        isActive: true,
        mfaEnabled: true,
        lastLoginAtUtc: hoursAgo(1),
        createdAtUtc: hoursAgo(720),
      },
      {
        id: 'u-kyc-officer',
        email: 'kyc@yallabroker.example',
        fullName: 'نادية حسن',
        platformRole: 'مراجعة الشركات',
        isActive: true,
        mfaEnabled: true,
        lastLoginAtUtc: hoursAgo(4),
        createdAtUtc: hoursAgo(360),
      },
      {
        id: 'u-campaign-mgr',
        email: 'campaigns@yallabroker.example',
        fullName: 'عمر فتحي',
        platformRole: 'مسؤول الإعلانات',
        isActive: true,
        mfaEnabled: false,
        lastLoginAtUtc: hoursAgo(9),
        createdAtUtc: hoursAgo(240),
      },
    ],
    roles: [
      {
        id: 'pr-super',
        name: 'المدير العام',
        description: 'كل حاجة في المنصة، ما عدا أسعار الشركات وعملائها وعمولاتها.',
        isSystemRole: true,
        isSuperAdmin: true,
        assignedAdminsCount: 1,
        permissions: allKeys,
        createdAtUtc: hoursAgo(720),
      },
      {
        id: 'pr-kyc',
        name: 'مراجعة الشركات',
        description: 'بيراجع مستندات الشركات ويقبلها أو يرفضها.',
        isSystemRole: true,
        isSuperAdmin: false,
        assignedAdminsCount: 1,
        permissions: [
          'platform.companies.view',
          'platform.companies.verify',
          'platform.companies.approve',
          'platform.companies.reject',
          'platform.companies.suspend',
          'platform.analytics.view',
          'platform.audit.view',
        ],
        createdAtUtc: hoursAgo(720),
      },
      {
        id: 'pr-campaign',
        name: 'مسؤول الإعلانات',
        description: 'بيشغّل الإعلانات ويوقفها ويتابع أرقامها.',
        isSystemRole: true,
        isSuperAdmin: false,
        assignedAdminsCount: 1,
        permissions: [
          'platform.companies.view',
          'platform.communities.view',
          'platform.communities.pin',
          'platform.campaigns.view',
          'platform.campaigns.create',
          'platform.campaigns.edit',
          'platform.campaigns.activate_stop',
          'platform.campaigns.analytics.view',
          'platform.campaigns.antispam.manage',
          'platform.analytics.view',
        ],
        createdAtUtc: hoursAgo(720),
      },
      {
        id: 'pr-mod',
        name: 'مسؤول المنشورات',
        description: 'بيراجع المنشورات وينشر أخبار المنصة.',
        isSystemRole: true,
        isSuperAdmin: false,
        assignedAdminsCount: 0,
        permissions: [
          'platform.companies.view',
          'platform.communities.view',
          'platform.posts.view',
          'platform.posts.moderate_delete',
          'platform.announcements.manage',
        ],
        createdAtUtc: hoursAgo(720),
      },
    ],
    webhooksDlq: [
      {
        id: 'wh-dlq-1',
        developerTenantId: 'c-palm-crest',
        developerName: 'Palm Crest Developments',
        eventId: 'evt-9081a2',
        eventType: 'chat.message.created',
        conversationId: 'conv-1',
        correlationId: 'corr-dlq-7781',
        targetUrl: 'https://ai.palmcrest.example/webhooks/yallabroker',
        status: WebhookDeliveryStatus.DeadLetter,
        attemptCount: 5,
        maxAttempts: 5,
        lastHttpStatusCode: 503,
        lastLatencyMs: 2410,
        lastError: 'HTTP 503',
        nextRetryAtUtc: null,
        lastAttemptAtUtc: hoursAgo(2),
        replayedCount: 0,
        createdAtUtc: hoursAgo(3),
      },
    ],
    auditLogs: [
      {
        id: 104,
        userId: 'u-super-admin',
        tenantId: null,
        actorType: 3,
        action: 'SponsoredCampaign.Created',
        entityType: 'SponsoredCampaign',
        entityId: 'cmp-palm-launch',
        previousValuesJson: null,
        newValuesJson: '{"status":"Active","project":"Palm Crest East"}',
        timestampUtc: hoursAgo(2),
        ipAddress: null,
        correlationId: 'corr-104',
        operationResult: 1,
      },
      {
        id: 103,
        userId: 'u-kyc-officer',
        tenantId: 'c-nile-horizon',
        actorType: 3,
        action: 'Company.Approved',
        entityType: 'Company',
        entityId: 'c-nile-horizon',
        previousValuesJson: '{"status":"UnderReview"}',
        newValuesJson: '{"status":"Approved","isPlatformVip":true}',
        timestampUtc: hoursAgo(8),
        ipAddress: null,
        correlationId: 'corr-103',
        operationResult: 1,
      },
      {
        id: 102,
        userId: 'u-super-admin',
        tenantId: null,
        actorType: 3,
        action: 'PlatformAnnouncement.Created',
        entityType: 'PlatformAnnouncement',
        entityId: 'ann-1',
        previousValuesJson: null,
        newValuesJson: '{"audience":"All","broadcastRecipientCount":128}',
        timestampUtc: hoursAgo(12),
        ipAddress: null,
        correlationId: 'corr-102',
        operationResult: 1,
      },
    ],
    settings: [
      {
        key: 'SponsoredPush.DailyLimit',
        value: '1',
        description: 'Maximum Sponsored Launch Boost push notifications allowed platform-wide per UTC day (Anti-Spam).',
        updatedAtUtc: hoursAgo(24),
        updatedByUserId: 'u-super-admin',
      },
      {
        key: 'Inventory.DefaultEarlyAccessHours',
        value: '48',
        description: 'Default duration in hours for Platform إطلاق مبكر exclusivity before automatic Public transition.',
        updatedAtUtc: hoursAgo(48),
        updatedByUserId: 'u-super-admin',
      },
    ],
    nextAuditId: 105,
  };
}

const store = createInitialStore();

export const sampleCampaigns = () => store.campaigns;

function addAudit(action: string, entityType: string, entityId: string, newValues?: unknown) {
  store.auditLogs.unshift({
    id: store.nextAuditId++,
    userId: 'u-super-admin',
    tenantId: null,
    actorType: 3,
    action,
    entityType,
    entityId,
    previousValuesJson: null,
    newValuesJson: newValues ? JSON.stringify(newValues) : null,
    timestampUtc: new Date().toISOString(),
    ipAddress: null,
    correlationId: uid('corr'),
    operationResult: 1,
  });
}

export function handleSamplePlatformAdmin(
  method: string,
  path: string,
  urlObj: URL,
  state: SampleState,
  body: Record<string, unknown>,
): Response | null {
  const now = new Date().toISOString();

  // 1. Live Platform Analytics
  if (path === '/admin/analytics/overview' && method === 'GET') {
    const activeDevs = state.companies.filter((c) => c.companyType === CompanyType.Developer && c.status === CompanyStatus.Approved).length;
    const activeBroks = state.companies.filter((c) => c.companyType === CompanyType.Brokerage && c.status === CompanyStatus.Approved).length;
    const pending = state.companies.filter((c) => c.status === CompanyStatus.Pending).length;
    const review = state.companies.filter((c) => c.status === CompanyStatus.UnderReview).length;
    const suspended = state.companies.filter((c) => c.status === CompanyStatus.Suspended).length;
    const vipBroks = state.companies.filter((c) => c.companyType === CompanyType.Brokerage && c.isPlatformVip).length;
    const totalImpressions = store.campaigns.reduce((s, c) => s + c.totalImpressions, 0);
    const totalClicks = store.campaigns.reduce((s, c) => s + c.totalClicks, 0);

    const allUnits = [...state.units, ...state.market.flatMap((item) => item.units)];
    const last7: PlatformAnalyticsOverview['last7DaysActivity'] = [];
    const baseCounts = [14, 22, 19, 31, 27, 38, store.auditLogs.length + 24];
    for (let i = 0; i < 7; i++) {
      const d = new Date(Date.now() - (6 - i) * 24 * 3_600_000).toISOString().slice(0, 10);
      last7.push({ dateUtc: d, auditEventsCount: baseCounts[i] ?? 18, adminActionsCount: Math.max(2, Math.round((baseCounts[i] ?? 18) / 4)) });
    }

    const overview: PlatformAnalyticsOverview = {
      openSupportTickets: openTickets(),
      totalCompanies: state.companies.length,
      activeDevelopers: activeDevs,
      activeBrokerages: activeBroks,
      pendingCompanies: pending,
      underReviewCompanies: review,
      suspendedCompanies: suspended,
      platformVipBrokerages: vipBroks,
      totalCompanyEmployees: 118,
      activeBrokers: 64,
      activePlatformAdmins: store.staff.filter((s) => s.isActive).length,
      publishedProjects: state.projects.length + state.market.flatMap((item) => item.projects).length,
      draftProjects: 1,
      publishedUnits: allUnits.length,
      availableUnits: allUnits.filter((u) => u.status === 1).length,
      reservedUnits: allUnits.filter((u) => u.status === 2).length,
      soldUnits: allUnits.filter((u) => u.status === 3).length,
      publishedPosts: state.posts.filter((p) => p.status === PostStatus.Published).length,
      activeCommunities: 6,
      activeCampaigns: store.campaigns.filter((c) => c.status === SponsoredCampaignStatus.Active).length,
      scheduledCampaigns: store.campaigns.filter((c) => c.status === SponsoredCampaignStatus.Scheduled).length,
      totalCampaignImpressions: totalImpressions,
      totalCampaignClicks: totalClicks,
      overallCampaignCtrPercent: totalImpressions > 0 ? Math.round((totalClicks * 10000) / totalImpressions) / 100 : 0,
      activeConversations: 5,
      aiActiveConversations: 3,
      humanActiveConversations: 1,
      waitingForHumanConversations: 1,
      totalLeads: 18,
      activeLeads: 11,
      totalDeals: 7,
      closedSoldDeals: 3,
      failedWebhooksDlqCount: store.webhooksDlq.filter((w) => w.status === WebhookDeliveryStatus.DeadLetter).length,
      retryingWebhooksCount: store.webhooksDlq.filter((w) => w.status === WebhookDeliveryStatus.Retrying).length,
      pendingOutboxCount: 0,
      failedOutboxCount: 0,
      last7DaysActivity: last7,
      generatedAtUtc: now,
    };
    return json(overview);
  }

  // 2. Sponsored Campaigns CRUD & Analytics
  if (path === '/admin/sponsored-campaigns/eligible-targets' && method === 'GET') {
    const eligible: SponsorableProjectOption[] = state.projects
      .filter((p) => p.status === 2 && (p.visibilityMode === 1 || p.visibilityMode === 2))
      .map((p) => ({
        projectId: p.id,
        developerTenantId: 'c-palm-crest',
        developerName: 'Palm Crest Developments',
        projectName: p.name,
        city: p.city,
        district: p.district,
        visibilityMode: p.visibilityMode,
        eligiblePosts: state.posts
          .filter((post) => post.status === PostStatus.Published && (!post.projectId || post.projectId === p.id))
          .map((post) => ({
            postId: post.id,
            title: post.title,
            publishedAtUtc: post.publishedAtUtc ?? post.createdAtUtc,
          })),
      }));
    return json(eligible);
  }

  if (path === '/admin/sponsored-campaigns' && method === 'GET') {
    const st = urlObj.searchParams.get('status');
    const filtered = st ? store.campaigns.filter((c) => c.status === Number(st)) : store.campaigns;
    return json({ items: filtered, page: 1, pageSize: 50, totalCount: filtered.length, hasNextPage: false });
  }

  if (path === '/admin/sponsored-campaigns' && method === 'POST') {
    const targetId = String(body.targetId ?? '');
    const proj = state.projects.find((p) => p.id === targetId);
    const created: SponsoredCampaignAdminItem = {
      id: uid('cmp'),
      developerTenantId: 'c-palm-crest',
      developerName: 'Palm Crest Developments',
      targetType: Number(body.targetType ?? 1),
      targetId,
      projectName: proj?.name ?? null,
      pinnedPostId: body.pinnedPostId ? String(body.pinnedPostId) : null,
      targetCommunityId: body.targetCommunityId ? String(body.targetCommunityId) : null,
      badgeLabelEn: String(body.badgeLabelEn || 'Featured · New Launch'),
      badgeLabelAr: String(body.badgeLabelAr || 'مميز · إطلاق جديد'),
      startsAtUtc: String(body.startsAtUtc ?? now),
      endsAtUtc: String(body.endsAtUtc ?? daysAhead(7)),
      status: body.activateImmediately ? SponsoredCampaignStatus.Active : SponsoredCampaignStatus.Scheduled,
      totalImpressions: 0,
      totalClicks: 0,
      ctrPercent: 0,
      createdAtUtc: now,
    };
    store.campaigns.unshift(created);
    addAudit('SponsoredCampaign.Created', 'SponsoredCampaign', created.id, { project: created.projectName });
    return json(created, 201);
  }

  const cmpEditMatch = /^\/admin\/sponsored-campaigns\/([^/]+)$/.exec(path);
  if (cmpEditMatch && method === 'PUT') {
    const item = store.campaigns.find((c) => c.id === cmpEditMatch[1]);
    if (!item) return problem(404, 'CAMPAIGN_NOT_FOUND');
    item.pinnedPostId = body.pinnedPostId ? String(body.pinnedPostId) : null;
    item.targetCommunityId = body.targetCommunityId ? String(body.targetCommunityId) : null;
    item.badgeLabelEn = String(body.badgeLabelEn || item.badgeLabelEn);
    item.badgeLabelAr = String(body.badgeLabelAr || item.badgeLabelAr);
    item.startsAtUtc = String(body.startsAtUtc || item.startsAtUtc);
    item.endsAtUtc = String(body.endsAtUtc || item.endsAtUtc);
    addAudit('SponsoredCampaign.Updated', 'SponsoredCampaign', item.id);
    return json(item);
  }

  const cmpStatusMatch = /^\/admin\/sponsored-campaigns\/([^/]+)\/status$/.exec(path);
  if (cmpStatusMatch && method === 'PATCH') {
    const item = store.campaigns.find((c) => c.id === cmpStatusMatch[1]);
    if (!item) return problem(404, 'CAMPAIGN_NOT_FOUND');
    item.status = Number(body.status ?? item.status);
    addAudit('SponsoredCampaign.StatusUpdated', 'SponsoredCampaign', item.id, { status: item.status });
    return json(item);
  }

  const cmpAnalyticsMatch = /^\/admin\/sponsored-campaigns\/([^/]+)\/analytics$/.exec(path);
  if (cmpAnalyticsMatch && method === 'GET') {
    const item = store.campaigns.find((c) => c.id === cmpAnalyticsMatch[1]);
    if (!item) return problem(404, 'CAMPAIGN_NOT_FOUND');
    const analytics: SponsoredCampaignAnalytics = {
      campaign: item,
      dailySeries: [
        { dateUtc: new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10), impressions: Math.round(item.totalImpressions * 0.28), clicks: Math.round(item.totalClicks * 0.25), ctrPercent: 11.9 },
        { dateUtc: new Date(Date.now() - 86_400_000).toISOString().slice(0, 10), impressions: Math.round(item.totalImpressions * 0.37), clicks: Math.round(item.totalClicks * 0.39), ctrPercent: 14.1 },
        { dateUtc: new Date().toISOString().slice(0, 10), impressions: Math.round(item.totalImpressions * 0.35), clicks: Math.round(item.totalClicks * 0.36), ctrPercent: item.ctrPercent ?? 13.4 },
      ],
    };
    return json(analytics);
  }

  // 3. Content Moderation & Announcements
  if (path === '/admin/moderation/posts' && method === 'GET') {
    const q = (urlObj.searchParams.get('search') ?? '').toLowerCase();
    const items: ModeratablePostItem[] = state.posts
      .filter((p) => p.status === PostStatus.Published)
      .filter((p) => !q || p.title.toLowerCase().includes(q) || p.body.toLowerCase().includes(q))
      .map((p) => ({
        postId: p.id,
        developerTenantId: 'c-palm-crest',
        developerName: 'Palm Crest Developments',
        projectId: p.projectId,
        projectName: p.projectName,
        title: p.title,
        body: p.body,
        postType: p.type,
        status: p.status,
        visibilityMode: p.visibilityMode,
        publishedAtUtc: p.publishedAtUtc ?? p.createdAtUtc,
      }));
    return json({ items, page: 1, pageSize: 30, totalCount: items.length, hasNextPage: false });
  }

  const modRemoveMatch = /^\/admin\/moderation\/posts\/([^/]+)\/remove$/.exec(path);
  if (modRemoveMatch && method === 'POST') {
    const post = state.posts.find((p) => p.id === modRemoveMatch[1]);
    if (!post) return problem(404, 'POST_NOT_FOUND');
    post.status = PostStatus.Archived;
    const rec: PostModerationRecord = {
      id: uid('mod'),
      postId: post.id,
      developerTenantId: 'c-palm-crest',
      developerName: 'Palm Crest Developments',
      postTitle: post.title,
      reason: String(body.reason ?? 'Policy violation'),
      moderatedByAdminId: 'u-super-admin',
      moderatedAtUtc: now,
    };
    store.moderationHistory.unshift(rec);
    addAudit('ContentModeration.PostRemoved', 'Post', post.id, { reason: rec.reason });
    return json(rec);
  }

  if (path === '/admin/moderation/history' && method === 'GET') {
    return json({ items: store.moderationHistory, page: 1, pageSize: 30, totalCount: store.moderationHistory.length, hasNextPage: false });
  }

  if (path === '/admin/announcements' && method === 'GET') return json(store.announcements);
  if (path === '/announcements/active' && method === 'GET') {
    return json(store.announcements.filter((a) => a.isActive));
  }
  if (path === '/admin/announcements' && method === 'POST') {
    const created: PlatformAnnouncement = {
      id: uid('ann'),
      titleEn: String(body.titleEn ?? ''),
      titleAr: String(body.titleAr ?? ''),
      bodyEn: String(body.bodyEn ?? ''),
      bodyAr: String(body.bodyAr ?? ''),
      audience: Number(body.audience ?? 1),
      severity: Number(body.severity ?? 1),
      startsAtUtc: String(body.startsAtUtc ?? now),
      endsAtUtc: body.endsAtUtc ? String(body.endsAtUtc) : null,
      isActive: body.isActive !== false,
      createdByAdminId: 'u-super-admin',
      broadcastRecipientCount: body.notifyAudience ? 42 : 0,
      createdAtUtc: now,
      updatedAtUtc: null,
    };
    store.announcements.unshift(created);
    addAudit('PlatformAnnouncement.Created', 'PlatformAnnouncement', created.id, { titleEn: created.titleEn });
    return json(created, 201);
  }
  const annDelMatch = /^\/admin\/announcements\/([^/]+)$/.exec(path);
  if (annDelMatch && method === 'DELETE') {
    const annId = annDelMatch[1] ?? '';
    store.announcements = store.announcements.filter((a) => a.id !== annId);
    addAudit('PlatformAnnouncement.Deleted', 'PlatformAnnouncement', annId);
    return done();
  }

  // 4. Platform Staff & Custom Admin Roles
  if (path === '/admin/staff' && method === 'GET') {
    return json({ items: store.staff, page: 1, pageSize: 50, totalCount: store.staff.length, hasNextPage: false });
  }
  if (path === '/admin/staff' && method === 'POST') {
    const created: PlatformAdminStaffMember = {
      id: uid('u-adm'),
      email: String(body.email ?? ''),
      fullName: String(body.fullName ?? ''),
      platformRole: String(body.platformRole ?? 'Platform Admin'),
      isActive: true,
      mfaEnabled: false,
      lastLoginAtUtc: null,
      createdAtUtc: now,
    };
    store.staff.unshift(created);
    addAudit('PlatformAdminUser.Created', 'PlatformAdminUser', created.id, { role: created.platformRole });
    return json(created, 201);
  }
  const staffRoleMatch = /^\/admin\/staff\/([^/]+)\/role$/.exec(path);
  if (staffRoleMatch && method === 'PATCH') {
    const user = store.staff.find((s) => s.id === staffRoleMatch[1]);
    if (!user) return problem(404, 'PLATFORM_ADMIN_NOT_FOUND');
    user.platformRole = String(body.platformRole ?? user.platformRole);
    addAudit('PlatformAdminUser.RoleUpdated', 'PlatformAdminUser', user.id, { role: user.platformRole });
    return json(user);
  }
  const staffStatusMatch = /^\/admin\/staff\/([^/]+)\/status$/.exec(path);
  if (staffStatusMatch && method === 'PATCH') {
    const user = store.staff.find((s) => s.id === staffStatusMatch[1]);
    if (!user) return problem(404, 'PLATFORM_ADMIN_NOT_FOUND');
    if (user.id === 'u-super-admin' && body.isActive === false) {
      return problem(409, 'SELF_DEACTIVATION_BLOCKED');
    }
    user.isActive = Boolean(body.isActive);
    addAudit(user.isActive ? 'PlatformAdminUser.Reactivated' : 'PlatformAdminUser.Deactivated', 'PlatformAdminUser', user.id);
    return json(user);
  }

  if (path === '/admin/roles' && method === 'GET') return json(store.roles);
  if (path === '/admin/roles/permissions-catalog' && method === 'GET') return json(PLATFORM_PERMISSIONS_CATALOG);
  if (path === '/admin/roles' && method === 'POST') {
    const created: PlatformAdminRole = {
      id: uid('pr'),
      name: String(body.name ?? ''),
      description: String(body.description ?? ''),
      isSystemRole: false,
      isSuperAdmin: false,
      assignedAdminsCount: 0,
      permissions: Array.isArray(body.permissions) ? (body.permissions as string[]) : [],
      createdAtUtc: now,
    };
    store.roles.push(created);
    addAudit('PlatformAdminRole.Created', 'PlatformAdminRole', created.id, { name: created.name });
    return json(created, 201);
  }
  const editMatch = /^\/admin\/(roles|announcements)\/([^/]+)$/.exec(path);
  if (editMatch && method === 'PUT') {
    const list: { id: string }[] = editMatch[1] === 'roles' ? store.roles : store.announcements;
    const found = list.find((item) => item.id === editMatch[2]);
    if (!found) return problem(404, 'NOT_FOUND');
    Object.assign(found, body, { id: found.id });
    return json(found);
  }

  const roleDelMatch = /^\/admin\/roles\/([^/]+)$/.exec(path);
  if (roleDelMatch && method === 'DELETE') {
    const roleId = roleDelMatch[1] ?? '';
    store.roles = store.roles.filter((r) => r.id !== roleId);
    addAudit('PlatformAdminRole.Deleted', 'PlatformAdminRole', roleId);
    return done();
  }

  // 5. System Health, Webhooks DLQ, Audit Logs & Settings
  if (path === '/admin/system/health' && method === 'GET') {
    const dlqCount = store.webhooksDlq.filter((w) => w.status === WebhookDeliveryStatus.DeadLetter).length;
    const health: PlatformSystemHealth = {
      overallStatus: dlqCount > 0 ? 'Degraded' : 'Healthy',
      databaseHealthy: true,
      databaseProvider: 'SQL Server 2022 (RLS Enabled)',
      storageProvider: 'S3 (RustFS)',
      hangfireEnabled: true,
      pendingOutboxMessages: 0,
      failedOutboxMessages: 0,
      deadLetterOutboxMessages: 0,
      processedOutboxLast24h: 142,
      failedWebhooksDlqCount: dlqCount,
      retryingWebhooksCount: 0,
      totalWebhookDeliveries: 89,
      recurringJobs: [
        { id: 'catalog-release-early-access', cron: '* * * * *', lastExecutionUtc: hoursAgo(0.02), nextExecutionUtc: now, lastState: 'Succeeded' },
        { id: 'marketplace-expire-sponsored-campaigns', cron: '* * * * *', lastExecutionUtc: hoursAgo(0.02), nextExecutionUtc: now, lastState: 'Succeeded' },
        { id: 'chat-process-webhook-retries', cron: '* * * * *', lastExecutionUtc: hoursAgo(0.02), nextExecutionUtc: now, lastState: 'Succeeded' },
      ],
      serverUtcNow: now,
    };
    return json(health);
  }

  if (path === '/admin/system/webhooks-dlq' && method === 'GET') {
    const failed = store.webhooksDlq.filter((w) => w.status !== WebhookDeliveryStatus.Succeeded);
    return json({ items: failed, page: 1, pageSize: 25, totalCount: failed.length, hasNextPage: false });
  }
  const replayMatch = /^\/admin\/system\/webhooks-dlq\/([^/]+)\/replay$/.exec(path);
  if (replayMatch && method === 'POST') {
    const item = store.webhooksDlq.find((w) => w.id === replayMatch[1]);
    if (!item) return problem(404, 'WEBHOOK_DELIVERY_NOT_FOUND');
    item.replayedCount += 1;
    item.status = WebhookDeliveryStatus.Succeeded;
    item.lastHttpStatusCode = 200;
    item.lastError = null;
    item.lastAttemptAtUtc = now;
    addAudit('System.WebhookDlqReplayed', 'WebhookDelivery', item.id, { replayedCount: item.replayedCount });
    return json(item);
  }

  if (path === '/admin/system/audit-logs' && method === 'GET') {
    const q = (urlObj.searchParams.get('search') ?? '').toLowerCase();
    const filtered = store.auditLogs.filter(
      (a) =>
        !q ||
        a.action.toLowerCase().includes(q) ||
        a.entityType.toLowerCase().includes(q) ||
        a.entityId.toLowerCase().includes(q),
    );
    return json({ items: filtered, page: 1, pageSize: 30, totalCount: filtered.length, hasNextPage: false });
  }

  if (path === '/admin/system/settings' && method === 'GET') return json(store.settings);
  const settingMatch = /^\/admin\/system\/settings\/([^/]+)$/.exec(path);
  if (settingMatch && method === 'PUT') {
    const key = decodeURIComponent(settingMatch[1] ?? '');
    const existing = store.settings.find((s) => s.key === key);
    if (existing) {
      existing.value = String(body.value ?? existing.value);
      existing.updatedAtUtc = now;
      addAudit('System.PlatformSettingUpdated', 'PlatformSetting', key, { value: existing.value });
      return json(existing);
    }
    const created: PlatformSettingItem = {
      key,
      value: String(body.value ?? ''),
      description: String(body.description ?? 'Custom setting'),
      updatedAtUtc: now,
      updatedByUserId: 'u-super-admin',
    };
    store.settings.push(created);
    addAudit('System.PlatformSettingUpdated', 'PlatformSetting', key, { value: created.value });
    return json(created);
  }

  return null;
}
