import {
  NotificationPriority,
  NotificationType,
  type FollowedDeveloper,
  type NotificationItem,
  type NotificationPreference,
  type SponsoredPushQuota,
  type UpdateNotificationPreferenceItem,
} from '@yallabroker/core';
import { done, json, problem } from './respond';

const NAMES: Record<string, string> = { 'c-palm-crest': 'Palm Crest Developments', 'c-lotus': 'Lotus Heights', 'c-marina': 'Marina Homes' };
const followedIds = new Set<string>(['c-palm-crest']);

const sampleNotifications: NotificationItem[] = [
  {
    id: 'ntf-1',
    type: NotificationType.VipEarlyAccess,
    priority: NotificationPriority.High,
    titleEn: 'Before the market: Palm Crest East',
    titleAr: 'قبل السوق: Palm Crest East',
    bodyEn: 'New units are open for VIP companies first.',
    bodyAr: 'وحدات جديدة مفتوحة لشركات VIP الأول.',
    deepLink: '/portal/marketplace/projects/p-palm-crest',
    entityType: 'Project',
    entityId: 'p-palm-crest',
    sourceDeveloperTenantId: 'c-palm-crest',
    isRead: false,
    readAtUtc: null,
    createdAtUtc: new Date(Date.now() - 15 * 60_000).toISOString(),
  },
  {
    id: 'ntf-2',
    type: NotificationType.SponsoredLaunchBoost,
    priority: NotificationPriority.High,
    titleEn: 'Featured: Palm Crest East',
    titleAr: 'مميز: Palm Crest East',
    bodyEn: 'A new phase is on the market. See the prices.',
    bodyAr: 'مرحلة جديدة نزلت السوق. شوف الأسعار.',
    deepLink: '/portal/marketplace/projects/p-palm-crest',
    entityType: 'Project',
    entityId: 'p-palm-crest',
    sourceDeveloperTenantId: 'c-palm-crest',
    isRead: false,
    readAtUtc: null,
    createdAtUtc: new Date(Date.now() - 90 * 60_000).toISOString(),
  },
  {
    id: 'ntf-3',
    type: NotificationType.UnitPriceUpdated,
    priority: NotificationPriority.Normal,
    titleEn: 'Price Update: Palm Crest East',
    titleAr: 'تحديث أسعار: Palm Crest East',
    bodyEn: 'Palm Crest Developments updated pricing in Palm Crest East.',
    bodyAr: 'الأسعار اتغيرت في Palm Crest East.',
    deepLink: '/portal/marketplace/projects/p-palm-crest',
    entityType: 'Project',
    entityId: 'p-palm-crest',
    sourceDeveloperTenantId: 'c-palm-crest',
    isRead: true,
    readAtUtc: new Date(Date.now() - 3 * 3_600_000).toISOString(),
    createdAtUtc: new Date(Date.now() - 5 * 3_600_000).toISOString(),
  },
];

let samplePreferences: NotificationPreference[] = [
  { notificationType: NotificationType.VipEarlyAccess, category: 'vip', labelEn: 'إطلاق مبكر Launches', labelAr: 'إطلاقات VIP المبكرة', inAppEnabled: true, pushEnabled: true, emailEnabled: false },
  { notificationType: NotificationType.PrivateVipInventory, category: 'vip', labelEn: 'Private VIP Partner Units', labelAr: 'وحدات شركاء VIP الخاصين', inAppEnabled: true, pushEnabled: true, emailEnabled: false },
  { notificationType: NotificationType.SponsoredLaunchBoost, category: 'marketplace', labelEn: 'Featured Launch Boosts', labelAr: 'إعلانات الإطلاقات المميزة', inAppEnabled: true, pushEnabled: true, emailEnabled: false },
  { notificationType: NotificationType.NewProjectPublished, category: 'inventory', labelEn: 'New Projects', labelAr: 'المشروعات الجديدة', inAppEnabled: true, pushEnabled: true, emailEnabled: false },
  { notificationType: NotificationType.UnitPriceUpdated, category: 'inventory', labelEn: 'Unit Price Updates', labelAr: 'تحديثات أسعار الوحدات', inAppEnabled: true, pushEnabled: true, emailEnabled: false },
  { notificationType: NotificationType.SpecialOfferPublished, category: 'inventory', labelEn: 'Special Offers', labelAr: 'العروض الخاصة', inAppEnabled: true, pushEnabled: true, emailEnabled: false },
];

