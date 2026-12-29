import type { BillingRegionCode } from '@yallabroker/core';

interface PlanText {
  who: string;
  features: string[];
  /** Limits that the price list does not carry. */
  projects?: string;
  messages?: string;
}

type ExtraText = { name: string; note: string };

const ar = {
  title: 'أسعار [واضحة]',
  lead: 'اشتراك شهري ثابت، و0% عمولة على البيع. وتجديد الاشتراك بإيدك انت.',
  plansTitle: 'الباقات',
  trial: 'عرض للمطورين: أول شهر مجاني بكل المميزات، من غير دفع.',
  offer: {
    off: 'خصم',
    title: 'عرض الإطلاق على كل الباقات',
    text: 'لأول 10 مطورين وأول 10 شركات تسويق. الخصم محسوب في السعر، ومش محتاج كود.',
    period: 'لفترة الإطلاق',
  },
  audience: 'أسعار مين؟',
  developer: 'للمطورين',
  brokerage: 'لشركات التسويق',
  country: 'البلد',
  regions: { EG: 'مصر', SA: 'السعودية', AE: 'الإمارات', INTL: 'دولي' } satisfies Record<BillingRegionCode, string>,
  regionFixed: (region: string) => `الأسعار بتظهر حسب البلد اللي انت فيها دلوقتي: ${region}.`,
  currencies: { EGP: 'جنيه', SAR: 'ريال', AED: 'درهم', USD: 'دولار' } as Record<string, string>,
  best: 'الأنسب للنمو',
  discount: (size: string) => `خصم ${size}`,
  free: 'من غير دفع',
  noCard: 'مش محتاج كارت',
  from: 'تبدأ من',
  was: 'السعر الأساسي',
  perMonth: 'في الشهر',
  save: (amount: string) => `بتوفر ${amount} كل شهر`,
  choose: (plan: string) => `اختار ${plan}`,
  start: 'ابدأ مجانًا',
  units: { projects: 'مشروع', staff: 'موظف', messages: 'رسالة مساعد' },
  noLimit: 'بلا حد',
  noCommission: '0% عمولة على البيع',
  loading: 'بنجيب الأسعار…',
  retry: 'جرّب تاني',
  empty: 'مفيش باقات متاحة دلوقتي. اطلب مكالمة وهنظبطلك باقة مناسبة.',
  call: 'اطلب مكالمة',
  extrasTitle: 'زوّد وقت ما تحتاج',
  adsTitle: 'أعلن عن مشروعك للبروكرز',
  questions: 'عن الدفع والأسعار',
  plans: {
    DEV_STARTER: { who: 'مشروع أو اتنين، وفريق صغير', projects: '2', messages: '5,000', features: ['تحديث الأسعار من Excel', 'مساعد بيرد على البروكرز'] },
    DEV_GROWTH: { who: 'كذا مشروع شغالين مع بعض', projects: '6', messages: '15,000', features: ['نظام العمولات', 'شركاء VIP بتوعك', 'تقارير كاملة'] },
    DEV_ENTERPRISE: { who: 'مشروعات كتير وفريق كبير', projects: 'بلا حد', messages: '40,000', features: ['موظفين بلا حد', 'مدير حساب مخصوص'] },
    BRK_FREE: { who: 'جرّب واشتغل من غير ما تدفع', features: ['كل الأسعار والوحدات', 'محادثة المساعد', 'تسجيل العملاء بإيصال'] },
    BRK_PRO: { who: 'فريق مبيعات بيتابع صفقاته', features: ['كل اللي في المجانية', 'متابعة صفقات الفريق', 'تقارير المبيعات'] },
    BRK_BUSINESS: { who: 'شركة ليها أقسام وصلاحيات', features: ['كل اللي في برو', 'صلاحيات على مقاسك', 'تقارير متقدمة'] },
    BRK_VIP: { who: 'شوف الجديد قبل السوق', features: ['المشروعات الجديدة بدري 48 ساعة', 'شارة VIP جنب اسمك', 'أول ناس يوصلهم إشعار الإطلاق'] },
  } as Record<string, PlanText>,
  extras: {
    ADDON_SEAT_BRK: { name: 'موظف زيادة لشركة تسويق', note: 'في الشهر' },
    ADDON_SEAT_DEV: { name: 'موظف زيادة لمطور', note: 'في الشهر' },
    ADDON_AI_5K: { name: '5,000 رسالة للمساعد', note: 'مابتنتهيش' },
    BOOST_QUICK: { name: 'إشعار سريع', note: 'إشعار واحد' },
    BOOST_WEEKLY: { name: 'أسبوع في أول السوق', note: '+ إشعار' },
    BOOST_FULL: { name: 'حملة إطلاق كاملة', note: 'أسبوعين + إشعارين' },
  } as Record<string, ExtraText>,
};

