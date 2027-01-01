import type { ContactErrorKey, ContactTopic } from '../contact';
import type { PolicyId } from './policies/ids';

/** Short names for links. The full titles are in the policies themselves. */
const policyLinks: Record<'en' | 'ar', Record<PolicyId, string>> = {
  en: {
    privacy: 'Privacy',
    terms: 'Terms of Use',
    refunds: 'Refunds',
    cookies: 'Cookies',
    'acceptable-use': 'Acceptable Use',
    'data-deletion': 'Delete My Data',
  },
  ar: {
    privacy: 'الخصوصية',
    terms: 'شروط الاستخدام',
    refunds: 'الاسترجاع والإلغاء',
    cookies: 'ملفات تعريف الارتباط',
    'acceptable-use': 'الاستخدام المقبول',
    'data-deletion': 'حذف بياناتي',
  },
};

const en = {
  links: {
    label: 'Company and policies',
    policies: 'Policies',
    about: 'About Us',
    contact: 'Contact Us',
    signIn: 'Sign In',
    back: 'Back',
    help: 'Help and Policies',
    /** The full name, for use inside a sentence. */
    privacyPolicy: 'Privacy Policy',
    policy: policyLinks.en,
  },
  policy: {
    updated: 'Last updated',
    question: 'Do you have a question about this policy?',
  },
  consent: {
    before: 'By sending this application, you agree to the',
    and: 'and the',
    after: '.',
  },
  billing: {
    refunds: 'Refund and Cancellation Policy',
    problem: 'Problem with a payment? Contact us',
  },
  about: {
    title: 'About Us',
    lead: 'YallaBroker is a platform that connects real estate developers in Egypt with verified brokerage companies, in one place.',
    problem: {
      heading: 'Why we built it',
      text: [
        'Developers and brokerages work together every day through WhatsApp groups and Excel files. Prices get old, units that were sold are still offered, and nobody can prove who registered a client first.',
        'We built one shared place where the information is current and every step has a record.',
      ],
    },
    offer: {
      heading: 'What we do',
      items: [
        { title: 'For developers', text: 'Publish projects and update prices from one Excel file, choose who sees each project, and answer brokers faster with an assistant that uses only your data.' },
        { title: 'For brokerages', text: 'See prices and availability directly from the developer, register clients with a recorded time, and follow each deal and commission.' },
        { title: 'For both', text: 'Each company has its own private space, and its administrator decides what each employee can see and do.' },
      ],
    },
    values: {
      heading: 'What we believe in',
      items: [
        { title: 'Verified companies only', text: 'Our team checks the documents of every company before it joins.' },
        { title: 'No commission on sales', text: 'We earn from subscriptions and labelled promotion, not from your deals.' },
        { title: 'We stay neutral', text: 'We do not sell property and do not compete with the companies on the platform.' },
        { title: 'Your data is yours', text: 'We keep each company’s data separate and do not sell it.' },
      ],
    },
    cta: 'Do you want to know more?',
  },
  contact: {
    title: 'Contact Us',
    lead: 'Write to us about joining, a problem, a payment or your data. The answer goes to the email you write here.',
    fields: {
      fullName: 'Your Name',
      email: 'Your Email',
      phoneNumber: 'Phone (optional)',
      companyName: 'Company (optional)',
      topic: 'Subject',
      message: 'Your Message',
    },
    topics: {
      sales: 'Joining and plans',
      support: 'Technical help',
      billing: 'Payments and refunds',
      privacy: 'Privacy and personal data',
      complaint: 'Complaint or report',
      other: 'Something else',
    } satisfies Record<ContactTopic, string>,
    warning: 'Do not write passwords or card numbers.',
    privacy: 'We use what you write only to answer you. Read the',
    send: 'Send Message',
    sending: 'Sending…',
    sentTitle: 'We Have Your Message',
    sentText: 'We will answer by email. Your reference number is:',
    another: 'Send another message',
    notOpen: 'Messages from the site are not open yet.',
    details: 'Contact Details',
    detail: { legalName: 'Company', commercialRegisterNo: 'Commercial Register', taxCardNo: 'Tax Card', address: 'Address', email: 'Email', phone: 'Phone', whatsapp: 'WhatsApp' },
    errors: {
      required: 'This field is required.',
      tooLong: 'This is too long.',
      tooShort: 'Write at least 10 characters.',
      email: 'Enter a valid email address.',
    } satisfies Record<ContactErrorKey, string>,
  },
};

