import { homeAreaOf, type HomeArea, type PlanFeature } from '@yallabroker/core';
import type { PolicyId } from '@yallabroker/core/copy';
import type { ReactNode } from 'react';
import { Navigate, Outlet, ScrollRestoration, type RouteObject } from 'react-router';
import { NotFoundPage } from './NotFoundPage';
import type { PageId } from './portal/copy';
import { PlanGate } from './portal/PlanGate';
import { RequirePermission } from './portal/permissions';
import { RouteErrorFallback } from './session/RouteErrorFallback';
import { HOME_PATH, RequireUser, useUser } from './session/session';

/** Sends users of another area to their own home. */
function OnlyArea({ area }: { area: HomeArea }) {
  const user = useUser();
  const home = homeAreaOf(user);
  return home === area ? <Outlet context={user} /> : <Navigate to={HOME_PATH[home]} replace />;
}

interface PageRoute {
  path?: string;
  page: PageId;
  permission?: string;
  /** Not in every plan. Without it the page shows how to upgrade. */
  feature?: PlanFeature;
  load: () => Promise<() => ReactNode>;
}

/** A lazily loaded portal page. Its title comes from `portal/copy`. */
const pageRoute = ({ path, page, permission, feature, load }: PageRoute): RouteObject => ({
  ...(path === undefined ? { index: true } : { path }),
  handle: { page },
  lazy: async () => {
    const Page = await load();
    const Gated = () => (feature ? <PlanGate feature={feature}><Page /></PlanGate> : <Page />);
    return {
      Component: () =>
        permission ? (
          <RequirePermission permission={permission}>
            <Gated />
          </RequirePermission>
        ) : (
          <Gated />
        ),
    };
  },
});

const policyRoute = (policy: PolicyId): RouteObject => ({
  path: `/${policy}`,
  lazy: async () => {
    const { PolicyPage } = await import('./company/PolicyPage');
    return { Component: () => <PolicyPage policy={policy} /> };
  },
});

/** Pages that link to each other at the bottom: the next one must open at its top. */
const visitorRoutes: RouteObject[] = [
  {
    path: '/',
    lazy: async () => ({ Component: (await import('./landing/LandingPage')).LandingPage }),
  },
  {
    path: '/developers',
    lazy: async () => ({ Component: (await import('./landing/DevelopersPage')).DevelopersPage }),
  },
  {
    path: '/brokerages',
    lazy: async () => ({ Component: (await import('./landing/BrokeragesPage')).BrokeragesPage }),
  },
  {
    path: '/prices',
    lazy: async () => ({ Component: (await import('./landing/PricesPage')).PricesPage }),
  },
  {
    path: '/faqs',
    lazy: async () => ({ Component: (await import('./company/FaqsPage')).FaqsPage }),
  },
  {
    path: '/call',
    lazy: async () => ({ Component: (await import('./company/CallPage')).CallPage }),
  },
  {
    path: '/project-example',
    lazy: async () => ({ Component: (await import('./public/ProjectTeaserPage')).ExampleProjectPage }),
  },
  {
    path: '/about',
    lazy: async () => ({ Component: (await import('./company/AboutPage')).AboutPage }),
  },
  {
    path: '/contact',
    lazy: async () => ({ Component: (await import('./company/ContactPage')).ContactPage }),
  },
  policyRoute('privacy'),
  policyRoute('terms'),
  policyRoute('refunds'),
  policyRoute('cookies'),
  policyRoute('acceptable-use'),
  policyRoute('data-deletion'),
  {
    path: '/apply',
    lazy: async () => ({
      Component: (await import('./onboarding/OnboardingPage')).OnboardingPage,
    }),
  },
  {
    path: '/sign-in',
    lazy: async () => ({ Component: (await import('./account/SignInPage')).SignInPage }),
  },
];

