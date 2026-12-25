import { BillingAudienceType, CompanyPlanState, CompanyStatus, CompanyType, InvitationStatus, SubscriptionStatus, type AdminBillingSummary, type AdminSubscription, type BillingRegionCode, type CompanyUsage, type CompanyUsageRow, type DeveloperCampaign } from '@yallabroker/core';
import { SAMPLE_USERS, type SampleState } from './data';
import { planOf, subscriptionOf } from './billing';
import { sampleCampaigns } from './platformAdmin';
import { done, json, notOpen, pageOf, problem } from './respond';
import { ahead } from './seed';

const MONTH = 30 * 24;

/** Company, plan, monthly price and hours until the plan ends. */
const SUBSCRIBERS: [companyId: string, companyName: string, planCode: string, region: BillingRegionCode, currency: string, amount: number, endsIn: number][] = [
  ['c-palm-crest', 'Palm Crest Developments', 'DEV_GROWTH', 'EG', 'EGP', 22_000, MONTH],
  ['c-nile-horizon', 'Nile Horizon Properties', 'BRK_VIP', 'EG', 'EGP', 11_400, MONTH],
  ['c-cairo-key', 'Cairo Key Realty', 'BRK_PRO', 'EG', 'EGP', 3_400, 4 * 24],
  ['c-marina', 'Marina Homes', 'DEV_STARTER', 'EG', 'EGP', 11_400, 16 * 24],
  ['c-lotus', 'Lotus Heights', 'DEV_GROWTH', 'EG', 'EGP', 22_000, 21 * 24],
  ['c-delta', 'Delta Homes', 'BRK_PRO', 'EG', 'EGP', 3_400, -20 * 24],
];

const INCOME = [38_000, 52_200, 61_600, 74_800, 92_300, 110_200];

export const adminSubscriptions = (): AdminSubscription[] =>
  SUBSCRIBERS.map(([companyId, companyName, planCode, regionCode, currencyCode, monthlyAmount, endsIn]) => ({
    id: `sub-${companyId}`, companyId, companyName, planCode, planNameEn: planOf(planCode)?.nameEn ?? planCode, planNameAr: planOf(planCode)?.nameAr ?? planCode, regionCode, currencyCode, monthlyAmount,
    status: endsIn > 0 ? SubscriptionStatus.Active : SubscriptionStatus.Expired, currentPeriodEndUtc: ahead(endsIn),
  }));

function summary(): AdminBillingSummary {
  const all = adminSubscriptions();
  const active = all.filter((item) => item.status === SubscriptionStatus.Active);
  const week = ahead(7 * 24);
  return {
    activeSubscriptions: active.length,
    endingThisWeek: active.filter((item) => item.currentPeriodEndUtc < week).length,
    expiredSubscriptions: all.length - active.length,
    failedPaymentsLast30Days: 1,
    regions: [{ regionCode: 'EG', activeSubscriptions: active.length }],
    revenue: INCOME.map((amount, index) => {
      const month = new Date();
      return { month: new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() - (INCOME.length - 1 - index), 1)).toISOString(), currencyCode: 'EGP', amount };
    }),
  };
}

function usage(state: SampleState): CompanyUsage {
  const sub = subscriptionOf(state.persona === 'brokerage' ? 'brokerage' : 'developer');
  const plan = planOf(sub.planCode);
  const developer = plan?.audienceType === BillingAudienceType.Developer;
  return {
    planCode: sub.planCode, hasPaidPlan: true, maxSeats: plan?.seats ?? null, maxProjects: sub.planCode === 'DEV_STARTER' ? 2 : sub.planCode === 'DEV_GROWTH' ? 6 : null,
    monthlyAiMessages: developer ? (sub.planCode === 'DEV_STARTER' ? 5_000 : sub.planCode === 'DEV_GROWTH' ? 15_000 : 40_000) : null, aiMessagesUsedThisMonth: developer ? 3_180 : 0, purchasedAiMessages: sub.extraAiMessagesBalance,
    worksUntilUtc: null, isStopped: false, state: CompanyPlanState.Paid, usedSeats: developer ? state.members.length : brokerageMembers(state).length, usedProjects: developer ? state.projects.length : 0,
  };
}

