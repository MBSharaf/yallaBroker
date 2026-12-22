import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  chatApi,
  CompanyType,
  ConversationState,
  formatDate,
  type ConversationStateValue,
} from '@yallabroker/core';
import { chatCopy, systemNoticeText } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useLocale } from '../../session/locale';
import { useCurrentUser } from '../../session/session';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Choices } from '../../ui/Choices';
import { Pill } from '../../ui/Pill';
import { LocaleButton, QueryView, Screen } from '../../ui/Screen';
import { colors } from '../../ui/theme';
import { Txt } from '../../ui/Txt';

type FilterValue = 'all' | 'ai' | 'waiting' | 'human';

const FILTER_TO_STATE: Record<FilterValue, ConversationStateValue | undefined> = {
  all: undefined,
  ai: ConversationState.AiActive,
  waiting: ConversationState.WaitingForHuman,
  human: ConversationState.HumanActive,
};

export default function ChatTabScreen() {
  const { locale } = useLocale();
  const t = chatCopy(locale);
  const user = useCurrentUser();
  const queryClient = useQueryClient();
  const isDeveloper = user.data?.companyType === CompanyType.Developer;

  const [filter, setFilter] = useState<FilterValue>('all');

  const listQuery = useQuery({
    queryKey: ['mobile', 'chat', 'list', filter],
    queryFn: () => chatApi.listConversations({ state: FILTER_TO_STATE[filter], pageSize: 30 }),
    refetchInterval: 15_000,
  });

  const devDashQuery = useQuery({
    queryKey: ['mobile', 'chat', 'dev-dashboard'],
    queryFn: () => chatApi.developerDashboard(),
    enabled: isDeveloper,
    refetchInterval: 15_000,
  });

  const takeoverMutation = useMutation({
    mutationFn: ({ id, rowVersion }: { id: string; rowVersion: string }) => chatApi.takeover(id, rowVersion),
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: ['mobile', 'chat'] });
      router.push(`/chat/${updated.id}` as never);
    },
  });

  const stateLabel = (state: ConversationStateValue) => {
    if (state === ConversationState.HumanActive) return t.states.humanActive;
    if (state === ConversationState.WaitingForHuman) return t.states.waitingForHuman;
    if (state === ConversationState.Closed) return t.states.closed;
    if (state === ConversationState.Archived) return t.states.archived;
    return t.states.aiActive;
  };

  const stateTone = (state: ConversationStateValue) => {
    if (state === ConversationState.HumanActive) return 'success' as const;
    if (state === ConversationState.WaitingForHuman) return 'gold' as const;
    return 'neutral' as const;
  };

  return (
    <Screen
      title={t.title}
      subtitle={t.subtitle}
      action={<LocaleButton />}
      onRefresh={async () => {
        await listQuery.refetch();
        if (isDeveloper) await devDashQuery.refetch();
      }}
    >
      {isDeveloper && devDashQuery.data && (
        <Card hero style={{ gap: 8 }}>
          <Txt look="heading" bold color={colors.white}>
            {t.dashboard.title}
          </Txt>
          <View style={{ flexDirection: 'row', gap: 16, flexWrap: 'wrap' }}>
            <View>
              <Txt look="title" bold color={colors.white}>
                {devDashQuery.data.kpis.aiActiveCount}
              </Txt>
              <Txt look="small" color={colors.mintTint}>
                {t.dashboard.aiActiveKpi}
              </Txt>
            </View>
            <View>
              <Txt look="title" bold color={colors.vipGoldBg}>
                {devDashQuery.data.kpis.waitingForHumanCount}
              </Txt>
              <Txt look="small" color={colors.mintTint}>
                {t.dashboard.waitingHumanKpi}
              </Txt>
            </View>
            <View>
              <Txt look="title" bold color={colors.white}>
                {devDashQuery.data.kpis.humanActiveCount}
              </Txt>
              <Txt look="small" color={colors.mintTint}>
                {t.dashboard.humanActiveKpi}
              </Txt>
            </View>
          </View>
        </Card>
      )}

      <Choices<FilterValue>
        label={t.title}
        value={filter}
        onChange={setFilter}
        options={[
          { value: 'all', label: t.filters.all },
          { value: 'ai', label: t.filters.aiActive },
          { value: 'waiting', label: t.filters.waiting },
          { value: 'human', label: t.filters.humanActive },
        ]}
      />

      <QueryView query={listQuery}>
        {(page) =>
          page.items.length === 0 ? (
            <Card style={{ gap: 6 }}>
              <Txt bold>{t.emptyListTitle}</Txt>
              <Txt look="small" color={colors.slate500}>
                {t.emptyListBody}
              </Txt>
            </Card>
          ) : (
            <View style={{ gap: 10 }}>
              {page.items.map((item) => (
                <Card key={item.id} style={{ gap: 8 }}>
                  <Pressable
                    onPress={() => router.push(`/chat/${item.id}` as never)}
                    style={{ gap: 6 }}
                  >
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <Txt bold style={{ flex: 1 }}>
                        {isDeveloper ? `${item.brokerageName} · ${item.brokerDisplayName}` : item.developerName}
                      </Txt>
                      <Pill tone={stateTone(item.state)} label={stateLabel(item.state)} />
                    </View>
                    {item.contextProjectName && (
                      <Txt look="small" color={colors.slate500}>
                        {item.contextProjectName}
                      </Txt>
                    )}
                    {item.lastMessagePreview && (
                      <Txt look="small" numberOfLines={2}>
                        {systemNoticeText(item.lastMessagePreview, locale)}
                      </Txt>
                    )}
                    <Txt look="small" color={colors.slate500}>
                      {formatDate(item.lastMessageAtUtc, locale)}
                    </Txt>
                  </Pressable>

                  {isDeveloper &&
                    item.state !== ConversationState.HumanActive &&
                    item.state !== ConversationState.Closed && (
                      <Button
                        small
                        label={t.actions.takeover}
                        busy={takeoverMutation.isPending}
                        onPress={() => takeoverMutation.mutate({ id: item.id, rowVersion: item.rowVersion })}
                      />
                    )}
                </Card>
              ))}
            </View>
          )
        }
      </QueryView>
    </Screen>
  );
}
