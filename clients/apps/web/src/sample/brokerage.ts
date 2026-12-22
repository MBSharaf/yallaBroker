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
import type { SampleState } from './data';
import { getSampleCrmMetrics } from './crm';
import { json } from './respond';

let brokerageProfile: BrokerageProfile = {
  companyId: 'c-nile-horizon',
  companyName: 'Nile Horizon Properties',
  legalName: 'Nile Horizon Real Estate Brokerage SAE',
  countryCode: 'EG',
  goeicRegistryNo: 'GOEIC-2026-4418',
  isPlatformVip: true,
  verifiedAtUtc: new Date(Date.now() - 86_400_000 * 14).toISOString(),
  about: 'شركة تسويق عقاري في القاهرة والساحل الشمالي، بتشتغل على مشروعات السكني والإداري.',
  website: 'https://nilehorizon.example',
  phone: '+20 100 555 0199',
  email: 'desk@nilehorizon.example',
  city: 'القاهرة الجديدة',
  specialization: 'القاهرة الجديدة، العاصمة الإدارية، الساحل الشمالي',
};

const sampleActivities = [
  {
    id: 101,
    userId: 'u-brk-owner',
    actorName: 'سلمى منصور',
    activityType: 'DEVELOPER_FOLLOWED',
    entityType: 'Developer',
    entityId: 'c-palm-crest',
    summary: 'تابعت Palm Crest Developments',
    occurredAtUtc: new Date(Date.now() - 2 * 3_600_000).toISOString(),
  },
  {
    id: 102,
    userId: 'u-brk-owner',
    actorName: 'سلمى منصور',
    activityType: 'ITEM_SAVED',
    entityType: 'Project',
    entityId: 'p-palm-crest',
    summary: 'حفظت مشروع Palm Crest East',
    occurredAtUtc: new Date(Date.now() - 5 * 3_600_000).toISOString(),
  },
];

const sampleTeamSummary: BrokerageTeamSummary = {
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
      fullName: 'سلمى منصور',
      email: 'broker.vip@yallabroker.example',
      jobTitle: 'مديرة الشركة',
      teamId: 'g-1',
      teamName: 'مبيعات القاهرة الجديدة',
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
      fullName: 'طارق حسن',
      email: 'tarek@nilehorizon.example',
      jobTitle: 'بروكر أول',
      teamId: 'g-1',
      teamName: 'مبيعات القاهرة الجديدة',
      dataScope: DataScope.Team,
      isCompanyOwner: false,
      followedDevelopersCount: 1,
      savedProjectsCount: 1,
      savedUnitsCount: 1,
      recentActivityCount: 2,
    },
  ],
  recentActivity: sampleActivities,
};

export function handleSampleBrokerage(
  method: string,
  path: string,
  urlObj: URL,
  state: SampleState,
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
      myLeadsCount: getSampleCrmMetrics(brokerageProfile.companyId).totalLeads,
      myDealsCount: getSampleCrmMetrics(brokerageProfile.companyId).totalDeals,
      myConversationsCount: 2,
      followedDevelopers: [
        {
          developerId: 'c-palm-crest',
          developerName: state.profile.companyName,
          countryCode: 'EG',
          followedAtUtc: new Date(Date.now() - 86_400_000).toISOString(),
        },
      ],
      latestNotifications: [
        {
          id: 'ntf-1',
          type: NotificationType.VipEarlyAccess,
          priority: NotificationPriority.High,
          titleEn: 'Before the market: Palm Crest East',
          titleAr: 'قبل السوق: Palm Crest East',
          bodyEn: 'VIP companies see it first.',
          bodyAr: 'شركات VIP بتشوفه الأول.',
          deepLink: '/portal/marketplace/projects/p-palm-crest',
          isRead: false,
          createdAtUtc: new Date(Date.now() - 15 * 60_000).toISOString(),
        },
      ],
      myRecentActivity: sampleActivities,
      teamSummary: sampleTeamSummary,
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
          developerId: 'c-palm-crest',
          developerName: state.profile.companyName,
          countryCode: 'EG',
          followedAtUtc: new Date(Date.now() - 86_400_000).toISOString(),
        },
      ],
      savedProjects: pubProjects.slice(0, 1).map((p) => ({
        id: p.id,
        developerId: 'c-palm-crest',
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
          id: 'ntf-1',
          type: NotificationType.VipEarlyAccess,
          priority: NotificationPriority.High,
          titleEn: 'Before the market: Palm Crest East',
          titleAr: 'قبل السوق: Palm Crest East',
          bodyEn: 'VIP companies see it first.',
          bodyAr: 'شركات VIP بتشوفه الأول.',
          deepLink: '/portal/marketplace/projects/p-palm-crest',
          isRead: false,
          createdAtUtc: new Date(Date.now() - 15 * 60_000).toISOString(),
        },
      ],
      myActivity: sampleActivities,
    };
    return json(workspace);
  }

  if (path === '/brokerage/team-activity' && method === 'GET') {
    const userId = urlObj.searchParams.get('userId');
    if (userId) {
      return json({
        ...sampleTeamSummary,
        members: sampleTeamSummary.members.filter((m) => m.userId === userId),
        recentActivity: sampleTeamSummary.recentActivity.filter((a) => a.userId === userId),
      });
    }
    return json(sampleTeamSummary);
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
