import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';
import type { ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import ClientRulesScreen from '../src/app/client-rules';
import HoldsScreen from '../src/app/holds';
import MarketplaceUnitScreen from '../src/app/marketplace/unit/[id]';
import PriceApprovalsScreen from '../src/app/price-approvals';
import { moveMonth } from '../src/app/targets';
import UnitScreen from '../src/app/unit/[id]';
import { CommissionObjections } from '../src/control/CommissionObjections';
import { LeadFollowUps } from '../src/control/FollowUps';
import { momentOf } from '../src/control/WhenPicker';
import { LocaleProvider } from '../src/session/locale';
import { SessionProvider, useSession } from '../src/session/session';
import { EVERY_PERMISSION } from './permissions';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useIsFocused: () => true,
  useLocalSearchParams: () => ({ id: 'u-1' }),
}));

interface Call {
  method: string;
  url: string;
  body: Record<string, unknown>;
}
let calls: Call[] = [];
let answers: Record<string, unknown> = {};
const reply = (status: number, body: unknown) => ({ ok: status < 400, status, json: () => Promise.resolve(body), text: () => Promise.resolve(JSON.stringify(body)) }) as Response;

/** Answers by "METHOD /path". A function gets the body, and `[status, body]` is an error. */
beforeEach(() => {
  calls = [];
  answers = {};
  global.fetch = ((url: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET';
    const path = url.replace(/^.*\/api\/v1/, '').replace(/\?.*$/, '');
    if (path === '/team/my-permissions') return Promise.resolve(reply(200, { effectivePermissions: EVERY_PERMISSION, isCompanyOwner: true }));
    if (method !== 'GET') calls.push({ method, url: path, body: init.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {} });
    const answer = answers[`${method} ${path}`];
    return Promise.resolve(Array.isArray(answer) && typeof answer[0] === 'number' ? reply(answer[0], answer[1]) : reply(answer === undefined ? 404 : 200, answer ?? { errorCode: 'NOT_FOUND' }));
  }) as unknown as typeof fetch;
});

/** As in the app: no screen before the stored session is read. */
const WhenReady = ({ children }: { children: ReactNode }) => (useSession().ready ? children : null);

const open = (children: ReactNode) =>
  render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { gcTime: 0, retry: false }, mutations: { gcTime: 0 } } })}>
        <LocaleProvider>
          <SessionProvider><WhenReady>{children}</WhenReady></SessionProvider>
        </LocaleProvider>
      </QueryClientProvider>
    </SafeAreaProvider>,
  );
const press = async (name: string | RegExp) => fireEvent.press(await screen.findByRole('button', { name }));
const write = async (label: string | RegExp, text: string) => fireEvent.changeText(await screen.findByLabelText(label), text);

const marketUnit = {
  id: 'u-1', developerId: 'd-1', developerName: 'Palm Homes', projectId: 'p-1', projectName: 'Palm Crest', projectType: 1, city: 'Cairo', district: 'New Cairo', code: 'PC-1',
  unitType: 1, areaSqm: 130, bedrooms: 2, bathrooms: 1, floor: '1', view: null, finishing: null, price: 6_000_000, currencyCode: 'EGP', downPayment: 600_000, status: 1, visibilityMode: 1,
  earlyAccessEndsAtUtc: null, isPrivateVipAccess: false, isEarlyAccessActive: false, hasActiveOffer: false, updatedAtUtc: new Date(Date.now() - 2 * 3_600_000).toISOString(), coverImageUrl: null,
  commission: { ratePercent: 3, amount: 180_000, bonusAmount: 0 },
};

it('shows a broker the price, the commission and the last update of a unit, and asks to hold it', async () => {
  answers['GET /marketplace/units/u-1'] = { summary: marketUnit, description: null, projectDeliveryDate: null, projectDownPaymentPercent: 10, projectInstallmentYears: 8, assets: [], offers: [] };
  answers['GET /marketplace/saved'] = { projects: [], units: [] };
  answers['GET /crm/leads'] = { items: [{ id: 'l-1', customerFullName: 'Nour Adel', referenceCode: 'CIL-1' }], page: 1, pageSize: 100, totalCount: 1 };
  answers['POST /crm/unit-holds'] = { id: 'h-1' };
  await open(<MarketplaceUnitScreen />);
  expect(await screen.findByText('EGP 6,000,000')).toBeTruthy();
  expect(screen.getByText('Your commission: EGP 180,000 (3%)')).toBeTruthy();
  expect(screen.getByText(/^Updated: 2 hours ago/)).toBeTruthy();

  await press('Ask to hold it');
  await press(/^For how long/);
  await fireEvent.press(screen.getByRole('radio', { name: '2 days' }));
  await press(/^For which client/);
  await fireEvent.press(await screen.findByRole('radio', { name: 'Nour Adel · CIL-1' }));
  await press('Send the request');
  expect(await screen.findByText(/^Request sent/)).toBeTruthy();
  expect(calls.at(-1)).toEqual({ method: 'POST', url: '/crm/unit-holds', body: { unitId: 'u-1', hours: 48, leadId: 'l-1', note: null } });
});

