import { useMutation, useQuery } from '@tanstack/react-query';
import {
  BillingAudienceType,
  CompanyType,
  PaymentTransactionStatus,
  ProjectStatus,
  SubscriptionStatus,
  VisibilityMode,
  billingApi,
  errorMessage,
  formatBillingRegionLabel,
  formatCurrency,
  formatDate,
  type PaymentTransaction,
  type RegionalPlanItem,
} from '@yallabroker/core';
import { planFeatureText, publicPagesCopy } from '@yallabroker/core/copy';
import {
  cn,
  EmeraldHeroCard,
  GlassButton,
  GlassCard,
  Notice,
  SelectField,
  StatusPill,
  useLocale,
} from '@yallabroker/ui';
import {
  Check,
  CreditCard,
  Crown,
  ExternalLink,
  Globe,
  Lock,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { projectsQuery } from '../developer/queries';
import { useUser } from '../session/session';

export function BillingPage() {
  const { locale } = useLocale();
  const ar = locale === 'ar';
  const user = useUser();
  const isBrokerage = user.companyType === CompanyType.Brokerage;
  const [boostProjectId, setBoostProjectId] = useState('');
  const projectsList = useQuery({ ...projectsQuery, enabled: !isBrokerage });
  const boostProjects = (projectsList.data ?? []).filter(
    (project) =>
      project.status === ProjectStatus.Published &&
      (project.visibilityMode === VisibilityMode.Public || project.visibilityMode === VisibilityMode.SummaryOnly),
  );
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [activePlanCode, setActivePlanCode] = useState<string | null>(null);

  const catalogQuery = useQuery({
    queryKey: ['billing', 'pricing', 'workspace'] as const,
    queryFn: () => billingApi.getPricing(),
  });

  const subscriptionQuery = useQuery({
    queryKey: ['billing', 'subscription'] as const,
    queryFn: () => billingApi.getSubscription(),
  });

  const transactionsQuery = useQuery({
    queryKey: ['billing', 'transactions'] as const,
    queryFn: () => billingApi.listTransactions(1, 20),
  });

  const checkoutMutation = useMutation({
    mutationFn: (plan: RegionalPlanItem) => {
      setCheckoutError(null);
      setActivePlanCode(plan.planCode);
      // Server-Side Price Authority: NEVER send amount, currency, or discount from client!
      return billingApi.createPaymobCheckout({
        planCode: plan.planCode,
        quantity: 1,
        targetProjectId: plan.audienceType === BillingAudienceType.LaunchBoost ? boostProjectId : undefined,
      });
    },
    onSuccess: (resp) => {
      window.location.assign(resp.checkoutUrl);
    },
    onError: (err) => {
      setActivePlanCode(null);
      setCheckoutError(errorMessage(err, locale));
    },
  });

  const catalog = catalogQuery.data;
  const savedSubscription = subscriptionQuery.data;
  const subscription = savedSubscription?.status === SubscriptionStatus.Active ? savedSubscription : null;
  const endedSubscription = savedSubscription && !subscription ? savedSubscription : null;
  const transactions = transactionsQuery.data?.items ?? [];

  const mainPlans = catalog
    ? isBrokerage
      ? catalog.brokeragePlans
      : catalog.developerPlans
    : [];
  const companyAddOns = (catalog?.addOns ?? []).filter((item) =>
    isBrokerage ? item.planCode !== 'ADDON_SEAT_DEV' : item.planCode !== 'ADDON_SEAT_BRK',
  );
  const launchBoosts = !isBrokerage ? (catalog?.launchBoosts ?? []) : [];

  return (
    <div className="flex flex-col gap-8">
      {/* 1. Active Subscription & KYC Region Lock Banner */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <EmeraldHeroCard className="flex flex-col justify-between gap-4 lg:col-span-2">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <StatusPill tone="gold">
                  <ShieldCheck aria-hidden className="size-3.5" />
                  {ar ? '0% عمولة على الصفقات العقارية' : '0% Real Estate Sales Commission'}
                </StatusPill>
                {subscription?.grantsPlatformVip && (
                  <StatusPill tone="success">
                    <Crown aria-hidden className="size-3.5" />
                    {ar ? 'شركة VIP معتمدة · إطلاق مبكر 48 ساعة' : 'Verified VIP · 48h Early Access'}
                  </StatusPill>
                )}
              </div>
              <h2 className="mt-3 text-2xl font-extrabold tracking-tight">
                {subscription
                  ? `${ar ? 'باقتك النشطة:' : 'Active Plan:'} ${subscription.planCode}`
                  : isBrokerage
                    ? ar
                      ? 'الباقة المجانية الأساسية (BRK_FREE)'
                      : 'Free Starter Plan (BRK_FREE)'
                    : ar
                      ? 'لم يتم تفعيل اشتراك مدفوع بعد'
                      : 'No Active Paid Subscription Yet'}
              </h2>
              <p className="mt-1 text-sm text-[#BEF9E3]/85">
                {subscription
                  ? ar
                    ? `بينتهي يوم ${formatDate(subscription.currentPeriodEndUtc, locale)}. مفيش تجديد تلقائي: ادفع قبلها عشان يكمل.`
                    : `Ends on ${formatDate(subscription.currentPeriodEndUtc, locale)}. It does not renew by itself; pay again to extend it.`
                  : endedSubscription
                    ? ar
                      ? `اشتراك ${endedSubscription.planCode} انتهى يوم ${formatDate(endedSubscription.currentPeriodEndUtc, locale)}. ادفع عشان ترجعه.`
                      : `${endedSubscription.planCode} ended on ${formatDate(endedSubscription.currentPeriodEndUtc, locale)}. Pay to restart it.`
                  : ar
                    ? 'اختر باقة من الأسفل لإتمام التفعيل الفوري عبر بوابة Paymob المعتمدة.'
                    : 'Choose a plan below to activate immediately via Paymob Unified Checkout.'}
              </p>
            </div>
            {subscription && (
              <div className="rounded-2xl bg-black/20 px-4 py-3 text-end tabular-nums">
                <p className="text-xs text-[#BEF9E3]/80">{ar ? 'السعر المقفل' : 'Locked Rate'}</p>
                <p className="text-xl font-extrabold">
                  {formatCurrency(subscription.lockedActualAmount, subscription.currencyCode, locale)}
                </p>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs text-[#BEF9E3]/90">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1">
              <Lock aria-hidden className="size-3.5" />
              {catalog
                ? `${formatBillingRegionLabel(catalog.resolvedRegion, catalog.currencyCode, locale)}${
                    catalog.isGeoLocked ? (ar ? ' (مقفول ببيانات التوثيق)' : ' (KYC Locked)') : ''
                  }`
                : ar
                  ? 'جارٍ التحقق من دولة الشركة...'
                  : 'Verifying company country...'}
            </span>
            {subscription && (
              <>
                <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 tabular-nums">
                  {ar
                    ? `مقاعد إضافية: ${subscription.extraSeatsPurchased}`
                    : `Extra seats: ${subscription.extraSeatsPurchased}`}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 tabular-nums">
                  <Sparkles aria-hidden className="size-3.5" />
                  {ar
                    ? `رصيد AI إضافي: ${subscription.extraAiMessagesBalance.toLocaleString()}`
                    : `Extra AI credits: ${subscription.extraAiMessagesBalance.toLocaleString()}`}
                </span>
              </>
            )}
          </div>
        </EmeraldHeroCard>

        <GlassCard className="flex flex-col justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-ink">
              <CreditCard aria-hidden className="size-5" />
              <h3 className="text-base font-bold">
                {ar ? 'حماية الدفع عبر Paymob' : 'Paymob Security Guarantee'}
              </h3>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-ink-soft">
              {ar
                ? 'يتم احتساب العملة والسعر النهائي حصرياً من الخادم وفق دولة شركتك المسجلة لمنع التلاعب، ويُفعَّل الاشتراك والشارة أوتوماتيكياً فور استلام توقيع Paymob الموثّق (HMAC-SHA512).'
                : 'Currency and final charge are locked server-side from your verified KYC country. Subscriptions and VIP badges activate automatically only after signed Paymob HMAC-SHA512 confirmation.'}
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs font-semibold text-ink-soft">
            <Globe aria-hidden className="size-4 shrink-0" />
            <span>
              {ar ? 'مصر (EGP) · السعودية (SAR) · الإمارات (AED) · دولي (USD)' : 'EG (EGP) · SA (SAR) · AE (AED) · INTL (USD)'}
            </span>
          </div>
        </GlassCard>
      </div>

      {checkoutError && <Notice tone="danger">{checkoutError}</Notice>}

      {/* 2. Main Subscription Plans Grid */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-extrabold text-ink">
              {isBrokerage
                ? ar
                  ? 'باقات شركات التسويق العقاري'
                  : 'Brokerage Subscription Plans'
                : ar
                  ? 'باقات شركات التطوير العقاري'
                  : 'Developer Subscription Plans'}
            </h2>
            <p className="text-xs text-ink-soft">
              {ar
                ? 'خصم الإطلاق 25% مطبق بالفعل داخل السعر النهائي المعروض (بدون أي رسوم مخفية).'
                : 'The 25% launch offer is already baked into the final billed price shown below.'}
            </p>
          </div>
          <GlassButton
            variant="glass"
            size="sm"
            onClick={() => {
              void catalogQuery.refetch();
              void subscriptionQuery.refetch();
              void transactionsQuery.refetch();
            }}
          >
            <RefreshCw aria-hidden className="size-3.5" />
            {ar ? 'تحديث' : 'Refresh'}
          </GlassButton>
        </div>

        {catalogQuery.isPending ? (
          <div role="status" className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <GlassCard key={n} className="min-h-[280px] animate-pulse motion-reduce:animate-none">
                <div className="h-6 w-28 rounded bg-ink/10" />
                <div className="mt-4 h-10 w-36 rounded bg-ink/10" />
              </GlassCard>
            ))}
          </div>
        ) : catalogQuery.isError ? (
          <Notice tone="danger">{errorMessage(catalogQuery.error, locale)}</Notice>
        ) : (
          <div
            className={cn(
              'grid grid-cols-1 gap-5 md:grid-cols-2',
              isBrokerage ? 'lg:grid-cols-4' : 'lg:grid-cols-3',
            )}
          >
            {mainPlans.map((plan) => (
              <BillingPlanActionCard
                key={plan.planCode}
                plan={plan}
                isCurrent={subscription?.planCode === plan.planCode}
                isBusy={checkoutMutation.isPending && activePlanCode === plan.planCode}
                disabled={checkoutMutation.isPending}
                onPay={() => checkoutMutation.mutate(plan)}
              />
            ))}
          </div>
        )}
      </section>

      {/* 3. Add-Ons & Launch Boosts */}
      {(companyAddOns.length > 0 || launchBoosts.length > 0) && (
        <section className="flex flex-col gap-5">
          <h2 className="text-xl font-extrabold text-ink">
            {ar ? 'الإضافات وحملات الإطلاق (Paymob)' : 'Add-Ons & Launch Boosts (Paymob)'}
          </h2>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {launchBoosts.length > 0 && (
              <div className="md:col-span-2 lg:col-span-3">
                {projectsList.isError ? (
                  <Notice tone="danger">{errorMessage(projectsList.error, locale)}</Notice>
                ) : projectsList.isSuccess && boostProjects.length === 0 ? (
                  <Notice tone="gold">
                    {ar
                      ? 'عشان تشتري حملة إطلاق، انشر مشروع الأول وخليه ظاهر لكل شركات التسويق.'
                      : 'To buy a Launch Boost, first publish a project that every brokerage can see.'}
                  </Notice>
                ) : (
                  <SelectField
                    label={ar ? 'المشروع اللي حملة الإطلاق هتعلن عنه' : 'Project the Launch Boost promotes'}
                    value={boostProjectId}
                    onChange={(event) => setBoostProjectId(event.target.value)}
                    options={[
                      { value: '', label: ar ? 'اختر المشروع' : 'Choose a project' },
                      ...boostProjects.map((project) => ({ value: project.id, label: project.name })),
                    ]}
                    className="max-w-md"
                  />
                )}
              </div>
            )}
            {[...companyAddOns, ...launchBoosts].map((item) => (
              <BillingPlanActionCard
                key={item.planCode}
                plan={item}
                isCurrent={false}
                isBusy={checkoutMutation.isPending && activePlanCode === item.planCode}
                disabled={
                  checkoutMutation.isPending ||
                  (item.audienceType === BillingAudienceType.LaunchBoost && boostProjectId === '')
                }
                onPay={() => checkoutMutation.mutate(item)}
              />
            ))}
          </div>
        </section>
      )}

      {/* 4. Payment Transactions History */}
      <section className="flex flex-col gap-4">
        <h2 className="text-xl font-extrabold text-ink">
          {ar ? 'سجل المدفوعات والفواتير' : 'Payment History'}
        </h2>
        <GlassCard className="overflow-x-auto p-0">
          {transactionsQuery.isPending ? (
            <p className="p-6 text-sm text-ink-soft" role="status">
              {ar ? 'جارٍ تحميل سجل المدفوعات...' : 'Loading payment history...'}
            </p>
          ) : transactionsQuery.isError ? (
            <div className="p-4">
              <Notice tone="danger">{errorMessage(transactionsQuery.error, locale)}</Notice>
            </div>
          ) : transactions.length === 0 ? (
            <p className="p-6 text-sm text-ink-soft">
              {ar ? 'لا توجد معاملات دفع مسجلة حتى الآن.' : 'No payment transactions yet.'}
            </p>
          ) : (
            <table className="w-full min-w-[680px] border-collapse text-start text-sm">
              <thead>
                <tr className="border-b border-hairline text-xs uppercase tracking-wider text-ink-soft">
                  <th className="px-4 py-3 font-bold">{ar ? 'الباقة' : 'Plan'}</th>
                  <th className="px-4 py-3 font-bold">{ar ? 'المنطقة' : 'Region'}</th>
                  <th className="px-4 py-3 font-bold">{ar ? 'المبلغ' : 'Amount'}</th>
                  <th className="px-4 py-3 font-bold">{ar ? 'الحالة' : 'Status'}</th>
                  <th className="px-4 py-3 font-bold">{ar ? 'التاريخ' : 'Date'}</th>
                  <th className="px-4 py-3 font-bold">{ar ? 'التفاصيل' : 'Details'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline/60">
                {transactions.map((tx) => (
                  <TransactionRow key={tx.id} tx={tx} locale={locale} />
                ))}
              </tbody>
            </table>
          )}
        </GlassCard>
        <p className="flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold">
          <Link to="/refunds" className="text-emerald-deep hover:underline">
            {publicPagesCopy[locale].billing.refunds}
          </Link>
          <Link to="/contact?topic=billing" className="text-emerald-deep hover:underline">
            {publicPagesCopy[locale].billing.problem}
          </Link>
        </p>
      </section>
    </div>
  );
}

interface BillingPlanActionCardProps {
  plan: RegionalPlanItem;
  isCurrent: boolean;
  isBusy: boolean;
  disabled: boolean;
  onPay: () => void;
}

function BillingPlanActionCard({
  plan,
  isCurrent,
  isBusy,
  disabled,
  onPay,
}: BillingPlanActionCardProps) {
  const { locale } = useLocale();
  const ar = locale === 'ar';
  const Card = plan.isHighlighted ? EmeraldHeroCard : GlassCard;
  const softText = plan.isHighlighted ? 'text-[#BEF9E3]/85' : 'text-ink-soft';
  const isMonthly =
    plan.audienceType === BillingAudienceType.Developer ||
    plan.audienceType === BillingAudienceType.Brokerage ||
    plan.planCode.startsWith('ADDON_SEAT_');

  const formattedActual = formatCurrency(plan.actualAmount, plan.currencyCode, locale, {
    startsAt: plan.startsAt,
  });
  const formattedOriginal =
    plan.displayOriginalAmount !== null
      ? formatCurrency(plan.displayOriginalAmount, plan.currencyCode, locale, {
          startsAt: plan.startsAt,
        })
      : null;

  return (
    <Card className="flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-bold">{ar ? plan.nameAr : plan.nameEn}</h3>
        <div className="flex items-center gap-1.5">
          {plan.marketingDiscountBadge && (
            <StatusPill tone="gold">{plan.marketingDiscountBadge}</StatusPill>
          )}
          {isCurrent && (
            <StatusPill tone="success">{ar ? 'الباقة الحالية' : 'Current'}</StatusPill>
          )}
        </div>
      </div>

      <p className={cn('mt-1.5 text-xs leading-relaxed', softText)}>
        {ar ? plan.descriptionAr : plan.descriptionEn}
      </p>

      <div className="mt-4 flex flex-wrap items-baseline gap-1.5 tabular-nums">
        <bdi className="text-3xl font-extrabold">{formattedActual}</bdi>
        {isMonthly && (
          <span className={cn('text-xs', softText)}>{ar ? '/ شهرياً' : '/ mo'}</span>
        )}
      </div>

      <p className={cn('mt-1 min-h-5 text-xs tabular-nums', softText)}>
        {formattedOriginal && (
          <s>
            <bdi>{formattedOriginal}</bdi>
          </s>
        )}
      </p>

      <ul className="mt-4 mb-6 flex flex-col gap-2 text-xs">
        {plan.features.map((f) => (
          <li key={f} className="flex items-start gap-2">
            <Check
              aria-hidden
              className={cn(
                'mt-0.5 size-3.5 shrink-0',
                plan.isHighlighted ? 'text-[#65FAC3]' : 'text-ink',
              )}
            />
            <span>{planFeatureText(f, locale)}</span>
          </li>
        ))}
      </ul>

      <div className="mt-auto">
        {plan.actualAmount === 0 ? (
          <GlassButton variant="glass" className="w-full" disabled>
            {ar ? 'مشمولة مجاناً' : 'Included Free'}
          </GlassButton>
        ) : (
          <GlassButton
            variant={plan.isHighlighted ? 'mint' : 'primary'}
            className="w-full"
            disabled={disabled}
            onClick={onPay}
          >
            <CreditCard aria-hidden className="size-4" />
            {isBusy
              ? ar
                ? 'جارٍ تحويلك إلى Paymob...'
                : 'Opening Paymob Checkout...'
              : ar
                ? 'ادفع عبر Paymob'
                : 'Pay via Paymob'}
          </GlassButton>
        )}
      </div>
    </Card>
  );
}

function TransactionRow({ tx, locale }: { tx: PaymentTransaction; locale: 'en' | 'ar' }) {
  const ar = locale === 'ar';
  const statusLabel =
    tx.status === PaymentTransactionStatus.Succeeded
      ? { tone: 'success' as const, text: ar ? 'مكتمل' : 'Succeeded' }
      : tx.status === PaymentTransactionStatus.Failed
        ? { tone: 'danger' as const, text: ar ? 'فشل' : 'Failed' }
        : tx.status === PaymentTransactionStatus.Refunded
          ? { tone: 'neutral' as const, text: ar ? 'مسترد' : 'Refunded' }
          : { tone: 'gold' as const, text: ar ? 'قيد التأكيد' : 'Pending' };

  return (
    <tr>
      <td className="px-4 py-3 font-semibold text-ink">{tx.planCode}</td>
      <td className="px-4 py-3 text-ink-soft">
        {tx.regionCode} · {tx.currencyCode}
      </td>
      <td className="px-4 py-3 font-semibold tabular-nums text-ink">
        {formatCurrency(tx.expectedAmountCents / 100, tx.currencyCode, locale)}
      </td>
      <td className="px-4 py-3">
        <StatusPill tone={statusLabel.tone}>{statusLabel.text}</StatusPill>
      </td>
      <td className="px-4 py-3 text-xs text-ink-soft tabular-nums">
        {formatDate(tx.createdAtUtc, locale)}
      </td>
      <td className="px-4 py-3">
        <Link
          to={`/billing/success?tx=${encodeURIComponent(tx.id)}`}
          className="inline-flex items-center gap-1 text-xs font-bold text-ink underline-offset-4 hover:underline"
        >
          {ar ? 'التحقق' : 'Inspect'}
          <ExternalLink aria-hidden className="size-3" />
        </Link>
      </td>
    </tr>
  );
}
