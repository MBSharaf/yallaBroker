import type { CompanyPlanStateValue, Locale } from '@yallabroker/core';

const en = {
  text: 'What each company used of its plan. Employees and projects show today’s number; the small line is what was added in the chosen month.',
  month: 'Month', search: 'Search by company name', all: 'All', developers: 'Developers', brokerages: 'Brokerages', kind: 'Kind of company', export: 'Download the table (Excel)',
  company: 'Company', plan: 'Plan', price: 'Pays a month', until: 'Until', employees: 'Employees', projects: 'Projects', messages: 'Assistant messages', state: 'Status',
  states: { 1: 'Paid', 2: 'Days to pay', 3: 'Stopped', 4: 'Free', 5: 'Free trial' } as Record<CompanyPlanStateValue, string>,
  starts: 'Started', ends: 'Ends', paid: 'Payment', paidOn: (date: string) => `Paid on ${date}`, notPaid: 'No payment',
  of: (used: string, max: string) => `${used} of ${max}`, unlimited: 'no limit', added: (count: number) => `${count} added`, extra: (count: string) => `${count} extra left`, empty: 'No company fits this choice.', full: 'At the limit',
  page: (page: number, pages: number) => `Page ${page} of ${pages}`, previous: 'Previous', next: 'Next',
  history: 'Assistant messages by month', noHistory: 'No messages yet.',
};

const ar: typeof en = {
  text: 'كل شركة استهلكت قد إيه من باقتها. الموظفين والمشروعات بعددهم النهارده، والسطر الصغير هو اللي اتضاف في الشهر اللي اخترته.',
  month: 'الشهر', search: 'دور باسم الشركة', all: 'الكل', developers: 'المطورين', brokerages: 'شركات التسويق', kind: 'نوع الشركة', export: 'نزّل الجدول (Excel)',
  company: 'الشركة', plan: 'الباقة', price: 'بتدفع في الشهر', until: 'لحد', employees: 'الموظفين', projects: 'المشروعات', messages: 'رسايل المساعد', state: 'الحالة',
  states: { 1: 'مدفوعة', 2: 'في المهلة', 3: 'متوقفة', 4: 'مجانية', 5: 'شهر تجربة' },
  starts: 'بدأ', ends: 'بينتهي', paid: 'الدفع', paidOn: (date) => `اتدفع يوم ${date}`, notPaid: 'من غير دفع',
  of: (used, max) => `${used} من ${max}`, unlimited: 'بلا حد', added: (count) => `زاد ${count}`, extra: (count) => `إضافية باقية: ${count}`, empty: 'مفيش شركات بالاختيار ده.', full: 'وصلت للحد',
  page: (page, pages) => `صفحة ${page} من ${pages}`, previous: 'السابق', next: 'التالي',
  history: 'رسايل المساعد في كل شهر', noHistory: 'مفيش رسايل لسه.',
};

export const usageCopy: Record<Locale, typeof en> = { en, ar };
