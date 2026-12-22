import { useQuery } from '@tanstack/react-query';
import { admin, CompanyStatus, CompanyType, homeAreaOf, initialsOf } from '@yallabroker/core';
import {
  BrandMark,
  cn,
  LocaleToggle,
  ThemeToggle,
  useLocale,
  VoiceCommandPill,
  type NavItem,
} from '@yallabroker/ui';
import {
  BarChart3,
  Bell,
  BookOpen,
  Bookmark,
  Bot,
  Briefcase,
  Building2,
  ChevronDown,
  ChevronLeft,
  Coins,
  Compass,
  CreditCard,
  Crown,
  FolderKanban,
  Globe,
  Handshake,
  Headset,
  House,
  KeyRound,
  LayoutGrid,
  ListChecks,
  LogOut,
  Megaphone,
  MessageSquare,
  Percent,
  Rocket,
  Server,
  Settings,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
  UserPlus,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Outlet, useLocation, useMatches, useNavigate } from 'react-router';
import { ApplicationLayout } from '../application/ApplicationLayout';
import { brand } from '../brand';
import { unreadCountQuery, useNotificationsRealtime } from '../notifications/queries';
import { useSignOut, useUser } from '../session/session';
import { SpatialAppLauncher } from '../spatial/SpatialAppLauncher';
import { SpatialCommandModal } from '../spatial/SpatialCommandModal';
import { portalCopy, type PageId } from './copy';
import { usePermissions } from './permissions';

interface NavEntry {
  id: PageId;
  path: string;
  icon: LucideIcon;
  permission?: string;
}

const NOTIFICATIONS: NavEntry = { id: 'notifications', path: '/notifications', icon: Bell };
const SECURITY: NavEntry = { id: 'security', path: '/account/security', icon: ShieldCheck };
const ADMIN_NAV: NavEntry[] = [
  { id: 'overview', path: '/admin', icon: House, permission: 'platform.companies.view' },
  { id: 'verification', path: '/admin/verification', icon: ListChecks, permission: 'platform.companies.verify' },
  { id: 'companies', path: '/admin/companies', icon: Building2, permission: 'platform.companies.view' },
  { id: 'adminCampaigns', path: '/admin/campaigns', icon: Rocket, permission: 'platform.campaigns.view' },
  { id: 'adminCommunities', path: '/admin/communities', icon: Globe, permission: 'platform.communities.view' },
  { id: 'adminModeration', path: '/admin/moderation', icon: ShieldAlert, permission: 'platform.posts.view' },
  { id: 'adminStaff', path: '/admin/staff', icon: Users, permission: 'platform.users.view' },
  { id: 'adminSystem', path: '/admin/system', icon: Server, permission: 'platform.audit.view' },
  { id: 'settings', path: '/admin/settings', icon: Settings, permission: 'platform.verification_docs.manage' },
  NOTIFICATIONS,
  SECURITY,
];
const DEVELOPER_NAV: NavEntry[] = [
  { id: 'developerHome', path: '/portal/overview', icon: House, permission: 'projects.view' },
  { id: 'projects', path: '/portal/projects', icon: FolderKanban, permission: 'projects.view' },
  { id: 'posts', path: '/portal/posts', icon: Megaphone, permission: 'posts.view' },
  { id: 'offers', path: '/portal/offers', icon: Percent, permission: 'units.view' },
  { id: 'partners', path: '/portal/partners', icon: Crown, permission: 'visibility.vip_partners.manage' },
  { id: 'crmLeads', path: '/portal/crm/leads', icon: UserPlus, permission: 'leads.view' },
  { id: 'crmDeals', path: '/portal/crm/deals', icon: Handshake, permission: 'deals.view' },
  { id: 'commissions', path: '/portal/commissions', icon: Coins, permission: 'commissions.view' },
  { id: 'knowledge', path: '/portal/knowledge', icon: BookOpen, permission: 'knowledge.view' },
  { id: 'reports', path: '/portal/reports', icon: BarChart3, permission: 'reports.view' },
  { id: 'chatDashboard', path: '/portal/chat/dashboard', icon: Headset, permission: 'chat.view' },
  { id: 'chatInbox', path: '/portal/chat', icon: MessageSquare, permission: 'chat.view' },
  { id: 'chatAgentSettings', path: '/portal/chat/agent-settings', icon: Bot, permission: 'chat.agent_settings.manage' },
  { id: 'profile', path: '/portal/profile', icon: Building2, permission: 'company.profile.view' },
  { id: 'team', path: '/portal/team', icon: Users, permission: 'team.view' },
  { id: 'roles', path: '/portal/roles', icon: KeyRound, permission: 'roles.view' },
  { id: 'billing', path: '/portal/billing', icon: CreditCard, permission: 'billing.manage' },
  NOTIFICATIONS,
  SECURITY,
];
const BROKERAGE_NAV: NavEntry[] = [
  { id: 'brokerageHome', path: '/portal/brokerage', icon: House, permission: 'marketplace.view' },
  { id: 'brokerWorkspace', path: '/portal/workspace', icon: Briefcase, permission: 'marketplace.view' },
  { id: 'pipeline', path: '/portal/pipeline', icon: TrendingUp, permission: 'pipeline.leads.view' },
  { id: 'commissions', path: '/portal/commissions', icon: Coins, permission: 'pipeline.commissions.view' },
  { id: 'knowledge', path: '/portal/knowledge', icon: BookOpen, permission: 'marketplace.view' },
  { id: 'reports', path: '/portal/reports', icon: BarChart3, permission: 'reports.view' },
  { id: 'marketplace', path: '/portal/marketplace', icon: Compass, permission: 'marketplace.view' },
  { id: 'communities', path: '/portal/communities', icon: Globe, permission: 'marketplace.view' },
  { id: 'saved', path: '/portal/saved', icon: Bookmark, permission: 'marketplace.saved.manage' },
  { id: 'chatInbox', path: '/portal/chat', icon: MessageSquare, permission: 'broker_chat.view' },
  NOTIFICATIONS,
  { id: 'brokerageProfile', path: '/portal/brokerage/profile', icon: Building2, permission: 'company.profile.view' },
  { id: 'team', path: '/portal/team', icon: Users, permission: 'team.view' },
  { id: 'roles', path: '/portal/roles', icon: KeyRound, permission: 'roles.view' },
  { id: 'billing', path: '/portal/billing', icon: CreditCard, permission: 'billing.manage' },
  SECURITY,
];

