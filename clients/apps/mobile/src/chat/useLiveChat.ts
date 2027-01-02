import { focusManager, useQueryClient, type QueryClient, type QueryKey } from '@tanstack/react-query';
import { connectChatHub, needsReload, spread, throttle, withMessage, type ChatMessage, type Page } from '@yallabroker/core';
import { useEffect } from 'react';
import { getCurrentAccessToken } from '../session/tokens';
import { CHAT } from './useOutbox';

/** The lists and counts that a change in any chat can move. */
const LISTS = ['list', 'waiting', 'dev-dashboard'].map((part) => [...CHAT, part]);
const accessTokenFactory = () => getCurrentAccessToken() ?? '';

/** Loads again what is on the screen. In the background it only notes that it is old. */
const reload = (queryClient: QueryClient, keys: QueryKey[]) => {
  for (const queryKey of keys) void queryClient.invalidateQueries({ queryKey, refetchType: focusManager.isFocused() ? 'active' : 'none' });
};

/** Puts a live message on the newest page of the chat. */
export function receiveMessage(queryClient: QueryClient, message: ChatMessage) {
  const queryKey = [...CHAT, 'messages', message.conversationId];
  const query = queryClient.getQueryCache().find({ queryKey });
  queryClient.setQueryData<{ pages: Page<ChatMessage>[]; pageParams: unknown[] }>(queryKey, (data) => {
    const [newest, ...older] = data?.pages ?? [];
    if (!data || !newest || older.some((page) => page.items.some(({ id }) => id === message.id))) return data;
    const next = withMessage(newest, message);
    return next === newest ? data : { ...data, pages: [next, ...older] };
  });
  // A load that is on its way may not have the message yet.
  if (query && (query.state.data === undefined || query.state.fetchStatus === 'fetching' || needsReload(message))) reload(queryClient, [queryKey]);
}

/** One connection for the whole app: it keeps the chat lists, the badge and the waiting chats current. */
export function useLiveChats(enabled: boolean) {
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!enabled) return;
    const lists = throttle(() => reload(queryClient, LISTS), 3_000);
    const back = spread(() => reload(queryClient, LISTS));
    const disconnect = connectChatHub({ accessTokenFactory, onConversationUpdated: lists, onLive: back });
    return () => {
      lists.cancel();
      back.cancel();
      disconnect();
    };
  }, [enabled, queryClient]);
}

/** The open chat: a new message goes straight to the screen. */
export function useLiveThread(conversationId: string) {
  const queryClient = useQueryClient();
  useEffect(() => {
    if (conversationId === '') return;
    const own = [[...CHAT, 'detail', conversationId], [...CHAT, 'messages', conversationId]];
    const back = spread(() => reload(queryClient, own));
    const disconnect = connectChatHub({
      conversationId,
      accessTokenFactory,
      onMessage: (message) => receiveMessage(queryClient, message),
      onStateChanged: () => reload(queryClient, own),
      onLive: back,
    });
    return () => {
      back.cancel();
      disconnect();
    };
  }, [conversationId, queryClient]);
}
