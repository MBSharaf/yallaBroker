import { AdminUserStatus, CompanyPlanState, PaymentTransactionStatus, ProjectStatus, SubscriptionStatus, type AdminCompanyBilling, type AdminCompanyUser, type CompanyNote, type DiscountCode, type ModeratableProject, type PaymentTransaction } from '@yallabroker/core';
import { changeSamplePrice, planOf } from './billing';
import type { SampleState } from './data';
import { adminSubscriptions, companyUsage } from './extra';
import { json, problem } from './respond';

const DAY = 86_400_000;
const at = (days: number) => new Date(Date.now() + days * DAY).toISOString();

const billings = new Map<string, AdminCompanyBilling>();
const users = new Map<string, AdminCompanyUser[]>();
const notes = new Map<string, CompanyNote[]>();
let projects: ModeratableProject[] | undefined;

export const sampleDiscountCodes: DiscountCode[] = [
  { id: 'dc-1', code: 'LAUNCH20', percentOff: 20, planCode: null, maxUses: 50, uses: 7, startsAtUtc: at(-10), endsAtUtc: at(20), isStopped: false, isOpen: true },
  { id: 'dc-2', code: 'SUMMER15', percentOff: 15, planCode: 'BRK_VIP', maxUses: null, uses: 31, startsAtUtc: at(-160), endsAtUtc: at(-70), isStopped: false, isOpen: false },
];

function billingOf(companyId: string): AdminCompanyBilling {
  const known = billings.get(companyId);
  if (known) return known;
  const subscription = adminSubscriptions().find((item) => item.companyId === companyId && item.status === SubscriptionStatus.Active) ?? null;
  const plan = subscription ? planOf(subscription.planCode) : undefined;
  const payment = (index: number): PaymentTransaction => ({
    id: `pay-${companyId}-${index}`, planCode: subscription?.planCode ?? '', quantity: 1, regionCode: 'EG', currencyCode: 'EGP',
    expectedAmountCents: (subscription?.monthlyAmount ?? 0) * 100, paidAmountCents: (subscription?.monthlyAmount ?? 0) * 100, status: PaymentTransactionStatus.Succeeded,
    paymobIntentionId: null, paymobTransactionId: `2874${index}0913`, failureReason: null, createdAtUtc: at(-12 - index * 30), completedAtUtc: at(-12 - index * 30),
  });
  const billing: AdminCompanyBilling = {
    usage: { planCode: subscription?.planCode ?? 'FREE', hasPaidPlan: subscription !== null, maxSeats: plan?.seats ?? 1, maxProjects: null, monthlyAiMessages: subscription ? 15_000 : 0, aiMessagesUsedThisMonth: subscription ? 3_180 : 0, purchasedAiMessages: 0, worksUntilUtc: null, isStopped: false, state: subscription ? CompanyPlanState.Paid : CompanyPlanState.Free, usedSeats: 3, usedProjects: 2 },
    subscription,
    payments: subscription ? [payment(0), payment(1), payment(2)] : [],
    aiMonths: subscription ? [3_180, 4_410, 3_905].map((messages, index) => ({ month: at(-index * 30).slice(0, 10), messages })) : [],
  };
  billings.set(companyId, billing);
  return billing;
}

function usersOf(companyId: string, state: SampleState): AdminCompanyUser[] {
  const known = users.get(companyId);
  if (known) return known;
  const company = state.companies.find(({ id }) => id === companyId);
  const person = (index: number, fullName: string, isCompanyOwner: boolean): AdminCompanyUser => ({
    id: `${companyId}-u${index}`, fullName, email: `person${index}@${companyId.replace('c-', '')}.example`, isCompanyOwner, status: AdminUserStatus.Active, emailConfirmed: true, mfaEnabled: isCompanyOwner, lastLoginAtUtc: at(-index / 6), createdAtUtc: at(-90),
  });
  const list = [person(1, company?.contactPersonName ?? 'مدير الشركة', true), person(2, 'أحمد رفعت', false), person(3, 'نورهان سعيد', false)];
  users.set(companyId, list);
  return list;
}

