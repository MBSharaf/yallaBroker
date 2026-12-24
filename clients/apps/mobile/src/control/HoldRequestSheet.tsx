import { useQuery } from '@tanstack/react-query';
import { clientControl } from '@yallabroker/core';
import { clientControlCopy } from '@yallabroker/core/copy';
import { useState } from 'react';
import { textOrNull } from '../developer/InputForm';
import { useLocale } from '../session/locale';
import { useAction } from '../session/useAction';
import { Button } from '../ui/Button';
import { Field } from '../ui/Field';
import { Notice } from '../ui/Pill';
import { Select } from '../ui/Select';
import { Sheet } from '../ui/Sheet';
import { HOLDS_KEY, projectLeadsQuery } from './queries';

const HOURS = [6, 12, 24, 48, 72, 168];

/** A broker asks the developer to keep a unit for a client. */
export function HoldRequestSheet({ unit, onClose }: { unit: { id: string; code: string; projectId: string }; onClose: () => void }) {
  const { locale } = useLocale();
  const t = clientControlCopy[locale];
  const leads = useQuery(projectLeadsQuery(unit.projectId)).data?.items ?? [];
  const [hours, setHours] = useState(24);
  const [leadId, setLeadId] = useState('');
  const [note, setNote] = useState('');
  const [sent, setSent] = useState(false);
  const ask = useAction(() => clientControl.requestHold({ unitId: unit.id, hours, leadId: textOrNull(leadId), note: textOrNull(note) }), { refresh: [HOLDS_KEY], onDone: () => setSent(true) });
  return (
    <Sheet title={t.holdAskTitle(unit.code)} text={t.holdAskText} onClose={onClose}>
      {sent ? (
        <>
          <Notice tone="success">{t.holdSent}</Notice>
          <Button variant="glass" label={t.close} onPress={onClose} />
        </>
      ) : (
        <>
          {ask.error && <Notice tone="danger">{ask.error}</Notice>}
          <Select label={t.holdHours} value={hours} onChange={setHours} options={HOURS.map((count) => ({ value: count, label: t.hours(count) }))} />
          <Select
            label={t.holdClient}
            value={leadId}
            onChange={setLeadId}
            options={[{ value: '', label: t.holdNoClient }, ...leads.map((lead) => ({ value: lead.id, label: `${lead.customerFullName} · ${lead.referenceCode}` }))]}
          />
          <Field label={t.holdNote} value={note} onChangeText={setNote} maxLength={300} />
          <Button label={t.holdSend} busy={ask.busy} onPress={() => ask.run()} />
        </>
      )}
    </Sheet>
  );
}
