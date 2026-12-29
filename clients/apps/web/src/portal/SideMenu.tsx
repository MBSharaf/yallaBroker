import { useQuery } from '@tanstack/react-query';
import { billingApi, SubscriptionStatus } from '@yallabroker/core';
import { BrandMark, Glide, RollingNumber, useLocale } from '@yallabroker/ui';
import { Smartphone } from '@yallabroker/ui/icons';
import { Link, useLocation } from 'react-router';
import { brand } from '../brand';
import { useUser } from '../session/session';
import { portalCopy, type GroupId } from './copy';
import type { NavGroup } from './navigation';
import { useNow } from '../session/useNow';

export type NavBadges = Partial<Record<GroupId, number>>;

const DAY = 86_400_000;

export const subscriptionQuery = {
  queryKey: ['billing', 'subscription'] as const,
  queryFn: () => billingApi.getSubscription(),
  staleTime: 60_000,
};
export const planCatalogQuery = {
  queryKey: ['billing', 'pricing', 'workspace'] as const,
  queryFn: () => billingApi.getPricing(),
  staleTime: 300_000,
};

export function MenuBrand() {
  const { locale } = useLocale();
  const user = useUser();
  return (
    <span className="flex min-w-0 items-center gap-2.5 px-2 pb-4">
      <BrandMark />
      <span className="min-w-0 leading-snug">
        <span className="block text-[1.05rem] font-semibold">{brand[locale].name}</span>
        <bdi className="block truncate text-xs text-ink-soft">{user.companyName ?? portalCopy[locale].areas.admin}</bdi>
      </span>
    </span>
  );
}

interface MenuLinksProps {
  groups: NavGroup[];
  activeGroup?: GroupId;
  badges: NavBadges;
}

export function MenuLinks({ groups, activeGroup, badges }: MenuLinksProps) {
  const { locale } = useLocale();
  const t = portalCopy[locale];
  return groups.map(({ id, icon: Icon, pages }) => {
    const badge = badges[id];
    return (
      <Link key={id} to={pages[0]?.path ?? '/portal'} className="s-nav" aria-current={id === activeGroup ? 'page' : undefined}>
        <Icon aria-hidden className="size-5 shrink-0" />
        {t.groups[id]}
        {badge ? <b key={badge} className="tabular-nums">{badge}</b> : null}
      </Link>
    );
  });
}

/** The time left on the company's plan. It leads to the billing page. */
export function PlanCard() {
  const { locale } = useLocale();
  const t = portalCopy[locale].plan;
  const { data: subscription, isSuccess } = useQuery(subscriptionQuery);
  const { data: catalog } = useQuery(planCatalogQuery);
  const now = useNow();
  if (!isSuccess) return null;

  const active = subscription?.status === SubscriptionStatus.Active ? subscription : null;
  const plan = [...(catalog?.developerPlans ?? []), ...(catalog?.brokeragePlans ?? [])].find((item) => item.planCode === active?.planCode);
  const end = active ? Date.parse(active.currentPeriodEndUtc) : 0;
  const start = active ? Date.parse(active.currentPeriodStartUtc) : 0;
  const days = Math.max(0, Math.ceil((end - now) / DAY));
  const used = end > start ? Math.min(100, Math.max(0, ((now - start) / (end - start)) * 100)) : 0;

  return (
    <Link to="/portal/billing" className="s-plan">
      <strong><RollingNumber>{active ? t.daysLeft(days) : t.none}</RollingNumber></strong>
      {active ? t.renewal((locale === 'ar' ? plan?.nameAr : plan?.nameEn) ?? active.planCode) : t.noneText}
      {active && (
        <span className="s-meter mt-2">
          <i style={{ width: `${used}%` }} />
        </span>
      )}
    </Link>
  );
}

export function AppLink({ onClick }: { onClick?: () => void }) {
  const { locale } = useLocale();
  const { pathname } = useLocation();
  return (
    <Link to="/account/app" className="s-nav" aria-current={pathname === '/account/app' ? 'page' : undefined} onClick={onClick}>
      <Smartphone aria-hidden className="size-5 shrink-0" />
      {portalCopy[locale].pages.getApp}
    </Link>
  );
}

interface SideMenuProps extends MenuLinksProps {
  showPlan: boolean;
  showApp: boolean;
}

export function SideMenu({ showPlan, showApp, ...links }: SideMenuProps) {
  const { locale } = useLocale();
  return (
    <nav className="s-side" aria-label={portalCopy[locale].navLabel}>
      <Glide />
      <MenuBrand />
      <MenuLinks {...links} groups={links.groups.filter((group) => !group.hidden)} />
      {showApp && <AppLink />}
      {showPlan && <PlanCard />}
    </nav>
  );
}
