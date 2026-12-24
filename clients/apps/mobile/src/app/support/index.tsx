import { useQuery } from '@tanstack/react-query';
import { SUPPORT_TOPICS, supportApi, type SupportTopic } from '@yallabroker/core';
import { supportCopy } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useLocale, useTr } from '../../session/locale';
import { useAction } from '../../session/useAction';
import { TicketStatus } from '../../support/TicketStatus';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Field } from '../../ui/Field';
import { Notice } from '../../ui/Pill';
import { QueryView, Screen } from '../../ui/Screen';
import { Select } from '../../ui/Select';
import { colors } from '../../ui/theme';
import { Txt } from '../../ui/Txt';

/** The company's support tickets, and a form for a new one. */
export default function SupportScreen() {
  const { locale } = useLocale();
  const tr = useTr();
  const t = supportCopy[locale];
  const tickets = useQuery({ queryKey: ['support', 'list'], queryFn: supportApi.list });
  return (
    <Screen title={tr('Support', 'الدعم')} onRefresh={tickets.refetch} refreshing={tickets.isRefetching}>
      <QueryView query={tickets}>
        {(items) => (
          <Card style={{ gap: 4 }}>
            <Txt look="heading">{t.yours}</Txt>
            {items.length === 0 && <Txt look="small" color={colors.slate600}>{t.none}</Txt>}
            {items.map((ticket) => (
              <Pressable key={ticket.id} accessibilityRole="button" accessibilityLabel={ticket.subject} onPress={() => router.push(`/support/${ticket.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, borderTopWidth: 1, borderTopColor: colors.line, paddingVertical: 8 }}>
                <View style={{ flex: 1 }}>
                  <Txt bold>{ticket.subject}</Txt>
                  <Txt code look="small" color={colors.slate600}>#{ticket.reference}</Txt>
                </View>
                <TicketStatus status={ticket.status} />
              </Pressable>
            ))}
          </Card>
        )}
      </QueryView>
      <NewTicket />
    </Screen>
  );
}

function NewTicket() {
  const { locale } = useLocale();
  const t = supportCopy[locale];
  const [subject, setSubject] = useState('');
  const [topic, setTopic] = useState<SupportTopic>('projects');
  const [message, setMessage] = useState('');
  const open = useAction(() => supportApi.open({ subject: subject.trim(), topic, message: message.trim() }), {
    refresh: [['support']],
    onDone: ({ ticket }) => {
      setSubject('');
      setMessage('');
      router.push(`/support/${ticket.id}`);
    },
  });
  return (
    <Card style={{ gap: 12 }}>
      <Txt look="heading">{t.open}</Txt>
      {open.error && <Notice tone="danger">{open.error}</Notice>}
      <Field label={t.subject} value={subject} onChangeText={setSubject} maxLength={160} />
      <Select label={t.topic} value={topic} onChange={setTopic} options={SUPPORT_TOPICS.map((value) => ({ value, label: t.topics[value] }))} />
      <Field label={t.message} value={message} onChangeText={setMessage} maxLength={4000} multiline />
      <Button label={t.opening} busy={open.busy} disabled={!subject.trim() || !message.trim()} onPress={() => open.run()} />
    </Card>
  );
}
