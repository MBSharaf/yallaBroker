import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { NO_EXTRAS } from '@yallabroker/core';
import type { ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import MarketplaceUnitScreen from '../src/app/marketplace/unit/[id]';
import UnitFormScreen from '../src/app/unit-form';
import { LocaleProvider } from '../src/session/locale';
import { SessionProvider, useSession } from '../src/session/session';
import { EVERY_PERMISSION } from './permissions';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useIsFocused: () => true,
  useLocalSearchParams: () => ({ id: 'u-1', projectId: 'p-1' }),
}));

const extras = { ...NO_EXTRAS, building: 'B3', facesStreet: false, paymentFrequency: 2 };
const unit = {
  id: 'u-1', projectId: 'p-1', projectName: 'Palm Crest', code: 'PC-1', type: 1, areaSqm: 130, bedrooms: 2, bathrooms: 1, floor: '1', view: null, finishing: null, price: 6_000_000, currencyCode: 'EGP',
  downPayment: 600_000, installmentYears: 8, commissionPercent: null, description: null, status: 1, visibilityMode: 1, earlyAccessEndsAtUtc: null, rowVersion: 'v1', coverImageUrl: null, extras,
};
const answers: Record<string, unknown> = {
  '/team/my-permissions': { effectivePermissions: EVERY_PERMISSION, isCompanyOwner: true },
  '/developer/units/u-1': unit,
  '/marketplace/units/u-1': {
    summary: { ...unit, developerId: 'd-1', developerName: 'Palm Homes', projectType: 1, city: 'Cairo', district: 'New Cairo', unitType: 1, updatedAtUtc: '2026-12-30T10:00:00Z', commission: null },
    description: null, projectDeliveryDate: null, projectDownPaymentPercent: 10, projectInstallmentYears: 8, assets: [], offers: [], extras,
  },
};
let saved: Record<string, unknown> | undefined;

beforeEach(() => {
  saved = undefined;
  global.fetch = ((url: string, init: RequestInit = {}) => {
    const path = url.replace(/^.*\/api\/v1/, '').replace(/\?.*$/, '');
    if (init.method === 'PUT') saved = JSON.parse(String(init.body)) as Record<string, unknown>;
    const body = answers[path] ?? { errorCode: 'NOT_FOUND' };
    const status = path in answers ? 200 : 404;
    return Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(body), text: () => Promise.resolve(JSON.stringify(body)) } as Response);
  }) as unknown as typeof fetch;
});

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

it('saves a changed model and keeps the rest of the unit file', async () => {
  await open(<UnitFormScreen />);
  fireEvent.changeText(await screen.findByLabelText('Model code'), 'A');
  fireEvent.press(await screen.findByRole('button', { name: 'Save' }));
  await waitFor(() => expect(saved?.extras).toEqual({ ...extras, modelCode: 'A' }));
});

it('shows a broker where the unit is and how it is paid', async () => {
  await open(<MarketplaceUnitScreen />);
  expect(await screen.findByText('Building')).toBeTruthy();
  expect(screen.getByText('B3')).toBeTruthy();
  expect(screen.getByText('Quarterly')).toBeTruthy();
});
