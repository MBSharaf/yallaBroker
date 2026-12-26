import { useQuery } from '@tanstack/react-query';
import { CommissionPaymentMethod, commissionsApi, CommissionStatus, CompanyType, formatDate, formatMoney, type CommissionRecordSummary } from '@yallabroker/core';
import { commissionsCopy } from '@yallabroker/core/copy';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { CommissionObjections } from '../../control/CommissionObjections';
import { numberOrNull, textOrNull } from '../../developer/InputForm';
import { withPlanFeature } from '../../billing/PlanGate';
import { useLocale } from '../../session/locale';
import { usePermissions } from '../../session/permissions';
import { useCurrentUser } from '../../session/session';
import { useAction } from '../../session/useAction';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Facts, Line, Meter } from '../../ui/Facts';
import { Field } from '../../ui/Field';
import { Notice, Pill } from '../../ui/Pill';
import { QueryView, Screen } from '../../ui/Screen';
import { Select } from '../../ui/Select';
import { colors } from '../../ui/theme';
import { Txt } from '../../ui/Txt';

const COMMISSIONS = ['mobile', 'commissions'];
type Payment = (typeof CommissionPaymentMethod)[keyof typeof CommissionPaymentMethod];

export default withPlanFeature('commissions', { en: 'Commissions', ar: 'العمولات' }, MobileCommissionDetailScreen);

function MobileCommissionDetailScreen() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const { locale } = useLocale();
  const t = commissionsCopy[locale];
  const { can } = usePermissions();
  const isDeveloper = useCurrentUser().data?.companyType === CompanyType.Developer;
  const detail = useQuery({ queryKey: [...COMMISSIONS, 'record', id], queryFn: () => commissionsApi.getRecord(id), enabled: id !== '', staleTime: 0 });
  return (
    <Screen title={detail.data?.summary.projectName ?? t.fields.reference} subtitle={detail.data?.summary.referenceCode} onRefresh={detail.refetch} refreshing={detail.isRefetching}>
      <QueryView query={detail}>
        {({ summary, payments }) => (
          <>
            <Card hero>
              <Pill tone="gold" label={t.statuses[summary.status] ?? ''} />
              <Txt look="title" accessibilityRole="text">{formatMoney(summary.totalCommissionAmount, locale)}</Txt>
              <Meter percent={summary.totalCommissionAmount > 0 ? (summary.paidAmount / summary.totalCommissionAmount) * 100 : 0} />
              <Facts onHero items={[{ label: t.fields.paidAmount, value: formatMoney(summary.paidAmount, locale) }, { label: t.fields.remainingAmount, value: formatMoney(summary.remainingAmount, locale) }]} />
            </Card>
            <Card>
              <Txt bold>{isDeveloper ? `${summary.brokerageName} · ${summary.brokerDisplayName}` : summary.developerName}</Txt>
              <Txt code look="small" color={colors.slate600}>{summary.dealReference}</Txt>
              <Line label={t.fields.ruleApplied}>{summary.appliedRuleSummary ?? '—'}</Line>
              {summary.eligibilityNotes && <Txt look="small" color={colors.slate600}>{summary.eligibilityNotes}</Txt>}
            </Card>
            {isDeveloper && can('commissions.approve') && <Decide record={summary} />}
            {isDeveloper && can('commissions.payments.manage') && <Pay key={summary.rowVersion} record={summary} />}
            <Card>
              <Txt look="heading">{t.sections.payments}</Txt>
              {payments.length === 0 && <Txt look="small" color={colors.slate600}>{t.sections.emptyPayments}</Txt>}
              {payments.map((payment) => (
                <View key={payment.id} style={{ borderRadius: 16, padding: 12, backgroundColor: colors.tile }}>
                  <Txt bold>{formatMoney(payment.amount, locale)}</Txt>
                  <Txt look="small" color={colors.slate600}>{[t.paymentMethods[payment.paymentMethod], payment.referenceNumber, formatDate(payment.paidAtUtc, locale)].filter(Boolean).join(' · ')}</Txt>
                  {payment.sharedNote && <Txt look="small">{payment.sharedNote}</Txt>}
                </View>
              ))}
            </Card>
            <CommissionObjections recordId={id} isDeveloper={isDeveloper} />
          </>
        )}
      </QueryView>
    </Screen>
  );
}

/** Marks a commission as due, and approves it. */
function Decide({ record }: { record: CommissionRecordSummary }) {
  const { locale } = useLocale();
  const t = commissionsCopy[locale];
  const move = useAction((targetStatus: (typeof CommissionStatus)[keyof typeof CommissionStatus]) => commissionsApi.transitionStatus(record.id, { targetStatus, rowVersion: record.rowVersion }), { refresh: [COMMISSIONS] });
  if (record.status !== CommissionStatus.Pending && record.status !== CommissionStatus.Eligible) return null;
  return (
    <Card>
      {move.error && <Notice tone="danger">{move.error}</Notice>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Button small label={t.actions.approve} busy={move.busy} onPress={() => move.run(CommissionStatus.Approved)} />
        {record.status === CommissionStatus.Pending && <Button small variant="glass" label={t.actions.markEligible} disabled={move.busy} onPress={() => move.run(CommissionStatus.Eligible)} />}
      </View>
    </Card>
  );
}

/** Records a payment that the developer made outside the platform. */
function Pay({ record }: { record: CommissionRecordSummary }) {
  const { locale } = useLocale();
  const t = commissionsCopy[locale];
  const [amount, setAmount] = useState('');
  const [paymentMethod, setMethod] = useState<Payment>(CommissionPaymentMethod.BankTransfer);
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const pay = useAction(() => commissionsApi.recordPayment(record.id, { amount: numberOrNull(amount) ?? 0, paymentMethod, referenceNumber: reference.trim(), sharedNote: textOrNull(note), rowVersion: record.rowVersion }), { refresh: [COMMISSIONS] });
  if (record.status !== CommissionStatus.Approved && record.status !== CommissionStatus.PartiallyPaid) return null;
  return (
    <Card>
      <Txt look="heading">{t.actions.recordPayment}</Txt>
      {pay.error && <Notice tone="danger">{pay.error}</Notice>}
      <Field code label={`${t.fields.paymentAmount} (${record.currencyCode})`} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
      <Select label={t.fields.paymentMethod} value={paymentMethod} onChange={setMethod} options={Object.values(CommissionPaymentMethod).map((value) => ({ value, label: t.paymentMethods[value] ?? '' }))} />
      <Field code label={t.fields.paymentRef} value={reference} onChangeText={setReference} placeholder="WIRE-2026-001" />
      <Field label={t.fields.sharedNote} value={note} onChangeText={setNote} />
      <Button label={t.actions.submitPayment} busy={pay.busy} disabled={!(Number(amount) > 0) || !reference.trim()} onPress={() => pay.run()} />
    </Card>
  );
}
