import type { Locale } from '../errors';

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
  typingText: (name: string) => string;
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
  navLabel: 'Messages & AI',
  dashboardNavLabel: 'Live Chat Monitor',
  agentSettingsNavLabel: 'AI Agent & Webhooks',
  title: 'Messages & AI Assistants',
  subtitle: 'Instant developer AI assistance with transparent human sales takeover.',
  searchPlaceholder: 'Search conversations, developers, or projects…',
  newChatButton: 'New chat',
  pickDeveloperLabel: 'Select an approved developer',
  startConversationAction: 'Start conversation',
  emptyListTitle: 'No conversations yet',
  emptyListBody: 'Start a conversation with any approved developer from here or from a project page.',
  selectConversationPrompt: 'Choose a conversation from the list to view messages and live status.',
  states: {
    aiActive: 'AI Active',
    waitingForHuman: 'Waiting for Human',
    humanActive: 'Human Active',
    closed: 'Closed',
    archived: 'Archived',
  },
  filters: {
    all: 'All',
    aiActive: 'AI Active',
    waiting: 'Waiting',
    humanActive: 'Human',
    closed: 'Closed',
  },
  identity: {
    aiBanner: 'You are chatting with the developer’s automated AI Assistant (live authorized inventory).',
    waitingBanner: 'Escalated — waiting for a human sales advisor to take over.',
    humanBanner: (name) => `${name} (Developer Sales Advisor) has taken over this chat. AI replies are paused.`,
    closedBanner: 'This conversation is closed.',
    aiBadge: 'AI Assistant',
    humanBadge: 'Human Advisor',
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
    requestHuman: 'Talk to a human',
    takeover: 'Take over from AI',
    handbackToAi: 'Return to AI',
    closeChat: 'Close chat',
    archiveChat: 'Archive',
    openProject: 'Open project',
    retry: 'Try again',
  },
  composerPlaceholder: 'Type a message…',
  developerTakeoverNotice: 'Take over from AI to send a human reply (AI will pause automatically).',
  typingText: (name) => `${name} is typing…`,
  contextPanel: {
    title: 'Conversation details',
    projectLabel: 'Project context',
    unitLabel: 'Unit context',
    brokerLabel: 'Broker',
    brokerageLabel: 'Brokerage',
    developerLabel: 'Developer',
    takeoverHistoryTitle: 'Human takeover log',
    noTakeovers: 'No human takeover sessions recorded yet.',
    sharedFilesTitle: 'Shared files & media',
    noFiles: 'No attachments shared yet.',
    ongoing: 'Active now',
  },
  dashboard: {
    title: 'Developer Live Chat Dashboard',
    subtitle: 'Monitor AI assistant traffic, human escalations, and webhook reliability in real time.',
    aiActiveKpi: 'Active AI chats',
    waitingHumanKpi: 'Waiting for human',
    humanActiveKpi: 'Human active',
    new24hKpi: 'New (24h)',
    webhookHealthTitle: 'AI Webhook Pipeline Health',
    succeeded24h: 'Delivered (24h)',
    retrying: 'Retrying / Queued',
    deadLetter: 'Dead Letter (DLQ)',
    attentionQueueTitle: 'Conversations needing attention',
    attentionQueueEmpty: 'All conversations are running smoothly with no pending escalations.',
    openSettings: 'AI Agent settings',
    openInbox: 'Open chat inbox',
    takeoverNow: 'Take over',
  },
  agentSettings: {
    title: 'AI Agent & Webhook Integration',
    subtitle: 'Configure your tenant-isolated AI assistant identity, signed HMAC-SHA256 webhook endpoint, and delivery replay.',
    displayNameEn: 'Assistant name (English)',
    displayNameAr: 'Assistant name (Arabic)',
    enabledLabel: 'Enable AI Assistant for incoming broker chats',
    sandboxBadge: 'Sandbox Live Inventory',
    sandboxLabel: 'Use Built-in Live Inventory AI Sandbox',
    sandboxHint: 'Queries your live Dual-VIP authorized inventory via the full signed webhook contract for testing before connecting external n8n/AI workflows.',
    webhookUrlLabel: 'Outbound AI Automation Webhook URL (HTTPS)',
    timeoutLabel: 'HTTP timeout (seconds)',
    maxRetriesLabel: 'Max retry attempts before DLQ',
    escalationKeywordsLabel: 'Auto-escalation keywords (comma-separated)',
    saveButton: 'Save settings',
    savedToast: 'AI agent configuration saved.',
    credentialsTitle: 'Zero-Trust HMAC-SHA256 Credentials',
    agentKeyLabel: 'Agent Key ID (X-Platform-Agent-Key)',
    rotateButton: 'Rotate HMAC secret',
    secretOnceWarning: 'Copy this 256-bit HMAC secret now — it is encrypted at rest and will not be displayed again.',
    deliveriesTitle: 'Outbound Webhook Delivery History & DLQ',
    deliveriesEmpty: 'No outbound webhook deliveries recorded yet.',
    replayButton: 'Replay',
    replayedToast: 'Webhook delivery replayed.',
    deliveryColumns: { event: 'Event', status: 'Status', response: 'HTTP / Latency', attempts: 'Attempts', time: 'Time', action: 'Action' },
    deliveryStatuses: { succeeded: 'Succeeded', deadLetter: 'Stopped (DLQ)', retrying: 'Retrying', failed: 'Failed', pending: 'Pending' },
  },
};

