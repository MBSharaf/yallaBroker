import { useQuery } from '@tanstack/react-query';
import { clientControl } from '@yallabroker/core';
import { clientControlCopy } from '@yallabroker/core/copy';
import { GlassButton, Modal, Notice, SelectField, TextField, useLocale } from '@yallabroker/ui';
import { onFields } from '../account/onFields';
import { crmLeadsQuery } from '../crm/queries';
import { textOrNull } from '../developer/formValues';
import { useAction } from '../session/useAction';
import { HOLDS_KEY } from './queries';

const HOURS = [6, 12, 24, 48, 72, 168];

export function HoldRequestDialog({ unit, onClose }: { unit: { id: string; code: string; projectId: string }; onClose: () => void }) {
  const { locale } = useLocale();
  const t = clientControlCopy[locale];
  const leads = useQuery(crmLeadsQuery({ projectId: unit.projectId })).data?.items ?? [];
  const ask = useAction(clientControl.requestHold, { done: t.holdSent, refresh: [HOLDS_KEY], onDone: onClose });
  return (
    <Modal open onClose={onClose} closeLabel={t.close} title={t.holdAskTitle(unit.code)} description={t.holdAskText}>
      <form
        className="flex flex-col gap-5"
        onSubmit={onFields<'hours' | 'leadId' | 'note'>(({ hours, leadId, note }) =>
          ask.run({ unitId: unit.id, hours: Number(hours), leadId: textOrNull(leadId), note: textOrNull(note) }))}
      >
        {ask.error && <Notice tone="danger">{ask.error}</Notice>}
        <SelectField name="hours" label={t.holdHours} defaultValue="24" options={HOURS.map((count) => ({ value: String(count), label: t.hours(count) }))} />
        <SelectField
          name="leadId"
          label={t.holdClient}
          options={[{ value: '', label: t.holdNoClient }, ...leads.map((lead) => ({ value: lead.id, label: `${lead.customerFullName} · ${lead.referenceCode}` }))]}
        />
        <TextField name="note" label={t.holdNote} maxLength={300} />
        <GlassButton type="submit" disabled={ask.busy}>{t.holdSend}</GlassButton>
      </form>
    </Modal>
  );
}
