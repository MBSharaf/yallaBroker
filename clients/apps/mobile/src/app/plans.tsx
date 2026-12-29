import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BillingAudienceType,
  CompanyType,
  ProjectStatus,
  SubscriptionStatus,
  VisibilityMode,
  catalog,
  billingApi,
  errorMessage,
  formatBillingRegionLabel,
  formatCurrency,
  formatDate,
  team,
  type RegionalPlanItem,
} from '@yallabroker/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, View } from 'react-native';
import { BILLING_KEY, MyPlanCard, pricingQuery, subscriptionQuery } from '../billing/MyPlanCard';
import { useLocale } from '../session/locale';
import { useCurrentUser, useSession } from '../session/session';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Choices } from '../ui/Choices';
import { Pill } from '../ui/Pill';
import { LocaleButton, QueryView, Screen } from '../ui/Screen';
import { colors } from '../ui/theme';
import { Txt } from '../ui/Txt';

type MobilePlanTab = 'developer' | 'brokerage' | 'addons';

const copy = {
  en: {
    title: 'Plans & Billing',
    subtitle: '4-region pricing · 0% sales commission · Paymob checkout',
    audience: 'Category',
    developer: 'Developers',
    brokerage: 'Brokerages',
    addons: 'Add-Ons & Boost',
    perMonth: '/ month',
    empty: 'No plans are currently available for this category.',
    trial: 'For developers: your first month is free, with every feature and no payment.',
    apply: 'Apply for Access',
    payPaymob: 'Pay via Paymob',
    openingCheckout: 'Opening Paymob…',
    includedFree: 'Included Free',
    back: 'Back',
    activePlan: 'Active Subscription',
    kycLocked: 'KYC Country Locked',
    vipActive: 'Verified VIP · 48h Early Access',
    ends: 'Ends on',
    noAutoRenew: 'It does not renew by itself; pay again to extend it.',
    ended: 'Your subscription ended on',
    ownerOnly: 'Only a team member who can manage billing can pay.',
    boostProject: 'Project the Launch Boost promotes',
    boostEmpty: 'To buy a Launch Boost, first publish a project that every brokerage can see.',
  },
  ar: {
    title: 'الباقات والاشتراكات',
    subtitle: 'أسعار على حسب بلدك · 0% عمولة على البيع · الدفع عن طريق Paymob',
    audience: 'نوع الشركة',
    developer: 'المطورين',
    brokerage: 'شركات التسويق',
    addons: 'الإضافات والإعلانات',
    perMonth: 'في الشهر',
    empty: 'مفيش باقات متاحة دلوقتي.',
    trial: 'عرض للمطورين: أول شهر مجاني بكل المميزات، من غير دفع.',
    apply: 'قدّم طلب انضمام',
    payPaymob: 'ادفع عن طريق Paymob',
    openingCheckout: 'بنفتح صفحة الدفع…',
    includedFree: 'مجانية',
    back: 'رجوع',
    activePlan: 'اشتراكك الحالي',
    kycLocked: 'على حسب بلد شركتك',
    vipActive: 'شركة VIP · المشروعات الجديدة قبل السوق بـ48 ساعة',
    ends: 'بينتهي يوم',
    noAutoRenew: 'مفيش تجديد تلقائي: ادفع قبلها عشان يكمل.',
    ended: 'اشتراكك انتهى يوم',
    ownerOnly: 'الدفع متاح بس للموظف اللي معاه صلاحية إدارة الاشتراك.',
    boostProject: 'المشروع اللي حملة الإطلاق هتعلن عنه',
    boostEmpty: 'عشان تشتري حملة إطلاق، انشر مشروع الأول وخليه ظاهر لكل شركات التسويق.',
  },
};

