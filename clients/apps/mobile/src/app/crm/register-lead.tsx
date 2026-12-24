import { useQuery } from '@tanstack/react-query';
import { crmApi, formatDate, marketplace, type CilReceipt } from '@yallabroker/core';
import { clientControlCopy, crmCopy } from '@yallabroker/core/copy';
import { router, useLocalSearchParams } from 'expo-router';
import Handshake from 'lucide-react-native/icons/handshake';
import Share2 from 'lucide-react-native/icons/share-2';
import { useState } from 'react';
import { Share } from 'react-native';
import { CRM_KEY } from '../../control/queries';
import { numberOrNull, textOrNull } from '../../developer/InputForm';
import { useLocale, useTr } from '../../session/locale';
import { useAction } from '../../session/useAction';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Line } from '../../ui/Facts';
import { Field } from '../../ui/Field';
import { Notice, Pill } from '../../ui/Pill';
import { Screen } from '../../ui/Screen';
import { Select } from '../../ui/Select';
import { Txt } from '../../ui/Txt';

const MOST = 100;
const DIGITS = 8;

/** Registers a client. The time on the receipt proves which brokerage was first. */
export default function RegisterLeadScreen() {
  const params = useLocalSearchParams<{ developerId?: string; projectId?: string; unitId?: string }>();
  const { locale } = useLocale();
  const t = crmCopy[locale].registerForm;
  const [developerId, setDeveloperId] = useState(params.developerId ?? '');
  const [projectId, setProjectId] = useState(params.projectId ?? '');
  const [unitId, setUnitId] = useState(params.unitId ?? '');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [budget, setBudget] = useState('');
  const [note, setNote] = useState('');
  const [receipt, setReceipt] = useState<CilReceipt>();

  const developers = useQuery({ queryKey: ['mobile', 'crm', 'developers'], queryFn: () => marketplace.developers({ pageSize: MOST }) }).data?.items ?? [];
  const projects = useQuery({ queryKey: ['mobile', 'crm', 'projects', developerId], queryFn: () => marketplace.projects({ developerId, pageSize: MOST }), enabled: developerId !== '' }).data?.items ?? [];
  const units = useQuery({ queryKey: ['mobile', 'crm', 'units', projectId], queryFn: () => marketplace.units({ projectId, pageSize: MOST }), enabled: projectId !== '' }).data?.items ?? [];
  const send = useAction(
    () =>
      crmApi.registerLead({
        developerTenantId: developerId, projectId, unitId: textOrNull(unitId), customerFullName: name.trim(), customerPhone: phone.trim(),
        customerBudget: numberOrNull(budget), currencyCode: 'EGP', leadSource: 'Mobile CIL', initialNote: textOrNull(note),
      }),
    { refresh: [CRM_KEY], onDone: setReceipt },
  );
  if (receipt) return <Receipt receipt={receipt} />;

  const isValid = developerId !== '' && projectId !== '' && name.trim() !== '' && phone.replaceAll(/\D/g, '').length >= DIGITS && (budget.trim() === '' || Number(budget) >= 0);
  return (
    <Screen title={t.title} subtitle={t.subtitle}>
      <Card style={{ gap: 14 }}>
        <Field label={`${t.customerName} *`} value={name} onChangeText={setName} placeholder={t.customerNamePlaceholder} autoComplete="off" maxLength={160} />
        <Field code label={`${t.customerPhone} *`} value={phone} onChangeText={setPhone} placeholder={t.customerPhonePlaceholder} keyboardType="phone-pad" />
        <Select
          label={`${t.developer} *`}
          placeholder={t.selectDeveloper}
          value={developerId}
          options={developers.map((item) => ({ value: item.id, label: item.name }))}
          onChange={(value) => {
            setDeveloperId(value);
            setProjectId('');
            setUnitId('');
          }}
        />
        {developerId !== '' && (
          <Select
            label={`${t.project} *`}
            placeholder={t.selectProject}
            value={projectId}
            options={projects.map((item) => ({ value: item.id, label: item.name }))}
            onChange={(value) => {
              setProjectId(value);
              setUnitId('');
            }}
          />
        )}
        {projectId !== '' && units.length > 0 && <Select label={t.unit} value={unitId} options={[{ value: '', label: t.anyUnit }, ...units.map((item) => ({ value: item.id, label: item.code }))]} onChange={setUnitId} />}
        <Field code label={t.customerBudget} value={budget} onChangeText={setBudget} keyboardType="decimal-pad" />
        <Field label={t.initialNote} value={note} onChangeText={setNote} placeholder={t.initialNotePlaceholder} multiline />
        {send.error && <Notice tone="danger">{send.error}</Notice>}
        <Button variant="warm" label={t.submit} busy={send.busy} disabled={!isValid} onPress={() => send.run()} />
      </Card>
    </Screen>
  );
}

function Receipt({ receipt }: { receipt: CilReceipt }) {
  const { locale } = useLocale();
  const tr = useTr();
  const t = crmCopy[locale].receipt;
  const place = [receipt.developerName, receipt.projectName, receipt.unitCode].filter(Boolean).join(' · ');
  const time = formatDate(receipt.submittedAtUtc, locale);
  const text = [`${tr('YallaBroker receipt', 'إيصال يلا بروكر')} ${receipt.referenceCode}`, `${t.customer}: ${receipt.customerFullName}`, place, `${t.timestamp}: ${time}`].join('\n');
  return (
    <Screen noBack title={t.title} subtitle={t.subtitle}>
      <Card hero>
        <Pill tone="success" label={t.badge} />
        <Txt look="title" code>{receipt.referenceCode}</Txt>
        <Line label={t.timestamp}>{time}</Line>
        <Line label={t.customer}>{receipt.customerFullName}</Line>
        <Line label={t.developer}>{place}</Line>
        <Button variant="warm" icon={Handshake} label={clientControlCopy[locale].offer} onPress={() => router.replace(`/crm/offer-deal?leadId=${receipt.leadId}`)} />
        <Button variant="glass" icon={Share2} label={tr('Share the receipt', 'شارك الإيصال')} onPress={() => void Share.share({ message: text })} />
        <Button label={t.done} onPress={() => router.replace('/pipeline')} />
      </Card>
    </Screen>
  );
}
