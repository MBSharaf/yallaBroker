import type { RegionalPlanItem } from '@yallabroker/core';
import { useLocale } from '@yallabroker/ui';
import { Questions } from '../public/parts';
import { questions } from '../public/questions';
import { PageHead, SiteFrame } from '../public/SiteFrame';
import { pricesCopy } from './pricesCopy';
import { PricingView } from './Pricing';
import { CallBanner } from './sections';
import { useSitePrices } from './useSitePrices';

const amount = new Intl.NumberFormat('en-US');

export function PricesPage() {
  const { locale } = useLocale();
  const t = pricesCopy[locale];
  const prices = useSitePrices();
  const { addOns = [], launchBoosts = [] } = prices.catalog ?? {};
  const { prices: aboutPrices, general } = questions[locale];

  return (
    <SiteFrame title={t.title}>
      <PageHead title={t.title} tone="lime" lead={t.lead} view="roof" />
      <section className="pub-wrap pb-10">
        <h2 className="sr-only">{t.plansTitle}</h2>
        <PricingView prices={prices} />
      </section>
      {addOns.length + launchBoosts.length > 0 && (
        <section className="pub-wrap pub-section pt-[30px]">
          <div className="pub-row is-2 mt-0">
            <ExtrasTable title={t.extrasTitle} items={addOns} />
            <ExtrasTable title={t.adsTitle} items={launchBoosts} />
          </div>
        </section>
      )}
      <section className="pub-wrap pub-section pt-2.5">
        <h2 className="pub-h2 is-small pub-center mb-7">{t.questions}</h2>
        <div className="mx-auto max-w-[860px]">
          <Questions items={[...aboutPrices, ...general.slice(0, 1)]} openFirst />
        </div>
      </section>
      <CallBanner />
    </SiteFrame>
  );
}

function ExtrasTable({ title, items }: { title: string; items: RegionalPlanItem[] }) {
  const { locale } = useLocale();
  const { extras, currencies } = pricesCopy[locale];
  if (items.length === 0) return null;
  return (
    <div className="pub-box">
      <h3>{title}</h3>
      <table className="pub-table pub-num" aria-label={title}>
        <tbody>
          {items.map((item) => {
            const text = extras[item.planCode];
            return (
              <tr key={item.planCode}>
                <th scope="row">{text?.name ?? (locale === 'ar' ? item.nameAr : item.nameEn)}</th>
                <td>
                  {amount.format(item.actualAmount)} {currencies[item.currencyCode] ?? item.currencyCode}
                  {text && <small>{text.note}</small>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
