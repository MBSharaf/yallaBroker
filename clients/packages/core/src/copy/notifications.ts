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
    subtitle: string;
    quotaSummary: (used: number, limit: number, remaining: number) => string;
    dailyLimitLabel: string;
    updateLimit: string;
    dispatchPush: string;
    dispatchedToast: (recipients: number) => string;
    limitReachedNote: string;
    headlineEn: string;
    headlineAr: string;
    recentDispatches: string;
    noDispatches: string;
  };
}

export const notificationsCopy: Record<Locale, NotificationsLocaleCopy> = {
  en: {
    title: 'Notifications & Following',
    subtitle: 'Real-time marketplace alerts, VIP Early Access launches, and followed developers.',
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
      savedToast: 'Notification preferences saved.',
      followedToast: 'Developer followed — you will receive live updates.',
      unfollowedToast: 'Developer unfollowed.',
      enablePush: 'Enable device push alerts',
      pushActive: 'Device alerts registered',
      pushDenied: 'Notifications are off for this app. Turn them on in your phone settings.',
      pushUnavailable: 'This version of the app cannot receive phone alerts yet. You still see every notification here.',
    },
    badges: {
      vipEarlyAccess: '⚡ VIP Early Access',
      privateVip: 'Private VIP Partner',
      sponsoredBoost: 'Featured Launch Boost',
      unread: 'New',
    },
    channels: {
      inApp: 'In-App',
      push: 'Mobile Push',
      email: 'Email',
    },
    categories: {
      vip: 'Dual VIP Priority Alerts',
      marketplace: 'Marketplace & Launches',
      inventory: 'Followed Developers Inventory',
      chat: 'Live Chat & AI Agents',
      pipeline: 'Leads & Deals Pipeline',
      account: 'Account & Team',
    },
    typeLabels: {
      [NotificationType.NewProjectPublished]: 'New Project',
      [NotificationType.NewUnitPublished]: 'New Unit',
      [NotificationType.UnitPriceUpdated]: 'Price Update',
      [NotificationType.UnitStatusChanged]: 'Availability Change',
      [NotificationType.SpecialOfferPublished]: 'Special Offer',
      [NotificationType.NewDeveloperPost]: 'Developer Post',
      [NotificationType.VipEarlyAccess]: '⚡ VIP Early Access',
      [NotificationType.PrivateVipInventory]: 'Private VIP Partner',
      [NotificationType.SponsoredLaunchBoost]: 'Launch Boost',
      [NotificationType.NewChatMessage]: 'New Chat',
      [NotificationType.HumanReply]: 'Human Reply',
      [NotificationType.LeadAccepted]: 'Lead Accepted',
      [NotificationType.LeadRejected]: 'Lead Rejected',
      [NotificationType.LeadUpdated]: 'Lead Updated',
      [NotificationType.DealStatusChanged]: 'Deal Status',
      [NotificationType.NewActivity]: 'Activity',
      [NotificationType.NewInvitation]: 'Invitation',
      [NotificationType.CompanyApproval]: 'Company Approval',
    },
    empty: {
      all: 'No notifications yet. Follow developers to receive instant price and launch alerts.',
      unread: 'You are all caught up — zero unread notifications.',
      following: 'You are not following any developers yet. Explore the marketplace to follow developers.',
    },
    adminBoost: {
      title: 'Sponsored Launch Boost Push & Anti-Spam Quota',
      subtitle: 'Reuses the unified notifications engine with a hard platform-wide daily Anti-Spam limit.',
      quotaSummary: (used, limit, remaining) =>
        `Today's UTC Quota: ${used} / ${limit} sent (${remaining} remaining)`,
      dailyLimitLabel: 'Daily Platform Anti-Spam Limit (1–10)',
      updateLimit: 'Update Limit',
      dispatchPush: 'Send Launch Boost Push',
      dispatchedToast: (recipients) => `Launch Boost Push delivered to ${recipients} broker(s).`,
      limitReachedNote: 'Daily Anti-Spam limit reached for today (UTC).',
      headlineEn: 'Optional custom headline (English)',
      headlineAr: 'Optional custom headline (Arabic)',
      recentDispatches: 'Recent Boost Push Dispatches',
      noDispatches: 'No Launch Boost pushes dispatched yet.',
    },
  },
  ar: {
    title: 'الإشعارات والمتابعات',
    subtitle: 'تنبيهات لحظية للأسعار، إطلاقات VIP المبكرة، والمطورون الذين تتابعهم.',
    bellLabel: 'الإشعارات',
    unreadBadge: (count) => `${count} غير مقروء`,
    tabs: {
      all: 'الكل',
      unread: 'غير المقروءة',
      following: 'المتابَعون',
      preferences: 'التفضيلات',
    },
    actions: {
      follow: 'متابعة',
      following: 'تتابعه',
      unfollow: 'إلغاء المتابعة',
      markRead: 'تعليم كمقروء',
      markAllRead: 'تعليم الكل كمقروء',
      openLink: 'عرض التفاصيل',
      savePreferences: 'حفظ التفضيلات',
      saving: 'جارٍ الحفظ…',
      savedToast: 'تم حفظ تفضيلات الإشعارات بنجاح.',
      followedToast: 'تمت متابعة المطور — ستصلك تحديثاته فورياً.',
      unfollowedToast: 'تم إلغاء متابعة المطور.',
      enablePush: 'تفعيل إشعارات الجهاز',
      pushActive: 'إشعارات الجهاز مفعّلة',
      pushDenied: 'الإشعارات مقفولة للتطبيق ده. افتحها من إعدادات الموبايل.',
      pushUnavailable: 'النسخة دي من التطبيق لسه مش بتستقبل إشعارات على الموبايل. كل الإشعارات هتلاقيها هنا.',
    },
    badges: {
      vipEarlyAccess: '⚡ إطلاق مبكر VIP',
      privateVip: 'شريك VIP خاص',
      sponsoredBoost: 'إطلاق مميز',
      unread: 'جديد',
    },
    channels: {
      inApp: 'داخل التطبيق',
      push: 'إشعار الموبايل',
      email: 'البريد',
    },
    categories: {
      vip: 'تنبيهات VIP ذات الأولوية',
      marketplace: 'السوق والإطلاقات المميزة',
      inventory: 'تحديثات المطورين المتابَعين',
      chat: 'المحادثات والذكاء الاصطناعي',
      pipeline: 'العملاء والصفقات',
      account: 'الحساب والفريق',
    },
    typeLabels: {
      [NotificationType.NewProjectPublished]: 'مشروع جديد',
      [NotificationType.NewUnitPublished]: 'وحدة جديدة',
      [NotificationType.UnitPriceUpdated]: 'تحديث سعر',
      [NotificationType.UnitStatusChanged]: 'تغيّر التوفر',
      [NotificationType.SpecialOfferPublished]: 'عرض خاص',
      [NotificationType.NewDeveloperPost]: 'منشور مطور',
      [NotificationType.VipEarlyAccess]: '⚡ إطلاق مبكر VIP',
      [NotificationType.PrivateVipInventory]: 'شريك VIP خاص',
      [NotificationType.SponsoredLaunchBoost]: 'إطلاق مميز',
      [NotificationType.NewChatMessage]: 'رسالة جديدة',
      [NotificationType.HumanReply]: 'رد موظف',
      [NotificationType.LeadAccepted]: 'قبول عميل',
      [NotificationType.LeadRejected]: 'رفض عميل',
      [NotificationType.LeadUpdated]: 'تحديث عميل',
      [NotificationType.DealStatusChanged]: 'تغيّر صفقة',
      [NotificationType.NewActivity]: 'نشاط جديد',
      [NotificationType.NewInvitation]: 'دعوة فريق',
      [NotificationType.CompanyApproval]: 'توثيق الشركة',
    },
    empty: {
      all: 'لا توجد إشعارات حتى الآن. تابع شركات التطوير لتصلك تحديثات الأسعار والمشروعات فوراً.',
      unread: 'لا توجد إشعارات غير مقروءة.',
      following: 'لا تتابع أي شركة تطوير بعد. استكشف السوق العقاري لمتابعة المطورين.',
    },
    adminBoost: {
      title: 'إشعارات الإطلاق المدفوعة (Launch Boost) وقفل منع الإزعاج',
      subtitle: 'تعيد استخدام محرك الإشعارات الموحد مع حد يومي صارم على مستوى المنصة لمنع إزعاج البروكرز.',
      quotaSummary: (used, limit, remaining) =>
        `الحصة اليومية (UTC): ${used} / ${limit} مُرسَل (المتبقي ${remaining})`,
      dailyLimitLabel: 'الحد اليومي لمنع الإزعاج على مستوى المنصة (1–10)',
      updateLimit: 'تحديث الحد اليومي',
      dispatchPush: 'إرسال إشعار Launch Boost الآن',
      dispatchedToast: (recipients) => `تم إرسال إشعار الإطلاق المميز إلى ${recipients} وسيط.`,
      limitReachedNote: 'تم الوصول للحد اليومي المسموح لإشعارات الإطلاق اليوم (UTC).',
      headlineEn: 'عنوان مخصص اختياري (إنجليزي)',
      headlineAr: 'عنوان مخصص اختياري (عربي)',
      recentDispatches: 'سجل إشعارات Launch Boost الأخيرة',
      noDispatches: 'لم يتم إرسال أي إشعار إطلاق مميز بعد.',
    },
  },
};
