import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CompanyType,
  crmApi,
  DealStatus,
  errorMessage,
  formatDate,
  LeadReviewDecision,
  LeadStatus,
} from '@yallabroker/core';
import { crmCopy } from '@yallabroker/core/copy';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useLocale } from '../../../session/locale';
import { useCurrentUser } from '../../../session/session';
import { Button } from '../../../ui/Button';
import { Card } from '../../../ui/Card';
import { Field } from '../../../ui/Field';
import { Pill } from '../../../ui/Pill';
import { QueryView, Screen } from '../../../ui/Screen';
import { colors } from '../../../ui/theme';
import { Txt } from '../../../ui/Txt';

export default function MobileLeadDetailScreen() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const { locale } = useLocale();
  const t = crmCopy[locale];
  const user = useCurrentUser();
  const queryClient = useQueryClient();
  const isDeveloper = user.data?.companyType === CompanyType.Developer;

  const [note, setNote] = useState('');
  const [internalOnly, setInternalOnly] = useState(false);
  const [reason, setReason] = useState('');
  const [errorText, setErrorText] = useState<string | null>(null);

  const detail = useQuery({
    queryKey: ['mobile', 'crm', 'lead', id],
    queryFn: () => crmApi.getLead(id),
    enabled: id !== '',
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['mobile', 'crm'] });
  };

  const reviewMutation = useMutation({
    mutationFn: ({ decision, msg }: { decision: number; msg?: string }) =>
      crmApi.reviewLead(id, {
        decision: decision as typeof LeadReviewDecision[keyof typeof LeadReviewDecision],
        reasonOrMessage: msg,
      }),
    onSuccess: () => {
      setErrorText(null);
      setReason('');
      invalidate();
    },
    onError: (err) => setErrorText(errorMessage(err, locale)),
  });

  const convertMutation = useMutation({
    mutationFn: (value: number) =>
      crmApi.convertLeadToDeal(id, { dealValue: value, initialStatus: DealStatus.Accepted }),
    onSuccess: (deal) => {
      invalidate();
      router.replace(`/crm/deal/${deal.summary.id}` as never);
    },
    onError: (err) => setErrorText(errorMessage(err, locale)),
  });

  const noteMutation = useMutation({
    mutationFn: () => crmApi.addLeadNote(id, { content: note.trim(), isInternal: isDeveloper && internalOnly }),
    onSuccess: () => {
      setNote('');
      setInternalOnly(false);
      setErrorText(null);
      invalidate();
    },
    onError: (err) => setErrorText(errorMessage(err, locale)),
  });

  return (
    <Screen
      title={detail.data?.summary.referenceCode ?? t.receipt.reference}
      subtitle={detail.data?.summary.customerFullName}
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
          return (
            <View style={{ gap: 12 }}>
              <Card style={{ gap: 8 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Txt bold>{s.customerFullName}</Txt>
                  <Pill
                    tone={
                      s.status === LeadStatus.Accepted || s.status === LeadStatus.Converted
                        ? 'success'
                        : s.status === LeadStatus.Rejected
                          ? 'danger'
                          : 'gold'
                    }
                    label={t.leadStatuses[s.status] ?? ''}
                  />
                </View>
                <Txt look="small" color={colors.slate500}>
                  {s.customerPhone}
                </Txt>
                <Txt look="small" color={colors.slate500}>
                  {s.developerName} · {s.projectName}
                  {s.unitCode ? ` · ${s.unitCode}` : ''}
                </Txt>
                <Txt look="small" color={colors.slate500}>
                  {t.fields.submitted}: {formatDate(s.submittedAtUtc, locale)}
                </Txt>
              </Card>

              {!isDeveloper && !s.canBrokerEditCoreFields && (
                <Card>
                  <Txt look="small" bold color={colors.emeraldDeep}>
                    {t.pipeline.coreLockedBanner}
                  </Txt>
                </Card>
              )}

              {s.rejectionReason && (
                <Card>
                  <Txt look="small" bold color={colors.danger}>
                    {t.pipeline.rejectionBanner} {s.rejectionReason}
                  </Txt>
                </Card>
              )}

              {isDeveloper && s.status !== LeadStatus.Converted && (
                <Card style={{ gap: 10 }}>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {s.status !== LeadStatus.Accepted && (
                      <Button
                        small
                        label={t.developerCrm.actions.accept}
                        busy={reviewMutation.isPending}
                        onPress={() => reviewMutation.mutate({ decision: LeadReviewDecision.Accept })}
                      />
                    )}
                    {s.status !== LeadStatus.Rejected && (
                      <Button
                        small
                        variant="primary"
                        label={t.developerCrm.actions.convertToDeal}
                        busy={convertMutation.isPending}
                        onPress={() => convertMutation.mutate(s.customerBudget ?? 0)}
                      />
                    )}
                  </View>
                  <Field
                    label={t.developerCrm.actions.reasonPlaceholder}
                    value={reason}
                    onChangeText={setReason}
                  />
                  <Button
                    small
                    variant="danger"
                    disabled={!reason.trim()}
                    label={t.developerCrm.actions.reject}
                    onPress={() =>
                      reviewMutation.mutate({ decision: LeadReviewDecision.Reject, msg: reason.trim() })
                    }
                  />
                </Card>
              )}

              <Card style={{ gap: 10 }}>
                <Txt bold>{t.notes.title}</Txt>
                <Field
                  label={t.notes.placeholder}
                  value={note}
                  onChangeText={setNote}
                  multiline
                />
                {isDeveloper && (
                  <Button
                    small
                    variant="glass"
                    label={internalOnly ? `🔒 ${t.notes.internalBadge}` : t.notes.sharedBadge}
                    onPress={() => setInternalOnly((v) => !v)}
                  />
                )}
                <Button
                  small
                  disabled={!note.trim()}
                  busy={noteMutation.isPending}
                  label={t.notes.addButton}
                  onPress={() => noteMutation.mutate()}
                />
                {data.notes.map((n) => (
                  <View
                    key={n.id}
                    style={{
                      padding: 10,
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: colors.glassBorder,
                      gap: 4,
                    }}
                  >
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Txt look="small" bold>
                        {n.authorDisplayName}
                      </Txt>
                      {n.isInternal && <Pill tone="gold" label={t.notes.internalBadge} />}
                    </View>
                    <Txt look="small">{n.content}</Txt>
                  </View>
                ))}
              </Card>

              <Card style={{ gap: 8 }}>
                <Txt bold>{t.timeline.title}</Txt>
                {data.history.map((h) => (
                  <View key={h.id} style={{ gap: 2 }}>
                    <Txt look="small">
                      {h.actorDisplayName} — {h.summary}
                    </Txt>
                    <Txt look="small" color={colors.slate500}>
                      {formatDate(h.occurredAtUtc, locale)}
                    </Txt>
                  </View>
                ))}
              </Card>
            </View>
          );
        }}
      </QueryView>
    </Screen>
  );
}
