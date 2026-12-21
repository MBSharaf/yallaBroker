import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { auth } from '@yallabroker/core';
import * as SecureStore from 'expo-secure-store';
import type { ReactNode } from 'react';
import { Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import ApplyScreen from '../src/app/apply';
import BrokerHomeTabScreen from '../src/app/(tabs)/broker-home';
import ChatTabScreen from '../src/app/(tabs)/chat';
import MarketplaceTabScreen from '../src/app/(tabs)/marketplace';
import NotificationsTabScreen from '../src/app/(tabs)/notifications';
import PipelineTabScreen from '../src/app/(tabs)/pipeline';
import RegisterLeadScreen from '../src/app/crm/register-lead';
import CilPreview from '../src/preview/Cils';
import SignInScreen from '../src/app/sign-in';
import { LocaleProvider } from '../src/session/locale';
import { SessionProvider, useSession } from '../src/session/session';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => ({}),
}));

const fetchMock = jest.fn<Promise<Response>, [string, RequestInit]>();
const json = (status: number, body: unknown) =>
  ({ ok: status < 400, status, json: () => Promise.resolve(body), text: () => Promise.resolve(JSON.stringify(body)) }) as Response;
const tokens = (name: string) => ({ requiresMfa: false, mfaChallengeToken: null, accessToken: `access-${name}`, refreshToken: `refresh-${name}`, user: null });
const headersOf = (call: number) => fetchMock.mock.calls[call]?.[1].headers as Record<string, string>;

function State() {
  const { ready, signedIn } = useSession();
  return <Text>{!ready ? 'loading' : signedIn ? 'signed in' : 'signed out'}</Text>;
}

async function open(children: ReactNode) {
  await render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { gcTime: 0 }, mutations: { gcTime: 0 } } })}>
        <LocaleProvider>
          <SessionProvider>
            <State />
            {children}
          </SessionProvider>
        </LocaleProvider>
      </QueryClientProvider>
    </SafeAreaProvider>,
  );
  await waitFor(() => expect(screen.queryByText('loading')).toBeNull());
}

beforeEach(async () => {
  fetchMock.mockReset();
  global.fetch = fetchMock as unknown as typeof fetch;
  await SecureStore.deleteItemAsync('yb-access-token');
  await SecureStore.deleteItemAsync('yb-refresh-token');
});

it('signs in as a phone and keeps the tokens in the secure store only', async () => {
  fetchMock.mockResolvedValueOnce(json(200, tokens('one')));
  await open(<SignInScreen />);
  await fireEvent.changeText(screen.getByLabelText('Email'), ' owner@example.com ');
  await fireEvent.changeText(screen.getByLabelText('Password'), 'Str0ng!Passw0rd');
  await fireEvent.press(screen.getByRole('button', { name: 'Sign In' }));

  await waitFor(() => expect(screen.getByText('signed in')).toBeTruthy());
  expect(await SecureStore.getItemAsync('yb-refresh-token')).toBe('refresh-one');
  expect(headersOf(0)).toMatchObject({ 'X-Client-Platform': 'ios', 'X-Device-Id': 'device-1' });
  expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1].body))).toMatchObject({ email: 'owner@example.com' });
});

it('asks for the second step when the account uses it', async () => {
  fetchMock.mockResolvedValueOnce(json(200, { ...tokens('x'), requiresMfa: true, mfaChallengeToken: 'challenge', accessToken: null }));
  await open(<SignInScreen />);
  await fireEvent.changeText(screen.getByLabelText('Email'), 'owner@example.com');
  await fireEvent.changeText(screen.getByLabelText('Password'), 'Str0ng!Passw0rd');
  await fireEvent.press(screen.getByRole('button', { name: 'Sign In' }));
  expect(await screen.findByLabelText('6-digit code')).toBeTruthy();
  expect(screen.getByText('signed out')).toBeTruthy();
});

it('renews an expired token once for requests that fail together', async () => {
  await SecureStore.setItemAsync('yb-access-token', 'old');
  await SecureStore.setItemAsync('yb-refresh-token', 'refresh-old');
  await open(null);
  fetchMock.mockImplementation((url, init) => {
    if (url.endsWith('/auth/refresh')) return Promise.resolve(json(200, tokens('new')));
    const fresh = (init.headers as Record<string, string>).Authorization === 'Bearer access-new';
    return Promise.resolve(fresh ? json(200, []) : json(401, { errorCode: 'UNAUTHENTICATED' }));
  });
  await Promise.all([auth.sessions(), auth.loginActivity()]);
  expect(fetchMock.mock.calls.filter(([url]) => url.endsWith('/auth/refresh'))).toHaveLength(1);
});

