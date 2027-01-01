import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError, chatApi, configureApi, ChatMessageType, ConversationState, outgoingAsMessage, type ChatMessage, type ConversationDetail, type OutgoingMessage, type SendChatMessagePayload } from '@yallabroker/core';
import { chatCopy } from '@yallabroker/core/copy';
import { beforeEach, expect, it, vi } from 'vitest';
import { renderApp } from '../test/renderApp';
import { ChatThreadPane } from './ChatThreadPane';

vi.mock('../session/session', () => ({ useUser: () => ({ fullName: 'Salma Adel' }) }));
vi.mock('../portal/permissions', () => ({ usePermissions: () => ({ can: () => true }) }));

const DETAIL = {
  summary: { id: 'c-1', state: ConversationState.HumanActive, developerName: 'Palm Crest', brokerDisplayName: 'Salma Adel', assistantDisplayNameEn: 'Assistant' },
} as ConversationDetail;

let stored: ChatMessage[];
const keep = (payload: SendChatMessagePayload) => {
  const message = outgoingAsMessage('c-1', { clientMessageId: payload.clientMessageId, text: payload.textContent, files: [], senderType: 1, senderDisplayName: 'Salma Adel', createdAtUtc: '2026-12-29T10:00:00Z' } as OutgoingMessage);
  stored.push({ ...message, id: `server-${stored.length}` });
  return message;
};

beforeEach(() => {
  stored = [];
  vi.spyOn(chatApi, 'markRead').mockResolvedValue(undefined);
  vi.spyOn(chatApi, 'listMessages').mockImplementation(() => Promise.resolve({ items: [...stored], totalCount: stored.length, page: 1, pageSize: 80, hasNextPage: false }));
});

const open = async () => {
  renderApp(<ChatThreadPane detail={DETAIL} t={chatCopy('en')} isDeveloper={false} typingUser={null} />);
  await waitFor(() => expect(chatApi.listMessages).toHaveBeenCalled());
  return screen.getByPlaceholderText(chatCopy('en').composerPlaceholder);
};

it('shows a message before the server answers, and keeps the order of two', async () => {
  const answers: (() => void)[] = [];
  const send = vi.spyOn(chatApi, 'sendMessage').mockImplementation((_id, payload) => new Promise((resolve) => answers.push(() => resolve(keep(payload)))));
  const box = await open();

  await userEvent.type(box, 'First{Enter}');
  expect(await screen.findByText('First')).toBeVisible();
  expect(screen.getByText('Sending…')).toBeVisible();
  expect(box).toHaveValue('');

  await userEvent.type(box, 'Second{Enter}');
  expect(await screen.findByText('Second')).toBeVisible();
  expect(send).toHaveBeenCalledTimes(1);

  answers[0]?.();
  await waitFor(() => expect(send).toHaveBeenCalledTimes(2));
  answers[1]?.();
  await waitFor(() => expect(screen.queryByText('Sending…')).not.toBeInTheDocument());
  expect(screen.getAllByText(/^(First|Second)$/).map((node) => node.textContent)).toEqual(['First', 'Second']);
});

it('keeps a message that did not go, and sends the same one again', async () => {
  const send = vi.spyOn(chatApi, 'sendMessage').mockRejectedValueOnce(new ApiError('offline', 503)).mockImplementation((_id, payload) => Promise.resolve(keep(payload)));
  await userEvent.type(await open(), 'Is it available?{Enter}');

  expect(await screen.findByText(/Not sent/)).toBeVisible();
  expect(screen.getByText('Is it available?')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

  await waitFor(() => expect(screen.queryByText(/Not sent/)).not.toBeInTheDocument());
  await waitFor(() => expect(stored).toHaveLength(1));
  expect(screen.getAllByText('Is it available?')).toHaveLength(1);
  expect(send.mock.calls[0]?.[1].clientMessageId).toBe(send.mock.calls[1]?.[1].clientMessageId);
});

it('does not reload a recording when the server signs its link again', async () => {
  let signed = 0;
  vi.spyOn(chatApi, 'listMessages').mockImplementation(() => {
    signed += 1;
    const recording = { id: 'a-1', attachmentKind: ChatMessageType.VoiceNote, fileName: 'voice.webm', durationSeconds: 21, downloadUrl: `/files/voice.webm?sig=${signed}` };
    const message = { id: 'm-1', senderType: 1, senderDisplayName: 'Salma Adel', textContent: null, attachments: [recording], referencedUnits: [], createdAtUtc: '2026-12-29T10:00:00Z' };
    return Promise.resolve({ items: [message, ...stored], totalCount: 1, page: 1, pageSize: 80, hasNextPage: false } as never);
  });
  vi.spyOn(chatApi, 'sendMessage').mockImplementation((_id, payload) => Promise.resolve(keep(payload)));
  const box = await open();
  const player = await waitFor(() => {
    const found = document.querySelector('audio');
    expect(found).not.toBeNull();
    return found as HTMLAudioElement;
  });

  await userEvent.type(box, 'Hello{Enter}');
  await waitFor(() => expect(signed).toBeGreaterThan(1));
  await screen.findByText('Hello');

  expect(player).toHaveAttribute('src', '/files/voice.webm?sig=1');
  // A link that stopped working gives way to the newest one.
  fireEvent.error(player);
  expect(player).toHaveAttribute('src', `/files/voice.webm?sig=${signed}`);
});

it('shows the photo and the facts of a unit, and opens its own page', async () => {
  configureApi({ baseUrl: 'http://localhost', headers: () => ({}), refresh: () => Promise.resolve(false), onSignedOut: () => undefined });
  const unit = { unitId: 'u-101', projectId: 'p-1', projectName: 'Palm Lagoon', unitCode: 'PL-101', price: 6500000, currencyCode: 'EGP', areaSqm: 165, bedrooms: 3, status: 1, isSummaryOnly: false };
  const message = { id: 'm-1', senderType: 2, senderDisplayName: 'Assistant', textContent: 'Here are two', attachments: [], createdAtUtc: '2026-12-29T10:00:00Z', referencedUnits: [{ ...unit, photoUrl: '/files/u-101.jpg' }, { ...unit, unitId: 'u-102', unitCode: 'PL-102', photoUrl: null }] };
  vi.spyOn(chatApi, 'listMessages').mockResolvedValue({ items: [message], totalCount: 1, page: 1, pageSize: 80, hasNextPage: false } as never);
  await open();

  const withPhoto = await screen.findByRole('link', { name: /PL-101/ });
  expect(withPhoto).toHaveAttribute('href', '/portal/marketplace/units/u-101');
  expect(withPhoto).toHaveTextContent(/165 sqm.*3.*6,500,000.*Available/);
  expect(withPhoto.querySelector('img')?.getAttribute('src')).toContain('/files/u-101.jpg');
  expect(screen.getByRole('link', { name: /PL-102/ }).querySelector('img')).toBeNull();
});
