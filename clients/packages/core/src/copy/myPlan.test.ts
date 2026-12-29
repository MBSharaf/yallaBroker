import { expect, it } from 'vitest';
import { CompanyPlanState, SubscriptionStatus, type CompanyUsage, type TenantSubscription } from '../billing';
import { describeMyPlan } from './myPlan';

const NOW = Date.parse('2026-12-25T10:00:00Z');
const USAGE: CompanyUsage = {
  planCode: 'DEV_STARTER', hasPaidPlan: true, maxSeats: 10, maxProjects: 2, monthlyAiMessages: 5_000, aiMessagesUsedThisMonth: 1_200, purchasedAiMessages: 0,
  worksUntilUtc: null, isStopped: false, state: CompanyPlanState.Paid, usedSeats: 4, usedProjects: 1,
};
const until = (currentPeriodEndUtc: string): TenantSubscription => ({
  id: 's', planCode: 'DEV_STARTER', regionCode: 'EG', currencyCode: 'EGP', lockedActualAmount: 11_400, status: SubscriptionStatus.Active,
  currentPeriodStartUtc: '2026-12-10T00:00:00Z', currentPeriodEndUtc, autoRenew: false, extraSeatsPurchased: 0, extraAiMessagesBalance: 0, grantsPlatformVip: false,
});
const describe = (usage: Partial<CompanyUsage>, end = '2027-01-10T10:00:00Z', isDeveloper = true) =>
  describeMyPlan({ usage: { ...USAGE, ...usage }, subscription: until(end), isDeveloper, now: NOW }, 'en');

it('tells the price, the renewal day and every limit of a running plan', () => {
  const plan = describe({});
  expect(plan.facts[0]).toContain('11,400');
  expect(plan.facts[1]).toContain('Started on');
  expect(plan.facts[2]).toContain('16 days left');
  expect(plan.lines.map(({ value }) => value)).toEqual(['4 of 10', '1 of 2', '1,200 of 5,000']);
  expect([plan.state, plan.warning, plan.action]).toEqual(['Active', undefined, 'Details']);
});

it('warns before the end, at a limit, and when nothing is paid', () => {
  expect(describe({}, '2026-12-28T10:00:00Z')).toMatchObject({ warning: { tone: 'gold', text: expect.stringContaining('ends soon') }, action: 'Pay now' });
  expect(describe({ usedProjects: 2 }).warning?.text).toContain('reached a limit');
  expect(describe({ aiMessagesUsedThisMonth: 4_000 }).warning?.text).toContain('close to a limit');
  expect(describe({ aiMessagesUsedThisMonth: 3_999 }).warning).toBeUndefined();
  expect(describe({ aiMessagesUsedThisMonth: 5_000, purchasedAiMessages: 300 })).toMatchObject({ warning: undefined, lines: expect.arrayContaining([{ label: 'Extra messages left', value: '300' }]) });
  expect(describe({ state: CompanyPlanState.Grace, worksUntilUtc: '2026-12-27T10:00:00Z' })).toMatchObject({ facts: [], warning: { tone: 'gold' }, action: 'Pay now' });
  expect(describe({ state: CompanyPlanState.Stopped, worksUntilUtc: '2026-12-20T10:00:00Z' }).warning).toMatchObject({ tone: 'danger', text: expect.stringContaining('paused') });
});

it('shows a brokerage its employees only, and no end date on the free plan', () => {
  const plan = describe({ state: CompanyPlanState.Free, planCode: 'BRK_FREE', maxSeats: 5 }, undefined, false);
  expect(plan.lines).toHaveLength(1);
  expect([plan.facts, plan.action]).toEqual([['Free, with no end date.'], 'See the plans']);
});

it('says the first month is free, with its start and end', () => {
  const plan = describe({ state: CompanyPlanState.Trial, hasPaidPlan: false, worksUntilUtc: '2027-01-10T10:00:00Z', trialStartedAtUtc: '2026-12-10T10:00:00Z' });
  expect(plan.facts).toEqual([expect.stringContaining('free'), expect.stringContaining('Started on'), expect.stringContaining('16 days left')]);
  expect([plan.state, plan.warning, plan.action]).toEqual(['Free trial', undefined, 'See the plans']);
});