export function handleSampleAdminControl(method: string, path: string, url: URL, state: SampleState, body: Record<string, unknown>): Response | null {
  const [, , area, id = '', action, target, verb] = path.split('/');

  if (path === '/admin/billing/revenue/export') {
    const rows = adminSubscriptions().map((item) => [item.companyName, item.planCode, item.monthlyAmount, item.currencyCode].join(','));
    return new Response(`\uFEFF${['company,plan,monthly,currency', ...rows].join('\r\n')}`, { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
  }
  if (path === '/admin/billing/companies/export') {
    const rows = companyUsage(state, url).map((item) => [item.companyName, item.planCode, item.usedSeats, item.usedProjects, item.aiMessages].join(','));
    return new Response(`\uFEFF${['company,plan,employees,projects,messages', ...rows].join('\r\n')}`, { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
  }
  if (path === '/admin/billing/discount-codes') {
    if (method === 'GET') return json(sampleDiscountCodes);
    const code = String(body.code).toUpperCase();
    if (sampleDiscountCodes.some((item) => item.code === code)) return problem(409, 'DISCOUNT_CODE_EXISTS');
    const now = new Date().toISOString();
    const created = { ...(body as unknown as DiscountCode), id: `dc-${Date.now()}`, code, uses: 0, isStopped: false, isOpen: String(body.startsAtUtc) <= now && now < String(body.endsAtUtc) };
    sampleDiscountCodes.unshift(created);
    return json(created, 201);
  }
  if (path.startsWith('/admin/billing/discount-codes/')) {
    const item = sampleDiscountCodes.find((code) => code.id === action);
    if (!item) return problem(404, 'DISCOUNT_CODE_NOT_FOUND');
    Object.assign(item, { isStopped: true, isOpen: false });
    return json(undefined, 200);
  }
  if (path.startsWith('/admin/billing/prices/')) {
    changeSamplePrice(action ?? '', target ?? '', Number(body.actualAmount), body.originalAmount === null ? null : Number(body.originalAmount));
    return json(body);
  }
  if (area === 'billing' && id === 'companies' && action) {
    const billing = billingOf(action);
    if (target === 'plan') {
      const plan = planOf(String(body.planCode));
      const start = billing.subscription?.planCode === body.planCode ? Date.parse(billing.subscription?.currentPeriodEndUtc ?? '') : Date.now();
      billing.subscription = {
        id: `sub-${action}`, companyId: action, companyName: null, planCode: String(body.planCode), planNameEn: plan?.nameEn ?? '', planNameAr: plan?.nameAr ?? '', regionCode: 'EG', currencyCode: 'EGP',
        monthlyAmount: plan?.prices.EG.actual ?? 0, status: SubscriptionStatus.Active, currentPeriodEndUtc: new Date(start + Number(body.months) * 30 * DAY).toISOString(),
      };
      Object.assign(billing.usage, { planCode: body.planCode, hasPaidPlan: true, maxSeats: plan?.seats ?? null });
    }
    if (target === 'ai-messages') billing.usage.purchasedAiMessages += Number(body.messages);
    return json(billing);
  }

  if (area === 'companies' && action === 'users') {
    const list = usersOf(id, state);
    if (verb !== 'block') return json(list);
    const user = list.find((item) => item.id === target);
    if (!user) return problem(404, 'USER_NOT_FOUND');
    user.status = body.blocked ? AdminUserStatus.Blocked : AdminUserStatus.Active;
    return json(user);
  }
  if (area === 'companies' && action === 'notes') {
    const list = notes.get(id) ?? [];
    if (method === 'GET') return json(list);
    const note = { id: `note-${Date.now()}`, authorName: 'إدارة المنصة', body: String(body.body), createdAtUtc: new Date().toISOString() };
    notes.set(id, [note, ...list]);
    return json(note, 201);
  }

  if (path.startsWith('/admin/moderation/projects')) {
    projects ??= state.projects.filter(({ status }) => status === ProjectStatus.Published).map((project) => ({
      projectId: project.id, developerTenantId: 'c-palm-crest', developerName: state.profile.companyName, name: project.name, city: project.city, hiddenReason: null, hiddenAtUtc: null,
    }));
    if (method === 'GET') {
      const search = (url.searchParams.get('search') ?? '').toLowerCase();
      const items = projects.filter(({ name, city }) => `${name} ${city}`.toLowerCase().includes(search));
      return json({ items, page: 1, pageSize: 50, totalCount: items.length, hasNextPage: false });
    }
    const item = projects.find(({ projectId }) => projectId === action);
    const project = state.projects.find((entry) => entry.id === action);
    if (!item || !project) return problem(404, 'PROJECT_NOT_FOUND');
    const hides = target === 'hide';
    Object.assign(item, { hiddenReason: hides ? String(body.reason) : null, hiddenAtUtc: hides ? new Date().toISOString() : null });
    Object.assign(project, { hiddenReason: item.hiddenReason, status: hides ? ProjectStatus.Archived : ProjectStatus.Published });
    return json(item);
  }
  return null;
}
