import {
  BillingAudienceType,
  PaymentTransactionStatus,
  SubscriptionStatus,
  type BillingRegionCode,
  type BillingRegionalCatalog,
  type PaymentTransaction,
  type RegionalPlanItem,
  type TenantSubscription,
} from '@yallabroker/core';
import type { SampleState } from './data';
import { sampleDiscountCodes } from './adminControl';
import { json, problem } from './respond';

interface SeedPlan {
  planCode: string;
  audienceType: (typeof BillingAudienceType)[keyof typeof BillingAudienceType];
  nameEn: string;
  nameAr: string;
  descriptionEn: string;
  descriptionAr: string;
  seats: number | null;
  seatsEgypt: number | null;
  startsAt: boolean;
  isHighlighted: boolean;
  grantsPlatformVip: boolean;
  features: string[];
  prices: Record<BillingRegionCode, { orig: number | null; actual: number; badge: string | null }>;
}

const REGION_CURRENCY: Record<BillingRegionCode, { code: string; symbol: string }> = {
  EG: { code: 'EGP', symbol: 'EGP' },
  SA: { code: 'SAR', symbol: 'SAR' },
  AE: { code: 'AED', symbol: 'AED' },
  INTL: { code: 'USD', symbol: '$' },
};

const MASTER_CATALOG: SeedPlan[] = [
  {
    planCode: 'DEV_STARTER',
    audienceType: BillingAudienceType.Developer,
    nameEn: 'Starter',
    nameAr: 'بداية',
    descriptionEn: 'Up to 2 projects, 10 staff seats, AI Agent (5,000 msgs/mo), Smart AI Excel import.',
    descriptionAr: 'حتى مشروعين، 10 موظفين، مساعد ذكي بحد 5,000 رسالة شهرياً، واستيراد Excel الذكي.',
    seats: 10,
    seatsEgypt: 10,
    startsAt: false,
    isHighlighted: false,
    grantsPlatformVip: false,
    features: ['Up to 2 Projects', '10 Staff Seats', '5,000 AI Messages / mo', 'Smart AI Excel Import', '0% Sales Commission'],
    prices: {
      EG: { orig: 15_200, actual: 11_400, badge: '-25%' },
      SA: { orig: 3_350, actual: 2_500, badge: '-25%' },
      AE: { orig: 3_850, actual: 2_900, badge: '-25%' },
      INTL: { orig: 920, actual: 690, badge: '-25%' },
    },
  },
  {
    planCode: 'DEV_GROWTH',
    audienceType: BillingAudienceType.Developer,
    nameEn: 'Growth',
    nameAr: 'نمو',
    descriptionEn: 'Up to 6 projects, 30 staff seats, AI Agent (15,000 msgs/mo), Commissions & Private VIP Partners.',
    descriptionAr: 'حتى 6 مشاريع، 30 موظفاً، مساعد ذكي بحد 15,000 رسالة شهرياً، نظام العمولات وشركاء VIP الخاصين.',
    seats: 30,
    seatsEgypt: 30,
    startsAt: false,
    isHighlighted: true,
    grantsPlatformVip: false,
    features: ['Up to 6 Projects', '30 Staff Seats', '15,000 AI Messages / mo', 'Commissions Engine (0% Cut)', 'My VIP Partners Controls'],
    prices: {
      EG: { orig: 29_300, actual: 22_000, badge: '-25%' },
      SA: { orig: 6_550, actual: 4_900, badge: '-25%' },
      AE: { orig: 7_350, actual: 5_500, badge: '-25%' },
      INTL: { orig: 1_800, actual: 1_350, badge: '-25%' },
    },
  },
  {
    planCode: 'DEV_ENTERPRISE',
    audienceType: BillingAudienceType.Developer,
    nameEn: 'Enterprise',
    nameAr: 'كبار المطورين',
    descriptionEn: 'Unlimited projects & seats, 40,000 AI msgs/mo, ERP/CRM API integration & dedicated account manager.',
    descriptionAr: 'مشاريع وموظفون بلا حدود، 40,000 رسالة AI شهرياً، ربط ERP/CRM ومدير حساب خاص.',
    seats: null,
    seatsEgypt: null,
    startsAt: true,
    isHighlighted: false,
    grantsPlatformVip: false,
    features: ['Unlimited Projects & Seats', '40,000 AI Messages / mo', 'ERP / CRM API Integration', 'Dedicated Account Manager', '0% Sales Commission'],
    prices: {
      EG: { orig: 64_000, actual: 48_000, badge: '-25%' },
      SA: { orig: 13_300, actual: 10_000, badge: '-25%' },
      AE: { orig: 14_700, actual: 11_000, badge: '-25%' },
      INTL: { orig: 3_600, actual: 2_700, badge: '-25%' },
    },
  },
  {
    planCode: 'BRK_FREE',
    audienceType: BillingAudienceType.Brokerage,
    nameEn: 'Free',
    nameAr: 'مجانية',
    descriptionEn: 'Live marketplace access, developer AI chat, and certified CIL lead registration.',
    descriptionAr: 'تصفح المطورين والأسعار الحية، الشات مع المساعد الذكي، وتسجيل العملاء بإيصال CIL موثق.',
    seats: 3,
    seatsEgypt: 5,
    startsAt: false,
    isHighlighted: false,
    grantsPlatformVip: false,
    features: ['Live Developer Inventory', 'Developer AI Assistant Chat', 'Certified CIL Registration', '0% Sales Commission'],
    prices: {
      EG: { orig: null, actual: 0, badge: null },
      SA: { orig: null, actual: 0, badge: null },
      AE: { orig: null, actual: 0, badge: null },
      INTL: { orig: null, actual: 0, badge: null },
    },
  },
  {
    planCode: 'BRK_PRO',
    audienceType: BillingAudienceType.Brokerage,
    nameEn: 'Pro',
    nameAr: 'برو',
    descriptionEn: '15 broker seats, team pipeline tracking, and live sales performance reports.',
    descriptionAr: '15 مقعد بروكر، متابعة خط أعمال الفريق، وتقارير المبيعات الحية.',
    seats: 15,
    seatsEgypt: 15,
    startsAt: false,
    isHighlighted: false,
    grantsPlatformVip: false,
    features: ['15 Broker Seats', 'Team Pipeline Supervision', 'Live Reports & Exports', '0% Sales Commission'],
    prices: {
      EG: { orig: 4_550, actual: 3_400, badge: '-25%' },
      SA: { orig: 650, actual: 490, badge: '-25%' },
      AE: { orig: 790, actual: 590, badge: '-25%' },
      INTL: { orig: 199, actual: 149, badge: '-25%' },
    },
  },
  {
    planCode: 'BRK_BUSINESS',
    audienceType: BillingAudienceType.Brokerage,
    nameEn: 'Business',
    nameAr: 'بيزنس',
    descriptionEn: '40 broker seats, custom RBAC Permission Builder, and advanced team analytics.',
    descriptionAr: '40 مقعد بروكر، باني الصلاحيات المخصص بالكامل، وتحليلات فريق متقدمة.',
    seats: 40,
    seatsEgypt: 40,
    startsAt: false,
    isHighlighted: false,
    grantsPlatformVip: false,
    features: ['40 Broker Seats', 'Custom Permission Builder', 'DataScope Team Controls', 'Advanced Analytics & CSV'],
    prices: {
      EG: { orig: 9_850, actual: 7_400, badge: '-25%' },
      SA: { orig: 1_670, actual: 1_250, badge: '-25%' },
      AE: { orig: 1_850, actual: 1_390, badge: '-25%' },
      INTL: { orig: 465, actual: 349, badge: '-25%' },
    },
  },
  {
    planCode: 'BRK_VIP',
    audienceType: BillingAudienceType.Brokerage,
    nameEn: 'VIP',
    nameAr: 'VIP',
    descriptionEn: '40 seats + 48-hour Platform إطلاق مبكر before market release + Verified VIP Badge.',
    descriptionAr: '40 مقعداً + الإطلاق المبكر قبل السوق بـ 48 ساعة + شارة شركة VIP معتمدة.',
    seats: 40,
    seatsEgypt: 40,
    startsAt: false,
    isHighlighted: true,
    grantsPlatformVip: true,
    features: ['40 Broker Seats', '48h Platform إطلاق مبكر', 'Verified VIP Company Badge', 'Priority Early Launch Push'],
    prices: {
      EG: { orig: 15_200, actual: 11_400, badge: '-25%' },
      SA: { orig: 2_650, actual: 1_990, badge: '-25%' },
      AE: { orig: 2_950, actual: 2_200, badge: '-25%' },
      INTL: { orig: 732, actual: 549, badge: '-25%' },
    },
  },
  {
    planCode: 'ADDON_SEAT_BRK',
    audienceType: BillingAudienceType.AddOn,
    nameEn: 'Extra Brokerage Seat',
    nameAr: 'مقعد إضافي لشركة التسويق',
    descriptionEn: 'Add 1 extra monthly broker seat to your brokerage team.',
    descriptionAr: 'إضافة مقعد موظف/بروكر إضافي شهرياً لفريق شركة التسويق.',
    seats: 1,
    seatsEgypt: 1,
    startsAt: false,
    isHighlighted: false,
    grantsPlatformVip: false,
    features: ['Monthly Seat Add-On', 'Instant Activation'],
    prices: {
      EG: { orig: null, actual: 100, badge: null },
      SA: { orig: null, actual: 25, badge: null },
      AE: { orig: null, actual: 30, badge: null },
      INTL: { orig: null, actual: 15, badge: null },
    },
  },
  {
    planCode: 'ADDON_SEAT_DEV',
    audienceType: BillingAudienceType.AddOn,
    nameEn: 'Extra Developer Seat',
    nameAr: 'مقعد إضافي للمطور العقاري',
    descriptionEn: 'Add 1 extra monthly employee seat to your developer workspace.',
    descriptionAr: 'إضافة مقعد موظف إضافي شهرياً لفريق شركة التطوير.',
    seats: 1,
    seatsEgypt: 1,
    startsAt: false,
    isHighlighted: false,
    grantsPlatformVip: false,
    features: ['Monthly Seat Add-On', 'Instant Activation'],
    prices: {
      EG: { orig: null, actual: 150, badge: null },
      SA: { orig: null, actual: 40, badge: null },
      AE: { orig: null, actual: 45, badge: null },
      INTL: { orig: null, actual: 25, badge: null },
    },
  },
  {
    planCode: 'ADDON_AI_5K',
    audienceType: BillingAudienceType.AddOn,
    nameEn: 'AI Agent Top-Up (5,000 msgs)',
    nameAr: 'شحن 5,000 رسالة مساعد ذكي',
    descriptionEn: 'One-time top-up of 5,000 isolated AI Agent messages.',
    descriptionAr: 'شحن إضافي لـ 5,000 رسالة للمساعد الذكي المعزول لشركتك.',
    seats: null,
    seatsEgypt: null,
    startsAt: false,
    isHighlighted: false,
    grantsPlatformVip: false,
    features: ['5,000 AI Messages', 'Zero Expiry'],
    prices: {
      EG: { orig: null, actual: 2_000, badge: null },
      SA: { orig: null, actual: 350, badge: null },
      AE: { orig: null, actual: 390, badge: null },
      INTL: { orig: null, actual: 99, badge: null },
    },
  },
  {
    planCode: 'BOOST_QUICK',
    audienceType: BillingAudienceType.LaunchBoost,
    nameEn: 'Launch Boost — Quick Push',
    nameAr: 'إشعار إطلاق سريع (يوم واحد)',
    descriptionEn: '1 targeted Launch Boost Push to verified brokerages (capped at 1 push/day platform-wide).',
    descriptionAr: 'إشعار إطلاق فوري لشركات التسويق المعتمدة (بحد أقصى إشعار واحد يومياً على المنصة).',
    seats: null,
    seatsEgypt: null,
    startsAt: false,
    isHighlighted: false,
    grantsPlatformVip: false,
    features: ['1 Launch Boost Push', 'Deep Link to Project', 'Impressions & Clicks Report'],
    prices: {
      EG: { orig: null, actual: 7_500, badge: null },
      SA: { orig: null, actual: 2_500, badge: null },
      AE: { orig: null, actual: 3_000, badge: null },
      INTL: { orig: null, actual: 750, badge: null },
    },
  },
  {
    planCode: 'BOOST_WEEKLY',
    audienceType: BillingAudienceType.LaunchBoost,
    nameEn: 'Launch Boost — Weekly Featured + Push',
    nameAr: 'باقة أسبوعية (تثبيت + إشعار)',
    descriptionEn: '7-day Marketplace Featured Slot + 1 Launch Boost Push notification.',
    descriptionAr: 'تثبيت المشروع في أول الصفحة الرئيسية أسبوعاً كاملاً + إشعار إطلاق فوري.',
    seats: null,
    seatsEgypt: null,
    startsAt: false,
    isHighlighted: true,
    grantsPlatformVip: false,
    features: ['7-Day Featured Slot', '1 Launch Boost Push', 'Live CTR & CSV Report'],
    prices: {
      EG: { orig: null, actual: 20_000, badge: null },
      SA: { orig: null, actual: 6_000, badge: null },
      AE: { orig: null, actual: 7_000, badge: null },
      INTL: { orig: null, actual: 1_750, badge: null },
    },
  },
  {
    planCode: 'BOOST_FULL',
    audienceType: BillingAudienceType.LaunchBoost,
    nameEn: 'Launch Boost — Full 2-Week Campaign',
    nameAr: 'حملة إطلاق كاملة (أسبوعان)',
    descriptionEn: '14-day Marketplace Featured Slot + Community Pin + 2 Launch Boost Pushes.',
    descriptionAr: 'تثبيت أسبوعين في الصفحة الرئيسية + تثبيت في المجتمع + إشعاران للإطلاق.',
    seats: null,
    seatsEgypt: null,
    startsAt: false,
    isHighlighted: false,
    grantsPlatformVip: false,
    features: ['14-Day Featured Slot', 'Pinned Community Post', '2 Launch Boost Pushes', 'Full CSV Analytics'],
    prices: {
      EG: { orig: null, actual: 40_000, badge: null },
      SA: { orig: null, actual: 12_000, badge: null },
      AE: { orig: null, actual: 14_000, badge: null },
      INTL: { orig: null, actual: 3_500, badge: null },
    },
  },
];

