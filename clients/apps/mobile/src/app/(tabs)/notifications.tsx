import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CompanyType } from '@yallabroker/core';
import { notificationsCopy } from '@yallabroker/core/copy';
import { useState } from 'react';
import { AlertSettings } from '../../notifications/AlertSettings';
import { FollowingList } from '../../notifications/FollowingList';
import { InboxList } from '../../notifications/InboxList';
import { inboxQuery, NOTIFICATIONS_KEY } from '../../notifications/queries';
import { useAudienceCopy } from '../../notifications/useAudienceCopy';
import { useLocale } from '../../session/locale';
import { useCurrentUser, useHasMenu } from '../../session/session';
import { Choices } from '../../ui/Choices';
import { Screen } from '../../ui/Screen';

type Tab = 'all' | 'unread' | 'following' | 'preferences';

export default function NotificationsTabScreen() {
  const { locale } = useLocale();
  const t = notificationsCopy[locale];
  const audience = useAudienceCopy();
  const queryClient = useQueryClient();
  const hasMenu = useHasMenu();
  const isBrokerage = useCurrentUser().data?.companyType === CompanyType.Brokerage;
  const [tab, setTab] = useState<Tab>('all');
  const isInbox = tab === 'all' || tab === 'unread';
  const inbox = useQuery({ ...inboxQuery(tab === 'unread'), enabled: isInbox });

  return (
    <Screen
      tab={hasMenu ? 'more' : 'main'}
      title={t.title}
      subtitle={audience.subtitle}
      onRefresh={() => queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_KEY })}
      refreshing={inbox.isRefetching}
    >
      <Choices
        line
        label={t.bellLabel}
        value={tab}
        onChange={setTab}
        options={[
          { value: 'all', label: t.tabs.all },
          { value: 'unread', label: t.tabs.unread },
          ...(isBrokerage ? [{ value: 'following' as const, label: t.tabs.following }] : []),
          { value: 'preferences', label: t.tabs.preferences },
        ]}
      />
      {isInbox && <InboxList inbox={inbox} empty={tab === 'unread' ? t.empty.unread : audience.empty} />}
      {tab === 'following' && isBrokerage && <FollowingList />}
      {tab === 'preferences' && <AlertSettings />}
    </Screen>
  );
}