const signedInRoutes: RouteObject[] = [
  pageRoute({
    path: '/notifications',
    page: 'notifications',
    load: async () => (await import('./notifications/NotificationsPage')).NotificationsPage,
  }),
  pageRoute({
    path: '/account/security',
    page: 'security',
    load: async () => (await import('./account/SecurityPage')).SecurityPage,
  }),
  pageRoute({
    path: '/account/app',
    page: 'getApp',
    load: async () => (await import('./account/GetAppPage')).GetAppPage,
  }),
  pageRoute({
    path: '/billing/success',
    page: 'billingReturn',
    load: async () => {
      const { BillingReturnPage } = await import('./billing/BillingReturnPage');
      return () => <BillingReturnPage mode="success" />;
    },
  }),
  pageRoute({
    path: '/billing/failed',
    page: 'billingReturn',
    load: async () => {
      const { BillingReturnPage } = await import('./billing/BillingReturnPage');
      return () => <BillingReturnPage mode="failed" />;
    },
  }),
  {
    element: <OnlyArea area="application" />,
    children: [
      {
        path: '/application',
        lazy: async () => ({
          Component: (await import('./application/ApplicationPage')).ApplicationPage,
        }),
      },
    ],
  },
  {
    path: '/admin',
    element: <OnlyArea area="admin" />,
    children: [
      pageRoute({
        page: 'overview',
        permission: 'platform.companies.view',
        load: async () => (await import('./admin/AdminOverviewPage')).AdminOverviewPage,
      }),
      pageRoute({
        path: 'verification',
        page: 'verification',
        permission: 'platform.companies.verify',
        load: async () => (await import('./admin/VerificationPage')).VerificationPage,
      }),
      pageRoute({
        path: 'companies',
        page: 'companies',
        permission: 'platform.companies.view',
        load: async () => (await import('./admin/CompaniesPage')).CompaniesPage,
      }),
      pageRoute({
        path: 'companies/:companyId',
        page: 'company',
        permission: 'platform.companies.verify',
        load: async () => (await import('./admin/CompanyPage')).CompanyPage,
      }),
      pageRoute({
        path: 'communities',
        page: 'adminCommunities',
        permission: 'platform.communities.view',
        load: async () => (await import('./admin/AdminCommunitiesPage')).AdminCommunitiesPage,
      }),
      pageRoute({
        path: 'campaigns',
        page: 'adminCampaigns',
        permission: 'platform.campaigns.view',
        load: async () => (await import('./admin/AdminCampaignsPage')).AdminCampaignsPage,
      }),
      pageRoute({
        path: 'moderation',
        page: 'adminModeration',
        permission: 'platform.posts.view',
        load: async () => (await import('./admin/AdminModerationPage')).AdminModerationPage,
      }),
      pageRoute({
        path: 'staff',
        page: 'adminStaff',
        permission: 'platform.users.view',
        load: async () => (await import('./admin/AdminStaffPage')).AdminStaffPage,
      }),
      pageRoute({
        path: 'companies/:companyId/receipts/:paymentId',
        page: 'receipt',
        permission: 'platform.billing.view',
        load: async () => (await import('./documents/ReceiptPage')).AdminReceiptPage,
      }),
      pageRoute({
        path: 'discounts',
        page: 'adminDiscounts',
        permission: 'platform.billing.view',
        load: async () => (await import('./admin/AdminDiscountsPage')).AdminDiscountsPage,
      }),
      pageRoute({
        path: 'system',
        page: 'adminSystem',
        permission: 'platform.audit.view',
        load: async () => (await import('./admin/AdminSystemPage')).AdminSystemPage,
      }),
      pageRoute({
        path: 'support',
        page: 'adminSupport',
        permission: 'platform.support.manage',
        load: async () => (await import('./admin/AdminSupportPage')).AdminSupportPage,
      }),
      pageRoute({
        path: 'requests',
        page: 'adminRequests',
        permission: 'platform.support.manage',
        load: async () => (await import('./admin/AdminRequestsPage')).AdminRequestsPage,
      }),
      pageRoute({
        path: 'support/:ticketId',
        page: 'adminSupport',
        permission: 'platform.support.manage',
        load: async () => (await import('./admin/AdminSupportPage')).AdminSupportPage,
      }),
      pageRoute({
        path: 'subscriptions',
        page: 'adminSubscriptions',
        permission: 'platform.billing.view',
        load: async () => (await import('./admin/AdminSubscriptionsPage')).AdminSubscriptionsPage,
      }),
      pageRoute({
        path: 'usage',
        page: 'adminUsage',
        permission: 'platform.billing.view',
        load: async () => (await import('./admin/AdminUsagePage')).AdminUsagePage,
      }),
      pageRoute({
        path: 'prices',
        page: 'adminPrices',
        permission: 'platform.billing.view',
        load: async () => (await import('./admin/AdminPricesPage')).AdminPricesPage,
      }),
      pageRoute({
        path: 'settings',
        page: 'settings',
        permission: 'platform.verification_docs.manage',
        load: async () => (await import('./admin/RequirementsPage')).RequirementsPage,
      }),
    ],
  },
  {
    path: '/portal',
    element: <OnlyArea area="workspace" />,
    children: [
      {
        index: true,
        lazy: async () => ({ Component: (await import('./portal/PortalHome')).PortalHome }),
      },
      pageRoute({
        path: 'overview',
        page: 'developerHome',
        permission: 'projects.view',
        load: async () => (await import('./developer/OverviewPage')).OverviewPage,
      }),
      pageRoute({
        path: 'brokerage',
        page: 'brokerageHome',
        permission: 'marketplace.view',
        load: async () => (await import('./brokerage/BrokerageOverviewPage')).BrokerageOverviewPage,
      }),
      // The home page took over what this page showed; old links and notifications still open it.
      { path: 'workspace', element: <Navigate to="/portal/brokerage" replace /> },
      pageRoute({
        path: 'brokerage/profile',
        page: 'brokerageProfile',
        permission: 'company.profile.view',
        load: async () => (await import('./brokerage/BrokerageProfilePage')).BrokerageProfilePage,
      }),
      pageRoute({
        path: 'marketplace',
        page: 'marketplace',
        permission: 'marketplace.view',
        load: async () => (await import('./marketplace/MarketplaceUnitsPage')).MarketplaceUnitsPage,
      }),
      pageRoute({
        path: 'marketplace/units/:unitId',
        page: 'marketplaceUnit',
        permission: 'marketplace.view',
        load: async () => (await import('./marketplace/MarketplaceUnitPage')).MarketplaceUnitPage,
      }),
      pageRoute({
        path: 'marketplace/projects',
        page: 'marketplaceProjects',
        permission: 'marketplace.view',
        load: async () => (await import('./marketplace/MarketplaceProjectsPage')).MarketplaceProjectsPage,
      }),
      pageRoute({
        path: 'marketplace/developers',
        page: 'marketplaceDevelopers',
        permission: 'marketplace.view',
        load: async () => (await import('./marketplace/MarketplaceDevelopersPage')).MarketplaceDevelopersPage,
      }),
      pageRoute({
        path: 'marketplace/offers',
        page: 'marketplaceOffers',
        permission: 'marketplace.view',
        load: async () => (await import('./marketplace/MarketplaceOffersPage')).MarketplaceOffersPage,
      }),
      pageRoute({
        path: 'marketplace/projects/:projectId',
        page: 'marketplaceProject',
        permission: 'marketplace.view',
        load: async () => (await import('./marketplace/MarketplaceProjectPage')).MarketplaceProjectPage,
      }),
      pageRoute({
        path: 'marketplace/developers/:developerId',
        page: 'marketplaceDeveloper',
        permission: 'marketplace.view',
        load: async () => (await import('./marketplace/MarketplaceDeveloperPage')).MarketplaceDeveloperPage,
      }),
      pageRoute({
        path: 'communities',
        page: 'communities',
        permission: 'marketplace.view',
        load: async () => (await import('./marketplace/CommunitiesPage')).CommunitiesPage,
      }),
      pageRoute({
        path: 'saved',
        page: 'saved',
        permission: 'marketplace.saved.manage',
        load: async () => (await import('./marketplace/SavedPage')).SavedPage,
      }),
      pageRoute({
        path: 'projects',
        page: 'projects',
        permission: 'projects.view',
        load: async () => (await import('./developer/ProjectsPage')).ProjectsPage,
      }),
      pageRoute({
        path: 'projects/:projectId',
        page: 'project',
        permission: 'units.view',
        load: async () => (await import('./developer/ProjectPage')).ProjectPage,
      }),
      pageRoute({
        path: 'projects/:projectId/import',
        page: 'import',
        permission: 'units.import_ai',
        load: async () => (await import('./developer/ImportPage')).ImportPage,
      }),
      pageRoute({
        path: 'posts',
        page: 'posts',
        permission: 'posts.view',
        load: async () => (await import('./developer/PostsPage')).PostsPage,
      }),
      pageRoute({
        path: 'offers',
        page: 'offers',
        permission: 'units.view',
        load: async () => (await import('./developer/OffersPage')).OffersPage,
      }),
      pageRoute({
        path: 'partners',
        page: 'partners',
        permission: 'visibility.vip_partners.manage',
        load: async () => (await import('./developer/PartnersPage')).PartnersPage,
      }),
      pageRoute({
        path: 'developer-communities',
        page: 'developerCommunities',
        permission: 'posts.view',
        load: async () => (await import('./developer/DeveloperCommunitiesPage')).DeveloperCommunitiesPage,
      }),
      pageRoute({
        path: 'profile',
        page: 'profile',
        permission: 'company.profile.view',
        load: async () => (await import('./developer/ProfilePage')).ProfilePage,
      }),
      pageRoute({
        path: 'team',
        page: 'team',
        permission: 'team.view',
        load: async () => (await import('./team/TeamPage')).TeamPage,
      }),
      pageRoute({
        path: 'roles',
        page: 'roles',
        permission: 'roles.view',
        load: async () => (await import('./team/RolesPage')).RolesPage,
      }),
      pageRoute({
        path: 'chat',
        page: 'chatInbox',
        load: async () => (await import('./chat/ChatInboxPage')).ChatInboxPage,
      }),
      pageRoute({
        path: 'chat/dashboard',
        page: 'chatDashboard',
        permission: 'chat.view',
        load: async () => (await import('./chat/DeveloperChatDashboardPage')).DeveloperChatDashboardPage,
      }),
      pageRoute({
        path: 'chat/agent-settings',
        page: 'chatAgentSettings',
        permission: 'chat.agent_settings.manage',
        load: async () => (await import('./chat/AiAgentSettingsPage')).AiAgentSettingsPage,
      }),
      pageRoute({
        path: 'chat/:conversationId',
        page: 'chatInbox',
        load: async () => (await import('./chat/ChatInboxPage')).ChatInboxPage,
      }),
      pageRoute({
        path: 'receipts/:paymentId',
        page: 'receipt',
        permission: 'billing.manage',
        load: async () => (await import('./documents/ReceiptPage')).ReceiptPage,
      }),
      pageRoute({
        path: 'commissions/statement',
        page: 'statement',
        feature: 'commissions',
        load: async () => (await import('./documents/StatementPage')).StatementPage,
      }),
      pageRoute({
        path: 'marketplace/units/:unitId/offer',
        page: 'priceOffer',
        permission: 'marketplace.view',
        load: async () => (await import('./documents/OfferPage')).OfferPage,
      }),
      pageRoute({
        path: 'targets',
        page: 'targets',
        permission: 'reports.view',
        load: async () => (await import('./control/TargetsPage')).TargetsPage,
      }),
      pageRoute({
        path: 'log',
        page: 'companyLog',
        permission: 'audit.company.view',
        load: async () => (await import('./control/CompanyLogPage')).CompanyLogPage,
      }),
      pageRoute({
        path: 'price-approvals',
        page: 'priceApprovals',
        permission: 'units.price.edit',
        load: async () => (await import('./control/PriceApprovalsPage')).PriceApprovalsPage,
      }),
      pageRoute({
        path: 'holds',
        page: 'holds',
        load: async () => (await import('./control/HoldsPage')).HoldsPage,
      }),
      pageRoute({
        path: 'crm/leads',
        page: 'crmLeads',
        permission: 'leads.view',
        load: async () => (await import('./crm/CrmLeadsPage')).CrmLeadsPage,
      }),
      pageRoute({
        path: 'crm/leads/:leadId',
        page: 'crmLeads',
        permission: 'leads.view',
        load: async () => (await import('./crm/CrmLeadsPage')).CrmLeadsPage,
      }),
      pageRoute({
        path: 'crm/deals',
        page: 'crmDeals',
        permission: 'deals.view',
        load: async () => (await import('./crm/CrmDealsPage')).CrmDealsPage,
      }),
      pageRoute({
        path: 'crm/deals/:dealId',
        page: 'crmDeals',
        permission: 'deals.view',
        load: async () => (await import('./crm/CrmDealsPage')).CrmDealsPage,
      }),
      pageRoute({
        path: 'pipeline',
        page: 'pipeline',
        permission: 'pipeline.leads.view',
        load: async () => (await import('./crm/PipelinePage')).PipelinePage,
      }),
      pageRoute({
        path: 'commissions',
        page: 'commissions',
        feature: 'commissions',
        load: async () => (await import('./commissions/CommissionsPage')).CommissionsPage,
      }),
      pageRoute({
        path: 'knowledge',
        page: 'knowledge',
        load: async () => (await import('./knowledge/KnowledgeCenterPage')).KnowledgeCenterPage,
      }),
      pageRoute({
        path: 'reports',
        page: 'reports',
        permission: 'reports.view',
        feature: 'reports',
        load: async () => (await import('./reports/ReportsPage')).ReportsPage,
      }),
      pageRoute({
        path: 'billing',
        page: 'billing',
        permission: 'billing.manage',
        load: async () => (await import('./billing/BillingPage')).BillingPage,
      }),
      pageRoute({
        path: 'ads',
        page: 'ads',
        permission: 'projects.view',
        load: async () => (await import('./ads/AdsPage')).AdsPage,
      }),
      pageRoute({
        path: 'ads/new',
        page: 'adsNew',
        permission: 'billing.manage',
        load: async () => (await import('./ads/NewAdPage')).NewAdPage,
      }),
      pageRoute({
        path: 'support',
        page: 'support',
        load: async () => (await import('./support/SupportPage')).SupportPage,
      }),
      pageRoute({
        path: 'support/:ticketId',
        page: 'support',
        load: async () => (await import('./support/SupportPage')).SupportPage,
      }),
    ],
  },
];

