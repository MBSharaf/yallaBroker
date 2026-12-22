import type { Locale } from '@yallabroker/core';

type Text = Record<Locale, string>;
const text = (en: string, ar: string): Text => ({ en, ar });

/** The server stores short codes. These are the words that the team reads instead. */
const ACTIONS: Record<string, Text> = {
  'SponsoredCampaign.Created': text('Made an advert', 'عمل إعلان'),
  'SponsoredCampaign.Updated': text('Changed an advert', 'عدّل إعلان'),
  'SponsoredCampaign.StatusUpdated': text('Started or stopped an advert', 'شغّل أو وقّف إعلان'),
  'SponsoredCampaign.AnalyticsExported': text('Downloaded advert numbers', 'نزّل أرقام إعلان'),
  'SponsoredCampaign.Purchased': text('A developer bought an advert', 'مطور اشترى إعلان'),
  'SponsoredCampaign.EndedByRefund': text('An advert ended after a refund', 'إعلان انتهى بعد رجوع الفلوس'),
  'SupportTicket.Replied': text('Answered a support ticket', 'رد على تذكرة دعم'),
  'SupportTicket.Solved': text('Closed a support ticket', 'قفل تذكرة دعم'),
  'Community.Created': text('Made a community', 'عمل مجتمع'),
  'Community.Updated': text('Changed a community', 'عدّل مجتمع'),
  'Community.Archived': text('Archived a community', 'نقل مجتمع للأرشيف'),
  'CommunityPost.Pinned': text('Pinned a post', 'ثبّت منشور'),
  'CommunityPost.Unpinned': text('Unpinned a post', 'شال تثبيت منشور'),
  'Company.Approved': text('Approved a company', 'قبل شركة'),
  'Company.Rejected': text('Rejected a company', 'رفض شركة'),
  'Company.Suspended': text('Suspended a company', 'وقّف شركة'),
  'Company.Reactivated': text('Brought a company back', 'رجّع شركة'),
  'Company.PlatformVipActivatedByBilling': text('A company became VIP with its plan', 'شركة بقت VIP مع باقتها'),
  'Company.PlatformVipRevokedByBilling': text('A company is no longer VIP', 'شركة مابقتش VIP'),
  'ContentModeration.PostRemoved': text('Removed a post', 'شال منشور'),
  'PlatformAdminRole.Created': text('Made a role', 'عمل دور'),
  'PlatformAdminRole.Updated': text('Changed a role', 'عدّل دور'),
  'PlatformAdminRole.Deleted': text('Deleted a role', 'مسح دور'),
  'PlatformAdminUser.Created': text('Added a person to the team', 'ضاف شخص للفريق'),
  'PlatformAdminUser.RoleUpdated': text('Changed someone’s role', 'غيّر دور شخص'),
  'PlatformAdminUser.Deactivated': text('Stopped an account', 'وقّف حساب'),
  'PlatformAdminUser.Reactivated': text('Turned an account back on', 'رجّع حساب'),
  'PlatformAnnouncement.Created': text('Published platform news', 'نشر خبر من المنصة'),
  'PlatformAnnouncement.Updated': text('Changed platform news', 'عدّل خبر من المنصة'),
  'PlatformAnnouncement.Deleted': text('Removed platform news', 'شال خبر من المنصة'),
  'System.PlatformSettingUpdated': text('Changed a platform setting', 'غيّر إعداد في المنصة'),
  'System.WebhookDlqReplayed': text('Sent a message again', 'بعت رسالة تاني'),
};

const PARTS: Record<string, Text> = {
  SponsoredCampaign: text('Adverts', 'الإعلانات'),
  SupportTicket: text('Support', 'الدعم'),
  Community: text('Communities', 'المجتمعات'),
  CommunityPost: text('Communities', 'المجتمعات'),
  Company: text('Companies', 'الشركات'),
  ContentModeration: text('Posts', 'المنشورات'),
  PlatformAdminRole: text('Team', 'الفريق'),
  PlatformAdminUser: text('Team', 'الفريق'),
  PlatformAnnouncement: text('News', 'الأخبار'),
  System: text('System', 'النظام'),
};

const SETTINGS: Record<string, Text> = {
  'SponsoredPush.DailyLimit': text('Most paid pushes on the whole platform in one day', 'أكتر عدد إشعارات إعلانات في اليوم للمنصة كلها'),
  'Inventory.DefaultEarlyAccessHours': text('Hours that VIP companies see a project before the market', 'كام ساعة شركات VIP بتشوف المشروع قبل السوق'),
};

const pick = (list: Record<string, Text>, key: string, locale: Locale) => list[key]?.[locale] ?? key;

export const actionText = (action: string, locale: Locale) => pick(ACTIONS, action, locale);
export const partText = (action: string, locale: Locale) => pick(PARTS, action.split('.')[0] ?? action, locale);
export const settingText = (key: string, fallback: string, locale: Locale) => SETTINGS[key]?.[locale] ?? fallback;
