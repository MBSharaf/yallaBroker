import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  ActorType,
  auth,
  CompanyStatus,
  CompanyType,
  notificationsApi,
  NotificationPriority,
  NotificationType,
  team,
  type CurrentUser,
  type NotificationPageResponse,
} from '@yallabroker/core';
import { LocaleProvider, ToastProvider } from '@yallabroker/ui';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import { NotificationsPage } from './NotificationsPage';

afterEach(() => vi.restoreAllMocks());

const SAMPLE_PAGE: NotificationPageResponse = {
  items: [
    {
      id: 'ntf-vip-1',
      type: NotificationType.VipEarlyAccess,
      priority: NotificationPriority.High,
      titleEn: '⚡ VIP Early Access: Palm Residence',
      titleAr: '⚡ إطلاق مبكر VIP: بالم ريزيدنس',
      bodyEn: '24h exclusive window before public release.',
      bodyAr: 'حصرية لمدة 24 ساعة قبل السوق العام.',
      deepLink: '/portal/marketplace/projects/proj-1',
      entityType: 'Project',
      entityId: 'proj-1',
      sourceDeveloperTenantId: 'dev-1',
      isRead: false,
      readAtUtc: null,
      createdAtUtc: '2026-12-21T10:00:00Z',
    },
    {
      id: 'ntf-boost-1',
      type: NotificationType.SponsoredLaunchBoost,
      priority: NotificationPriority.High,
      titleEn: 'Featured Launch: Capital Business Hub',
      titleAr: 'إطلاق مميز: مركز أعمال العاصمة',
      bodyEn: 'Tap to view live availability.',
      bodyAr: 'اضغط لعرض التوفر الآن.',
      deepLink: '/portal/marketplace/projects/proj-2',
      entityType: 'Project',
      entityId: 'proj-2',
      sourceDeveloperTenantId: 'dev-2',
      isRead: true,
      readAtUtc: '2026-12-21T11:00:00Z',
      createdAtUtc: '2026-12-21T09:00:00Z',
    },
  ],
  page: 1,
  pageSize: 25,
  totalCount: 2,
  unreadCount: 1,
};

const MOCK_USER: CurrentUser = {
  userId: 'user-1',
  email: 'broker@example.eg',
  fullName: 'Karim Broker',
  actorType: ActorType.CompanyEmployee,
  companyId: 'comp-1',
  companyName: 'Nile Brokerage',
  companyType: CompanyType.Brokerage,
  companyStatus: CompanyStatus.Approved,
  isPlatformVip: true,
  isCompanyOwner: true,
  platformRole: null,
  mfaEnabled: false,
  emailConfirmed: true,
};

function UserOutlet() {
  return <Outlet context={MOCK_USER} />;
}

it('renders VIP Early Access and Launch Boost alerts and marks all read', async () => {
  vi.spyOn(auth, 'me').mockResolvedValueOnce(MOCK_USER);
  vi.spyOn(team, 'myPermissions').mockResolvedValueOnce({
    dataScope: 3,
    isCompanyOwner: true,
    effectivePermissions: ['marketplace.view', 'marketplace.follow.manage'],
  });
  vi.spyOn(notificationsApi, 'list').mockResolvedValue(SAMPLE_PAGE);
  const markAllSpy = vi.spyOn(notificationsApi, 'markAllRead').mockResolvedValueOnce({ markedRead: 1 });

  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <LocaleProvider>
        <ToastProvider>
          <MemoryRouter initialEntries={['/notifications']}>
            <Routes>
              <Route element={<UserOutlet />}>
                <Route path="/notifications" element={<NotificationsPage />} />
              </Route>
            </Routes>
          </MemoryRouter>
        </ToastProvider>
      </LocaleProvider>
    </QueryClientProvider>,
  );

  await waitFor(() => expect(screen.getByText('⚡ VIP Early Access: Palm Residence')).toBeVisible());
  expect(screen.getByText('Featured Launch: Capital Business Hub')).toBeVisible();
  expect(screen.getByText('⚡ VIP Early Access')).toBeVisible();
  expect(screen.getByText('Featured Launch Boost')).toBeVisible();

  fireEvent.click(screen.getByRole('button', { name: /Mark all read/i }));
  await waitFor(() => expect(markAllSpy).toHaveBeenCalledTimes(1));
});
