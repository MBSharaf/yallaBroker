import type { Icon } from '@yallabroker/ui/icons';
import { BotChat, Building2, Clock, Eye, Handshake, Lock, Scale, ShieldCheck, Tag, Wallet } from '@yallabroker/ui/icons';

interface Point {
  icon: Icon;
  title: string;
  text: string;
}
interface Path extends Point {
  points: Point[];
}

const ar = {
  title: 'المطور وشركة|التسويق في|[مكان واحد]',
  lead: 'أسعار حقيقية، ومساعد يرد على البروكرز، وإيصال بالثانية لكل عميل. من غير 200 جروب واتساب.',
  call: 'اطلب مكالمة',
  startFree: 'شركة تسويق؟ ابدأ مجانًا',
  unit: { state: 'متاحة دلوقتي', price: '8,350,000', text: '3 غرف، الدور 5' },
  promises: [
    { icon: Scale, text: 'مابنبيعش عقارات' },
    { icon: Wallet, text: 'مابناخدش عمولة' },
    { icon: ShieldCheck, text: 'بنراجع كل شركة' },
    { icon: Lock, text: 'بياناتك معزولة' },
  ],
  facts: [
    ['0%', 'عمولة على البيع'],
    ['24', 'ساعة لمراجعة شركتك'],
    ['5', 'موظفين مجانًا لشركة التسويق'],
    ['48', 'ساعة بدري لشركات VIP'],
  ] as [string, string][],
  problem: {
    title: 'رسايل الواتساب كتير،|واللي يهمك [قليل جدًا]',
    text: 'المطور عنده ممكن 200 جروب و1,000 رسالة في اليوم، واللي فيهم شغل بجد حوالي 10. يلا بروكر بيوصّلك الـ10 دول بس.',
    checks: ['المساعد يرد على الأسئلة المتكررة', 'البروكر الجاد بس يوصل لموظف', 'السعر يتغير عند الكل في نفس اللحظة'],
    messages: [
      ['+20 جروب، 09:12', 'حد عنده 3 غرف في التجمع؟'],
      ['مبيعات أكتوبر', 'السعر ده لسه شغال؟'],
      ['وسطاء القاهرة', 'ابعتولي البروشور تاني'],
      ['جروب الساحل', 'الوحدة دي اتباعت امبارح يا جماعة'],
      ['شركات التسويق', 'العميل ده بتاعي، سجلته الأول'],
      ['+8 جروبات', 'مين المسؤول عن المشروع؟'],
      ['مبيعات الشيخ زايد', 'صباح الخير'],
    ] as [string, string][],
  },
  pillars: {
    title: 'كل اللي بين المطور|وشركة التسويق، [أوضح]',
    items: [
      { icon: Tag, title: 'أسعار حقيقية', text: 'السعر والحالة من المطور مباشرة' },
      { icon: BotChat, title: 'مساعد بيرد', text: 'يرد على البروكر من بيانات المشروع، ليل ونهار' },
      { icon: Clock, title: 'إيصال بالثانية', text: 'وقت التسجيل ثابت، فمفيش خلاف على مين الأول' },
      { icon: Wallet, title: 'عمولة واضحة', text: 'المستحق والمدفوع قدام الطرفين' },
    ] as Point[],
  },
  paths: {
    title: 'شغلك إيه؟ [اختار طريقك]',
    lead: 'نفس المنصة، بس كل طرف يشوف اللي يخصه.',
    more: 'اعرف أكتر',
    start: 'ابدأ مجانًا',
    developer: {
      icon: Building2,
      title: 'مطور عقاري',
      text: 'عندك مشروعات وعايز بروكرز جادين',
      points: [
        { icon: Building2, title: 'كل وحداتك في مبنى واحد', text: 'تعرف المتاح والمحجوز والمباع من نظرة' },
        { icon: Eye, title: 'انت اللي تتحكم في السعر', text: 'تحدد مين يشوفه، وتغيره عند الكل مرة واحدة' },
        { icon: BotChat, title: 'المساعد يرد بدالك', text: 'ويحوّل الجاد بس لموظف عندك' },
      ],
    } as Path,
    brokerage: {
      icon: Handshake,
      title: 'شركة تسويق',
      text: 'عندك عملاء وعايز أسعار مضمونة',
      points: [
        { icon: Tag, title: 'أسعار من المطور نفسه', text: 'كل المطورين في مكان واحد' },
        { icon: Clock, title: 'عميلك باسمك', text: 'إيصال بالثانية يثبت إنك الأول' },
        { icon: Wallet, title: 'عمولتك قدامك', text: 'تعرفها قبل ما تعرض الوحدة' },
      ],
    } as Path,
  },
  phone: {
    title: 'شغلك كله|[من موبايلك]',
    text: 'اسأل المساعد عن أي وحدة وانت في العربية، وخد السعر والعمولة في ثواني. وسجّل عميلك قبل ما تنزل.',
    checks: ['إيه المتاح 3 غرف؟', 'العمولة كام؟ والتسليم إمتى؟', 'سجّل العميل ده باسمي'],
    picture: 'محادثة مع مساعد المطور على الموبايل',
  },
  prices: { title: 'أسعار [واضحة]', text: 'اشتراك شهري ثابت، و0% عمولة على البيع.' },
  questions: {
    title: 'أسئلة|[بتتسأل كتير]',
    text: 'مالقيتش سؤالك؟ كلمنا على الواتساب.',
    all: 'كل الأسئلة',
  },
};

