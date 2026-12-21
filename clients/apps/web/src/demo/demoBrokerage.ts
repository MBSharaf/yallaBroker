import {
  DataScope,
  NotificationPriority,
  NotificationType,
  ProjectStatus,
  VisibilityMode,
  type BrokerageOverview,
  type BrokerageProfile,
  type BrokerageTeamSummary,
  type BrokerPersonalWorkspace,
} from '@yallabroker/core';
import type { DemoState } from './demoData';
import { getDemoCrmMetrics } from './demoCrm';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

let brokerageProfile: BrokerageProfile = {
  companyId: 'c-nile-horizon',
  companyName: 'Nile Horizon Properties',
  legalName: 'Nile Horizon Real Estate Brokerage SAE',
  countryCode: 'EG',
  goeicRegistryNo: 'GOEIC-2026-4418',
  isPlatformVip: true,
  verifiedAtUtc: new Date(Date.now() - 86_400_000 * 14).toISOString(),
  about: 'Premier Cairo & North Coast brokerage specializing in flagship residential and commercial launches.',
  website: 'https://nilehorizon.demo.eg',
  phone: '+20 100 555 0199',
  email: 'desk@nilehorizon.demo.eg',
  city: 'New Cairo, Egypt',
  specialization: 'New Cairo, New Capital, North Coast Luxury',
};

const demoActivities = [
  {
    id: 101,
    userId: 'u-brk-owner',
    actorName: 'Salma Mansour',
    activityType: 'DEVELOPER_FOLLOWED',
    entityType: 'Developer',
    entityId: 'dev-demo',
    summary: 'Followed developer Palm Crest Developments.',
    occurredAtUtc: new Date(Date.now() - 2 * 3_600_000).toISOString(),
  },
  {
    id: 102,
    userId: 'u-brk-owner',
    actorName: 'Salma Mansour',
    activityType: 'ITEM_SAVED',
    entityType: 'Project',
    entityId: 'p-palm-crest',
    summary: 'Saved project to personal bookmarks.',
    occurredAtUtc: new Date(Date.now() - 5 * 3_600_000).toISOString(),
  },
];

const demoTeamSummary: BrokerageTeamSummary = {
  appliedDataScope: DataScope.Company,
  scopedMembersCount: 2,
  totalFollowedDevelopers: 3,
  totalSavedProjects: 2,
  totalSavedUnits: 4,
  recentActivitiesLast7Days: 5,
  members: [
    {
      userId: 'u-brk-owner',
      membershipId: 'mb-1',
      fullName: 'Salma Mansour',
      email: 'broker.vip@demo.yallabroker.eg',
      jobTitle: 'Managing Broker',
      teamId: 'g-1',
      teamName: 'New Cairo Sales',
      dataScope: DataScope.Company,
      isCompanyOwner: true,
      followedDevelopersCount: 2,
      savedProjectsCount: 1,
      savedUnitsCount: 3,
      recentActivityCount: 3,
    },
    {
      userId: 'u-brk-senior',
      membershipId: 'mb-2',
      fullName: 'Tarek Hassan',
      email: 'tarek@nilehorizon.demo.eg',
      jobTitle: 'Senior Broker',
      teamId: 'g-1',
      teamName: 'New Cairo Sales',
      dataScope: DataScope.Team,
      isCompanyOwner: false,
      followedDevelopersCount: 1,
      savedProjectsCount: 1,
      savedUnitsCount: 1,
      recentActivityCount: 2,
    },
  ],
  recentActivity: demoActivities,
};