it('refuses a hold only with a reason', async () => {
  answers['GET /auth/me'] = { companyType: 1 };
  answers['GET /crm/unit-holds'] = [{ id: 'h-1', developerName: 'Palm', brokerageName: 'Coast', requestedByName: 'Salma', projectName: 'Palm Crest', unitCode: 'PC-1', hours: 24, status: 1, note: null, decisionReason: null, customerFullName: null, endsAtUtc: null }];
  answers['POST /crm/unit-holds/h-1/decision'] = {};
  await SecureStore.setItemAsync('yb-access-token', 'token');
  await open(<HoldsScreen />);
  await press('Refuse: PC-1');
  const send = await screen.findByRole('button', { name: 'Refuse' });
  expect(send).toBeDisabled();
  await write('Reason', 'Sold today');
  await fireEvent.press(send);
  await waitFor(() => expect(calls.at(-1)).toEqual({ method: 'POST', url: '/crm/unit-holds/h-1/decision', body: { approve: false, reason: 'Sold today' } }));
});

it('sends a price below the limit to a manager instead of showing an error', async () => {
  const unit = { id: 'u-1', projectId: 'p-1', projectName: 'Palm Crest', code: 'PC-1', type: 1, areaSqm: 130, price: 6_000_000, status: 1, visibilityMode: 1, rowVersion: 'v1', bedrooms: 2, bathrooms: null, floor: null, view: null, finishing: null, downPayment: null, installmentYears: null, commissionPercent: null, description: null };
  answers['GET /developer/units/u-1'] = unit;
  answers['GET /developer/units/u-1/history'] = { prices: [], statuses: [] };
  answers['GET /developer/assets'] = [];
  answers['PATCH /developer/units/u-1/price'] = [409, { errorCode: 'PRICE_NEEDS_APPROVAL' }];
  answers['POST /developer/units/u-1/price-approvals'] = { id: 'pa-1' };
  await open(<UnitScreen />);
  await write('Price (EGP)', '5000000');
  await press('Save Price');
  await write(/^Why\?/, 'Cash client');
  await press('Send to a manager');
  expect(await screen.findByText(/You get a notification with the answer/)).toBeTruthy();
  expect(calls.at(-1)?.body).toEqual({ price: 5_000_000, note: 'Cash client' });
});

it('approves a price that waits', async () => {
  answers['GET /developer/price-rule'] = { maxDropPercent: 5 };
  answers['GET /developer/price-approvals'] = [{ id: 'pa-1', projectName: 'Palm Crest', unitCode: 'PC-1', currentPrice: 6_000_000, newPrice: 5_400_000, note: null, requestedByName: 'Tarek', createdAtUtc: '2026-12-24T10:00:00Z', status: 1, decisionReason: null }];
  answers['POST /developer/price-approvals/pa-1/decision'] = {};
  await open(<PriceApprovalsScreen />);
  expect(await screen.findByText('10% lower')).toBeTruthy();
  await press('Approve: PC-1');
  await waitFor(() => expect(calls.at(-1)?.body).toEqual({ approve: true }));
});

it('keeps the message that the rules are saved after the new values load', async () => {
  let rules = { protectionDays: 90, responseHours: 24 };
  answers['PUT /crm/client-rules'] = {};
  Object.defineProperty(answers, 'GET /crm/client-rules', { get: () => rules, enumerable: true });
  await open(<ClientRulesScreen />);
  await write(/^Protect a client/, '60');
  rules = { ...rules, protectionDays: 60 };
  await press('Save');
  expect(await screen.findByText(/^Rules saved/)).toBeTruthy();
  expect(calls.at(-1)?.body).toEqual({ protectionDays: 60, responseHours: 24 });
});

it('sends an objection to a commission, and offers no second one while it waits', async () => {
  let objections: unknown[] = [];
  Object.defineProperty(answers, 'GET /commissions/records/r-1/objections', { get: () => objections, enumerable: true });
  answers['POST /commissions/records/r-1/objections'] = {};
  await open(<CommissionObjections recordId="r-1" isDeveloper={false} />);
  await press('Object to this commission');
  await write('What is wrong?', 'We agreed on 4%');
  objections = [{ id: 'o-1', openedByName: 'Salma', message: 'We agreed on 4%', createdAtUtc: '2026-12-24T10:00:00Z', reply: null, repliedByName: null, repliedAtUtc: null }];
  await press('Send the objection');
  expect(await screen.findByText('Waiting for the developer')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Object to this commission' })).toBeNull();
});

it('plans a reminder for a client on the chosen day and hour', async () => {
  answers['GET /crm/follow-ups'] = [];
  answers['POST /crm/leads/l-1/follow-ups'] = {};
  await open(<LeadFollowUps leadId="l-1" />);
  await write('What do you want to remember?', 'Call about the viewing');
  await press('Remind me');
  await waitFor(() => expect(calls.at(-1)?.url).toBe('/crm/leads/l-1/follow-ups'));
  expect(calls.at(-1)?.body).toEqual({ title: 'Call about the viewing', dueAtUtc: momentOf(Date.now(), 1, 12).toISOString() });
});

it('moves over the end of a year and of a short month', () => {
  expect([moveMonth('2026-12-01', 1), moveMonth('2027-01-01', -1), moveMonth('2027-02-01', -1)]).toEqual(['2027-01-01', '2026-12-01', '2027-01-01']);
  const moment = momentOf(new Date(2026, 11, 31, 20, 30).getTime(), 1, 9);
  expect([moment.getFullYear(), moment.getMonth(), moment.getDate(), moment.getHours(), moment.getMinutes()]).toEqual([2027, 0, 1, 9, 0]);
});
