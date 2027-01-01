import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { companyLogAction } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import BrokerHomeTabScreen from '../src/app/(tabs)/broker-home';
import OverviewScreen from '../src/app/(tabs)/overview';
import CompanyLogScreen from '../src/app/company-log';
import MarketplaceUnitScreen from '../src/app/marketplace/unit/[id]';
import ProjectScreen from '../src/app/project/[id]';
import UnitScreen from '../src/app/unit/[id]';
import { isSamePicture } from '../src/photos/useUnitPhotos';
import { LocaleProvider } from '../src/session/locale';
import { SessionProvider, useSession } from '../src/session/session';
import { EVERY_PERMISSION } from './permissions';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useIsFocused: () => true,
  useLocalSearchParams: () => ({ id: 'x-1' }),
}));

const COVER = '/api/v1/local-storage/cover.jpg?exp=1&sig=a';
const SERVER = 'http://10.0.2.2:5080';
let answers: Record<string, unknown> = {};
const page = (items: unknown[]) => ({ items, page: 1, pageSize: 25, totalCount: items.length });
const project = { id: 'p-1', name: 'Palm Crest', district: 'New Cairo', city: 'Cairo', type: 1, status: 2, visibilityMode: 1, earlyAccessEndsAtUtc: null, unitCount: 1, availableCount: 1, fromPrice: 6_000_000, rowVersion: 'v1', coverImageUrl: COVER };
const unit = { id: 'x-1', projectId: 'p-1', projectName: 'Palm Crest', code: 'PC-1', type: 1, areaSqm: 130, price: 6_000_000, status: 1, visibilityMode: 1, earlyAccessEndsAtUtc: null, rowVersion: 'v1', bedrooms: 2, coverImageUrl: null };
const chat = { id: 'c-1', developerName: 'Palm Homes', brokerageName: 'Coast', brokerDisplayName: 'Salma', escalationReason: null, lastMessagePreview: 'Is it free?', unreadCount: 1 };
const overview = { projects: 2, publishedProjects: 1, units: { available: 30, reserved: 10, sold: 5, suspended: 0 }, availableValue: 1, recentChanges: [] };

beforeEach(async () => {
  jest.mocked(router.push).mockClear();
  await SecureStore.setItemAsync('yb-access-token', 'token');
  answers = { '/team/my-permissions': { effectivePermissions: [...EVERY_PERMISSION, 'pipeline.leads.view'] } };
  global.fetch = ((url: string) => {
    const answer = answers[url.replace(/^.*\/api\/v1/, '').replace(/\?.*$/, '')];
    const body = answer ?? { errorCode: 'NOT_FOUND' };
    return Promise.resolve({ ok: answer !== undefined, status: answer === undefined ? 404 : 200, json: () => Promise.resolve(body), text: () => Promise.resolve(JSON.stringify(body)) });
  }) as unknown as typeof fetch;
});

const WhenReady = ({ children }: { children: ReactNode }) => (useSession().ready ? children : null);
const open = (children: ReactNode) =>
  render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { gcTime: 0, retry: false }, mutations: { gcTime: 0 } } })}>
        <LocaleProvider><SessionProvider><WhenReady>{children}</WhenReady></SessionProvider></LocaleProvider>
      </QueryClientProvider>
    </SafeAreaProvider>,
  );

type Node = { props: { source?: { uri?: string } }; children: (Node | string)[] | null };
const urlsIn = (node: Node | Node[] | string | null): string[] =>
  node === null || typeof node === 'string' ? [] : Array.isArray(node) ? node.flatMap(urlsIn) : [node.props.source?.uri ?? [], (node.children ?? []).flatMap(urlsIn)].flat();
/** The addresses of the photos on the screen. */
const drawn = () => urlsIn(screen.toJSON() as unknown as Node | Node[] | null);

const developerHome = (chats: unknown[]) => {
  answers['/auth/me'] = { companyType: 1, companyStatus: 3 };
  answers['/developer/overview'] = overview;
  answers['/developer/projects'] = [project];
  answers['/chat/conversations'] = page(chats);
  answers['/crm/leads'] = page([]);
  answers['/crm/unit-holds'] = [];
  answers['/developer/price-approvals'] = [];
};

it('lists a broker who waits in the chats on the home of a developer, and opens the chat', async () => {
  developerHome([chat]);
  await open(<OverviewScreen />);
  await fireEvent.press(await screen.findByRole('button', { name: 'Open the chat: Salma · Coast' }));
  expect(router.push).toHaveBeenCalledWith('/chat/c-1');
  expect(screen.queryByText('Nothing waits for you now.')).toBeNull();
  expect(screen.getByLabelText('Your units. Available: 30, Reserved: 10, Sold: 5')).toBeTruthy();
});

it('says that nothing waits only when everything was checked', async () => {
  developerHome([]);
  await open(<OverviewScreen />);
  expect(await screen.findByText('Nothing waits for you now.')).toBeTruthy();
  await screen.unmount();
  delete answers['/crm/leads'];
  await open(<OverviewScreen />);
  expect(await screen.findByText(/^We could not check everything/)).toBeTruthy();
});