const paid = (id: string, planCode: string, amount: number, daysAgo: number): PaymentTransaction => {
  const at = new Date(Date.now() - daysAgo * 86_400_000).toISOString();
  return {
    id, planCode, quantity: 1, regionCode: 'EG', currencyCode: 'EGP', expectedAmountCents: amount * 100, paidAmountCents: amount * 100, status: PaymentTransactionStatus.Succeeded,
    paymobIntentionId: id, paymobTransactionId: `98810${id.slice(-2)}`, failureReason: null, createdAtUtc: at, completedAtUtc: at,
  };
};

/** Every company sees its own payments only. */
const sampleTransactions: Record<'developer' | 'brokerage', PaymentTransaction[]> = {
  developer: [paid('tx-0014', 'DEV_GROWTH', 22_000, 1), paid('tx-0011', 'BOOST_WEEKLY', 20_000, 9), paid('tx-0008', 'DEV_GROWTH', 22_000, 31)],
  brokerage: [paid('tx-0013', 'BRK_VIP', 11_400, 1), paid('tx-0007', 'BRK_VIP', 11_400, 31)],
};
const sampleSubscriptions: Record<'developer' | 'brokerage', TenantSubscription> = buildInitialSubscriptions();

function buildInitialSubscriptions(): Record<'developer' | 'brokerage', TenantSubscription> {
  const now = new Date();
  const nextMonth = new Date(now.getTime() + 30 * 86_400_000).toISOString();
  return {
    developer: {
      id: 'sub-dev-01',
      planCode: 'DEV_GROWTH',
      regionCode: 'EG',
      currencyCode: 'EGP',
      lockedActualAmount: 22_000,
      status: SubscriptionStatus.Active,
      currentPeriodStartUtc: now.toISOString(),
      currentPeriodEndUtc: nextMonth,
      autoRenew: false,
      extraSeatsPurchased: 5,
      extraAiMessagesBalance: 5_000,
      grantsPlatformVip: false,
    },
    brokerage: {
      id: 'sub-brk-01',
      planCode: 'BRK_VIP',
      regionCode: 'EG',
      currencyCode: 'EGP',
      lockedActualAmount: 11_400,
      status: SubscriptionStatus.Active,
      currentPeriodStartUtc: now.toISOString(),
      currentPeriodEndUtc: nextMonth,
      autoRenew: false,
      extraSeatsPurchased: 0,
      extraAiMessagesBalance: 0,
      grantsPlatformVip: true,
    },
  };
}

