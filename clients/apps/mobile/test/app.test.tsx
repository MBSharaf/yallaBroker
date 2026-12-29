import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, configure, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { auth, CommissionStatus } from '@yallabroker/core';
import { commissionsCopy, crmCopy, notificationsCopy, platformAdminCopy } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import type { ReactNode } from 'react';
import { Linking, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import ApplyScreen from '../src/app/apply';
import PlansScreen from '../src/app/plans';
import BrokerHomeTabScreen from '../src/app/(tabs)/broker-home';
import ChatTabScreen from '../src/app/(tabs)/chat';
import MarketplaceTabScreen from '../src/app/(tabs)/marketplace';
import NotificationsTabScreen from '../src/app/(tabs)/notifications';
import PipelineTabScreen from '../src/app/(tabs)/pipeline';
import RegisterLeadScreen from '../src/app/crm/register-lead';
import MobileCommissionsScreen from '../src/app/commissions/index';
import MobileKnowledgeScreen from '../src/app/knowledge/index';
import MobileReportsScreen from '../src/app/reports/index';
import AdminBoostTabScreen from '../src/app/(tabs)/admin-boost';
import VerificationTabScreen from '../src/app/(tabs)/verification';
import CilPreview from '../src/preview/Cils';
import SignInScreen from '../src/app/sign-in';
import { LocaleProvider } from '../src/session/locale';
import { SessionProvider, useSession } from '../src/session/session';
import { EVERY_PERMISSION } from './permissions';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useIsFocused: () => true,
  useLocalSearchParams: () => ({}),
}));

// The first screen of a run compiles its modules, which can take more than the default second.
configure({ asyncUtilTimeout: 4_000 });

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
  // The screens hide what the employee may not do. Here they may do everything.
  global.fetch = ((url: string, init: RequestInit) =>
    url.endsWith('/team/my-permissions') ? Promise.resolve(json(200, { effectivePermissions: EVERY_PERMISSION, isCompanyOwner: true })) : fetchMock(url, init)) as unknown as typeof fetch;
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
  expect(screen.getByLabelText('الإيميل')).toBeTruthy();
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

