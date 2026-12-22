import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CompanyType,
  crmApi,
  DealStatus,
  errorMessage,
  formatCurrency,
  formatDate,
  type DealStatusValue,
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

const QUICK_STAGES: DealStatusValue[] = [
  DealStatus.Contacted,
  DealStatus.Viewing,
  DealStatus.Negotiation,
  DealStatus.Reserved,
  DealStatus.Contracted,
  DealStatus.Sold,
];

export default function MobileDealDetailScreen() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const { locale } = useLocale();
  const t = crmCopy[locale];
  const user = useCurrentUser();
  const queryClient = useQueryClient();
  const isDeveloper = user.data?.companyType === CompanyType.Developer;

  const [note, setNote] = useState('');
  const [internalOnly, setInternalOnly] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const detail = useQuery({
    queryKey: ['mobile', 'crm', 'deal', id],
    queryFn: () => crmApi.getDeal(id),
    enabled: id !== '',
  });

  // Each step waits for this, so that the next one carries the new version of the deal.
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['mobile', 'crm'] });

  const stageMutation = useMutation({
    mutationFn: ({ target, rowVersion }: { target: DealStatusValue; rowVersion: string }) =>
      crmApi.transitionDealStatus(id, { targetStatus: target, rowVersion }),
    onSuccess: () => {
      setErrorText(null);
      return invalidate();
    },
    onError: (err) => setErrorText(errorMessage(err, locale)),
  });

  const noteMutation = useMutation({
    mutationFn: () => crmApi.addDealNote(id, { content: note.trim(), isInternal: isDeveloper && internalOnly }),
    onSuccess: () => {
      setNote('');
      setInternalOnly(false);
      setErrorText(null);
      return invalidate();
    },
    onError: (err) => setErrorText(errorMessage(err, locale)),
  });

  return (
    <Screen
      title={detail.data?.summary.dealReference ?? t.developerCrm.dealsTitle}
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
              <Card hero style={{ gap: 8 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Txt bold color={colors.white}>
                    {s.customerFullName}
                  </Txt>
                  <Pill tone="gold" label={t.dealStatuses[s.status] ?? ''} />
                </View>
                <Txt look="title" bold color={colors.white}>
                  {formatCurrency(s.dealValue, s.currencyCode, locale)}
                </Txt>
                <Txt look="small" color={colors.mintTint}>
                  {s.developerName} · {s.projectName}
                  {s.unitCode ? ` · ${s.unitCode}` : ''}
                </Txt>
              </Card>

              {isDeveloper && (
                <Card style={{ gap: 10 }}>
                  <Txt bold>{t.developerCrm.actions.changeStage}</Txt>
                  <Txt look="small" color={colors.slate500}>
                    {t.developerCrm.unitLockNotice}
                  </Txt>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {QUICK_STAGES.map((stage) => (
                      <Button
                        key={stage}
                        small
                        variant={stage === s.status ? 'primary' : 'glass'}
                        disabled={stage === s.status || stageMutation.isPending}
                        label={t.dealStatuses[stage] ?? ''}
                        onPress={() => stageMutation.mutate({ target: stage, rowVersion: s.rowVersion })}
                      />
                    ))}
                  </View>
                </Card>
              )}

              <Card style={{ gap: 10 }}>
                <Txt bold>{t.notes.title}</Txt>
                <Field label={t.notes.placeholder} value={note} onChangeText={setNote} multiline />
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
