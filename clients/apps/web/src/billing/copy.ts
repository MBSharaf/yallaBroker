const en = {
  plan: (name: string) => `${name} plan`, daysLeft: (days: number) => (days === 1 ? '1 day left' : `${days} days left`),
  free: 'Free plan', noPlan: 'No paid plan yet', choose: 'Choose a plan below. It starts as soon as the payment arrives.',
  ends: (date: string, price: string) => `Ends on ${date}. ${price} a month, and you pay each month yourself.`,
  ended: (plan: string, date: string) => `${plan} ended on ${date}. Pay to start it again.`,
  renew: 'Renew now', bigger: 'See bigger plans',
  usage: 'How much did you use?', messages: 'Assistant messages', people: 'Employees', projects: 'Projects', of: (used: string, max: string) => `${used} of ${max}`, unlimited: 'no limit',
  enough: 'You are well inside your plan.', nearly: 'You are close to a limit of your plan.', extra: (count: string) => `${count} extra messages that do not expire`,
  addOns: 'Add only what you need', addOnsText: 'Paid once, added at once.', each: 'each', total: 'Total', pay: 'Pay', less: (name: string) => `Fewer: ${name}`, more: (name: string) => `More: ${name}`,
  oneAtATime: 'Pay for one add-on at a time.',
  invoices: 'Payments', noInvoices: 'No payments yet.', item: 'What', amount: 'Amount', status: 'Status', date: 'Date', check: 'Details',
  statuses: { 1: 'Waiting', 2: 'Paid', 3: 'Failed', 4: 'Refunded' } as Record<number, string>,
  plans: 'Plans', offer: 'The launch discount is already in the price', noCommission: 'We take no share of your sales', current: 'Your plan', perMonth: 'a month', included: 'Free', choosePlan: 'Choose this plan', opening: 'Opening the payment page…',
  discountCode: 'Discount code', discountApply: 'Apply', discountOn: (code: string, percent: number) => `${code}: ${percent}% off`, firstPayment: (full: string) => `for this payment, then ${full} a month`,
  region: (label: string) => `${label}, from your company papers`, vip: 'VIP company',
};

const ar: typeof en = {
  plan: (name) => `باقة ${name}`, daysLeft: (days) => (days === 1 ? 'باقي يوم واحد' : days === 2 ? 'باقي يومين' : `باقي ${days} ${days <= 10 ? 'أيام' : 'يوم'}`),
  free: 'الباقة المجانية', noPlan: 'لسه مفيش باقة مدفوعة', choose: 'اختار باقة من تحت. بتشتغل أول ما الدفع يوصل.',
  ends: (date, price) => `بتنتهي يوم ${date}. ${price} في الشهر، وانت اللي بتدفع كل شهر بنفسك.`,
  ended: (plan, date) => `${plan} انتهت يوم ${date}. ادفع عشان ترجعها.`,
  renew: 'جدد دلوقتي', bigger: 'شوف باقات أكبر',
  usage: 'استخدمت قد إيه؟', messages: 'رسايل المساعد', people: 'الموظفين', projects: 'المشروعات', of: (used, max) => `${used} من ${max}`, unlimited: 'بلا حد',
  enough: 'لسه بعيد عن حدود باقتك.', nearly: 'قربت توصل لحد باقتك.', extra: (count) => `${count} رسالة زيادة مابتنتهيش`,
  addOns: 'زود اللي ناقصك بس', addOnsText: 'بتدفعها مرة، وبتتضاف على طول.', each: 'للواحدة', total: 'الإجمالي', pay: 'ادفع', less: (name) => `قلل ${name}`, more: (name) => `زود ${name}`,
  oneAtATime: 'ادفع كل إضافة لوحدها.',
  invoices: 'المدفوعات', noInvoices: 'مفيش مدفوعات لسه.', item: 'إيه', amount: 'المبلغ', status: 'الحالة', date: 'التاريخ', check: 'التفاصيل',
  statuses: { 1: 'مستنية', 2: 'مدفوعة', 3: 'فشلت', 4: 'اتردت' },
  plans: 'الباقات', offer: 'خصم الإطلاق محسوب في السعر', noCommission: 'مابناخدش نسبة من مبيعاتك', current: 'باقتك', perMonth: 'في الشهر', included: 'مجانية', choosePlan: 'اختار الباقة دي', opening: 'بنفتح صفحة الدفع…',
  discountCode: 'كود الخصم', discountApply: 'طبّق', discountOn: (code, percent) => `${code}: خصم ${percent}%`, firstPayment: (full) => `الدفعة دي، وبعدها ${full} في الشهر`,
  region: (label) => `${label}، على حسب ورق شركتك`, vip: 'شركة VIP',
};

export const billingCopy = { en, ar };
