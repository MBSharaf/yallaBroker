import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { auth, chatApi, configureApi, ChatSenderType, CompanyStatus, CompanyType, ConversationState, team, type ChatMessage, type ConversationSummary } from '@yallabroker/core';
import { router, useLocalSearchParams } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import ChatTabScreen from '../src/app/(tabs)/chat';
import MobileChatConversationScreen from '../src/app/chat/[id]';
import { stopVoiceNotes } from '../src/chat/useVoiceNote';
import { WaitingChatPopup } from '../src/chat/WaitingChatPopup';
import { LocaleProvider } from '../src/session/locale';
import { EVERY_PERMISSION } from './permissions';

const TOP = 47;
const BOTTOM = 34;
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }) }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: jest.fn(() => ({ id: 'c-1' })),
}));
jest.mock('../src/session/session', () => {
  const { useQuery } = jest.requireActual<typeof import('@tanstack/react-query')>('@tanstack/react-query');
  const core = jest.requireActual<typeof import('@yallabroker/core')>('@yallabroker/core');
  return { useCurrentUser: () => useQuery({ queryKey: ['me'], queryFn: () => core.auth.me() }), useHasMenu: () => false };
});
const mockRecorder = { uri: 'file:///voice.m4a', prepareToRecordAsync: jest.fn(() => Promise.resolve()), record: jest.fn(), stop: jest.fn(() => Promise.resolve()) };
jest.mock('expo-audio', () => ({
  RecordingPresets: {},
  requestRecordingPermissionsAsync: () => Promise.resolve({ granted: true }),
  setAudioModeAsync: () => Promise.resolve(),
  useAudioRecorder: () => mockRecorder,
  useAudioRecorderState: () => ({ durationMillis: 7_400 }),
}));
jest.mock('../src/chat/useVoiceNote', () => ({ stopVoiceNotes: jest.fn() }));
// The content of a message has its own tests.
jest.mock('../src/chat/MessageItem', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    MessageItem: ({ message }: { message: ChatMessage }) => <Text>{message.textContent}</Text>,
    WaitingItem: ({ message }: { message: { text: string } }) => <Text>{`waiting: ${message.text}`}</Text>,
  };
});

const chat = (over: Partial<ConversationSummary> = {}): ConversationSummary => ({
  id: 'c-1', developerTenantId: 't-dev', developerName: 'Palm Crest', brokerageTenantId: 't-brk', brokerageName: 'Nile Horizon', brokerUserId: 'u-brk', brokerDisplayName: 'Salma Adel',
  contextProjectId: 'p-1', contextProjectName: 'Palm Lagoon', contextUnitId: null, contextUnitCode: null, state: ConversationState.AiActive, assistantDisplayNameEn: 'Palm AI', assistantDisplayNameAr: 'مساعد بالم',
  activeHumanEmployeeId: null, activeHumanDisplayName: null, takeoverStartedAtUtc: null, takeoverEndedAtUtc: null, escalationReason: null, lastMessagePreview: 'Hello', lastMessageAtUtc: '2026-12-21T12:00:00Z',
  unreadCount: 0, rowVersion: 'AQ==', brokerRating: null, ...over,
});
const message = (number: number): ChatMessage => ({
  id: `m-${number}`, conversationId: 'c-1', senderType: ChatSenderType.AiAssistant, senderUserId: null, senderDisplayName: 'Palm AI', messageType: 1, textContent: `Message ${number}`, deliveryStatus: 1,
  clientMessageId: null, inReplyToMessageId: null, attachments: [], referencedUnits: [], createdAtUtc: '2026-12-21T12:00:00Z', readByBrokerAtUtc: null, readByDeveloperAtUtc: null,
});
/** As the server pages them: the first page is the newest one, and each page has its oldest message first. */
const pageOf = (count: number, page = 1, pageSize = 40) => {
  const last = count - (page - 1) * pageSize;
  const first = Math.max(1, last - pageSize + 1);
  return { items: Array.from({ length: last - first + 1 }, (_, index) => message(first + index)), page, pageSize, totalCount: count, hasNextPage: first > 1 };
};
const list = (items: ConversationSummary[]) => ({ items, page: 1, pageSize: 50, totalCount: items.length, hasNextPage: false });

let count = 3;
let queryClient = new QueryClient();
const show = (children: ReactNode) => {
  queryClient.clear();
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={queryClient}><LocaleProvider>{children}</LocaleProvider></QueryClientProvider>);
};
function signIn(companyType: number, summary = chat()) {
  jest.spyOn(auth, 'me').mockResolvedValue({ userId: 'u-1', companyStatus: CompanyStatus.Approved, companyType, fullName: 'Karim Mansour' } as never);
  jest.spyOn(team, 'myPermissions').mockResolvedValue({ effectivePermissions: EVERY_PERMISSION, isCompanyOwner: true } as never);
  jest.spyOn(chatApi, 'getConversation').mockResolvedValue({ summary, isAiAgentEnabled: true, takeoverHistory: [], sharedAttachments: [] });
}
const scrollTo = (y: number) =>
  fireEvent.scroll(screen.getByTestId('thread'), { nativeEvent: { contentOffset: { x: 0, y }, contentSize: { width: 320, height: 4_000 }, layoutMeasurement: { width: 320, height: 400 } } });