function normalizeRegion(raw?: string | null): BillingRegionCode {
  const up = (raw ?? '').trim().toUpperCase();
  if (up === 'EG' || up === 'SA' || up === 'AE' || up === 'INTL') return up;
  return 'EG';
}

function buildCatalog(region: BillingRegionCode, isGeoLocked: boolean, source: string): BillingRegionalCatalog {
  const cur = REGION_CURRENCY[region];
  const mapItem = (p: SeedPlan): RegionalPlanItem => {
    const rp = p.prices[region];
    return {
      planCode: p.planCode,
      audienceType: p.audienceType,
      nameEn: p.nameEn,
      nameAr: p.nameAr,
      descriptionEn: p.descriptionEn,
      descriptionAr: p.descriptionAr,
      includedSeats: region === 'EG' && p.seatsEgypt !== null ? p.seatsEgypt : p.seats,
      startsAt: p.startsAt,
      isHighlighted: p.isHighlighted,
      grantsPlatformVip: p.grantsPlatformVip,
      features: p.features,
      regionCode: region,
      currencyCode: cur.code,
      displayOriginalAmount: rp.orig,
      actualAmount: rp.actual,
      marketingDiscountBadge: rp.badge,
    };
  };

  return {
    resolvedRegion: region,
    currencyCode: cur.code,
    currencySymbol: cur.symbol,
    isGeoLocked,
    resolutionSource: source,
    developerPlans: MASTER_CATALOG.filter((p) => p.audienceType === BillingAudienceType.Developer).map(mapItem),
    brokeragePlans: MASTER_CATALOG.filter((p) => p.audienceType === BillingAudienceType.Brokerage).map(mapItem),
    addOns: MASTER_CATALOG.filter((p) => p.audienceType === BillingAudienceType.AddOn).map(mapItem),
    launchBoosts: MASTER_CATALOG.filter((p) => p.audienceType === BillingAudienceType.LaunchBoost).map(mapItem),
  };
}

