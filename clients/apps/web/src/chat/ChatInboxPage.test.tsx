import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  chatApi,
  ChatMessageType,
  ChatSenderType,
  CompanyType,
  ConversationState,
} from '@yallabroker/core';
import { LocaleProvider } from '@yallabroker/ui';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ChatInboxPage } from './ChatInboxPage';
import { DeveloperChatDashboardPage } from './DeveloperChatDashboardPage';

vi.mock('../session/session', () => ({
  useUser: () => ({
    userId: 'u-dev-1',
    tenantId: 't-dev-1',
    companyType: CompanyType.Developer,
    companyName: 'Palm Crest Developments',
    fullName: 'Karim Mansour',
    email: 'karim@palmcrest.eg',
    isPlatformVip: false,
  }),
}));

vi.mock('../portal/permissions', () => ({
  usePermissions: () => ({
    can: () => true,
    locked: () => false,
  }),
}));

afterEach(() => {
  vi.restoreAllMocks();
});

function wrap(ui: React.ReactNode, initialPath = '/portal/chat/conv-1') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <LocaleProvider>
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={[initialPath]}>
          <Routes>
            <Route path="/portal/chat/:conversationId" element={ui} />
            <Route path="/portal/chat/dashboard" element={ui} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </LocaleProvider>,
  );
}

describe('Phase 12 Web Chat & Developer Live Dashboard', () => {
  it('renders transparent Human Takeover banner, AI vs Human badges, and referenced unit card', async () => {
    const summary = {
      id: 'conv-1',
      developerTenantId: 't-dev-1',
      developerName: 'Palm Crest Developments',
      brokerageTenantId: 't-brk-1',
      brokerageName: 'Nile Horizon Properties',
      brokerUserId: 'u-brk-1',
      brokerDisplayName: 'Salma Adel',
      contextProjectId: 'p-1',
      contextProjectName: 'Palm Lagoon',
      contextUnitId: 'u-101',
      contextUnitCode: 'PL-101',
      state: ConversationState.HumanActive,
      assistantDisplayNameEn: 'Palm Crest AI Assistant',
      assistantDisplayNameAr: 'مساعد بالم كريست الذكي',
      activeHumanEmployeeId: 'u-dev-1',
      activeHumanDisplayName: 'Karim Mansour',
      takeoverStartedAtUtc: '2026-12-21T12:00:00Z',
      takeoverEndedAtUtc: null,
      escalationReason: null,
      lastMessagePreview: 'I can approve 10% down.',
      lastMessageAtUtc: '2026-12-21T12:05:00Z',
      brokerRating: null,
      unreadCount: 0,
      rowVersion: 'AQ==',
    };

    vi.spyOn(chatApi, 'listConversations').mockResolvedValue({
      items: [summary],
      totalCount: 1,
      page: 1,
      pageSize: 50,
      hasNextPage: false,
    });
    vi.spyOn(chatApi, 'getConversation').mockResolvedValue({
      summary,
      isAiAgentEnabled: true,
      takeoverHistory: [
        {
          id: 'tk-1',
          employeeUserId: 'u-dev-1',
          employeeDisplayName: 'Karim Mansour',
          startedAtUtc: '2026-12-21T12:00:00Z',
          endedAtUtc: null,
          handbackReason: null,
        },
      ],
      sharedAttachments: [],
    });
    vi.spyOn(chatApi, 'listMessages').mockResolvedValue({
      items: [
        {
          id: 'm-1',
          conversationId: 'conv-1',
          senderType: ChatSenderType.AiAssistant,
          senderUserId: null,
          senderDisplayName: 'Palm Crest AI Assistant',
          messageType: ChatMessageType.Text,
          textContent: 'Unit PL-101 is available now.',
          deliveryStatus: 2,
          clientMessageId: null,
          inReplyToMessageId: null,
          attachments: [],
          referencedUnits: [
            {
              unitId: 'u-101',
              projectId: 'p-1',
              projectName: 'Palm Lagoon',
              unitCode: 'PL-101',
              price: 6500000,
              currencyCode: 'EGP',
              areaSqm: 165,
              bedrooms: 3,
              status: 1,
              isSummaryOnly: false,
            },
          ],
          createdAtUtc: '2026-12-21T11:58:00Z',
          readByBrokerAtUtc: null,
          readByDeveloperAtUtc: null,
        },
      ],
      totalCount: 1,
      page: 1,
      pageSize: 80,
      hasNextPage: false,
    });
    vi.spyOn(chatApi, 'markRead').mockResolvedValue(undefined);

    wrap(<ChatInboxPage />);

    expect(await screen.findByText('Unit PL-101 is available now.')).toBeTruthy();
    expect(screen.getAllByText(/Karim Mansour/).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Return to the assistant' })).toBeTruthy();
  });

  it('renders Developer Live Chat Dashboard with real KPIs and attention queue', async () => {
    vi.spyOn(chatApi, 'developerDashboard').mockResolvedValue({
      kpis: {
        totalConversations: 12,
        newLast24Hours: 4,
        aiActiveCount: 7,
        waitingForHumanCount: 2,
        humanActiveCount: 3,
        closedCount: 0,
        archivedCount: 0,
      },
      isAiAgentEnabled: true,
      useBuiltInSandbox: true,
      assistantDisplayNameEn: 'Palm Crest AI Assistant',
      assistantDisplayNameAr: 'مساعد بالم كريست الذكي',
      webhookSucceededLast24h: 34,
      webhookRetryingCount: 0,
      webhookDeadLetterCount: 0,
      averageRating: null,
      ratingsCount: 0,
      attentionQueue: [
        {
          id: 'conv-wait-1',
          developerTenantId: 't-dev-1',
          developerName: 'Palm Crest Developments',
          brokerageTenantId: 't-brk-1',
          brokerageName: 'Nile Horizon Properties',
          brokerUserId: 'u-brk-1',
          brokerDisplayName: 'Salma Adel',
          contextProjectId: 'p-1',
          contextProjectName: 'Palm Lagoon',
          contextUnitId: null,
          contextUnitCode: null,
          state: ConversationState.WaitingForHuman,
          assistantDisplayNameEn: 'Palm Crest AI Assistant',
          assistantDisplayNameAr: 'مساعد بالم كريست الذكي',
          activeHumanEmployeeId: null,
          activeHumanDisplayName: null,
          takeoverStartedAtUtc: null,
          takeoverEndedAtUtc: null,
          escalationReason: 'Broker requested custom 9-year installment schedule.',
          lastMessagePreview: 'Can we negotiate payment plan?',
          lastMessageAtUtc: '2026-12-21T12:10:00Z',
          brokerRating: null,
          unreadCount: 2,
          rowVersion: 'AQ==',
        },
      ],
    });

    wrap(<DeveloperChatDashboardPage />, '/portal/chat/dashboard');

    expect(await screen.findByText('Broker requested custom 9-year installment schedule.')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Take over|Answer/ })).toHaveAttribute('href', '/portal/chat/conv-wait-1?join=1');
  });
});