it('counts one view of a sponsored project, and a click when it is opened', async () => {
  await SecureStore.setItemAsync('yb-access-token', 'access-mkt');
  await SecureStore.setItemAsync('yb-refresh-token', 'refresh-mkt');
  const slot = {
    campaignId: 'camp-1',
    targetType: 1,
    badgeLabelEn: 'Featured',
    badgeLabelAr: 'مميز',
    endsAtUtc: '2027-01-01T00:00:00Z',
    project: { id: 'proj-1', name: 'Palm Heights', developerName: 'Palm Oasis', district: 'New Capital' },
  };
  fetchMock.mockImplementation((url) => {
    if (url.includes('/marketplace/overview')) {
      return Promise.resolve(json(200, { isPlatformVip: false, featuredSlots: [slot] }));
    }
    return Promise.resolve(json(200, { items: [], projects: [], units: [], page: 1, pageSize: 20, totalCount: 0 }));
  });
  const sent = (action: string) =>
    fetchMock.mock.calls.filter(([url]) => url.endsWith(`/marketplace/sponsored/camp-1/${action}`)).length;

  await open(<MarketplaceTabScreen />);
  await waitFor(() => expect(screen.getByText('Palm Heights')).toBeTruthy());
  await waitFor(() => expect(sent('impression')).toBe(1));

  await fireEvent.press(screen.getByText('Developers'));
  await fireEvent.press(screen.getByText('Projects'));
  await fireEvent.press(screen.getByText('Open Project'));
  await waitFor(() => expect(sent('click')).toBe(1));
  expect(sent('impression')).toBe(1);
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
  expect(screen.getByText(notificationsCopy.en.badges.vipEarlyAccess)).toBeTruthy();

  await fireEvent.press(screen.getByRole('button', { name: 'View details: ⚡ VIP Early Access: Nile Pearl' }));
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
    if (url.includes('/marketplace/projects')) return Promise.resolve(json(200, { items: [{ id: 'p-9', name: 'Zayed Heights', district: 'Sheikh Zayed', city: 'Giza', fromPrice: 6_180_000, coverImageUrl: null }], totalCount: 1, page: 1, pageSize: 1 }));
    if (url.includes('/auth/me')) return Promise.resolve(json(200, { userId: 'u-brk', companyId: 'c-brk', companyName: 'Nile Horizon Properties', companyType: 2, companyStatus: 3, permissions: [] }));
    if (url.includes('/my-permissions')) return Promise.resolve(json(200, { dataScope: 1, isCompanyOwner: true, effectivePermissions: ['billing.manage'] }));
    if (url.includes('/billing/usage')) {
      return Promise.resolve(json(200, { planCode: 'BRK_FREE', hasPaidPlan: false, maxSeats: 5, maxProjects: null, monthlyAiMessages: null, aiMessagesUsedThisMonth: 0, purchasedAiMessages: 0, worksUntilUtc: null, isStopped: false, state: 4, usedSeats: 2, usedProjects: 0 }));
    }
    if (url.includes('/billing/subscription')) return Promise.resolve(json(200, null));
    return Promise.resolve(json(200, {}));
  });

  await open(<BrokerHomeTabScreen />);
  await waitFor(() => expect(screen.getByText('Nile Horizon Properties')).toBeTruthy());
  // The newest project on the market opens the screen, with its lowest price as the one large number.
  await waitFor(() => expect(screen.getByText('Zayed Heights')).toBeTruthy());
  expect(screen.getByLabelText('Starts at: EGP 6.18M')).toBeTruthy();
  expect(screen.getByText('Verified VIP Brokerage')).toBeTruthy();
  expect(screen.getByText('Team Activity Overview')).toBeTruthy();
  expect(screen.getByText('Omar Tarek · East Cairo')).toBeTruthy();
  await waitFor(() => expect(screen.getByText('My subscription')).toBeTruthy());
  expect(screen.getByText('2 of 5')).toBeTruthy();
  expect(screen.queryByText('Projects')).toBeNull();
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
  expect(screen.getAllByText('Needs a reply').length).toBeGreaterThan(0);

  await fireEvent.press(screen.getByRole('button', { name: 'Take over the chat' }));
  await waitFor(() => expect(router.push).toHaveBeenCalledWith('/chat/conv-mob-1?join=1'));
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
  await fireEvent.press(screen.getByRole('button', { name: 'Developer *: Choose developer…' }));
  await waitFor(() => expect(screen.getByRole('radio', { name: 'Palm Crest Developments' })).toBeTruthy());
  await fireEvent.press(screen.getByRole('radio', { name: 'Palm Crest Developments' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Project *: Choose project…' }));
  await waitFor(() => expect(screen.getByRole('radio', { name: 'Palm Lagoon' })).toBeTruthy());
  await fireEvent.press(screen.getByRole('radio', { name: 'Palm Lagoon' }));
  await fireEvent.changeText(screen.getByLabelText('Client name *'), 'Hossam Fathy');
  await fireEvent.changeText(screen.getByLabelText('Client phone *'), '+201009998877');
  await fireEvent.press(screen.getByRole('button', { name: crmCopy.en.registerForm.submit }));
  await waitFor(() => expect(screen.getByText('CIL-20261221-CERT99')).toBeTruthy());
  expect(screen.getByText(crmCopy.en.receipt.badge)).toBeTruthy();
});

it('renders Mobile Commissions Ledger with 0% sovereignty summary and payout balances', async () => {
  await SecureStore.setItemAsync('yb-access-token', 'access-com');
  await SecureStore.setItemAsync('yb-refresh-token', 'refresh-com');

  fetchMock.mockImplementation((url) => {
    if (url.includes('/auth/me')) {
      return Promise.resolve(json(200, {
        userId: 'u-dev-1',
        tenantId: 't-dev-1',
        companyType: 1,
        companyName: 'Palm Crest Developments',
        fullName: 'Karim El-Masry',
        email: 'karim@palmcrest.eg',
        isPlatformVip: false,
      }));
    }
    if (url.includes('/commissions/summary')) {
      return Promise.resolve(json(200, {
        totalRecords: 1,
        pendingCount: 0,
        eligibleCount: 0,
        approvedCount: 0,
        partiallyPaidCount: 1,
        paidCount: 0,
        cancelledCount: 0,
        totalCommissionAmount: 350000,
        totalPaidAmount: 150000,
        totalRemainingAmount: 200000,
        currencyCode: 'EGP',
      }));
    }
    if (url.includes('/commissions/records')) {
      return Promise.resolve(json(200, {
        items: [{
          id: 'com-mob-1',
          referenceCode: 'COM-20261221-MOB01',
          dealId: 'deal-1',
          dealReference: 'DL-20261220-77C019',
          developerTenantId: 't-dev-1',
          developerName: 'Palm Crest Developments',
          brokerageTenantId: 't-brk-1',
          brokerageName: 'Nile Horizon Properties',
          brokerUserId: 'u-brk-1',
          brokerDisplayName: 'Salma Mansour',
          projectId: 'p-1',
          projectName: 'Palm Crest East',
          unitId: 'u-2',
          unitCode: 'PC-B204',
          appliedPlanName: '2026 Flagship Plan',
          appliedRuleSummary: 'VIP Partner 3% + Temp Booster 0.5%',
          dealValue: 10000000,
          calculationType: 1,
          appliedRatePercent: 3.0,
          baseCommissionAmount: 300000,
          bonusAmount: 50000,
          totalCommissionAmount: 350000,
          paidAmount: 150000,
          remainingAmount: 200000,
          currencyCode: 'EGP',
          status: 4,
          isDisclosedToBrokerage: true,
          eligibilityNotes: '50% on contract',
          internalFinanceNotes: 'Internal',
          cancellationReason: null,
          eligibleAtUtc: null,
          approvedAtUtc: '2026-12-20T12:00:00Z',
          paidInFullAtUtc: null,
          createdAtUtc: '2026-12-20T09:00:00Z',
          rowVersion: 'AQ==',
        }],
        page: 1,
        pageSize: 30,
        totalCount: 1,
        hasNextPage: false,
      }));
    }
    return Promise.resolve(json(200, {}));
  });

  await open(<MobileCommissionsScreen />);
  await waitFor(() => expect(screen.getByText('COM-20261221-MOB01')).toBeTruthy());
  expect(screen.getByText(commissionsCopy.en.statuses[CommissionStatus.PartiallyPaid] ?? '')).toBeTruthy();
  await waitFor(() => expect(screen.getByText('Commissions')).toBeTruthy());
});

it('renders Mobile Knowledge Center brochures with AI source badge and Mobile Enterprise Reports with live WhatsApp clicks', async () => {
  await SecureStore.setItemAsync('yb-access-token', 'access-knw');
  await SecureStore.setItemAsync('yb-refresh-token', 'refresh-knw');

  fetchMock.mockImplementation((url) => {
    if (url.includes('/auth/me')) {
      return Promise.resolve(json(200, {
        userId: 'u-dev-1',
        tenantId: 't-dev-1',
        companyType: 1,
        companyName: 'Palm Crest Developments',
        fullName: 'Karim El-Masry',
        email: 'karim@palmcrest.eg',
        isPlatformVip: false,
      }));
    }
    if (url.includes('/knowledge/developer/documents')) {
      return Promise.resolve(json(200, {
        items: [{
          id: 'knw-mob-1',
          developerTenantId: 't-dev-1',
          developerName: 'Palm Crest Developments',
          title: 'Palm Crest Official Brochure 2026',
          description: 'Master plan and 8-year payment schedule',
          category: 2,
          projectId: 'p-1',
          projectName: 'Palm Crest East',
          unitId: null,
          unitCode: null,
          visibilityMode: 2,
          status: 2,
          isAiSourceEnabled: true,
          languageCode: 'both',
          tagsCsv: 'brochure',
          faqQuestion: null,
          faqAnswerPreview: null,
          currentVersionNumber: 2,
          currentFileName: 'brochure-v2.pdf',
          currentContentType: 'application/pdf',
          currentFileSizeBytes: 1200000,
          hasVerifiedFile: true,
          publishedAtUtc: '2026-12-21T10:00:00Z',
          createdAtUtc: '2026-12-20T10:00:00Z',
          updatedAtUtc: '2026-12-21T10:00:00Z',
        }],
        page: 1,
        pageSize: 30,
        totalCount: 1,
        hasNextPage: false,
      }));
    }
    if (url.includes('/reports/developer')) {
      return Promise.resolve(json(200, {
        developerTenantId: 't-dev-1',
        companyName: 'Palm Crest Developments',
        fromUtc: '2026-11-21T00:00:00Z',
        toUtc: '2026-12-21T00:00:00Z',
        appliedDataScope: 3,
        generatedAtUtc: '2026-12-21T18:00:00Z',
        inventory: { totalProjects: 2, publishedProjects: 2, totalUnits: 50, availableUnits: 30, reservedUnits: 10, soldUnits: 10, unavailableUnits: 0, publishedPostsInPeriod: 4, priceChangesInPeriod: 5, activeOffersCount: 2, privateVipPartnersCount: 3, projects: [] },
        crm: { totalLeadsInPeriod: 20, pendingLeads: 4, acceptedLeads: 8, rejectedLeads: 1, convertedLeads: 7, totalDealsInPeriod: 7, activeDeals: 4, reservedDeals: 1, soldDeals: 3, lostOrRejectedDeals: 0, totalPipelineValue: 35000000, closedSoldValue: 26800000, currencyCode: 'EGP', leadToDealConversionPercent: 35, dealWinRatePercent: 42.9, leadsByStatus: [], dealsByStatus: [], employeePerformance: [{ userId: 'u-dev-1', displayName: 'Karim El-Masry', assignedLeads: 12, acceptedLeads: 9, activeDeals: 2, soldDeals: 3, closedDealValue: 26800000, conversionRatePercent: 50 }], topBrokerages: [], projectBreakdown: [] },
        commissions: { totalRecords: 3, pendingCount: 0, eligibleCount: 1, approvedCount: 1, partiallyPaidCount: 0, paidCount: 1, cancelledCount: 0, totalAccruedAmount: 900000, totalPaidAmount: 450000, totalRemainingAmount: 450000, currencyCode: 'EGP' },
        chat: { conversationsInPeriod: 32, aiActiveCount: 20, waitingForHumanCount: 2, humanActiveCount: 4, closedOrArchivedCount: 6, totalTakeoverEventsInPeriod: 8, aiMessagesInPeriod: 150, humanDeveloperMessagesInPeriod: 30, brokerMessagesInPeriod: 140, humanTakeoverRatePercent: 25 },
        whatsAppEffectiveness: { totalBroadcastsGenerated: 10, totalTeaserClicks: 184, totalLeadsInPeriod: 20, overallClickToLeadRatePercent: 10.9, byProject: [] },
        knowledge: { totalDocuments: 6, activeDocuments: 5, aiEnabledDocuments: 4, publicDocuments: 3, vipRestrictedDocuments: 1, internalOnlyDocuments: 1 },
      }));
    }
    return Promise.resolve(json(200, {}));
  });

  await open(<MobileKnowledgeScreen />);
  await waitFor(() => expect(screen.getByText('Palm Crest Official Brochure 2026')).toBeTruthy());
  expect(screen.getByText('The assistant uses it')).toBeTruthy();

  await open(<MobileReportsScreen />);
  await waitFor(() => expect(screen.getByText('184')).toBeTruthy());
  expect(screen.getByText('Karim El-Masry')).toBeTruthy();
});

it('renders Mobile Admin Lite KPIs, Launch Boost emergency stop, and Audit Trail', async () => {
  await SecureStore.setItemAsync('yb-access-token', 'tok-admin');
  await SecureStore.setItemAsync('yb-refresh-token', 'ref-admin');

  let pausedCalled = false;
  fetchMock.mockImplementation((url, init) => {
    if (url.includes('/auth/me')) {
      return Promise.resolve(json(200, {
        userId: 'u-adm-1',
        actorType: 3,
        companyId: null,
        companyType: 0,
        companyName: null,
        fullName: 'Super Admin',
        email: 'admin@yallabroker.local',
        platformRole: 'Super Admin',
        isPlatformVip: false,
      }));
    }
    if (url.includes('/team/my-permissions')) {
      return Promise.resolve(json(200, {
        dataScope: 3,
        isCompanyOwner: false,
        effectivePermissions: [
          'platform.companies.view',
          'platform.companies.verify',
          'platform.analytics.view',
          'platform.campaigns.view',
          'platform.campaigns.activate_stop',
          'platform.jobs.view',
          'platform.audit.view',
        ],
      }));
    }
    if (url.includes('/admin/analytics/overview')) {
      return Promise.resolve(json(200, {
        totalCompanies: 12,
        activeDevelopers: 4,
        activeBrokerages: 6,
        pendingCompanies: 2,
        underReviewCompanies: 0,
        suspendedCompanies: 0,
        platformVipBrokerages: 2,
        totalCompanyEmployees: 45,
        activeBrokers: 28,
        activePlatformAdmins: 3,
        publishedProjects: 9,
        draftProjects: 1,
        publishedUnits: 120,
        availableUnits: 85,
        reservedUnits: 20,
        soldUnits: 15,
        publishedPosts: 14,
        activeCommunities: 6,
        activeCampaigns: 1,
        scheduledCampaigns: 1,
        totalCampaignImpressions: 1842,
        totalCampaignClicks: 247,
        overallCampaignCtrPercent: 13.41,
        activeConversations: 5,
        aiActiveConversations: 3,
        humanActiveConversations: 1,
        waitingForHumanConversations: 1,
        totalLeads: 18,
        activeLeads: 11,
        totalDeals: 7,
        closedSoldDeals: 3,
        failedWebhooksDlqCount: 0,
        retryingWebhooksCount: 0,
        pendingOutboxCount: 0,
        failedOutboxCount: 0,
        last7DaysActivity: [],
        generatedAtUtc: '2026-12-21T20:00:00Z',
      }));
    }
    if (url.includes('/admin/companies')) {
      return Promise.resolve(json(200, {
        items: [{
          id: 'c-pend-1',
          name: 'Horizon New Capital',
          legalName: 'Horizon LLC',
          companyType: 1,
          status: 1,
          commercialRegisterNo: 'CR-99',
          goeicRegistryNo: null,
          officialEmail: 'ops@horizon.eg',
          isPlatformVip: false,
          uploadedDocumentsCount: 2,
          createdAtUtc: '2026-12-21T18:00:00Z',
        }],
        page: 1,
        pageSize: 25,
        totalCount: 1,
        hasNextPage: false,
      }));
    }
    if (url.includes('/admin/sponsored-campaigns/push-quota')) {
      return Promise.resolve(json(200, {
        dateUtc: '2026-12-21',
        dailyLimit: 1,
        usedToday: 0,
        remainingToday: 1,
        recentDispatches: [],
      }));
    }
    if (url.includes('/admin/sponsored-campaigns/cmp-1/status') && init.method === 'PATCH') {
      pausedCalled = true;
      return Promise.resolve(json(200, {
        id: 'cmp-1',
        status: 4,
      }));
    }
    if (url.includes('/admin/sponsored-campaigns')) {
      return Promise.resolve(json(200, {
        items: [{
          id: 'cmp-1',
          developerTenantId: 'dev-1',
          developerName: 'Palm Crest',
          targetType: 1,
          targetId: 'proj-1',
          projectName: 'Palm Crest East',
          pinnedPostId: null,
          targetCommunityId: null,
          badgeLabelEn: 'Featured Launch',
          badgeLabelAr: 'إطلاق مميز',
          startsAtUtc: '2026-12-20T00:00:00Z',
          endsAtUtc: '2026-12-30T00:00:00Z',
          status: 3,
          totalImpressions: 1842,
          totalClicks: 247,
          ctrPercent: 13.41,
          createdAtUtc: '2026-12-20T00:00:00Z',
        }],
        page: 1,
        pageSize: 20,
        totalCount: 1,
        hasNextPage: false,
      }));
    }
    if (url.includes('/admin/system/health')) {
      return Promise.resolve(json(200, {
        overallStatus: 'Healthy',
        databaseHealthy: true,
        databaseProvider: 'SQL Server 2022',
        storageProvider: 'S3',
        hangfireEnabled: true,
        pendingOutboxMessages: 0,
        failedOutboxMessages: 0,
        deadLetterOutboxMessages: 0,
        processedOutboxLast24h: 100,
        failedWebhooksDlqCount: 0,
        retryingWebhooksCount: 0,
        totalWebhookDeliveries: 50,
        recurringJobs: [],
        serverUtcNow: '2026-12-21T20:00:00Z',
      }));
    }
    if (url.includes('/admin/system/audit-logs')) {
      return Promise.resolve(json(200, {
        items: [{
          id: 99,
          userId: 'u-adm-1',
          tenantId: null,
          actorType: 3,
          action: 'SponsoredCampaign.StatusUpdated',
          entityType: 'SponsoredCampaign',
          entityId: 'cmp-1',
          previousValuesJson: null,
          newValuesJson: null,
          timestampUtc: '2026-12-21T19:00:00Z',
          ipAddress: '127.0.0.1',
          correlationId: 'corr-99',
          operationResult: 1,
        }],
        page: 1,
        pageSize: 15,
        totalCount: 1,
        hasNextPage: false,
      }));
    }
    return Promise.resolve(json(200, {}));
  });

  await open(<VerificationTabScreen />);
  await waitFor(() => expect(screen.getByText('Horizon New Capital')).toBeTruthy());
  // The queue and the system health are two requests, and either can answer first.
  await waitFor(() => expect(screen.getByText('DLQ: 0')).toBeTruthy());

  await open(<AdminBoostTabScreen />);
  await waitFor(() => expect(screen.getByText('Palm Crest East')).toBeTruthy());
  expect(screen.getByText(`${platformAdminCopy.en.campaigns.ctr}: 13.41%`)).toBeTruthy();

  await fireEvent.press(screen.getByRole('button', { name: 'Pause' }));
  await waitFor(() => expect(pausedCalled).toBe(true));

  await fireEvent.press(screen.getByRole('button', { name: 'Health & Audit' }));
  await waitFor(() => expect(screen.getByText('SponsoredCampaign.StatusUpdated')).toBeTruthy());
});

it('mobile PlansScreen renders 4-region pricing with -25% anchor and launches Paymob checkout with zero client-supplied price', async () => {
  await SecureStore.setItemAsync('yb-access-token', 'access-brok');
  await SecureStore.setItemAsync('yb-refresh-token', 'refresh-brok');
  const openUrlSpy = jest.spyOn(Linking, 'openURL').mockResolvedValueOnce(undefined);
  const captured: Record<string, unknown>[] = [];

  fetchMock.mockImplementation((url, init) => {
    if (url.includes('/auth/me')) {
      return Promise.resolve(json(200, {
        userId: 'u-brok-1',
        email: 'brok@nile.eg',
        fullName: 'Nadia Broker',
        actorType: 1,
        companyId: 'c-brok-1',
        companyName: 'Nile Brokerage',
        companyType: 2,
        companyStatus: 3,
        isPlatformVip: false,
        platformRole: null,
        permissions: ['marketplace.view'],
      }));
    }
    if (url.includes('/team/my-permissions') || url.includes('/my-permissions')) {
      return Promise.resolve(json(200, { dataScope: 1, isCompanyOwner: true, effectivePermissions: ['billing.manage'] }));
    }
    if (url.includes('/billing/pricing')) {
      return Promise.resolve(json(200, {
        resolvedRegion: 'EG',
        currencyCode: 'EGP',
        currencySymbol: 'EGP',
        isGeoLocked: true,
        resolutionSource: 'KycCompanyCountry',
        developerPlans: [],
        brokeragePlans: [{
          planCode: 'BRK_VIP',
          audienceType: 2,
          nameEn: 'VIP',
          nameAr: 'VIP',
          descriptionEn: '40 seats + 48h Early Access.',
          descriptionAr: '40 مقعداً + إطلاق مبكر.',
          includedSeats: 40,
          startsAt: false,
          isHighlighted: true,
          grantsPlatformVip: true,
          features: ['48h Early Access'],
          regionCode: 'EG',
          currencyCode: 'EGP',
          displayOriginalAmount: 15_200,
          actualAmount: 11_400,
          marketingDiscountBadge: '-25%',
        }],
        addOns: [],
        launchBoosts: [],
      }));
    }
    if (url.includes('/billing/subscription')) {
      return Promise.resolve(json(200, null));
    }
    if (url.includes('/billing/paymob/checkout')) {
      captured.push(JSON.parse(String(init.body)) as Record<string, unknown>);
      return Promise.resolve(json(201, {
        transactionId: 'tx-mob-1',
        planCode: 'BRK_VIP',
        regionCode: 'EG',
        currencyCode: 'EGP',
        amountCents: 1_140_000,
        paymobIntentionId: 'pi_sandbox_mob',
        checkoutUrl: 'https://accept.paymob.com/unifiedcheckout/?clientSecret=mob_1',
        isSandbox: true,
      }));
    }
    return Promise.resolve(json(200, {}));
  });

  await open(<PlansScreen />);
  await waitFor(() => expect(screen.getByText('Prices for Egypt (EGP)')).toBeTruthy());
  expect(screen.getByText('KYC Country Locked')).toBeTruthy();
  // The brokerage plans need the signed-in company too, and the prices can arrive before it.
  await waitFor(() => expect(screen.getByText(/11,400/)).toBeTruthy());
  expect(screen.getByText(/15,200/)).toBeTruthy();

  await waitFor(() => expect(screen.getByRole('button', { name: 'Pay via Paymob' })).toBeEnabled());
  await fireEvent.press(screen.getByRole('button', { name: 'Pay via Paymob' }));
  await waitFor(() => expect(openUrlSpy).toHaveBeenCalledWith('https://accept.paymob.com/unifiedcheckout/?clientSecret=mob_1'));
  expect(captured.length).toBe(1);
  expect(captured[0]?.planCode).toBe('BRK_VIP');
  expect(captured[0]).not.toHaveProperty('amount');
  expect(captured[0]).not.toHaveProperty('currency');
});

it('tells a developer without a running plan that the account is paused', async () => {
  await SecureStore.setItemAsync('yb-access-token', 'access-dev');
  await SecureStore.setItemAsync('yb-refresh-token', 'refresh-dev');
  fetchMock.mockImplementation((url) => {
    if (url.includes('/auth/me')) {
      return Promise.resolve(json(200, {
        userId: 'u-dev-1', email: 'dev@palm.eg', fullName: 'Karim Dev', actorType: 1, companyId: 'c-dev-1', companyName: 'Palm',
        companyType: 1, companyStatus: 3, isPlatformVip: false, platformRole: null, permissions: [],
      }));
    }
    if (url.includes('/my-permissions')) {
      return Promise.resolve(json(200, { dataScope: 1, isCompanyOwner: true, effectivePermissions: ['billing.manage'] }));
    }
    if (url.includes('/billing/usage')) {
      return Promise.resolve(json(200, { planCode: 'DEV_STARTER', hasPaidPlan: false, maxSeats: 10, maxProjects: 2, monthlyAiMessages: 5_000, aiMessagesUsedThisMonth: 40, purchasedAiMessages: 0, worksUntilUtc: '2026-12-01T00:00:00Z', isStopped: true, state: 3, usedSeats: 4, usedProjects: 2 }));
    }
    if (url.includes('/billing/subscription')) return Promise.resolve(json(200, null));
    return Promise.resolve(json(200, {
      resolvedRegion: 'EG', currencyCode: 'EGP', currencySymbol: 'EGP', isGeoLocked: true, resolutionSource: 'KycCompanyCountry',
      developerPlans: [], brokeragePlans: [], addOns: [], launchBoosts: [],
    }));
  });

  await open(<PlansScreen />);
  await waitFor(() => expect(screen.getByText(/Your account is paused/)).toBeTruthy());
  expect(screen.getByText('4 of 10')).toBeTruthy();
  expect(screen.getByText('40 of 5,000')).toBeTruthy();
});

it('shows how to upgrade instead of a feature that the plan does not include', async () => {
  await SecureStore.setItemAsync('yb-access-token', 'token');
  await SecureStore.setItemAsync('yb-refresh-token', 'refresh');
  global.fetch = ((url: string, init: RequestInit) =>
    url.endsWith('/team/my-permissions')
      ? Promise.resolve(json(200, { effectivePermissions: EVERY_PERMISSION, isCompanyOwner: true, lockedFeatures: ['reports', 'commissions'] }))
      : fetchMock(url, init)) as unknown as typeof fetch;
  fetchMock.mockImplementation(() => Promise.resolve(json(200, {})));
  await open(<MobileReportsScreen />);
  expect(await screen.findByText('Upgrade your plan')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'See the plans' }));
  expect(router.push).toHaveBeenCalledWith('/plans');
  expect(fetchMock.mock.calls.some(([url]) => url.includes('/reports/'))).toBe(false);
});
