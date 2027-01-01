import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { ChatMessageType, ChatSenderType, UnitStatus, type ChatAttachment, type ChatMessage, type ReferencedUnitPreview } from '@yallabroker/core';
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { router } from 'expo-router';
import { Linking, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { MessageItem, WaitingItem, type Reader } from '../src/chat/MessageItem';
import { LocaleProvider } from '../src/session/locale';
import { secureStore } from '../src/session/secureStore';

/** The phone's player, as `expo-audio` gives it. */
interface FakePlayer {
  uri: string;
  play: jest.Mock;
  pause: jest.Mock;
  seekTo: jest.Mock;
  remove: jest.Mock;
  release: jest.Mock;
  addListener: (event: string, listener: (status: object) => void) => { remove: () => void };
  listener?: (status: object) => void;
}
const mockPlayers: FakePlayer[] = [];

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('expo-audio', () => ({
  setAudioModeAsync: jest.fn(() => Promise.resolve()),
  createAudioPlayer: jest.fn(({ uri }: { uri: string }) => {
    const player: FakePlayer = {
      uri,
      play: jest.fn(),
      pause: jest.fn(),
      seekTo: jest.fn(() => Promise.resolve()),
      remove: jest.fn(),
      release: jest.fn(),
      addListener: (_event, next) => {
        player.listener = next;
        return { remove: () => (player.listener = undefined) };
      },
    };
    mockPlayers.push(player);
    return player;
  }),
}));

const attachment = (changes: Partial<ChatAttachment> = {}): ChatAttachment => ({
  id: 'f-1', messageId: 'm-1', fileName: 'voice_1798659857400.webm', contentType: 'audio/webm', sizeBytes: 2_400_000, durationSeconds: 12, attachmentKind: ChatMessageType.VoiceNote,
  downloadUrl: 'https://files.test/voice?sig=1', urlExpiresAtUtc: '2026-12-31T10:00:00Z', createdAtUtc: '2026-12-31T09:00:00Z', ...changes,
});
const unit = (changes: Partial<ReferencedUnitPreview> = {}): ReferencedUnitPreview => ({
  unitId: 'u-1', projectId: 'p-1', projectName: 'Palm Crest', unitCode: 'PC-1', price: 6_000_000, currencyCode: 'EGP', areaSqm: 130, bedrooms: 2, status: UnitStatus.Reserved, isSummaryOnly: false, photoUrl: null, ...changes,
});
const message = (changes: Partial<ChatMessage> = {}): ChatMessage => ({
  id: 'm-1', conversationId: 'c-1', senderType: ChatSenderType.Broker, senderUserId: null, senderDisplayName: 'Omar', messageType: ChatMessageType.Text, textContent: null, deliveryStatus: 1, clientMessageId: null,
  inReplyToMessageId: null, attachments: [], referencedUnits: [], createdAtUtc: '2026-12-31T09:00:00Z', readByBrokerAtUtc: null, readByDeveloperAtUtc: null, ...changes,
});

const phone = (items: ChatMessage[], mine: Reader) => (
  <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 320, height: 640 }, insets: { top: 40, left: 0, right: 0, bottom: 20 } }}>
    <LocaleProvider>{items.map((item) => <MessageItem key={item.id} message={item} mine={mine} />)}</LocaleProvider>
  </SafeAreaProvider>
);
const open = (items: ChatMessage[], mine: Reader = 'developer') => render(phone(items, mine));
const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
/** What the phone reports about the player with this number. */
const say = (index: number, status: object) =>
  act(async () => mockPlayers[index]?.listener?.({ playing: false, isBuffering: false, didJustFinish: false, currentTime: 0, duration: 0, error: null, ...status }));
const PLAY = 'Play the voice message';
const PAUSE = 'Pause the voice message';

beforeEach(async () => {
  mockPlayers.length = 0;
  jest.clearAllMocks();
  await secureStore.remove('yb-locale');
});

