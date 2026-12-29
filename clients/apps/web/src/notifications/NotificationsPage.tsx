import { useQuery } from '@tanstack/react-query';
import {
  CompanyType,
  followsApi,
  readInstantly,
  withPending,
  formatDate,
  notificationsApi,
  NotificationType,
  type NotificationItem,
  type NotificationPreference,
  type Toggle,
  type UpdateNotificationPreferenceItem,
} from '@yallabroker/core';
import { notificationsCopy } from '@yallabroker/core/copy';
import { buttonClass, cn, GlassButton, GlassCard, Notice, StatusPill, useLocale } from '@yallabroker/ui';
import { ArrowUpRight, Bell, BellRing, CheckCheck, Crown, Megaphone, SlidersHorizontal, Sparkles, UserMinus } from '@yallabroker/ui/icons';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { useUser } from '../session/session';
import { useAction, usePending } from '../session/useAction';
import {
  followedDevelopersQuery,
  FOLLOW_QUEUE,
  FOLLOWS_KEY,
  NOTIFICATIONS_KEY,
  notificationPreferencesQuery,
  notificationsListQuery,
} from './queries';

type TabId = 'all' | 'unread' | 'following' | 'preferences';

export function NotificationsPage() {
  const { locale } = useLocale();
  const t = notificationsCopy[locale];
  const user = useUser();
  const { can } = usePermissions();
  const isBrokerage = user.companyType === CompanyType.Brokerage;
  const [tab, setTab] = useState<TabId>('all');

  const inbox = useQuery({
    ...notificationsListQuery({ unreadOnly: tab === 'unread' }),
    enabled: tab === 'all' || tab === 'unread',
  });
  const following = useQuery({
    ...followedDevelopersQuery,
    enabled: tab === 'following' && isBrokerage && can('marketplace.view'),
  });
  const followPresses = usePending(FOLLOW_QUEUE);
  const preferences = useQuery({
    ...notificationPreferencesQuery,
    enabled: tab === 'preferences',
  });

  const markAllRead = useAction(() => notificationsApi.markAllRead(), {
    instant: { key: NOTIFICATIONS_KEY, change: (data) => readInstantly(data) },
    refresh: [NOTIFICATIONS_KEY],
  });

  const tabs: { id: TabId; label: string; visible: boolean }[] = [
    { id: 'all', label: t.tabs.all, visible: true },
    { id: 'unread', label: t.tabs.unread, visible: true },
    { id: 'following', label: t.tabs.following, visible: isBrokerage && can('marketplace.view') },
    { id: 'preferences', label: t.tabs.preferences, visible: true },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label={t.title} className="flex flex-wrap gap-2">
          {tabs
            .filter((item) => item.visible)
            .map((item) => (
              <GlassButton
                key={item.id}
                role="tab"
                aria-selected={tab === item.id}
                size="sm"
                variant={tab === item.id ? 'primary' : 'glass'}
                onClick={() => setTab(item.id)}
              >
                {item.id === 'preferences' && <SlidersHorizontal aria-hidden className="size-3.5" />}
                {item.label}
              </GlassButton>
            ))}
        </div>

        {(tab === 'all' || tab === 'unread') && (inbox.data?.unreadCount ?? 0) > 0 && (
          <GlassButton
            size="sm"
            variant="glass"
            disabled={markAllRead.busy}
            onClick={() => markAllRead.run(undefined)}
          >
            <CheckCheck aria-hidden className="size-4" />
            {t.actions.markAllRead}
          </GlassButton>
        )}
      </div>

      {markAllRead.error && <Notice tone="danger">{markAllRead.error}</Notice>}

      {(tab === 'all' || tab === 'unread') && (
        <QueryView query={inbox}>
          {(page) =>
            page.items.length === 0 ? (
              <GlassCard>
                <div className="flex flex-col items-center gap-2 py-12 text-center text-ink-soft">
                  <Bell aria-hidden className="size-8 opacity-40" />
                  <p>{tab === 'unread' ? t.empty.unread : t.empty.all}</p>
                </div>
              </GlassCard>
            ) : (
              <div className="flex flex-col gap-3">
                {page.items.map((item) => (
                  <NotificationCard key={item.id} item={item} />
                ))}
              </div>
            )
          }
        </QueryView>
      )}

      {tab === 'following' && isBrokerage && (
        <QueryView query={following}>
          {(all) => {
            const ids = withPending(all.map((dev) => dev.developerId), followPresses);
            const devs = all.filter((dev) => ids.has(dev.developerId));
            return devs.length === 0 ? (
              <GlassCard>
                <p className="py-10 text-center text-ink-soft">{t.empty.following}</p>
              </GlassCard>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {devs.map((dev) => (
                  <FollowedDeveloperCard
                    key={dev.developerId}
                    developerId={dev.developerId}
                    developerName={dev.developerName}
                    followedAtUtc={dev.followedAtUtc}
                  />
                ))}
              </div>
            );
          }}
        </QueryView>
      )}

      {tab === 'preferences' && (
        <QueryView query={preferences}>
          {(items) => <NotificationPreferencesEditor items={items} />}
        </QueryView>
      )}
    </div>
  );
}

