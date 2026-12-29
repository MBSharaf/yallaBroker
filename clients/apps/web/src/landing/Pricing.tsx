import { errorMessage, type BillingRegionalCatalog, type BillingRegionCode, type RegionalPlanItem } from '@yallabroker/core';
import { planFeatureText } from '@yallabroker/core/copy';
import { cn, Glide, RollingNumber, useLocale } from '@yallabroker/ui';
import { PAGES } from '../public/pages';
import { ButtonLink, buttonLook, Checks } from '../public/parts';
import { pricesCopy, type PricesCopy } from './pricesCopy';
import { useSitePrices, type SitePrices } from './useSitePrices';

const REGIONS: BillingRegionCode[] = ['EG', 'SA', 'AE', 'INTL'];
/** The one plan of each row that stands out. */
const BEST_PLANS = new Set(['DEV_GROWTH', 'BRK_BUSINESS']);

const amount = new Intl.NumberFormat('en-US');
const discountOf = (plan: RegionalPlanItem) => plan.marketingDiscountBadge?.replace(/^-/, '');

/** The offer, the two switches and the plan cards. */
export function Pricing() {
  return <PricingView prices={useSitePrices()} />;
}

export function PricingView({ prices }: { prices: SitePrices }) {
  const { locale } = useLocale();
  const t = pricesCopy[locale];
  const { query, catalog, audience, region, refused, choose } = prices;

  if (!catalog) return <PricesPending query={query} audience={audience} copy={t} />;

  const plans = audience === 'developer' ? catalog.developerPlans : catalog.brokeragePlans;
  return (
    <>
      <Offer catalog={catalog} copy={t.offer} />
      {audience === 'developer' && <p className="pub-note mt-4 text-center font-semibold">{t.trial}</p>}
      <div className="pub-switches">
        <div role="group" aria-label={t.audience} className="pub-switch">
          <Glide />
          {(['developer', 'brokerage'] as const).map((option) => (
            <button key={option} type="button" aria-pressed={option === audience} onClick={() => choose({ audience: option })}>
              {t[option]}
            </button>
          ))}
        </div>
        <div role="group" aria-label={t.country} className="pub-switch is-country">
          <Glide />
          {REGIONS.map((option) => (
            <button key={option} type="button" aria-pressed={option === region} onClick={() => choose({ region: option })}>
              {t.regions[option]}
            </button>
          ))}
        </div>
      </div>
      {refused && region && (
        <p role="status" className="pub-note mt-4">
          {t.regionFixed(t.regions[region])}
        </p>
      )}
      {plans.length === 0 ? (
        <div className="pub-box mt-6 text-center">
          <p>{t.empty}</p>
          <div className="pub-actions justify-center">
            <ButtonLink to={PAGES.call.path}>{t.call}</ButtonLink>
          </div>
        </div>
      ) : (
        <div className={cn('pub-plans', plans.length === 4 && 'is-4')} aria-busy={query.isPlaceholderData}>
          {plans.map((plan) => (
            <PlanCard key={plan.planCode} plan={plan} isDeveloper={audience === 'developer'} copy={t} />
          ))}
        </div>
      )}
    </>
  );
}

function PricesPending({ query, audience, copy }: Pick<SitePrices, 'query' | 'audience'> & { copy: PricesCopy }) {
  const { locale } = useLocale();
  if (query.isError) {
    return (
      <div role="alert" className="pub-note is-bad mt-9 flex flex-wrap items-center justify-between gap-4">
        {errorMessage(query.error, locale)}
        <button type="button" className={buttonLook('dark', true)} onClick={() => void query.refetch()}>
          {copy.retry}
        </button>
      </div>
    );
  }
  const cards = audience === 'developer' ? ['a', 'b', 'c'] : ['a', 'b', 'c', 'd'];
  return (
    <div role="status" className={cn('pub-plans', cards.length === 4 && 'is-4')}>
      <span className="sr-only">{copy.loading}</span>
      {cards.map((card) => (
        <div key={card} className="pub-plan is-waiting" />
      ))}
    </div>
  );
}

/** Shown only while the price list really has a discount in it. */
function Offer({ catalog, copy }: { catalog: BillingRegionalCatalog; copy: PricesCopy['offer'] }) {
  const size = [...catalog.developerPlans, ...catalog.brokeragePlans].map(discountOf).find(Boolean);
  if (!size) return null;
  return (
    <div className="pub-offer">
      <div className="pub-offer-size pub-num">
        <span className="pub-ltr">{size}</span>
        <small>{copy.off}</small>
      </div>
      <div>
        <b>{copy.title}</b>
        <p>{copy.text}</p>
      </div>
      <span className="pub-tag">{copy.period}</span>
    </div>
  );
}

function PlanCard({ plan, isDeveloper, copy: t }: { plan: RegionalPlanItem; isDeveloper: boolean; copy: PricesCopy }) {
  const { locale } = useLocale();
  const ar = locale === 'ar';
  const name = ar ? plan.nameAr : plan.nameEn;
  const text = t.plans[plan.planCode];
  const isBest = BEST_PLANS.has(plan.planCode);
  const isFree = plan.actualAmount === 0;
  const currency = t.currencies[plan.currencyCode] ?? plan.currencyCode;
  const regular = plan.displayOriginalAmount;
  const discount = discountOf(plan);
  const limits = [
    { value: text?.projects, unit: t.units.projects },
    { value: plan.includedSeats === null ? t.noLimit : String(plan.includedSeats), unit: t.units.staff },
    { value: text?.messages, unit: t.units.messages },
  ].filter(({ value }) => value !== undefined);

  return (
    <article className={cn('pub-plan yb-spot', isBest && 'is-best')}>
      {isBest && <span className="pub-plan-best">{t.best}</span>}
      <div className="pub-plan-head">
        <h3>{name}</h3>
        {(isFree || discount) && (
          <span className={cn('pub-plan-off', isFree && 'is-free')}>{isFree ? t.free : discount && t.discount(discount)}</span>
        )}
      </div>
      <p className="pub-plan-who">{text?.who ?? (ar ? plan.descriptionAr : plan.descriptionEn)}</p>
      <div className="pub-plan-price pub-num">
        {plan.startsAt && <span className="pub-plan-from">{t.from}</span>}
        {regular !== null && (
          <>
            <span className="sr-only">{t.was} </span>
            <s>{amount.format(regular)}</s>
          </>
        )}
        <b><RollingNumber>{amount.format(plan.actualAmount)}</RollingNumber></b>
        <small>
          {currency} {t.perMonth}
        </small>
        {(isFree || regular !== null) && (
          <span className="pub-plan-save">
            {regular === null ? t.noCard : t.save(`${amount.format(regular - plan.actualAmount)} ${currency}`)}
          </span>
        )}
      </div>
      <ButtonLink to={isDeveloper ? PAGES.call.path : '/apply?role=brokerage'} look={isBest ? 'main' : 'plain'}>
        {isFree ? t.start : t.choose(name)}
      </ButtonLink>
      <ul className="pub-plan-limits pub-num">
        {limits.map(({ value, unit }) => (
          <li key={unit}>
            <b>{value}</b>
            <small>{unit}</small>
          </li>
        ))}
      </ul>
      <Checks items={[...(text?.features ?? plan.features.map((feature) => planFeatureText(feature, locale))), t.noCommission]} />
    </article>
  );
}