export const planOf = (planCode: string) => MASTER_CATALOG.find((plan) => plan.planCode === planCode);
export const subscriptionOf = (persona: 'developer' | 'brokerage') => sampleSubscriptions[persona];

export function changeSamplePrice(planCode: string, region: string, actual: number, orig: number | null) {
  const price = planOf(planCode)?.prices[region as BillingRegionCode];
  if (price) Object.assign(price, { actual, orig, badge: orig ? `-${Math.round((1 - actual / orig) * 100)}%` : null });
}

export function handleSampleBilling(
  method: string,
  path: string,
  urlObj: URL,
  state: SampleState,
  body: Record<string, unknown>,
): Response | null {
  const own = state.persona === 'admin' ? [] : sampleTransactions[state.persona];
  if (method === 'GET' && path === '/billing/pricing') {
    const preview = urlObj.searchParams.get('previewRegion');
    const region = preview ? normalizeRegion(preview) : 'EG';
    const isLocked = !preview && state.persona !== 'admin';
    return json(buildCatalog(region, isLocked, preview ? 'PreviewRegion' : 'KycCompanyCountry'));
  }

  if (method === 'GET' && path === '/billing/subscription') {
    if (state.persona === 'admin') return json(null);
    return json(sampleSubscriptions[state.persona]);
  }

  if (method === 'GET' && path === '/billing/transactions') {
    return json({ items: own, totalCount: own.length, page: 1, pageSize: 20, hasNextPage: false });
  }

  if (path === '/billing/discount-codes/check') {
    const found = sampleDiscountCodes.find(({ code, isOpen }) => isOpen && code === String(body.code).trim().toUpperCase());
    return found ? json({ code: found.code, percentOff: found.percentOff, planCode: found.planCode }) : problem(409, 'DISCOUNT_CODE_NOT_USABLE');
  }

  const txMatch = /^\/billing\/transactions\/([^/]+)$/.exec(path);
  if (method === 'GET' && txMatch) {
    const found = own.find((t) => t.id === txMatch[1]);
    return found ? json(found) : problem(404, 'PAYMENT_TRANSACTION_NOT_FOUND');
  }

  if (method === 'POST' && path === '/billing/paymob/checkout') {
    if (state.persona === 'admin') {
      return problem(403, 'BILLING_COMPANY_REQUIRED');
    }
    const planCode = String(body.planCode ?? '').trim().toUpperCase();
    const quantity = Math.max(1, Number(body.quantity ?? 1) || 1);
    const plan = MASTER_CATALOG.find((p) => p.planCode === planCode);
    if (!plan) return problem(404, 'BILLING_PLAN_NOT_FOUND');
    if (plan.audienceType === BillingAudienceType.LaunchBoost && !body.targetProjectId) {
      return problem(400, 'BOOST_PROJECT_REQUIRED');
    }
    const region: BillingRegionCode = 'EG';
    const rp = plan.prices[region];
    if (rp.actual <= 0) return problem(400, 'FREE_PLAN_NO_CHECKOUT');
    const discount = body.discountCode ? sampleDiscountCodes.find(({ code, isOpen }) => isOpen && code === String(body.discountCode).toUpperCase()) : undefined;
    const amountCents = Math.round(rp.actual * quantity * (100 - (discount?.percentOff ?? 0)));
    const id = `tx-${Date.now().toString(36)}`;
    const now = new Date().toISOString();
    const tx: PaymentTransaction = {
      id,
      planCode: plan.planCode,
      quantity,
      regionCode: region,
      currencyCode: REGION_CURRENCY[region].code,
      expectedAmountCents: amountCents,
      paidAmountCents: null,
      status: PaymentTransactionStatus.Pending,
      paymobIntentionId: `pi_${id}`,
      paymobTransactionId: null,
      failureReason: null,
      createdAtUtc: now,
      completedAtUtc: null,
    };
    own.unshift(tx);
    const base = typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : '';
    const checkoutUrl = `${base}#/billing/success?tx=${encodeURIComponent(id)}&sandbox=1`;
    return json(
      {
        transactionId: id,
        planCode: tx.planCode,
        regionCode: tx.regionCode,
        currencyCode: tx.currencyCode,
        amountCents,
        paymobIntentionId: tx.paymobIntentionId,
        checkoutUrl,
        isSandbox: true,
      },
      201,
    );
  }

  const sandboxMatch = /^\/billing\/paymob\/sandbox-complete\/([^/]+)$/.exec(path);
  if (method === 'POST' && sandboxMatch) {
    const tx = own.find((t) => t.id === sandboxMatch[1]);
    if (!tx) return problem(404, 'PAYMENT_TRANSACTION_NOT_FOUND');
    if (tx.status === PaymentTransactionStatus.Succeeded) {
      return json({ processed: false, duplicateIgnored: true, transactionId: tx.id, status: 'Succeeded' });
    }
    tx.status = PaymentTransactionStatus.Succeeded;
    tx.paidAmountCents = tx.expectedAmountCents;
    tx.paymobTransactionId = `99${Date.now().toString().slice(-6)}`;
    tx.completedAtUtc = new Date().toISOString();

    if (state.persona !== 'admin') {
      const plan = MASTER_CATALOG.find((p) => p.planCode === tx.planCode);
      const sub = sampleSubscriptions[state.persona];
      if (plan && (plan.audienceType === BillingAudienceType.Developer || plan.audienceType === BillingAudienceType.Brokerage)) {
        sub.planCode = plan.planCode;
        sub.lockedActualAmount = tx.expectedAmountCents / 100;
        sub.status = SubscriptionStatus.Active;
        sub.grantsPlatformVip = plan.grantsPlatformVip;
      } else if (plan && plan.audienceType === BillingAudienceType.AddOn) {
        if (plan.planCode === 'ADDON_AI_5K') sub.extraAiMessagesBalance += tx.quantity * 5_000;
        else sub.extraSeatsPurchased += tx.quantity;
      }
    }
    return json({ processed: true, duplicateIgnored: false, transactionId: tx.id, status: 'Succeeded' });
  }

  return null;
}