export default function PlansScreen() {
  const { locale } = useLocale();
  const queryClient = useQueryClient();
  const { signedIn } = useSession();
  const user = useCurrentUser().data;
  const t = copy[locale];
  const [selectedTab, setSelectedTab] = useState<MobilePlanTab | null>(null);
  const tab: MobilePlanTab =
    selectedTab ?? (user?.companyType === CompanyType.Brokerage ? 'brokerage' : 'developer');
  const [payError, setPayError] = useState<string | null>(null);

  const query = useQuery(pricingQuery);
  const subQuery = useQuery({ ...subscriptionQuery, enabled: signedIn && Boolean(user?.companyId) });

  const canPay = signedIn && Boolean(user?.companyId);
  const permissions = useQuery({ queryKey: ['my-permissions'], queryFn: team.myPermissions, enabled: canPay });
  const mayPay = canPay && (permissions.data?.effectivePermissions.includes('billing.manage') ?? false);
  const [boostProjectId, setBoostProjectId] = useState<string | null>(null);
  const projects = useQuery({
    queryKey: ['developer', 'projects'],
    queryFn: catalog.projects,
    enabled: mayPay && tab === 'addons' && user?.companyType === CompanyType.Developer,
  });
  const boostProjects = (projects.data ?? []).filter(
    (project) =>
      project.status === ProjectStatus.Published &&
      (project.visibilityMode === VisibilityMode.Public || project.visibilityMode === VisibilityMode.SummaryOnly),
  );
  const subscription = subQuery.data;

  const checkoutMutation = useMutation({
    mutationFn: (plan: RegionalPlanItem) => {
      setPayError(null);
      return billingApi.createPaymobCheckout({
        planCode: plan.planCode,
        quantity: 1,
        targetProjectId: plan.audienceType === BillingAudienceType.LaunchBoost ? (boostProjectId ?? undefined) : undefined,
      });
    },
    onSuccess: async (resp) => {
      await Linking.openURL(resp.checkoutUrl);
    },
    onError: (err) => setPayError(errorMessage(err, locale)),
  });

  const plans = [...(query.data?.developerPlans ?? []), ...(query.data?.brokeragePlans ?? [])];
  const subscriptionName = (code: string) => {
    const plan = plans.find((item) => item.planCode === code);
    return plan ? (locale === 'ar' ? plan.nameAr : plan.nameEn) : code;
  };
  const regionBadge = query.data
    ? formatBillingRegionLabel(query.data.resolvedRegion, query.data.currencyCode, locale)
    : undefined;

  return (
    <Screen
      title={t.title}
      subtitle={t.subtitle}
      action={<LocaleButton />}
      onRefresh={async () => {
        await queryClient.invalidateQueries({ queryKey: BILLING_KEY });
        // A new plan opens other features.
        await queryClient.invalidateQueries({ queryKey: ['my-permissions'] });
      }}
      refreshing={query.isRefetching}
    >
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {regionBadge && <Pill tone="gold" label={regionBadge} />}
        {query.data?.isGeoLocked && <Pill tone="success" label={t.kycLocked} />}
      </View>

      {mayPay && <MyPlanCard withButton={false} />}

      {canPay && !mayPay && subscription && subscription.status !== SubscriptionStatus.Active && (
        <Card>
          <Txt>
            {t.ended} {formatDate(subscription.currentPeriodEndUtc, locale)}
          </Txt>
        </Card>
      )}

      {canPay && !mayPay && subscription?.status === SubscriptionStatus.Active && (
        <Card hero>
          <Txt look="small" color={colors.slate600}>
            {t.activePlan}
          </Txt>
          <Txt look="heading">
            {subscriptionName(subscription.planCode)} ·{' '}
            {formatCurrency(subscription.lockedActualAmount, subscription.currencyCode, locale)}
          </Txt>
          <Txt look="small" color={colors.slate600}>
            {t.ends} {formatDate(subscription.currentPeriodEndUtc, locale)}. {t.noAutoRenew}
          </Txt>
          {subscription.grantsPlatformVip && <Pill tone="gold" label={t.vipActive} />}
        </Card>
      )}

      {payError && (
        <Card>
          <Txt color={colors.danger}>{payError}</Txt>
        </Card>
      )}

      <Choices
        label={t.audience}
        value={tab}
        onChange={setSelectedTab}
        options={[
          { value: 'developer', label: t.developer },
          { value: 'brokerage', label: t.brokerage },
          { value: 'addons', label: t.addons },
        ]}
      />

      {canPay && permissions.isSuccess && !mayPay && (
        <Card>
          <Txt color={colors.slate600}>{t.ownerOnly}</Txt>
        </Card>
      )}

      {tab === 'addons' && projects.isError && (
        <Card>
          <Txt color={colors.danger}>{errorMessage(projects.error, locale)}</Txt>
        </Card>
      )}
      {tab === 'addons' && projects.isSuccess && (
        boostProjects.length === 0 ? (
          <Card>
            <Txt color={colors.slate600}>{t.boostEmpty}</Txt>
          </Card>
        ) : (
          <Choices
            label={t.boostProject}
            value={boostProjectId ?? ''}
            onChange={setBoostProjectId}
            options={boostProjects.map((project) => ({ value: project.id, label: project.name }))}
          />
        )
      )}

      {tab === 'developer' && (
        <Card>
          <Txt>{t.trial}</Txt>
        </Card>
      )}

      <QueryView query={query} shape="page">
        {(data) => {
          const items: RegionalPlanItem[] =
            tab === 'developer'
              ? data.developerPlans
              : tab === 'brokerage'
                ? data.brokeragePlans
                : [...data.addOns, ...data.launchBoosts];

          if (items.length === 0) {
            return (
              <Card>
                <Txt color={colors.slate600}>{t.empty}</Txt>
                <Button label={t.apply} onPress={() => router.push('/apply')} />
              </Card>
            );
          }

          return items.map((plan) => {
            const isMonthly =
              plan.audienceType === BillingAudienceType.Developer ||
              plan.audienceType === BillingAudienceType.Brokerage ||
              plan.planCode.startsWith('ADDON_SEAT_');
            const actualText = formatCurrency(plan.actualAmount, plan.currencyCode, locale, {
              startsAt: plan.startsAt,
            });
            const origText =
              plan.displayOriginalAmount !== null
                ? formatCurrency(plan.displayOriginalAmount, plan.currencyCode, locale, {
                    startsAt: plan.startsAt,
                  })
                : null;

            return (
              <Card key={plan.planCode} hero={plan.isHighlighted}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <Txt look="heading">
                    {locale === 'ar' ? plan.nameAr : plan.nameEn}
                  </Txt>
                  {plan.marketingDiscountBadge && (
                    <Pill tone="gold" label={plan.marketingDiscountBadge} />
                  )}
                </View>

                <Txt look="title">
                  {actualText}
                </Txt>

                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  {isMonthly && (
                    <Txt look="small" color={colors.slate600}>
                      {t.perMonth}
                    </Txt>
                  )}
                  {origText && (
                    <Txt
                      look="small"
                      color={colors.slate600}
                      style={{ textDecorationLine: 'line-through' }}
                    >
                      {origText}
                    </Txt>
                  )}
                </View>

                <Txt look="small" color={colors.slate600}>
                  {locale === 'ar' ? plan.descriptionAr : plan.descriptionEn}
                </Txt>

                {canPay ? (
                  plan.actualAmount === 0 ? (
                    <Button variant="glass" label={t.includedFree} disabled onPress={() => {}} />
                  ) : (
                    <Button
                      variant={plan.isHighlighted ? 'glass' : 'primary'}
                      label={checkoutMutation.isPending ? t.openingCheckout : t.payPaymob}
                      disabled={
                        !mayPay ||
                        checkoutMutation.isPending ||
                        (plan.audienceType === BillingAudienceType.LaunchBoost && !boostProjectId)
                      }
                      onPress={() => checkoutMutation.mutate(plan)}
                    />
                  )
                ) : (
                  <Button
                    variant={plan.isHighlighted ? 'glass' : 'primary'}
                    label={t.apply}
                    onPress={() => router.push('/apply')}
                  />
                )}
              </Card>
            );
          });
        }}
      </QueryView>

    </Screen>
  );
}
