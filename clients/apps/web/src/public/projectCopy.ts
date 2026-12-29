import { AR_NOUNS, countAr } from '@yallabroker/core';

const ar = {
  from: 'الأسعار تبدأ من',
  locked: 'باقي التفاصيل للشركات المسجلة',
  points: ['عمولتك في كل وحدة', 'المساعد يرد عليك فورًا', 'سجّل عميلك بإيصال', 'قدّم صفقة للمطور على طول'],
  free: 'التسجيل مجاني لحد 5 موظفين.',
  register: 'سجّل شركتك مجانًا',
  signIn: 'عندي حساب، دخول',
  missingTitle: 'المشروع ده [مش متاح]',
  missing: 'اللينك غلط، أو المطور وقف عرض المشروع.',
  example: 'مشروع للمثال',
  exampleType: 'سكني',
  examplePlace: 'التجمع الخامس، القاهرة الجديدة',
  price: 'السعر',
  units: 'الوحدات المتاحة',
  moreUnits: 'شوف باقي وحدات المشروع',
  missingUnit: 'الوحدة دي [مش متاحة]',
  photo: (index: number) => `صورة ${index}`,
  money: (amount: number) => `${amount.toLocaleString('en-US')} جنيه`,
  years: (count: number) => countAr(count, AR_NOUNS.year),
  facts: { area: 'المساحة', rooms: 'الغرف', bathrooms: 'الحمامات', floor: 'الدور', view: 'الإطلالة', finishing: 'التشطيب', down: 'المقدم', years: 'التقسيط', delivery: 'التسليم' },
};

const en: typeof ar = {
  from: 'Prices from',
  locked: 'The rest is for registered companies',
  points: ['Your commission on each unit', 'Instant answers from the assistant', 'Client receipts', 'Deals sent straight to the developer'],
  free: 'Registration is free for up to 5 employees.',
  register: 'Register your company for free',
  signIn: 'I have an account',
  missingTitle: 'This project is [not available]',
  missing: 'The link is wrong, or the developer took the project down.',
  example: 'Example project',
  exampleType: 'Residential',
  examplePlace: 'Fifth Settlement, New Cairo',
  price: 'Price',
  units: 'Available units',
  moreUnits: 'See the other units of the project',
  missingUnit: 'This unit is [not available]',
  photo: (index) => `Photo ${index}`,
  money: (amount) => `EGP ${amount.toLocaleString('en-US')}`,
  years: (count) => `${count} years`,
  facts: { area: 'Area', rooms: 'Bedrooms', bathrooms: 'Bathrooms', floor: 'Floor', view: 'View', finishing: 'Finishing', down: 'Down payment', years: 'Installments', delivery: 'Delivery' },
};

export const projectCopy = { ar, en };
