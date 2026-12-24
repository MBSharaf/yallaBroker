import { useQuery } from '@tanstack/react-query';
import { clientControl, formatDate, type FollowUp } from '@yallabroker/core';
import { clientControlCopy } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import Check from 'lucide-react-native/icons/check';
import Trash2 from 'lucide-react-native/icons/trash-2';
import { useState } from 'react';
import { View } from 'react-native';
import { useLocale } from '../session/locale';
import { useAction } from '../session/useAction';
import { Button, IconButton } from '../ui/Button';
import { Card } from '../ui/Card';
import { Field } from '../ui/Field';
import { Notice, Pill } from '../ui/Pill';
import { colors } from '../ui/theme';
import { Txt } from '../ui/Txt';
import { FOLLOW_UPS_KEY, followUpsQuery } from './queries';
import { momentOf, WhenPicker, type When } from './WhenPicker';

const TOMORROW_NOON: When = { day: 1, hour: 12 };

/** The reminders of one client, with a short form to add one. */
export function LeadFollowUps({ leadId }: { leadId: string }) {
  const { locale } = useLocale();
  const t = clientControlCopy[locale];
  const items = useQuery(followUpsQuery(leadId)).data ?? [];
  const [title, setTitle] = useState('');
  const [when, setWhen] = useState(TOMORROW_NOON);
  const plan = useAction(() => clientControl.planFollowUp(leadId, { title: title.trim(), dueAtUtc: momentOf(Date.now(), when.day, when.hour).toISOString() }), {
    refresh: [FOLLOW_UPS_KEY],
    onDone: () => {
      setTitle('');
      setWhen(TOMORROW_NOON);
    },
  });
  return (
    <Card>
      <Txt look="heading">{t.followUps}</Txt>
      {plan.error && <Notice tone="danger">{plan.error}</Notice>}
      <Field label={t.followUpWhat} value={title} onChangeText={setTitle} maxLength={200} />
      <WhenPicker value={when} onChange={setWhen} />
      <Button small label={t.followUpAdd} busy={plan.busy} disabled={!title.trim()} onPress={() => plan.run()} />
      {items.length === 0 ? <Txt look="small" color={colors.slate600}>{t.followUpsEmpty}</Txt> : <FollowUpList items={items} />}
    </Card>
  );
}

/** Reminders with "done" and "delete". Over all clients, the name opens the client. */
export function FollowUpList({ items, withClient = false }: { items: FollowUp[]; withClient?: boolean }) {
  const { locale } = useLocale();
  const t = clientControlCopy[locale];
  const [openedAt] = useState(Date.now);
  const refresh = [FOLLOW_UPS_KEY];
  const complete = useAction(clientControl.completeFollowUp, { refresh });
  const remove = useAction(clientControl.removeFollowUp, { refresh });
  const error = complete.error ?? remove.error;
  return (
    <View style={{ gap: 4 }}>
      {error && <Notice tone="danger">{error}</Notice>}
      {items.map((item) => (
        <View key={item.id} style={{ gap: 6, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 12, paddingBottom: 6 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
            <Txt bold style={{ flex: 1 }}>{item.title}</Txt>
            {item.doneAtUtc ? <Pill tone="success" label={t.followUpDone} /> : Date.parse(item.dueAtUtc) < openedAt && <Pill tone="danger" label={t.overdue} />}
          </View>
          <Txt look="small" color={colors.slate600}>{formatDate(item.dueAtUtc, locale)}</Txt>
          {!item.doneAtUtc && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
              <Button small variant="glass" icon={Check} label={t.followUpDone} accessibilityLabel={`${t.followUpDone}: ${item.title}`} busy={complete.busy} onPress={() => complete.run(item.id)} />
              {withClient && <Button small variant="glass" label={item.customerFullName} onPress={() => router.push(`/crm/lead/${item.leadId}`)} />}
              <IconButton icon={Trash2} color={colors.danger} label={`${t.followUpRemove}: ${item.title}`} disabled={remove.busy} onPress={() => remove.run(item.id)} />
            </View>
          )}
        </View>
      ))}
    </View>
  );
}
