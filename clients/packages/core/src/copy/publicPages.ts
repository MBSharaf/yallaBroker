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
    demo: 'This is a demo copy of the site, so it cannot send messages.',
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
    about: 'من نحن',
    contact: 'تواصل معنا',
    signIn: 'تسجيل الدخول',
    back: 'رجوع',
    help: 'المساعدة والسياسات',
    privacyPolicy: 'سياسة الخصوصية',
    policy: policyLinks.ar,
  },
  policy: {
    updated: 'آخر تحديث',
    question: 'هل لديك سؤال عن هذه السياسة؟',
  },
  consent: {
    before: 'بإرسال هذا الطلب، فأنت توافق على',
    and: 'وعلى',
    after: '.',
  },
  billing: {
    refunds: 'سياسة الاسترجاع والإلغاء',
    problem: 'مشكلة في عملية دفع؟ تواصل معنا',
  },
  about: {
    title: 'من نحن',
    lead: 'يلا بروكر منصة تجمع المطورين العقاريين في مصر وشركات التسويق العقاري الموثقة في مكان واحد.',
    problem: {
      heading: 'لماذا أنشأناها',
      text: [
        'يعمل المطورون وشركات التسويق معًا كل يوم عبر مجموعات واتساب وملفات Excel. فتصبح الأسعار قديمة، وتُعرض وحدات سبق بيعها، ولا يستطيع أحد إثبات من سجل العميل أولًا.',
        'لذلك أنشأنا مكانًا مشتركًا واحدًا، معلوماته محدّثة وكل خطوة فيه موثقة.',
      ],
    },
    offer: {
      heading: 'ماذا نقدم',
      items: [
        { title: 'للمطورين', text: 'انشر مشروعاتك وحدّث أسعارها من ملف Excel واحد، وحدد من يرى كل مشروع، ورد على الوسطاء أسرع بمساعد ذكي يستخدم بياناتك وحدك.' },
        { title: 'لشركات التسويق', text: 'اطلع على الأسعار والتوفر من المطور مباشرة، وسجّل العملاء بتوقيت موثق، وتابع كل صفقة وعمولة.' },
        { title: 'للطرفين', text: 'لكل شركة مساحة خاصة بها، ومديرها هو من يحدد ما يراه كل موظف وما يفعله.' },
      ],
    },
    values: {
      heading: 'بماذا نؤمن',
      items: [
        { title: 'شركات موثقة فقط', text: 'يراجع فريقنا مستندات كل شركة قبل انضمامها.' },
        { title: 'لا عمولة على المبيعات', text: 'دخلنا من الاشتراكات والترويج الموضح بعلامة، وليس من صفقاتك.' },
        { title: 'نبقى محايدين', text: 'لا نبيع عقارات، ولا ننافس الشركات الموجودة على المنصة.' },
        { title: 'بياناتك ملكك', text: 'نعزل بيانات كل شركة عن غيرها، ولا نبيعها.' },
      ],
    },
    cta: 'هل تريد معرفة المزيد؟',
  },
  contact: {
    title: 'تواصل معنا',
    lead: 'راسلنا بخصوص الانضمام أو مشكلة أو عملية دفع أو بياناتك. وسيصلك الرد على البريد الذي تكتبه هنا.',
    fields: {
      fullName: 'اسمك',
      email: 'بريدك الإلكتروني',
      phoneNumber: 'رقم الهاتف (اختياري)',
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
      other: 'موضوع آخر',
    },
    warning: 'لا تكتب كلمات مرور أو أرقام بطاقات.',
    privacy: 'نستخدم ما تكتبه للرد عليك فقط. اقرأ',
    send: 'إرسال الرسالة',
    sending: 'جارٍ الإرسال…',
    sentTitle: 'استلمنا رسالتك',
    sentText: 'سنرد عليك بالبريد الإلكتروني. رقمك المرجعي:',
    another: 'إرسال رسالة أخرى',
    demo: 'هذه نسخة تجريبية من الموقع، فلا يمكنها إرسال الرسائل.',
    details: 'بيانات التواصل',
    detail: { legalName: 'الشركة', commercialRegisterNo: 'السجل التجاري', taxCardNo: 'البطاقة الضريبية', address: 'العنوان', email: 'البريد الإلكتروني', phone: 'الهاتف', whatsapp: 'واتساب' },
    errors: {
      required: 'هذا الحقل مطلوب.',
      tooLong: 'النص أطول من المسموح.',
      tooShort: 'اكتب 10 أحرف على الأقل.',
      email: 'أدخل بريدًا إلكترونيًا صحيحًا.',
    },
  },
};

export const publicPagesCopy = { en, ar };
export type PublicPagesCopy = typeof en;
