import { useQuery } from '@tanstack/react-query';
import {
  CompanyType,
  formatCurrency,
  formatMoney,
  reportsApi,
} from '@yallabroker/core';
import { knowledgeCopy } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { useLocale } from '../../session/locale';
import { useCurrentUser } from '../../session/session';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Choices } from '../../ui/Choices';
import { Pill } from '../../ui/Pill';
import { QueryView, Screen } from '../../ui/Screen';
import { colors } from '../../ui/theme';
import { Txt } from '../../ui/Txt';

type RangeKey = '7' | '30' | '90';

export default function MobileReportsScreen() {
  const { locale } = useLocale();
  const t = knowledgeCopy[locale].reports;
  const user = useCurrentUser();
  const isDeveloper = user.data?.companyType === CompanyType.Developer;

  const [days, setDays] = useState<RangeKey>('30');
  const range = useMemo(() => {
    const to = new Date();
    const from = new Date(to.getTime() - Number(days) * 24 * 60 * 60 * 1000);
    return { fromUtc: from.toISOString(), toUtc: to.toISOString() };
  }, [days]);

  const devQuery = useQuery({
    queryKey: ['mobile', 'reports', 'dev', days],
    queryFn: () => reportsApi.getDeveloperReport(range),
    enabled: Boolean(user.data) && isDeveloper,
  });

  const brokQuery = useQuery({
    queryKey: ['mobile', 'reports', 'brok', days],
    queryFn: () => reportsApi.getBrokerageReport(range),
    enabled: Boolean(user.data) && !isDeveloper,
  });

  return (
    <Screen
      title={t.title}
      subtitle={t.liveBadge}
      action={
        <Button
          small
          variant="glass"
          label={locale === 'ar' ? 'رجوع' : 'Back'}
          onPress={() => router.back()}
        />
      }
      onRefresh={async () => {
        await (isDeveloper ? devQuery.refetch() : brokQuery.refetch());
      }}
    >
      <Choices<RangeKey>
        label={t.liveBadge}
        value={days}
        onChange={setDays}
        options={[
          { value: '7', label: t.ranges['7'] ?? '7d' },
          { value: '30', label: t.ranges['30'] ?? '30d' },
          { value: '90', label: t.ranges['90'] ?? '90d' },
        ]}
      />

      {isDeveloper ? (
        <QueryView query={devQuery}>
          {(r) => (
            <View style={{ gap: 12 }}>
              <Card hero style={{ gap: 10 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Txt look="heading" bold color={colors.white}>
                    {r.companyName}
                  </Txt>
                  <Pill tone="gold" label={t.dataScopeLabels[r.appliedDataScope] ?? ''} />
                </View>
                <View style={{ flexDirection: 'row', gap: 16, flexWrap: 'wrap' }}>
                  <View>
                    <Txt look="title" bold color={colors.white}>
                      {formatMoney(r.crm.closedSoldValue, locale, true)}
                    </Txt>
                    <Txt look="small" color={colors.mintTint}>
                      {t.kpis.closedSales}
                    </Txt>
                  </View>
                  <View>
                    <Txt look="title" bold color={colors.white}>
                      {r.crm.totalLeadsInPeriod} / {r.crm.soldDeals}
                    </Txt>
                    <Txt look="small" color={colors.mintTint}>
                      {t.kpis.leads} / {t.columns.sold}
                    </Txt>
                  </View>
                  <View>
                    <Txt look="title" bold color={colors.white}>
                      {r.whatsAppEffectiveness.totalTeaserClicks}
                    </Txt>
                    <Txt look="small" color={colors.mintTint}>
                      {t.kpis.whatsappClicks}
                    </Txt>
                  </View>
                </View>
              </Card>

              <Card style={{ gap: 6 }}>
                <Txt bold>{t.sections.chatMetrics}</Txt>
                <Txt look="small" color={colors.slate500}>
                  {t.kpis.aiChat}: {r.chat.conversationsInPeriod} · {t.kpis.takeoverRate}:{' '}
                  {r.chat.humanTakeoverRatePercent}%
                </Txt>
                <Txt look="small" color={colors.slate500}>
                  {t.kpis.commissionsAccrued}:{' '}
                  {formatCurrency(r.commissions.totalAccruedAmount, r.commissions.currencyCode, locale)}{' '}
                  ({t.kpis.paidOut}:{' '}
                  {formatCurrency(r.commissions.totalPaidAmount, r.commissions.currencyCode, locale)})
                </Txt>
                <Txt look="small" color={colors.slate500}>
                  {t.kpis.knowledgeDocs}: {r.knowledge.aiEnabledDocuments}/{r.knowledge.activeDocuments}
                </Txt>
              </Card>

              <Card style={{ gap: 8 }}>
                <Txt bold>{t.sections.employeePerformance}</Txt>
                {r.crm.employeePerformance.length === 0 ? (
                  <Txt look="small" color={colors.slate500}>
                    {t.emptySection}
                  </Txt>
                ) : (
                  r.crm.employeePerformance.slice(0, 5).map((emp) => (
                    <View
                      key={emp.userId}
                      style={{
                        borderTopWidth: 1,
                        borderTopColor: colors.glassBorder,
                        paddingTop: 6,
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                      }}
                    >
                      <Txt bold>{emp.displayName}</Txt>
                      <Txt look="small" color={colors.emeraldDeep}>
                        {emp.soldDeals} {t.columns.sold} · {formatMoney(emp.closedDealValue, locale, true)}
                      </Txt>
                    </View>
                  ))
                )}
              </Card>
            </View>
          )}
        </QueryView>
      ) : (
        <QueryView query={brokQuery}>
          {(r) => (
            <View style={{ gap: 12 }}>
              <Card hero style={{ gap: 10 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Txt look="heading" bold color={colors.white}>
                    {r.companyName}
                  </Txt>
                  <Pill tone="gold" label={t.dataScopeLabels[r.appliedDataScope] ?? ''} />
                </View>
                <View style={{ flexDirection: 'row', gap: 16, flexWrap: 'wrap' }}>
                  <View>
                    <Txt look="title" bold color={colors.white}>
                      {formatMoney(r.crm.closedSoldValue, locale, true)}
                    </Txt>
                    <Txt look="small" color={colors.mintTint}>
                      {t.kpis.closedSales}
                    </Txt>
                  </View>
                  <View>
                    <Txt look="title" bold color={colors.white}>
                      {r.crm.totalLeadsInPeriod} / {r.crm.soldDeals}
                    </Txt>
                    <Txt look="small" color={colors.mintTint}>
                      {t.kpis.leads} / {t.columns.sold}
                    </Txt>
                  </View>
                  <View>
                    <Txt look="title" bold color={colors.white}>
                      {formatMoney(r.disclosedCommissions.totalAccruedAmount, locale, true)}
                    </Txt>
                    <Txt look="small" color={colors.mintTint}>
                      {t.kpis.disclosedCommissions}
                    </Txt>
                  </View>
                </View>
              </Card>

              <Card style={{ gap: 8 }}>
                <Txt bold>{t.sections.brokerPerformance}</Txt>
                {r.crm.brokerPerformance.length === 0 ? (
                  <Txt look="small" color={colors.slate500}>
                    {t.emptySection}
                  </Txt>
                ) : (
                  r.crm.brokerPerformance.slice(0, 5).map((b) => (
                    <View
                      key={b.userId}
                      style={{
                        borderTopWidth: 1,
                        borderTopColor: colors.glassBorder,
                        paddingTop: 6,
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                      }}
                    >
                      <Txt bold>{b.displayName}</Txt>
                      <Txt look="small" color={colors.emeraldDeep}>
                        {b.soldDeals} {t.columns.sold} · {formatMoney(b.closedDealValue, locale, true)}
                      </Txt>
                    </View>
                  ))
                )}
              </Card>
            </View>
          )}
        </QueryView>
      )}
    </Screen>
  );
}
