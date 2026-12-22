const en = {
  developers: 'Developers', brokerages: 'Brokerages', brokers: 'Active brokers', subscriptions: 'Active subscriptions',
  needLabel: 'Waiting for you', review: 'companies wait for review', reviewText: 'A company cannot work before you decide', reviewAction: 'Review them',
  tickets: 'support tickets are open', ticketsText: 'The longest wait is on top', ticketsAction: 'Answer them', ads: 'adverts are running', adsText: (count: number) => `${count} have not started yet`, adsAction: 'See them',
  income: 'Platform income in Egypt', incomeText: 'Subscriptions and adverts, last 6 months', results: 'What does the platform do?', steps: { chats: 'Chats', clients: 'Clients', deals: 'Deals', sold: 'Sales' },
  where: 'Where do subscribers come from?', noSubscribers: 'Regions appear here with the first subscription.', regions: { EG: 'Egypt', SA: 'Saudi Arabia', AE: 'United Arab Emirates', INTL: 'Other countries' } as Record<string, string>,
  market: 'On the market', projects: 'Projects', units: 'Units', available: 'Available', posts: 'Posts', employees: 'Company employees', week: 'Activity in the last 7 days', undelivered: (count: number) => `${count} messages were not delivered. Check the system page.`,
  neutral: 'The platform team sees numbers only. Prices, clients and commissions belong to the companies, and nobody here can change them.', queue: 'Newest applications',
  endingSoon: 'End this week', expired: 'Ended', failed: 'Failed payments in 30 days', company: 'Company', plan: 'Plan', pays: 'Pays a month', until: 'Until', status: 'Status', subStatuses: { 1: 'Active', 2: 'Payment is late', 3: 'Cancelled', 4: 'Ended' } as Record<number, string>, all: 'All', noSubs: 'No subscriptions here yet.', subNote: 'When a plan ends, the company goes back to the free limits and keeps all its data.',
  monthly: 'Monthly plans', oldPrice: 'Crossed out', price: 'The company pays', free: 'Free', extras: 'Add-ons and adverts', shownOnly: 'The crossed-out price is only shown', shownOnlyText: 'A company pays the price in the last column as it is. No other discount is taken from it.', regionNote: 'The country comes from the company’s approved papers, not from where they browse. Any other country sees dollars.', developer: 'Developer', brokerage: 'Brokerage',
  community: 'Community', open: 'Open', newCommunity: 'New community', postsTitle: 'Posts', cancel: 'Cancel',
  everyoneDoes: 'Who can do what?', noTouch: 'Nobody on the team can change a unit price, a client or a commission.', invite: 'Add a person', person: 'Name', job: 'Role', account: 'Account', accountOf: (name: string) => `Account of ${name}`, can: (count: number) => `${count} permissions`, whatItDoes: 'What this role can do', noAnnouncements: 'Nothing published yet.', reachedCount: (count: number) => `reached ${count}`,
  logNote: 'This log only grows. Nobody can change or delete a line, not even the owner.', who: 'Who', system: 'The system', what: 'What happened', when: 'When', part: 'Part', refresh: 'Refresh', good: 'Fine', look: 'Needs a look', site: 'Site and app', data: 'Data and files', jobs: 'Automatic jobs', job1: 'Running', tries: (done: number, max: number) => `Tried ${done} of ${max}`, notSent: 'Did not arrive', trying: 'Trying again',
  noTarget: 'No community', noPost: 'No post', noDays: 'Nobody has seen this advert yet.',
};

