import { useQuery } from '@tanstack/react-query';
import { chatApi, CompanyType, ConversationState, homeAreaOf, isLive, pollEvery, type ConversationSummary } from '@yallabroker/core';
import { useCurrentUser } from '../session/session';

const NONE: ConversationSummary[] = [];
const PAGE_SIZE = 50;
const REFRESH_MS = 15_000;

/** The chats that wait for this reader: brokers who asked a developer for a person, or a broker's own chats with new answers. */
export function useWaitingChats(): { chats: ConversationSummary[]; count: number } {
  const user = useCurrentUser().data;
  const isDeveloper = user?.companyType === CompanyType.Developer;
  const chats = useQuery({
    queryKey: ['mobile', 'chat', 'waiting', isDeveloper],
    queryFn: () => chatApi.listConversations({ state: isDeveloper ? ConversationState.WaitingForHuman : undefined, pageSize: PAGE_SIZE }),
    // A company that is not approved yet has no chats, and the server refuses the question.
    enabled: user !== undefined && homeAreaOf(user) === 'workspace',
    refetchInterval: () => pollEvery(isLive('chat'), REFRESH_MS),
    select: ({ items }) => (isDeveloper ? items : items.filter(({ unreadCount }) => unreadCount > 0)),
  }).data ?? NONE;
  return { chats, count: chats.length };
}