export function companyUsage(state: SampleState, url: URL): CompanyUsageRow[] {
  const [type, plan, search] = [url.searchParams.get('type'), url.searchParams.get('state'), url.searchParams.get('search') ?? ''];
  const month = url.searchParams.get('month')?.slice(0, 7) ?? '';
  const isThisMonth = month === new Date().toISOString().slice(0, 7);
  return state.companies
    .filter((company) => company.status === CompanyStatus.Approved || company.status === CompanyStatus.Suspended)
    .map((company, index): CompanyUsageRow => {
      const subscription = adminSubscriptions().find((item) => item.companyId === company.id);
      const developer = company.companyType === CompanyType.Developer;
      const paid = subscription?.status === SubscriptionStatus.Active ? subscription : null;
      const planCode = paid?.planCode ?? (developer ? (subscription?.planCode ?? 'DEV_STARTER') : 'BRK_FREE');
      const shown = planOf(planCode);
      return {
        companyId: company.id, companyName: company.name, companyType: company.companyType, planCode, planNameEn: shown?.nameEn ?? null, planNameAr: shown?.nameAr ?? null,
        state: paid ? CompanyPlanState.Paid : developer ? CompanyPlanState.Stopped : CompanyPlanState.Free,
        monthlyAmount: paid?.monthlyAmount ?? null, currencyCode: paid?.currencyCode ?? null, endsAtUtc: paid?.currentPeriodEndUtc ?? null,
        usedSeats: 3 + index, maxSeats: shown?.seats ?? null, addedSeats: index % 3,
        usedProjects: developer ? 2 : 0, maxProjects: planCode === 'DEV_STARTER' ? 2 : planCode === 'DEV_GROWTH' ? 6 : null, addedProjects: developer ? index % 2 : 0,
        aiMessages: developer ? (isThisMonth ? 3_180 : 4_410) + index * 37 : 0, monthlyAiMessages: planCode === 'DEV_STARTER' ? 5_000 : planCode === 'DEV_GROWTH' ? 15_000 : developer ? 40_000 : null, purchasedAiMessages: 0,
      };
    })
    .filter((row) => (!type || row.companyType === Number(type)) && (!plan || row.state === Number(plan)) && row.companyName.includes(search));
}

function campaigns(): DeveloperCampaign[] {
  return sampleCampaigns().map((item) => ({
    id: item.id, projectId: item.targetId, projectName: item.projectName ?? null, status: item.status, startsAtUtc: item.startsAtUtc, endsAtUtc: item.endsAtUtc, totalImpressions: item.totalImpressions, totalClicks: item.totalClicks,
    includedPushes: item.includedPushes ?? 0, includesPinnedPost: item.includesPinnedPost ?? false, paymentTransactionId: null,
    dailySeries: item.totalImpressions === 0 ? [] : [0.09, 0.12, 0.14, 0.13, 0.16, 0.17, 0.19].map((part, index) => {
      const impressions = Math.round(item.totalImpressions * part);
      const clicks = Math.round(item.totalClicks * part);
      return { dateUtc: new Date(Date.now() - (6 - index) * 86_400_000).toISOString().slice(0, 10), impressions, clicks, ctrPercent: Math.round((clicks * 1_000) / impressions) / 10 };
    }),
  }));
}

/** Things that need a real server: mail, new companies, two-step sign-in. */
const NEEDS_SERVER = /^\/(onboarding\/companies|auth\/(password|email|mfa)|team\/invitations\/accept|contact)/;

