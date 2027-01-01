import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { configure, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ApiError, auth, CompanyType, notificationsApi, toMobileDeepLink, type NotificationItem } from '@yallabroker/core';
import { notificationsCopy } from '@yallabroker/core/copy';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { ReactNode } from 'react';
import { Linking } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import NotificationsTabScreen from '../src/app/(tabs)/notifications';
import { AlertsButton } from '../src/notifications/AlertsButton';
import { AskForAlerts } from '../src/notifications/AskForAlerts';
import { LocaleProvider } from '../src/session/locale';
import { SessionProvider } from '../src/session/session';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true } }));
configure({ asyncUtilTimeout: 4_000 });

const t = notificationsCopy.ar;
const item = (id: number) =>
  ({ id: `n${id}`, type: 10, titleEn: `News ${id}`, titleAr: `خبر ${id}`, bodyEn: 'b', bodyAr: 'ن', deepLink: `/portal/chat/c${id}`, isRead: false, createdAtUtc: '2026-12-31T10:00:00Z' }) as NotificationItem;
const page = (count: number) => ({ items: Array.from({ length: count }, (_, index) => item(index + 1)), page: 1, pageSize: 25, totalCount: count, unreadCount: count });
const list = jest.spyOn(notificationsApi, 'list');
const markRead = jest.spyOn(notificationsApi, 'markRead').mockResolvedValue(undefined);
const markAllRead = jest.spyOn(notificationsApi, 'markAllRead').mockResolvedValue({ markedRead: 8 });
jest.spyOn(notificationsApi, 'unreadCount').mockResolvedValue({ unreadCount: 8 });
const allow = (granted: boolean, canAskAgain = true) =>
  jest.mocked(Notifications.getPermissionsAsync).mockResolvedValue({ granted, canAskAgain } as Notifications.NotificationPermissionsStatus);
const user = (companyType: number) =>
  jest.spyOn(auth, 'me').mockResolvedValue({ userId: 'u', fullName: 'U', companyId: 'c', companyType, companyStatus: 3, platformRole: null } as never);

async function open(children: ReactNode) {
  await render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { gcTime: 0, retry: false }, mutations: { gcTime: 0 } } })}>
        <LocaleProvider><SessionProvider>{children}</SessionProvider></LocaleProvider>
      </QueryClientProvider>
    </SafeAreaProvider>,
  );
}
const button = (name: string) => screen.findByRole('button', { name });

beforeEach(async () => {
  jest.clearAllMocks();
  list.mockReset().mockResolvedValue(page(8));
  user(CompanyType.Developer);
  allow(false);
  if (Constants.expoConfig) Constants.expoConfig.extra = { eas: { projectId: 'project-1' } };
  await SecureStore.setItemAsync('yb-locale', 'ar');
  await SecureStore.setItemAsync('yb-access-token', 'access');
  await SecureStore.deleteItemAsync('yb-push-asked');
});

it('opens the latest six in a window, and closes it before the page of one', async () => {
  await open(<AlertsButton />);
  await fireEvent.press(await button('الإشعارات: 8'));
  expect(router.push).not.toHaveBeenCalled();
  await fireEvent.press(await button(`${t.actions.openLink}: خبر 6`));
  expect(screen.queryByText('خبر 7')).toBeNull();
  expect(markRead).toHaveBeenCalledWith('n6');
  expect(router.push).toHaveBeenCalledWith('/chat/c6');
  expect(screen.queryByText('خبر 1')).toBeNull();
});

it('marks all as read, and goes to the whole list', async () => {
  await open(<AlertsButton />);
  await fireEvent.press(await button('الإشعارات: 8'));
  await fireEvent.press(await button(t.actions.markAllRead));
  await waitFor(() => expect(markAllRead).toHaveBeenCalledTimes(1));
  await fireEvent.press(await button('مشاهدة الكل'));
  expect(router.push).toHaveBeenCalledWith('/notifications');
  expect(screen.queryByText('مشاهدة الكل')).toBeNull();
});

it('offers another try in the window after an error, and says when there is nothing', async () => {
  list.mockRejectedValueOnce(new ApiError('NETWORK')).mockResolvedValue(page(0));
  await open(<AlertsButton />);
  await fireEvent.press(await button('الإشعارات: 8'));
  await fireEvent.press(await button('حاول تاني'));
  expect(await screen.findByText(t.audiences.developer.empty)).toBeTruthy();
});

