import { queryOptions, useQueryClient } from '@tanstack/react-query';
import {
  chatApi,
  connectChatHub,
  type ChatTypingEvent,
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
    refetchInterval: 15_000,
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
    refetchInterval: 10_000,
  });

export const developerChatDashboardQuery = queryOptions({
  queryKey: ['chat', 'developer-dashboard'],
  queryFn: () => chatApi.developerDashboard(),
  refetchInterval: 15_000,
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

export function useChatRealtime(conversationId: string | null, enabled: boolean) {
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

    const disconnect = connectChatHub({
      conversationId,
      onMessage: (msg) => {
        void queryClient.invalidateQueries({ queryKey: ['chat', 'messages', msg.conversationId] });
        void queryClient.invalidateQueries({ queryKey: ['chat', 'conversations'] });
        void queryClient.invalidateQueries({ queryKey: ['chat', 'developer-dashboard'] });
      },
      onTyping: handleTyping,
      onStateChanged: (evt) => {
        void queryClient.invalidateQueries({ queryKey: ['chat', 'detail', evt.conversationId] });
        void queryClient.invalidateQueries({ queryKey: ['chat', 'messages', evt.conversationId] });
        void queryClient.invalidateQueries({ queryKey: ['chat', 'conversations'] });
        void queryClient.invalidateQueries({ queryKey: ['chat', 'developer-dashboard'] });
      },
      onConversationUpdated: () => {
        void queryClient.invalidateQueries({ queryKey: ['chat', 'conversations'] });
        void queryClient.invalidateQueries({ queryKey: ['chat', 'developer-dashboard'] });
      },
    });

    return () => {
      if (clearTypingTimer) clearTimeout(clearTypingTimer);
      setTypingUser(null);
      disconnect();
    };
  }, [conversationId, enabled, queryClient]);

  return { typingUser };
}