const ar: typeof en = {
  links: {
    label: 'الشركة والسياسات',
    policies: 'السياسات',
    about: 'إحنا مين',
    contact: 'تواصل معنا',
    signIn: 'تسجيل الدخول',
    back: 'رجوع',
    help: 'المساعدة والسياسات',
    privacyPolicy: 'سياسة الخصوصية',
    policy: policyLinks.ar,
  },
  policy: {
    updated: 'آخر تحديث',
    question: 'عندك سؤال عن السياسة دي؟',
  },
  consent: {
    before: 'لما تبعت الطلب ده، بتوافق على',
    and: 'وعلى',
    after: '.',
  },
  billing: {
    refunds: 'سياسة الاسترجاع والإلغاء',
    problem: 'مشكلة في الدفع؟ كلّمنا',
  },
  about: {
    title: 'إحنا مين',
    lead: 'يلا بروكر منصة بتجمع المطورين العقاريين في مصر وشركات التسويق العقاري الموثقة في مكان واحد.',
    problem: {
      heading: 'عملناها ليه',
      text: [
        'المطورين وشركات التسويق بيشتغلوا مع بعض كل يوم على جروبات واتساب وملفات Excel. فالأسعار بتبقى قديمة، ووحدات اتباعت لسه بتتعرض، ومحدش يقدر يثبت مين سجل العميل الأول.',
        'عشان كده عملنا مكان واحد للطرفين، معلوماته متحدثة وكل خطوة فيه متسجلة.',
      ],
    },
    offer: {
      heading: 'بنقدم إيه',
      items: [
        { title: 'للمطورين', text: 'انشر مشروعاتك وحدّث أسعارها من ملف Excel واحد، واختار مين يشوف كل مشروع، ورد على البروكرز أسرع بمساعد ذكي بيستخدم بياناتك إنت بس.' },
        { title: 'لشركات التسويق', text: 'شوف الأسعار والمتاح من المطور على طول، وسجّل عملاءك بوقت متسجل، وتابع كل صفقة وعمولة.' },
        { title: 'للطرفين', text: 'كل شركة ليها مساحتها الخاصة، ومديرها هو اللي بيحدد كل موظف يشوف إيه ويعمل إيه.' },
      ],
    },
    values: {
      heading: 'مبادئنا',
      items: [
        { title: 'شركات موثقة بس', text: 'فريقنا بيراجع مستندات كل شركة قبل ما تنضم.' },
        { title: 'مفيش عمولة على المبيعات', text: 'دخلنا من الاشتراكات والإعلانات اللي عليها علامة، مش من صفقاتك.' },
        { title: 'مش بننحاز لحد', text: 'مش بنبيع عقارات، ومش بننافس الشركات اللي على المنصة.' },
        { title: 'بياناتك بتاعتك', text: 'بيانات كل شركة معزولة عن غيرها، ومش بنبيعها.' },
      ],
    },
    cta: 'عايز تعرف أكتر؟',
  },
  contact: {
    title: 'تواصل معنا',
    lead: 'ابعتلنا عن الانضمام أو مشكلة أو دفع أو بياناتك. الرد هيوصلك على الإيميل اللي هتكتبه هنا.',
    fields: {
      fullName: 'اسمك',
      email: 'إيميلك',
      phoneNumber: 'رقم الموبايل (اختياري)',
      companyName: 'الشركة (اختياري)',
      topic: 'الموضوع',
      message: 'رسالتك',
    },
    topics: {
      sales: 'الانضمام والباقات',
      support: 'مشكلة في التطبيق أو الموقع',
      billing: 'المدفوعات والاسترجاع',
      privacy: 'الخصوصية والبيانات الشخصية',
      complaint: 'شكوى أو بلاغ',
      other: 'موضوع تاني',
    },
    warning: 'ماتكتبش كلمة سر أو رقم كارت.',
    privacy: 'بنستخدم اللي بتكتبه عشان نرد عليك بس. اقرا',
    send: 'ابعت الرسالة',
    sending: 'بنبعت…',
    sentTitle: 'استلمنا رسالتك',
    sentText: 'هنرد عليك على الإيميل. الرقم المرجعي بتاعك:',
    another: 'ابعت رسالة تانية',
    notOpen: 'إرسال الرسايل من الموقع مش متاح دلوقتي.',
    details: 'بيانات التواصل',
    detail: { legalName: 'الشركة', commercialRegisterNo: 'السجل التجاري', taxCardNo: 'البطاقة الضريبية', address: 'العنوان', email: 'الإيميل', phone: 'التليفون', whatsapp: 'واتساب' },
    errors: {
      required: 'لازم تكتب ده.',
      tooLong: 'الكلام أطول من المسموح.',
      tooShort: 'اكتب 10 حروف على الأقل.',
      email: 'اكتب إيميل صحيح.',
    },
  },
};

export const publicPagesCopy = { en, ar };
export type PublicPagesCopy = typeof en;
