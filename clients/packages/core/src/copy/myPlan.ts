import { CompanyPlanState, type CompanyUsage, type TenantSubscription } from '../billing';
import type { Locale } from '../errors';
import { formatCurrency, formatDay } from '../format';

const DAY = 86_400_000;
const ENDS_SOON_DAYS = 7;
/** The same step at which the server sends its first warning. */
const NEAR_LIMIT = 80;

const en = {
  title: 'My subscription',
  states: { 1: 'Active', 2: 'Not paid', 3: 'Paused', 4: 'Free', 5: 'Free trial' },
  trial: 'Your first month is free, with every feature.',
  trialEndsSoon: 'Your free month ends soon. Choose a plan before that day.',
  started: (date: string) => `Started on ${date}`,
  ends: (date: string, days: number) => `Ends on ${date} (${days === 1 ? '1 day left' : `${days} days left`})`,
  price: (price: string) => `${price} a month`,
  renews: (date: string, days: number) => `Renews on ${date} (${days === 1 ? '1 day left' : `${days} days left`})`,
  free: 'Free, with no end date.',
  worksUntil: (date: string) => `You can keep working until ${date}. Pay before then so nothing stops.`,
  stopped: 'Your account is paused: nothing new can be added and the assistant does not reply. Everything starts again once you pay for a plan.',
  endsSoon: 'Your plan ends soon. It does not renew by itself, so pay before that day.',
  full: 'You reached a limit of your plan.',
  near: 'You are close to a limit of your plan.',
  people: 'Employees', projects: 'Projects', messages: 'Assistant messages this month',
  of: (used: string, max: string) => `${used} of ${max}`, unlimited: 'no limit',
  extra: 'Extra messages left',
  pay: 'Pay now', details: 'Details', plans: 'See the plans',
};

const ar: typeof en = {
  title: 'اشتراكي',
  states: { 1: 'شغال', 2: 'لسه مادفعتش', 3: 'متوقف', 4: 'مجاني', 5: 'شهر تجربة' },
  trial: 'أول شهر ليك مجاني، بكل المميزات.',
  trialEndsSoon: 'شهر التجربة قرب يخلص. اختار باقة قبل اليوم ده.',
  started: (date) => `بدأ يوم ${date}`,
  ends: (date, days) => `بينتهي يوم ${date} (${days === 1 ? 'باقي يوم واحد' : days === 2 ? 'باقي يومين' : `باقي ${days} ${days >= 3 && days <= 10 ? 'أيام' : 'يوم'}`})`,
  price: (price) => `${price} في الشهر`,
  renews: (date, days) => `ميعاد التجديد ${date} (${days === 1 ? 'باقي يوم واحد' : days === 2 ? 'باقي يومين' : `باقي ${days} ${days >= 3 && days <= 10 ? 'أيام' : 'يوم'}`})`,
  free: 'مجانية، ومالهاش ميعاد انتهاء.',
  worksUntil: (date) => `تقدر تكمل شغل لحد ${date}. ادفع قبلها عشان مفيش حاجة تقف.`,
  stopped: 'حسابك متوقف: مش هتقدر تضيف حاجة جديدة، والمساعد الذكي مش بيرد. كل حاجة بترجع أول ما تدفع الباقة.',
  endsSoon: 'باقتك قربت تخلص. مفيش تجديد تلقائي، فادفع قبل اليوم ده.',
  full: 'وصلت لحد من حدود باقتك.',
  near: 'قربت توصل لحد من حدود باقتك.',
  people: 'الموظفين', projects: 'المشروعات', messages: 'رسايل المساعد الشهر ده',
  of: (used, max) => `${used} من ${max}`, unlimited: 'بلا حد',
  extra: 'رسايل إضافية باقية',
  pay: 'ادفع دلوقتي', details: 'التفاصيل', plans: 'شوف الباقات',
};

export const myPlanCopy: Record<Locale, typeof en> = { en, ar };

export interface PlanUseLine {
  label: string;
  value: string;
  /** Left out when the plan has no such limit. */
  percent?: number;
}