it('asks once, with a reason, and keeps a no', async () => {
  await open(<AskForAlerts />);
  expect(await screen.findByText(t.phone.askText)).toBeTruthy();
  await fireEvent.press(await button(t.phone.askLater));
  await waitFor(async () => expect(await SecureStore.getItemAsync('yb-push-asked')).toBe('1'));
  expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
});

it.each([
  [CompanyType.Developer, t.audiences.developer.subtitle],
  [CompanyType.Brokerage, t.audiences.brokerage.subtitle],
])('speaks to company type %s about its own work', async (type, subtitle) => {
  user(type);
  await open(<NotificationsTabScreen />);
  expect(await screen.findByText(subtitle)).toBeTruthy();
});

it('shows a refusal in the settings, opens the settings of the phone when Android no longer asks, and has no English words', async () => {
  jest.spyOn(notificationsApi, 'preferences').mockResolvedValue([{ notificationType: 10, category: 'chat', labelEn: 'Chats', labelAr: 'رسايل', inAppEnabled: true, pushEnabled: false, emailEnabled: false }]);
  const save = jest.spyOn(notificationsApi, 'updatePreferences').mockResolvedValue([]);
  const settings = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
  allow(false, false);
  await open(<NotificationsTabScreen />);
  await fireEvent.press(await button(t.tabs.preferences));
  await fireEvent.press(await button(t.phone.openSettings));
  expect(settings).toHaveBeenCalledTimes(1);
  expect(screen.getByText(t.phone.blocked)).toBeTruthy();
  expect(await screen.findByText('على الموقع: شغال')).toBeTruthy();
  await fireEvent.press(screen.getByText('على الموبايل: مقفول'));
  expect(screen.getByText('على الموبايل: شغال')).toBeTruthy();
  await fireEvent.press(await button(t.actions.savePreferences));
  await waitFor(() => expect(save).toHaveBeenCalledWith([{ notificationType: 10, inAppEnabled: true, pushEnabled: true, emailEnabled: false }]));
});

const ID = '0199-id';
/** Every address that the server puts in a notification (`DeepLink` in backend/src), its page on the phone, and the file of that page. */
it.each([
  [`/portal/chat/${ID}`, `/chat/${ID}`, 'chat/[id]'],
  ['/portal/pipeline', '/pipeline', '(tabs)/pipeline'],
  [`/portal/pipeline?leadId=${ID}`, `/crm/lead/${ID}`, 'crm/lead/[id]'],
  [`/portal/pipeline?dealId=${ID}`, `/crm/deal/${ID}`, 'crm/deal/[id]'],
  [`/portal/crm/leads/${ID}`, `/crm/lead/${ID}`, 'crm/lead/[id]'],
  [`/portal/crm/deals/${ID}`, `/crm/deal/${ID}`, 'crm/deal/[id]'],
  ['/portal/holds', '/holds', 'holds'],
  ['/portal/price-approvals', '/price-approvals', 'price-approvals'],
  [`/portal/projects/${ID}`, `/project/${ID}`, 'project/[id]'],
  ['/portal/billing', '/plans', 'plans'],
  [`/portal/commissions?recordId=${ID}`, `/commissions/${ID}`, 'commissions/[id]'],
  [`/portal/support/${ID}`, `/support/${ID}`, 'support/[id]'],
  ['/portal/marketplace', '/marketplace', '(tabs)/marketplace'],
  ['/portal/marketplace/projects', '/marketplace', '(tabs)/marketplace'],
  [`/portal/marketplace/projects/${ID}`, `/marketplace/project/${ID}`, 'marketplace/project/[id]'],
  ['/portal/developer', '/overview', '(tabs)/overview'],
  ['/portal', '/', 'index'],
  ['/admin/verification', '/verification', '(tabs)/verification'],
  // The phone has no page for these two: the list still shows what they say.
  ['/admin/requests', '/notifications', '(tabs)/notifications'],
  [`/admin/support/${ID}`, '/notifications', '(tabs)/notifications'],
])('opens %s on the phone', (link, mobile, file) => {
  expect(toMobileDeepLink(link)).toBe(mobile);
  expect(existsSync(join(__dirname, '../src/app', `${file}.tsx`))).toBe(true);
});
