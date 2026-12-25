import { useQuery } from '@tanstack/react-query';
import { billingApi, CompanyType } from '@yallabroker/core';
import { describeMyPlan, myPlanCopy } from '@yallabroker/core/copy';
import { buttonClass, Lines, Notice, StatusPill, useLocale } from '@yallabroker/ui';
import { Link } from 'react-router';
import { usePermissions } from '../portal/permissions';
import { planCatalogQuery, subscriptionQuery } from '../portal/SideMenu';
import { useUser } from '../session/session';
import { useNow } from '../session/useNow';

export const usageQuery = { queryKey: ['billing', 'usage'] as const, queryFn: billingApi.getUsage };

/** The company's plan, price, renewal day and what it used, on the home page. Only for people who may pay. */
export function MyPlanCard() {
  const { can } = usePermissions();
  return can('billing.manage') ? <PlanSummary /> : null;
}

function PlanSummary() {
  const { locale } = useLocale();
  const isDeveloper = useUser().companyType === CompanyType.Developer;
  const now = useNow();
  const usage = useQuery(usageQuery).data;
  const subscription = useQuery(subscriptionQuery).data;
  const catalog = useQuery(planCatalogQuery).data;
  if (!usage || subscription === undefined) return null;

  const plan = describeMyPlan({ usage, subscription, isDeveloper, now }, locale);
  const known = [...(catalog?.developerPlans ?? []), ...(catalog?.brokeragePlans ?? [])].find(({ planCode }) => planCode === usage.planCode);
  return (
    <section className="s-card" aria-labelledby="my-plan">
      <div className="grid items-start gap-x-10 gap-y-5 md:grid-cols-2">
        <div className="flex h-full flex-col items-start gap-2">
          <h2 id="my-plan" className="s-sub">{myPlanCopy[locale].title}</h2>
          <p className="s-chips items-center">
            <strong className="s-big">{(locale === 'ar' ? known?.nameAr : known?.nameEn) ?? usage.planCode}</strong>
            <StatusPill tone={plan.tone}>{plan.state}</StatusPill>
          </p>
          {plan.facts.map((fact) => <p key={fact} className="s-sub">{fact}</p>)}
          <Link to="/portal/billing" className={`${buttonClass({ variant: plan.mustPay ? 'primary' : 'glass', size: 'sm' })} mt-auto`}>{plan.action}</Link>
        </div>
        <Lines items={plan.lines} />
      </div>
      {plan.warning && <div className="mt-4"><Notice tone={plan.warning.tone}>{plan.warning.text}</Notice></div>}
    </section>
  );
}
