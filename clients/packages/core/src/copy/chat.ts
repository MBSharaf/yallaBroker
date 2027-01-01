import type { Locale } from '../errors';
import { countAr } from '../format';
import { systemNoticeText } from './serverTexts';

export interface ChatCopy {
  navLabel: string;
  dashboardNavLabel: string;
  agentSettingsNavLabel: string;
  title: string;
  subtitle: string;
  searchPlaceholder: string;
  newChatButton: string;
  pickDeveloperLabel: string;
  startConversationAction: string;
  emptyListTitle: string;
  emptyListBody: string;
  selectConversationPrompt: string;
  states: {
    aiActive: string;
    waitingForHuman: string;
    humanActive: string;
    closed: string;
    archived: string;
  };
  filters: {
    all: string;
    aiActive: string;
    waiting: string;
    humanActive: string;
    closed: string;
  };
  identity: {
    aiBanner: string;
    waitingBanner: string;
    humanBanner: (employeeName: string) => string;
    closedBanner: string;
    aiBadge: string;
    humanBadge: string;
    brokerBadge: string;
    systemBadge: string;
  };
  actions: {
    send: string;
    attachFile: string;
    removeAttachment: string;
    voiceNote: string;
    recordingVoice: string;
    stopVoice: string;
    requestHuman: string;
    takeover: string;
    handbackToAi: string;
    closeChat: string;
    archiveChat: string;
    openProject: string;
    retry: string;
  };
  composerPlaceholder: string;
  developerTakeoverNotice: string;
  join: { title: string; text: (employeeName: string) => string; back: string; confirm: string; cancel: string };
  waiting: {
    title: string;
    text: (broker: string, company: string) => string;
    /** The other chats that wait as well. */
    more: (count: number) => string;
    open: string;
    later: string;
  };
  /** Who answers now, in one short line. */
  answers: { assistant: string; waiting: string; employee: (name: string) => string };
  newMessages: string;
  unread: (count: number) => string;
  emptyThread: string;
  typingText: (name: string) => string;
  sending: string;
  notSent: string;
  contextPanel: {
    title: string;
    projectLabel: string;
    unitLabel: string;
    brokerLabel: string;
    brokerageLabel: string;
    developerLabel: string;
    takeoverHistoryTitle: string;
    noTakeovers: string;
    sharedFilesTitle: string;
    noFiles: string;
    ongoing: string;
  };
  dashboard: {
    title: string;
    subtitle: string;
    aiActiveKpi: string;
    waitingHumanKpi: string;
    humanActiveKpi: string;
    new24hKpi: string;
    webhookHealthTitle: string;
    succeeded24h: string;
    retrying: string;
    deadLetter: string;
    attentionQueueTitle: string;
    attentionQueueEmpty: string;
    openSettings: string;
    openInbox: string;
    takeoverNow: string;
  };
  agentSettings: {
    title: string;
    subtitle: string;
    displayNameEn: string;
    displayNameAr: string;
    enabledLabel: string;
    sandboxBadge: string;
    sandboxLabel: string;
    sandboxHint: string;
    webhookUrlLabel: string;
    timeoutLabel: string;
    maxRetriesLabel: string;
    escalationKeywordsLabel: string;
    saveButton: string;
    savedToast: string;
    credentialsTitle: string;
    agentKeyLabel: string;
    rotateButton: string;
    secretOnceWarning: string;
    deliveriesTitle: string;
    deliveriesEmpty: string;
    replayButton: string;
    replayedToast: string;
    deliveryColumns: { event: string; status: string; response: string; attempts: string; time: string; action: string };
    deliveryStatuses: { succeeded: string; deadLetter: string; retrying: string; failed: string; pending: string };
  };
}

