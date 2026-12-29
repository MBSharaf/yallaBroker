import type { Locale } from '@yallabroker/core';

const en = {
  billing: 'Subscription and use', until: (date: string) => `Until ${date}`, seats: 'Employees', projects: 'Projects', messages: 'Assistant messages this month', extraMessages: 'Extra messages left',
  givePlan: 'Give or extend a plan', givePlanText: 'The same plan gets more months. Another plan starts today, and the unused days are carried over by their value.', plan: 'Plan', months: 'Months', reason: 'Reason (kept in the log)', giveMessages: 'Add messages', giveMessagesText: 'They are added to the extra messages of the company and do not end with the month.', count: 'How many messages', give: 'Apply', given: 'Done. The change is in the log.', close: 'Close',
  payments: 'Payments', noPayments: 'This company has not paid anything yet.', paymentStatus: { 1: 'Waiting', 2: 'Paid', 3: 'Failed', 4: 'Refunded' } as Record<number, string>, receipt: 'Receipt', date: 'Date', item: 'For', amount: 'Amount', status: 'Status',
  users: 'People of the company', owner: 'Owner', lastLogin: (date: string) => `Last sign-in ${date}`, never: 'Never signed in', userStatus: { 1: 'Works', 2: 'Stopped by the company', 3: 'Deleted', 4: 'Blocked' } as Record<number, string>, block: 'Block', unblock: 'Unblock', blockTitle: (name: string) => `Block ${name}`, blockText: 'They are signed out everywhere at once. Only the platform team can undo it.', noUsers: 'Nobody yet.',
  notes: 'Team notes', notesText: 'Only the platform team sees them.', write: 'Write a note', add: 'Add', noNotes: 'No notes yet.',
  editPrice: (plan: string) => `Change the price of ${plan}`, edit: 'Change', newPrice: 'The company pays', crossedOut: 'Crossed-out price (optional)', priceText: 'New payments use the new price. Running subscriptions keep the price they were bought at.', savePrice: 'Save the price', priceSaved: 'Price saved.',
  export: 'Download income (Excel)',
  codes: 'Discount codes', newCode: 'New code', code: 'Code', codeHint: 'English letters, numbers and dashes.', percent: 'Discount (%)', anyPlan: 'Every plan', developer: 'Developer', brokerage: 'Brokerage', maxUses: 'How many companies can use it (empty: no limit)', starts: 'Starts', ends: 'Ends', create: 'Create the code', codesEmpty: 'No discount codes yet', codesEmptyText: 'A code lowers the price of one payment. Each company can use it once.', uses: (used: number, max: number | null) => (max === null ? `Used ${used}` : `Used ${used} of ${max}`), open: 'Works', stopped: 'Stopped', waiting: 'Not started', ended: 'Ended', stop: 'Stop',
  projectsTab: 'Projects', projectSearch: 'Search by project or city', hide: 'Hide', show: 'Show again', hidden: 'Hidden', onMarket: 'On the market', hideTitle: (name: string) => `Hide ${name}`, hideText: 'The project leaves the market at once, and the developer gets the reason. Prices and units stay as they are.', hideReason: 'Reason the developer will read', noProjects: 'No published projects.',
  startAt: 'Show it from', endAt: 'Until', scheduled: 'Scheduled', finished: 'Finished',
};

const ar: typeof en = {
  billing: 'الاشتراك والاستهلاك', until: (date) => `لحد ${date}`, seats: 'الموظفين', projects: 'المشروعات', messages: 'رسايل المساعد الشهر ده', extraMessages: 'رسايل إضافية باقية',
  givePlan: 'إضافة باقة أو تمديدها', givePlanText: 'نفس الباقة بيتزود عليها شهور. باقة تانية بتبدأ من النهارده، والأيام الباقية بتتحسب بقيمتها.', plan: 'الباقة', months: 'عدد الشهور', reason: 'السبب (بيتسجل في السجل)', giveMessages: 'زود رسايل', giveMessagesText: 'بتتضاف على الرسايل الإضافية للشركة، ومابتخلصش مع الشهر.', count: 'عدد الرسايل', give: 'نفّذ', given: 'تم، والتغيير اتسجل في السجل.', close: 'إغلاق',
  payments: 'المدفوعات', noPayments: 'الشركة دي لسه مادفعتش حاجة.', paymentStatus: { 1: 'مستنية', 2: 'مدفوعة', 3: 'فشلت', 4: 'رجعت' }, receipt: 'إيصال', date: 'التاريخ', item: 'مقابل', amount: 'المبلغ', status: 'الحالة',
  users: 'موظفين الشركة', owner: 'المالك', lastLogin: (date) => `آخر دخول ${date}`, never: 'مادخلش قبل كده', userStatus: { 1: 'شغال', 2: 'الشركة وقفته', 3: 'ممسوح', 4: 'موقوف مننا' }, block: 'وقّفه', unblock: 'رجّعه', blockTitle: (name) => `إيقاف ${name}`, blockText: 'هيخرج من كل الأجهزة فورًا، ومحدش يقدر يرجّعه غير إدارة المنصة.', noUsers: 'مفيش حد لسه.',
  notes: 'ملاحظات الفريق', notesText: 'محدش بيشوفها غير فريق المنصة.', write: 'اكتب ملاحظة', add: 'ضيف', noNotes: 'مفيش ملاحظات لسه.',
  editPrice: (plan) => `تعديل سعر ${plan}`, edit: 'عدّل', newPrice: 'الشركة بتدفع', crossedOut: 'السعر المشطوب (اختياري)', priceText: 'أي دفعة جديدة هتتحسب بالسعر الجديد. الاشتراكات الشغالة بتفضل بالسعر اللي اتدفع.', savePrice: 'احفظ السعر', priceSaved: 'السعر اتحفظ.',
  export: 'نزّل الدخل (Excel)',
  codes: 'أكواد الخصم', newCode: 'كود جديد', code: 'الكود', codeHint: 'حروف إنجليزي وأرقام وشرطة.', percent: 'الخصم (%)', anyPlan: 'كل الباقات', developer: 'مطور', brokerage: 'شركة تسويق', maxUses: 'كام شركة تقدر تستخدمه (فاضي: من غير حد)', starts: 'بيبدأ', ends: 'بيخلص', create: 'اعمل الكود', codesEmpty: 'مفيش أكواد خصم لسه', codesEmptyText: 'الكود بيقلل سعر دفعة واحدة، وكل شركة تستخدمه مرة واحدة.', uses: (used, max) => (max === null ? `اتستخدم ${used}` : `اتستخدم ${used} من ${max}`), open: 'شغال', stopped: 'موقوف', waiting: 'لسه مابدأش', ended: 'خلص', stop: 'وقّفه',
  projectsTab: 'المشروعات', projectSearch: 'دور باسم المشروع أو المدينة', hide: 'إخفاء', show: 'رجّعه', hidden: 'مخفي', onMarket: 'في السوق', hideTitle: (name) => `إخفاء ${name}`, hideText: 'المشروع هيخرج من السوق فورًا، والمطور هيوصله السبب. الأسعار والوحدات مش هتتغير.', hideReason: 'السبب اللي المطور هيقراه', noProjects: 'مفيش مشروعات منشورة.',
  startAt: 'يظهر من', endAt: 'لحد', scheduled: 'متجدول', finished: 'خلص',
};

export const controlCopy: Record<Locale, typeof en> = { en, ar };
