import { useQuery } from '@tanstack/react-query';
import { admin, CompanyStatus, formatAgo } from '@yallabroker/core';
import { adminCopy } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useLocale } from '../../session/locale';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Pill } from '../../ui/Pill';
import { QueryView, Screen } from '../../ui/Screen';
import { colors } from '../../ui/theme';
import { Txt } from '../../ui/Txt';

const STAGES = [CompanyStatus.Pending, CompanyStatus.UnderReview] as const;

export default function VerificationScreen() {
  const { locale } = useLocale();
  const t = adminCopy[locale];
  const [status, setStatus] = useState<number>(CompanyStatus.Pending);
  const companies = useQuery({ queryKey: ['companies', status], queryFn: () => admin.companies({ status }) });

  return (
    <Screen title={t.queue} onRefresh={companies.refetch} refreshing={companies.isRefetching}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {STAGES.map((stage) => (
          <Button key={stage} small variant={stage === status ? 'primary' : 'glass'} label={t.status[stage] ?? ''} onPress={() => setStatus(stage)} />
        ))}
      </View>
      <QueryView query={companies}>
        {({ items }) =>
          items.length === 0 ? (
            <Txt color={colors.slate600}>{t.empty}</Txt>
          ) : (
            items.map((company) => (
              <Pressable
                key={company.id}
                accessibilityRole="button"
                accessibilityLabel={`${t.review}: ${company.name}`}
                onPress={() => router.push(`/company/${company.id}`)}
              >
                <Card>
                  <Txt bold>{company.name}</Txt>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Pill label={t.type[company.companyType] ?? ''} />
                    <Txt look="small" color={colors.slate600}>
                      {t.documents(company.uploadedDocumentsCount)} · {formatAgo(company.createdAtUtc, locale)}
                    </Txt>
                  </View>
                </Card>
              </Pressable>
            ))
          )
        }
      </QueryView>
    </Screen>
  );
}