it('wipes the phone when the session was ended remotely', async () => {
  await SecureStore.setItemAsync('yb-access-token', 'old');
  await SecureStore.setItemAsync('yb-refresh-token', 'refresh-old');
  await open(null);
  expect(screen.getByText('signed in')).toBeTruthy();
  fetchMock.mockResolvedValue(json(401, { errorCode: 'UNAUTHENTICATED' }));
  await act(() => expect(auth.sessions()).rejects.toMatchObject({ code: 'UNAUTHENTICATED' }));
  await waitFor(() => expect(screen.getByText('signed out')).toBeTruthy());
  expect(await SecureStore.getItemAsync('yb-access-token')).toBeNull();
  expect(await SecureStore.getItemAsync('yb-refresh-token')).toBeNull();
});

it('checks the application before sending it, and asks brokerages for GOEIC', async () => {
  await open(<ApplyScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Brokerage Company' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
  expect(screen.getByLabelText('GOEIC Registry No.')).toBeTruthy();
  expect(screen.getAllByText('This field is required.')).toHaveLength(10);
  expect(fetchMock).not.toHaveBeenCalled();
});

it('switches to Arabic at once', async () => {
  await open(<SignInScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'العربية' }));
  expect(screen.getByLabelText('البريد الإلكتروني')).toBeTruthy();
  expect(await SecureStore.getItemAsync('yb-locale')).toBe('ar');
  await fireEvent.press(screen.getByRole('button', { name: 'English' }));
});

