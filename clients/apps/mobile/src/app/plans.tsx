import { useQuery } from '@tanstack/react-query';
import {
  formatCurrency,
  formatRegionName,
  pricing,
  type CompanyRole,
} from '@yallabroker/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useLocale } from '../session/locale';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Choices } from '../ui/Choices';
import { Pill } from '../ui/Pill';
import { LocaleButton, QueryView, Screen } from '../ui/Screen';
import { colors } from '../ui/theme';
import { Txt } from '../ui/Txt';

const copy = {
  en: {
    title: 'Subscription Plans',
    subtitle: 'Automatic regional pricing · 0% sales commission',
    audience: 'Company type',
    developer: 'Developers',
    brokerage: 'Brokerages',
    perMonth: '/ month',
    empty: 'No plans are currently available for this category.',
    apply: 'Apply for Access',
    back: 'Back',
    region: (name: string, cur: string) => `${name} · ${cur}`,
    fallback: (cur: string) => `International · ${cur}`,
    popular: 'Recommended',
  },
  ar: {
    title: 'باقات الاشتراك',
    subtitle: 'تسعير تلقائي حسب دولتك · 0% عمولة مبيعات',
    audience: 'نوع الشركة',
    developer: 'المطورون',
    brokerage: 'شركات التسويق',
    perMonth: '/ شهريًا',
    empty: 'لا توجد باقات متاحة حاليًا لهذه الفئة.',
    apply: 'قدّم طلب انضمام',
    back: 'رجوع',
    region: (name: string, cur: string) => `${name} · ${cur}`,
    fallback: (cur: string) => `التسعير الدولي · ${cur}`,
    popular: 'الأكثر طلبًا',
  },
};

export default function PlansScreen() {
  const { locale } = useLocale();
  const t = copy[locale];
  const [audience, setAudience] = useState<CompanyRole>('developer');

  const query = useQuery({
    queryKey: ['pricing', 'plans'] as const,
    queryFn: () => pricing.getPlans(),
    staleTime: 5 * 60_000,
  });

  const regionBadge = query.data
    ? query.data.isFallbackToDefault
      ? t.fallback(query.data.currency)
      : t.region(formatRegionName(query.data.resolvedCountryCode, locale), query.data.currency)
    : undefined;

  return (
    <Screen
      title={t.title}
      subtitle={t.subtitle}
      action={<LocaleButton />}
      onRefresh={() => query.refetch()}
      refreshing={query.isRefetching}
    >
      {regionBadge && <Pill tone="gold" label={regionBadge} />}
      <Choices
        label={t.audience}
        value={audience}
        onChange={setAudience}
        options={[
          { value: 'developer', label: t.developer },
          { value: 'brokerage', label: t.brokerage },
        ]}
      />

      <QueryView query={query}>
        {(data) => {
          const plans = data.plans.filter((plan) => plan.audience === audience);
          if (plans.length === 0) {
            return (
              <Card>
                <Txt color={colors.slate600}>{t.empty}</Txt>
                <Button label={t.apply} onPress={() => router.push('/apply')} />
              </Card>
            );
          }

          return plans.map((plan) => (
            <Card key={plan.planCode} hero={plan.isHighlighted}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <Txt look="heading" color={plan.isHighlighted ? colors.white : colors.slate900}>
                  {locale === 'ar' ? plan.displayNameAr : plan.displayNameEn}
                </Txt>
                {plan.isHighlighted && <Pill tone="gold" label={t.popular} />}
              </View>
              <Txt look="title" color={plan.isHighlighted ? colors.white : colors.emeraldDeep}>
                {formatCurrency(plan.amount, plan.currency, locale, { startsAt: plan.startsAt })}
              </Txt>
              <Txt look="small" color={plan.isHighlighted ? colors.mintTint : colors.slate600}>
                {t.perMonth}
                {plan.regularAmount !== null
                  ? ` · ${formatCurrency(plan.regularAmount, plan.currency, locale, { startsAt: plan.startsAt })}`
                  : ''}
              </Txt>
              <Button
                variant={plan.isHighlighted ? 'glass' : 'primary'}
                label={t.apply}
                onPress={() => router.push('/apply')}
              />
            </Card>
          ));
        }}
      </QueryView>

      <Button variant="glass" label={t.back} onPress={() => router.back()} />
    </Screen>
  );
}
