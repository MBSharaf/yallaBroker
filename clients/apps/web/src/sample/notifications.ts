import {
  NotificationPriority,
  NotificationType,
  type FollowedDeveloper,
  type NotificationItem,
  type NotificationPreference,
  type SponsoredPushQuota,
  type UpdateNotificationPreferenceItem,
} from '@yallabroker/core';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const followedIds = new Set<string>(['dev-demo']);

const demoNotifications: NotificationItem[] = [
  {
    id: 'ntf-demo-1',
    type: NotificationType.VipEarlyAccess,
    priority: NotificationPriority.High,
    titleEn: '⚡ VIP Early Access: Palm Crest East',
    titleAr: '⚡ إطلاق مبكر VIP: بالم كريست إيست',
    bodyEn: 'Palm Crest Developments opened VIP Early Access (24h exclusive window before public release).',
    bodyAr: 'أطلقت بالم كريست وصولاً مبكراً لباقة VIP (حصرية لمدة 24 ساعة قبل السوق العام).',
    deepLink: '/portal/marketplace/projects/p-palm-crest',
    entityType: 'Project',
    entityId: 'p-palm-crest',
    sourceDeveloperTenantId: 'dev-demo',
    isRead: false,
    readAtUtc: null,
    createdAtUtc: new Date(Date.now() - 15 * 60_000).toISOString(),
  },
  {
    id: 'ntf-demo-2',
    type: NotificationType.SponsoredLaunchBoost,
    priority: NotificationPriority.High,
    titleEn: 'Featured Launch: Palm Crest East',
    titleAr: 'إطلاق مميز: بالم كريست إيست',
    bodyEn: 'Palm Crest Developments launched a featured phase. Tap to explore live pricing.',
    bodyAr: 'أطلقت بالم كريست مرحلة مميزة. اضغط لاستكشاف الأسعار والتوفر الآن.',
    deepLink: '/portal/marketplace/projects/p-palm-crest',
    entityType: 'Project',
    entityId: 'p-palm-crest',
    sourceDeveloperTenantId: 'dev-demo',
    isRead: false,
    readAtUtc: null,
    createdAtUtc: new Date(Date.now() - 90 * 60_000).toISOString(),
  },
  {
    id: 'ntf-demo-3',
    type: NotificationType.UnitPriceUpdated,
    priority: NotificationPriority.Normal,
    titleEn: 'Price Update: Palm Crest East',
    titleAr: 'تحديث أسعار: بالم كريست إيست',
    bodyEn: 'Palm Crest Developments updated pricing in Palm Crest East.',
    bodyAr: 'حدّثت بالم كريست الأسعار في مشروع بالم كريست إيست.',
    deepLink: '/portal/marketplace/projects/p-palm-crest',
    entityType: 'Project',
    entityId: 'p-palm-crest',
    sourceDeveloperTenantId: 'dev-demo',
    isRead: true,
    readAtUtc: new Date(Date.now() - 3 * 3_600_000).toISOString(),
    createdAtUtc: new Date(Date.now() - 5 * 3_600_000).toISOString(),
  },
];

let demoPreferences: NotificationPreference[] = [
  { notificationType: NotificationType.VipEarlyAccess, category: 'vip', labelEn: 'VIP Early Access Launches', labelAr: 'إطلاقات VIP المبكرة', inAppEnabled: true, pushEnabled: true, emailEnabled: false },
  { notificationType: NotificationType.PrivateVipInventory, category: 'vip', labelEn: 'Private VIP Partner Units', labelAr: 'وحدات شركاء VIP الخاصين', inAppEnabled: true, pushEnabled: true, emailEnabled: false },
  { notificationType: NotificationType.SponsoredLaunchBoost, category: 'marketplace', labelEn: 'Featured Launch Boosts', labelAr: 'إعلانات الإطلاقات المميزة', inAppEnabled: true, pushEnabled: true, emailEnabled: false },
  { notificationType: NotificationType.NewProjectPublished, category: 'inventory', labelEn: 'New Projects', labelAr: 'المشروعات الجديدة', inAppEnabled: true, pushEnabled: true, emailEnabled: false },
  { notificationType: NotificationType.UnitPriceUpdated, category: 'inventory', labelEn: 'Unit Price Updates', labelAr: 'تحديثات أسعار الوحدات', inAppEnabled: true, pushEnabled: true, emailEnabled: false },
  { notificationType: NotificationType.SpecialOfferPublished, category: 'inventory', labelEn: 'Special Offers', labelAr: 'العروض الخاصة', inAppEnabled: true, pushEnabled: true, emailEnabled: false },
];

const demoQuota: SponsoredPushQuota = {
  dateUtc: new Date().toISOString().slice(0, 10),
  dailyLimit: 1,
  usedToday: 0,
  remainingToday: 1,
  recentDispatches: [],
};

export function handleDemoNotifications(
  method: string,
  path: string,
  urlObj: URL,
  body: Record<string, unknown>,
): Response | null {
  if (path === '/notifications' && method === 'GET') {
    const unreadOnly = urlObj.searchParams.get('unreadOnly') === 'true';
    const items = unreadOnly ? demoNotifications.filter((n) => !n.isRead) : demoNotifications;
    const unreadCount = demoNotifications.filter((n) => !n.isRead).length;
    return json({ items, page: 1, pageSize: 25, totalCount: items.length, unreadCount });
  }
  if (path === '/notifications/unread-count' && method === 'GET') {
    return json({ unreadCount: demoNotifications.filter((n) => !n.isRead).length });
  }
  const readMatch = /^\/notifications\/([^/]+)\/read$/.exec(path);
  if (readMatch && method === 'POST') {
    const target = demoNotifications.find((n) => n.id === readMatch[1]);
    if (target) {
      target.isRead = true;
      target.readAtUtc = new Date().toISOString();
    }
    return new Response(null, { status: 204 });
  }
  if (path === '/notifications/read-all' && method === 'POST') {
    let count = 0;
    for (const item of demoNotifications) {
      if (!item.isRead) {
        item.isRead = true;
        item.readAtUtc = new Date().toISOString();
        count++;
      }
    }
    return json({ markedRead: count });
  }
  if (path === '/notifications/preferences' && method === 'GET') {
    return json(demoPreferences);
  }
  if (path === '/notifications/preferences' && method === 'PUT') {
    const updates = (body.preferences as UpdateNotificationPreferenceItem[] | undefined) ?? [];
    demoPreferences = demoPreferences.map((pref) => {
      const next = updates.find((u) => u.notificationType === pref.notificationType);
      return next ? { ...pref, inAppEnabled: next.inAppEnabled, pushEnabled: next.pushEnabled, emailEnabled: next.emailEnabled } : pref;
    });
    return json(demoPreferences);
  }
  if (path === '/notifications/devices') {
    return new Response(null, { status: 204 });
  }

  if (path === '/marketplace/follows' && method === 'GET') {
    const items: FollowedDeveloper[] = Array.from(followedIds).map((id) => ({
      developerId: id,
      developerName: 'Palm Crest Developments',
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
    return new Response(null, { status: 204 });
  }

  if (path === '/admin/sponsored-campaigns/push-quota' && method === 'GET') {
    return json(demoQuota);
  }
  if (path === '/admin/sponsored-campaigns/anti-spam-limit' && method === 'PUT') {
    const next = Math.min(10, Math.max(1, Number(body.dailyLimit) || 1));
    demoQuota.dailyLimit = next;
    demoQuota.remainingToday = Math.max(0, next - demoQuota.usedToday);
    return json(demoQuota);
  }

  return null;
}
