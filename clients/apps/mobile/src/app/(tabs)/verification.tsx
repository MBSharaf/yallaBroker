import { useQuery } from '@tanstack/react-query';
import { admin, CompanyStatus, formatAgo, platformAdminApi } from '@yallabroker/core';
import { adminCopy, platformAdminCopy } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useLocale } from '../../session/locale';
import { usePermissions } from '../../session/permissions';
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
  const pt = platformAdminCopy[locale];
  const { can } = usePermissions();
  const [status, setStatus] = useState<number>(CompanyStatus.Pending);
  const companies = useQuery({ queryKey: ['companies', status], queryFn: () => admin.companies({ status }) });
  const analytics = useQuery({
    queryKey: ['admin', 'analytics', 'overview'],
    queryFn: () => platformAdminApi.analyticsOverview(),
    enabled: can('platform.analytics.view'),
  });

  return (
    <Screen tab="main"
      title={t.queue}
      onRefresh={async () => {
        await Promise.all([companies.refetch(), analytics.refetch()]);
      }}
      refreshing={companies.isRefetching}
    >
      {analytics.data && (
        <Card>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <Txt bold>{pt.overview.activeCompanies}: {analytics.data.activeDevelopers + analytics.data.activeBrokerages}</Txt>
            <Pill
              tone={analytics.data.failedWebhooksDlqCount > 0 ? 'gold' : 'success'}
              label={`DLQ: ${analytics.data.failedWebhooksDlqCount}`}
            />
          </View>
          <Txt look="small" color={colors.slate600}>
            {pt.overview.activeSplit(
              analytics.data.activeDevelopers,
              analytics.data.activeBrokerages,
              analytics.data.platformVipBrokerages,
            )}
          </Txt>
          <Txt look="small" color={colors.slate600}>
            {pt.overview.campaignsSplit(
              analytics.data.activeCampaigns,
              analytics.data.totalCampaignImpressions,
              analytics.data.totalCampaignClicks,
            )}
          </Txt>
        </Card>
      )}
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