const EN: ChatCopy = {
  navLabel: 'Messages',
  dashboardNavLabel: 'Assistant performance',
  agentSettingsNavLabel: 'Assistant settings',
  title: 'Messages',
  subtitle: 'The company assistant answers at once. An employee can take over at any time.',
  searchPlaceholder: 'Search conversations, developers, or projects…',
  newChatButton: 'New chat',
  pickDeveloperLabel: 'Select an approved developer',
  startConversationAction: 'Start conversation',
  emptyListTitle: 'No conversations yet',
  emptyListBody: 'Start a conversation with any approved developer from here or from a project page.',
  selectConversationPrompt: 'Choose a conversation from the list to view messages and live status.',
  states: {
    aiActive: 'Assistant',
    waitingForHuman: 'Needs a reply',
    humanActive: 'With an employee',
    closed: 'Closed',
    archived: 'Archived',
  },
  filters: {
    all: 'All',
    aiActive: 'Assistant',
    waiting: 'Needs a reply',
    humanActive: 'With an employee',
    closed: 'Closed',
  },
  identity: {
    aiBanner: 'The company’s automated assistant is answering. It only sees the units you are allowed to see.',
    waitingBanner: 'The assistant is waiting for an employee to answer.',
    humanBanner: (name) => `${name} took over this chat. The assistant has stopped answering.`,
    closedBanner: 'This conversation is closed.',
    aiBadge: 'Automated assistant',
    humanBadge: 'Employee',
    brokerBadge: 'Broker',
    systemBadge: 'System',
  },
  actions: {
    send: 'Send',
    attachFile: 'Attach file',
    removeAttachment: 'Remove attachment',
    voiceNote: 'Voice note',
    recordingVoice: 'Recording voice note…',
    stopVoice: 'Send voice',
    requestHuman: 'Talk to an employee',
    takeover: 'Take over the chat',
    handbackToAi: 'Return to the assistant',
    closeChat: 'Close chat',
    archiveChat: 'Archive',
    openProject: 'Open project',
    retry: 'Try again',
  },
  composerPlaceholder: 'Type a message…',
  developerTakeoverNotice: 'Take over the chat first to reply. The assistant will stop answering.',
  join: {
    title: 'You are joining this chat',
    text: (name) => `The broker sees that ${name} joined. The assistant stops, and you answer from now on.`,
    back: 'When you finish, press "Return to the assistant" and it goes on by itself.',
    confirm: 'Join the chat',
    cancel: 'Not now',
  },
  waiting: {
    title: 'The assistant needs an employee',
    text: (broker, company) => `${broker} from ${company} is waiting for an answer.`,
    more: (count) => (count === 1 ? 'One more chat is waiting.' : `${count} more chats are waiting.`),
    open: 'Open the chat',
    later: 'Later',
  },
  answers: { assistant: 'The assistant is answering', waiting: 'Waiting for an employee', employee: (name) => `${name} is answering` },
  newMessages: 'New messages',
  unread: (count) => (count === 1 ? '1 new message' : `${count} new messages`),
  emptyThread: 'No messages yet. Write the first one.',
  typingText: (name) => `${name} is typing…`,
  sending: 'Sending…',
  notSent: 'Not sent',
  contextPanel: {
    title: 'About this chat',
    projectLabel: 'Project',
    unitLabel: 'Unit',
    brokerLabel: 'Broker',
    brokerageLabel: 'Brokerage',
    developerLabel: 'Developer',
    takeoverHistoryTitle: 'Which employees answered?',
    noTakeovers: 'Only the assistant has answered so far.',
    sharedFilesTitle: 'Files',
    noFiles: 'No files yet.',
    ongoing: 'Answering now',
  },
  dashboard: {
    title: 'Assistant performance',
    subtitle: 'The assistant answers from your project data and hands the chat to you when it needs an employee.',
    aiActiveKpi: 'Chats with the assistant',
    waitingHumanKpi: 'Need your reply',
    humanActiveKpi: 'With an employee',
    new24hKpi: 'New today',
    webhookHealthTitle: 'Your own assistant',
    succeeded24h: 'Messages delivered today',
    retrying: 'Trying again',
    deadLetter: 'Not delivered',
    attentionQueueTitle: 'The assistant is waiting for you',
    attentionQueueEmpty: 'No chats are waiting. The assistant is doing well.',
    openSettings: 'Assistant settings',
    openInbox: 'Open the chats',
    takeoverNow: 'Take over',
  },
  agentSettings: {
    title: 'Assistant settings',
    subtitle: 'Its name, when it answers, and when it hands the chat to an employee.',
    displayNameEn: 'Assistant name (English)',
    displayNameAr: 'Assistant name (Arabic)',
    enabledLabel: 'The assistant answers brokers by itself',
    sandboxBadge: 'Platform assistant',
    sandboxLabel: 'Use the ready platform assistant',
    sandboxHint: 'It answers from your units and prices, and mentions VIP units only to those allowed to see them. Turn it off only if your technical team has its own assistant.',
    webhookUrlLabel: 'The address of your own assistant (HTTPS)',
    timeoutLabel: 'Longest wait for an answer (seconds)',
    maxRetriesLabel: 'How many times to try again',
    escalationKeywordsLabel: 'Words that hand the chat to an employee (separated by commas)',
    saveButton: 'Save settings',
    savedToast: 'Saved.',
    credentialsTitle: 'Connection key for your technical team',
    agentKeyLabel: 'Assistant ID',
    rotateButton: 'Make a new key',
    secretOnceWarning: 'Copy this key now. We will not show it again.',
    deliveriesTitle: 'Messages sent to your own assistant',
    deliveriesEmpty: 'No messages have been sent yet.',
    replayButton: 'Send again',
    replayedToast: 'Sent again.',
    deliveryColumns: { event: 'Event', status: 'Status', response: 'Answer and time', attempts: 'Attempts', time: 'Time', action: 'Action' },
    deliveryStatuses: { succeeded: 'Succeeded', deadLetter: 'Not delivered', retrying: 'Retrying', failed: 'Failed', pending: 'Pending' },
  },
};

