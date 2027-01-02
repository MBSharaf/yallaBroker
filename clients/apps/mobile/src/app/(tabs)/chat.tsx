import { useQuery } from '@tanstack/react-query';
import { chatApi, CompanyType, ConversationState, formatAgo, isLive, pollEvery, type ConversationStateValue, type ConversationSummary } from '@yallabroker/core';
import { chatCopy, systemNoticeText } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import MessageSquare from 'lucide-react-native/icons/message-square';
import { useState } from 'react';
import { View } from 'react-native';
import { useWaitingChats } from '../../chat/useWaitingChats';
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
import { Txt } from '../../ui/Txt';

type FilterValue = 'all' | 'ai' | 'waiting' | 'human';

const FILTER_TO_STATE: Record<FilterValue, ConversationStateValue | undefined> = {
  all: undefined,
  ai: ConversationState.AiActive,
  waiting: ConversationState.WaitingForHuman,
  human: ConversationState.HumanActive,
};
const TONES: Record<ConversationStateValue, Tone> = { 1: 'success', 2: 'lime', 3: 'gold', 4: 'neutral', 5: 'neutral' };

/** The chats that wait for a person come first, also one that is too old for the first page. The rest stay newest first. */
function waitingFirst(items: ConversationSummary[], waiting: ConversationSummary[]) {
  const known = new Set(items.map(({ id }) => id));
  const all = [...items, ...waiting.filter(({ id }) => !known.has(id))];
  const isWaiting = ({ state }: ConversationSummary) => state === ConversationState.WaitingForHuman;
  return [...all.filter(isWaiting), ...all.filter((chat) => !isWaiting(chat))];
}

/** How many messages of a chat this reader has not seen. */
function Unread({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <View style={{ minWidth: 24, minHeight: 24, borderRadius: 12, paddingHorizontal: 7, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.badge }}>
      <Txt look="small" bold color={colors.white} style={{ textAlign: 'center' }}>{count > 99 ? '99+' : count}</Txt>
    </View>
  );
}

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
    refetchInterval: () => pollEvery(isLive('chat'), 15_000),
  });
  const { chats: waiting } = useWaitingChats();
  const dashboard = useQuery({ queryKey: ['mobile', 'chat', 'dev-dashboard'], queryFn: () => chatApi.developerDashboard(), enabled: isDeveloper, refetchInterval: () => pollEvery(isLive('chat'), 15_000) });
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
        {(page) => {
          const items = waitingFirst(page.items, isDeveloper && filter === 'all' ? waiting : []);
          return items.length === 0 ? (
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
                      accessibilityLabel={chat.unreadCount > 0 ? `${name}: ${t.unread(chat.unreadCount)}` : name}
                      lines={[
                        [chat.contextProjectName, chat.contextUnitCode].filter(Boolean).join(' · '),
                        chat.lastMessagePreview && systemNoticeText(chat.lastMessagePreview, locale),
                        formatAgo(chat.lastMessageAtUtc, locale),
                      ]}
                      end={
                        <View style={{ maxWidth: 120, alignItems: 'flex-end', gap: 6 }}>
                          <Pill tone={TONES[chat.state]} label={names[chat.state]} />
                          <Unread count={chat.unreadCount} />
                        </View>
                      }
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
          );
        }}
      </QueryView>
    </Screen>
  );
}
