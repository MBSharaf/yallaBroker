import {
  Briefcase,
  Building2,
  CreditCard,
  FolderKanban,
  Globe,
  Handshake,
  Headset,
  House,
  LayoutGrid,
  Megaphone,
  MessageSquare,
  ScrollText,
  Search,
  ShieldCheck,
  Users,
  Wallet,
  type Icon,
} from '@yallabroker/ui/icons';
import type { GroupId, PageId } from './copy';

export interface NavPage {
  id: PageId;
  path: string;
  permission?: string;
}

/** One entry of the side menu. A group with more than one page shows them as tabs above the content. */
export interface NavGroup {
  id: GroupId;
  icon: Icon;
  pages: NavPage[];
  /** Reached from the top bar, so the side menu of a computer does not repeat it. */
  hidden?: boolean;
}

const SECURITY: NavPage = { id: 'security', path: '/account/security' };
const NOTIFICATIONS: NavPage = { id: 'notifications', path: '/notifications' };
const ACCOUNT: NavGroup = { id: 'account', icon: ShieldCheck, pages: [NOTIFICATIONS, SECURITY], hidden: true };

export const DEVELOPER_NAV: NavGroup[] = [
  {
    id: 'home',
    icon: House,
    pages: [
      { id: 'developerHome', path: '/portal/overview', permission: 'projects.view' },
      { id: 'reports', path: '/portal/reports', permission: 'reports.view' },
      { id: 'targets', path: '/portal/targets', permission: 'reports.view' },
    ],
  },
  {
    id: 'projects',
    icon: FolderKanban,
    pages: [
      { id: 'projects', path: '/portal/projects', permission: 'projects.view' },
      { id: 'offers', path: '/portal/offers', permission: 'units.view' },
      { id: 'priceApprovals', path: '/portal/price-approvals', permission: 'units.price.edit' },
      { id: 'posts', path: '/portal/posts', permission: 'posts.view' },
    ],
  },
  {
    id: 'clients',
    icon: Users,
    pages: [
      { id: 'crmLeads', path: '/portal/crm/leads', permission: 'leads.view' },
      { id: 'crmDeals', path: '/portal/crm/deals', permission: 'deals.view' },
      { id: 'holds', path: '/portal/holds', permission: 'units.view' },
      { id: 'commissions', path: '/portal/commissions', permission: 'commissions.view' },
    ],
  },
  {
    id: 'chats',
    icon: MessageSquare,
    pages: [
      { id: 'chatInbox', path: '/portal/chat', permission: 'chat.view' },
      { id: 'chatDashboard', path: '/portal/chat/dashboard', permission: 'chat.view' },
      { id: 'knowledge', path: '/portal/knowledge', permission: 'knowledge.view' },
      { id: 'chatAgentSettings', path: '/portal/chat/agent-settings', permission: 'chat.agent_settings.manage' },
    ],
  },
  {
    id: 'brokerages',
    icon: Handshake,
    pages: [
      { id: 'partners', path: '/portal/partners', permission: 'visibility.vip_partners.manage' },
      { id: 'developerCommunities', path: '/portal/developer-communities', permission: 'posts.view' },
    ],
  },
  {
    id: 'ads',
    icon: Megaphone,
    pages: [
      { id: 'ads', path: '/portal/ads', permission: 'projects.view' },
      { id: 'adsNew', path: '/portal/ads/new', permission: 'billing.manage' },
    ],
  },
  {
    id: 'company',
    icon: Briefcase,
    pages: [
      { id: 'profile', path: '/portal/profile', permission: 'company.profile.view' },
      { id: 'team', path: '/portal/team', permission: 'team.view' },
      { id: 'roles', path: '/portal/roles', permission: 'roles.view' },
      { id: 'companyLog', path: '/portal/log', permission: 'audit.company.view' },
      { id: 'billing', path: '/portal/billing', permission: 'billing.manage' },
    ],
  },
  { id: 'support', icon: Headset, pages: [{ id: 'support', path: '/portal/support' }] },
  ACCOUNT,
];

