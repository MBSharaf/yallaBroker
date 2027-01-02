import { focusManager, queryOptions, useQueryClient, type QueryClient, type QueryKey } from '@tanstack/react-query';
import {
  chatApi,
  CompanyType,
  connectChatHub,
  ChatSenderType,
  isLive,
  needsReload,
  pollEvery,
  spread,
  throttle,
  withMessage,
  type ChatMessage,
  type ChatMessagesReadEvent,
  type ChatTypingEvent,
  type Page,
  type ConversationStateValue,
  type WebhookDeliveryStatusValue,
} from '@yallabroker/core';
import { useEffect, useState } from 'react';

export const chatConversationsQuery = (params?: {
  state?: ConversationStateValue;
  search?: string;
  unreadOnly?: boolean;
}) =>
  queryOptions({
    queryKey: ['chat', 'conversations', params ?? {}],
    queryFn: () => chatApi.listConversations({ ...params, pageSize: 50 }),
    refetchInterval: () => pollEvery(isLive('chat'), 15_000),
  });

export const chatDetailQuery = (conversationId: string) =>
  queryOptions({
    queryKey: ['chat', 'detail', conversationId],
    queryFn: () => chatApi.getConversation(conversationId),
  });

export const chatMessagesQuery = (conversationId: string) =>
  queryOptions({
    queryKey: ['chat', 'messages', conversationId],
    queryFn: () => chatApi.listMessages(conversationId, { page: 1, pageSize: 80 }),
    refetchInterval: () => pollEvery(isLive('chat', conversationId), 10_000),
  });

export const developerChatDashboardQuery = queryOptions({
  queryKey: ['chat', 'developer-dashboard'],
  queryFn: () => chatApi.developerDashboard(),
  refetchInterval: () => pollEvery(isLive('chat'), 15_000),
});

export const aiAgentConfigQuery = queryOptions({
  queryKey: ['chat', 'agent-config'],
  queryFn: () => chatApi.getAgentConfig(),
});

export const webhookDeliveriesQuery = (params?: { status?: WebhookDeliveryStatusValue }) =>
  queryOptions({
    queryKey: ['chat', 'webhook-deliveries', params ?? {}],
    queryFn: () => chatApi.listWebhookDeliveries({ ...params, pageSize: 30 }),
  });

/** Loads again what is on the screen. A hidden tab only notes that it is old, and loads it when it is opened. */
export const reload = (queryClient: QueryClient, ...keys: QueryKey[]) => {
  for (const queryKey of keys) void queryClient.invalidateQueries({ queryKey, refetchType: focusManager.isFocused() ? 'active' : 'none' });
};

export const CHAT_LISTS: QueryKey[] = [['chat', 'conversations'], ['chat', 'developer-dashboard']];

/** Puts a live message into the loaded chat, instead of loading the whole page of messages again. */
export function receiveMessage(queryClient: QueryClient, message: ChatMessage) {
  const queryKey = ['chat', 'messages', message.conversationId];
  const query = queryClient.getQueryCache().find({ queryKey });
  queryClient.setQueryData<Page<ChatMessage>>(queryKey, (page) => page && withMessage(page, message));
  // A load that is on its way may not have the message yet.
  if (query && (query.state.data === undefined || query.state.fetchStatus === 'fetching' || needsReload(message))) reload(queryClient, queryKey);
}

/** Draws the read mark without asking the server. */
function markSeen(queryClient: QueryClient, { conversationId, readerCompanyType, readAtUtc }: ChatMessagesReadEvent) {
  const byDeveloper = readerCompanyType === CompanyType.Developer;
  queryClient.setQueryData<Page<ChatMessage>>(['chat', 'messages', conversationId], (page) => page && {
    ...page,
    items: page.items.map((message) => {
      if (byDeveloper !== (message.senderType === ChatSenderType.Broker)) return message;
      return byDeveloper
        ? { ...message, readByDeveloperAtUtc: message.readByDeveloperAtUtc ?? readAtUtc }
        : { ...message, readByBrokerAtUtc: message.readByBrokerAtUtc ?? readAtUtc };
    }),
  });
}

/** `pause` is the shortest time between two loads of the lists that events cause. */
export function useChatRealtime(conversationId: string | null, enabled: boolean, pause = 2_500) {
  const queryClient = useQueryClient();
  const [typingUser, setTypingUser] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) return;

    let clearTypingTimer: ReturnType<typeof setTimeout> | undefined;

    const handleTyping = (evt: ChatTypingEvent) => {
      if (evt.conversationId !== conversationId) return;
      if (clearTypingTimer) clearTimeout(clearTypingTimer);
      if (!evt.isTyping) {
        setTypingUser(null);
        return;
      }
      setTypingUser(evt.displayName);
      clearTypingTimer = setTimeout(() => setTypingUser(null), 8_000);
    };

    const lists = throttle(() => reload(queryClient, ...CHAT_LISTS), pause);
    const back = spread(() => reload(queryClient, ...CHAT_LISTS, ...(conversationId ? [['chat', 'detail', conversationId], ['chat', 'messages', conversationId]] : [])));

    const disconnect = connectChatHub({
      conversationId,
      onMessage: (msg) => {
        receiveMessage(queryClient, msg);
        lists();
      },
      onTyping: handleTyping,
      onStateChanged: (evt) => {
        reload(queryClient, ['chat', 'detail', evt.conversationId], ['chat', 'messages', evt.conversationId]);
        lists();
      },
      onConversationUpdated: lists,
      onMessagesRead: (evt) => markSeen(queryClient, evt),
      // Loads once what was missed, and restarts the timers at their new pace.
      onLive: back,
    });

    return () => {
      if (clearTypingTimer) clearTimeout(clearTypingTimer);
      setTypingUser(null);
      lists.cancel();
      back.cancel();
      disconnect();
    };
  }, [conversationId, enabled, pause, queryClient]);

  return { typingUser };
}
