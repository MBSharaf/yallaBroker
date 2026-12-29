import { AR_NOUNS, countAr } from '@yallabroker/core';

const en = {
  compare: 'Compare the projects', project: 'Project', sold: 'Sold', available: 'Available', reserved: 'Reserved', from: 'Starts at', taken: (percent: number) => `${percent}% taken`, chooseOne: 'Choose a project to see its units.',
  hiddenByPlatform: (reason: string) => `The platform team took this project off the market. Reason: ${reason}. Contact support to bring it back.`,
  running: 'Offers now', finished: 'Older offers', make: 'Make an offer', whole: 'The whole project', unit: 'Unit', onWhat: 'What is it on?', until: (date: string) => `Until ${date}`, openEnd: 'No end date', before: 'Before', after: 'After', offerNote: 'Brokers who follow you hear about the offer as soon as you publish it.', publish: 'Publish the offer', extend: 'Extend a week', extended: 'The offer runs a week more.',
  followers: 'companies follow you', brokers: 'brokers in them', active: 'work with you now', vip: 'VIP partners', strongest: 'The companies most active with you', company: 'Company', clients: 'Clients', deals: 'Deals', sales: 'Sales', all: 'All', onlyVip: 'VIP', notVip: 'Not VIP', noCompanies: 'Companies appear here after they register their first client with you.', vipTitle: 'Your VIP partners', vipText: 'They see units that nobody else sees', find: 'Add a company by name', vipToggle: (name: string) => `VIP partner: ${name}`, setUnits: 'Choose the VIP units',
  communityPosts: (count: number) => `${count} posts`, publishIn: 'Publish here', myPosts: 'Your latest posts', noPosts: 'You have no posts yet.', where: 'Status', when: 'When', communitiesNote: 'Choose the community when you publish the post, and the brokers in it will see it.', noCommunities: 'No communities yet. The platform team opens them.',
  preview: 'This is what brokers see. It changes as you write.', about: 'About the company', cover: 'Change the cover', logo: 'Change the logo', data: 'Company details', projectsCount: 'Projects', units: 'Units available', following: 'Followers', theirProjects: 'Its projects',
};

const ar: typeof en = {
  compare: 'قارن المشروعات', project: 'المشروع', sold: 'اتباعت', available: 'متاحة', reserved: 'محجوزة', from: 'يبدأ من', taken: (percent) => `${percent}% خلصت`, chooseOne: 'اختار مشروع تشوف وحداته.',
  hiddenByPlatform: (reason) => `إدارة المنصة أخفت المشروع ده من السوق. السبب: ${reason}. كلم الدعم عشان يرجع.`,
  running: 'عروض شغالة', finished: 'عروض قديمة', make: 'اعمل عرض', whole: 'المشروع كله', unit: 'وحدة', onWhat: 'العرض على إيه؟', until: (date) => `لحد ${date}`, openEnd: 'من غير تاريخ نهاية', before: 'قبل', after: 'بعد', offerNote: 'البروكرز اللي بيتابعوك بيوصلهم إشعار بالعرض أول ما تنشره.', publish: 'انشر العرض', extend: 'مدد أسبوع', extended: 'العرض اتمدد أسبوع.',
  followers: 'شركة بتتابعك', brokers: 'بروكر في الشركات دي', active: 'شغالة معاك فعلًا', vip: 'شركاء VIP', strongest: 'الشركات الأنشط معاك', company: 'الشركة', clients: 'عملاء', deals: 'صفقات', sales: 'مبيعات', all: 'الكل', onlyVip: 'VIP', notVip: 'مش VIP', noCompanies: 'الشركات هتظهر هنا بعد ما تسجل أول عميل عندك.', vipTitle: 'شركاء VIP بتوعك', vipText: 'بيشوفوا وحدات محدش غيرهم بيشوفها', find: 'ضيف شركة بالاسم', vipToggle: (name) => `شريك VIP: ${name}`, setUnits: 'حدد الوحدات الخاصة',
  communityPosts: (count) => countAr(count, AR_NOUNS.post), publishIn: 'انشر هنا', myPosts: 'آخر منشوراتك', noPosts: 'لسه مانشرتش حاجة.', where: 'الحالة', when: 'إمتى', communitiesNote: 'اختار المجتمع وانت بتنشر، والبروكرز اللي فيه هيشوفوا المنشور.', noCommunities: 'مفيش مجتمعات لسه. فريق المنصة هو اللي بيفتحها.',
  preview: 'ده اللي البروكر بيشوفه. بيتغير وانت بتكتب.', about: 'نبذة قصيرة', cover: 'غيّر الغلاف', logo: 'غيّر اللوجو', data: 'بيانات الشركة', projectsCount: 'مشروعات', units: 'وحدة متاحة', following: 'متابع', theirProjects: 'مشروعاتها',
};

export const developerCopy = { en, ar };
