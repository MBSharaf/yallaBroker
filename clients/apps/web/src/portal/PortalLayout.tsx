import { useQuery } from '@tanstack/react-query';
import { admin, CompanyStatus, CompanyType, homeAreaOf } from '@yallabroker/core';
import { Glide, useLocale } from '@yallabroker/ui';
import { Link, Navigate, Outlet, ScrollRestoration, useLocation, useMatches } from 'react-router';
import { ApplicationLayout } from '../application/ApplicationLayout';
import { brand } from '../brand';
import { WaitingChatPopup } from '../chat/WaitingChatPopup';
import { overviewQuery } from '../developer/queries';
import { useNotificationsRealtime } from '../notifications/queries';
import { useUser } from '../session/session';
import { AnnouncementBar } from './AnnouncementBar';
import { portalCopy, type PageId } from './copy';
import { MobileMenu } from './MobileMenu';
import { ADMIN_NAV, BROKERAGE_NAV, DEVELOPER_NAV, findPlace } from './navigation';
import { usePermissions } from './permissions';
import { SideMenu, type NavBadges } from './SideMenu';
import { TopBar } from './TopBar';

const SECURITY_PATH = '/account/security';

const HOME_PAGES: (PageId | undefined)[] = ['developerHome', 'brokerageHome', 'overview'];

export const pendingCountQuery = {
  queryKey: ['companies', 'pending-count'],
  queryFn: async () => {
    const pages = await Promise.all([CompanyStatus.Pending, CompanyStatus.UnderReview].map((status) => admin.companies({ status, pageSize: 1 })));
    return pages.reduce((sum, page) => sum + page.totalCount, 0);
  },
};

/** Chooses the frame for the signed-in user and keeps it mounted while pages change. */
export function AreaLayout() {
  const user = useUser();
  const { pathname } = useLocation();
  if (user.mustSetUpMfa && pathname !== SECURITY_PATH) return <Navigate to={SECURITY_PATH} replace />;
  return homeAreaOf(user) === 'application' ? <ApplicationLayout /> : <PortalLayout />;
}

function PortalLayout() {
  const { locale } = useLocale();
  const t = portalCopy[locale];
  const user = useUser();
  const { can } = usePermissions();
  const { pathname } = useLocation();
  const pageId = useMatches()
    .map((match) => (match.handle as { page?: PageId } | undefined)?.page)
    .findLast((page) => page !== undefined);

  const isAdmin = homeAreaOf(user) === 'admin';
  const isDeveloper = !isAdmin && user.companyType === CompanyType.Developer;
  const groups = (isAdmin ? ADMIN_NAV : isDeveloper ? DEVELOPER_NAV : BROKERAGE_NAV)
    .map((group) => ({ ...group, pages: group.pages.filter(({ permission }) => !permission || (!user.mustSetUpMfa && can(permission))) }))
    .filter((group) => group.pages.length > 0);
  const place = findPlace(groups, pathname);
  const area = isAdmin ? t.areas.admin : isDeveloper ? t.areas.developer : t.areas.brokerage;

  useNotificationsRealtime(import.meta.env.VITE_SAMPLE_DATA !== 'true');
  const pending = useQuery({ ...pendingCountQuery, enabled: isAdmin && !user.mustSetUpMfa && can('platform.companies.verify') }).data;
  const overview = useQuery({ ...overviewQuery, enabled: isDeveloper && can('projects.view') }).data;
  const badges: NavBadges = isAdmin
    ? { companies: pending }
    : { clients: overview?.pendingLeads, chats: overview?.waitingForHumanConversations };

  const title = HOME_PAGES.includes(pageId)
    ? t.greeting(user.fullName.split(' ')[0] ?? user.fullName, new Date().getHours())
    : place
      ? t.groups[place.group.id]
      : pageId
        ? t.pages[pageId]
        : area;
  const showPlan = !isAdmin && can('billing.manage');
  const menu = { groups, activeGroup: place?.group.id, badges, showPlan, showApp: !isAdmin };

  return (
    <div className="s-app">
      <title>{`${pageId ? t.pages[pageId] : area} · ${brand[locale].name}`}</title>
      <a href="#yb-content" className="s-pill s-main-pill sr-only z-50 focus:not-sr-only focus:fixed focus:start-4 focus:top-4">
        {t.skip}
      </a>
      <SideMenu {...menu} />
      <div className="s-main">
        <TopBar title={title} supportPath={isAdmin ? '/admin/support' : '/portal/support'} />
        {place && place.group.pages.length > 1 && (
          <nav aria-label={t.sectionLabel} className="s-tabs">
            <Glide />
            {place.group.pages.map((page) => (
              <Link key={page.id} to={page.path} aria-current={page.id === place.page.id ? 'page' : undefined}>
                {t.pages[page.id]}
              </Link>
            ))}
          </nav>
        )}
        {!isAdmin && <AnnouncementBar />}
        <main id="yb-content" tabIndex={-1} className="s-main outline-none">
          <Outlet context={user} />
        </main>
      </div>
      {isDeveloper && can('chat.view') && can('chat.takeover') && <WaitingChatPopup />}
      <MobileMenu {...menu} activePage={place?.page.id} />
      <ScrollRestoration />
    </div>
  );
}
