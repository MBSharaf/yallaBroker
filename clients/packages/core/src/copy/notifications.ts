import type { Locale } from '../errors';
import { NotificationType, type NotificationTypeValue } from '../notifications';

/** What a kind of reader sees under the title of the page, and on it while it has nothing. */
interface AudienceCopy {
  subtitle: string;
  empty: string;
}

interface NotificationsLocaleCopy {
  title: string;
  audiences: Record<'developer' | 'brokerage' | 'other', AudienceCopy>;
  bellLabel: string;
  unreadBadge: (count: number) => string;
  tabs: {
    all: string;
    unread: string;
    following: string;
    preferences: string;
  };
  actions: {
    follow: string;
    following: string;
    unfollow: string;
    markRead: string;
    markAllRead: string;
    openLink: string;
    viewAll: string;
    savePreferences: string;
    saving: string;
    savedToast: string;
  };
  /** Notifications on the phone itself. */
  phone: {
    channel: string;
    askTitle: string;
    askText: string;
    askLater: string;
    turnOn: string;
    on: string;
    refused: string;
    blocked: string;
    openSettings: string;
    failed: string;
    retry: string;
    unavailable: string;
  };
  states: { on: string; off: string };
  badges: {
    vipEarlyAccess: string;
    privateVip: string;
    sponsoredBoost: string;
    unread: string;
  };
  channels: {
    inApp: string;
    push: string;
    email: string;
  };
  categories: Record<string, string>;
  typeLabels: Record<NotificationTypeValue, string>;
  empty: {
    all: string;
    unread: string;
    following: string;
  };
  adminBoost: {
    title: string;
    quotaSummary: (used: number, limit: number) => string;
    dailyLimitLabel: string;
    updateLimit: string;
    updated: string;
    today: string;
    reached: (people: number) => string;
    nothing: string;
  };
}