const sampleQuota: SponsoredPushQuota = {
  dateUtc: new Date().toISOString().slice(0, 10),
  dailyLimit: 1,
  usedToday: 0,
  remainingToday: 1,
  recentDispatches: [2, 5].map((days, index) => ({ id: `push-${index}`, campaignId: 'cmp-palm-launch', projectId: 'p-palm-crest', targetCommunityId: null, recipientCount: 58 + index * 4, dispatchedAtUtc: new Date(Date.now() - days * 86_400_000).toISOString() })),
};

export function handleSampleNotifications(
  method: string,
  path: string,
  urlObj: URL,
  body: Record<string, unknown>,
): Response | null {
  if (path === '/notifications' && method === 'GET') {
    const unreadOnly = urlObj.searchParams.get('unreadOnly') === 'true';
    const items = unreadOnly ? sampleNotifications.filter((n) => !n.isRead) : sampleNotifications;
    const unreadCount = sampleNotifications.filter((n) => !n.isRead).length;
    return json({ items, page: 1, pageSize: 25, totalCount: items.length, unreadCount });
  }
  if (path === '/notifications/unread-count' && method === 'GET') {
    return json({ unreadCount: sampleNotifications.filter((n) => !n.isRead).length });
  }
  const readMatch = /^\/notifications\/([^/]+)\/read$/.exec(path);
  if (readMatch && method === 'POST') {
    const target = sampleNotifications.find((n) => n.id === readMatch[1]);
    if (target) {
      target.isRead = true;
      target.readAtUtc = new Date().toISOString();
    }
    return done();
  }
  if (path === '/notifications/read-all' && method === 'POST') {
    let count = 0;
    for (const item of sampleNotifications) {
      if (!item.isRead) {
        item.isRead = true;
        item.readAtUtc = new Date().toISOString();
        count++;
      }
    }
    return json({ markedRead: count });
  }
  if (path === '/notifications/preferences' && method === 'GET') {
    return json(samplePreferences);
  }
  if (path === '/notifications/preferences' && method === 'PUT') {
    const updates = (body.preferences as UpdateNotificationPreferenceItem[] | undefined) ?? [];
    samplePreferences = samplePreferences.map((pref) => {
      const next = updates.find((u) => u.notificationType === pref.notificationType);
      return next ? { ...pref, inAppEnabled: next.inAppEnabled, pushEnabled: next.pushEnabled, emailEnabled: next.emailEnabled } : pref;
    });
    return json(samplePreferences);
  }
  if (path === '/notifications/devices') {
    return done();
  }

  if (path === '/marketplace/follows' && method === 'GET') {
    const items: FollowedDeveloper[] = Array.from(followedIds).map((id) => ({
      developerId: id,
      developerName: NAMES[id] ?? id,
      countryCode: 'EG',
      followedAtUtc: new Date(Date.now() - 86_400_000).toISOString(),
    }));
    return json(items);
  }
  if (path === '/marketplace/follows/status' && method === 'GET') {
    return json({ followedDeveloperIds: Array.from(followedIds) });
  }
  const followMatch = /^\/marketplace\/follows\/([^/]+)$/.exec(path);
  if (followMatch?.[1]) {
    if (method === 'POST') followedIds.add(followMatch[1]);
    if (method === 'DELETE') followedIds.delete(followMatch[1]);
    return done();
  }

  if (path === '/admin/sponsored-campaigns/push-quota' && method === 'GET') {
    return json(sampleQuota);
  }
  const push = /^\/admin\/sponsored-campaigns\/([^/]+)\/push-boost$/.exec(path);
  if (push?.[1] && method === 'POST') {
    if (sampleQuota.remainingToday === 0) return problem(409, 'SPONSORED_PUSH_DAILY_LIMIT_REACHED');
    const sent = { id: `push-${Date.now()}`, campaignId: push[1], projectId: 'p-palm-crest', targetCommunityId: null, recipientCount: 64, dispatchedAtUtc: new Date().toISOString() };
    sampleQuota.recentDispatches.unshift(sent);
    sampleQuota.usedToday += 1;
    sampleQuota.remainingToday -= 1;
    return json(sent);
  }
  if (path === '/admin/sponsored-campaigns/anti-spam-limit' && method === 'PUT') {
    const next = Math.min(10, Math.max(1, Number(body.dailyLimit) || 1));
    sampleQuota.dailyLimit = next;
    sampleQuota.remainingToday = Math.max(0, next - sampleQuota.usedToday);
    return json(sampleQuota);
  }

  return null;
}
