import { useQuery } from '@tanstack/react-query';
import { canOfferDealFor, crmApi, errorMessage } from '@yallabroker/core';
import { clientControlCopy } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { numberOrNull, textOrNull } from '../developer/InputForm';
import { useLocale } from '../session/locale';
import { useAction } from '../session/useAction';
import { Button } from '../ui/Button';
import { Field } from '../ui/Field';
import { Notice } from '../ui/Pill';
import { Select } from '../ui/Select';
import { Sheet } from '../ui/Sheet';
import { CRM_KEY, projectLeadsQuery } from './queries';

interface OfferClientSheetProps {
  unit: { id: string; code: string; projectId: string; price: number };
  onClose: () => void;
  onRegister: () => void;
}

/** A broker offers a deal on a unit for one of their clients. The developer answers within 7 days. */
export function OfferClientSheet({ unit, onClose, onRegister }: OfferClientSheetProps) {
  const { locale } = useLocale();
  const t = clientControlCopy[locale];
  const found = useQuery(projectLeadsQuery(unit.projectId));
  const clients = (found.data?.items ?? []).filter(canOfferDealFor);
  const [picked, setPicked] = useState('');
  const [value, setValue] = useState(String(unit.price));
  const [note, setNote] = useState('');
  const leadId = picked || (clients[0]?.id ?? '');
  const offer = useAction(() => crmApi.offerDeal({ leadId, unitId: unit.id, dealValue: numberOrNull(value) ?? 0, note: textOrNull(note) }), {
    refresh: [CRM_KEY],
    onDone: ({ summary }) => {
      onClose();
      router.push(`/crm/deal/${summary.id}`);
    },
  });
  const error = offer.error ?? (found.error ? errorMessage(found.error, locale) : undefined);
  return (
    <Sheet title={t.offerTitle(unit.code)} text={t.offerText} onClose={onClose}>
      {error && <Notice tone="danger">{error}</Notice>}
      {found.isPending && <ActivityIndicator />}
      {found.isSuccess && clients.length === 0 && (
        <>
          <Notice tone="gold">{t.offerNoClient}</Notice>
          <Button variant="warm" label={t.offerRegister} onPress={onRegister} />
        </>
      )}
      {clients.length > 0 && (
        <>
          <Select label={t.offerClient} value={leadId} onChange={setPicked} options={clients.map((client) => ({ value: client.id, label: `${client.customerFullName} · ${client.referenceCode}` }))} />
          <Field code label={t.offerValue} value={value} onChangeText={setValue} keyboardType="decimal-pad" />
          <Field label={t.offerNote} value={note} onChangeText={setNote} placeholder={t.offerNoteHint} maxLength={2000} multiline />
          <Button label={t.offerSend} busy={offer.busy} disabled={!(Number(value) >= 0)} onPress={() => offer.run()} />
        </>
      )}
    </Sheet>
  );
}