const styleOf = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID).props.style as object) as Record<string, unknown>;

beforeEach(async () => {
  count = 3;
  jest.mocked(router.push).mockClear();
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: 'c-1' });
  await SecureStore.deleteItemAsync('yb-chats-put-off');
  await SecureStore.deleteItemAsync('yb-locale');
  jest.spyOn(chatApi, 'markRead').mockResolvedValue(undefined as never);
  jest.spyOn(chatApi, 'listMessages').mockImplementation((_id, params) => Promise.resolve(pageOf(count, params?.page, params?.pageSize)));
  jest.spyOn(chatApi, 'listConversations').mockResolvedValue(list([]));
});
afterEach(async () => {
  // First the screen, or its data would start timers that keep the run open.
  await cleanup();
  queryClient.clear();
  jest.restoreAllMocks();
});

it('opens at the newest message, in a list that begins there', async () => {
  signIn(CompanyType.Brokerage);
  await show(<MobileChatConversationScreen />);
  expect(await screen.findByText('Message 3')).toBeTruthy();
  const shown = within(screen.getByTestId('thread')).getAllByText(/^Message/).map((text) => text.props.children as string);
  expect(shown).toEqual(['Message 3', 'Message 2', 'Message 1']);
  expect(screen.getByText('The assistant is answering')).toBeTruthy();
  await waitFor(() => expect(chatApi.markRead).toHaveBeenCalledWith('c-1'));
});

it('keeps the take-over button under the list, clear of the bar of the phone', async () => {
  signIn(CompanyType.Developer, chat({ state: ConversationState.WaitingForHuman }));
  await show(<MobileChatConversationScreen />);
  const button = await screen.findByRole('button', { name: 'Take over the chat' });
  expect(within(screen.getByTestId('thread')).queryByText('Take over the chat')).toBeNull();
  expect(within(screen.getByTestId('thread-footer')).getByRole('button', { name: 'Take over the chat' })).toBe(button);
  expect(styleOf('thread-footer').position).toBeUndefined();
  expect(styleOf('thread-footer').paddingBottom).toBeGreaterThanOrEqual(BOTTOM);
});

it('asks at once to take over when it opens with join, and takes over after a yes', async () => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: 'c-1', join: '1' });
  signIn(CompanyType.Developer, chat({ state: ConversationState.WaitingForHuman }));
  const takeover = jest.spyOn(chatApi, 'takeover').mockResolvedValue(chat({ state: ConversationState.HumanActive }));
  await show(<MobileChatConversationScreen />);
  await fireEvent.press(await screen.findByRole('button', { name: 'Join the chat' }));
  await waitFor(() => expect(takeover).toHaveBeenCalledWith('c-1', 'AQ=='));
});

it('tells a reader of old messages about a new one, and not a reader at the end', async () => {
  signIn(CompanyType.Brokerage);
  await show(<MobileChatConversationScreen />);
  await screen.findByText('Message 3');
  const refresh = () => act(async () => queryClient.invalidateQueries({ queryKey: ['mobile', 'chat', 'messages'] }));

  count = 4;
  await refresh();
  expect(await screen.findByText('Message 4')).toBeTruthy();
  expect(screen.queryByText('New messages')).toBeNull();

  await scrollTo(600);
  expect(screen.queryByText('New messages')).toBeNull();
  count = 5;
  await refresh();
  expect(await screen.findByText('New messages')).toBeTruthy();
  await scrollTo(0);
  expect(screen.queryByText('New messages')).toBeNull();
});

it('loads the older messages when the reader reaches the top', async () => {
  count = 60;
  signIn(CompanyType.Brokerage);
  await show(<MobileChatConversationScreen />);
  await screen.findByText('Message 60');
  await fireEvent(screen.getByTestId('thread'), 'endReached', { distanceFromEnd: 0 });
  await waitFor(() => expect(chatApi.listMessages).toHaveBeenCalledWith('c-1', { page: 2, pageSize: 40 }));
  await waitFor(() => expect(queryClient.getQueryData<{ pages: unknown[] }>(['mobile', 'chat', 'messages', 'c-1'])?.pages).toHaveLength(2));
});

