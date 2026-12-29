import { useMutation, useMutationState, useQueryClient } from '@tanstack/react-query';
import { chatApi, notYetIn, outgoingPayload, type ChatMessage, type OutgoingMessage } from '@yallabroker/core';
import { feel } from '../ui/feel';

export const CHAT = ['mobile', 'chat'];
/** How long a message that failed stays, with its button to try again. */
const KEEP_UNSENT = 60 * 60_000;

/** The messages that were sent and are not in the server's list yet. The next one waits for the one before it, so the order stays. */
export function useOutbox(conversationId: string, messages: readonly ChatMessage[]) {
  const queryClient = useQueryClient();
  const key = ['chat', 'send', conversationId];
  const { mutate: send } = useMutation({
    mutationKey: key,
    scope: { id: key.join('/') },
    gcTime: KEEP_UNSENT,
    mutationFn: (message: OutgoingMessage) => chatApi.sendMessage(conversationId, outgoingPayload(message)),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: CHAT }),
    onError: () => feel('wrong'),
  });
  const sending = useMutationState({
    filters: { mutationKey: key, predicate: ({ state }) => state.status === 'pending' || state.status === 'error' },
    select: (mutation) => ({ mutation, message: mutation.state.variables as OutgoingMessage, error: mutation.state.error }),
  });
  return {
    send: (message: OutgoingMessage) => {
      feel('tap');
      send(message);
    },
    waiting: notYetIn(messages, sending).map(({ mutation, message, error }) => ({
      message,
      error,
      retry: () => {
        queryClient.getMutationCache().remove(mutation);
        send(message);
      },
    })),
  };
}