/** What the company used of each limit. Projects and messages belong to developers only. */
export function planUseLines(usage: CompanyUsage, isDeveloper: boolean, locale: Locale): PlanUseLine[] {
  const t = myPlanCopy[locale];
  const show = (value: number) => value.toLocaleString('en-US');
  const line = (label: string, used: number, max: number | null): PlanUseLine => ({
    label,
    value: t.of(show(used), max === null ? t.unlimited : show(max)),
    percent: max === null ? undefined : max === 0 ? 100 : (used / max) * 100,
  });
  return [
    line(t.people, usage.usedSeats, usage.maxSeats),
    ...(isDeveloper
      ? [line(t.projects, usage.usedProjects, usage.maxProjects), line(t.messages, usage.aiMessagesUsedThisMonth, usage.monthlyAiMessages)]
      : []),
    ...(usage.purchasedAiMessages > 0 ? [{ label: t.extra, value: show(usage.purchasedAiMessages) }] : []),
  ];
}

/** How close the company is to its nearest limit. Messages do not count while extra ones are left. */
export function limitWarning(usage: CompanyUsage, isDeveloper: boolean): 'full' | 'near' | undefined {
  const share = (used: number, max: number | null) => (max === null ? 0 : max === 0 ? 100 : (used / max) * 100);
  const highest = Math.max(
    share(usage.usedSeats, usage.maxSeats),
    isDeveloper ? share(usage.usedProjects, usage.maxProjects) : 0,
    isDeveloper && usage.purchasedAiMessages === 0 ? share(usage.aiMessagesUsedThisMonth, usage.monthlyAiMessages) : 0,
  );
  return highest >= 100 ? 'full' : highest >= NEAR_LIMIT ? 'near' : undefined;
}

export interface MyPlan {
  state: string;
  tone: 'success' | 'gold' | 'danger' | 'neutral';
  /** Price and dates of the plan. */
  facts: string[];
  warning?: { tone: 'gold' | 'danger'; text: string };
  lines: PlanUseLine[];
  action: string;
  mustPay: boolean;
}

/** Everything the "My subscription" card says, for the website and the app. */
export function describeMyPlan(
  { usage, subscription, isDeveloper, now }: { usage: CompanyUsage; subscription: TenantSubscription | null; isDeveloper: boolean; now: number },
  locale: Locale,
): MyPlan {
  const t = myPlanCopy[locale];
  const lines = planUseLines(usage, isDeveloper, locale);
  const paid = usage.state === CompanyPlanState.Paid ? subscription : null;
  const trialEnd = usage.state === CompanyPlanState.Trial ? usage.worksUntilUtc : null;
  const until = paid?.currentPeriodEndUtc ?? trialEnd;
  const days = until ? Math.max(1, Math.ceil((Date.parse(until) - now) / DAY)) : null;
  const startedAt = paid?.currentPeriodStartUtc ?? (trialEnd ? usage.trialStartedAtUtc : null);
  const started = startedAt ? [t.started(formatDay(startedAt, locale))] : [];
  const endsSoon = days !== null && days <= ENDS_SOON_DAYS;
  const mustPay = usage.state === CompanyPlanState.Grace || usage.state === CompanyPlanState.Stopped || endsSoon;
  const limit = limitWarning(usage, isDeveloper);

  const warning = ((): MyPlan['warning'] => {
    if (usage.state === CompanyPlanState.Stopped) return { tone: 'danger', text: t.stopped };
    if (usage.state === CompanyPlanState.Grace) return { tone: 'gold', text: t.worksUntil(formatDay(usage.worksUntilUtc ?? new Date(now).toISOString(), locale)) };
    if (endsSoon) return { tone: 'gold', text: trialEnd ? t.trialEndsSoon : t.endsSoon };
    return limit && { tone: limit === 'full' ? 'danger' : 'gold', text: t[limit] };
  })();

  return {
    state: t.states[usage.state],
    tone: ({ 1: 'success', 2: 'gold', 3: 'danger', 4: 'neutral', 5: 'success' } as const)[usage.state],
    facts: paid
      ? [t.price(formatCurrency(paid.lockedActualAmount, paid.currencyCode, locale)), ...started, t.renews(formatDay(paid.currentPeriodEndUtc, locale), days ?? 1)]
      : trialEnd
        ? [t.trial, ...started, t.ends(formatDay(trialEnd, locale), days ?? 1)]
        : usage.state === CompanyPlanState.Free
        ? [t.free]
        : [],
    warning,
    lines,
    action: trialEnd ? t.plans : mustPay ? t.pay : usage.state === CompanyPlanState.Free ? t.plans : t.details,
    mustPay,
  };
}