it('shows a message that is being sent under the newest one', async () => {
  signIn(CompanyType.Brokerage);
  jest.spyOn(chatApi, 'sendMessage').mockReturnValue(new Promise(() => undefined));
  await show(<MobileChatConversationScreen />);
  await fireEvent.changeText(await screen.findByLabelText('Type a message…'), 'Any sea view?');
  await fireEvent.press(screen.getByRole('button', { name: 'Send' }));
  expect(await screen.findByText('waiting: Any sea view?')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Record a voice note' })).toBeTruthy();
});

it('stops a voice note that plays before it records, and gives the recording the whole line', async () => {
  signIn(CompanyType.Brokerage);
  await show(<MobileChatConversationScreen />);
  await fireEvent.press(await screen.findByRole('button', { name: 'Record a voice note' }));
  expect(await screen.findByText('0:07')).toBeTruthy();
  expect(stopVoiceNotes).toHaveBeenCalledTimes(1);
  expect(jest.mocked(stopVoiceNotes).mock.invocationCallOrder[0]).toBeLessThan(mockRecorder.record.mock.invocationCallOrder[0] ?? 0);
  expect(screen.queryByLabelText('Type a message…')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Throw it away' }));
  expect(await screen.findByLabelText('Type a message…')).toBeTruthy();
});

it('sends a voice note to the full address of the server, because a phone has no address of its own', async () => {
  signIn(CompanyType.Brokerage);
  configureApi({ baseUrl: 'https://api.test', headers: () => ({}), refresh: () => Promise.resolve(false), onSignedOut: () => undefined });
  jest.spyOn(chatApi, 'prepareAttachment').mockResolvedValue({ attachmentId: 'a-1', storageKey: 'k', uploadUrl: '/api/v1/local-storage/k?sig=1', method: 'PUT', expiresAtUtc: '', requiredHeaders: {} });
  const confirm = jest.spyOn(chatApi, 'confirmAttachment').mockReturnValue(new Promise(() => undefined));
  const fetched = jest.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true, blob: () => Promise.resolve({ size: 9 }) } as unknown as Response);
  await show(<MobileChatConversationScreen />);
  await fireEvent.press(await screen.findByRole('button', { name: 'Record a voice note' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Send the voice note' }));
  await waitFor(() => expect(confirm).toHaveBeenCalledWith('c-1', 'a-1'));
  expect(fetched).toHaveBeenCalledWith('https://api.test/api/v1/local-storage/k?sig=1', expect.objectContaining({ method: 'PUT' }));
  fetched.mockRestore();
});

describe('the banner of a waiting chat', () => {
  const asked = chat({ state: ConversationState.WaitingForHuman, escalationReason: 'broker asking about commission' });
  const open = { name: 'Open the chat: Salma Adel from Nile Horizon is waiting for an answer.' };

  it('stays away after "later", also when the app starts again, until a new request', async () => {
    signIn(CompanyType.Developer);
    jest.mocked(chatApi.listConversations).mockResolvedValue(list([asked]));
    const first = await show(<WaitingChatPopup />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Later' }));
    expect(screen.queryByRole('button', open)).toBeNull();
    await first.unmount();

    const second = await show(<WaitingChatPopup />);
    await waitFor(() => expect(queryClient.getQueryData(['mobile', 'chat', 'waiting', true])).toBeDefined());
    expect(screen.queryByRole('button', open)).toBeNull();
    await second.unmount();

    jest.mocked(chatApi.listConversations).mockResolvedValue(list([{ ...asked, lastMessageAtUtc: '2026-12-22T09:00:00Z' }]));
    await show(<WaitingChatPopup />);
    await fireEvent.press(await screen.findByRole('button', open));
    expect(router.push).toHaveBeenCalledWith('/chat/c-1?join=1');
  });

  it('never shows an English reason in Arabic', async () => {
    await SecureStore.setItemAsync('yb-locale', 'ar');
    signIn(CompanyType.Developer);
    jest.mocked(chatApi.listConversations).mockResolvedValue(list([asked]));
    await show(<WaitingChatPopup />);
    expect(await screen.findByText('البروكر محتاج موظف يرد عليه.')).toBeTruthy();
    expect(screen.queryByText(/commission/)).toBeNull();
  });
});

it('puts the chats that wait for a person first, with what is not read', async () => {
  signIn(CompanyType.Developer);
  jest.spyOn(chatApi, 'developerDashboard').mockRejectedValue(new Error('not needed'));
  const waiting = chat({ id: 'c-2', brokerDisplayName: 'Omar', state: ConversationState.WaitingForHuman, unreadCount: 3 });
  jest.mocked(chatApi.listConversations).mockResolvedValue(list([chat(), waiting]));
  await show(<ChatTabScreen />);
  expect(await screen.findByText('3')).toBeTruthy();
  const names = screen.getAllByRole('button', { name: /^Nile Horizon/ }).map((row) => row.props.accessibilityLabel as string);
  expect(names).toEqual(['Nile Horizon · Omar: 3 new messages', 'Nile Horizon · Salma Adel']);
});

it('starts its header under the clock', async () => {
  signIn(CompanyType.Brokerage);
  await show(<MobileChatConversationScreen />);
  await screen.findByText('Message 3');
  expect(styleOf('chat-header').paddingTop).toBeGreaterThanOrEqual(TOP);
});
