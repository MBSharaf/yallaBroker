import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { billingApi, type CompanyUsage } from '@yallabroker/core';
import { publicPagesCopy } from '@yallabroker/core/copy';
import * as SecureStore from 'expo-secure-store';
import type { ReactNode } from 'react';
import { Modal, Platform, StyleSheet } from 'react-native';
import NotFoundScreen from '../src/app/+not-found';
import { MyPlanCard } from '../src/billing/MyPlanCard';
import { LocaleProvider } from '../src/session/locale';
import { Button } from '../src/ui/Button';
import { Field } from '../src/ui/Field';
import { LocaleButton, Screen } from '../src/ui/Screen';
import { colors } from '../src/ui/theme';
import { Txt } from '../src/ui/Txt';

const CLOCK = 47;
let mockWindow = { width: 390, height: 844, scale: 2, fontScale: 1 };

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockWindow }));
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'ar' }] }));
jest.mock('expo-router', () => ({ router: { replace: jest.fn(), push: jest.fn(), back: jest.fn(), canGoBack: () => false }, useIsFocused: () => true }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 47, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../src/notifications/AlertsButton', () => ({ AlertsButton: () => null }));
jest.mock('../src/session/permissions', () => ({ usePermissions: () => ({ can: () => true }) }));
jest.mock('../src/session/session', () => ({ useCurrentUser: () => ({ data: { companyType: 1 } }) }));

const show = (children: ReactNode) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })}>
      <LocaleProvider>{children}</LocaleProvider>
    </QueryClientProvider>,
  );
type Shown = ReturnType<typeof screen.getByText>;
const styleOf = (element: Shown) => StyleSheet.flatten(element.props.style);

beforeEach(async () => {
  await SecureStore.setItemAsync('yb-locale', 'ar');
  mockWindow = { width: 390, height: 844, scale: 2, fontScale: 1 };
});
afterEach(() => jest.restoreAllMocks());

const words = (
  <>
    <Txt>السعر</Txt>
    <Txt code>+201001234567</Txt>
    <Modal visible><Txt>جوه نافذة</Txt></Modal>
    <Field label="الاسم" value="" />
    <Field code label="الإيميل" value="" />
  </>
);

test.each(['android', 'ios'] as const)('on %s, Arabic stands on the right', async (os) => {
  jest.replaceProperty(Platform, 'OS', os);
  await show(words);
  // Android reads the order of a text from its first letter, so an unseen mark stands in front of it.
  const [rtl, ltr] = os === 'android' ? ['\u200F', '\u200E'] : ['', ''];
  // There "right" would be drawn on the left: a Text takes its side from its own direction.
  expect(styleOf(screen.getByText(`${rtl}السعر`))).toMatchObject({ direction: 'rtl', textAlign: 'start' });
  expect(styleOf(screen.getByText(`${rtl}جوه نافذة`))).toMatchObject({ direction: 'rtl', textAlign: 'start' });
  expect(styleOf(screen.getByText(`${ltr}+201001234567`))).toMatchObject({ direction: 'ltr', textAlign: 'end' });
  // An input takes the real side.
  expect(styleOf(screen.getByLabelText('الاسم'))).toMatchObject({ direction: 'rtl', textAlign: 'right' });
  expect(styleOf(screen.getByLabelText('الإيميل'))).toMatchObject({ direction: 'ltr', textAlign: 'right' });
});

test('in a browser, Arabic stands on the right', async () => {
  jest.replaceProperty(Platform, 'OS', 'web');
  await show(words);
  for (const text of ['السعر', 'جوه نافذة', '+201001234567']) expect(styleOf(screen.getByText(text)).textAlign).toBe('right');
});

test('words never show under the clock of a plain page', async () => {
  await show(<Screen title="الباقات"><Txt>نص</Txt></Screen>);
  expect(styleOf(screen.getByTestId('clock-strip'))).toMatchObject({ height: CLOCK, backgroundColor: colors.canvas });
});

test('a page with a photo covers the clock as soon as it moves', async () => {
  await show(<Screen title="الرئيسية" scene={null}><Txt>نص</Txt></Screen>);
  expect(screen.queryByTestId('clock-strip')).toBeNull();
  const [page] = screen.container.queryAll((node) => node.type === 'RCTScrollView');
  if (!page) throw new Error('The page does not scroll.');
  const scrollTo = (y: number) => fireEvent.scroll(page, { nativeEvent: { contentOffset: { x: 0, y } } });
  await scrollTo(12);
  expect(styleOf(screen.getByTestId('clock-strip')).backgroundColor).toMatch(/^#[0-9A-F]{6}$/);
  await scrollTo(500);
  expect(styleOf(screen.getByTestId('clock-strip')).backgroundColor).toBe(colors.canvas);
});

test('a button does not grow with what stands beside it', async () => {
  await show(<Button small label="English" onPress={() => undefined} />);
  const button = screen.getByRole('button', { name: 'English' });
  expect(styleOf(button)).toMatchObject({ justifyContent: 'center', maxWidth: '100%' });
  expect(JSON.stringify(screen.toJSON())).not.toContain('flexGrow');
});

test('on a small phone with large letters, the button goes below the title', async () => {
  const beside = () => screen.getByText('المشروعات').parent?.parent?.queryAll((node) => node.props.accessibilityLabel === 'English').length;
  await show(<Screen title="المشروعات" action={<LocaleButton />}>{null}</Screen>);
  expect(beside()).toBe(1);
  await screen.unmount();
  mockWindow = { width: 320, height: 640, scale: 2, fontScale: 1.4 };
  await show(<Screen title="المشروعات" action={<LocaleButton />}>{null}</Screen>);
  expect(beside()).toBe(0);
  expect(screen.getByRole('button', { name: 'English' })).toBeTruthy();
});

test('a wrong address shows our own page, in both languages', async () => {
  await show(<NotFoundScreen />);
  expect(screen.getByText('الصفحة مش موجودة')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'English' }));
  expect(screen.getByText('Page not found')).toBeTruthy();
});

test('the plan never shows its code, not even when the prices fail', async () => {
  const usage = { state: 1, planCode: 'DEV_STARTER', hasPaidPlan: false, maxSeats: 10, maxProjects: 2, monthlyAiMessages: 5_000, aiMessagesUsedThisMonth: 40, purchasedAiMessages: 0, usedSeats: 1, usedProjects: 1, worksUntilUtc: null, trialStartedAtUtc: null };
  jest.spyOn(billingApi, 'getUsage').mockResolvedValue(usage as unknown as CompanyUsage);
  jest.spyOn(billingApi, 'getSubscription').mockResolvedValue(null);
  let fail: () => void = () => undefined;
  jest.spyOn(billingApi, 'getPricing').mockReturnValue(new Promise((_resolve, reject) => (fail = () => reject(new Error('offline')))));
  await show(<MyPlanCard />);
  expect(screen.queryByText('DEV_STARTER')).toBeNull();
  fail();
  expect(await screen.findByText('الموظفين')).toBeTruthy();
  expect(screen.queryByText('DEV_STARTER')).toBeNull();
});

test('the public pages speak simple Egyptian', () => {
  expect(JSON.stringify(publicPagesCopy.ar)).not.toMatch(/هذا|هذه|الذي|فقط|جارٍ|من نحن/);
});
