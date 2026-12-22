import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  admin,
  adminBoostPush,
  adminCommunities,
  platformAdminApi,
  SponsoredCampaignStatus,
  SponsoredTargetType,
  WebhookDeliveryStatus,
} from '@yallabroker/core';
import { LocaleProvider, ToastProvider } from '@yallabroker/ui';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AdminCampaignsPage } from './AdminCampaignsPage';
import { AdminModerationPage } from './AdminModerationPage';
import { AdminOverviewPage } from './AdminOverviewPage';
import { AdminSystemPage } from './AdminSystemPage';

vi.mock('../portal/permissions', () => ({
  usePermissions: () => ({
    can: () => true,
  }),
}));

afterEach(() => {
  vi.restoreAllMocks();
});

function renderAt(path: string, element: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <LocaleProvider>
      <ToastProvider>
        <QueryClientProvider client={qc}>
          <MemoryRouter initialEntries={[path]}>
            <Routes>
              <Route path={path} element={element} />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>
      </ToastProvider>
    </LocaleProvider>,
  );
}

describe('Phase 16 Platform Admin Control Center & Launch Boost', () => {
  it('renders live Platform Analytics KPIs and BR-06 Commercial Neutrality badge on AdminOverviewPage', async () => {
    vi.spyOn(platformAdminApi, 'analyticsOverview').mockResolvedValue({
      totalCompanies: 18,
      activeDevelopers: 6,
      activeBrokerages: 10,
      pendingCompanies: 2,
      underReviewCompanies: 0,
      suspendedCompanies: 0,
      platformVipBrokerages: 3,
      totalCompanyEmployees: 92,
      activeBrokers: 54,
      activePlatformAdmins: 3,
      publishedProjects: 14,
      draftProjects: 2,
      publishedUnits: 340,
      availableUnits: 215,
      reservedUnits: 60,
      soldUnits: 65,
      publishedPosts: 24,
      activeCommunities: 6,
      activeCampaigns: 2,
      scheduledCampaigns: 1,
      totalCampaignImpressions: 4250,
      totalCampaignClicks: 510,
      overallCampaignCtrPercent: 12,
      activeConversations: 9,
      aiActiveConversations: 6,
      humanActiveConversations: 2,
      waitingForHumanConversations: 1,
      totalLeads: 41,
      activeLeads: 22,
      totalDeals: 15,
      closedSoldDeals: 6,
      failedWebhooksDlqCount: 0,
      retryingWebhooksCount: 0,
      pendingOutboxCount: 0,
      failedOutboxCount: 0,
      last7DaysActivity: [
        { dateUtc: '2026-12-21', auditEventsCount: 32, adminActionsCount: 8 },
      ],
      generatedAtUtc: '2026-12-21T20:00:00Z',
    });
    vi.spyOn(admin, 'companies').mockResolvedValue({
      items: [],
      page: 1,
      pageSize: 5,
      totalCount: 0,
      hasNextPage: false,
    });

    renderAt('/admin', <AdminOverviewPage />);

    await waitFor(() => expect(screen.getByText('340')).toBeTruthy());
    expect(screen.getByText(/BR-06 Commercial Neutrality Enforced/i)).toBeTruthy();
    expect(screen.getByText(/6 developers · 10 brokerages \(3 VIP\)/i)).toBeTruthy();
  });

  it('renders Launch Boost campaigns with CTR, Pause action, and unified Anti-Spam quota', async () => {
    vi.spyOn(platformAdminApi, 'campaigns').mockResolvedValue({
      items: [
        {
          id: 'cmp-101',
          developerTenantId: 'dev-1',
          developerName: 'Palm Crest Developments',
          targetType: SponsoredTargetType.Project,
          targetId: 'proj-1',
          projectName: 'Palm Crest East',
          pinnedPostId: null,
          targetCommunityId: null,
          badgeLabelEn: 'Featured · New Launch',
          badgeLabelAr: 'مميز · إطلاق جديد',
          startsAtUtc: '2026-12-20T00:00:00Z',
          endsAtUtc: '2026-12-30T00:00:00Z',
          status: SponsoredCampaignStatus.Active,
          totalImpressions: 1000,
          totalClicks: 125,
          ctrPercent: 12.5,
          includedPushes: 2,
          includesPinnedPost: true,
          createdAtUtc: '2026-12-20T00:00:00Z',
        },
      ],
      page: 1,
      pageSize: 50,
      totalCount: 1,
      hasNextPage: false,
    });
    vi.spyOn(platformAdminApi, 'eligibleTargets').mockResolvedValue([]);
    vi.spyOn(adminCommunities, 'list').mockResolvedValue([]);
    vi.spyOn(adminBoostPush, 'quota').mockResolvedValue({
      dateUtc: '2026-12-21',
      dailyLimit: 1,
      usedToday: 0,
      remainingToday: 1,
      recentDispatches: [],
    });
    const statusSpy = vi.spyOn(platformAdminApi, 'updateCampaignStatus').mockResolvedValue({
      id: 'cmp-101',
      developerTenantId: 'dev-1',
      targetType: SponsoredTargetType.Project,
      targetId: 'proj-1',
      pinnedPostId: null,
      targetCommunityId: null,
      badgeLabelEn: 'Featured · New Launch',
      badgeLabelAr: 'مميز · إطلاق جديد',
      startsAtUtc: '2026-12-20T00:00:00Z',
      endsAtUtc: '2026-12-30T00:00:00Z',
      status: SponsoredCampaignStatus.Paused,
      totalImpressions: 1000,
      totalClicks: 125,
      createdAtUtc: '2026-12-20T00:00:00Z',
    });

    renderAt('/admin/campaigns', <AdminCampaignsPage />);

    await waitFor(() => expect(screen.getByText('Palm Crest East')).toBeTruthy());
    expect(screen.getByText('12.50%')).toBeTruthy();
    expect(screen.getByText('Paid by the customer: 2 pushes · a pinned community post (not pinned yet)')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /^Pause$/i }));
    await waitFor(() =>
      expect(statusSpy).toHaveBeenCalledWith('cmp-101', SponsoredCampaignStatus.Paused),
    );
  });

  it('moderates violating posts with mandatory audit reason on AdminModerationPage', async () => {
    vi.spyOn(platformAdminApi, 'moderationPosts').mockResolvedValue({
      items: [
        {
          postId: 'post-bad-1',
          developerTenantId: 'dev-1',
          developerName: 'Palm Crest Developments',
          projectId: null,
          projectName: null,
          title: 'Off-Policy Promo',
          body: 'Unauthorized external spam message',
          postType: 7,
          status: 2,
          visibilityMode: 1,
          publishedAtUtc: '2026-12-21T10:00:00Z',
        },
      ],
      page: 1,
      pageSize: 30,
      totalCount: 1,
      hasNextPage: false,
    });
    const removeSpy = vi.spyOn(platformAdminApi, 'removeViolatingPost').mockResolvedValue({
      id: 'mod-1',
      postId: 'post-bad-1',
      developerTenantId: 'dev-1',
      developerName: 'Palm Crest Developments',
      postTitle: 'Off-Policy Promo',
      reason: 'Violates community posting policy',
      moderatedByAdminId: 'adm-1',
      moderatedAtUtc: '2026-12-21T11:00:00Z',
    });

    renderAt('/admin/moderation', <AdminModerationPage />);

    await waitFor(() => expect(screen.getByText('Off-Policy Promo')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /Remove Violating Post/i }));
    fireEvent.change(screen.getByLabelText(/Mandatory Moderation Reason/i), {
      target: { value: 'Violates community posting policy' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Confirm Removal/i }));

    await waitFor(() =>
      expect(removeSpy).toHaveBeenCalledWith('post-bad-1', 'Violates community posting policy'),
    );
  });

  it('displays live System Health, replays DLQ webhooks, and renders immutable Audit Logs on AdminSystemPage', async () => {
    vi.spyOn(platformAdminApi, 'systemHealth').mockResolvedValue({
      overallStatus: 'Degraded',
      databaseHealthy: true,
      databaseProvider: 'SQL Server 2022 (RLS Enabled)',
      storageProvider: 'S3',
      hangfireEnabled: true,
      pendingOutboxMessages: 0,
      failedOutboxMessages: 0,
      deadLetterOutboxMessages: 0,
      processedOutboxLast24h: 120,
      failedWebhooksDlqCount: 1,
      retryingWebhooksCount: 0,
      totalWebhookDeliveries: 50,
      recurringJobs: [
        {
          id: 'marketplace-expire-sponsored-campaigns',
          cron: '* * * * *',
          lastExecutionUtc: null,
          nextExecutionUtc: null,
          lastState: 'Succeeded',
        },
      ],
      serverUtcNow: '2026-12-21T20:00:00Z',
    });
    vi.spyOn(platformAdminApi, 'webhooksDlq').mockResolvedValue({
      items: [
        {
          id: 'wh-dlq-77',
          developerTenantId: 'dev-1',
          developerName: 'Palm Crest Developments',
          eventId: 'evt-77',
          eventType: 'chat.message.created',
          conversationId: 'conv-1',
          correlationId: 'corr-77',
          targetUrl: 'https://ai.example.eg/hook',
          status: WebhookDeliveryStatus.DeadLetter,
          attemptCount: 5,
          maxAttempts: 5,
          lastHttpStatusCode: 503,
          lastLatencyMs: 2100,
          lastError: 'HTTP 503 Service Unavailable',
          nextRetryAtUtc: null,
          lastAttemptAtUtc: '2026-12-21T19:00:00Z',
          replayedCount: 0,
          createdAtUtc: '2026-12-21T18:00:00Z',
        },
      ],
      page: 1,
      pageSize: 25,
      totalCount: 1,
      hasNextPage: false,
    });
    const replaySpy = vi.spyOn(platformAdminApi, 'replayWebhook').mockResolvedValue({
      id: 'wh-dlq-77',
      developerTenantId: 'dev-1',
      developerName: 'Palm Crest Developments',
      eventId: 'evt-77',
      eventType: 'chat.message.created',
      conversationId: 'conv-1',
      correlationId: 'corr-77',
      targetUrl: 'https://ai.example.eg/hook',
      status: WebhookDeliveryStatus.Succeeded,
      attemptCount: 1,
      maxAttempts: 5,
      lastHttpStatusCode: 200,
      lastLatencyMs: 140,
      lastError: null,
      nextRetryAtUtc: null,
      lastAttemptAtUtc: '2026-12-21T20:01:00Z',
      replayedCount: 1,
      createdAtUtc: '2026-12-21T18:00:00Z',
    });
    vi.spyOn(platformAdminApi, 'settings').mockResolvedValue([
      {
        key: 'SponsoredPush.DailyLimit',
        value: '1',
        description: 'Anti-Spam daily push limit',
        updatedAtUtc: '2026-12-21T10:00:00Z',
        updatedByUserId: 'adm-1',
      },
    ]);
    vi.spyOn(platformAdminApi, 'auditLogs').mockResolvedValue({
      items: [
        {
          id: 501,
          userId: 'adm-1',
          tenantId: null,
          actorType: 3,
          action: 'SponsoredCampaign.Created',
          entityType: 'SponsoredCampaign',
          entityId: 'cmp-101',
          previousValuesJson: null,
          newValuesJson: null,
          timestampUtc: '2026-12-21T18:30:00Z',
          ipAddress: '127.0.0.1',
          correlationId: 'corr-501',
          operationResult: 1,
        },
      ],
      page: 1,
      pageSize: 30,
      totalCount: 1,
      hasNextPage: false,
    });

    renderAt('/admin/system', <AdminSystemPage />);

    await waitFor(() =>
      expect(screen.getByText('marketplace-expire-sponsored-campaigns')).toBeTruthy(),
    );
    expect(screen.getByText('SponsoredCampaign.Created')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Replay Delivery/i }));
    await waitFor(() => expect(replaySpy).toHaveBeenCalledWith('wh-dlq-77'));
  });
});
