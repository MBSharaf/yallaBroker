import type { Plan } from './plans';

interface PlanCopy {
  name: string;
  badge?: string;
  features: string[];
  cta: string;
}

const en = {
  pageTitle: 'YallaBroker · B2B real estate network for Egypt',
  navLabel: 'Main navigation',
  nav: { platform: 'Platform', developers: 'Developers', brokerages: 'Brokerages', pricing: 'Pricing' },
  signIn: 'Sign In',
  apply: 'Apply for Access',
  badge: 'Verified B2B Network · 0% Sales Commission',
  headline: { start: 'Direct Access Between ', accent: 'Developers & Brokerages.' },
  lead: 'Live AI-synced price sheets, an isolated AI agent for each developer, and timestamped CIL protection.',
  joinDeveloper: 'Join as Developer',
  joinBrokerage: 'Join as Brokerage',
  preview: {
    label: 'Illustration of the developer dashboard with sample figures',
    title: 'Developer Dashboard',
    projects: 'Active Projects',
    units: 'Available Units',
    cils: 'Verified CILs',
    chart: 'Weekly CIL Activity',
    agent: 'AI Agent: Active',
    question: 'Is the 3BR garden unit available?',
    answer: 'Yes, at EGP 8.95M with 10% down.',
  },
  pricing: {
    title: 'Transparent SaaS Pricing',
    offer: '25% Launch Offer · First 10 Companies',
    audienceLabel: 'Show prices for',
    developer: 'Developers',
    brokerage: 'Brokerages',
    currency: 'EGP',
    perMonth: '/mo',
    was: 'Regular price',
    loading: 'Loading regional plans…',
    retry: 'Try again',
    emptyTitle: 'No subscription plans available right now',
    emptyText: 'Apply directly and our onboarding team will configure a tailored plan for your region.',
    emptyCta: 'Apply for Access',
    regionPrices: (region: string, currency: string) => `Prices for ${region} · ${currency}`,
    fallbackPrices: (currency: string) => `International pricing · ${currency}`,
    plans: {
      starter: {
        name: 'Starter',
        features: ['2 projects', '10 seats', '5,000 AI messages a month', 'Smart AI Excel import'],
        cta: 'Choose Starter',
      },
      growth: {
        name: 'Growth',
        badge: 'Most Popular',
        features: [
          '6 projects',
          '30 seats',
          '15,000 AI messages a month',
          'Commissions and reports',
          'My VIP Partners list',
        ],
        cta: 'Choose Growth',
      },
      enterprise: {
        name: 'Enterprise',
        features: [
          'Unlimited projects and seats',
          '40,000 AI messages a month',
          'ERP / CRM sync by API',
          'Dedicated account manager',
        ],
        cta: 'Choose Enterprise',
      },
      free: {
        name: 'Free',
        features: ['5 seats', 'Live developer inventory', 'AI agent chat', 'CIL registration'],
        cta: 'Start Free',
      },
      pro: {
        name: 'Pro',
        features: ['20 seats', 'Everything in Free', 'Team deal tracking', 'Reports'],
        cta: 'Choose Pro',
      },
      business: {
        name: 'Business',
        features: ['60 seats', 'Everything in Pro', 'Custom permissions', 'Advanced reports'],
        cta: 'Choose Business',
      },
      vip: {
        name: 'VIP',
        badge: '48h Early Access',
        features: ['Everything in Business', 'New launches 48 hours early', 'Verified VIP badge'],
        cta: 'Choose VIP',
      },
    } as Record<Plan['id'], PlanCopy>,
  },
};

