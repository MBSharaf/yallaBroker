import type { Locale } from '../errors';
import { NotificationType, type NotificationTypeValue } from '../notifications';

interface NotificationsLocaleCopy {
  title: string;
  subtitle: string;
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
    savePreferences: string;
    saving: string;
    savedToast: string;
    followedToast: string;
    unfollowedToast: string;
    enablePush: string;
    pushActive: string;
    pushDenied: string;
    pushUnavailable: string;
  };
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
    subtitle: 'News from the market and from the developers you follow.',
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
      savePreferences: 'Save preferences',
      saving: 'Saving…',
      savedToast: 'Saved.',
      followedToast: 'You will get news from this developer.',
      unfollowedToast: 'Developer unfollowed.',
      enablePush: 'Turn on alerts for this phone',
      pushActive: 'Alerts are on',
      pushDenied: 'Notifications are off for this app. Turn them on in your phone settings.',
      pushUnavailable: 'This version of the app cannot receive phone alerts yet. You still see every notification here.',
    },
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
    subtitle: 'أخبار السوق والمطورين اللي بتتابعهم.',
    bellLabel: 'الإشعارات',
    unreadBadge: (count) => `${count} جديد`,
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
      savePreferences: 'احفظ',
      saving: 'بنحفظ…',
      savedToast: 'اتحفظ.',
      followedToast: 'أخبار المطور ده هتوصلك.',
      unfollowedToast: 'بطّلت تتابع المطور.',
      enablePush: 'شغّل إشعارات الموبايل',
      pushActive: 'الإشعارات شغالة',
      pushDenied: 'الإشعارات مقفولة للتطبيق ده. افتحها من إعدادات الموبايل.',
      pushUnavailable: 'النسخة دي من التطبيق لسه مش بتستقبل إشعارات على الموبايل. كل الإشعارات هتلاقيها هنا.',
    },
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
      all: 'مفيش إشعارات لسه. تابع مطور علشان أسعاره وإطلاقاته توصلك هنا.',
      unread: 'قريت كل حاجة.',
      following: 'لسه مابتتابعش حد. دور على المطورين في السوق.',
    },
    adminBoost: {
      title: 'إشعارات الإعلانات',
      quotaSummary: (used, limit) => `النهاردة: اتبعت ${used} من ${limit}`,
      dailyLimitLabel: 'أكتر عدد إشعارات في اليوم (من 1 لـ 10)',
      updateLimit: 'احفظ',
      updated: 'اتحفظ.',
      today: 'النهاردة',
      reached: (people) => `وصل لـ ${people}`,
      nothing: 'مفيش',
    },
  },
};
