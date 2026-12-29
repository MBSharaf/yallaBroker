import { ChatMessageDeliveryStatus, ChatMessageType, type ChatAttachment, type ChatMessage, type ChatSenderTypeValue } from './chat';

/** A press that shows its result at once, while the request is still on its way. */
export interface Toggle {
  id: string;
  on: boolean;
}

/** What the server has, changed by the presses that it has not answered yet. A press that fails leaves the list, and its change with it. */
export function withPending(known: Iterable<string>, pending: readonly Toggle[]) {
  const ids = new Set(known);
  for (const { id, on } of pending) {
    if (on) ids.add(id);
    else ids.delete(id);
  }
  return ids;
}

/** Marks one notification as read, or all of them, in a stored list or a stored count. Anything else comes back as it was. */
export function readInstantly<Data>(data: Data, id?: string): Data {
  if (typeof data !== 'object' || data === null || !('unreadCount' in data)) return data;
  const { unreadCount } = data as { unreadCount: number };
  const next = { ...data, unreadCount: id === undefined ? 0 : Math.max(0, unreadCount - 1) };
  if (!('items' in data) || !Array.isArray(data.items)) return next;
  return { ...next, items: data.items.map((item: { id: string }) => (id === undefined || item.id === id ? { ...item, isRead: true } : item)) };
}

/** A chat message that was written and may not have reached the server. */
export interface OutgoingMessage {
  /** The server keeps one message for each of these, so sending it again can never write it twice. */
  clientMessageId: string;
  text: string;
  files: ChatAttachment[];
  senderType: ChatSenderTypeValue;
  senderDisplayName: string;
  createdAtUtc: string;
}

export function writeMessage(from: 'web' | 'mob', message: Pick<OutgoingMessage, 'text' | 'files' | 'senderType' | 'senderDisplayName'>): OutgoingMessage {
  return { ...message, clientMessageId: `${from}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, createdAtUtc: new Date().toISOString() };
}

export const outgoingPayload = ({ clientMessageId, text, files }: OutgoingMessage) => ({
  messageType: files[0]?.attachmentKind ?? ChatMessageType.Text,
  textContent: text || null,
  attachmentIds: files.map((file) => file.id),
  clientMessageId,
});

/** The same message as the chat draws it, before the server has it. */
export const outgoingAsMessage = (conversationId: string, message: OutgoingMessage): ChatMessage => ({
  id: message.clientMessageId,
  conversationId,
  senderType: message.senderType,
  senderUserId: null,
  senderDisplayName: message.senderDisplayName,
  messageType: message.files[0]?.attachmentKind ?? ChatMessageType.Text,
  textContent: message.text || null,
  deliveryStatus: ChatMessageDeliveryStatus.Sent,
  clientMessageId: message.clientMessageId,
  inReplyToMessageId: null,
  attachments: message.files,
  referencedUnits: [],
  createdAtUtc: message.createdAtUtc,
  readByBrokerAtUtc: null,
  readByDeveloperAtUtc: null,
});

/** The outgoing messages that the server's list does not hold yet. */
export const notYetIn = <Sending extends { message: OutgoingMessage }>(messages: readonly ChatMessage[], sending: readonly Sending[]) =>
  sending.filter(({ message }) => !messages.some(({ clientMessageId }) => clientMessageId === message.clientMessageId));
