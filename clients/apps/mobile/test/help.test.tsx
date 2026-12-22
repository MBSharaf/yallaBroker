import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { POLICY_IDS, publicPagesCopy } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import ContactScreen from '../src/app/contact';
import HelpScreen from '../src/app/help';
import PolicyScreen from '../src/app/policy/[id]';
import { LocaleProvider } from '../src/session/locale';
import { SessionProvider } from '../src/session/session';

const mockParams: { id?: string } = {};
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => mockParams,
  Redirect: () => null,
}));

const fetchMock = jest.fn<Promise<Response>, [string, RequestInit]>();
beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock as unknown as typeof fetch;
});

const client = new QueryClient();
afterAll(() => client.clear());

const open = (screenToShow: ReactNode) =>
  render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
      <QueryClientProvider client={client}>
        <LocaleProvider>
          <SessionProvider>{screenToShow}</SessionProvider>
        </LocaleProvider>
      </QueryClientProvider>
    </SafeAreaProvider>,
  );

test('the help screen opens every policy', async () => {
  await open(<HelpScreen />);
  for (const id of POLICY_IDS) {
    await fireEvent.press(await screen.findByRole('button', { name: publicPagesCopy.en.links.policy[id] }));
    expect(router.push).toHaveBeenLastCalledWith({ pathname: '/policy/[id]', params: { id } });
  }
});

test('a policy shows its text', async () => {
  mockParams.id = 'refunds';
  await open(<PolicyScreen />);
  expect(await screen.findByText('Refund and Cancellation Policy')).toBeTruthy();
  expect(screen.getByText(/There is no automatic renewal/)).toBeTruthy();
});

test('the contact screen checks the form, sends it and shows the reference number', async () => {
  await open(<ContactScreen />);
  await fireEvent.press(await screen.findByRole('button', { name: 'Send Message' }));
  expect(screen.getAllByText('This field is required.')).toHaveLength(3);
  expect(fetchMock).not.toHaveBeenCalled();

  const answer = { reference: 'YB-1A2B3C4D' };
  fetchMock.mockResolvedValue({ ok: true, status: 202, json: () => Promise.resolve(answer), text: () => Promise.resolve(JSON.stringify(answer)) } as Response);
  await fireEvent.press(screen.getByRole('button', { name: 'Payments and refunds' }));
  await fireEvent.changeText(screen.getByLabelText('Your Name'), 'Salma Adel');
  await fireEvent.changeText(screen.getByLabelText('Your Email'), 'salma@example.com');
  await fireEvent.changeText(screen.getByLabelText('Your Message'), 'We paid twice for one month.');
  await fireEvent.press(screen.getByRole('button', { name: 'Send Message' }));

  await waitFor(() => expect(screen.getByText('YB-1A2B3C4D')).toBeTruthy());
  const [url, request] = fetchMock.mock.calls[0] ?? [];
  expect(url).toContain('/public/contact');
  expect(JSON.parse(request?.body as string)).toMatchObject({ topic: 'billing', email: 'salma@example.com', phoneNumber: null });
});
