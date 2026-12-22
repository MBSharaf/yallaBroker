import type { Locale } from '../errors';

/** Arabic for the texts the server keeps in English only. */
const PLAN_FEATURES: Record<string, string> = {
  '0% Sales Commission': '0% عمولة على المبيعات',
  'Live Developer Inventory': 'مخزون المطورين لحظة بلحظة',
  'Developer AI Assistant Chat': 'محادثة مع المساعد الذكي للمطور',
  'Certified CIL Registration': 'تسجيل عملاء موثّق (CIL)',
  '15 Broker Seats': '15 مقعد وسيط',
  '40 Broker Seats': '40 مقعد وسيط',
  'Team Pipeline Supervision': 'متابعة أعمال الفريق',
  'Live Reports & Exports': 'تقارير حية وتصدير',
  'Custom Permission Builder': 'صلاحيات مخصصة',
  'DataScope Team Controls': 'تحديد نطاق البيانات لكل فريق',
  'Advanced Analytics & CSV': 'تحليلات متقدمة وملفات CSV',
  '48h Platform VIP Early Access': 'وصول مبكر VIP قبل السوق بـ 48 ساعة',
  'Verified VIP Company Badge': 'شارة شركة VIP موثقة',
  'Priority Early Launch Push': 'أولوية في إشعارات الإطلاق المبكر',
  'Unlimited Projects & Seats': 'مشروعات ومقاعد بلا حد',
  'ERP / CRM API Integration': 'ربط مع أنظمة ERP و CRM',
  'Dedicated Account Manager': 'مدير حساب مخصص',
  'Up to 2 Projects': 'حتى مشروعين',
  'Up to 6 Projects': 'حتى 6 مشروعات',
  '10 Staff Seats': '10 مقاعد موظفين',
  '30 Staff Seats': '30 مقعد موظف',
  '5,000 AI Messages / mo': '5,000 رسالة مساعد ذكي شهريًا',
  '15,000 AI Messages / mo': '15,000 رسالة مساعد ذكي شهريًا',
  '40,000 AI Messages / mo': '40,000 رسالة مساعد ذكي شهريًا',
  'Smart AI Excel Import': 'استيراد Excel بالذكاء الاصطناعي',
  'Commissions Engine (0% Cut)': 'نظام العمولات (بدون استقطاع)',
  'My VIP Partners Controls': 'إدارة شركاء VIP',
  '5,000 AI Messages': '5,000 رسالة مساعد ذكي',
  'Zero Expiry': 'بدون تاريخ انتهاء',
  'Monthly Seat Add-On': 'مقعد إضافي شهري',
  'Instant Activation': 'تفعيل فوري',
  '1 Launch Boost Push': 'إشعار Launch Boost واحد',
  '2 Launch Boost Pushes': 'إشعارا Launch Boost',
  'Deep Link to Project': 'رابط مباشر للمشروع',
  'Impressions & Clicks Report': 'تقرير المشاهدات والنقرات',
  '7-Day Featured Slot': 'مساحة مميزة 7 أيام',
  '14-Day Featured Slot': 'مساحة مميزة 14 يومًا',
  'Live CTR & CSV Report': 'تقرير نسبة النقر وملف CSV',
  'Pinned Community Post': 'منشور مثبت في المجتمع',
  'Full CSV Analytics': 'تحليلات كاملة بملف CSV',
};

export const planFeatureText = (text: string, locale: Locale) =>
  locale === 'ar' ? (PLAN_FEATURES[text] ?? text) : text;

/** The notices the server writes into a chat. */
const CHAT_NOTICES: [RegExp, string][] = [
  [/^(.+) joined the conversation \(Human Advisor\)\.$/, 'انضم $1 إلى المحادثة (موظف بشري).'],
  [/^Broker requested a human sales advisor\.$/, 'طلب الوسيط التحدث مع موظف مبيعات.'],
  [/^Broker requested a human sales advisor: /, 'طلب الوسيط التحدث مع موظف مبيعات: '],
  [/^Conversation returned to the AI assistant\.$/, 'عادت المحادثة إلى المساعد الذكي.'],
];

export function systemNoticeText(text: string, locale: Locale) {
  if (locale !== 'ar') return text;
  const notice = CHAT_NOTICES.find(([pattern]) => pattern.test(text));
  return notice ? text.replace(...notice) : text;
}