it('shows a brokerage how far its clients got, and the new answers in its chats', async () => {
  answers['/auth/me'] = { companyType: 2, companyStatus: 3 };
  answers['/brokerage/overview'] = { companyName: 'Coast', effectiveDataScope: 1, followedDevelopers: [], latestNotifications: [], myRecentActivity: [], teamSummary: null };
  answers['/crm/pipeline'] = { totalLeads: 8, acceptedLeads: 5, totalDeals: 3, soldDeals: 1 };
  answers['/chat/conversations'] = page([chat]);
  await open(<BrokerHomeTabScreen />);
  expect(await screen.findByLabelText('Your clients by stage. Registered: 8, Accepted by the developer: 5, Deals: 3, Sold: 1')).toBeTruthy();
  await fireEvent.press(await screen.findByRole('button', { name: 'Open the chat: Palm Homes' }));
  expect(router.push).toHaveBeenCalledWith('/chat/c-1');
});

it('shows the cover of a project on its page, and on its units without a photo', async () => {
  answers['/developer/projects/x-1'] = project;
  answers['/developer/assets'] = [];
  answers['/developer/units'] = page([unit]);
  await open(<ProjectScreen />);
  expect(await screen.findByText('Photo of the project')).toBeTruthy();
  // The link of the server has no address of its own: it gets the one of the server.
  expect(drawn()).toEqual([SERVER + COVER, SERVER + COVER]);
});

it('shows a developer the photo of the project for a unit without one', async () => {
  answers['/developer/units/x-1'] = unit;
  answers['/developer/units/x-1/history'] = { prices: [], statuses: [] };
  answers['/developer/assets'] = [];
  answers['/developer/projects/p-1'] = project;
  await open(<UnitScreen />);
  expect(await screen.findByText('Photo of the project')).toBeTruthy();
  expect(drawn()).toContain(SERVER + COVER);
});

it.each([['its own photo', true], ['the photo of its project', false]])('shows a broker %s', async (_, hasOwn) => {
  const own = '/api/v1/local-storage/own.jpg?exp=1&sig=b';
  const summary = { ...unit, unitType: 1, district: 'New Cairo', city: 'Cairo', updatedAtUtc: '2026-12-31T10:00:00Z', commission: null };
  answers['/marketplace/units/x-1'] = { summary, description: null, projectDeliveryDate: null, projectDownPaymentPercent: null, projectInstallmentYears: null, assets: hasOwn ? [{ id: 'a', role: 2, fileName: 'a.jpg', contentType: 'image/jpeg', url: own }] : [], offers: [] };
  answers['/marketplace/projects/p-1'] = { summary: { coverImageUrl: COVER } };
  await open(<MarketplaceUnitScreen />);
  await waitFor(() => expect(drawn()).toContain(SERVER + (hasOwn ? own : COVER)));
  expect(screen.queryAllByText('Photo of the project')).toHaveLength(hasOwn ? 0 : 1);
});

it('knows the same picture under two signatures, and two pictures of one site', () => {
  expect(isSamePicture(COVER, '/api/v1/local-storage/cover.jpg?exp=2&sig=c')).toBe(true);
  expect(isSamePicture('https://drive.google.com/thumbnail?id=1&sz=w1600', 'https://drive.google.com/thumbnail?id=2&sz=w1600')).toBe(false);
  expect(isSamePicture(null, null)).toBe(false);
});

const BACKEND = join(__dirname, '../../../../backend/src/Modules');
/** What only the platform team does stays out of the log of a company. */
const OF_PLATFORM = /^(AUTH_|PLATFORM_|ADMIN_VERIFICATION_REQ|SPONSORED_PUSH|System\.|Platform|ContactRequest|Community\.|Billing\.(Price|Discount))/;

it('has words in both languages for everything that the server writes in the log', () => {
  const code = readdirSync(BACKEND, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.cs') && !/[\\/](bin|obj|Migrations)[\\/]/.test(file))
    .map((file) => readFileSync(join(BACKEND, file), 'utf8'))
    .join('\n');
  const actions = [...code.matchAll(/(?:AuditEntry|\bAudit\w*|RecordSecurityAuditAsync)\(\s*(?:(?:null|[\w.]+),\s*|[\w.]+ (?:is null )?\? )?"([A-Za-z]+(?:[._][A-Za-z]+)+)"(?:\s*:\s*"([\w.]+)")?/g)].flatMap(([, one, other]) => [one, other]).filter((action) => action !== undefined && !OF_PLATFORM.test(action)) as string[];
  expect(new Set(actions).size).toBeGreaterThan(100);
  const general = companyLogAction('SOMETHING_NEW', 'ar');
  expect([...new Set(actions)].filter((action) => companyLogAction(action, 'ar') === general)).toEqual([]);
  expect([...new Set(actions)].filter((action) => companyLogAction(action, 'en') === companyLogAction('SOMETHING_NEW', 'en'))).toEqual([]);
});

it('never shows a raw code in the company log', async () => {
  const item = { entityType: 'Conversation', entityId: '1', actorName: 'Salma', before: null, after: null, refused: false, timestampUtc: '2026-12-31T10:00:00Z' };
  answers['/team/company-log'] = page([{ ...item, id: 1, action: 'CHAT_HUMAN_HANDBACK_TO_AI' }, { ...item, id: 2, action: 'SOMETHING_NEW' }]);
  await open(<CompanyLogScreen />);
  expect(await screen.findByText('Gave a chat back to the assistant')).toBeTruthy();
  expect(screen.getByText('Made another change')).toBeTruthy();
});
