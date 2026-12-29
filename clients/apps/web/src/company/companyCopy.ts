import type { ContactTopic } from '@yallabroker/core';

const ar = {
  about: {
    title: 'مكان واحد [للطرفين]',
    lead: 'يلا بروكر منصة بتجمع المطورين العقاريين في مصر وشركات التسويق العقاري في مكان واحد.',
    why: {
      title: 'ليه عملناها؟',
      text: [
        'المطورين وشركات التسويق بيشتغلوا مع بعض كل يوم على جروبات واتساب وملفات Excel. الأسعار بتقدم، ووحدات اتباعت بتفضل تتعرض، ومحدش يقدر يثبت مين سجل العميل الأول.',
        'فعملنا مكان واحد مشترك، معلوماته محدّثة وكل خطوة فيه متسجلة.',
      ],
    },
    values: {
      title: 'بنؤمن بإيه؟',
      items: [
        { title: 'شركات بنراجعها', text: 'فريقنا بيراجع كل شركة قبل ما تنضم.' },
        { title: 'مفيش عمولة', text: 'دخلنا من الاشتراكات والإعلانات الواضحة، مش من صفقاتك.' },
        { title: 'محايدين', text: 'مابنبيعش عقارات ومابنافسش الشركات اللي على المنصة.' },
        { title: 'بياناتك ملكك', text: 'بيانات كل شركة معزولة، ومابنبيعهاش.' },
      ],
    },
  },
  faqs: {
    title: 'أسئلة [بتتسأل كتير]',
    lead: 'مالقيتش سؤالك؟ كلمنا على الواتساب.',
    chat: 'كلمنا',
    groups: { general: 'عن يلا بروكر', developers: 'للمطورين', brokerages: 'لشركات التسويق', prices: 'الأسعار والبيانات' },
  },
  contact: {
    title: 'كلمنا، [وهنرد عليك]',
    lead: 'عن الانضمام، أو مشكلة، أو عملية دفع، أو بياناتك.',
    form: 'ابعت رسالة',
    details: 'بيانات التواصل',
    fields: {
      fullName: 'اسمك',
      email: 'الإيميل',
      phoneNumber: 'رقم الموبايل (اختياري)',
      companyName: 'الشركة (اختياري)',
      topic: 'الموضوع',
      message: 'رسالتك',
    },
    topics: {
      sales: 'الانضمام والباقات',
      support: 'مساعدة تقنية',
      billing: 'المدفوعات والاسترجاع',
      privacy: 'الخصوصية والبيانات الشخصية',
      complaint: 'شكوى أو بلاغ',
      other: 'موضوع تاني',
    } satisfies Record<ContactTopic, string>,
    warning: 'ماتكتبش كلمات سر أو أرقام كروت. بنستخدم بياناتك للرد عليك بس.',
    send: 'ابعت الرسالة',
  },
  call: {
    title: 'سيب رقمك، [وهنكلمك]',
    lead: 'هنوريك يلا بروكر على مشروع من مشروعاتك. من غير التزام.',
    fields: { fullName: 'اسمك', phoneNumber: 'رقم الموبايل', email: 'الإيميل', companyName: 'اسم الشركة' },
    when: 'نكلمك إمتى؟',
    times: { any: 'في أي وقت', morning: 'الصبح', afternoon: 'بعد الضهر' },
    message: (time: string) => `طلب مكالمة من الموقع. أنسب وقت: ${time}.`,
    send: 'اطلب مكالمة',
  },
  sending: 'بنبعت…',
  errors: {
    required: 'الخانة دي مطلوبة.',
    tooLong: 'النص أطول من المسموح.',
    tooShort: 'اكتب 10 حروف على الأقل.',
    email: 'اكتب إيميل صحيح.',
  },
  policy: { updated: 'آخر تحديث', question: 'عندك سؤال عن السياسة دي؟', contact: 'تواصل معنا' },
};

const en: typeof ar = {
  about: {
    title: 'One place [for both sides]',
    lead: 'YallaBroker brings Egypt’s real estate developers and brokerages together in one place.',
    why: {
      title: 'Why we built it',
      text: [
        'Developers and brokerages work together every day through WhatsApp groups and Excel files. Prices get old, sold units are still offered, and nobody can prove who registered a client first.',
        'So we built one shared place where the information is current and every step is recorded.',
      ],
    },
    values: {
      title: 'What we believe in',
      items: [
        { title: 'Reviewed companies', text: 'Our team reviews every company before it joins.' },
        { title: 'No commission', text: 'We earn from subscriptions and labelled adverts, not from your deals.' },
        { title: 'Neutral', text: 'We sell no property and do not compete with the companies here.' },
        { title: 'Your data is yours', text: 'Each company’s data is kept apart, and we do not sell it.' },
      ],
    },
  },
  faqs: {
    title: 'Questions [people ask]',
    lead: 'Not here? Chat with us on WhatsApp.',
    chat: 'Chat with us',
    groups: { general: 'About YallaBroker', developers: 'Developers', brokerages: 'Brokerages', prices: 'Prices and data' },
  },
  contact: {
    title: 'Talk to us, [we will answer]',
    lead: 'About joining, a problem, a payment or your data.',
    form: 'Send a message',
    details: 'Contact details',
    fields: {
      fullName: 'Your name',
      email: 'Email',
      phoneNumber: 'Mobile (optional)',
      companyName: 'Company (optional)',
      topic: 'Subject',
      message: 'Your message',
    },
    topics: {
      sales: 'Joining and plans',
      support: 'Technical help',
      billing: 'Payments and refunds',
      privacy: 'Privacy and data',
      complaint: 'Complaint or report',
      other: 'Something else',
    },
    warning: 'Do not write passwords or card numbers. We use your details only to answer you.',
    send: 'Send message',
  },
  call: {
    title: 'Leave your number, [we will call]',
    lead: 'We will show you YallaBroker on one of your projects. No commitment.',
    fields: { fullName: 'Your name', phoneNumber: 'Mobile number', email: 'Email', companyName: 'Company name' },
    when: 'When should we call?',
    times: { any: 'Any time', morning: 'Morning', afternoon: 'Afternoon' },
    message: (time) => `Call request from the website. Best time: ${time}.`,
    send: 'Request a call',
  },
  sending: 'Sending…',
  errors: {
    required: 'This field is required.',
    tooLong: 'This is too long.',
    tooShort: 'Write at least 10 characters.',
    email: 'Enter a valid email address.',
  },
  policy: { updated: 'Last updated', question: 'A question about this policy?', contact: 'Contact us' },
};

export const companyCopy = { ar, en };
