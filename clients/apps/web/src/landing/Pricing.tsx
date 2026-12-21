import { Tabs } from '@base-ui/react/tabs';
import {
  errorMessage,
  formatCurrency,
  formatRegionName,
  type CompanyRole,
  type PlanPriceItem,
} from '@yallabroker/core';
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
import { Check, Globe } from 'lucide-react';
import { Link } from 'react-router';
import type { LandingCopy } from './copy';
import { AUDIENCE_GRID_CLASS, PricingSkeletonGrid } from './PricingSkeletonGrid';
import { useRegionalPricing } from './useRegionalPricing';

const AUDIENCES: CompanyRole[] = ['developer', 'brokerage'];

interface PricingProps {
  copy: LandingCopy['pricing'];
  audience: CompanyRole;
  onAudience: (audience: CompanyRole) => void;
}

export function Pricing({ copy, audience, onAudience }: PricingProps) {
  const { locale } = useLocale();
  const {
    plans,
    resolvedCountryCode,
    currency,
    isFallbackToDefault,
    isLoading,
    isError,
    error,
    refetch,
  } = useRegionalPricing(audience);

  const regionSummary = resolvedCountryCode && currency
    ? isFallbackToDefault
      ? copy.fallbackPrices(currency)
      : copy.regionPrices(formatRegionName(resolvedCountryCode, locale), currency)
    : undefined;

  return (
    <section id="pricing" className="scroll-mt-28">
      <Tabs.Root value={audience} onValueChange={onAudience}>
        <div className="flex flex-col items-center gap-4 text-center">
          <h2 className="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">{copy.title}</h2>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <StatusPill tone="gold">{copy.offer}</StatusPill>
            {regionSummary && (
              <StatusPill tone="neutral">
                <Globe aria-hidden className="size-3.5 shrink-0" />
                {regionSummary}
              </StatusPill>
            )}
          </div>
          <SegmentedTabs
            label={copy.audienceLabel}
            options={AUDIENCES.map((option) => ({ value: option, label: copy[option] }))}
          />
        </div>

        {AUDIENCES.map((option) => (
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
                <Link to={`/apply?role=${option}`} className={buttonClass()}>
                  {copy.emptyCta}
                </Link>
              </GlassCard>
            ) : (
              <Reveal className={AUDIENCE_GRID_CLASS[option]}>
                {plans.map((plan) => (
                  <PlanCard key={plan.planCode} plan={plan} audience={option} copy={copy} />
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
  plan: PlanPriceItem;
  audience: CompanyRole;
  copy: LandingCopy['pricing'];
}

function PlanCard({ plan, audience, copy }: PlanCardProps) {
  const { locale } = useLocale();
  const planCopy = copy.plans[plan.planCode];
  const name = planCopy?.name ?? (locale === 'ar' ? plan.displayNameAr : plan.displayNameEn);
  const badge = planCopy?.badge;
  const features = planCopy?.features ?? [];
  const cta = planCopy?.cta ?? copy.emptyCta;

  const Card = plan.isHighlighted ? EmeraldHeroCard : GlassCard;
  const softText = plan.isHighlighted ? 'text-[#BEF9E3]/85' : 'text-ink-soft';
  const formattedPrice = formatCurrency(plan.amount, plan.currency, locale, { startsAt: plan.startsAt });
  const formattedRegular =
    plan.regularAmount !== null
      ? formatCurrency(plan.regularAmount, plan.currency, locale, { startsAt: plan.startsAt })
      : null;

  return (
    <Card className="flex flex-col">
      <div className="flex min-h-7 items-center justify-between gap-2">
        <h3 className="text-lg font-bold">{name}</h3>
        {badge && <StatusPill tone="gold">{badge}</StatusPill>}
      </div>
      <p className="mt-4 flex flex-wrap items-baseline gap-x-1.5 tabular-nums">
        <bdi className="text-3xl font-extrabold sm:text-4xl">{formattedPrice}</bdi>
        <span className={cn('text-sm', softText)}>{copy.perMonth}</span>
      </p>
      <p className={cn('mt-1 min-h-5 text-sm tabular-nums', softText)}>
        {formattedRegular && (
          <>
            <span className="sr-only">{copy.was} </span>
            <s>
              <bdi>{formattedRegular}</bdi>
            </s>
          </>
        )}
      </p>
      <ul className="mt-6 mb-8 flex flex-col gap-3 text-[15px]">
        {features.map((feature) => (
          <li key={feature} className="flex items-start gap-2.5">
            <Check
              aria-hidden
              strokeWidth={2.5}
              className={cn(
                'mt-1 size-4 shrink-0',
                plan.isHighlighted ? 'text-[#65FAC3]' : 'text-ink',
              )}
            />
            {feature}
          </li>
        ))}
      </ul>
      <Link
        to={`/apply?role=${audience}`}
        className={cn(
          buttonClass({ variant: plan.isHighlighted ? 'mint' : 'glass' }),
          'mt-auto w-full',
        )}
      >
        {cta}
      </Link>
    </Card>
  );
}
