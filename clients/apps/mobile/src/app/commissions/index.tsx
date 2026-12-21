import { useQuery } from '@tanstack/react-query';
import {
  commissionsApi,
  CommissionStatus,
  CompanyType,
  formatCurrency,
  formatMoney,
} from '@yallabroker/core';
import { commissionsCopy } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { useLocale } from '../../session/locale';
import { useCurrentUser } from '../../session/session';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Pill } from '../../ui/Pill';
import { QueryView, Screen } from '../../ui/Screen';
import { colors } from '../../ui/theme';
import { Txt } from '../../ui/Txt';

function toneOf(status: number) {
  if (status === CommissionStatus.Approved || status === CommissionStatus.Paid) return 'success' as const;
  if (status === CommissionStatus.Cancelled) return 'danger' as const;
  if (status === CommissionStatus.Eligible || status === CommissionStatus.PartiallyPaid) return 'gold' as const;
  return 'neutral' as const;
}

export default function MobileCommissionsScreen() {
  const { locale } = useLocale();
  const t = commissionsCopy[locale];
  const user = useCurrentUser();
  const isDeveloper = user.data?.companyType === CompanyType.Developer;

  const summaryQuery = useQuery({
    queryKey: ['mobile', 'commissions', 'summary'],
    queryFn: () => commissionsApi.summary(),
  });

  const recordsQuery = useQuery({
    queryKey: ['mobile', 'commissions', 'records'],
    queryFn: () => commissionsApi.listRecords({ pageSize: 30 }),
  });

  return (
    <Screen
      title={locale === 'ar' ? 'العمولات والدفعات' : 'Commissions'}
      subtitle={isDeveloper ? t.sovereigntyBanner : t.brokerageBanner}
      action={
        <Button
          small
          variant="glass"
          label={locale === 'ar' ? 'رجوع' : 'Back'}
          onPress={() => router.back()}
        />
      }
      onRefresh={async () => {
        await Promise.all([summaryQuery.refetch(), recordsQuery.refetch()]);
      }}
    >
      {summaryQuery.data && (
        <Card hero style={{ gap: 10 }}>
          <Txt look="heading" bold color={colors.white}>
            {isDeveloper
              ? locale === 'ar'
                ? 'ملخص العمولات (سيادة المطور 0%)'
                : 'Commissions Ledger (0% Cut)'
              : locale === 'ar'
                ? 'مستحقاتي المعلنة (للقراءة فقط)'
                : 'Disclosed Commissions (Read-Only)'}
          </Txt>
          <View style={{ flexDirection: 'row', gap: 18, flexWrap: 'wrap' }}>
            <View>
              <Txt look="title" bold color={colors.white}>
                {formatMoney(summaryQuery.data.totalCommissionAmount, locale, true)}
              </Txt>
              <Txt look="small" color={colors.mintTint}>
                {t.kpis.totalCommission}
              </Txt>
            </View>
            <View>
              <Txt look="title" bold color={colors.white}>
                {formatMoney(summaryQuery.data.totalPaidAmount, locale, true)}
              </Txt>
              <Txt look="small" color={colors.mintTint}>
                {t.kpis.totalPaid}
              </Txt>
            </View>
            <View>
              <Txt look="title" bold color={colors.white}>
                {formatMoney(summaryQuery.data.totalRemainingAmount, locale, true)}
              </Txt>
              <Txt look="small" color={colors.mintTint}>
                {t.kpis.totalRemaining}
              </Txt>
            </View>
          </View>
        </Card>
      )}

      <QueryView query={recordsQuery}>
        {(page) =>
          page.items.length === 0 ? (
            <Card>
              <Txt color={colors.slate500}>{t.sections.emptyRecords}</Txt>
            </Card>
          ) : (
            <View style={{ gap: 10 }}>
              {page.items.map((rec) => (
                <Card key={rec.id} style={{ gap: 6 }}>
                  <Pressable onPress={() => router.push(`/commissions/${rec.id}` as never)} style={{ gap: 6 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <Txt look="small" bold color={colors.emeraldDeep}>
                        {rec.referenceCode}
                      </Txt>
                      <Pill tone={toneOf(rec.status)} label={t.statuses[rec.status] ?? ''} />
                    </View>
                    <Txt bold>
                      {rec.projectName} · {rec.dealReference}
                    </Txt>
                    <Txt bold color={colors.emeraldDeep}>
                      {formatCurrency(rec.totalCommissionAmount, rec.currencyCode, locale)}
                    </Txt>
                    <Txt look="small" color={colors.slate500}>
                      {isDeveloper ? rec.brokerageName : rec.developerName} · {t.fields.remainingAmount}:{' '}
                      {formatCurrency(rec.remainingAmount, rec.currencyCode, locale)}
                    </Txt>
                  </Pressable>
                </Card>
              ))}
            </View>
          )
        }
      </QueryView>
    </Screen>
  );
}
