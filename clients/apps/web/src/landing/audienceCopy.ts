const ar = {
  note: 'الشاشات في الصفحة دي أمثلة، والأسماء والأرقام اللي فيها مش حقيقية.',
  developers: {
    title: 'كل مشروعاتك [قدامك في شاشة]',
    lead: 'وحداتك وأسعارك وعملاؤك وعمولاتك. وانت اللي تحدد مين يشوف إيه.',
    call: 'اطلب مكالمة',
    prices: 'شوف الأسعار',
    picture: 'لوحة المطور',
    features: {
      import: {
        title: 'غيّر كل الأسعار|من ملف واحد',
        text: 'ارفع ملف Excel بتاعك زي ما هو، وراجع كل تغيير قبل ما تأكد.',
        checks: ['السعر القديم جنب الجديد', 'تنبيه لو وحدة مباعة رجعت متاحة في الملف', 'مفيش حاجة بتتغير من غير موافقتك'],
        picture: 'مراجعة تغييرات الأسعار',
      },
      assistant: {
        title: 'مساعد بيرد|من بياناتك انت',
        text: 'البروكر يسأل، والمساعد يرد بالسعر والعمولة والمتاح. ولو الموضوع جد، يحوّله لموظف.',
        checks: ['كل مطور ليه مساعد لوحده', 'كل رسالة مكتوب مين اللي رد فيها', 'تعلّمه أي إجابة ناقصة'],
        picture: 'محادثة بين بروكر والمساعد',
      },
      clients: {
        title: 'كل عميل|بوقته وصاحبه',
        text: 'تشوف مين سجل العميل وإمتى، وتقبل أو ترفض أو تطلب تحديث.',
        checks: ['إيصال ثابت لكل عميل', 'متابعة من أول تواصل لحد البيع', 'العمولة المستحقة والمدفوعة'],
        picture: 'قايمة العملاء المسجلين',
      },
    },
    steps: [
      { title: 'نكلمك', text: 'مكالمة قصيرة نفهم فيها شغلك ونوريك النظام.' },
      { title: 'نفتح حسابك', text: 'بنراجع بيانات شركتك، وعادةً بنرد في أقل من 24 ساعة.' },
      { title: 'ارفع مشروعك', text: 'ملف Excel واحد، والمبنى والوحدات يظهروا.' },
    ],
  },
  brokerages: {
    title: 'السعر الحقيقي، [وعميلك باسمك]',
    lead: 'أسعار ووحدات من المطورين مباشرة، وإيصال يثبت مين سجل العميل الأول.',
    register: 'سجّل شركتك مجانًا',
    prices: 'شوف الباقات',
    picture: 'تفاصيل وحدة',
    commission: {
      title: 'عمولتك معروفة|من الأول',
      text: 'تشوف عمولة كل وحدة قبل ما تعرضها، وتتابع المستحق واللي وصلك.',
      checks: ['المطور بيدفعلك مباشرة', 'إحنا مابناخدش أي نسبة', 'تعرف كل بروكر جاب قد إيه'],
      picture: 'ملخص العمولات',
    },
    steps: [
      { title: 'سجّل شركتك', text: 'اسم الشركة وبياناتك.' },
      { title: 'نراجع الطلب', text: 'عادةً في أقل من 24 ساعة.' },
      { title: 'ابدأ اشتغل', text: 'تدخل على كل الأسعار، وتضيف فريقك.' },
    ],
    free: {
      title: 'ابدأ بالباقة المجانية',
      text: 'كل الأسعار والوحدات، والمساعد، وتسجيل العملاء بإيصال.',
      start: 'ابدأ مجانًا',
    },
  },
};

const en: typeof ar = {
  note: 'The screens on this page are examples. The names and numbers in them are not real.',
  developers: {
    title: 'All your projects [on one screen]',
    lead: 'Your units, prices, clients and commissions. You decide who sees what.',
    call: 'Request a call',
    prices: 'See prices',
    picture: 'The developer’s dashboard',
    features: {
      import: {
        title: 'Change every price|from one file',
        text: 'Upload your Excel file as it is and check every change before you confirm.',
        checks: ['The old price next to the new one', 'A warning if a sold unit comes back as available', 'Nothing changes without your approval'],
        picture: 'Checking price changes',
      },
      assistant: {
        title: 'An assistant that uses|your own data',
        text: 'Brokers ask, and it answers with price, commission and availability. When it is serious, it passes the chat to a person.',
        checks: ['Each developer has a separate assistant', 'Every message shows who answered', 'Teach it any answer it is missing'],
        picture: 'A broker chatting with the assistant',
      },
      clients: {
        title: 'Every client|with a time and an owner',
        text: 'See who registered the client and when, then accept, reject or ask for an update.',
        checks: ['A fixed receipt for each client', 'Follow-up from first contact to sale', 'Commission due and paid'],
        picture: 'The list of registered clients',
      },
    },
    steps: [
      { title: 'We call you', text: 'A short call to understand your work and show you the system.' },
      { title: 'We open your account', text: 'We review your company, usually in less than 24 hours.' },
      { title: 'Upload your project', text: 'One Excel file, and the building and units appear.' },
    ],
  },
  brokerages: {
    title: 'The real price. [Your own client]',
    lead: 'Prices and units straight from developers, and a receipt that proves who registered the client first.',
    register: 'Register for free',
    prices: 'See plans',
    picture: 'Unit details',
    commission: {
      title: 'Know your commission|from the start',
      text: 'See the commission on each unit before you offer it, then follow what is due and what you received.',
      checks: ['The developer pays you directly', 'We take no share', 'See what each broker brought in'],
      picture: 'Commission summary',
    },
    steps: [
      { title: 'Register your company', text: 'Company name and your details.' },
      { title: 'We review it', text: 'Usually in less than 24 hours.' },
      { title: 'Start working', text: 'Open every price and add your team.' },
    ],
    free: {
      title: 'Start with the free plan',
      text: 'All prices and units, the assistant, and client receipts.',
      start: 'Start free',
    },
  },
};

export const audienceCopy = { ar, en };