export const pendingCountQuery = {
  queryKey: ['companies', 'pending-count'],
  queryFn: () => admin.companies({ status: CompanyStatus.Pending, pageSize: 1 }),
};

/** Chooses the frame for the signed-in user and keeps it mounted while pages change. */
export function AreaLayout() {
  return homeAreaOf(useUser()) === 'application' ? <ApplicationLayout /> : <PortalLayout />;
}

function PortalLayout() {
  const { locale } = useLocale();
  const ar = locale === 'ar';
  const t = portalCopy[locale];
  const user = useUser();
  const { can } = usePermissions();
  const navigate = useNavigate();
  const signOut = useSignOut();
  const { pathname } = useLocation();
  const [launcherOpen, setLauncherOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!profileOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setProfileOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [profileOpen]);

  const pageId = useMatches()
    .map((match) => (match.handle as { page?: PageId } | undefined)?.page)
    .findLast((page) => page !== undefined);
  const page = pageId && t.pages[pageId];

  const isAdmin = homeAreaOf(user) === 'admin';
  const isSpatialHome = pageId === 'developerHome' || pageId === 'brokerageHome';
  const homePath = isAdmin
    ? '/admin'
    : user.companyType === CompanyType.Brokerage
      ? '/portal/brokerage'
      : '/portal/overview';

  const pending = useQuery({
    ...pendingCountQuery,
    enabled: isAdmin && can('platform.companies.verify'),
  }).data?.totalCount;
  const unreadNotifications = useQuery(unreadCountQuery).data?.unreadCount ?? 0;
  const unreadBadge = unreadNotifications > 99 ? '99+' : String(unreadNotifications);
  useNotificationsRealtime(import.meta.env.VITE_GITHUB_DEMO !== 'true');

  const navSet = isAdmin
    ? ADMIN_NAV
    : user.companyType === CompanyType.Developer
      ? DEVELOPER_NAV
      : BROKERAGE_NAV;
  const entries = navSet.filter(({ permission }) => !permission || can(permission));
  const items = entries.map<NavItem>(({ id, path, icon }) => ({
    id,
    icon,
    href: path,
    label: t.pages[id].title,
    badge:
      id === 'verification' && pending
        ? pending
        : id === 'notifications' && unreadNotifications > 0
          ? unreadNotifications
          : undefined,
  }));

  const activeId =
    entries
      .filter(({ path }) => pathname === path || pathname.startsWith(`${path}/`))
      .toSorted((a, b) => b.path.length - a.path.length)[0]?.id ?? '';

  const area = isAdmin
    ? t.areas.admin
    : user.companyType === CompanyType.Brokerage
      ? t.areas.brokerage
      : t.areas.developer;

  const canOpenChat = !isAdmin && (can('chat.view') || can('broker_chat.view'));

  return (
    <div className="flex min-h-[calc(100dvh-2.75rem)] flex-col bg-canvas text-ink">
      <title>{`${page?.title ?? area} · ${brand[locale].name}`}</title>
      <a
        href="#yb-content"
        className="yb-glass-emerald sr-only z-50 rounded-btn focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:px-4 focus:py-2"
      >
        {t.skip}
      </a>

      {/* Spatial Architectural Floating Top Bar — seamless 2-column split matching reference */}
      <header
        className={cn(
          'w-full',
          isSpatialHome
            ? 'grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_372px]'
            : 'flex flex-wrap items-center justify-between gap-x-4 border-b border-hairline bg-canvas/85 backdrop-blur-md xl:flex-nowrap',
        )}
      >
        {/* Stage Header Zone */}
        <div
          className={cn(
            'flex flex-wrap items-center gap-3 px-4 py-3.5 sm:px-6 lg:px-8',
            !isSpatialHome && 'min-w-0 flex-1',
          )}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => (isSpatialHome ? setLauncherOpen(true) : void navigate(homePath))}
              aria-label={isSpatialHome ? t.navLabel : ar ? 'العودة للرئيسية' : 'Back to overview'}
              className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-full text-ink-soft transition-colors hover:bg-surface hover:text-ink"
            >
              <ChevronLeft aria-hidden className="size-4.5 rtl:rotate-180" />
            </button>

            <button
              type="button"
              onClick={() => void navigate(homePath)}
              className="group flex min-w-0 cursor-pointer items-center gap-3 text-start"
            >
              <span className="grid size-11 shrink-0 place-items-center rounded-[15px] border border-hairline bg-surface shadow-[0_6px_18px_-8px_rgba(17,19,24,0.16)] transition-transform group-hover:scale-[1.03]">
                <BrandMark className="size-7" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[15px] font-bold tracking-tight text-ink">
                  {page?.title ?? area}
                </span>
                <span className="mt-0.5 flex items-center gap-1.5 text-[11px] font-medium text-ink-soft">
                  <span
                    aria-hidden
                    className="size-2 shrink-0 rounded-full bg-[#65FAC3] ring-2 ring-[#BEF9E3]"
                  />
                  <span className="truncate">{user.companyName ?? area}</span>
                </span>
              </span>
            </button>
          </div>

          <div className="order-3 flex w-full items-center justify-center sm:order-none sm:mx-auto sm:w-auto sm:flex-1 sm:px-2">
            <VoiceCommandPill
              placeholder={
                ar ? 'اسأل الـ AI أو ابحث في الأقسام...' : 'Ask AI Agent or jump...'
              }
              onClick={() => setCommandOpen(true)}
            />
          </div>

          <div className="ms-auto flex items-center gap-2 sm:ms-0">
            <button
              type="button"
              onClick={() => setLauncherOpen(true)}
              aria-label={t.navLabel}
              title={t.navLabel}
              className="grid size-10 cursor-pointer place-items-center rounded-full border border-hairline bg-surface text-ink shadow-xs transition-all hover:-translate-y-0.5 hover:shadow-sm"
            >
              <LayoutGrid aria-hidden className="size-4" />
            </button>
            <button
              type="button"
              onClick={() => void navigate('/notifications')}
              aria-label={
                unreadNotifications > 0
                  ? `${t.pages.notifications.title}: ${unreadBadge}`
                  : t.pages.notifications.title
              }
              title={t.pages.notifications.title}
              className="relative grid size-10 cursor-pointer place-items-center rounded-full border border-hairline bg-surface text-ink shadow-xs transition-all hover:-translate-y-0.5 hover:shadow-sm"
            >
              <Bell aria-hidden className="size-4" />
              {unreadNotifications > 0 && (
                <span className="absolute -end-0.5 -top-0.5 grid min-w-4.5 place-items-center rounded-full bg-[#65FAC3] px-1 text-[10px] font-extrabold text-[#002C14] tabular-nums shadow-xs">
                  {unreadBadge}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Right Inspector Header Zone (seamless pure white on xl Spatial Home!) */}
        <div
          className={cn(
            'flex shrink-0 items-center justify-between gap-2 px-4 pb-3 pt-1 sm:px-6 xl:py-3.5',
            isSpatialHome
              ? 'xl:border-s xl:border-hairline/70 xl:bg-surface xl:px-7'
              : 'xl:justify-end xl:pe-8 xl:ps-0',
          )}
        >
          <ThemeToggle />

          <div className="flex items-center gap-2">
            <LocaleToggle />

            <div ref={profileRef} className="relative">
              <button
                type="button"
                aria-expanded={profileOpen}
                aria-haspopup="menu"
                onClick={() => setProfileOpen((v) => !v)}
                className="flex cursor-pointer items-center gap-2 rounded-full border border-hairline bg-surface py-1 pe-2.5 ps-1.5 shadow-xs transition-colors hover:bg-surface-muted"
              >
                <span className="grid size-7 place-items-center rounded-full bg-ink text-[11px] font-bold text-surface">
                  {initialsOf(user.fullName)}
                </span>
                <span className="hidden max-w-[104px] truncate text-xs font-bold text-ink sm:inline">
                  {user.fullName}
                </span>
                <ChevronDown aria-hidden className="size-3.5 text-ink-muted" />
              </button>

              {profileOpen && (
                <div
                  role="menu"
                  className="yb-glass-card absolute end-0 top-12 z-40 w-56 bg-surface p-2 shadow-xl"
                >
                  <div className="border-b border-hairline px-3 py-2">
                    <p className="truncate text-xs font-bold text-ink">{user.fullName}</p>
                    <p className="truncate text-[11px] text-ink-soft">
                      {user.companyName ?? user.platformRole}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setProfileOpen(false);
                      void navigate('/account/security');
                    }}
                    className="mt-1 flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-start text-xs font-semibold text-ink transition-colors hover:bg-surface-muted"
                  >
                    <ShieldCheck aria-hidden className="size-4 text-ink-soft" />
                    {t.pages.security.title}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setProfileOpen(false);
                      void signOut();
                    }}
                    className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-start text-xs font-semibold text-danger transition-colors hover:bg-danger-bg/60"
                  >
                    <LogOut aria-hidden className="size-4 rtl:rotate-180" />
                    {t.signOut}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Sleek single-row Spatial Pill Navigation Ribbon on inner module pages */}
      {!isSpatialHome && (
        <nav
          aria-label={t.navLabel}
          className="border-b border-hairline/70 bg-canvas/70 px-4 py-2.5 sm:px-6 lg:px-8"
        >
          <div className="no-scrollbar mx-auto flex max-w-[1480px] items-center gap-2 overflow-x-auto pb-0.5">
            {items.map((item) => {
              const Icon = item.icon;
              const active = item.id === activeId;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => void navigate(item.href)}
                  className={cn(
                    'inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-full px-3.5 py-2 text-xs font-bold transition-all',
                    active
                      ? 'spatial-pill-mint shadow-xs'
                      : 'border border-hairline bg-surface/85 text-ink-soft hover:bg-surface hover:text-ink',
                  )}
                >
                  <Icon aria-hidden className="size-3.5" strokeWidth={2} />
                  <span>{item.label}</span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span
                      className={cn(
                        'rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums',
                        active ? 'bg-[#002C14]/15 text-[#002C14]' : 'bg-[#DBD5FB] text-[#1C1347]',
                      )}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {/* Main Content Canvas */}
      <main
        id="yb-content"
        tabIndex={-1}
        className={cn(
          'flex-1 outline-none',
          isSpatialHome ? 'w-full' : 'mx-auto w-full max-w-[1480px] px-4 pb-14 pt-6 sm:px-6 lg:px-8',
        )}
      >
        {!isSpatialHome && page?.subtitle && (
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
                {page.title}
              </h1>
              <p className="mt-1 text-sm text-ink-soft">{page.subtitle}</p>
            </div>
          </div>
        )}
        <Outlet context={user} />
      </main>

      {/* Modals */}
      <SpatialAppLauncher
        open={launcherOpen}
        onClose={() => setLauncherOpen(false)}
        title={ar ? 'مساحة عمل YallaBroker' : 'YallaBroker Workspace'}
        subtitle={
          ar
            ? 'انتقل لأي موديول مصرح لك بضغطة واحدة'
            : 'Jump to any authorized workspace module in one click'
        }
        closeLabel={t.closeMenu}
        items={items}
        activeId={activeId}
        onNavigate={(item) => void navigate(item.href)}
      />

      <SpatialCommandModal
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        items={items}
        onNavigate={(path) => void navigate(path)}
        canOpenChat={canOpenChat}
      />
    </div>
  );
}