export const notificationsCopy: Record<Locale, NotificationsLocaleCopy> = {
  en: {
    title: 'Notifications',
    audiences: {
      developer: {
        subtitle: 'Your chats, clients and deals, and news from the platform.',
        empty: 'No notifications yet. A broker who needs you, a new client and every deal show here.',
      },
      brokerage: {
        subtitle: 'News from the market and from the developers you follow.',
        empty: 'No notifications yet. Follow a developer to get prices and launches here.',
      },
      other: {
        subtitle: 'Everything new on your account.',
        empty: 'No notifications yet.',
      },
    },
    bellLabel: 'Notifications',
    unreadBadge: (count) => `${count} unread`,
    tabs: {
      all: 'All',
      unread: 'Unread',
      following: 'Following',
      preferences: 'Preferences',
    },
    actions: {
      follow: 'Follow',
      following: 'Following',
      unfollow: 'Unfollow',
      markRead: 'Mark as read',
      markAllRead: 'Mark all read',
      openLink: 'View details',
      viewAll: 'View all',
      savePreferences: 'Save preferences',
      saving: 'Saving…',
      savedToast: 'Saved.',
    },
    phone: {
      channel: 'YallaBroker notifications',
      askTitle: 'Get notifications on this phone?',
      askText: 'We tell you when a chat needs you, a client is accepted or a deal moves, even while the app is closed.',
      askLater: 'Not now',
      turnOn: 'Turn on phone notifications',
      on: 'Phone notifications are on',
      refused: 'Notifications are off on this phone. Press the button to turn them on.',
      blocked: 'Notifications are off for this app. Turn them on in your phone settings.',
      openSettings: 'Open phone settings',
      failed: 'We could not turn on notifications on this phone. Check the internet and try again.',
      retry: 'Try again',
      unavailable: 'This version of the app cannot receive phone notifications. You still see every notification here.',
    },
    states: { on: 'On', off: 'Off' },
    badges: {
      vipEarlyAccess: 'Early access',
      privateVip: 'For VIP partners only',
      sponsoredBoost: 'Featured',
      unread: 'New',
    },
    channels: {
      inApp: 'On the site',
      push: 'On the phone',
      email: 'Email',
    },
    categories: {
      vip: 'Launches before the market',
      marketplace: 'New projects and adverts',
      inventory: 'Prices and units of developers you follow',
      chat: 'Chats',
      pipeline: 'Clients and deals',
      account: 'Account and team',
    },
    typeLabels: {
      [NotificationType.NewProjectPublished]: 'New Project',
      [NotificationType.NewUnitPublished]: 'New Unit',
      [NotificationType.UnitPriceUpdated]: 'Price Update',
      [NotificationType.UnitStatusChanged]: 'Unit status',
      [NotificationType.SpecialOfferPublished]: 'Offer',
      [NotificationType.NewDeveloperPost]: 'Developer Post',
      [NotificationType.VipEarlyAccess]: 'Early access',
      [NotificationType.PrivateVipInventory]: 'For VIP partners only',
      [NotificationType.SponsoredLaunchBoost]: 'Featured launch',
      [NotificationType.NewChatMessage]: 'New message',
      [NotificationType.HumanReply]: 'Employee reply',
      [NotificationType.LeadAccepted]: 'Client accepted',
      [NotificationType.LeadRejected]: 'Client rejected',
      [NotificationType.LeadUpdated]: 'Client updated',
      [NotificationType.DealStatusChanged]: 'Deal update',
      [NotificationType.NewActivity]: 'Activity',
      [NotificationType.NewInvitation]: 'Invitation',
      [NotificationType.CompanyApproval]: 'Company review',
      [NotificationType.PlatformAnnouncement]: 'Platform news',
      [NotificationType.SupportReply]: 'Support answer',
    },
    empty: {
      all: 'No notifications yet. Follow a developer to get prices and launches here.',
      unread: 'You have read everything.',
      following: 'You do not follow any developer yet. Find them on the market.',
    },
    adminBoost: {
      title: 'Paid push notifications',
      quotaSummary: (used, limit) => `Today: ${used} of ${limit} sent`,
      dailyLimitLabel: 'Most pushes in one day (1 to 10)',
      updateLimit: 'Save',
      updated: 'Saved.',
      today: 'Today',
      reached: (people) => `Reached ${people}`,
      nothing: 'Nothing sent',
    },
  },
  ar: {
    title: 'الإشعارات',
    audiences: {
      developer: {
        subtitle: 'محادثاتك وعملاءك وصفقاتك وأخبار المنصة.',
        empty: 'مفيش إشعارات لسه. أي بروكر محتاجك أو عميل جديد أو صفقة هيظهروا هنا.',
      },
      brokerage: {
        subtitle: 'أخبار السوق والمطورين اللي بتتابعهم.',
        empty: 'مفيش إشعارات لسه. تابع مطور عشان أسعاره وإطلاقاته توصلك هنا.',
      },
      other: {
        subtitle: 'كل جديد على حسابك.',
        empty: 'مفيش إشعارات لسه.',
      },
    },
    bellLabel: 'الإشعارات',
    unreadBadge: (count) => `الجديد: ${count}`,
    tabs: {
      all: 'الكل',
      unread: 'الجديد',
      following: 'بتابعهم',
      preferences: 'الإعدادات',
    },
    actions: {
      follow: 'تابع',
      following: 'بتتابعه',
      unfollow: 'بطّل متابعة',
      markRead: 'قريته',
      markAllRead: 'قريت الكل',
      openLink: 'شوف التفاصيل',
      viewAll: 'مشاهدة الكل',
      savePreferences: 'احفظ',
      saving: 'بنحفظ…',
      savedToast: 'اتحفظ.',
    },
    phone: {
      channel: 'إشعارات YallaBroker',
      askTitle: 'تحب توصلك الإشعارات على الموبايل؟',
      askText: 'هنبلغك لما محادثة تحتاجك أو عميل يتقبل أو صفقة تتحرك، حتى والتطبيق مقفول.',
      askLater: 'مش دلوقتي',
      turnOn: 'شغّل إشعارات الموبايل',
      on: 'إشعارات الموبايل شغالة',
      refused: 'الإشعارات مقفولة على الموبايل ده. دوس على الزرار عشان تشغلها.',
      blocked: 'الإشعارات مقفولة للتطبيق ده. افتحها من إعدادات الموبايل.',
      openSettings: 'افتح إعدادات الموبايل',
      failed: 'ماقدرناش نشغل الإشعارات على الموبايل ده. اتأكد من النت وحاول تاني.',
      retry: 'حاول تاني',
      unavailable: 'النسخة دي من التطبيق مش بتستقبل إشعارات على الموبايل. كل الإشعارات هتلاقيها هنا.',
    },
    states: { on: 'شغال', off: 'مقفول' },
    badges: {
      vipEarlyAccess: 'قبل السوق',
      privateVip: 'لشركاء VIP بس',
      sponsoredBoost: 'مميز',
      unread: 'جديد',
    },
    channels: {
      inApp: 'على الموقع',
      push: 'على الموبايل',
      email: 'إيميل',
    },
    categories: {
      vip: 'إطلاقات قبل السوق',
      marketplace: 'مشروعات جديدة وإعلانات',
      inventory: 'أسعار ووحدات المطورين اللي بتتابعهم',
      chat: 'المحادثات',
      pipeline: 'العملاء والصفقات',
      account: 'الحساب والفريق',
    },
    typeLabels: {
      [NotificationType.NewProjectPublished]: 'مشروع جديد',
      [NotificationType.NewUnitPublished]: 'وحدة جديدة',
      [NotificationType.UnitPriceUpdated]: 'سعر اتغير',
      [NotificationType.UnitStatusChanged]: 'حالة وحدة',
      [NotificationType.SpecialOfferPublished]: 'عرض',
      [NotificationType.NewDeveloperPost]: 'منشور مطور',
      [NotificationType.VipEarlyAccess]: 'قبل السوق',
      [NotificationType.PrivateVipInventory]: 'لشركاء VIP بس',
      [NotificationType.SponsoredLaunchBoost]: 'مميز',
      [NotificationType.NewChatMessage]: 'رسالة جديدة',
      [NotificationType.HumanReply]: 'رد موظف',
      [NotificationType.LeadAccepted]: 'عميل اتقبل',
      [NotificationType.LeadRejected]: 'عميل اترفض',
      [NotificationType.LeadUpdated]: 'عميل اتحدث',
      [NotificationType.DealStatusChanged]: 'صفقة اتحركت',
      [NotificationType.NewActivity]: 'نشاط جديد',
      [NotificationType.NewInvitation]: 'دعوة',
      [NotificationType.CompanyApproval]: 'مراجعة الشركة',
      [NotificationType.PlatformAnnouncement]: 'خبر من المنصة',
      [NotificationType.SupportReply]: 'رد من الدعم',
    },
    empty: {
      all: 'مفيش إشعارات لسه. تابع مطور عشان أسعاره وإطلاقاته توصلك هنا.',
      unread: 'قريت كل حاجة.',
      following: 'لسه مابتتابعش حد. دور على المطورين في السوق.',
    },
    adminBoost: {
      title: 'إشعارات الإعلانات',
      quotaSummary: (used, limit) => `النهارده: اتبعت ${used} من ${limit}`,
      dailyLimitLabel: 'أكتر عدد إشعارات في اليوم (من 1 لـ 10)',
      updateLimit: 'احفظ',
      updated: 'اتحفظ.',
      today: 'النهارده',
      reached: (people) => `وصل لـ ${people}`,
      nothing: 'مفيش',
    },
  },
};
