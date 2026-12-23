import { useQuery } from '@tanstack/react-query';
import { companyControl, MembershipStatus, TargetSubject, type SaveSalesTarget, type TargetSubjectValue } from '@yallabroker/core';
import { companyControlCopy } from '@yallabroker/core/copy';
import { GlassButton, Modal, Notice, SelectField, TextField, useLocale } from '@yallabroker/ui';
import { useState } from 'react';
import { onFields } from '../account/onFields';
import { crmLeadsQuery } from '../crm/queries';
import { useAction } from '../session/useAction';
import { membersQuery } from '../team/queries';
import { TARGETS_KEY } from './queries';

export function TargetDialog({ month, isDeveloper, onClose }: { month: string; isDeveloper: boolean; onClose: () => void }) {
  const { locale } = useLocale();
  const t = companyControlCopy[locale];
  const [subject, setSubject] = useState<TargetSubjectValue>(TargetSubject.Employee);
  const members = useQuery(membersQuery('')).data ?? [];
  // The brokerages that already bring clients.
  const leads = useQuery({ ...crmLeadsQuery(), enabled: isDeveloper }).data?.items ?? [];
  const people =
    subject === TargetSubject.Employee
      ? members.filter(({ status }) => status === MembershipStatus.Active).map(({ userId, fullName }) => ({ value: userId, label: fullName }))
      : [...new Map(leads.map((lead) => [lead.brokerageTenantId, lead.brokerageName]))].map(([value, label]) => ({ value, label }));
  const save = useAction((target: SaveSalesTarget) => companyControl.saveTarget(target), { done: t.targetSaved, refresh: [TARGETS_KEY], onDone: onClose });
  return (
    <Modal open onClose={onClose} closeLabel={t.close} title={t.targetAdd} description={t.targetText}>
      <form
        className="flex flex-col gap-5"
        onSubmit={onFields<'who' | 'deals' | 'sales'>(({ who, deals, sales }) => save.run({ month, subject, subjectId: who, deals: Number(deals), salesValue: Number(sales) }))}
      >
        {save.error && <Notice tone="danger">{save.error}</Notice>}
        {isDeveloper && (
          <div className="s-chips">
            {Object.values(TargetSubject).map((value) => (
              <GlassButton key={value} type="button" size="sm" variant={value === subject ? 'primary' : 'glass'} aria-pressed={value === subject} onClick={() => setSubject(value)}>
                {t.targetSubjects[value]}
              </GlassButton>
            ))}
          </div>
        )}
        <SelectField key={subject} name="who" required label={t.targetWho} options={people} />
        <TextField name="deals" type="number" min={1} max={10000} required label={t.targetDeals} />
        <TextField name="sales" type="number" min={0} label={t.targetSales} />
        <GlassButton type="submit" disabled={save.busy || people.length === 0}>{t.save}</GlassButton>
      </form>
    </Modal>
  );
}