const AR: ChatCopy = {
  navLabel: 'المحادثات',
  dashboardNavLabel: 'أداء المساعد',
  agentSettingsNavLabel: 'إعدادات المساعد',
  title: 'المحادثات',
  subtitle: 'مساعد الشركة بيرد فورًا، والموظف يقدر يستلم في أي وقت.',
  searchPlaceholder: 'دور باسم الشركة أو المشروع',
  newChatButton: 'محادثة جديدة',
  pickDeveloperLabel: 'اختار المطور',
  startConversationAction: 'ابدأ المحادثة',
  emptyListTitle: 'مفيش محادثات هنا',
  emptyListBody: 'ابدأ محادثة من هنا، أو من صفحة أي مشروع.',
  selectConversationPrompt: 'اختار محادثة من القائمة.',
  states: {
    aiActive: 'المساعد',
    waitingForHuman: 'محتاجة رد',
    humanActive: 'مع موظف',
    closed: 'خلصت',
    archived: 'في الأرشيف',
  },
  filters: {
    all: 'الكل',
    aiActive: 'المساعد',
    waiting: 'محتاجة رد',
    humanActive: 'مع موظف',
    closed: 'خلصت',
  },
  identity: {
    aiBanner: 'اللي بيرد دلوقتي مساعد الشركة الآلي. بيشوف الوحدات المسموح لك بيها بس.',
    waitingBanner: 'المساعد مستني موظف يرد.',
    humanBanner: (name) => `${name} استلم المحادثة. المساعد وقف عن الرد.`,
    closedBanner: 'المحادثة دي خلصت.',
    aiBadge: 'مساعد آلي',
    humanBadge: 'موظف',
    brokerBadge: 'بروكر',
    systemBadge: 'المنصة',
  },
  actions: {
    send: 'ابعت',
    attachFile: 'ارفق ملف',
    removeAttachment: 'شيل الملف',
    voiceNote: 'رسالة صوتية',
    recordingVoice: 'بنسجل صوتك…',
    stopVoice: 'ابعت الصوت',
    requestHuman: 'كلّم موظف',
    takeover: 'استلم المحادثة',
    handbackToAi: 'رجّعها للمساعد',
    closeChat: 'اقفل المحادثة',
    archiveChat: 'أرشف',
    openProject: 'افتح المشروع',
    retry: 'حاول تاني',
  },
  composerPlaceholder: 'اكتب رسالتك',
  developerTakeoverNotice: 'استلم المحادثة الأول عشان ترد. المساعد هيقف عن الرد.',
  join: {
    title: 'انت داخل المحادثة',
    text: (name) => `البروكر هيشوف إن ${name} دخل. المساعد هيقف، وانت اللي هتكمل الرد.`,
    back: 'لما تخلص، دوس «رجّعها للمساعد» وهو يكمل لوحده.',
    confirm: 'ادخل المحادثة',
    cancel: 'مش دلوقتي',
  },
  waiting: {
    title: 'المساعد محتاج موظف يرد',
    text: (broker, company) => `${broker} من ${company} مستني رد.`,
    more: (count) => `وفي كمان ${countAr(count, ['محادثة واحدة', 'محادثتين', 'محادثات', 'محادثة'])}.`,
    open: 'افتح المحادثة',
    later: 'بعدين',
  },
  answers: { assistant: 'المساعد الآلي بيرد', waiting: 'مستنية موظف يرد', employee: (name) => `${name} بيرد` },
  newMessages: 'رسايل جديدة',
  unread: (count) => countAr(count, ['رسالة جديدة', 'رسالتين جداد', 'رسايل جديدة', 'رسالة جديدة']),
  emptyThread: 'مفيش رسايل لسه. اكتب أول رسالة.',
  typingText: (name) => `${name} بيكتب…`,
  sending: 'بتتبعت…',
  notSent: 'ماتبعتتش',
  contextPanel: {
    title: 'عن المحادثة',
    projectLabel: 'المشروع',
    unitLabel: 'الوحدة',
    brokerLabel: 'البروكر',
    brokerageLabel: 'شركة التسويق',
    developerLabel: 'المطور',
    takeoverHistoryTitle: 'مين رد من الموظفين؟',
    noTakeovers: 'المساعد رد لوحده لحد دلوقتي.',
    sharedFilesTitle: 'الملفات',
    noFiles: 'مفيش ملفات لسه.',
    ongoing: 'بيرد دلوقتي',
  },
  dashboard: {
    title: 'أداء المساعد',
    subtitle: 'المساعد بيرد من بيانات مشروعاتك، وبيحوّلك المحادثة لما يحتاج موظف.',
    aiActiveKpi: 'محادثة مع المساعد',
    waitingHumanKpi: 'محتاجة رد منك',
    humanActiveKpi: 'مع موظف',
    new24hKpi: 'جديدة النهاردة',
    webhookHealthTitle: 'ربط مساعد خارجي',
    succeeded24h: 'رسايل وصلت النهاردة',
    retrying: 'بنحاول نبعتها تاني',
    deadLetter: 'ماوصلتش',
    attentionQueueTitle: 'المساعد مستني رد منك',
    attentionQueueEmpty: 'مفيش محادثات مستنية. المساعد شغال كويس.',
    openSettings: 'إعدادات المساعد',
    openInbox: 'افتح المحادثات',
    takeoverNow: 'استلم',
  },
  agentSettings: {
    title: 'إعدادات المساعد',
    subtitle: 'اسم المساعد، وإمتى يرد، وإمتى يحوّل لموظف.',
    displayNameEn: 'اسم المساعد بالإنجليزي',
    displayNameAr: 'اسم المساعد بالعربي',
    enabledLabel: 'المساعد يرد على البروكرز لوحده',
    sandboxBadge: 'مساعد المنصة',
    sandboxLabel: 'استخدم مساعد المنصة الجاهز',
    sandboxHint: 'بيرد من وحداتك وأسعارك، ومابيقولش عن وحدات VIP إلا للمسموح لهم. اقفله بس لو فريقك التقني عنده مساعد خاص بيه.',
    webhookUrlLabel: 'رابط المساعد الخاص بيك (HTTPS)',
    timeoutLabel: 'أقصى وقت نستنى فيه الرد (بالثواني)',
    maxRetriesLabel: 'عدد مرات المحاولة لو ماردش',
    escalationKeywordsLabel: 'كلمات تحوّل المحادثة لموظف (بينها فاصلة)',
    saveButton: 'احفظ',
    savedToast: 'اتحفظت.',
    credentialsTitle: 'مفتاح الربط لفريقك التقني',
    agentKeyLabel: 'رقم المساعد',
    rotateButton: 'اعمل مفتاح جديد',
    secretOnceWarning: 'انسخ المفتاح دلوقتي. مش هنعرضه تاني.',
    deliveriesTitle: 'الرسايل اللي اتبعتت للمساعد الخارجي',
    deliveriesEmpty: 'مفيش رسايل اتبعتت لسه.',
    replayButton: 'ابعتها تاني',
    replayedToast: 'اتبعتت تاني.',
    deliveryColumns: { event: 'الحدث', status: 'الحالة', response: 'الرد والوقت', attempts: 'المحاولات', time: 'إمتى', action: '' },
    deliveryStatuses: { succeeded: 'وصلت', deadLetter: 'ماوصلتش', retrying: 'بنحاول تاني', failed: 'فشلت', pending: 'مستنية' },
  },
};

export function chatCopy(locale: Locale): ChatCopy {
  return locale === 'ar' ? AR : EN;
}

const ARABIC = /[\u0600-\u06FF]/;

/** Why a chat waits for a person. An outside assistant writes its reason in English, so Arabic gets a general sentence for one it does not know. */
export function waitingReasonText(reason: string, locale: Locale) {
  const text = systemNoticeText(reason, locale);
  return locale !== 'ar' || ARABIC.test(text) ? text : 'البروكر محتاج موظف يرد عليه.';
}