export function handleDemoBrokerage(
  method: string,
  path: string,
  urlObj: URL,
  state: DemoState,
  body: Record<string, unknown>,
): Response | null {
  if (path === '/brokerage/overview' && method === 'GET') {
    const pubProjects = state.projects.filter((p) => p.status === ProjectStatus.Published);
    const overview: BrokerageOverview = {
      companyId: brokerageProfile.companyId,
      companyName: brokerageProfile.companyName,
      isPlatformVip: brokerageProfile.isPlatformVip,
      verifiedAtUtc: brokerageProfile.verifiedAtUtc,
      effectiveDataScope: DataScope.Company,
      canViewTeamActivity: true,
      myFollowedDevelopersCount: 1,
      totalApprovedDevelopers: 1,
      totalProjectsDiscovered: pubProjects.length,
      activeOffersCount: state.offers.filter((o) => o.isActive).length,
      mySavedProjectsCount: 1,
      mySavedUnitsCount: 1,
      unreadNotificationsCount: 2,
      myLeadsCount: getDemoCrmMetrics().totalLeads,
      myDealsCount: getDemoCrmMetrics().totalDeals,
      myConversationsCount: 2,
      followedDevelopers: [
        {
          developerId: 'dev-demo',
          developerName: state.profile.companyName,
          countryCode: 'EG',
          followedAtUtc: new Date(Date.now() - 86_400_000).toISOString(),
        },
      ],
      latestNotifications: [
        {
          id: 'ntf-demo-1',
          type: NotificationType.VipEarlyAccess,
          priority: NotificationPriority.High,
          titleEn: '⚡ VIP Early Access: Palm Crest East',
          titleAr: '⚡ إطلاق مبكر VIP: بالم كريست إيست',
          bodyEn: '24h exclusive window before public release.',
          bodyAr: 'حصرية لمدة 24 ساعة قبل السوق العام.',
          deepLink: '/portal/marketplace/projects/p-palm-crest',
          isRead: false,
          createdAtUtc: new Date(Date.now() - 15 * 60_000).toISOString(),
        },
      ],
      myRecentActivity: demoActivities,
      teamSummary: demoTeamSummary,
    };
    return json(overview);
  }

  if (path === '/brokerage/workspace' && method === 'GET') {
    const pubProjects = state.projects.filter((p) => p.status === ProjectStatus.Published);
    const workspace: BrokerPersonalWorkspace = {
      companyId: brokerageProfile.companyId,
      companyName: brokerageProfile.companyName,
      isPlatformVip: brokerageProfile.isPlatformVip,
      unreadNotificationsCount: 2,
      followedDevelopers: [
        {
          developerId: 'dev-demo',
          developerName: state.profile.companyName,
          countryCode: 'EG',
          followedAtUtc: new Date(Date.now() - 86_400_000).toISOString(),
        },
      ],
      savedProjects: pubProjects.slice(0, 1).map((p) => ({
        id: p.id,
        developerId: 'dev-demo',
        developerName: state.profile.companyName,
        name: p.name,
        type: p.type,
        city: p.city,
        district: p.district,
        coverImageUrl: null,
        deliveryDate: p.deliveryDate,
        downPaymentPercent: p.downPaymentPercent,
        installmentYears: p.installmentYears,
        visibilityMode: p.visibilityMode,
        earlyAccessEndsAtUtc: p.earlyAccessEndsAtUtc,
        isPrivateVipAccess: p.visibilityMode === VisibilityMode.MyVipPartnersOnly,
        isEarlyAccessActive: p.visibilityMode === VisibilityMode.PlatformVipEarlyAccess,
        isSummaryOnly: p.visibilityMode === VisibilityMode.SummaryOnly,
        fromPrice: p.fromPrice,
        currencyCode: 'EGP',
        availableUnitsCount: p.availableCount,
        activeOfferCount: state.offers.filter((o) => o.projectId === p.id && o.isActive).length,
        updatedAtUtc: new Date().toISOString(),
      })),
      savedUnits: [],
      latestNotifications: [
        {
          id: 'ntf-demo-1',
          type: NotificationType.VipEarlyAccess,
          priority: NotificationPriority.High,
          titleEn: '⚡ VIP Early Access: Palm Crest East',
          titleAr: '⚡ إطلاق مبكر VIP: بالم كريست إيست',
          bodyEn: '24h exclusive window before public release.',
          bodyAr: 'حصرية لمدة 24 ساعة قبل السوق العام.',
          deepLink: '/portal/marketplace/projects/p-palm-crest',
          isRead: false,
          createdAtUtc: new Date(Date.now() - 15 * 60_000).toISOString(),
        },
      ],
      myActivity: demoActivities,
    };
    return json(workspace);
  }

  if (path === '/brokerage/team-activity' && method === 'GET') {
    const userId = urlObj.searchParams.get('userId');
    if (userId) {
      return json({
        ...demoTeamSummary,
        members: demoTeamSummary.members.filter((m) => m.userId === userId),
        recentActivity: demoTeamSummary.recentActivity.filter((a) => a.userId === userId),
      });
    }
    return json(demoTeamSummary);
  }

  if (path === '/brokerage/profile' && method === 'GET') {
    return json(brokerageProfile);
  }
  if (path === '/brokerage/profile' && method === 'PUT') {
    brokerageProfile = {
      ...brokerageProfile,
      about: (body.about as string | null) ?? null,
      website: (body.website as string | null) ?? null,
      phone: (body.phone as string | null) ?? null,
      email: (body.email as string | null) ?? null,
      city: (body.city as string | null) ?? null,
      specialization: (body.specialization as string | null) ?? null,
    };
    return json(brokerageProfile);
  }

  return null;
}