describe('a voice message', () => {
  it('plays inside the chat, aloud, and never opens a browser', async () => {
    const openURL = jest.spyOn(Linking, 'openURL');
    await open([message({ attachments: [attachment()] })]);
    expect(createAudioPlayer).not.toHaveBeenCalled();
    expect(screen.getByText('Voice message')).toBeTruthy();
    expect(screen.queryByText(/webm/)).toBeNull();
    expect(screen.getByText('0:00 / 0:12')).toBeTruthy();

    await press(PLAY);
    expect(setAudioModeAsync).toHaveBeenCalledWith(expect.objectContaining({ playsInSilentMode: true, allowsRecording: false, shouldRouteThroughEarpiece: false }));
    expect(mockPlayers[0]?.play).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: PAUSE, busy: true })).toBeTruthy();

    await say(0, { playing: true, currentTime: 4 });
    expect(screen.getByText('0:04 / 0:12')).toBeTruthy();
    expect(screen.getByRole('button', { name: PAUSE, busy: false })).toBeTruthy();
    await press(PAUSE);
    expect(mockPlayers[0]?.pause).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: PLAY })).toBeTruthy();
    expect(openURL).not.toHaveBeenCalled();
  });

  it('goes to the pressed place, and only when the file allows it', async () => {
    await open([message({ attachments: [attachment()] })]);
    await press(PLAY);
    await say(0, { playing: true, currentTime: 1 });
    expect(screen.getByRole('progressbar').props.accessibilityValue).toMatchObject({ max: 12, now: 1, text: '0:01 of 0:12' });

    await say(0, { playing: true, currentTime: 1, duration: 12 });
    const bar = screen.getByRole('adjustable');
    await fireEvent(bar, 'layout', { nativeEvent: { layout: { width: 100 } } });
    await fireEvent.press(bar, { nativeEvent: { locationX: 50 } });
    expect(mockPlayers[0]?.seekTo).toHaveBeenLastCalledWith(6);
    await fireEvent(bar, 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    expect(mockPlayers[0]?.seekTo).toHaveBeenLastCalledWith(11);
  });

  it('runs from the right in Arabic', async () => {
    await secureStore.set('yb-locale', 'ar');
    await open([message({ attachments: [attachment()] })]);
    await fireEvent.press(await screen.findByRole('button', { name: 'شغّل الرسالة الصوتية' }));
    await say(0, { playing: true, currentTime: 1, duration: 12 });
    const bar = screen.getByRole('adjustable');
    expect(bar.props.accessibilityValue).toMatchObject({ text: '0:01 من 0:12' });
    await fireEvent(bar, 'layout', { nativeEvent: { layout: { width: 100 } } });
    await fireEvent.press(bar, { nativeEvent: { locationX: 25 } });
    expect(mockPlayers[0]?.seekTo).toHaveBeenLastCalledWith(9);
  });

  it('says so when the phone never answers', async () => {
    await open([message({ attachments: [attachment()] })]);
    jest.useFakeTimers();
    await press(PLAY);
    await act(async () => jest.advanceTimersByTime(21_000));
    jest.useRealTimers();
    expect(screen.getByText('The voice message did not play.')).toBeTruthy();
  });

  it('plays alone, starts over at its end, and is freed with its message', async () => {
    const second = message({ id: 'm-2', attachments: [attachment({ id: 'f-2' })] });
    const { unmount } = await open([message({ attachments: [attachment()] }), second]);
    const buttons = screen.getAllByRole('button', { name: PLAY });
    await fireEvent.press(buttons[0] as never);
    await say(0, { playing: true });
    await press(PLAY);
    expect(mockPlayers[0]?.pause).toHaveBeenCalled();
    expect(mockPlayers[1]?.play).toHaveBeenCalled();

    await say(1, { didJustFinish: true, currentTime: 12 });
    expect(mockPlayers[1]?.pause).toHaveBeenCalled();
    expect(mockPlayers[1]?.seekTo).toHaveBeenCalledWith(0);
    expect(screen.getAllByRole('button', { name: PLAY })).toHaveLength(2);
    await unmount();
    expect(mockPlayers.every(({ release }) => release.mock.calls.length === 1)).toBe(true);
  });

  it('keeps its link when the server signs a new one, then tries the new one, then says so', async () => {
    const signed = (sig: number) => [message({ attachments: [attachment({ downloadUrl: `https://files.test/voice?sig=${sig}` })] })];
    const { rerender } = await open(signed(1));
    await press(PLAY);
    await rerender(phone(signed(2), 'developer'));
    expect(mockPlayers).toHaveLength(1);

    await say(0, { error: '403' });
    expect(mockPlayers[1]?.uri).toContain('sig=2');
    expect(mockPlayers[1]?.play).toHaveBeenCalled();
    await rerender(phone(signed(3), 'developer'));
    await say(1, { error: 'no codec' });
    expect(mockPlayers).toHaveLength(2);
    expect(screen.getByText('The voice message did not play.')).toBeTruthy();

    await press('Try again');
    expect(mockPlayers[2]?.uri).toContain('sig=3');
    expect(screen.queryByText('The voice message did not play.')).toBeNull();
  });
});

