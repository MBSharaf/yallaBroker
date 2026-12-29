import { useQuery } from '@tanstack/react-query';
import { assistantWait, chatApi, ChatSenderType, CompanyType, ConversationState, writeMessage, type ChatMessage, type ConversationSummary } from '@yallabroker/core';
import { chatCopy } from '@yallabroker/core/copy';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Bubble } from '../../chat/Bubble';
import { ChatComposer } from '../../chat/ChatComposer';
import { MessageList } from '../../chat/MessageList';
import { CHAT, useOutbox } from '../../chat/useOutbox';
import { useLocale } from '../../session/locale';
import { usePermissions } from '../../session/permissions';
import { useCurrentUser } from '../../session/session';
import { useAction } from '../../session/useAction';
import { Button } from '../../ui/Button';
import { ConfirmModal } from '../../ui/ConfirmModal';
import { Dots } from '../../ui/motion';
import { Notice, type Tone } from '../../ui/Pill';
import { QueryView, Screen } from '../../ui/Screen';
import { colors } from '../../ui/theme';
import { Txt } from '../../ui/Txt';

export default function MobileChatConversationScreen() {
  const { id = '', join } = useLocalSearchParams<{ id: string; join?: string }>();
  const { locale } = useLocale();
  const t = chatCopy(locale);
  const user = useCurrentUser();
  const { can } = usePermissions();
  const isDeveloper = user.data?.companyType === CompanyType.Developer;
  const [joining, setJoining] = useState(join === '1');

  const detail = useQuery({ queryKey: [...CHAT, 'detail', id], queryFn: () => chatApi.getConversation(id), enabled: id !== '', refetchInterval: 15_000 });
  const messages = useQuery({ queryKey: [...CHAT, 'messages', id], queryFn: () => chatApi.listMessages(id, { page: 1, pageSize: 60 }), enabled: id !== '', refetchInterval: 6_000 });
  const total = messages.data?.totalCount;
  useEffect(() => {
    if (id !== '') void chatApi.markRead(id).catch(() => undefined);
  }, [id, total]);

  const summary = detail.data?.summary;
  const refresh = [CHAT];
  const takeover = useAction(() => chatApi.takeover(id, summary?.rowVersion), { refresh, onDone: () => setJoining(false) });
  const handback = useAction(() => chatApi.handbackToAi(id), { refresh });
  const callHuman = useAction(() => chatApi.requestHumanEscalation(id), { refresh });
  const { send, waiting } = useOutbox(id, messages.data?.items ?? []);
  const isClosed = summary?.state === ConversationState.Closed || summary?.state === ConversationState.Archived;
  const mustJoin = isDeveloper && !!summary && !isClosed && summary.state !== ConversationState.HumanActive;
  const error = takeover.error ?? handback.error ?? callHuman.error;

  return (
    <Screen
      fromEnd
      title={summary ? (isDeveloper ? summary.brokerageName : summary.developerName) : t.title}
      subtitle={summary && [isDeveloper && summary.brokerDisplayName, summary.contextProjectName, summary.contextUnitCode].filter(Boolean).join(' · ')}
      onRefresh={() => Promise.all([detail.refetch(), messages.refetch()])}
      footer={
        summary && !isClosed && (
          <View style={{ gap: 8 }}>
            {error && <Notice tone="danger">{error}</Notice>}
            {mustJoin ? (
              can('chat.takeover') && (
                <>
                  <Txt look="small" color={colors.slate600}>{t.developerTakeoverNotice}</Txt>
                  <Button label={t.actions.takeover} onPress={() => setJoining(true)} />
                </>
              )
            ) : (
              <ChatComposer
                conversationId={id}
                onSend={(text, files) =>
                  send(writeMessage('mob', { text, files, senderType: isDeveloper ? ChatSenderType.DeveloperHuman : ChatSenderType.Broker, senderDisplayName: user.data?.fullName ?? '' }))
                }
              />
            )}
          </View>
        )
      }
    >
      <QueryView query={detail}>
        {({ summary: chat }) => (
          <>
            <State chat={chat} />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {isDeveloper && chat.state === ConversationState.HumanActive && can('chat.handback') && <Button small variant="mint" label={t.actions.handbackToAi} busy={handback.busy} onPress={() => handback.run()} />}
              {!isDeveloper && chat.state === ConversationState.AiActive && <Button small variant="glass" label={t.actions.requestHuman} busy={callHuman.busy} onPress={() => callHuman.run()} />}
              {chat.contextProjectId && <Button small variant="glass" label={t.actions.openProject} onPress={() => router.push(`${isDeveloper ? '/project' : '/marketplace/project'}/${chat.contextProjectId}` as never)} />}
            </View>
            <QueryView query={messages} shape="thread">{(page) => {
              const newest = page.items.at(-1);
              return (
                <>
                  <MessageList messages={page.items} waiting={waiting} mine={isDeveloper ? 'developer' : 'broker'} />
                  {chat.state === ConversationState.AiActive && (
                    <AssistantTyping key={newest?.id} newest={newest} name={locale === 'ar' ? chat.assistantDisplayNameAr : chat.assistantDisplayNameEn} />
                  )}
                </>
              );
            }}</QueryView>
          </>
        )}
      </QueryView>
      {joining && mustJoin && (
        <ConfirmModal title={t.join.title} confirm={t.join.confirm} cancel={t.join.cancel} busy={takeover.busy} onConfirm={() => takeover.run()} onClose={() => setJoining(false)}>
          <Txt>{t.join.text(user.data?.fullName ?? '')}</Txt>
          <Txt look="small" color={colors.slate600}>{t.join.back}</Txt>
          {takeover.error && <Notice tone="danger">{takeover.error}</Notice>}
        </ConfirmModal>
      )}
    </Screen>
  );
}

/** Shown while the broker's question is the newest message and the assistant has not answered it yet. */
function AssistantTyping({ newest, name }: { newest: ChatMessage | undefined; name: string }) {
  const { locale } = useLocale();
  const [left, setLeft] = useState(() => assistantWait(newest));
  useEffect(() => {
    if (left <= 0) return;
    const timer = setTimeout(() => setLeft(0), left);
    return () => clearTimeout(timer);
  }, [left]);
  if (left <= 0) return null;
  return (
    <Bubble look="assistant" name={chatCopy(locale).typingText(name)}>
      <Dots tints={[colors.green, colors.badge, '#AFBF28']} />
    </Bubble>
  );
}

/** Who answers now: the assistant, nobody yet, or an employee by name. */
function State({ chat }: { chat: ConversationSummary }) {
  const { locale } = useLocale();
  const t = chatCopy(locale);
  const looks: Record<ConversationSummary['state'], { tone: Tone; text: string }> = {
    1: { tone: 'success', text: t.identity.aiBanner },
    2: { tone: 'lime', text: t.identity.waitingBanner },
    3: { tone: 'gold', text: t.identity.humanBanner(chat.activeHumanDisplayName ?? t.identity.humanBadge) },
    4: { tone: 'neutral', text: t.states.closed },
    5: { tone: 'neutral', text: t.states.archived },
  };
  return <Notice tone={looks[chat.state].tone}>{looks[chat.state].text}</Notice>;
}
