import { useQuery } from '@tanstack/react-query';
import { billingApi, CompanyType, type Locale } from '@yallabroker/core';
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

type Prices = Awaited<ReturnType<typeof billingApi.getPricing>>;

/** The name that the company knows its plan by. Nothing until the prices are here: the code of a plan is not for people. */
export function planName(prices: Prices | undefined, code: string, locale: Locale) {
  const plan = [...(prices?.developerPlans ?? []), ...(prices?.brokeragePlans ?? [])].find(({ planCode }) => planCode === code);
  return locale === 'ar' ? plan?.nameAr : plan?.nameEn;
}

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
  const prices = useQuery(pricingQuery);
  if (!usage?.state || !user || subscription === undefined || prices.isPending) return null;

  const plan = describeMyPlan({ usage, subscription, isDeveloper: user.companyType === CompanyType.Developer, now }, locale);
  const name = planName(prices.data, usage.planCode, locale);
  return (
    <Card>
      <Txt look="small" color={colors.slate600}>{myPlanCopy[locale].title}</Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
        {name && <Txt look="heading">{name}</Txt>}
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