const en: typeof ar = {
  title: 'Clear [prices]',
  lead: 'A fixed monthly subscription and 0% commission on sales. You renew it yourself.',
  plansTitle: 'Plans',
  trial: 'For developers: your first month is free, with every feature and no payment.',
  offer: {
    off: 'off',
    title: 'Launch offer on every plan',
    text: 'For the first 10 developers and the first 10 brokerages. It is already in the price, no code needed.',
    period: 'Launch period',
  },
  audience: 'Prices for',
  developer: 'Developers',
  brokerage: 'Brokerages',
  country: 'Country',
  regions: { EG: 'Egypt', SA: 'Saudi', AE: 'UAE', INTL: 'Other' },
  regionFixed: (region) => `Prices follow the country you are in now: ${region}.`,
  currencies: { EGP: 'EGP', SAR: 'SAR', AED: 'AED', USD: 'USD' },
  best: 'Best for growth',
  discount: (size) => `${size} off`,
  free: 'No payment',
  noCard: 'No card needed',
  from: 'From',
  was: 'Regular price',
  perMonth: 'a month',
  save: (amount) => `You save ${amount} a month`,
  choose: (plan) => `Choose ${plan}`,
  start: 'Start free',
  units: { projects: 'projects', staff: 'staff', messages: 'messages' },
  noLimit: 'No limit',
  noCommission: '0% commission on sales',
  loading: 'Loading the prices…',
  retry: 'Try again',
  empty: 'No plans are available right now. Request a call and we will set one up for you.',
  call: 'Request a call',
  extrasTitle: 'Add when you need it',
  adsTitle: 'Advertise your project to brokers',
  questions: 'About payment and prices',
  plans: {
    DEV_STARTER: { who: 'One or two projects and a small team', projects: '2', messages: '5,000', features: ['Price updates from Excel', 'An assistant that answers brokers'] },
    DEV_GROWTH: { who: 'Several projects running together', projects: '6', messages: '15,000', features: ['Commission tracking', 'Your own VIP partners', 'Full reports'] },
    DEV_ENTERPRISE: { who: 'Many projects and a large team', projects: 'No limit', messages: '40,000', features: ['Unlimited employees', 'Your own account manager'] },
    BRK_FREE: { who: 'Try it and work without paying', features: ['All prices and units', 'Chat with the assistant', 'Client receipts'] },
    BRK_PRO: { who: 'A sales team that follows its deals', features: ['Everything in Free', 'Team deal tracking', 'Sales reports'] },
    BRK_BUSINESS: { who: 'A company with departments and roles', features: ['Everything in Pro', 'Custom permissions', 'Advanced reports'] },
    BRK_VIP: { who: 'See launches before the market', features: ['New launches 48 hours early', 'A VIP badge by your name', 'First to get launch alerts'] },
  },
  extras: {
    ADDON_SEAT_BRK: { name: 'Extra brokerage staff', note: 'a month' },
    ADDON_SEAT_DEV: { name: 'Extra developer staff', note: 'a month' },
    ADDON_AI_5K: { name: '5,000 assistant messages', note: 'no expiry' },
    BOOST_QUICK: { name: 'Quick alert', note: 'one alert' },
    BOOST_WEEKLY: { name: 'A week at the top of the market', note: '+ one alert' },
    BOOST_FULL: { name: 'Full launch campaign', note: 'two weeks + two alerts' },
  },
};

export const pricesCopy = { ar, en };
export type PricesCopy = typeof ar;
