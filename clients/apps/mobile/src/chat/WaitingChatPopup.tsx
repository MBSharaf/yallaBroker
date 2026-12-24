import { useQuery } from '@tanstack/react-query';
import { chatApi, ConversationState } from '@yallabroker/core';
import { chatCopy, systemNoticeText } from '@yallabroker/core/copy';
import { router, usePathname } from 'expo-router';
import { useState } from 'react';
import { useLocale } from '../session/locale';
import { ConfirmModal } from '../ui/ConfirmModal';
import { Txt } from '../ui/Txt';

/** Calls an employee, on any screen, when the assistant hands a chat over. */
export function WaitingChatPopup() {
  const { locale } = useLocale();
  const t = chatCopy(locale).waiting;
  const pathname = usePathname();
  const [closed, setClosed] = useState<string[]>([]);
  const waiting = useQuery({
    queryKey: ['mobile', 'chat', 'waiting'],
    queryFn: () => chatApi.listConversations({ state: ConversationState.WaitingForHuman, pageSize: 30 }),
    refetchInterval: 15_000,
  }).data?.items ?? [];
  const next = waiting.find((chat) => !closed.includes(chat.id) && pathname !== `/chat/${chat.id}`);
  if (!next) return null;
  const close = () => setClosed((ids) => [...ids, next.id]);
  return (
    <ConfirmModal
      title={t.title}
      confirm={t.open}
      cancel={t.later}
      onClose={close}
      onConfirm={() => {
        close();
        router.push(`/chat/${next.id}?join=1`);
      }}
    >
      <Txt>{t.text(next.brokerDisplayName, next.brokerageName)}</Txt>
      {next.escalationReason ? <Txt look="small">{systemNoticeText(next.escalationReason, locale)}</Txt> : null}
    </ConfirmModal>
  );
}
