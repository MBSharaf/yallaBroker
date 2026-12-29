import { useQuery } from '@tanstack/react-query';
import { formatDate, supportApi } from '@yallabroker/core';
import { supportCopy } from '@yallabroker/core/copy';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Bubble } from '../../chat/Bubble';
import { Composer } from '../../chat/Composer';
import { useLocale } from '../../session/locale';
import { useAction } from '../../session/useAction';
import { TicketStatus } from '../../support/TicketStatus';
import { Notice } from '../../ui/Pill';
import { QueryView, Screen } from '../../ui/Screen';

export default function TicketScreen() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const { locale } = useLocale();
  const t = supportCopy[locale];
  const detail = useQuery({ queryKey: ['support', id], queryFn: () => supportApi.get(id), refetchInterval: 20_000 });
  const [draft, setDraft] = useState('');
  const send = useAction(() => supportApi.send(id, draft.trim()), { refresh: [['support']], onDone: () => setDraft('') });
  return (
    <Screen
      title={detail.data?.ticket.subject ?? ''}
      subtitle={detail.data && `#${detail.data.ticket.reference}`}
      onRefresh={detail.refetch}
      refreshing={detail.isRefetching}
      footer={detail.data && <Composer value={draft} onChange={setDraft} placeholder={t.write} sendLabel={t.send} busy={send.busy} onSend={() => send.run()} />}
    >
      <QueryView query={detail} shape="thread">
        {({ ticket, messages }) => (
          <>
            <TicketStatus status={ticket.status} />
            {messages.map((message) => (
              <Bubble key={message.id} look={message.isFromPlatform ? 'assistant' : 'mine'} name={message.isFromPlatform ? t.team : t.you} time={formatDate(message.createdAtUtc, locale)} text={message.body} />
            ))}
            {send.error && <Notice tone="danger">{send.error}</Notice>}
          </>
        )}
      </QueryView>
    </Screen>
  );
}
