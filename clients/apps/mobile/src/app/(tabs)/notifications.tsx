import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CompanyType,
  followsApi,
  formatAgo,
  formatDate,
  notificationsApi,
  NotificationType,
  errorMessage,
  readInstantly,
  withPending,
  toMobileDeepLink,
  type NotificationItem,
  type NotificationPreference,
  type UpdateNotificationPreferenceItem,
} from '@yallabroker/core';
import { notificationsCopy } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { usePendingFollows, useToggleFollow } from '../../market/useMarket';
import { useLocale } from '../../session/locale';
import { useAction } from '../../session/useAction';
import { registerMobilePushDevice, type PushRegistration } from '../../session/pushDevice';
import { useCurrentUser, useHasMenu } from '../../session/session';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Choices } from '../../ui/Choices';
import { feel } from '../../ui/feel';
import { Pill } from '../../ui/Pill';
import { QueryView, Screen } from '../../ui/Screen';
import { colors } from '../../ui/theme';
import { Txt } from '../../ui/Txt';

type Tab = 'all' | 'unread' | 'following' | 'preferences';

export default function NotificationsTabScreen() {
  const { locale } = useLocale();
  const t = notificationsCopy[locale];
  const queryClient = useQueryClient();
  const user = useCurrentUser();
  const hasMenu = useHasMenu();
  const isBrokerage = user.data?.companyType === CompanyType.Brokerage;

  const [tab, setTab] = useState<Tab>('all');
  const [pushState, setPushState] = useState<PushRegistration | null>(null);
  const [pushError, setPushError] = useState<string | null>(null);
  const [pushBusy, setPushBusy] = useState(false);
  const pushRegistered = pushState === 'registered';
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [draftPrefs, setDraftPrefs] = useState<Record<number, UpdateNotificationPreferenceItem>>({});

  const inbox = useQuery({
    queryKey: ['notifications', 'list', tab === 'unread'],
    queryFn: () => notificationsApi.list({ unreadOnly: tab === 'unread', pageSize: 25 }),
    enabled: tab === 'all' || tab === 'unread',
  });
  const following = useQuery({
    queryKey: ['marketplace', 'follows'],
    queryFn: () => followsApi.list(),
    enabled: tab === 'following' && isBrokerage,
  });
  const preferences = useQuery({
    queryKey: ['notifications', 'preferences'],
    queryFn: () => notificationsApi.preferences(),
    enabled: tab === 'preferences',
  });

  const refreshAll = () => queryClient.invalidateQueries({ queryKey: ['notifications'] });

  // The screen shows them as read at once, and opens the page without waiting for the server.
  const markRead = useAction((id: string) => notificationsApi.markRead(id), { refresh: [['notifications']], instant: { key: ['notifications'], change: readInstantly } });
  const markAllRead = useAction(() => notificationsApi.markAllRead(), { refresh: [['notifications']], instant: { key: ['notifications'], change: (data) => readInstantly(data) }, alertError: true });
  const openNotification = (item: NotificationItem) => {
    if (!item.isRead) markRead.run(item.id);
    if (item.deepLink) router.push(toMobileDeepLink(item.deepLink) as never);
  };

  const follow = useToggleFollow();
  const followPresses = usePendingFollows();

  const enablePush = async () => {
    setPushBusy(true);
    setPushError(null);
    try {
      setPushState(await registerMobilePushDevice(locale));
    } catch (error) {
      setPushError(errorMessage(error, locale));
    } finally {
      setPushBusy(false);
    }
  };

  const togglePref = (pref: NotificationPreference, field: 'inAppEnabled' | 'pushEnabled') => {
    setDraftPrefs((prev) => {
      const current = prev[pref.notificationType] ?? {
        notificationType: pref.notificationType,
        inAppEnabled: pref.inAppEnabled,
        pushEnabled: pref.pushEnabled,
        emailEnabled: pref.emailEnabled,
      };
      return {
        ...prev,
        [pref.notificationType]: {
          ...current,
          [field]: !current[field],
        },
      };
    });
  };

  const savePreferences = async (loaded: NotificationPreference[]) => {
    setSavingPrefs(true);
    try {
      const payload = loaded.map((item) => draftPrefs[item.notificationType] ?? {
        notificationType: item.notificationType,
        inAppEnabled: item.inAppEnabled,
        pushEnabled: item.pushEnabled,
        emailEnabled: item.emailEnabled,
      });
      await notificationsApi.updatePreferences(payload);
      setDraftPrefs({});
      await queryClient.invalidateQueries({ queryKey: ['notifications', 'preferences'] });
    } finally {
      setSavingPrefs(false);
    }
  };

  const options = [
    { value: 'all' as const, label: t.tabs.all },
    { value: 'unread' as const, label: t.tabs.unread },
    ...(isBrokerage ? [{ value: 'following' as const, label: t.tabs.following }] : []),
    { value: 'preferences' as const, label: t.tabs.preferences },
  ];

  return (
    <Screen
      tab={hasMenu ? 'more' : 'main'}
      title={t.title}
      subtitle={t.subtitle}
      onRefresh={refreshAll}
      refreshing={inbox.isRefetching}
    >
      <Choices line label={t.bellLabel} value={tab} onChange={setTab} options={options} />

      {(tab === 'all' || tab === 'unread') && (
        <>
          {(inbox.data?.unreadCount ?? 0) > 0 && (
            <Button small variant="glass" label={t.actions.markAllRead} onPress={() => {
              feel('tap');
              markAllRead.run();
            }} />
          )}
          <QueryView query={inbox}>
            {(page) =>
              page.items.length === 0 ? (
                <Card><Txt color={colors.slate600}>{tab === 'unread' ? t.empty.unread : t.empty.all}</Txt></Card>
              ) : (
                page.items.map((item) => {
                  const isVip = item.type === NotificationType.VipEarlyAccess;
                  const isPrivate = item.type === NotificationType.PrivateVipInventory;
                  const isBoost = item.type === NotificationType.SponsoredLaunchBoost;
                  return (
                    <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={`${t.actions.openLink}: ${locale === 'ar' ? item.titleAr : item.titleEn}`} onPress={() => openNotification(item)} style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}>
                    <Card style={{ gap: 6 }}>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                        {!item.isRead && <Pill tone="success" label={t.badges.unread} />}
                        {isVip && <Pill tone="gold" label={t.badges.vipEarlyAccess} />}
                        {isPrivate && <Pill tone="gold" label={t.badges.privateVip} />}
                        {isBoost && <Pill tone="gold" label={t.badges.sponsoredBoost} />}
                        {!isVip && !isPrivate && !isBoost && <Pill label={t.typeLabels[item.type]} />}
                      </View>
                      <Txt bold>{locale === 'ar' ? item.titleAr : item.titleEn}</Txt>
                      <Txt look="small" color={colors.slate600}>{locale === 'ar' ? item.bodyAr : item.bodyEn}</Txt>
                      <Txt look="small" color={colors.slate500}>{formatAgo(item.createdAtUtc, locale)}</Txt>
                    </Card>
                    </Pressable>
                  );
                })
              )
            }
          </QueryView>
        </>
      )}

      {tab === 'following' && isBrokerage && (
        <QueryView query={following}>
          {(all) => {
            const ids = withPending(all.map((dev) => dev.developerId), followPresses);
            const devs = all.filter((dev) => ids.has(dev.developerId));
            return devs.length === 0 ? (
              <Card><Txt color={colors.slate600}>{t.empty.following}</Txt></Card>
            ) : (
              devs.map((dev) => (
                <Card key={dev.developerId}>
                  <Txt look="heading">{dev.developerName}</Txt>
                  <Txt look="small" color={colors.slate600}>{formatDate(dev.followedAtUtc, locale)}</Txt>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Button
                      small
                      variant="glass"
                      label={t.actions.openLink}
                      onPress={() => router.push(`/marketplace/developer/${dev.developerId}`)}
                    />
                    <Button small variant="danger" label={t.actions.unfollow} onPress={() => follow({ id: dev.developerId, on: false })} />
                  </View>
                </Card>
              ))
            );
          }}
        </QueryView>
      )}

      {tab === 'preferences' && (
        <>
          <Card>
            <Button
              small
              variant={pushRegistered ? 'primary' : 'glass'}
              label={pushRegistered ? t.actions.pushActive : t.actions.enablePush}
              busy={pushBusy}
              onPress={() => void enablePush()}
            />
            {(pushError ?? pushState === 'denied') && (
              <Txt look="small" color={colors.danger}>
                {pushError ?? t.actions.pushDenied}
              </Txt>
            )}
            {pushState === 'unavailable' && (
              <Txt look="small" color={colors.slate600}>
                {t.actions.pushUnavailable}
              </Txt>
            )}
          </Card>
          <QueryView query={preferences}>
            {(items) => (
              <View style={{ gap: 10 }}>
                {items.map((item) => {
                  const state = draftPrefs[item.notificationType] ?? item;
                  return (
                    <Card key={item.notificationType}>
                      <Txt bold>{locale === 'ar' ? item.labelAr : item.labelEn}</Txt>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                        <Button
                          small
                          variant={state.inAppEnabled ? 'primary' : 'glass'}
                          label={`${t.channels.inApp}: ${state.inAppEnabled ? 'ON' : 'OFF'}`}
                          onPress={() => togglePref(item, 'inAppEnabled')}
                        />
                        <Button
                          small
                          variant={state.pushEnabled ? 'primary' : 'glass'}
                          label={`${t.channels.push}: ${state.pushEnabled ? 'ON' : 'OFF'}`}
                          onPress={() => togglePref(item, 'pushEnabled')}
                        />
                      </View>
                    </Card>
                  );
                })}
                <Button
                  label={savingPrefs ? t.actions.saving : t.actions.savePreferences}
                  disabled={savingPrefs}
                  onPress={() => void savePreferences(items)}
                />
              </View>
            )}
          </QueryView>
        </>
      )}
    </Screen>
  );
}
