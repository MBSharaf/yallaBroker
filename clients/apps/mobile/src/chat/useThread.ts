import { useInfiniteQuery, type InfiniteData } from '@tanstack/react-query';
import { chatApi, isLive, pollEvery, type ChatMessage } from '@yallabroker/core';
import type { Page } from '@yallabroker/core';
import { CHAT } from './useOutbox';

const PAGE_SIZE = 40;
const REFRESH_MS = 6_000;

/**
 * All loaded messages, the newest first. The server's first page is the newest one, with its oldest message on top.
 * A message that arrives between two requests moves one along to the next page, so the same one can come twice.
 */
function newestFirst({ pages }: InfiniteData<Page<ChatMessage>>) {
  const byId = new Map(pages.flatMap(({ items }) => [...items].reverse()).map((message) => [message.id, message]));
  return { messages: [...byId.values()], total: pages[0]?.totalCount ?? 0 };
}

/** The messages of a chat, page after page. Every refresh reloads the loaded pages together, so none is lost between them. */
export const useThread = (conversationId: string) =>
  useInfiniteQuery({
    queryKey: [...CHAT, 'messages', conversationId],
    queryFn: ({ pageParam }) => chatApi.listMessages(conversationId, { page: pageParam, pageSize: PAGE_SIZE }),
    initialPageParam: 1,
    getNextPageParam: ({ page, pageSize, totalCount }) => (page * pageSize < totalCount ? page + 1 : undefined),
    enabled: conversationId !== '',
    refetchInterval: () => pollEvery(isLive('chat', conversationId), REFRESH_MS),
    select: newestFirst,
  });