function RouteLoadingFallback() {
  return (
    <div role="status" className="mx-auto flex max-w-3xl flex-col gap-3 p-6">
      <span className="h-12 w-1/3 animate-pulse rounded-panel bg-ink/5 motion-reduce:animate-none" />
      <span className="h-12 w-full animate-pulse rounded-panel bg-ink/5 motion-reduce:animate-none" />
      <span className="h-12 w-2/3 animate-pulse rounded-panel bg-ink/5 motion-reduce:animate-none" />
    </div>
  );
}

export const routes: RouteObject[] = [
  {
    HydrateFallback: RouteLoadingFallback,
    ErrorBoundary: RouteErrorFallback,
    children: [
      {
        element: (
          <>
            <Outlet />
            <ScrollRestoration />
          </>
        ),
        children: visitorRoutes,
      },
      {
        path: '/u/:unitId',
        lazy: async () => ({ Component: (await import('./public/UnitTeaserPage')).UnitTeaserPage }),
      },
      {
        path: '/p/:projectId',
        lazy: async () => ({
          Component: (await import('./public/ProjectTeaserPage')).ProjectTeaserPage,
        }),
      },
      {
        path: '/forgot-password',
        lazy: async () => ({
          Component: (await import('./account/ForgotPasswordPage')).ForgotPasswordPage,
        }),
      },
      {
        path: '/reset-password',
        lazy: async () => {
          const { NewPasswordPage } = await import('./account/NewPasswordPage');
          return { Component: () => <NewPasswordPage purpose="reset" /> };
        },
      },
      {
        path: '/accept-invitation',
        lazy: async () => {
          const { NewPasswordPage } = await import('./account/NewPasswordPage');
          return { Component: () => <NewPasswordPage purpose="invitation" /> };
        },
      },
      {
        path: '/verify-email',
        lazy: async () => ({
          Component: (await import('./account/VerifyEmailPage')).VerifyEmailPage,
        }),
      },
      {
        element: <RequireUser />,
        children: [
          {
            lazy: async () => ({ Component: (await import('./portal/PortalLayout')).AreaLayout }),
            ErrorBoundary: RouteErrorFallback,
            children: signedInRoutes,
          },
        ],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];