const en: typeof ar = {
  title: 'Developers and|brokerages in|[one place]',
  lead: 'Real prices, an assistant that answers brokers, and a receipt to the second for every client. Without 200 WhatsApp groups.',
  call: 'Request a call',
  startFree: 'Brokerage? Start free',
  unit: { state: 'Available now', price: '8,350,000', text: '3 bedrooms, floor 5' },
  promises: [
    { icon: Scale, text: 'We sell no property' },
    { icon: Wallet, text: 'We take no commission' },
    { icon: ShieldCheck, text: 'Every company is reviewed' },
    { icon: Lock, text: 'Your data is kept apart' },
  ],
  facts: [
    ['0%', 'commission on sales'],
    ['24', 'hours to review you'],
    ['5', 'free staff for brokerages'],
    ['48', 'hours early for VIP'],
  ],
  problem: {
    title: 'Many WhatsApp messages,|[few that matter]',
    text: 'A developer can have 200 groups and 1,000 messages a day, and only about 10 are real business. YallaBroker brings you those 10.',
    checks: ['The assistant answers repeated questions', 'Only serious brokers reach your staff', 'Prices change for everyone at once'],
    messages: [
      ['+20 groups, 09:12', 'Anyone with 3 bedrooms in New Cairo?'],
      ['October sales', 'Is this price still valid?'],
      ['Cairo brokers', 'Send me the brochure again'],
      ['North Coast group', 'That unit was sold yesterday'],
      ['Brokerages', 'This client is mine, I was first'],
      ['+8 groups', 'Who handles this project?'],
      ['Sheikh Zayed sales', 'Good morning'],
    ],
  },
  pillars: {
    title: 'Everything between developer|and brokerage, [clearer]',
    items: [
      { icon: Tag, title: 'Real prices', text: 'Price and status straight from the developer' },
      { icon: BotChat, title: 'An assistant that answers', text: 'Answers brokers from the project’s data, day and night' },
      { icon: Clock, title: 'A receipt to the second', text: 'The time is fixed, so nobody argues over who was first' },
      { icon: Wallet, title: 'Clear commission', text: 'Both sides see what is due and what is paid' },
    ],
  },
  paths: {
    title: 'What do you do? [Pick your path]',
    lead: 'One platform, and each side sees what it needs.',
    more: 'Learn more',
    start: 'Start free',
    developer: {
      icon: Building2,
      title: 'Developer',
      text: 'You have projects and want serious brokers',
      points: [
        { icon: Building2, title: 'All your units in one building', text: 'See available, reserved and sold at a glance' },
        { icon: Eye, title: 'You control the price', text: 'Choose who sees it and change it for all at once' },
        { icon: BotChat, title: 'The assistant replies for you', text: 'And passes only serious brokers to your staff' },
      ],
    },
    brokerage: {
      icon: Handshake,
      title: 'Brokerage',
      text: 'You have clients and need prices you can trust',
      points: [
        { icon: Tag, title: 'Prices from the developer', text: 'Every developer in one place' },
        { icon: Clock, title: 'Your client stays yours', text: 'A receipt to the second proves you were first' },
        { icon: Wallet, title: 'Your commission, up front', text: 'You know it before you offer the unit' },
      ],
    },
  },
  phone: {
    title: 'All your work|[from your phone]',
    text: 'Ask about any unit on the way to a meeting and get the price and commission in seconds. Register your client before you arrive.',
    checks: ['Which 3-bedroom units are left?', 'What is the commission? And handover?', 'Register this client for me'],
    picture: 'A chat with the developer’s assistant on a phone',
  },
  prices: { title: 'Clear [prices]', text: 'A fixed monthly subscription and 0% commission on sales.' },
  questions: { title: 'Questions|[people ask]', text: 'Not here? Chat with us on WhatsApp.', all: 'All questions' },
};

export const homeCopy = { ar, en };