const ar: typeof en = {
  pageTitle: 'يلا بروكر · شبكة الشركات العقارية في مصر',
  navLabel: 'القائمة الرئيسية',
  nav: {
    platform: 'المنصة',
    developers: 'المطورون',
    brokerages: 'شركات التسويق',
    pricing: 'الأسعار',
  },
  signIn: 'تسجيل الدخول',
  apply: 'قدّم طلب انضمام',
  badge: 'شبكة شركات موثقة · 0% عمولة على المبيعات',
  headline: { start: 'تواصل مباشر بين ', accent: 'المطورين وشركات التسويق.' },
  lead: 'قوائم أسعار محدّثة لحظيًا بالذكاء الاصطناعي، ومساعد ذكي مستقل لكل مطور، وتوثيق زمني لكل عميل.',
  joinDeveloper: 'انضم كمطور',
  joinBrokerage: 'انضم كشركة تسويق',
  preview: {
    label: 'رسم توضيحي للوحة المطور بأرقام تجريبية',
    title: 'لوحة المطور',
    projects: 'مشروعات نشطة',
    units: 'وحدات متاحة',
    cils: 'عملاء موثقون',
    chart: 'نشاط CIL الأسبوعي',
    agent: 'المساعد الذكي: نشط',
    question: 'هل وحدة 3 غرف بحديقة متاحة؟',
    answer: 'نعم، بسعر 8.95 مليون جنيه ومقدم 10%.',
  },
  pricing: {
    title: 'أسعار اشتراك واضحة',
    offer: 'خصم الإطلاق 25% لأول 10 شركات',
    audienceLabel: 'اعرض أسعار',
    developer: 'المطورون',
    brokerage: 'شركات التسويق',
    currency: 'ج.م',
    perMonth: '/ شهريًا',
    was: 'السعر الأساسي',
    loading: 'جارٍ تحميل باقات منطقتك…',
    retry: 'إعادة المحاولة',
    emptyTitle: 'لا توجد باقات متاحة حاليًا',
    emptyText: 'قدّم طلب انضمام مباشرة وسيتواصل معك فريق التفعيل بباقة مناسبة لدولتك.',
    emptyCta: 'قدّم طلب انضمام',
    regionPrices: (region: string, currency: string) => `أسعار ${region} · ${currency}`,
    fallbackPrices: (currency: string) => `التسعير الدولي · ${currency}`,
    plans: {
      starter: {
        name: 'بداية',
        features: [
          'مشروعان',
          '10 موظفين',
          '5,000 رسالة ذكاء اصطناعي شهريًا',
          'استيراد Excel الذكي',
        ],
        cta: 'اختر باقة بداية',
      },
      growth: {
        name: 'نمو',
        badge: 'الأكثر طلبًا',
        features: [
          '6 مشروعات',
          '30 موظفًا',
          '15,000 رسالة ذكاء اصطناعي شهريًا',
          'العمولات والتقارير',
          'قائمة شركاء VIP الخاصة بك',
        ],
        cta: 'اختر باقة نمو',
      },
      enterprise: {
        name: 'كبار المطورين',
        features: [
          'مشروعات وموظفون بلا حدود',
          '40,000 رسالة ذكاء اصطناعي شهريًا',
          'ربط ERP / CRM عبر API',
          'مدير حساب خاص',
        ],
        cta: 'اختر كبار المطورين',
      },
      free: {
        name: 'مجانية',
        features: ['5 موظفين', 'مخزون المطورين المباشر', 'محادثة المساعد الذكي', 'تسجيل العملاء CIL'],
        cta: 'ابدأ مجانًا',
      },
      pro: {
        name: 'برو',
        features: ['20 موظفًا', 'كل مزايا المجانية', 'متابعة صفقات الفريق', 'التقارير'],
        cta: 'اختر باقة برو',
      },
      business: {
        name: 'بيزنس',
        features: ['60 موظفًا', 'كل مزايا برو', 'صلاحيات مخصصة', 'تقارير متقدمة'],
        cta: 'اختر باقة بيزنس',
      },
      vip: {
        name: 'VIP',
        badge: 'قبل السوق بـ48 ساعة',
        features: ['كل مزايا بيزنس', 'الإطلاقات الجديدة قبل 48 ساعة', 'شارة VIP موثقة'],
        cta: 'اختر باقة VIP',
      },
    },
  },
};

export const landingCopy = { en, ar };
export type LandingCopy = typeof en;
