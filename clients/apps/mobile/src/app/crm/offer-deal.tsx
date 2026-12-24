import { useQuery } from '@tanstack/react-query';
import { crmApi, type LeadSummary } from '@yallabroker/core';
import { clientControlCopy } from '@yallabroker/core/copy';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { numberOrNull, textOrNull } from '../../developer/InputForm';
import { useLocale } from '../../session/locale';
import { useAction } from '../../session/useAction';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Field } from '../../ui/Field';
import { Notice } from '../../ui/Pill';
import { QueryView, Screen } from '../../ui/Screen';

/** A broker offers a deal for one of their clients. The developer answers within 7 days. */
export default function OfferDealScreen() {
  const { leadId = '' } = useLocalSearchParams<{ leadId: string }>();
  const { locale } = useLocale();
  const t = clientControlCopy[locale];
  const lead = useQuery({ queryKey: ['mobile', 'crm', 'lead', leadId], queryFn: () => crmApi.getLead(leadId), enabled: leadId !== '' });
  return (
    <Screen title={t.offer} subtitle={t.offerText}>
      <QueryView query={lead}>{({ summary }) => <OfferForm lead={summary} />}</QueryView>
    </Screen>
  );
}

function OfferForm({ lead }: { lead: LeadSummary }) {
  const { locale } = useLocale();
  const t = clientControlCopy[locale];
  const [value, setValue] = useState(lead.customerBudget?.toString() ?? '');
  const [note, setNote] = useState('');
  const offer = useAction(
    () => crmApi.offerDeal({ leadId: lead.id, unitId: lead.unitId, dealValue: numberOrNull(value) ?? 0, note: textOrNull(note) }),
    { refresh: [['mobile', 'crm']], onDone: ({ summary }) => router.replace(`/crm/deal/${summary.id}` as never) },
  );
  const isValid = value.trim() === '' || Number(value) >= 0;
  return (
    <>
      <Card style={{ gap: 12 }}>
        {offer.error && <Notice tone="danger">{offer.error}</Notice>}
        <Field label={t.offerClient} value={[lead.customerFullName, lead.projectName, lead.unitCode].filter(Boolean).join(' · ')} editable={false} />
        <Field label={t.offerValue} value={value} onChangeText={setValue} keyboardType="decimal-pad" code />
        <Field label={t.offerNote} value={note} onChangeText={setNote} placeholder={t.offerNoteHint} multiline />
      </Card>
      <Button label={t.offerSend} busy={offer.busy} disabled={!isValid} onPress={() => offer.run()} />
    </>
  );
}
