import { useQuery } from '@tanstack/react-query';
import { billingApi, CompanyType } from '@yallabroker/core';
import { describeMyPlan, myPlanCopy } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useLocale } from '../session/locale';
import { usePermissions } from '../session/permissions';
import { useCurrentUser } from '../session/session';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Line, Meter } from '../ui/Facts';
import { Notice, Pill } from '../ui/Pill';
import { colors } from '../ui/theme';
import { Txt } from '../ui/Txt';

/** Refreshing this key reloads the plan, the use and the prices together. */
export const BILLING_KEY = ['billing'] as const;
export const pricingQuery = { queryKey: [...BILLING_KEY, 'pricing', 'mobile'] as const, queryFn: () => billingApi.getPricing(), staleTime: 5 * 60_000 };
export const subscriptionQuery = { queryKey: [...BILLING_KEY, 'subscription', 'mobile'] as const, queryFn: () => billingApi.getSubscription() };
export const usageQuery = { queryKey: [...BILLING_KEY, 'usage', 'mobile'] as const, queryFn: () => billingApi.getUsage() };

/** The company's plan, price, renewal day and what it used. Only for people who may pay. */
export function MyPlanCard({ withButton = true }: { withButton?: boolean }) {
  const { can } = usePermissions();
  return can('billing.manage') ? <PlanSummary withButton={withButton} /> : null;
}

function PlanSummary({ withButton }: { withButton: boolean }) {
  const { locale } = useLocale();
  const [now] = useState(() => Date.now());
  const user = useCurrentUser().data;
  const usage = useQuery(usageQuery).data;
  const subscription = useQuery(subscriptionQuery).data;
  const catalog = useQuery(pricingQuery).data;
  if (!usage?.state || !user || subscription === undefined) return null;

  const plan = describeMyPlan({ usage, subscription, isDeveloper: user.companyType === CompanyType.Developer, now }, locale);
  const known = [...(catalog?.developerPlans ?? []), ...(catalog?.brokeragePlans ?? [])].find(({ planCode }) => planCode === usage.planCode);
  return (
    <Card>
      <Txt look="small" color={colors.slate600}>{myPlanCopy[locale].title}</Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
        <Txt look="heading">{(locale === 'ar' ? known?.nameAr : known?.nameEn) ?? usage.planCode}</Txt>
        <Pill tone={plan.tone} label={plan.state} />
      </View>
      {plan.facts.map((fact) => <Txt key={fact} look="small" color={colors.slate600}>{fact}</Txt>)}
      {plan.warning && <Notice tone={plan.warning.tone}>{plan.warning.text}</Notice>}
      {plan.lines.map(({ label, value, percent }) => (
        <View key={label} style={{ gap: 5 }}>
          <Line label={label}>{value}</Line>
          {percent !== undefined && <Meter percent={percent} />}
        </View>
      ))}
      {withButton && <Button small variant={plan.mustPay ? 'primary' : 'glass'} label={plan.action} onPress={() => router.push('/plans')} />}
    </Card>
  );
}
