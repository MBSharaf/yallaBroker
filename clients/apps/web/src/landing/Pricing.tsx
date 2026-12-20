import { Tabs } from '@base-ui/react/tabs';
import { buttonClass, EmeraldHeroCard, GlassCard, Reveal, SegmentedTabs, StatusPill } from '@yallabroker/ui';
import { clsx } from 'clsx';
import { Check } from 'lucide-react';
import { Link } from 'react-router';
import type { CompanyRole } from '@yallabroker/core';
import type { LandingCopy } from './copy';
import { formatAmount, PLANS, type Plan } from './plans';

const AUDIENCES: CompanyRole[] = ['developer', 'brokerage'];

interface PricingProps {
  copy: LandingCopy['pricing'];
  audience: CompanyRole;
  onAudience: (audience: CompanyRole) => void;
}

export function Pricing({ copy, audience, onAudience }: PricingProps) {
  return (
    <section id="pricing" className="scroll-mt-28">
      <Tabs.Root value={audience} onValueChange={onAudience}>
        <div className="flex flex-col items-center gap-4 text-center">
          <h2 className="text-3xl font-extrabold text-emerald-deep">{copy.title}</h2>
          <StatusPill tone="gold">{copy.offer}</StatusPill>
          <SegmentedTabs
            label={copy.audienceLabel}
            options={AUDIENCES.map((option) => ({ value: option, label: copy[option] }))}
          />
        </div>

        {AUDIENCES.map((option) => (
          <Tabs.Panel key={option} value={option} className="mt-10">
            <Reveal
              className={clsx(
                'grid gap-6 md:grid-cols-2',
                option === 'developer' ? 'lg:grid-cols-3' : 'lg:grid-cols-4',
              )}
            >
              {PLANS[option].map((plan) => (
                <PlanCard key={plan.id} plan={plan} audience={option} copy={copy} />
              ))}
            </Reveal>
          </Tabs.Panel>
        ))}
      </Tabs.Root>
    </section>
  );
}

interface PlanCardProps {
  plan: Plan;
  audience: CompanyRole;
  copy: LandingCopy['pricing'];
}

function PlanCard({ plan, audience, copy }: PlanCardProps) {
  const { name, badge, features, cta } = copy.plans[plan.id];
  const Card = plan.highlighted ? EmeraldHeroCard : GlassCard;
  const softText = plan.highlighted ? 'text-mint-tint' : 'text-ink-soft';

  return (
    <Card className="flex flex-col">
      <div className="flex min-h-7 items-center justify-between gap-2">
        <h3 className="text-lg font-bold">{name}</h3>
        {badge && <StatusPill tone="gold">{badge}</StatusPill>}
      </div>
      <p className="mt-4 flex flex-wrap items-baseline gap-x-1.5 tabular-nums">
        <span className="text-lg font-bold">{copy.currency}</span>
        <bdi dir="ltr" className="text-4xl font-extrabold">
          {formatAmount(plan.price, plan.startsAt)}
        </bdi>
        <span className={clsx('text-sm', softText)}>{copy.perMonth}</span>
      </p>
      <p className={clsx('mt-1 min-h-5 text-sm tabular-nums', softText)}>
        {plan.regularPrice && (
          <>
            <span className="sr-only">{copy.was} </span>
            <s>
              {copy.currency} <bdi dir="ltr">{formatAmount(plan.regularPrice, plan.startsAt)}</bdi>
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
              className={clsx(
                'mt-1 size-4 shrink-0',
                plan.highlighted ? 'text-mint-tint' : 'text-emerald-deep',
              )}
            />
            {feature}
          </li>
        ))}
      </ul>
      <Link
        to={`/apply?role=${audience}`}
        className={clsx(buttonClass({ variant: 'glass' }), 'mt-auto w-full bg-white')}
      >
        {cta}
      </Link>
    </Card>
  );
}
