import { Tabs } from '@base-ui/react/tabs';
import {
  BillingAudienceType,
  errorMessage,
  formatBillingRegionLabel,
  formatCurrency,
  type RegionalPlanItem,
} from '@yallabroker/core';
import { planFeatureText } from '@yallabroker/core/copy';
import {
  buttonClass,
  cn,
  EmeraldHeroCard,
  GlassButton,
  GlassCard,
  Notice,
  Reveal,
  SegmentedTabs,
  StatusPill,
  useLocale,
} from '@yallabroker/ui';
import { Check, Crown, Globe, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router';
import type { LandingCopy } from './copy';
import { AUDIENCE_GRID_CLASS, PricingSkeletonGrid } from './PricingSkeletonGrid';
import { useRegionalPricing, type PricingTab } from './useRegionalPricing';

const TABS: PricingTab[] = ['developer', 'brokerage', 'addons'];

interface PricingProps {
  copy: LandingCopy['pricing'];
  audience: PricingTab;
  onAudience: (audience: PricingTab) => void;
}

export function Pricing({ copy, audience, onAudience }: PricingProps) {
  const { locale } = useLocale();
  const ar = locale === 'ar';
  const {
    plans,
    addOns,
    launchBoosts,
    resolvedRegion,
    currencyCode,
    isGeoLocked,
    isLoading,
    isError,
    error,
    refetch,
  } = useRegionalPricing(audience);

  const regionSummary =
    resolvedRegion && currencyCode
      ? formatBillingRegionLabel(resolvedRegion, currencyCode, locale)
      : undefined;

  const tabOptions = [
    { value: 'developer', label: copy.developer },
    { value: 'brokerage', label: copy.brokerage },
    { value: 'addons', label: ar ? 'الإضافات والإعلانات' : 'Add-Ons & Launch Boost' },
  ];

  return (
    <section id="pricing" className="scroll-mt-28">
      <Tabs.Root value={audience} onValueChange={(value) => onAudience(value as PricingTab)}>
        <div className="flex flex-col items-center gap-4 text-center">
          <h2 className="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
            {copy.title}
          </h2>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <StatusPill tone="gold">{copy.offer}</StatusPill>
            <StatusPill tone="success">
              <ShieldCheck aria-hidden className="size-3.5 shrink-0" />
              {ar ? '0% عمولة على المبيعات' : '0% Sales Commission'}
            </StatusPill>
            {regionSummary && (
              <StatusPill tone="neutral">
                <Globe aria-hidden className="size-3.5 shrink-0" />
                {regionSummary}
                {isGeoLocked ? (ar ? ' · مقفول بدولة الشركة' : ' · KYC Locked') : ''}
              </StatusPill>
            )}
          </div>
          <SegmentedTabs label={copy.audienceLabel} options={tabOptions} />
        </div>

        {TABS.map((option) => (
          <Tabs.Panel key={option} value={option} className="mt-10">
            {isLoading ? (
              <PricingSkeletonGrid audience={option} label={copy.loading} />
            ) : isError ? (
              <Notice
                tone="danger"
                action={
                  <GlassButton variant="glass" size="sm" onClick={() => void refetch()}>
                    {copy.retry}
                  </GlassButton>
                }
              >
                {errorMessage(error, locale)}
              </Notice>
            ) : plans.length === 0 ? (
              <GlassCard className="mx-auto flex max-w-lg flex-col items-center gap-4 py-10 text-center">
                <h3 className="text-lg font-bold text-ink">{copy.emptyTitle}</h3>
                <p className="text-sm text-ink-soft">{copy.emptyText}</p>
                <Link
                  to={`/apply?role=${option === 'brokerage' ? 'brokerage' : 'developer'}`}
                  className={buttonClass()}
                >
                  {copy.emptyCta}
                </Link>
              </GlassCard>
            ) : option === 'addons' ? (
              <div className="flex flex-col gap-10">
                <div>
                  <h3 className="mb-4 text-start text-lg font-bold text-ink">
                    {ar ? 'إضافات المقاعد والذكاء الاصطناعي' : 'Seat & AI Agent Add-Ons'}
                  </h3>
                  <Reveal className={AUDIENCE_GRID_CLASS.addons}>
                    {addOns.map((plan) => (
                      <PlanCard key={plan.planCode} plan={plan} copy={copy} />
                    ))}
                  </Reveal>
                </div>
                <div>
                  <h3 className="mb-4 text-start text-lg font-bold text-ink">
                    {ar ? 'إعلانات المطورين المدفوعة (Launch Boost)' : 'Developer Launch Boost Campaigns'}
                  </h3>
                  <Reveal className={AUDIENCE_GRID_CLASS.addons}>
                    {launchBoosts.map((plan) => (
                      <PlanCard key={plan.planCode} plan={plan} copy={copy} />
                    ))}
                  </Reveal>
                </div>
              </div>
            ) : (
              <Reveal className={AUDIENCE_GRID_CLASS[option]}>
                {plans.map((plan) => (
                  <PlanCard key={plan.planCode} plan={plan} copy={copy} />
                ))}
              </Reveal>
            )}
          </Tabs.Panel>
        ))}
      </Tabs.Root>
    </section>
  );
}

interface PlanCardProps {
  plan: RegionalPlanItem;
  copy: LandingCopy['pricing'];
}

function PlanCard({ plan, copy }: PlanCardProps) {
  const { locale } = useLocale();
  const ar = locale === 'ar';
  const name = ar ? plan.nameAr : plan.nameEn;
  const description = ar ? plan.descriptionAr : plan.descriptionEn;
  const isMonthly =
    plan.audienceType === BillingAudienceType.Developer ||
    plan.audienceType === BillingAudienceType.Brokerage ||
    plan.planCode.startsWith('ADDON_SEAT_');

  const Card = plan.isHighlighted ? EmeraldHeroCard : GlassCard;
  const softText = plan.isHighlighted ? 'text-[#BEF9E3]/85' : 'text-ink-soft';

  // Marketing Anchor Rule: actualAmount is ALREADY the final post-discount price!
  const formattedPrice = formatCurrency(plan.actualAmount, plan.currencyCode, locale, {
    startsAt: plan.startsAt,
  });
  const formattedOriginal =
    plan.displayOriginalAmount !== null
      ? formatCurrency(plan.displayOriginalAmount, plan.currencyCode, locale, {
          startsAt: plan.startsAt,
        })
      : null;

  const targetRole =
    plan.audienceType === BillingAudienceType.Brokerage || plan.planCode === 'ADDON_SEAT_BRK'
      ? 'brokerage'
      : 'developer';
  const ctaLabel =
    plan.actualAmount === 0
      ? ar
        ? 'ابدأ مجانًا'
        : 'Start Free'
      : ar
        ? `اختر ${name}`
        : `Choose ${name}`;

  return (
    <Card className="flex flex-col text-start">
      <div className="flex min-h-7 flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {plan.grantsPlatformVip && (
            <Crown
              aria-hidden
              className={cn('size-4 shrink-0', plan.isHighlighted ? 'text-[#65FAC3]' : 'text-ink')}
            />
          )}
          <h3 className="text-lg font-bold">{name}</h3>
        </div>
        <div className="flex items-center gap-1.5">
          {plan.marketingDiscountBadge && (
            <StatusPill tone="gold">{plan.marketingDiscountBadge}</StatusPill>
          )}
          {plan.grantsPlatformVip && (
            <StatusPill tone="success">{ar ? 'إطلاق مبكر 48 ساعة' : '48h Early Access'}</StatusPill>
          )}
        </div>
      </div>

      <p className={cn('mt-2 text-xs leading-relaxed', softText)}>{description}</p>

      <p className="mt-4 flex flex-wrap items-baseline gap-x-1.5 tabular-nums">
        <bdi className="text-3xl font-extrabold sm:text-4xl">{formattedPrice}</bdi>
        {isMonthly && <span className={cn('text-sm', softText)}>{copy.perMonth}</span>}
      </p>

      <p className={cn('mt-1 min-h-5 text-sm tabular-nums', softText)}>
        {formattedOriginal && (
          <>
            <span className="sr-only">{copy.was} </span>
            <s>
              <bdi>{formattedOriginal}</bdi>
            </s>
          </>
        )}
      </p>

      {plan.includedSeats !== null && (
        <p className={cn('mt-1 text-xs font-semibold tabular-nums', softText)}>
          {ar
            ? `يشمل حتى ${plan.includedSeats} مقعد موظف`
            : `Includes up to ${plan.includedSeats} seats`}
        </p>
      )}

      <ul className="mt-5 mb-8 flex flex-col gap-2.5 text-[14px]">
        {plan.features.map((feature) => (
          <li key={feature} className="flex items-start gap-2.5">
            <Check
              aria-hidden
              strokeWidth={2.5}
              className={cn(
                'mt-0.5 size-4 shrink-0',
                plan.isHighlighted ? 'text-[#65FAC3]' : 'text-ink',
              )}
            />
            <span>{planFeatureText(feature, locale)}</span>
          </li>
        ))}
      </ul>

      <Link
        to={`/apply?role=${targetRole}`}
        className={cn(
          buttonClass({ variant: plan.isHighlighted ? 'mint' : 'glass' }),
          'mt-auto w-full',
        )}
      >
        {ctaLabel}
      </Link>
    </Card>
  );
}
