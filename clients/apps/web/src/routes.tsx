import { homeAreaOf, type HomeArea } from '@yallabroker/core';
import type { ReactNode } from 'react';
import { Navigate, Outlet, type RouteObject } from 'react-router';
import { LandingPage } from './landing/LandingPage';
import { NotFoundPage } from './NotFoundPage';
import type { PageId } from './portal/copy';
import { RequirePermission } from './portal/permissions';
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
  load: () => Promise<() => ReactNode>;
}

/** A lazily loaded portal page. Its title comes from `portal/copy`. */
const pageRoute = ({ path, page, permission, load }: PageRoute): RouteObject => ({
  ...(path === undefined ? { index: true } : { path }),
  handle: { page },
  lazy: async () => {
    const Page = await load();
    return {
      Component: () =>
        permission ? (
          <RequirePermission permission={permission}>
            <Page />
          </RequirePermission>
        ) : (
          <Page />
        ),
    };
  },
});

const signedInRoutes: RouteObject[] = [
  pageRoute({
    path: '/account/security',
    page: 'security',
    load: async () => (await import('./account/SecurityPage')).SecurityPage,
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
    ],
  },
];

// Sample data must not ship, so the preview pages are left out of real production builds.
const previewRoutes: RouteObject[] =
  import.meta.env.MODE === 'production'
    ? []
    : [
        {
          path: '/kit',
          lazy: async () => ({ Component: (await import('./preview/KitPreview')).KitPreview }),
        },
        {
          path: '/design/*',
          lazy: async () => ({ Component: (await import('./design/DesignRoot')).DesignRoot }),
        },
      ];

export const routes: RouteObject[] = [
  {
    HydrateFallback: () => null,
    children: [
      { path: '/', element: <LandingPage /> },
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
            children: signedInRoutes,
          },
        ],
      },
      ...previewRoutes,
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];
