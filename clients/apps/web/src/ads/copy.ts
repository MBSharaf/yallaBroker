import { AR_NOUNS, countAr } from '@yallabroker/core';

const en = {
  newAd: 'New advert', running: 'Running', left: (days: number) => `Running, ${days} days left`, statuses: { 1: 'Draft', 2: 'Not started yet', 3: 'Running', 4: 'Paused', 5: 'Finished' } as Record<number, string>,
  ends: (date: string) => `Until ${date}`, extend: 'Advertise it again', project: 'Open the project', reach: 'How far did it go?', seen: 'Saw it', opened: 'Opened the project', perDay: 'Views each day', noViews: 'Views appear here from the first day.',
  all: 'All your adverts', name: 'Advert', when: 'When', status: 'Status', views: 'Views', clicks: 'Opened', none: 'You have no adverts yet', noneText: 'Your advert appears at the top of the market, and brokers are told about it.', make: 'Make an advert',
  pushes: (count: number) => `${count} notifications to brokers`, haveProject: 'Do you have a new project?', haveText: 'Your advert appears at the top of the market, and brokers are told about it.', share: 'of the people who saw it opened the project',
  what: 'What are you advertising?', noProject: 'To advertise, first publish a project that every brokerage can see.', reachable: 'brokers in approved companies can see it now', reachableText: 'The real number of brokers registered on the platform today.', plan: 'Package', chosen: 'Project', pay: 'You pay', next: 'Continue to payment', opening: 'Opening the payment page…', pick: 'Choose a project', oneADay: 'The platform sends at most one advert notification a day, so yours is not lost among others.', paused: 'The project is not open to everyone, so the advert is paused. Make it public and write to support.',
};

const ar: typeof en = {
  newAd: 'إعلان جديد', running: 'شغال', left: (days) => `شغال، باقي ${days} ${days <= 10 ? 'أيام' : 'يوم'}`, statuses: { 1: 'مسودة', 2: 'لسه مابدأش', 3: 'شغال', 4: 'واقف', 5: 'خلص' },
  ends: (date) => `لحد ${date}`, extend: 'أعلن عنه تاني', project: 'افتح المشروع', reach: 'الإعلان وصل لفين؟', seen: 'شافوه', opened: 'فتحوا المشروع', perDay: 'المشاهدات كل يوم', noViews: 'المشاهدات هتظهر هنا من أول يوم.',
  all: 'كل إعلاناتك', name: 'الإعلان', when: 'إمتى', status: 'الحالة', views: 'شافوه', clicks: 'فتحوه', none: 'لسه معندكش إعلانات', noneText: 'إعلانك يظهر أول السوق، والبروكرز بيوصلهم إشعار.', make: 'اعمل إعلان',
  pushes: (count) => `${countAr(count, AR_NOUNS.push)} للبروكرز`, haveProject: 'عندك مشروع جديد؟', haveText: 'إعلانك يظهر أول السوق، والبروكرز بيوصلهم إشعار.', share: 'من اللي شافوه فتحوا المشروع',
  what: 'هتعلن عن إيه؟', noProject: 'عشان تعلن، انشر مشروع الأول وخليه ظاهر لكل شركات التسويق.', reachable: 'بروكر في شركات معتمدة ممكن يشوفوه دلوقتي', reachableText: 'العدد الحقيقي للبروكرز المسجلين على المنصة النهارده.', plan: 'الباقة', chosen: 'المشروع', pay: 'هتدفع', next: 'كمّل للدفع', opening: 'بنفتح صفحة الدفع…', pick: 'اختار المشروع', oneADay: 'المنصة بتبعت إشعار إعلاني واحد في اليوم بالكتير، عشان إعلانك مايضيعش وسط غيره.', paused: 'المشروع مش ظاهر للكل، فالإعلان واقف. خليه ظاهر للكل وابعت للدعم.',
};

export const adsCopy = { en, ar };
