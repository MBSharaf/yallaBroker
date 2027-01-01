import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ApiError, chatApi, ChatSenderType, marketplace, SavedTargetKind, writeMessage } from '@yallabroker/core';
import type { ReactNode } from 'react';
import { Alert, Pressable, Text } from 'react-native';
import { WaitingItem } from '../src/chat/MessageItem';
import { useOutbox } from '../src/chat/useOutbox';
import { HeartButton } from '../src/market/HeartButton';
import { useSavedIds } from '../src/market/useMarket';
import { LocaleProvider } from '../src/session/locale';
import { Sheet } from '../src/ui/Sheet';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../src/session/permissions', () => ({ usePermissions: () => ({ can: () => true }) }));

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
const show = (children: ReactNode) =>
  render(
    <QueryClientProvider client={queryClient}>
      <LocaleProvider>{children}</LocaleProvider>
    </QueryClientProvider>,
  );

function Heart() {
  return <HeartButton kind={SavedTargetKind.Unit} id="u-1" name="PL-101" isSaved={useSavedIds().has('u-1')} />;
}

function Outbox() {
  const { send, waiting } = useOutbox('c-1', []);
  return (
    <>
      {waiting.map((one) => <WaitingItem key={one.message.clientMessageId} {...one} />)}
      <Pressable accessibilityRole="button" onPress={() => send(writeMessage('mob', { text: 'Hello', files: [], senderType: ChatSenderType.Broker, senderDisplayName: 'Salma' }))}><Text>Send it</Text></Pressable>
    </>
  );
}

afterEach(() => {
  queryClient.clear();
  jest.restoreAllMocks();
});

test('the heart fills before the server answers, and empties when it refuses', async () => {
  let refuse: () => void = () => undefined;
  jest.spyOn(marketplace, 'saved').mockResolvedValue({ projects: [], units: [] });
  jest.spyOn(marketplace, 'save').mockReturnValue(new Promise((_resolve, reject) => (refuse = () => reject(new ApiError('offline', 503)))));
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  await show(<Heart />);
  await fireEvent.press(await screen.findByRole('button', { name: 'Save: PL-101' }));
  expect(await screen.findByRole('button', { name: 'Remove from saved: PL-101' })).toBeTruthy();
  refuse();
  expect(await screen.findByRole('button', { name: 'Save: PL-101' })).toBeTruthy();
  expect(alert).toHaveBeenCalledTimes(1);
});

test('a message that did not go stays, and goes again as the same message', async () => {
  const send = jest.spyOn(chatApi, 'sendMessage').mockRejectedValueOnce(new ApiError('offline', 503)).mockReturnValue(new Promise(() => undefined));
  await show(<Outbox />);
  await fireEvent.press(await screen.findByRole('button', { name: 'Send it' }));
  expect(await screen.findByText(/Not sent/)).toBeTruthy();
  expect(screen.getByText('Hello')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('Sending…')).toBeTruthy();
  await waitFor(() => expect(send).toHaveBeenCalledTimes(2));
  expect(send.mock.calls[1]?.[1].clientMessageId).toBe(send.mock.calls[0]?.[1].clientMessageId);
});

test('the sheet closes from its button', async () => {
  const onClose = jest.fn();
  await show(<Sheet title="Pick a city" onClose={onClose}><Text>Cairo</Text></Sheet>);
  expect(await screen.findByText('Cairo')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
  expect(onClose).toHaveBeenCalledTimes(1);
});