function NotificationCard({ item }: { item: NotificationItem }) {
  const { locale } = useLocale();
  const t = notificationsCopy[locale];
  const navigate = useNavigate();

  const markRead = useAction((id: string) => notificationsApi.markRead(id), {
    instant: { key: NOTIFICATIONS_KEY, change: readInstantly },
    toastError: true,
    refresh: [NOTIFICATIONS_KEY],
  });

  const isVipEarly = item.type === NotificationType.VipEarlyAccess;
  const isPrivateVip = item.type === NotificationType.PrivateVipInventory;
  const isBoost = item.type === NotificationType.SponsoredLaunchBoost;

  const openNotification = () => {
    if (!item.isRead) {
      markRead.run(item.id);
    }
    if (item.deepLink) {
      void navigate(item.deepLink);
    }
  };

  return (
    <GlassCard
      className={cn(
        'flex flex-col gap-3 transition-colors sm:flex-row sm:items-start sm:justify-between',
        !item.isRead && 'border-emerald-deep/40 bg-emerald-deep/[0.03]',
      )}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {!item.isRead && <StatusPill tone="success">{t.badges.unread}</StatusPill>}
          {isVipEarly && (
            <StatusPill tone="gold">
              <Sparkles aria-hidden className="size-3" />
              {t.badges.vipEarlyAccess}
            </StatusPill>
          )}
          {isPrivateVip && (
            <StatusPill tone="gold">
              <Crown aria-hidden className="size-3" />
              {t.badges.privateVip}
            </StatusPill>
          )}
          {isBoost && (
            <StatusPill tone="gold">
              <Megaphone aria-hidden className="size-3" />
              {t.badges.sponsoredBoost}
            </StatusPill>
          )}
          {!isVipEarly && !isPrivateVip && !isBoost && (
            <StatusPill>
              <BellRing aria-hidden className="size-3" />
              {t.typeLabels[item.type]}
            </StatusPill>
          )}
          <span className="text-xs text-ink-soft">{formatDate(item.createdAtUtc, locale)}</span>
        </div>

        <h2 className="text-base font-semibold wrap-anywhere">
          {locale === 'ar' ? item.titleAr : item.titleEn}
        </h2>
        <p className="text-sm text-ink-soft wrap-anywhere">
          {locale === 'ar' ? item.bodyAr : item.bodyEn}
        </p>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {!item.isRead && (
          <GlassButton
            size="sm"
            variant="ghost"
            onClick={() => markRead.run(item.id)}
          >
            {t.actions.markRead}
          </GlassButton>
        )}
        {item.deepLink && (
          <GlassButton size="sm" variant="primary" onClick={openNotification}>
            {t.actions.openLink}
            <ArrowUpRight aria-hidden className="size-3.5 rtl:-scale-x-100" />
          </GlassButton>
        )}
      </div>
    </GlassCard>
  );
}

