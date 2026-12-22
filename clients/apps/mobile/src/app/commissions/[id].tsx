import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CommissionPaymentMethod,
  commissionsApi,
  CommissionStatus,
  CompanyType,
  errorMessage,
  formatCurrency,
  formatDate,
} from '@yallabroker/core';
import { commissionsCopy } from '@yallabroker/core/copy';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useLocale } from '../../session/locale';
import { useCurrentUser } from '../../session/session';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Field } from '../../ui/Field';
import { Pill } from '../../ui/Pill';
import { QueryView, Screen } from '../../ui/Screen';
import { colors } from '../../ui/theme';
import { Txt } from '../../ui/Txt';

export default function MobileCommissionDetailScreen() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const { locale } = useLocale();
  const t = commissionsCopy[locale];
  const user = useCurrentUser();
  const queryClient = useQueryClient();
  const isDeveloper = user.data?.companyType === CompanyType.Developer;

  const [amount, setAmount] = useState('');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [sharedNote, setSharedNote] = useState('');
  const [errorText, setErrorText] = useState<string | null>(null);

  const detail = useQuery({
    queryKey: ['mobile', 'commissions', 'record', id],
    queryFn: () => commissionsApi.getRecord(id),
    enabled: id !== '',
  });

  // Each step waits for this, so that the next one carries the new version of the record.
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['mobile', 'commissions'] });

  const statusMutation = useMutation({
    mutationFn: ({ target, rowVersion }: { target: typeof CommissionStatus[keyof typeof CommissionStatus]; rowVersion: string }) =>
      commissionsApi.transitionStatus(id, { targetStatus: target, rowVersion }),
    onSuccess: () => {
      setErrorText(null);
      return invalidate();
    },
    onError: (err) => setErrorText(errorMessage(err, locale)),
  });

  const payoutMutation = useMutation({
    mutationFn: ({ rowVersion }: { rowVersion: string }) =>
      commissionsApi.recordPayment(id, {
        amount: Number(amount),
        paymentMethod: CommissionPaymentMethod.BankTransfer,
        referenceNumber: referenceNumber.trim(),
        sharedNote: sharedNote.trim() || null,
        rowVersion,
      }),
    onSuccess: () => {
      setAmount('');
      setReferenceNumber('');
      setSharedNote('');
      setErrorText(null);
      return invalidate();
    },
    onError: (err) => setErrorText(errorMessage(err, locale)),
  });

  return (
    <Screen
      title={detail.data?.summary.referenceCode ?? t.fields.reference}
      subtitle={detail.data?.summary.projectName}
      action={
        <Button
          small
          variant="glass"
          label={locale === 'ar' ? 'رجوع' : 'Back'}
          onPress={() => router.back()}
        />
      }
      onRefresh={() => detail.refetch()}
    >
      {errorText && (
        <Card style={{ borderColor: colors.danger }}>
          <Txt bold color={colors.danger}>
            {errorText}
          </Txt>
        </Card>
      )}

      <QueryView query={detail}>
        {(data) => {
          const s = data.summary;
          const canPay =
            isDeveloper &&
            (s.status === CommissionStatus.Approved || s.status === CommissionStatus.PartiallyPaid);
          return (
            <View style={{ gap: 12 }}>
              <Card hero style={{ gap: 8 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Txt bold color={colors.white}>
                    {s.dealReference}
                  </Txt>
                  <Pill tone="gold" label={t.statuses[s.status] ?? ''} />
                </View>
                <Txt look="title" bold color={colors.white}>
                  {formatCurrency(s.totalCommissionAmount, s.currencyCode, locale)}
                </Txt>
                <Txt look="small" color={colors.mintTint}>
                  {t.fields.paidAmount}: {formatCurrency(s.paidAmount, s.currencyCode, locale)} · {t.fields.remainingAmount}:{' '}
                  {formatCurrency(s.remainingAmount, s.currencyCode, locale)}
                </Txt>
              </Card>

              <Card style={{ gap: 6 }}>
                <Txt look="small" color={colors.slate500}>
                  {isDeveloper ? `${s.brokerageName} · ${s.brokerDisplayName}` : s.developerName}
                </Txt>
                <Txt look="small">
                  {t.fields.ruleApplied}: {s.appliedRuleSummary ?? '—'}
                </Txt>
                {s.eligibilityNotes && (
                  <Txt look="small" color={colors.slate500}>
                    {s.eligibilityNotes}
                  </Txt>
                )}
              </Card>

              {isDeveloper && (s.status === CommissionStatus.Pending || s.status === CommissionStatus.Eligible) && (
                <Card style={{ gap: 8 }}>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {s.status === CommissionStatus.Pending && (
                      <Button
                        small
                        variant="glass"
                        label={t.actions.markEligible}
                        busy={statusMutation.isPending}
                        onPress={() =>
                          statusMutation.mutate({ target: CommissionStatus.Eligible, rowVersion: s.rowVersion })
                        }
                      />
                    )}
                    <Button
                      small
                      label={t.actions.approve}
                      busy={statusMutation.isPending}
                      onPress={() =>
                        statusMutation.mutate({ target: CommissionStatus.Approved, rowVersion: s.rowVersion })
                      }
                    />
                  </View>
                </Card>
              )}

              {canPay && (
                <Card style={{ gap: 10 }}>
                  <Txt bold>{t.actions.recordPayment}</Txt>
                  <Field
                    label={`${t.fields.paymentAmount} (${s.currencyCode})`}
                    value={amount}
                    onChangeText={setAmount}
                    keyboardType="numeric"
                    code
                  />
                  <Field
                    label={t.fields.paymentRef}
                    value={referenceNumber}
                    onChangeText={setReferenceNumber}
                    placeholder="WIRE-2026-001"
                    code
                  />
                  <Field
                    label={t.fields.sharedNote}
                    value={sharedNote}
                    onChangeText={setSharedNote}
                  />
                  <Button
                    small
                    disabled={!amount.trim() || !referenceNumber.trim()}
                    busy={payoutMutation.isPending}
                    label={t.actions.submitPayment}
                    onPress={() => payoutMutation.mutate({ rowVersion: s.rowVersion })}
                  />
                </Card>
              )}

              <Card style={{ gap: 8 }}>
                <Txt bold>{t.sections.payments}</Txt>
                {data.payments.length === 0 ? (
                  <Txt look="small" color={colors.slate500}>
                    {t.sections.emptyPayments}
                  </Txt>
                ) : (
                  data.payments.map((p) => (
                    <View
                      key={p.id}
                      style={{
                        padding: 10,
                        borderRadius: 12,
                        borderWidth: 1,
                        borderColor: colors.glassBorder,
                        gap: 4,
                      }}
                    >
                      <Txt bold color={colors.emeraldDeep}>
                        {formatCurrency(p.amount, p.currencyCode, locale)}
                      </Txt>
                      <Txt look="small" color={colors.slate500}>
                        {t.paymentMethods[p.paymentMethod]} · {p.referenceNumber} · {formatDate(p.paidAtUtc, locale)}
                      </Txt>
                      {p.sharedNote && <Txt look="small">{p.sharedNote}</Txt>}
                    </View>
                  ))
                )}
              </Card>
            </View>
          );
        }}
      </QueryView>
    </Screen>
  );
}
