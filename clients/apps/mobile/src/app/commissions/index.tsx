import { useQuery } from '@tanstack/react-query';
import { commissionsApi, CommissionStatus, CompanyType, formatMoney } from '@yallabroker/core';
import { commissionsCopy } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import Wallet from 'lucide-react-native/icons/wallet';
import { View } from 'react-native';
import { withPlanFeature } from '../../billing/PlanGate';
import { useLocale, useTr } from '../../session/locale';
import { useCurrentUser } from '../../session/session';
import { Card } from '../../ui/Card';
import { Empty } from '../../ui/Empty';
import { Facts } from '../../ui/Facts';
import { Pill, type Tone } from '../../ui/Pill';
import { Row } from '../../ui/Row';
import { QueryView, Screen } from '../../ui/Screen';
import { colors } from '../../ui/theme';
import { Txt } from '../../ui/Txt';

const toneOf = (status: number): Tone =>
  status === CommissionStatus.Approved || status === CommissionStatus.Paid
    ? 'success'
    : status === CommissionStatus.Cancelled
      ? 'danger'
      : status === CommissionStatus.Eligible || status === CommissionStatus.PartiallyPaid
        ? 'gold'
        : 'neutral';

export default withPlanFeature('commissions', { en: 'Commissions', ar: 'العمولات' }, MobileCommissionsScreen);

function MobileCommissionsScreen() {
  const { locale } = useLocale();
  const tr = useTr();
  const t = commissionsCopy[locale];
  const isDeveloper = useCurrentUser().data?.companyType === CompanyType.Developer;
  const summary = useQuery({ queryKey: ['mobile', 'commissions', 'summary'], queryFn: () => commissionsApi.summary() });
  const records = useQuery({ queryKey: ['mobile', 'commissions', 'records'], queryFn: () => commissionsApi.listRecords({ pageSize: 50 }) });
  return (
    <Screen wide title={tr('Commissions', 'العمولات')} onRefresh={() => Promise.all([summary.refetch(), records.refetch()])} refreshing={records.isRefetching}>
      {summary.data && (
        <Card hero>
          <Txt look="heading">{isDeveloper ? tr('Brokerage commissions', 'عمولات شركات التسويق') : tr('My commissions', 'عمولاتي')}</Txt>
          <Facts
            onHero
            items={[
              { label: t.kpis.totalCommission, value: formatMoney(summary.data.totalCommissionAmount, locale, true) },
              { label: t.kpis.totalPaid, value: formatMoney(summary.data.totalPaidAmount, locale, true) },
              { label: t.kpis.totalRemaining, value: formatMoney(summary.data.totalRemainingAmount, locale, true) },
            ]}
          />
        </Card>
      )}
      <QueryView query={records}>
        {({ items }) =>
          items.length === 0 ? (
            <Empty icon={Wallet} title={t.sections.emptyRecords} />
          ) : (
            <Card style={{ gap: 0 }}>
              {items.map((record, index) => (
                <View key={record.id} style={{ borderTopWidth: index === 0 ? 0 : 1, borderTopColor: colors.line, paddingVertical: 4 }}>
                  <Row
                    title={formatMoney(record.totalCommissionAmount, locale)}
                    lines={[
                      record.projectName,
                      isDeveloper && record.brokerageName,
                      `${t.fields.remainingAmount}: ${formatMoney(record.remainingAmount, locale)}`,
                      record.referenceCode,
                    ]}
                    accessibilityLabel={record.referenceCode}
                    end={<Pill tone={toneOf(record.status)} label={t.statuses[record.status] ?? ''} />}
                    onPress={() => router.push(`/commissions/${record.id}`)}
                  />
                </View>
              ))}
            </Card>
          )
        }
      </QueryView>
    </Screen>
  );
}
