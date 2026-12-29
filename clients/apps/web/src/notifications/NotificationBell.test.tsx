import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { notificationsApi, NotificationPriority, NotificationType, type NotificationPageResponse } from '@yallabroker/core';
import { LocaleProvider, ToastProvider } from '@yallabroker/ui';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import { NotificationBell } from './NotificationBell';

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

it('drops a window from the bell, marks one as read and links to all of them', async () => {
  localStorage.setItem('yb-locale', 'en');
  vi.spyOn(notificationsApi, 'unreadCount').mockResolvedValue({ unreadCount: 1 });
  vi.spyOn(notificationsApi, 'list').mockResolvedValue(SAMPLE_PAGE);
  const markRead = vi.spyOn(notificationsApi, 'markRead').mockResolvedValue(undefined as never);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <LocaleProvider>
        <ToastProvider>
          <MemoryRouter>
            <NotificationBell label="Notifications" />
          </MemoryRouter>
        </ToastProvider>
      </LocaleProvider>
    </QueryClientProvider>,
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Notifications: 1' }));
  expect(await screen.findByText('Featured Launch: Capital Business Hub')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'View all' })).toHaveAttribute('href', '/notifications');
  fireEvent.click(screen.getByRole('button', { name: 'Mark as read' }));
  await waitFor(() => expect(markRead).toHaveBeenCalledWith('ntf-vip-1'));
});