it('opens a photo inside the app and a PDF outside', async () => {
  const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  const photo = attachment({ attachmentKind: ChatMessageType.Image, downloadUrl: 'https://files.test/photo' });
  const pdf = attachment({ id: 'f-2', attachmentKind: ChatMessageType.Document, fileName: 'Prices.pdf', downloadUrl: 'https://files.test/pdf' });
  await open([message({ attachments: [photo, pdf] })]);
  await fireEvent.press(screen.getByRole('imagebutton', { name: 'Open the photo' }));
  expect(screen.getByLabelText('Photo from the chat').props.resizeMode).toBe('contain');
  await press('Close');
  expect(screen.queryByLabelText('Photo from the chat')).toBeNull();
  expect(openURL).not.toHaveBeenCalled();

  expect(screen.getByText('2.3 MB')).toBeTruthy();
  await press('Open the file Prices.pdf, 2.3 MB');
  expect(openURL).toHaveBeenCalledWith('https://files.test/pdf');
});

it.each([
  ['developer', {}, 'Palm Crest · PC-1', '/unit/u-1'],
  ['broker', {}, 'Palm Crest · PC-1', '/marketplace/unit/u-1'],
  ['broker', { isSummaryOnly: true }, 'Palm Crest', '/marketplace/project/p-1'],
] as const)('shows a unit to a %s and opens it (%j)', async (reader, changes, name, path) => {
  await open([message({ referencedUnits: [unit(changes)] })], reader);
  expect(screen.getByText(name)).toBeTruthy();
  expect(screen.getByText('130 sqm, 2 BR')).toBeTruthy();
  expect(screen.queryByText('Reserved') === null).toBe('isSummaryOnly' in changes);
  await press(`Details: ${name}`);
  expect(router.push).toHaveBeenCalledWith(path);
});

it('puts the assistant with the developer, and across from the broker', async () => {
  const sideOf = (text: string) => {
    let node = screen.getByText(text).parent;
    while (node && !StyleSheet.flatten(node.props.style as object | undefined)?.hasOwnProperty('alignSelf')) node = node.parent;
    return (StyleSheet.flatten(node?.props.style as object) as { alignSelf: string }).alignSelf;
  };
  const talk = [
    message({ id: 'a', textContent: 'from the assistant', senderType: ChatSenderType.AiAssistant }),
    message({ id: 'h', textContent: 'from the employee', senderType: ChatSenderType.DeveloperHuman }),
    message({ id: 'b', textContent: 'from the broker' }),
  ];
  const { rerender } = await open(talk, 'developer');
  expect(talk.map(({ textContent }) => sideOf(textContent ?? ''))).toEqual(['flex-end', 'flex-end', 'flex-start']);
  await rerender(phone(talk, 'broker'));
  expect(talk.map(({ textContent }) => sideOf(textContent ?? ''))).toEqual(['flex-start', 'flex-start', 'flex-end']);
});

it('says in Arabic that a message was not sent, and sends it again', async () => {
  await secureStore.set('yb-locale', 'ar');
  const retry = jest.fn();
  const waiting = { clientMessageId: 'c', text: 'أهلا', files: [attachment()], senderType: ChatSenderType.Broker, senderDisplayName: 'عمر', createdAtUtc: '2026-12-31T09:00:00Z' };
  await render(<LocaleProvider><WaitingItem message={waiting} error={new Error('offline')} retry={retry} /></LocaleProvider>);
  expect(await screen.findByText('رسالة صوتية')).toBeTruthy();
  expect(screen.queryByText(/webm/)).toBeNull();
  await fireEvent.press(screen.getByRole('button'));
  expect(retry).toHaveBeenCalledTimes(1);
});