const AR: ChatCopy = {
  navLabel: 'المحادثات والـ AI',
  dashboardNavLabel: 'لوحة الشات الحي',
  agentSettingsNavLabel: 'إعدادات المساعد والـ Webhooks',
  title: 'المحادثات والمساعد الذكي',
  subtitle: 'ردود فورية من مساعد المطور الذكي مع إمكانية التدخل البشري الشفاف في أي لحظة.',
  searchPlaceholder: 'ابحث في المحادثات أو المطورين أو المشروعات…',
  newChatButton: 'محادثة جديدة',
  pickDeveloperLabel: 'اختر شركة تطوير معتمدة',
  startConversationAction: 'بدء المحادثة',
  emptyListTitle: 'لا توجد محادثات بعد',
  emptyListBody: 'ابدأ محادثة مع أي مطور معتمد من هنا أو مباشرة من صفحة أي مشروع.',
  selectConversationPrompt: 'اختر محادثة من القائمة لعرض الرسائل والحالة المباشرة.',
  states: {
    aiActive: 'المساعد الذكي نشط',
    waitingForHuman: 'بانتظار موظف بشري',
    humanActive: 'موظف بشري نشط',
    closed: 'مغلقة',
    archived: 'مؤرشفة',
  },
  filters: {
    all: 'الكل',
    aiActive: 'نشط AI',
    waiting: 'بانتظار بشري',
    humanActive: 'تدخل بشري',
    closed: 'مغلقة',
  },
  identity: {
    aiBanner: 'أنت تتحدث الآن مع المساعد الآلي لشركة التطوير (متصل بالمخزون الحي المصرّح لك به فقط).',
    waitingBanner: 'تم التصعيد — بانتظار استلام موظف مبيعات بشري للمحادثة.',
    humanBanner: (name) => `استلم الموظف ${name} المحادثة الآن. تم إيقاف ردود المساعد الآلي تلقائياً لمنع التعارض.`,
    closedBanner: 'تم إغلاق هذه المحادثة.',
    aiBadge: 'مساعد آلي',
    humanBadge: 'موظف بشري',
    brokerBadge: 'وسيط عقاري',
    systemBadge: 'النظام',
  },
  actions: {
    send: 'إرسال',
    attachFile: 'إرفاق ملف',
    removeAttachment: 'إزالة المرفق',
    voiceNote: 'رسالة صوتية',
    recordingVoice: 'جارٍ تسجيل رسالة صوتية…',
    stopVoice: 'إرسال الصوت',
    requestHuman: 'طلب موظف بشري',
    takeover: 'استلام المحادثة من الـ AI',
    handbackToAi: 'إعادة للمساعد الذكي',
    closeChat: 'إغلاق المحادثة',
    archiveChat: 'أرشفة',
    openProject: 'فتح المشروع',
    retry: 'حاول مرة أخرى',
  },
  composerPlaceholder: 'اكتب رسالتك هنا…',
  developerTakeoverNotice: 'اضغط «استلام المحادثة» للرد كموظف بشري (سيتوقف المساعد الذكي تلقائياً).',
  typingText: (name) => `${name} يكتب الآن…`,
  contextPanel: {
    title: 'تفاصيل المحادثة',
    projectLabel: 'المشروع المرتبط',
    unitLabel: 'الوحدة المرتبطة',
    brokerLabel: 'الوسيط',
    brokerageLabel: 'شركة التسويق',
    developerLabel: 'شركة التطوير',
    takeoverHistoryTitle: 'سجل التدخل البشري',
    noTakeovers: 'لم يتم تسجيل أي تدخل بشري حتى الآن.',
    sharedFilesTitle: 'الملفات والوسائط المشتركة',
    noFiles: 'لا توجد مرفقات حتى الآن.',
    ongoing: 'نشط الآن',
  },
  dashboard: {
    title: 'لوحة الشات الحي للمطور',
    subtitle: 'راقب محادثات المساعد الذكي، طلبات التدخل البشري، وصحة تسليم الـ Webhooks لحظياً.',
    aiActiveKpi: 'محادثات AI النشطة',
    waitingHumanKpi: 'بانتظار تدخل بشري',
    humanActiveKpi: 'بيد موظف بشري',
    new24hKpi: 'جديدة (24 ساعة)',
    webhookHealthTitle: 'صحة تسليم Webhooks للذكاء الاصطناعي',
    succeeded24h: 'نجحت (24 ساعة)',
    retrying: 'إعادة محاولة / انتظار',
    deadLetter: 'صندوق الطوارئ (DLQ)',
    attentionQueueTitle: 'محادثات تحتاج متابعة',
    attentionQueueEmpty: 'جميع المحادثات تسير بسلاسة دون طلبات تصعيد معلقة.',
    openSettings: 'إعدادات المساعد الذكي',
    openInbox: 'فتح صندوق المحادثات',
    takeoverNow: 'استلام الآن',
  },
  agentSettings: {
    title: 'إعدادات المساعد الذكي والـ Webhooks',
    subtitle: 'إدارة هوية المساعد الذكي المعزول لشركتك، رابط Webhook الموقّع بـ HMAC-SHA256، وسجل التسليم وإعادة الإرسال.',
    displayNameEn: 'اسم المساعد (بالإنجليزية)',
    displayNameAr: 'اسم المساعد (بالعربية)',
    enabledLabel: 'تفعيل المساعد الذكي للرد التلقائي على محادثات الوسطاء',
    sandboxBadge: 'مساعد تجريبي على المخزون الحي',
    sandboxLabel: 'استخدام المساعد التجريبي المدمج (Live Inventory Sandbox)',
    sandboxHint: 'يستعلم من مخزون شركتك الحي مع تطبيق كامل لقواعد Dual VIP و HMAC للاختبار قبل ربط Workflows فريق الـ AI.',
    webhookUrlLabel: 'رابط Webhook الصادر لفريق الـ AI (HTTPS)',
    timeoutLabel: 'مهلة الاتصال (بالثواني)',
    maxRetriesLabel: 'أقصى محاولات قبل النقل لـ DLQ',
    escalationKeywordsLabel: 'كلمات التصعيد التلقائي لبشري (مفصولة بفاصلة)',
    saveButton: 'حفظ الإعدادات',
    savedToast: 'تم حفظ إعدادات المساعد الذكي بنجاح.',
    credentialsTitle: 'مفاتيح التوقيع الرقمي المعزولة (HMAC-SHA256)',
    agentKeyLabel: 'معرّف المساعد (X-Platform-Agent-Key)',
    rotateButton: 'توليد مفتاح سري جديد',
    secretOnceWarning: 'انسخ هذا المفتاح السري (256-bit) الآن — يتم حفظه مشفّراً ولن يُعرض مرة أخرى.',
    deliveriesTitle: 'سجل تسليم الـ Webhooks وصندوق الطوارئ (DLQ)',
    deliveriesEmpty: 'لم يتم إرسال أي Webhooks حتى الآن.',
    replayButton: 'إعادة إرسال',
    replayedToast: 'تمت إعادة إرسال الحدث.',
    deliveryColumns: { event: 'الحدث', status: 'الحالة', response: 'رد HTTP / الزمن', attempts: 'المحاولات', time: 'الوقت', action: 'الإجراء' },
    deliveryStatuses: { succeeded: 'نجح', deadLetter: 'توقف (DLQ)', retrying: 'إعادة محاولة', failed: 'فشل', pending: 'قيد الانتظار' },
  },
};

export function chatCopy(locale: Locale): ChatCopy {
  return locale === 'ar' ? AR : EN;
}
