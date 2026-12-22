import type { PolicyCopy } from './types';

/** Every statement here describes what the product does today. Change the text when the product changes. */
export const privacyPolicy: PolicyCopy = {
  en: {
    title: 'Privacy Policy',
    summary:
      'We collect only the data that the platform needs to verify companies and run their work. We do not sell it, and we do not use it for advertising outside the platform.',
    sections: [
      {
        heading: 'Who this policy covers',
        text: [
          'YallaBroker is a platform for real estate developers and brokerage companies. This policy covers our website, our mobile app and the people who use them on behalf of a company.',
          'We decide how account, verification and payment data is used. For the clients, leads and deals that a company records on the platform, that company decides, and we process the data on its behalf.',
        ],
      },
      {
        heading: 'The data we collect',
        items: [
          'Company data: legal name, commercial register number, tax card number, GOEIC registry number where it applies, address, phone and email.',
          'Verification documents that the company uploads.',
          'Account data: name, email, role and permissions. We store passwords only as a one-way hash, so we cannot read them.',
          'Sign-in and security data: IP address, device or browser type, and the times and results of sign-ins.',
          'Work data that companies add: projects, units, prices, leads, deals, commissions, chat messages and files.',
          'Client data that a brokerage registers: the client’s name and phone number, and an email or budget if the brokerage adds them.',
          'Payment records: plan, amount, currency, date and result. Card details are entered on the Paymob payment page. We do not receive or store them.',
          'Messages that you send us through the contact page.',
        ],
      },
      {
        heading: 'Why we use it',
        items: [
          'To verify that companies are real and licensed.',
          'To run the service: accounts, listings, lead registration, chat, reports and notifications.',
          'To take payments, activate plans and keep accounting records.',
          'To protect accounts, find misuse and keep a record of important changes.',
          'To answer your questions and complaints.',
          'To meet our legal duties.',
        ],
      },
      {
        heading: 'Who can see it',
        items: [
          'Your own company, according to the permissions its administrator gives to each employee.',
          'The other company in a deal or a chat. When a brokerage registers a client with a developer, that developer sees the client’s details.',
          'Our verification and support team, when their work needs it. Only our verification team can open verification documents.',
          'Paymob, to process payments.',
          'Companies that provide our hosting, file storage and email, so that the service can work.',
          'The notification services of Expo, Apple and Google, if you turn on notifications in the mobile app.',
          'An authority or a court, when the law requires it.',
        ],
        text: ['We do not sell personal data.'],
      },
      {
        heading: 'The AI assistant',
        text: [
          'Each developer has its own assistant, which works only with that developer’s data. The chat always shows when a reply comes from the assistant.',
          'A developer can connect the assistant to an automation system that it chooses. In that case, the messages of that chat are sent to the developer’s system. Do not write card numbers, passwords or identity numbers in a chat.',
        ],
      },
      {
        heading: 'How long we keep it',
        text: [
          'We keep data for as long as the company’s account is active. After that, we keep only what tax, accounting, dispute or other legal duties require, and for as long as they require it.',
          'The log of important changes cannot be edited or erased, because it protects the rights of all the companies involved.',
        ],
      },
      {
        heading: 'How we protect it',
        items: [
          'Each company’s data is separated from the others in the application and in the database.',
          'Documents are stored privately and open only through links that expire after a short time.',
          'Accounts lock after repeated failed sign-ins, and two-step sign-in is available to every user.',
        ],
        text: [
          'No system is free of risk. If a breach affects personal data, we notify the competent authority and the people affected, as the law requires.',
        ],
      },
      {
        heading: 'Your rights',
        text: ['Under the Egyptian Personal Data Protection Law (No. 151 of 2020), you can ask us to:'],
        items: [
          'Tell you what personal data we hold about you and give you access to it.',
          'Correct or update it.',
          'Delete it or limit how we use it, unless the law requires us to keep it.',
          'Stop a use that depends on your consent.',
        ],
      },
      {
        heading: 'How to use your rights',
        text: [
          'Write to us through the contact page and choose “Privacy and personal data”. We may ask you to prove your identity first. If a brokerage registered you as a client, we may pass your request to that company.',
          'You can also complain to the Personal Data Protection Center in Egypt.',
        ],
      },
      {
        heading: 'Children',
        text: ['The platform is for companies and their employees. It is not for anyone under 18.'],
      },
      {
        heading: 'Changes to this policy',
        text: ['We publish every change on this page with a new date. We tell companies on the platform about important changes.'],
      },
    ],
  },
  ar: {
    title: 'سياسة الخصوصية',
    summary:
      'نجمع البيانات التي تحتاجها المنصة لتوثيق الشركات وتشغيل عملها فقط. لا نبيعها، ولا نستخدمها في إعلانات خارج المنصة.',
    sections: [
      {
        heading: 'من تشملهم هذه السياسة',
        text: [
          'يلا بروكر منصة لشركات التطوير العقاري وشركات التسويق العقاري. تشمل هذه السياسة موقعنا وتطبيق الموبايل، وكل من يستخدمهما نيابة عن شركة.',
          'نحن من يحدد طريقة استخدام بيانات الحسابات والتوثيق والدفع. أما العملاء والصفقات التي تسجلها شركة على المنصة، فالشركة هي من يحدد استخدام بياناتها، ونحن نعالجها نيابة عنها.',
        ],
      },
      {
        heading: 'البيانات التي نجمعها',
        items: [
          'بيانات الشركة: الاسم القانوني، ورقم السجل التجاري، ورقم البطاقة الضريبية، ورقم القيد في سجل GOEIC عند الحاجة، والعنوان والهاتف والبريد.',
          'مستندات التوثيق التي ترفعها الشركة.',
          'بيانات الحساب: الاسم والبريد والدور والصلاحيات. نحفظ كلمة المرور مشفّرة في اتجاه واحد، فلا يمكننا قراءتها.',
          'بيانات الدخول والأمان: عنوان IP، ونوع الجهاز أو المتصفح، ومواعيد محاولات الدخول ونتائجها.',
          'بيانات العمل التي تضيفها الشركات: المشروعات والوحدات والأسعار والعملاء والصفقات والعمولات والمحادثات والملفات.',
          'بيانات العميل التي تسجلها شركة التسويق: اسمه ورقم هاتفه، وبريده أو ميزانيته إن أضافتهما.',
          'سجلات الدفع: الباقة والمبلغ والعملة والتاريخ والنتيجة. تُكتب بيانات البطاقة في صفحة الدفع الخاصة بـ Paymob، ولا تصل إلينا ولا نحفظها.',
          'الرسائل التي ترسلها إلينا من صفحة «تواصل معنا».',
        ],
      },
      {
        heading: 'لماذا نستخدمها',
        items: [
          'للتأكد من أن الشركات حقيقية ومرخصة.',
          'لتشغيل الخدمة: الحسابات، وعرض المشروعات، وتسجيل العملاء، والمحادثات، والتقارير، والإشعارات.',
          'لتحصيل المدفوعات وتفعيل الباقات وحفظ السجلات المحاسبية.',
          'لحماية الحسابات، وكشف إساءة الاستخدام، وتوثيق التغييرات المهمة.',
          'للرد على أسئلتك وشكاواك.',
          'للوفاء بالتزاماتنا القانونية.',
        ],
      },
      {
        heading: 'من يمكنه الاطلاع عليها',
        items: [
          'شركتك، حسب الصلاحيات التي يمنحها مديرها لكل موظف.',
          'الشركة الأخرى في الصفقة أو المحادثة. عندما تسجل شركة تسويق عميلًا لدى مطور، يرى هذا المطور بيانات العميل.',
          'فريق التوثيق والدعم لدينا عندما يحتاج عمله ذلك. ولا يفتح مستندات التوثيق إلا فريق التوثيق.',
          'شركة Paymob، لتنفيذ عمليات الدفع.',
          'الشركات التي توفر لنا الاستضافة وتخزين الملفات والبريد الإلكتروني، حتى تعمل الخدمة.',
          'خدمات الإشعارات لدى Expo وApple وGoogle، إذا فعّلت الإشعارات في تطبيق الموبايل.',
          'جهة رسمية أو محكمة، إذا ألزمنا القانون بذلك.',
        ],
        text: ['لا نبيع البيانات الشخصية.'],
      },
      {
        heading: 'المساعد الذكي',
        text: [
          'لكل مطور مساعد خاص به، يعمل ببيانات هذا المطور فقط. وتوضح المحادثة دائمًا أن الرد من المساعد الذكي.',
          'يمكن للمطور ربط المساعد بنظام آلي يختاره هو. وفي هذه الحالة تُرسل رسائل المحادثة إلى نظام المطور. لا تكتب أرقام بطاقات أو كلمات مرور أو أرقام هوية في المحادثات.',
        ],
      },
      {
        heading: 'مدة الاحتفاظ بها',
        text: [
          'نحتفظ بالبيانات طوال فترة نشاط حساب الشركة. وبعدها نحتفظ فقط بما تتطلبه الالتزامات الضريبية والمحاسبية والقانونية وتسوية النزاعات، وللمدة التي تتطلبها.',
          'لا يمكن تعديل سجل التغييرات المهمة أو مسحه، لأنه يحمي حقوق كل الشركات.',
        ],
      },
      {
        heading: 'كيف نحميها',
        items: [
          'بيانات كل شركة معزولة عن غيرها في التطبيق وفي قاعدة البيانات.',
          'المستندات محفوظة بشكل خاص، ولا تُفتح إلا بروابط تنتهي صلاحيتها بعد وقت قصير.',
          'يُقفل الحساب بعد تكرار محاولات الدخول الفاشلة، والدخول بخطوتين متاح لكل مستخدم.',
        ],
        text: ['لا يوجد نظام خالٍ من المخاطر. إذا حدث اختراق يمس بيانات شخصية، نبلغ الجهة المختصة والأشخاص المتأثرين كما يحدد القانون.'],
      },
      {
        heading: 'حقوقك',
        text: ['وفقًا لقانون حماية البيانات الشخصية المصري رقم 151 لسنة 2020، يمكنك أن تطلب منا:'],
        items: [
          'معرفة البيانات الشخصية التي لدينا عنك والاطلاع عليها.',
          'تصحيحها أو تحديثها.',
          'حذفها أو تقييد استخدامها، ما لم يلزمنا القانون بالاحتفاظ بها.',
          'إيقاف أي استخدام يعتمد على موافقتك.',
        ],
      },
      {
        heading: 'كيف تستخدم حقوقك',
        text: [
          'راسلنا من صفحة «تواصل معنا» واختر «الخصوصية والبيانات الشخصية». قد نطلب منك إثبات هويتك أولًا. وإذا كانت شركة تسويق هي التي سجلتك كعميل، فقد نحوّل طلبك إليها.',
          'يمكنك أيضًا تقديم شكوى إلى مركز حماية البيانات الشخصية في مصر.',
        ],
      },
      {
        heading: 'الأطفال',
        text: ['المنصة مخصصة للشركات وموظفيها، وليست لمن هم أقل من 18 سنة.'],
      },
      {
        heading: 'تغيير هذه السياسة',
        text: ['ننشر أي تغيير في هذه الصفحة بتاريخ جديد، ونبلغ الشركات على المنصة بالتغييرات المهمة.'],
      },
    ],
  },
};
