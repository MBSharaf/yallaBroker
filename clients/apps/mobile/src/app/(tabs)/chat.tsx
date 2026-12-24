import { useQuery } from '@tanstack/react-query';
import { chatApi, CompanyType, ConversationState, formatAgo, type ConversationStateValue } from '@yallabroker/core';
import { chatCopy, systemNoticeText } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import MessageSquare from 'lucide-react-native/icons/message-square';
import { useState } from 'react';
import { View } from 'react-native';
import { useLocale } from '../../session/locale';
import { usePermissions } from '../../session/permissions';
import { useCurrentUser } from '../../session/session';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Choices } from '../../ui/Choices';
import { Empty } from '../../ui/Empty';
import { Facts } from '../../ui/Facts';
import { Pill, type Tone } from '../../ui/Pill';
import { Row } from '../../ui/Row';
import { QueryView, Screen } from '../../ui/Screen';
import { colors } from '../../ui/theme';

type FilterValue = 'all' | 'ai' | 'waiting' | 'human';

const FILTER_TO_STATE: Record<FilterValue, ConversationStateValue | undefined> = {
  all: undefined,
  ai: ConversationState.AiActive,
  waiting: ConversationState.WaitingForHuman,
  human: ConversationState.HumanActive,
};
const TONES: Record<ConversationStateValue, Tone> = { 1: 'success', 2: 'lime', 3: 'gold', 4: 'neutral', 5: 'neutral' };

export default function ChatTabScreen() {
  const { locale } = useLocale();
  const t = chatCopy(locale);
  const user = useCurrentUser();
  const { can } = usePermissions();
  const isDeveloper = user.data?.companyType === CompanyType.Developer;
  const [filter, setFilter] = useState<FilterValue>('all');
  const list = useQuery({
    queryKey: ['mobile', 'chat', 'list', filter],
    queryFn: () => chatApi.listConversations({ state: FILTER_TO_STATE[filter], pageSize: 50 }),
    refetchInterval: 15_000,
  });
  const dashboard = useQuery({ queryKey: ['mobile', 'chat', 'dev-dashboard'], queryFn: () => chatApi.developerDashboard(), enabled: isDeveloper, refetchInterval: 15_000 });
  const names: Record<ConversationStateValue, string> = { 1: t.states.aiActive, 2: t.states.waitingForHuman, 3: t.states.humanActive, 4: t.states.closed, 5: t.states.archived };

  return (
    <Screen wide tab="main" title={t.title} onRefresh={() => Promise.all([list.refetch(), isDeveloper ? dashboard.refetch() : undefined])}>
      {isDeveloper && dashboard.data && (
        <Card hero>
          <Facts
            onHero
            items={[
              { label: t.dashboard.waitingHumanKpi, value: dashboard.data.kpis.waitingForHumanCount },
              { label: t.dashboard.aiActiveKpi, value: dashboard.data.kpis.aiActiveCount },
              { label: t.dashboard.humanActiveKpi, value: dashboard.data.kpis.humanActiveCount },
            ]}
          />
        </Card>
      )}
      <Choices<FilterValue>
        line
        label={t.title}
        value={filter}
        onChange={setFilter}
        options={[
          { value: 'all', label: t.filters.all },
          { value: 'waiting', label: t.filters.waiting },
          { value: 'ai', label: t.filters.aiActive },
          { value: 'human', label: t.filters.humanActive },
        ]}
      />
      <QueryView query={list}>
        {({ items }) =>
          items.length === 0 ? (
            <Empty icon={MessageSquare} title={t.emptyListTitle} text={t.emptyListBody} />
          ) : (
            <Card style={{ gap: 0 }}>
              {items.map((chat, index) => {
                const name = isDeveloper ? `${chat.brokerageName} · ${chat.brokerDisplayName}` : chat.developerName;
                const open = chat.state !== ConversationState.HumanActive && chat.state !== ConversationState.Closed && chat.state !== ConversationState.Archived;
                return (
                  <View key={chat.id} style={{ borderTopWidth: index === 0 ? 0 : 1, borderTopColor: colors.line, paddingVertical: 4 }}>
                    <Row
                      avatar={isDeveloper ? chat.brokerDisplayName : chat.developerName}
                      title={name}
                      lines={[
                        [chat.contextProjectName, chat.contextUnitCode].filter(Boolean).join(' · '),
                        chat.lastMessagePreview && systemNoticeText(chat.lastMessagePreview, locale),
                        formatAgo(chat.lastMessageAtUtc, locale),
                      ]}
                      end={<Pill tone={TONES[chat.state]} label={names[chat.state]} />}
                      onPress={() => router.push(`/chat/${chat.id}`)}
                    />
                    {isDeveloper && open && can('chat.takeover') && (
                      <View style={{ flexDirection: 'row', paddingStart: 52, paddingBottom: 8 }}>
                        <Button small variant={chat.state === ConversationState.WaitingForHuman ? 'primary' : 'glass'} label={t.actions.takeover} onPress={() => router.push(`/chat/${chat.id}?join=1`)} />
                      </View>
                    )}
                  </View>
                );
              })}
            </Card>
          )
        }
      </QueryView>
    </Screen>
  );
}