export const BROKERAGE_NAV: NavGroup[] = [
  {
    id: 'home',
    icon: House,
    pages: [
      { id: 'brokerageHome', path: '/portal/brokerage', permission: 'marketplace.view' },
      { id: 'reports', path: '/portal/reports', permission: 'reports.view' },
      { id: 'targets', path: '/portal/targets', permission: 'reports.view' },
    ],
  },
  {
    id: 'market',
    icon: Search,
    pages: [
      { id: 'marketplace', path: '/portal/marketplace', permission: 'marketplace.view' },
      { id: 'marketplaceProjects', path: '/portal/marketplace/projects', permission: 'marketplace.view' },
      { id: 'marketplaceDevelopers', path: '/portal/marketplace/developers', permission: 'marketplace.view' },
      { id: 'marketplaceOffers', path: '/portal/marketplace/offers', permission: 'marketplace.view' },
      { id: 'saved', path: '/portal/saved', permission: 'marketplace.saved.manage' },
      { id: 'communities', path: '/portal/communities', permission: 'marketplace.view' },
    ],
  },
  {
    id: 'chats',
    icon: MessageSquare,
    pages: [
      { id: 'chatInbox', path: '/portal/chat', permission: 'broker_chat.view' },
      { id: 'knowledge', path: '/portal/knowledge', permission: 'marketplace.view' },
    ],
  },
  {
    id: 'clients',
    icon: Users,
    pages: [
      { id: 'pipeline', path: '/portal/pipeline', permission: 'pipeline.leads.view' },
      { id: 'holds', path: '/portal/holds', permission: 'pipeline.leads.view' },
    ],
  },
  {
    id: 'commissions',
    icon: Wallet,
    pages: [{ id: 'commissions', path: '/portal/commissions', permission: 'pipeline.commissions.view' }],
  },
  {
    id: 'company',
    icon: Briefcase,
    pages: [
      { id: 'brokerageProfile', path: '/portal/brokerage/profile', permission: 'company.profile.view' },
      { id: 'team', path: '/portal/team', permission: 'team.view' },
      { id: 'roles', path: '/portal/roles', permission: 'roles.view' },
      { id: 'companyLog', path: '/portal/log', permission: 'audit.company.view' },
      { id: 'billing', path: '/portal/billing', permission: 'billing.manage' },
    ],
  },
  { id: 'support', icon: Headset, pages: [{ id: 'support', path: '/portal/support' }] },
  ACCOUNT,
];

export const ADMIN_NAV: NavGroup[] = [
  { id: 'adminHome', icon: LayoutGrid, pages: [{ id: 'overview', path: '/admin', permission: 'platform.companies.view' }] },
  {
    id: 'companies',
    icon: Building2,
    pages: [
      { id: 'verification', path: '/admin/verification', permission: 'platform.companies.verify' },
      { id: 'companies', path: '/admin/companies', permission: 'platform.companies.view' },
      { id: 'settings', path: '/admin/settings', permission: 'platform.verification_docs.manage' },
    ],
  },
  { id: 'ads', icon: Megaphone, pages: [{ id: 'adminCampaigns', path: '/admin/campaigns', permission: 'platform.campaigns.view' }] },
  { id: 'support', icon: Headset, pages: [
      { id: 'adminSupport', path: '/admin/support', permission: 'platform.support.manage' },
      { id: 'adminRequests', path: '/admin/requests', permission: 'platform.support.manage' },
    ] },
  {
    id: 'communities',
    icon: Globe,
    pages: [
      { id: 'adminCommunities', path: '/admin/communities', permission: 'platform.communities.view' },
      { id: 'adminModeration', path: '/admin/moderation', permission: 'platform.posts.view' },
    ],
  },
  {
    id: 'money',
    icon: CreditCard,
    pages: [
      { id: 'adminSubscriptions', path: '/admin/subscriptions', permission: 'platform.billing.view' },
      { id: 'adminUsage', path: '/admin/usage', permission: 'platform.billing.view' },
      { id: 'adminPrices', path: '/admin/prices', permission: 'platform.billing.view' },
      { id: 'adminDiscounts', path: '/admin/discounts', permission: 'platform.billing.view' },
    ],
  },
  {
    id: 'system',
    icon: ScrollText,
    pages: [
      { id: 'adminStaff', path: '/admin/staff', permission: 'platform.users.view' },
      { id: 'adminSystem', path: '/admin/system', permission: 'platform.audit.view' },
    ],
  },
  ACCOUNT,
];

const contains = (page: NavPage, pathname: string) => pathname === page.path || pathname.startsWith(`${page.path}/`);

/** The menu entry and the tab that the current address belongs to: the longest matching path wins. */
export function findPlace(groups: NavGroup[], pathname: string) {
  return groups
    .flatMap((group) => group.pages.filter((page) => contains(page, pathname)).map((page) => ({ group, page })))
    .toSorted((a, b) => b.page.path.length - a.page.path.length)[0];
}

