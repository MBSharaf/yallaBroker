import { useQuery } from '@tanstack/react-query';
import { companyControl, formatDate, type CommissionObjection } from '@yallabroker/core';
import { companyControlCopy } from '@yallabroker/core/copy';
import MessageSquare from 'lucide-react-native/icons/message-square';
import { useState } from 'react';
import { View } from 'react-native';
import { useLocale } from '../session/locale';
import { usePermissions } from '../session/permissions';
import { useAction } from '../session/useAction';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Pill } from '../ui/Pill';
import { colors } from '../ui/theme';
import { Txt } from '../ui/Txt';
import { objectionsQuery } from './queries';
import { ReasonSheet } from './ReasonSheet';

const MIN = 5;
const MAX = 1000;

/** What the brokerage says is wrong with a commission, and what the developer answers. */
export function CommissionObjections({ recordId, isDeveloper }: { recordId: string; isDeveloper: boolean }) {
  const { locale } = useLocale();
  const t = companyControlCopy[locale];
  const query = objectionsQuery(recordId);
  const found = useQuery(query);
  const items = found.data ?? [];
  const [open, setOpen] = useState(false);
  const send = useAction((text: string) => companyControl.object(recordId, text), { refresh: [query.queryKey], onDone: () => setOpen(false) });
  // A second objection waits until the first one has an answer.
  const mayObject = !isDeveloper && found.isSuccess && !items.some(({ reply }) => reply === null);
  if (items.length === 0 && !mayObject) return null;
  return (
    <Card>
      <Txt look="heading">{t.objections}</Txt>
      {items.map((item) => <Objection key={item.id} item={item} isDeveloper={isDeveloper} refresh={[...query.queryKey]} />)}
      {mayObject && <Button small variant="glass" icon={MessageSquare} label={t.object} onPress={() => setOpen(true)} />}
      {open && <ReasonSheet danger={false} title={t.object} text={t.objectText} label={t.objectWhat} confirm={t.objectSend} minLength={MIN} maxLength={MAX} busy={send.busy} error={send.error} onClose={() => setOpen(false)} onConfirm={(text) => send.run(text)} />}
    </Card>
  );
}

function Objection({ item, isDeveloper, refresh }: { item: CommissionObjection; isDeveloper: boolean; refresh: unknown[] }) {
  const { locale } = useLocale();
  const t = companyControlCopy[locale];
  const { can } = usePermissions();
  const [answering, setAnswering] = useState(false);
  const answer = useAction((text: string) => companyControl.answerObjection(item.id, text), { refresh: [refresh], onDone: () => setAnswering(false) });
  return (
    <View style={{ gap: 8, borderRadius: 16, padding: 12, backgroundColor: colors.tile }}>
      <Txt look="small" color={colors.slate600}>{item.openedByName} · {formatDate(item.createdAtUtc, locale)}</Txt>
      <Txt>{item.message}</Txt>
      {item.reply !== null ? (
        <View style={{ borderStartWidth: 3, borderStartColor: colors.green, paddingStart: 10 }}>
          <Txt look="small" color={colors.slate600}>{[item.repliedByName, item.repliedAtUtc && formatDate(item.repliedAtUtc, locale)].filter(Boolean).join(' · ')}</Txt>
          <Txt>{item.reply}</Txt>
        </View>
      ) : isDeveloper && can('commissions.approve') ? (
        <Button small label={t.answerSend} onPress={() => setAnswering(true)} />
      ) : (
        <Pill tone="lime" label={t.answerWaiting} />
      )}
      {answering && <ReasonSheet danger={false} title={t.answerSend} label={t.answer} confirm={t.answerSend} minLength={MIN} maxLength={MAX} busy={answer.busy} error={answer.error} onClose={() => setAnswering(false)} onConfirm={(text) => answer.run(text)} />}
    </View>
  );
}