it('locks a CIL in one tap and shows its certificate', async () => {
  await open(<CilPreview />);
  await fireEvent.press(screen.getByRole('button', { name: 'Lock CIL' }));
  expect(screen.getByText('CIL Timestamp Locked')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Share Certificate' })).toBeTruthy();
});

it('renders Marketplace with VIP badge and Summary Only project card on mobile', async () => {
  await SecureStore.setItemAsync('yb-access-token', 'access-mkt');
  await SecureStore.setItemAsync('yb-refresh-token', 'refresh-mkt');
  fetchMock.mockImplementation((url) => {
    if (url.includes('/marketplace/overview')) {
      return Promise.resolve(json(200, {
        isPlatformVip: true,
        featuredSlots: [],
        communities: [],
        latestOffers: [],
        latestProjects: [],
        latestFeed: [],
      }));
    }
    if (url.includes('/marketplace/projects')) {
      return Promise.resolve(json(200, {
        items: [{
          id: 'proj-summary-1',
          developerId: 'dev-1',
          developerName: 'Palm Oasis Developments',
          name: 'Nile Summary Tower',
          type: 1,
          city: 'Cairo',
          district: 'New Capital',
          deliveryYear: 2028,
          coverImageUrl: null,
          fromPrice: 5200000,
          currencyCode: 'EGP',
          availableUnitsCount: null,
          isSummaryOnly: true,
          isPrivateVipAccess: false,
          isEarlyAccessActive: false,
          earlyAccessEndsAtUtc: null,
          publishedAtUtc: '2026-12-20T00:00:00Z',
          updatedAtUtc: '2026-12-21T00:00:00Z',
        }],
        page: 1,
        pageSize: 20,
        totalCount: 1,
      }));
    }
    if (url.includes('/marketplace/saved')) {
      return Promise.resolve(json(200, { projects: [], units: [] }));
    }
    return Promise.resolve(json(200, {}));
  });

  await open(<MarketplaceTabScreen />);
  await waitFor(() => expect(screen.getByText('Verified VIP Brokerage')).toBeTruthy());
  await waitFor(() => expect(screen.getByText('Nile Summary Tower')).toBeTruthy());
  expect(screen.getByText('Summary Only')).toBeTruthy();
});

it('renders VIP Early Access notification on mobile and navigates via Deep Link', async () => {
  const { router } = jest.requireMock('expo-router') as { router: { push: jest.Mock } };
  router.push.mockClear();
  await SecureStore.setItemAsync('yb-access-token', 'access-ntf');
  await SecureStore.setItemAsync('yb-refresh-token', 'refresh-ntf');
  fetchMock.mockImplementation((url, init) => {
    if (url.includes('/auth/me')) {
      return Promise.resolve(json(200, {
        userId: 'u-1',
        email: 'broker@example.eg',
        fullName: 'Broker',
        actorType: 1,
        companyId: 'c-1',
        companyName: 'Nile Brok',
        companyType: 2,
        companyStatus: 3,
        isPlatformVip: true,
        isCompanyOwner: true,
        platformRole: null,
        mfaEnabled: false,
        emailConfirmed: true,
      }));
    }
    if (url.includes('/notifications/ntf-1/read') && init.method === 'POST') {
      return Promise.resolve(json(204, {}));
    }
    if (url.includes('/notifications')) {
      return Promise.resolve(json(200, {
        items: [{
          id: 'ntf-1',
          type: 7,
          priority: 2,
          titleEn: '⚡ VIP Early Access: Nile Pearl',
          titleAr: '⚡ إطلاق مبكر VIP: لؤلؤة النيل',
          bodyEn: '24h exclusive window.',
          bodyAr: 'حصرية لمدة 24 ساعة.',
          deepLink: '/portal/marketplace/projects/proj-pearl-1',
          entityType: 'Project',
          entityId: 'proj-pearl-1',
          sourceDeveloperTenantId: 'dev-1',
          isRead: false,
          readAtUtc: null,
          createdAtUtc: '2026-12-21T10:00:00Z',
        }],
        page: 1,
        pageSize: 25,
        totalCount: 1,
        unreadCount: 1,
      }));
    }
    return Promise.resolve(json(200, {}));
  });

  await open(<NotificationsTabScreen />);
  await waitFor(() => expect(screen.getByText('⚡ VIP Early Access: Nile Pearl')).toBeTruthy());
  expect(screen.getByText('⚡ VIP Early Access')).toBeTruthy();

  await fireEvent.press(screen.getByRole('button', { name: 'View details' }));
  await waitFor(() => expect(router.push).toHaveBeenCalledWith('/marketplace/project/proj-pearl-1'));
});

it('renders Broker Mobile Home with VIP badge, real KPIs and team supervision pulse', async () => {
  await SecureStore.setItemAsync('yb-access-token', 'access-brk');
  await SecureStore.setItemAsync('yb-refresh-token', 'refresh-brk');
  fetchMock.mockImplementation((url) => {
    if (url.includes('/brokerage/overview')) {
      return Promise.resolve(json(200, {
        companyId: 'c-brk',
        companyName: 'Nile Horizon Properties',
        isPlatformVip: true,
        verifiedAtUtc: '2026-12-01T00:00:00Z',
        effectiveDataScope: 2,
        canViewTeamActivity: true,
        myFollowedDevelopersCount: 3,
        totalApprovedDevelopers: 9,
        totalProjectsDiscovered: 18,
        activeOffersCount: 4,
        mySavedProjectsCount: 2,
        mySavedUnitsCount: 3,
        unreadNotificationsCount: 1,
        myLeadsCount: 0,
        myDealsCount: 0,
        myConversationsCount: 0,
        followedDevelopers: [{ developerId: 'dev-1', developerName: 'Palm Crest Developments', countryCode: 'EG', followedAtUtc: '2026-12-20T00:00:00Z' }],
        latestNotifications: [],
        myRecentActivity: [{ id: 1, userId: 'u-1', actorName: 'Salma', activityType: 'ITEM_SAVED', entityType: 'Project', entityId: 'p-1', summary: 'Saved project to personal bookmarks.', occurredAtUtc: '2026-12-21T10:00:00Z' }],
        teamSummary: {
          appliedDataScope: 2,
          scopedMembersCount: 2,
          totalFollowedDevelopers: 5,
          totalSavedProjects: 3,
          totalSavedUnits: 4,
          recentActivitiesLast7Days: 7,
          members: [{ userId: 'u-2', membershipId: 'm-2', fullName: 'Omar Tarek', email: 'o@n.eg', jobTitle: 'Broker', teamId: 't-1', teamName: 'East Cairo', dataScope: 1, isCompanyOwner: false, followedDevelopersCount: 2, savedProjectsCount: 1, savedUnitsCount: 1, recentActivityCount: 4 }],
          recentActivity: [],
        },
      }));
    }
    return Promise.resolve(json(200, {}));
  });

  await open(<BrokerHomeTabScreen />);
  await waitFor(() => expect(screen.getAllByText('Nile Horizon Properties').length).toBeGreaterThanOrEqual(2));
  expect(screen.getByText('Verified VIP Brokerage')).toBeTruthy();
  expect(screen.getByText('Team Activity Overview')).toBeTruthy();
  expect(screen.getByText('Omar Tarek · East Cairo')).toBeTruthy();
});

it('renders Mobile Chat tab for Developer with live AI pulse and 1-tap Human Takeover', async () => {
  await SecureStore.setItemAsync('yb-access-token', 'access-dev');
  await SecureStore.setItemAsync('yb-refresh-token', 'refresh-dev');
  const { router } = jest.requireMock('expo-router') as { router: { push: jest.Mock } };
  router.push.mockClear();

  fetchMock.mockImplementation((url, init) => {
    if (url.includes('/auth/me')) {
      return Promise.resolve(json(200, {
        userId: 'u-dev',
        tenantId: 't-dev',
        companyType: 1,
        companyName: 'Palm Crest Developments',
        fullName: 'Karim Mansour',
        email: 'karim@palmcrest.eg',
        isPlatformVip: false,
      }));
    }
    if (url.includes('/chat/developer/dashboard')) {
      return Promise.resolve(json(200, {
        kpis: { totalConversations: 5, newLast24Hours: 2, aiActiveCount: 3, waitingForHumanCount: 1, humanActiveCount: 1, closedCount: 0, archivedCount: 0 },
        isAiAgentEnabled: true,
        useBuiltInSandbox: true,
        assistantDisplayNameEn: 'Palm Crest AI Assistant',
        assistantDisplayNameAr: 'مساعد بالم كريست الذكي',
        webhookSucceededLast24h: 18,
        webhookRetryingCount: 0,
        webhookDeadLetterCount: 0,
        attentionQueue: [],
      }));
    }
    if (url.includes('/chat/conversations/conv-mob-1/takeover') && init.method === 'POST') {
      return Promise.resolve(json(200, { id: 'conv-mob-1', state: 3, activeHumanDisplayName: 'Karim Mansour' }));
    }
    if (url.includes('/chat/conversations')) {
      return Promise.resolve(json(200, {
        items: [{
          id: 'conv-mob-1',
          developerTenantId: 't-dev',
          developerName: 'Palm Crest Developments',
          brokerageTenantId: 't-brk',
          brokerageName: 'Nile Horizon Properties',
          brokerUserId: 'u-brk',
          brokerDisplayName: 'Salma Adel',
          contextProjectId: 'p-1',
          contextProjectName: 'Palm Lagoon',
          contextUnitId: null,
          contextUnitCode: null,
          state: 2,
          assistantDisplayNameEn: 'Palm Crest AI Assistant',
          assistantDisplayNameAr: 'مساعد بالم كريست الذكي',
          activeHumanEmployeeId: null,
          activeHumanDisplayName: null,
          takeoverStartedAtUtc: null,
          takeoverEndedAtUtc: null,
          escalationReason: 'Needs installment plan',
          lastMessagePreview: 'Can a sales advisor help?',
          lastMessageAtUtc: '2026-12-21T12:00:00Z',
          unreadCount: 1,
          rowVersion: 'AQ==',
        }],
        totalCount: 1,
        page: 1,
        pageSize: 30,
      }));
    }
    return Promise.resolve(json(200, {}));
  });

  await open(<ChatTabScreen />);
  await waitFor(() => expect(screen.getByText('Nile Horizon Properties · Salma Adel')).toBeTruthy());
  expect(screen.getByText('Waiting for Human')).toBeTruthy();

  await fireEvent.press(screen.getByRole('button', { name: 'Take over from AI' }));
  await waitFor(() => expect(router.push).toHaveBeenCalledWith('/chat/conv-mob-1'));
});

it('renders Mobile My Business Pipeline and issues an immutable CIL Timestamp Receipt', async () => {
  await SecureStore.setItemAsync('yb-access-token', 'access-crm');
  await SecureStore.setItemAsync('yb-refresh-token', 'refresh-crm');

  fetchMock.mockImplementation((url, init) => {
    if (url.includes('/auth/me')) {
      return Promise.resolve(json(200, {
        userId: 'u-brk-1',
        tenantId: 't-brk-1',
        companyType: 2,
        companyName: 'Nile Horizon Properties',
        fullName: 'Salma Adel',
        email: 'salma@nilehorizon.eg',
        isPlatformVip: true,
      }));
    }
    if (url.includes('/crm/pipeline')) {
      return Promise.resolve(json(200, {
        totalLeads: 2,
        pendingLeads: 1,
        acceptedLeads: 1,
        totalDeals: 1,
        activeDeals: 1,
        reservedOrContractedDeals: 1,
        soldDeals: 0,
        totalSoldValue: 0,
        leads: {
          items: [{
            id: 'lead-mob-1',
            referenceCode: 'CIL-20261221-MOB001',
            developerTenantId: 'dev-1',
            developerName: 'Palm Crest Developments',
            brokerageTenantId: 't-brk-1',
            brokerageName: 'Nile Horizon Properties',
            brokerUserId: 'u-brk-1',
            brokerDisplayName: 'Salma Adel',
            projectId: 'proj-1',
            projectName: 'Palm Lagoon',
            unitId: null,
            unitCode: 'PL-101',
            customerFullName: 'Sherif El-Masry',
            customerPhone: '+201001234567',
            customerEmail: null,
            customerBudget: 7200000,
            currencyCode: 'EGP',
            leadSource: 'Mobile CIL',
            submittedAtUtc: '2026-12-21T12:00:00Z',
            status: 3,
            canBrokerEditCoreFields: false,
            rejectionReason: null,
            updateRequestMessage: null,
            assignedEmployeeUserId: null,
            assignedEmployeeDisplayName: null,
            convertedDealId: null,
            lastNotePreview: null,
            lastActivityAtUtc: '2026-12-21T12:00:00Z',
            rowVersion: 'AQ==',
          }],
          page: 1,
          pageSize: 30,
          totalCount: 1,
          hasNextPage: false,
        },
        deals: { items: [], page: 1, pageSize: 30, totalCount: 0, hasNextPage: false },
      }));
    }
    if (url.includes('/marketplace/developers')) {
      return Promise.resolve(json(200, {
        items: [{ id: 'dev-1', name: 'Palm Crest Developments', countryCode: 'EG', about: null, website: null, logoUrl: null, visibleProjectsCount: 3, activeOffersCount: 1 }],
        page: 1,
        pageSize: 30,
        totalCount: 1,
      }));
    }
    if (url.includes('/marketplace/projects')) {
      return Promise.resolve(json(200, {
        items: [{ id: 'proj-1', developerId: 'dev-1', developerName: 'Palm Crest Developments', name: 'Palm Lagoon', type: 1, city: 'Cairo', district: 'New Capital' }],
        page: 1,
        pageSize: 30,
        totalCount: 1,
      }));
    }
    if (url.includes('/crm/leads') && init.method === 'POST') {
      return Promise.resolve(json(201, {
        leadId: 'lead-mob-2',
        referenceCode: 'CIL-20261221-CERT99',
        submittedAtUtc: '2026-12-21T14:00:00Z',
        developerName: 'Palm Crest Developments',
        projectName: 'Palm Lagoon',
        unitCode: null,
        brokerageName: 'Nile Horizon Properties',
        brokerDisplayName: 'Salma Adel',
        customerFullName: 'Hossam Fathy',
        status: 1,
      }));
    }
    return Promise.resolve(json(200, {}));
  });

  await open(<PipelineTabScreen />);
  await waitFor(() => expect(screen.getByText('CIL-20261221-MOB001')).toBeTruthy());
  expect(screen.getByText('Sherif El-Masry')).toBeTruthy();

  await open(<RegisterLeadScreen />);
  await waitFor(() => expect(screen.getByText('Palm Crest Developments')).toBeTruthy());
  await fireEvent.press(screen.getByText('Palm Crest Developments'));
  await waitFor(() => expect(screen.getByText('Palm Lagoon')).toBeTruthy());
  await fireEvent.press(screen.getByText('Palm Lagoon'));
  await fireEvent.changeText(screen.getByLabelText('Customer Full Name *'), 'Hossam Fathy');
  await fireEvent.changeText(screen.getByLabelText('Customer Phone *'), '+201009998877');
  await fireEvent.press(screen.getByRole('button', { name: 'Submit & Issue CIL Receipt' }));
  await waitFor(() => expect(screen.getByText('CIL-20261221-CERT99')).toBeTruthy());
  expect(screen.getByText('Certified Timestamp Receipt')).toBeTruthy();
});