export function handleSampleExtra(method: string, path: string, url: URL, state: SampleState, body: Record<string, unknown>): Response | null {
  if (NEEDS_SERVER.test(path) && method !== 'GET') return notOpen();
  if (method === 'GET') {
    if (path === '/billing/usage') return json(usage(state));
    if (path === '/admin/billing/summary') return json(summary());
    if (path === '/admin/billing/subscriptions') {
      const status = url.searchParams.get('status');
      return json(pageOf(adminSubscriptions().filter((item) => !status || item.status === Number(status)), url, 50));
    }
    if (path === '/admin/billing/companies') return json(pageOf(companyUsage(state, url), url, 25));
    if (path === '/developer/campaigns') return json(campaigns());
    if (path === '/developer/reach') return json({ followingCompanies: 3, followingBrokers: 27, reachableBrokers: 64 });
  }

  const [, area, kind, id = '', action] = path.split('/');
  if (area === 'developer' && kind === 'offers' && method === 'PUT') {
    const offer = state.offers.find((item) => item.id === id);
    if (!offer) return problem(404, 'OFFER_NOT_FOUND');
    for (const key of ['title', 'description', 'discountPercent', 'discountAmount', 'offerPrice', 'startsAtUtc', 'endsAtUtc'] as const) if (key in body) Object.assign(offer, { [key]: body[key] });
    return json(offer);
  }
  if (area === 'developer' && kind === 'posts' && ((method === 'PUT' && !action) || action === 'visibility')) {
    const post = state.posts.find((item) => item.id === id);
    if (!post) return problem(404, 'POST_NOT_FOUND');
    if (action) Object.assign(post, { visibilityMode: Number(body.mode), earlyAccessEndsAtUtc: body.durationHours ? ahead(Number(body.durationHours)) : null });
    else Object.assign(post, { title: String(body.title ?? post.title), body: String(body.body ?? post.body), type: Number(body.type ?? post.type) });
    return json(post);
  }
  if (area !== 'team') return null;

  if (kind === 'invitations' && action === 'resend') {
    const invitation = state.invitations.find((item) => item.id === id);
    if (!invitation) return problem(404, 'INVITATION_NOT_FOUND');
    Object.assign(invitation, { status: InvitationStatus.Pending, expiresAtUtc: ahead(72) });
    return json(invitation);
  }
  if (kind === 'members' && action === 'permission-overrides') {
    const member = state.members.find((item) => item.membershipId === id);
    if (!member) return problem(404, 'MEMBER_NOT_FOUND');
    member.permissionOverrides = (body.overrides as typeof member.permissionOverrides) ?? [];
    return json(member);
  }
  if (kind === 'groups' && id) {
    const group = state.groups.find((item) => item.id === id);
    if (!group) return problem(404, 'TEAM_NOT_FOUND');
    if (method === 'DELETE') state.groups = state.groups.filter((item) => item !== group);
    else Object.assign(group, { name: String(body.name ?? group.name), description: (body.description as string) ?? null });
    return method === 'DELETE' ? done() : json(group);
  }
  if (kind === 'roles' && id) {
    const role = state.roles.find((item) => item.id === id);
    if (!role) return problem(404, 'ROLE_NOT_FOUND');
    if (method === 'DELETE') state.roles = state.roles.filter((item) => item !== role);
    else Object.assign(role, { name: String(body.name ?? role.name), description: (body.description as string) ?? role.description, permissions: (body.permissions as string[]) ?? role.permissions });
    return method === 'DELETE' ? done() : json(role);
  }
  return null;
}

/** The people of the sample brokerage. The developer's own team is in the sample state. */
export const brokerageMembers = (state: SampleState) => {
  const owner = state.members[0];
  if (!owner) return [];
  const { brokerage } = SAMPLE_USERS;
  return [
    { ...owner, membershipId: 'mb-1', userId: brokerage.userId, email: brokerage.email, fullName: brokerage.fullName, phoneNumber: '+201112223344', jobTitle: 'مديرة الشركة', teamId: null, teamName: null },
    { ...owner, membershipId: 'mb-2', userId: 'u-brk-senior', email: 'tarek@nilehorizon.example', fullName: 'طارق حسن', phoneNumber: '+201112229988', jobTitle: 'بروكر أول', isCompanyOwner: false, teamId: null, teamName: null, roles: [{ id: 'r-broker', name: 'Senior Broker', isOwnerRole: false }] },
    { ...owner, membershipId: 'mb-3', userId: 'u-brk-3', email: 'mariam@nilehorizon.example', fullName: 'مريم عادل', phoneNumber: '+201112227766', jobTitle: 'بروكر', isCompanyOwner: false, teamId: null, teamName: null, roles: [{ id: 'r-broker', name: 'Senior Broker', isOwnerRole: false }] },
  ];
};
