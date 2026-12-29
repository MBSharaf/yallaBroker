import type { Locale } from '../errors';

/** Arabic for the texts the server keeps in English only. */
const PLAN_FEATURES: Record<string, string> = {
  '0% Sales Commission': '0% عمولة على المبيعات',
  'Live Developer Inventory': 'وحدات المطورين وأسعارها',
  'Developer AI Assistant Chat': 'محادثة مع مساعد المطور',
  'Certified CIL Registration': 'تسجيل العملاء بوقت ثابت',
  '15 Broker Seats': '15 بروكر',
  '40 Broker Seats': '40 بروكر',
  'Team Pipeline Supervision': 'متابعة شغل الفريق',
  'Live Reports & Exports': 'تقارير وملفات Excel',
  'Custom Permission Builder': 'صلاحيات لكل موظف',
  'DataScope Team Controls': 'كل فريق يشوف شغله بس',
  'Advanced Analytics & CSV': 'تقارير أوسع وملفات Excel',
  '48h Platform VIP Early Access': 'المشروعات قبل السوق بـ48 ساعة',
  'Verified VIP Company Badge': 'علامة شركة VIP',
  'Priority Early Launch Push': 'إشعارات المشروعات الجديدة بتوصلك الأول',
  'Unlimited Projects & Seats': 'مشروعات وموظفين بلا حد',
  'Dedicated Account Manager': 'مسؤول حساب لشركتك',
  'Up to 2 Projects': 'لحد مشروعين',
  'Up to 6 Projects': 'لحد 6 مشروعات',
  '10 Staff Seats': '10 موظفين',
  '30 Staff Seats': '30 موظف',
  '5,000 AI Messages / mo': '5,000 رسالة للمساعد في الشهر',
  '15,000 AI Messages / mo': '15,000 رسالة للمساعد في الشهر',
  '40,000 AI Messages / mo': '40,000 رسالة للمساعد في الشهر',
  'Smart AI Excel Import': 'رفع الأسعار من Excel',
  'Commissions Engine (0% Cut)': 'نظام العمولات',
  'My VIP Partners Controls': 'إدارة شركاء VIP',
  '5,000 AI Messages': '5,000 رسالة للمساعد',
  'Zero Expiry': 'مابتنتهيش',
  'Monthly Seat Add-On': 'موظف زيادة كل شهر',
  'Instant Activation': 'بتشتغل على طول',
  '1 Launch Boost Push': 'إشعار واحد لكل البروكرز',
  '2 Launch Boost Pushes': 'إشعارين لكل البروكرز',
  'Deep Link to Project': 'بيفتح صفحة المشروع',
  'Impressions & Clicks Report': 'تقرير المشاهدات والضغطات',
  '7-Day Featured Slot': 'أول السوق 7 أيام',
  '14-Day Featured Slot': 'أول السوق 14 يوم',
  'Live CTR & CSV Report': 'تقرير يومي وملف Excel',
  'Pinned Community Post': 'منشور مثبت في مجتمع',
  'Full CSV Analytics': 'كل الأرقام في ملف Excel',
};

export const planFeatureText = (text: string, locale: Locale) =>
  locale === 'ar' ? (PLAN_FEATURES[text] ?? text) : text;

/** The notices the server writes into a chat. */
const CHAT_NOTICES: [RegExp, string][] = [
  [/^(.+) joined the conversation \(Human Advisor\)\.$/, '$1 دخل المحادثة.'],
  [/^Broker requested a human sales advisor\.$/, 'البروكر عايز يكلم موظف.'],
  [/^Broker requested a human sales advisor: /, 'البروكر عايز يكلم موظف: '],
  [/^Conversation returned to the AI assistant\.$/, 'المساعد رجع يرد.'],
];

export function systemNoticeText(text: string, locale: Locale) {
  if (locale !== 'ar') return text.replace(/ joined the conversation \(Human Advisor\)\.$/, ' joined the chat.');
  const notice = CHAT_NOTICES.find(([pattern]) => pattern.test(text));
  return notice ? text.replace(...notice) : text;
}

/** What the server writes in the history of a client, a deal, a commission or an employee. */
const ACTIVITIES: [RegExp, string][] = [
  [/^Registered CIL (\S+).*$/, 'سجل العميل برقم $1'],
  [/^(?:Converted \S+ into|Converted to|Created) Deal (\S+).*$/, 'عمل الصفقة $1'],
  [/^.+ offered Deal (\S+) for .*$/, 'قدّم الصفقة $1'],
  [/^Updated Deal (\S+).*$/, 'عدّل الصفقة $1'],
  [/^Assigned to (.+)\.$/, 'بقت مع $1'],
  [/^Archived (\S+?)\.?$/, 'نقل $1 للأرشيف'],
  [/^(?:Commission (\S+) created|Created commission (\S+)) .*$/, 'سجل العمولة $1$2'],
  [/^Updated total commission from (\S+) to (\S+) \w+\.$/, 'غيّر العمولة من $1 لـ $2'],
  [/^Cancelled commission \(.*?\): (.*)$/, 'لغى العمولة: $1'],
  [/^Status changed: .*$/, 'غيّر حالة العمولة'],
  [/^(?:Recorded payout of|Paid) (\S+) .*$/, 'سجل دفعة $1'],
  [/^Followed developer (.+)\.$/, 'تابع $1'],
  [/^Saved (\w+) to personal bookmarks\.$/, 'حفظ في المحفوظات'],
  [/^Invited (.+) \((\S+)\) as .*$/, 'دعا $1'],
  [/^Deactivated employee (.+?) and .*$/, 'وقف حساب $1'],
  [/^Reactivated employee (.+)\.$/, 'رجّع حساب $1'],
  [/^Deleted employee (.+?) \(.*$/, 'مسح $1 من الفريق'],
  [/^Updated (?:individual permission overrides|profile\/roles) for (.+)\.$/, 'عدّل بيانات أو صلاحيات $1'],
  [/^Updated brokerage company profile details\.$/, 'عدّل ملف الشركة'],
];

export function activityText(text: string, locale: Locale) {
  if (locale !== 'ar') return text;
  const found = ACTIVITIES.find(([pattern]) => pattern.test(text));
  return found ? text.replace(...found) : text;
}
