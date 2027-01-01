import { useQuery } from '@tanstack/react-query';
import { CompanyType, formatMoney, formatPercent, reportsApi, type CommissionReportSummary } from '@yallabroker/core';
import { knowledgeCopy } from '@yallabroker/core/copy';
import { useState } from 'react';
import { View } from 'react-native';
import { withPlanFeature } from '../../billing/PlanGate';
import { BarRows } from '../../charts/BarRows';
import { SalesPathChart, UnitsChart } from '../../charts/business';
import { ChartCard } from '../../charts/ChartCard';
import { known, sumOf } from '../../charts/parts';
import { useLocale } from '../../session/locale';
import { useCurrentUser } from '../../session/session';
import { Card } from '../../ui/Card';
import { Choices } from '../../ui/Choices';
import { Facts, Line } from '../../ui/Facts';
import { Grid } from '../../ui/Grid';
import { Pill } from '../../ui/Pill';
import { QueryView, Screen } from '../../ui/Screen';
import { colors } from '../../ui/theme';
import { Txt } from '../../ui/Txt';

type RangeKey = '7' | '30' | '90';
const DAY = 86_400_000;
const SHOWN = 10;

/** From now back. Every reload moves it on. */
function lastDays(days: RangeKey) {
  const to = Date.now();
  return { fromUtc: new Date(to - Number(days) * DAY).toISOString(), toUtc: new Date(to).toISOString() };
}

export default withPlanFeature('reports', { en: 'Reports', ar: 'التقارير' }, MobileReportsScreen);

function MobileReportsScreen() {
  const { locale } = useLocale();
  const t = knowledgeCopy[locale].reports;
  const user = useCurrentUser().data;
  const isDeveloper = user?.companyType === CompanyType.Developer;
  const [days, setDays] = useState<RangeKey>('30');
  const developer = useQuery({ queryKey: ['mobile', 'reports', 'dev', days], queryFn: () => reportsApi.getDeveloperReport(lastDays(days)), enabled: !!user && isDeveloper });
  const brokerage = useQuery({ queryKey: ['mobile', 'reports', 'brok', days], queryFn: () => reportsApi.getBrokerageReport(lastDays(days)), enabled: !!user && !isDeveloper });

  return (
    <Screen wide title={t.title} onRefresh={() => (isDeveloper ? developer.refetch() : brokerage.refetch())}>
      <Choices<RangeKey> line label={t.title} value={days} onChange={setDays} options={(['7', '30', '90'] as const).map((value) => ({ value, label: t.ranges[value] ?? value }))} />
      {isDeveloper ? (
        <QueryView query={developer} shape="page">
          {(report) => (
            <Grid>
              <Headline
                company={report.companyName}
                scope={report.appliedDataScope}
                items={[
                  { label: t.kpis.closedSales, value: formatMoney(report.crm.closedSoldValue, locale, true) },
                  { label: t.kpis.leads, value: report.crm.totalLeadsInPeriod },
                  { label: t.columns.sold, value: report.crm.soldDeals },
                  { label: t.kpis.whatsappClicks, value: report.whatsAppEffectiveness.totalTeaserClicks },
                ]}
              />
              <UnitsChart units={{ available: report.inventory.availableUnits, reserved: report.inventory.reservedUnits, sold: report.inventory.soldUnits, suspended: report.inventory.unavailableUnits }} />
              <SalesPathChart clients={report.crm.totalLeadsInPeriod} deals={report.crm.totalDealsInPeriod} sold={report.crm.soldDeals} />
              <Commissions title={t.kpis.commissionsAccrued} summary={report.commissions} />
              <Card>
                <Txt look="heading">{t.sections.chatMetrics}</Txt>
                <Line label={t.kpis.aiChat}>{report.chat.conversationsInPeriod}</Line>
                <Line label={t.kpis.takeoverRate}>{formatPercent(report.chat.humanTakeoverRatePercent)}</Line>
                <Line label={t.kpis.knowledgeDocs}>{`${report.knowledge.aiEnabledDocuments}/${report.knowledge.activeDocuments}`}</Line>
              </Card>
              <People title={t.sections.employeePerformance} people={report.crm.employeePerformance} />
            </Grid>
          )}
        </QueryView>
      ) : (
        <QueryView query={brokerage} shape="page">
          {(report) => (
            <Grid>
              <Headline
                company={report.companyName}
                scope={report.appliedDataScope}
                items={[
                  { label: t.kpis.closedSales, value: formatMoney(report.crm.closedSoldValue, locale, true) },
                  { label: t.kpis.leads, value: report.crm.totalLeadsInPeriod },
                  { label: t.columns.sold, value: report.crm.soldDeals },
                  { label: t.kpis.disclosedCommissions, value: formatMoney(report.disclosedCommissions.totalAccruedAmount, locale, true) },
                ]}
              />
              <SalesPathChart clients={report.crm.totalLeadsInPeriod} deals={report.crm.totalDealsInPeriod} sold={report.crm.soldDeals} />
              <Commissions title={t.kpis.disclosedCommissions} summary={report.disclosedCommissions} />
              <People title={t.sections.brokerPerformance} people={report.crm.brokerPerformance} />
            </Grid>
          )}
        </QueryView>
      )}
    </Screen>
  );
}

function Headline({ company, scope, items }: { company: string; scope: number; items: { label: string; value: string | number }[] }) {
  const { locale } = useLocale();
  return (
    <Card hero>
      <Pill tone="gold" label={knowledgeCopy[locale].reports.dataScopeLabels[scope] ?? ''} />
      <Txt look="heading">{company}</Txt>
      <Facts onHero items={items} />
    </Card>
  );
}

/** What was paid of the commissions, and what is left. */
function Commissions({ title, summary }: { title: string; summary: CommissionReportSummary }) {
  const { locale } = useLocale();
  const t = knowledgeCopy[locale].reports;
  const items = known([
    { label: title, value: summary.totalAccruedAmount, color: colors.green },
    { label: t.kpis.paidOut, value: summary.totalPaidAmount, color: colors.green },
    { label: t.kpis.remaining, value: summary.totalRemainingAmount, color: colors.green },
  ]);
  return (
    <ChartCard title={title} isEmpty={sumOf(items) === 0} empty={t.emptySection}>
      <BarRows title={title} items={items.map((item) => ({ ...item, text: formatMoney(item.value, locale, true) }))} />
    </ChartCard>
  );
}

function People({ title, people }: { title: string; people: { userId: string; displayName: string; soldDeals: number; closedDealValue: number }[] }) {
  const { locale } = useLocale();
  const t = knowledgeCopy[locale].reports;
  return (
    <Card>
      <Txt look="heading">{title}</Txt>
      {people.length === 0 && <Txt look="small" color={colors.slate600}>{t.emptySection}</Txt>}
      {people.slice(0, SHOWN).map((person) => (
        <View key={person.userId} style={{ borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 8 }}>
          <Txt bold>{person.displayName}</Txt>
          <Txt look="small" color={colors.slate600}>{person.soldDeals} {t.columns.sold} · {formatMoney(person.closedDealValue, locale, true)}</Txt>
        </View>
      ))}
    </Card>
  );
}
