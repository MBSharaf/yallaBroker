import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import { brokerageApi, DataScope, type BrokerageOverview } from '@yallabroker/core';
import { LocaleProvider, ToastProvider } from '@yallabroker/ui';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import { BrokerageOverviewPage } from './BrokerageOverviewPage';

afterEach(() => vi.restoreAllMocks());

const SAMPLE_OVERVIEW: BrokerageOverview = {
  companyId: 'comp-brk-1',
  companyName: 'Nile Horizon Properties',
  isPlatformVip: true,
  verifiedAtUtc: '2026-12-01T00:00:00Z',
  effectiveDataScope: DataScope.Team,
  canViewTeamActivity: true,
  myFollowedDevelopersCount: 3,
  totalApprovedDevelopers: 12,
  totalProjectsDiscovered: 28,
  activeOffersCount: 5,
  mySavedProjectsCount: 2,
  mySavedUnitsCount: 4,
  unreadNotificationsCount: 2,
  myLeadsCount: 0,
  myDealsCount: 0,
  myConversationsCount: 0,
  followedDevelopers: [
    { developerId: 'dev-1', developerName: 'Palm Crest Developments', countryCode: 'EG', followedAtUtc: '2026-12-20T00:00:00Z' },
  ],
  latestNotifications: [],
  myRecentActivity: [
    { id: 1, userId: 'u-1', actorName: 'Salma', activityType: 'DEVELOPER_FOLLOWED', entityType: 'Developer', entityId: 'dev-1', summary: 'Followed developer Palm Crest Developments.', occurredAtUtc: '2026-12-21T10:00:00Z' },
  ],
  teamSummary: {
    appliedDataScope: DataScope.Team,
    scopedMembersCount: 2,
    totalFollowedDevelopers: 5,
    totalSavedProjects: 3,
    totalSavedUnits: 6,
    recentActivitiesLast7Days: 9,
    members: [
      { userId: 'u-1', membershipId: 'm-1', fullName: 'Salma Mansour', email: 'salma@nile.eg', jobTitle: 'Team Leader', teamId: 't-1', teamName: 'East Cairo Team', dataScope: DataScope.Team, isCompanyOwner: false, followedDevelopersCount: 3, savedProjectsCount: 2, savedUnitsCount: 4, recentActivityCount: 6 },
      { userId: 'u-2', membershipId: 'm-2', fullName: 'Omar Tarek', email: 'omar@nile.eg', jobTitle: 'Broker', teamId: 't-1', teamName: 'East Cairo Team', dataScope: DataScope.Own, isCompanyOwner: false, followedDevelopersCount: 2, savedProjectsCount: 1, savedUnitsCount: 2, recentActivityCount: 3 },
    ],
    // Somebody who supervises a team sees the activity of the team.
    recentActivity: [
      { id: 1, userId: 'u-1', actorName: 'Salma', activityType: 'DEVELOPER_FOLLOWED', entityType: 'Developer', entityId: 'dev-1', summary: 'Followed developer Palm Crest Developments.', occurredAtUtc: '2026-12-21T10:00:00Z' },
    ],
  },
};

it('shows the brokerage home with its saved items, latest activity and the team in scope', async () => {
  vi.spyOn(brokerageApi, 'overview').mockResolvedValueOnce(SAMPLE_OVERVIEW);

  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  // The page holds on to the permissions call from the moment it loads, so a spy comes too late.
  queryClient.setQueryData(['my-permissions'], {
    dataScope: DataScope.Team,
    isCompanyOwner: false,
    effectivePermissions: ['marketplace.view', 'marketplace.saved.manage', 'company.profile.view', 'team.activity.view'],
  });
  render(
    <QueryClientProvider client={queryClient}>
      <LocaleProvider>
        <ToastProvider>
          <MemoryRouter>
            <BrokerageOverviewPage />
          </MemoryRouter>
        </ToastProvider>
      </LocaleProvider>
    </QueryClientProvider>,
  );

  const table = await screen.findByRole('region', { name: 'Your team' });
  expect(within(table).getByText('Omar Tarek')).toBeVisible();
  expect(await screen.findByText('saved items')).toBeVisible();
  expect(screen.getByText(/Followed developer Palm Crest Developments/)).toBeVisible();
});