function FollowedDeveloperCard({
  developerId,
  developerName,
  followedAtUtc,
}: {
  developerId: string;
  developerName: string;
  followedAtUtc: string;
}) {
  const { locale } = useLocale();
  const t = notificationsCopy[locale];
  const unfollow = useAction(({ id }: Toggle) => followsApi.unfollow(id), {
    queue: FOLLOW_QUEUE,
    toastError: true,
    refresh: [FOLLOWS_KEY],
  });

  return (
    <GlassCard className="flex flex-col gap-3">
      <div>
        <h2 className="text-base font-semibold wrap-anywhere">{developerName}</h2>
        <p className="mt-0.5 text-xs text-ink-soft">{formatDate(followedAtUtc, locale)}</p>
      </div>
      <div className="mt-auto flex items-center gap-2">
        <Link
          to={`/portal/marketplace/developers/${developerId}`}
          className={cn(buttonClass({ variant: 'glass', size: 'sm' }), 'flex-1')}
        >
          {t.actions.openLink}
        </Link>
        <GlassButton
          size="sm"
          variant="ghost"
          className="text-danger"
          onClick={() => unfollow.run({ id: developerId, on: false })}
        >
          <UserMinus aria-hidden className="size-4" />
          {t.actions.unfollow}
        </GlassButton>
      </div>
    </GlassCard>
  );
}

function NotificationPreferencesEditor({ items }: { items: NotificationPreference[] }) {
  const { locale } = useLocale();
  const t = notificationsCopy[locale];
  const [draft, setDraft] = useState<Record<number, UpdateNotificationPreferenceItem>>(() =>
    Object.fromEntries(
      items.map((item) => [
        item.notificationType,
        {
          notificationType: item.notificationType,
          inAppEnabled: item.inAppEnabled,
          pushEnabled: item.pushEnabled,
          emailEnabled: item.emailEnabled,
        },
      ]),
    ),
  );

  const save = useAction(
    () => notificationsApi.updatePreferences(Object.values(draft)),
    {
      done: t.actions.savedToast,
      refresh: [NOTIFICATIONS_KEY],
    },
  );

  const toggleChannel = (
    type: NotificationPreference['notificationType'],
    channel: 'inAppEnabled' | 'pushEnabled' | 'emailEnabled',
  ) => {
    setDraft((prev) => {
      const current = prev[type] ?? {
        notificationType: type,
        inAppEnabled: true,
        pushEnabled: true,
        emailEnabled: false,
      };
      return {
        ...prev,
        [type]: {
          ...current,
          [channel]: !current[channel],
        },
      };
    });
  };

  const grouped = new Map<string, NotificationPreference[]>();
  for (const item of items) {
    const list = grouped.get(item.category);
    if (list) list.push(item);
    else grouped.set(item.category, [item]);
  }

  return (
    <div className="flex flex-col gap-5">
      {save.error && <Notice tone="danger">{save.error}</Notice>}
      {Array.from(grouped.entries()).map(([category, groupItems]) => (
        <GlassCard key={category} className="flex flex-col gap-3">
          <h2 className="text-base font-semibold">{t.categories[category] ?? category}</h2>
          <div className="divide-y divide-hairline">
            {groupItems.map((item) => {
              const state = draft[item.notificationType] ?? item;
              return (
                <div
                  key={item.notificationType}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <span className="text-sm font-semibold">
                    {locale === 'ar' ? item.labelAr : item.labelEn}
                  </span>
                  <div className="flex flex-wrap items-center gap-4 text-xs">
                    <label className="inline-flex cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        className="size-4 accent-emerald-deep"
                        checked={state.inAppEnabled}
                        onChange={() => toggleChannel(item.notificationType, 'inAppEnabled')}
                      />
                      {t.channels.inApp}
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        className="size-4 accent-emerald-deep"
                        checked={state.pushEnabled}
                        onChange={() => toggleChannel(item.notificationType, 'pushEnabled')}
                      />
                      {t.channels.push}
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        className="size-4 accent-emerald-deep"
                        checked={state.emailEnabled}
                        onChange={() => toggleChannel(item.notificationType, 'emailEnabled')}
                      />
                      {t.channels.email}
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
        </GlassCard>
      ))}

      <div className="flex justify-end">
        <GlassButton disabled={save.busy} onClick={() => save.run(undefined)}>
          {save.busy ? t.actions.saving : t.actions.savePreferences}
        </GlassButton>
      </div>
    </div>
  );
}
