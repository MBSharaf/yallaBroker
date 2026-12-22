import { useQuery } from '@tanstack/react-query';
import { developerAds, formatCurrency, ProjectStatus, VisibilityMode } from '@yallabroker/core';
import { planFeatureText } from '@yallabroker/core/copy';
import { buttonClass, cn, EmptyState, GlassButton, Lines, Notice, useLocale } from '@yallabroker/ui';
import { Check, Megaphone } from '@yallabroker/ui/icons';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useCheckout } from '../billing/useCheckout';
import { projectsQuery } from '../developer/queries';
import { planCatalogQuery } from '../portal/SideMenu';
import { QueryView } from '../session/QueryView';
import { PropertyPhoto } from '../spatial/PropertyPhoto';
import { adsCopy } from './copy';

export function NewAdPage() {
  const { locale } = useLocale();
  const t = adsCopy[locale];
  const [params, setParams] = useSearchParams();
  const catalog = useQuery(planCatalogQuery);
  const projects = useQuery(projectsQuery);
  const reach = useQuery({ queryKey: ['developer', 'reach'], queryFn: developerAds.reach }).data;
  const checkout = useCheckout();
  const [chosenPlan, setChosenPlan] = useState('');

  const open = (projects.data ?? []).filter(
    ({ status, visibilityMode }) =>
      status === ProjectStatus.Published && (visibilityMode === VisibilityMode.Public || visibilityMode === VisibilityMode.SummaryOnly),
  );
  const project = open.find((item) => item.id === params.get('project')) ?? open[0];

  if (projects.isSuccess && open.length === 0) {
    return (
      <EmptyState title={t.noProject} icon={<Megaphone className="size-7" />}>
        <Link to="/portal/projects" className={buttonClass()}>{t.pick}</Link>
      </EmptyState>
    );
  }
  return (
    <QueryView query={catalog}>
      {({ launchBoosts }) => {
        const boost = launchBoosts.find((item) => item.planCode === chosenPlan) ?? launchBoosts.find((item) => item.isHighlighted) ?? launchBoosts[1] ?? launchBoosts[0];
        const name = (item: typeof boost) => (locale === 'ar' ? item?.nameAr : item?.nameEn);
        return (
          <div className="s-row">
            {checkout.error && <Notice tone="danger">{checkout.error}</Notice>}
            <div role="group" aria-label={t.plan} className="s-row s-g3">
              {launchBoosts.map((item) => (
                <button
                  key={item.planCode}
                  type="button"
                  aria-pressed={item === boost}
                  onClick={() => setChosenPlan(item.planCode)}
                  className={cn('s-card s-lift cursor-pointer text-start', item === boost && 'outline-2 outline-[#1fa97b]')}
                >
                  <span className="s-h2 block">{name(item)}</span>
                  <span className="s-big my-2 block">{formatCurrency(item.actualAmount, item.currencyCode, locale)}</span>
                  <span className="grid gap-1.5 text-sm">
                    {item.features.map((feature) => (
                      <span key={feature} className="flex gap-2">
                        <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-(--s-available)" />
                        {planFeatureText(feature, locale)}
                      </span>
                    ))}
                  </span>
                </button>
              ))}
            </div>
            <div className="s-row s-g53">
              <section className="s-card">
                <h2 className="s-h2 mb-3">{t.what}</h2>
                <div className="s-picks">
                  {open.map((item) => (
                    <button key={item.id} type="button" aria-pressed={item.id === project?.id} onClick={() => setParams({ project: item.id }, { replace: true })}>
                      <span className="mb-1.5 block h-20 overflow-hidden rounded-xl"><PropertyPhoto src={item.coverImageUrl} alt="" className="size-full" /></span>
                      <b className="text-sm"><bdi>{item.name}</bdi></b>
                    </button>
                  ))}
                </div>
                <p className="s-note mt-4">{t.oneADay}</p>
              </section>
              <section className="s-card s-deep flex flex-col gap-3">
                {reach && (
                  <div>
                    <p className="s-big">{reach.reachableBrokers.toLocaleString('en-US')}</p>
                    <p className="font-medium">{t.reachable}</p>
                    <p className="s-sub">{t.reachableText}</p>
                  </div>
                )}
                {boost && project && (
                  <>
                    <Lines
                      items={[
                        { label: t.plan, value: name(boost) },
                        { label: t.chosen, value: <bdi>{project.name}</bdi> },
                        { label: t.pay, value: formatCurrency(boost.actualAmount, boost.currencyCode, locale) },
                      ]}
                    />
                    <GlassButton className="self-start" disabled={checkout.busy} onClick={() => checkout.pay({ planCode: boost.planCode, quantity: 1, targetProjectId: project.id })}>
                      {checkout.busy ? t.opening : t.next}
                    </GlassButton>
                  </>
                )}
              </section>
            </div>
          </div>
        );
      }}
    </QueryView>
  );
}
