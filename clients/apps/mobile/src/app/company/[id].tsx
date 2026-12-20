import { useQuery } from '@tanstack/react-query';
import { admin, CompanyStatus, resolveUrl, type CompanyDetail } from '@yallabroker/core';
import { adminCopy, STATUS_TONE } from '@yallabroker/core/copy';
import * as Linking from 'expo-linking';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useLocale } from '../../session/locale';
import { usePermissions } from '../../session/permissions';
import { useAction } from '../../session/useAction';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Field } from '../../ui/Field';
import { Notice, Pill } from '../../ui/Pill';
import { QueryView, Screen } from '../../ui/Screen';
import { colors } from '../../ui/theme';
import { Txt } from '../../ui/Txt';

const FIELDS = ['legalName', 'commercialRegisterNo', 'taxCardNo', 'goeicRegistryNo', 'officialEmail', 'phoneNumber', 'address'] as const;
const MIN_REASON = 5;

export default function CompanyScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { locale } = useLocale();
  const t = adminCopy[locale];
  const company = useQuery({ queryKey: ['company', id], queryFn: () => admin.company(id) });
  return (
    <Screen title={company.data?.name ?? ''} onRefresh={company.refetch} refreshing={company.isRefetching}>
      <QueryView query={company}>{(data) => <CompanyFile company={data} />}</QueryView>
      <Button variant="glass" label={t.close} onPress={() => router.back()} />
    </Screen>
  );
}

function CompanyFile({ company }: { company: CompanyDetail }) {
  const { locale } = useLocale();
  const t = adminCopy[locale];
  return (
    <>
      <Card>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pill label={t.type[company.companyType] ?? ''} />
          <Pill tone={STATUS_TONE[company.status]} label={t.status[company.status] ?? ''} />
        </View>
        {FIELDS.map((field) => (
          <View key={field}>
            <Txt look="small" color={colors.slate600}>{t.detail.fields[field]}</Txt>
            <Txt bold>{company[field] ?? '–'}</Txt>
          </View>
        ))}
      </Card>
      <Card>
        <Txt look="heading">{t.detail.documents}</Txt>
        {company.requirements.map((requirement) => {
          const document = company.documents.find((item) => item.documentCode === requirement.documentCode);
          const name = locale === 'ar' ? requirement.displayNameAr : requirement.displayNameEn;
          const url = document?.signedDownloadUrl;
          return (
            <View key={requirement.documentCode} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ flex: 1 }}><Txt look="small" bold>{name}</Txt></View>
              {url ? (
                <Button small variant="glass" label={t.detail.open} accessibilityLabel={`${t.detail.open}: ${name}`} onPress={() => void Linking.openURL(resolveUrl(url))} />
              ) : (
                <Pill tone={requirement.isRequired ? 'danger' : 'neutral'} label={requirement.isRequired ? t.detail.missing : t.detail.optional} />
              )}
            </View>
          );
        })}
      </Card>
      <Decision company={company} />
    </>
  );
}

function Decision({ company }: { company: CompanyDetail }) {
  const { locale } = useLocale();
  const t = adminCopy[locale].detail;
  const { can } = usePermissions();
  const [asking, setAsking] = useState<'reject' | 'suspend'>();
  const [reason, setReason] = useState('');
  const { id, status } = company;
  const act = useAction((action: () => Promise<void>) => action(), {
    refresh: [['company', id], ['companies']],
    onDone: () => setAsking(undefined),
  });
  const open = status === CompanyStatus.Pending || status === CompanyStatus.UnderReview;
  const incomplete = company.missingRequiredDocumentCodes.length > 0;

  return (
    <Card>
      <Txt look="heading">{t.decision}</Txt>
      {act.error && <Notice tone="danger">{act.error}</Notice>}
      {asking ? (
        <>
          <Field label={t.reason} hint={asking === 'reject' ? t.rejectText : t.suspendText} value={reason} onChangeText={setReason} multiline />
          <Button
            variant="danger"
            label={asking === 'reject' ? t.reject : t.suspend}
            busy={act.busy}
            disabled={reason.trim().length < MIN_REASON}
            onPress={() => act.run(() => (asking === 'reject' ? admin.reject(id, reason.trim(), true) : admin.suspend(id, reason.trim())))}
          />
          <Button variant="glass" label={adminCopy[locale].close} onPress={() => setAsking(undefined)} />
        </>
      ) : (
        <>
          {open && can('platform.companies.approve') && (
            <>
              <Button label={t.approve} busy={act.busy} disabled={incomplete} onPress={() => act.run(() => admin.approve(id))} />
              {incomplete && <Txt look="small" color={colors.slate600}>{t.approveHint}</Txt>}
            </>
          )}
          {open && can('platform.companies.reject') && <Button variant="danger" label={t.reject} onPress={() => setAsking('reject')} />}
          {status === CompanyStatus.Approved && can('platform.companies.suspend') && (
            <Button variant="danger" label={t.suspend} onPress={() => setAsking('suspend')} />
          )}
          {status === CompanyStatus.Suspended && can('platform.companies.suspend') && (
            <Button label={t.reactivate} busy={act.busy} onPress={() => act.run(() => admin.reactivate(id))} />
          )}
        </>
      )}
    </Card>
  );
}
