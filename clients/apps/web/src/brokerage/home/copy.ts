const en = {
  early: (name: string) => `${name} is yours before the market`,
  earlyText: (left: string) => `${left} before other companies see these units`,
  newest: 'New on the market', units: 'Units', from: 'Starts at', offers: 'Offers', seeUnits: 'See the units', noNumber: 'Ask',
  news: 'New from developers you follow', noNews: 'Follow a developer and their news appears here.', findDevelopers: 'Find developers',
  noProjects: 'No projects on the market yet', noProjectsText: 'New projects appear here as soon as a developer publishes them.',
  needLabel: 'Waiting for you',
  updates: 'clients need an update', updatesText: 'The developer asked for more details', updatesAction: 'Complete them',
  viewings: 'viewings coming up', viewingsText: 'Deals in the viewing stage', viewingsAction: 'See them',
  saved: 'saved items', savedText: 'Check the latest price and status', savedAction: 'Open them',
  commissions: 'Company commissions', commissionsText: 'last 6 months, from every developer', allCommissions: 'All commissions',
  journey: 'How far did your clients get?', steps: { registered: 'Registered', accepted: 'Accepted', deals: 'Deals', sold: 'Sold' },
  rate: (count: number) => `${count} of every 10 clients buys.`, noClients: 'Register your first client from any unit page.', register: 'Go to the market',
  team: 'Your team', wholeTeam: 'Whole team', broker: 'Broker', saves: 'Saved', follows: 'Follows', actions: 'Actions this week',
  recent: 'Your latest activity', noRecent: 'What you do appears here.',
};

const ar: typeof en = {
  early: (name) => `${name} ليك قبل السوق`,
  earlyText: (left) => `${left} قبل ما باقي الشركات تشوف الوحدات دي`,
  newest: 'جديد في السوق', units: 'وحدات', from: 'تبدأ من', offers: 'عروض', seeUnits: 'شوف الوحدات', noNumber: 'اسأل',
  news: 'جديد عند اللي بتتابعهم', noNews: 'تابع مطور، وأخباره هتظهر هنا.', findDevelopers: 'دور على مطورين',
  noProjects: 'مفيش مشروعات في السوق لسه', noProjectsText: 'أول ما مطور ينشر مشروع هيظهر هنا.',
  needLabel: 'مستنيك',
  updates: 'المطور طلب تحديث', updatesText: 'بيانات عميل ناقصة', updatesAction: 'كمّل البيانات',
  viewings: 'معاينات جاية', viewingsText: 'صفقات في مرحلة المعاينة', viewingsAction: 'شوفهم',
  saved: 'حاجات محفوظة', savedText: 'راجع آخر سعر وحالة', savedAction: 'راجعها',
  commissions: 'عمولات الشركة', commissionsText: 'آخر 6 شهور، عند كل المطورين', allCommissions: 'كل العمولات',
  journey: 'عملاؤك وصلوا لفين؟', steps: { registered: 'اتسجلوا', accepted: 'اتقبلوا', deals: 'صفقات', sold: 'اتباعوا' },
  rate: (count) => `${count} من كل 10 عملاء بيشتري.`, noClients: 'سجل أول عميل من صفحة أي وحدة.', register: 'روح للسوق',
  team: 'فريقك', wholeTeam: 'الفريق كله', broker: 'البروكر', saves: 'محفوظات', follows: 'بيتابع', actions: 'شغل الأسبوع',
  recent: 'آخر شغلك', noRecent: 'اللي هتعمله هيظهر هنا.',
};

export const brokerHomeCopy = { en, ar };