const ar: typeof en = {
  developers: 'مطور', brokerages: 'شركة تسويق', brokers: 'بروكر فعلي', subscriptions: 'اشتراك شغال',
  needLabel: 'مستنيك', review: 'شركات مستنية مراجعة', reviewText: 'الشركة مابتشتغلش قبل ما تقرر', reviewAction: 'راجعهم',
  tickets: 'تذاكر دعم مفتوحة', ticketsText: 'الأقدم فوق', ticketsAction: 'رد عليهم', ads: 'إعلانات شغالة', adsText: (count) => `${count} لسه مابدأوش`, adsAction: 'شوفهم',
  income: 'دخل المنصة في مصر', incomeText: 'اشتراكات وإعلانات، آخر 6 شهور', results: 'المنصة بتعمل إيه؟', steps: { chats: 'محادثات', clients: 'عملاء', deals: 'صفقات', sold: 'بيعات' },
  where: 'المشتركين من فين؟', noSubscribers: 'البلاد هتظهر هنا مع أول اشتراك.', regions: { EG: 'مصر', SA: 'السعودية', AE: 'الإمارات', INTL: 'باقي العالم' },
  market: 'في السوق دلوقتي', projects: 'مشروعات', units: 'وحدات', available: 'متاحة', posts: 'منشورات', employees: 'موظفين الشركات', week: 'حركة آخر 7 أيام', undelivered: (count) => `${count} رسالة ماوصلتش. راجع صفحة النظام.`,
  neutral: 'فريق المنصة بيشوف أعداد بس. أسعار الوحدات والعملاء والعمولات ملك الشركات، ومحدش هنا يقدر يعدلها.', queue: 'أحدث الطلبات',
  endingSoon: 'هينتهوا الأسبوع ده', expired: 'انتهوا', failed: 'دفع فشل في 30 يوم', company: 'الشركة', plan: 'الباقة', pays: 'بتدفع في الشهر', until: 'لحد', status: 'الحالة', subStatuses: { 1: 'شغال', 2: 'الدفع متأخر', 3: 'اتلغى', 4: 'انتهى' }, all: 'الكل', noSubs: 'مفيش اشتراكات هنا لسه.', subNote: 'لما الباقة تنتهي، الشركة بترجع لحدود الباقة المجانية وبياناتها كلها بتفضل موجودة.',
  monthly: 'الباقات في الشهر', oldPrice: 'السعر المشطوب', price: 'الشركة بتدفع', free: 'مجانية', extras: 'الإضافات والإعلانات', shownOnly: 'السعر المشطوب للعرض بس', shownOnlyText: 'الشركة بتدفع السعر اللي في العمود الأخير زي ما هو، ومفيش خصم تاني بيتحسب عليه.', regionNote: 'بلد الشركة بيتحدد من أوراقها المعتمدة، مش من مكان الإنترنت. وأي بلد تانية بتشوف الأسعار بالدولار.', developer: 'مطور', brokerage: 'تسويق',
  community: 'المجتمع', open: 'مفتوح', newCommunity: 'مجتمع جديد', postsTitle: 'المنشورات', cancel: 'إلغاء',
  everyoneDoes: 'كل واحد يقدر يعمل إيه؟', noTouch: 'محدش في الفريق يقدر يعدل سعر وحدة أو عميل أو عمولة.', invite: 'ضيف شخص', person: 'الاسم', job: 'شغله', account: 'الحساب', accountOf: (name) => `حساب ${name}`, can: (count) => `${count} صلاحية`, whatItDoes: 'الدور ده يقدر يعمل إيه', noAnnouncements: 'مفيش حاجة منشورة لسه.', reachedCount: (count) => `وصل لـ ${count}`,
  logNote: 'السجل ده بيتضاف له بس. محدش يقدر يعدل فيه أو يمسح منه، حتى المدير العام.', who: 'مين', system: 'النظام', what: 'اللي حصل', when: 'إمتى', part: 'القسم', refresh: 'حدّث', good: 'سليم', look: 'محتاج نظرة', site: 'الموقع والتطبيق', data: 'البيانات والملفات', jobs: 'شغل تلقائي', job1: 'شغال', tries: (done, max) => `حاولنا ${done} من ${max}`, notSent: 'ماوصلتش', trying: 'بنحاول تاني',
  noTarget: 'من غير مجتمع', noPost: 'من غير منشور', noDays: 'محدش شاف الإعلان ده لسه.',
};

export const adminHomeCopy = { en, ar };
