import { expect, it } from 'vitest';
import { ChatSenderType, notYetIn, outgoingAsMessage, outgoingPayload, readInstantly, withPending, writeMessage } from './index';

it('shows a press before the server answers, and the last press wins', () => {
  expect([...withPending(['a'], [{ id: 'b', on: true }, { id: 'a', on: false }])]).toEqual(['b']);
  expect([...withPending(['a'], [{ id: 'a', on: false }, { id: 'a', on: true }])]).toEqual(['a']);
  expect([...withPending(['a'], [])]).toEqual(['a']);
});

it('marks notifications as read in lists and counts, and leaves other data alone', () => {
  const list = { items: [{ id: '1', isRead: false }, { id: '2', isRead: false }], unreadCount: 2 };
  expect(readInstantly(list, '1')).toEqual({ items: [{ id: '1', isRead: true }, { id: '2', isRead: false }], unreadCount: 1 });
  expect(readInstantly(list)).toEqual({ items: [{ id: '1', isRead: true }, { id: '2', isRead: true }], unreadCount: 0 });
  expect(readInstantly({ unreadCount: 0 }, '1')).toEqual({ unreadCount: 0 });
  const preferences = [{ pushEnabled: true }];
  expect(readInstantly(preferences)).toBe(preferences);
  expect(readInstantly(undefined)).toBeUndefined();
});

it('draws a message before it is sent, and drops the copy once the server has it', () => {
  const message = writeMessage('web', { text: 'Hello', files: [], senderType: ChatSenderType.Broker, senderDisplayName: 'Salma' });
  const drawn = outgoingAsMessage('c1', message);
  expect(drawn.textContent).toBe('Hello');
  expect(outgoingPayload(message).clientMessageId).toBe(drawn.clientMessageId);
  expect(notYetIn([], [{ message }])).toHaveLength(1);
  expect(notYetIn([drawn], [{ message }])).toHaveLength(0);
});
