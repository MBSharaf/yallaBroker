import { useQuery, useQueryClient } from '@tanstack/react-query';
import { chatApi, ChatSenderType, CompanyType, ConversationState, isLive, pollEvery, writeMessage } from '@yallabroker/core';
import { chatCopy } from '@yallabroker/core/copy';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, View } from 'react-native';
import { ChatComposer } from '../../chat/ChatComposer';
import { ChatHeader } from '../../chat/ChatHeader';
import { ThreadFooter } from '../../chat/ThreadFooter';
import { ThreadList } from '../../chat/ThreadList';
import { ThreadTyping } from '../../chat/ThreadTyping';
import { useLiveThread } from '../../chat/useLiveChat';
import { CHAT, useOutbox } from '../../chat/useOutbox';
import { useThread } from '../../chat/useThread';
import { useLocale } from '../../session/locale';
import { usePermissions } from '../../session/permissions';
import { useCurrentUser } from '../../session/session';
import { useAction } from '../../session/useAction';
import { Button } from '../../ui/Button';
import { ConfirmModal } from '../../ui/ConfirmModal';
import { Notice } from '../../ui/Pill';
import { QueryView } from '../../ui/Screen';
import { colors } from '../../ui/theme';
import { Txt } from '../../ui/Txt';

const DETAIL_REFRESH_MS = 15_000;

/** Tells the server that the messages were seen, then reloads the lists that count the unread ones. */
function useMarkRead(id: string, total: number | undefined) {
  const queryClient = useQueryClient();
  useEffect(() => {
    if (id === '' || total === undefined) return;
    void chatApi.markRead(id)
      .then(() => Promise.all(['list', 'waiting'].map((part) => queryClient.invalidateQueries({ queryKey: [...CHAT, part] }))))
      .catch(() => undefined);
  }, [id, total, queryClient]);
}

/** One chat: a fixed header, the messages from the newest up, and the writing line under them. */
export default function MobileChatConversationScreen() {
  const { id = '', join } = useLocalSearchParams<{ id: string; join?: string }>();
  const { locale } = useLocale();
  const t = chatCopy(locale);
  const user = useCurrentUser();
  const { can } = usePermissions();
  const isDeveloper = user.data?.companyType === CompanyType.Developer;
  const isBroker = user.data?.companyType === CompanyType.Brokerage;
  const name = user.data?.fullName ?? '';
  const [joining, setJoining] = useState(join === '1');

  const detail = useQuery({ queryKey: [...CHAT, 'detail', id], queryFn: () => chatApi.getConversation(id), enabled: id !== '', refetchInterval: () => pollEvery(isLive('chat', id), DETAIL_REFRESH_MS) });
  const thread = useThread(id);
  useLiveThread(id);
  useMarkRead(id, thread.data?.total);
  const { send, waiting } = useOutbox(id, thread.data?.messages ?? []);

  const chat = detail.data?.summary;
  const refresh = [CHAT];
  const takeover = useAction(() => chatApi.takeover(id, chat?.rowVersion), { refresh, onDone: () => setJoining(false) });
  const handback = useAction(() => chatApi.handbackToAi(id), { refresh });
  const callHuman = useAction(() => chatApi.requestHumanEscalation(id), { refresh });
  const isClosed = chat?.state === ConversationState.Closed || chat?.state === ConversationState.Archived;
  const mustJoin = isDeveloper && !!chat && !isClosed && chat.state !== ConversationState.HumanActive;
  const canHandBack = isDeveloper && chat?.state === ConversationState.HumanActive && can('chat.handback');
  const canCall = isBroker && chat?.state === ConversationState.AiActive;

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: colors.canvas }}>
      <ChatHeader
        chat={chat}
        isDeveloper={isDeveloper}
        action={
          (canHandBack && { label: t.actions.handbackToAi, busy: handback.busy, onPress: () => handback.run() }) ||
          (canCall && { label: t.actions.requestHuman, busy: callHuman.busy, onPress: () => callHuman.run() })
        }
      />
      {chat && thread.data ? (
        <ThreadList
          messages={thread.data.messages}
          waiting={waiting}
          mine={isDeveloper ? 'developer' : 'broker'}
          loadingOlder={thread.isFetchingNextPage}
          onOlder={() => {
            if (thread.hasNextPage && !thread.isFetchingNextPage) void thread.fetchNextPage();
          }}
          end={
            chat.state === ConversationState.AiActive ? (
              <ThreadTyping key={thread.data.messages[0]?.id} newest={thread.data.messages[0]} name={locale === 'ar' ? chat.assistantDisplayNameAr : chat.assistantDisplayNameEn} side={isDeveloper ? 'reader' : 'other'} />
            ) : undefined
          }
        />
      ) : (
        <View style={{ flex: 1, padding: 16 }}>
          <QueryView query={detail} shape="thread">{() => <QueryView query={thread} shape="thread">{() => null}</QueryView>}</QueryView>
        </View>
      )}
      {chat && user.data && (
        <ThreadFooter error={handback.error ?? callHuman.error}>
          {isClosed ? (
            <Txt look="small" color={colors.slate600} style={{ textAlign: 'center' }}>{t.identity.closedBanner}</Txt>
          ) : !mustJoin ? (
            <ChatComposer
              conversationId={id}
              onSend={(text, files) => send(writeMessage('mob', { text, files, senderType: isDeveloper ? ChatSenderType.DeveloperHuman : ChatSenderType.Broker, senderDisplayName: name }))}
            />
          ) : can('chat.takeover') ? (
            <>
              <Txt look="small" color={colors.slate600}>{t.developerTakeoverNotice}</Txt>
              <Button label={t.actions.takeover} onPress={() => setJoining(true)} />
            </>
          ) : (
            <Txt look="small" color={colors.slate600} style={{ textAlign: 'center' }}>{chat.state === ConversationState.AiActive ? t.answers.assistant : t.answers.waiting}</Txt>
          )}
        </ThreadFooter>
      )}
      {joining && mustJoin && (
        <ConfirmModal title={t.join.title} confirm={t.join.confirm} cancel={t.join.cancel} busy={takeover.busy} onConfirm={() => takeover.run()} onClose={() => setJoining(false)}>
          <Txt>{t.join.text(name)}</Txt>
          <Txt look="small" color={colors.slate600}>{t.join.back}</Txt>
          {takeover.error && <Notice tone="danger">{takeover.error}</Notice>}
        </ConfirmModal>
      )}
    </KeyboardAvoidingView>
  );
}
