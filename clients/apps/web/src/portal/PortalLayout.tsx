import { useQuery } from '@tanstack/react-query';
import { admin, CompanyStatus, CompanyType, homeAreaOf } from '@yallabroker/core';
import { AppShell, GlassButton, LocaleToggle, useLocale, type NavItem } from '@yallabroker/ui';
import {
  BarChart3,
  Bell,
  BookOpen,
  Bookmark,
  Bot,
  Briefcase,
  Building2,
  Coins,
  Compass,
  Crown,
  FolderKanban,
  Globe,
  Handshake,
  Headset,
  House,
  KeyRound,
  ListChecks,
  LogOut,
  Megaphone,
  MessageSquare,
  Percent,
  Settings,
  ShieldCheck,
  TrendingUp,
  UserPlus,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { Outlet, useLocation, useMatches, useNavigate } from 'react-router';
import { ApplicationLayout } from '../application/ApplicationLayout';
import { brand } from '../brand';
import { unreadCountQuery, useNotificationsRealtime } from '../notifications/queries';
import { useSignOut, useUser } from '../session/session';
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
  { id: 'adminCommunities', path: '/admin/communities', icon: Globe, permission: 'platform.communities.view' },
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
  const t = portalCopy[locale];
  const user = useUser();
  const { can } = usePermissions();
  const navigate = useNavigate();
  const signOut = useSignOut();
  const { pathname } = useLocation();
  const pageId = useMatches()
    .map((match) => (match.handle as { page?: PageId } | undefined)?.page)
    .findLast((page) => page !== undefined);
  const page = pageId && t.pages[pageId];

  const isAdmin = homeAreaOf(user) === 'admin';
  const pending = useQuery({
    ...pendingCountQuery,
    enabled: isAdmin && can('platform.companies.verify'),
  }).data?.totalCount;
  const unreadNotifications = useQuery(unreadCountQuery).data?.unreadCount;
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
        : id === 'notifications' && unreadNotifications
          ? unreadNotifications
          : undefined,
  }));
  // The longest match wins, so /admin/companies/1 marks Companies and not Overview.
  const activeId =
    entries
      .filter(({ path }) => pathname === path || pathname.startsWith(`${path}/`))
      .toSorted((a, b) => b.path.length - a.path.length)[0]?.id ?? '';

  const area = isAdmin
    ? t.areas.admin
    : user.companyType === CompanyType.Brokerage
      ? t.areas.brokerage
      : t.areas.developer;

  return (
    <AppShell
      brand={{ name: brand[locale].name, tagline: area }}
      nav={{
        label: t.navLabel,
        items,
        activeId,
        onNavigate: (item) => void navigate(item.href),
      }}
      sidebarFooter={
        <div className="flex items-center gap-2 rounded-panel border border-hairline bg-canvas p-3 ps-4">
          <div className="me-auto min-w-0 text-sm">
            <p className="truncate font-bold">{user.fullName}</p>
            <p className="truncate text-xs text-ink-soft">{user.companyName ?? user.platformRole}</p>
          </div>
          <GlassButton
            variant="ghost"
            size="icon"
            aria-label={t.signOut}
            onClick={() => void signOut()}
          >
            <LogOut aria-hidden className="size-5 rtl:rotate-180" />
          </GlassButton>
        </div>
      }
      topbar={{ title: page?.title ?? '', subtitle: page?.subtitle, actions: <LocaleToggle /> }}
      labels={{ openMenu: t.openMenu, closeMenu: t.closeMenu, skipToContent: t.skip }}
    >
      <title>{`${page?.title ?? area} · ${brand[locale].name}`}</title>
      <Outlet context={user} />
    </AppShell>
  );
}
