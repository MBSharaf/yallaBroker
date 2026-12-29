import { AR_NOUNS, countAr } from '../format';
/** Texts that the website and the phone app share. */
const en = {
  details: 'Details', compare: 'Compare', compared: 'In the comparison', ask: 'Ask the assistant', register: 'Register a client',
  save: 'Save', unsave: 'Remove from saved', building: 'See the building', open: 'Open', yours: 'For you as a VIP partner',
  available: 'Available', from: 'Starts at', price: 'Price', payment: 'Payment', delivery: 'Delivery', noNumber: 'Ask the developer', noDate: 'Not set yet',
  terms: (down: number | null, years: number | null) =>
    [down === null ? '' : `${down}% down`, years === null ? '' : `${years} years`].filter(Boolean).join(', ') || 'Ask the developer',
  floor: (floor: string) => `floor ${floor}`,
  found: (count: number) => `${count.toLocaleString('en-US')} units`,
  foundProjects: (count: number) => `${count.toLocaleString('en-US')} projects`,
  sort: 'Sort by', more: 'Show more',
  compareTitle: 'Compare units', compareHint: (count: number) => `${count} of 3 chosen`, compareNow: 'Compare them', clear: 'Clear',
  rows: { price: 'Price', perMeter: 'Price per m²', area: 'Area', rooms: 'Bedrooms', floor: 'Floor', project: 'Project', finishing: 'Finishing' },
  buildingHint: 'Green glass is available. Press a unit to see its details.',
  buildingOf: (name: string) => `Building of ${name}`,
  availableNow: 'Available now', noneAvailable: 'No units are available now.',
  photos: 'Photos', files: 'Brochures and files', offers: 'Offers now', back: 'Back',
  calculator: 'Work out the instalment', down: 'Down payment', years: 'Years', firstPayment: 'Down payment', quarterly: 'Every 3 months',
  calcNote: 'An estimate without interest. The final numbers come from the developer.',
  send: 'Send it to a client', facts: { area: 'Area', rooms: 'Bedrooms', floor: 'Floor', delivery: 'Delivery', bathrooms: 'Bathrooms', view: 'View' },
  followNote: 'When you follow a developer, you hear about every new project and every price or status change.',
  projects: 'Projects', liveOffers: 'Offers', website: 'Website', seeUnits: 'See the units', ends: (date: string) => `Until ${date}`,
  photo: (index: number) => `Photo ${index}`, ad: 'Advert',
};

const ar: typeof en = {
  details: 'التفاصيل', compare: 'قارن', compared: 'في المقارنة', ask: 'اسأل المساعد', register: 'سجل عميل',
  save: 'احفظ', unsave: 'شيل من المحفوظات', building: 'شوف المبنى', open: 'افتح', yours: 'ليك كشريك VIP',
  available: 'متاح', from: 'يبدأ من', price: 'السعر', payment: 'السداد', delivery: 'التسليم', noNumber: 'اسأل المطور', noDate: 'لسه ماتحددش',
  terms: (down, years) =>
    [down === null ? '' : `مقدم ${down}%`, years === null ? '' : `تقسيط ${countAr(years, AR_NOUNS.year)}`].filter(Boolean).join(' و') || 'اسأل المطور',
  floor: (floor) => `الدور ${floor}`,
  found: (count) => countAr(count, AR_NOUNS.unit),
  foundProjects: (count) => countAr(count, AR_NOUNS.project),
  sort: 'رتب', more: 'شوف أكتر',
  compareTitle: 'مقارنة الوحدات', compareHint: (count) => `اخترت ${count} من 3`, compareNow: 'قارنهم', clear: 'امسح',
  rows: { price: 'السعر', perMeter: 'سعر المتر', area: 'المساحة', rooms: 'الغرف', floor: 'الدور', project: 'المشروع', finishing: 'التشطيب' },
  buildingHint: 'الإزاز الأخضر متاح. اضغط على وحدة تفتح تفاصيلها.',
  buildingOf: (name) => `مبنى ${name}`,
  availableNow: 'المتاح دلوقتي', noneAvailable: 'مفيش وحدات متاحة دلوقتي.',
  photos: 'الصور', files: 'البروشورات والملفات', offers: 'عروض شغالة', back: 'رجوع',
  calculator: 'احسب القسط للعميل', down: 'المقدم', years: 'السنين', firstPayment: 'المقدم', quarterly: 'كل 3 شهور',
  calcNote: 'حساب تقريبي من غير فوايد. الأرقام النهائية من المطور.',
  send: 'ابعتها لعميل', facts: { area: 'المساحة', rooms: 'غرف', floor: 'الدور', delivery: 'التسليم', bathrooms: 'حمامات', view: 'الإطلالة' },
  followNote: 'لما تتابع مطور، بيوصلك إشعار بكل مشروع جديد، وكل تغيير في سعر أو حالة.',
  projects: 'مشروعات', liveOffers: 'عروض', website: 'الموقع', seeUnits: 'شوف الوحدات', ends: (date) => `لحد ${date}`,
  photo: (index) => `صورة ${index}`, ad: 'إعلان',
};

export const marketCopy = { en, ar };
