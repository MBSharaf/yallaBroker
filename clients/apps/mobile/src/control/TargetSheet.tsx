import { useQuery } from '@tanstack/react-query';
import { companyControl, MembershipStatus, TargetSubject, type TargetSubjectValue } from '@yallabroker/core';
import { companyControlCopy } from '@yallabroker/core/copy';
import { useState } from 'react';
import { useLocale } from '../session/locale';
import { useAction } from '../session/useAction';
import { Button } from '../ui/Button';
import { Choices } from '../ui/Choices';
import { Field } from '../ui/Field';
import { Notice } from '../ui/Pill';
import { Select } from '../ui/Select';
import { Sheet } from '../ui/Sheet';
import { allLeadsQuery, membersQuery, TARGETS_KEY } from './queries';

const MAX_DEALS = 10_000;

export function TargetSheet({ month, isDeveloper, onClose }: { month: string; isDeveloper: boolean; onClose: () => void }) {
  const { locale } = useLocale();
  const t = companyControlCopy[locale];
  const [subject, setSubject] = useState<TargetSubjectValue>(TargetSubject.Employee);
  const [who, setWho] = useState('');
  const [deals, setDeals] = useState('');
  const [sales, setSales] = useState('');
  const members = useQuery(membersQuery).data ?? [];
  // The brokerages that already bring clients.
  const leads = useQuery({ ...allLeadsQuery, enabled: isDeveloper }).data?.items ?? [];
  const people =
    subject === TargetSubject.Employee
      ? members.filter(({ status }) => status === MembershipStatus.Active).map(({ userId, fullName }) => ({ value: userId, label: fullName }))
      : [...new Map(leads.map((lead) => [lead.brokerageTenantId, lead.brokerageName]))].map(([value, label]) => ({ value, label }));
  const save = useAction(() => companyControl.saveTarget({ month, subject, subjectId: who, deals: Number(deals), salesValue: Number(sales) }), { refresh: [TARGETS_KEY], onDone: onClose });
  const isValid = who !== '' && Number.isInteger(Number(deals)) && Number(deals) >= 1 && Number(deals) <= MAX_DEALS && Number(sales) >= 0;
  return (
    <Sheet title={t.targetAdd} text={t.targetText} onClose={onClose}>
      {save.error && <Notice tone="danger">{save.error}</Notice>}
      {isDeveloper && (
        <Choices
          label={t.targetWho}
          value={subject}
          options={Object.values(TargetSubject).map((value) => ({ value, label: t.targetSubjects[value] }))}
          onChange={(next) => {
            setSubject(next);
            setWho('');
          }}
        />
      )}
      <Select label={isDeveloper ? t.targetSubjects[subject] : t.targetWho} placeholder="—" value={who} onChange={setWho} options={people} />
      <Field code label={t.targetDeals} value={deals} onChangeText={setDeals} keyboardType="number-pad" />
      <Field code label={t.targetSales} value={sales} onChangeText={setSales} keyboardType="decimal-pad" />
      <Button label={t.save} busy={save.busy} disabled={!isValid} onPress={() => save.run()} />
    </Sheet>
  );
}
