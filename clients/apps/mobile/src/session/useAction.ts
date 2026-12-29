import { useMutation, useMutationState, useQueryClient, type MutationKey, type QueryKey } from '@tanstack/react-query';
import { ApiError, errorMessage, type Toggle } from '@yallabroker/core';
import { Alert } from 'react-native';
import { feel } from '../ui/feel';
import { useLocale } from './locale';

interface ActionOptions<Input, Result> {
  /** Data to reload afterwards. */
  refresh?: QueryKey[];
  onDone?: (result: Result) => void;
  /** Actions with the same key wait for one another, and `usePending` lists the ones on their way. */
  queue?: MutationKey;
  /** Changes stored data at once. It goes back to what it was when the action fails. */
  instant?: { key: QueryKey; change: (data: unknown, input: Input) => unknown };
  /** For an action with no place of its own to show an error. */
  alertError?: boolean;
}

/** A button or form action: reloads what changed, answers in the hand, and words the error. */
export function useAction<Input = void, Result = unknown>(
  action: (input: Input) => Promise<Result>,
  { refresh = [], onDone, queue, instant, alertError = false }: ActionOptions<Input, Result> = {},
) {
  const { locale } = useLocale();
  const queryClient = useQueryClient();
  const { mutate, isPending, error } = useMutation({
    mutationKey: queue,
    scope: queue && { id: queue.join('/') },
    mutationFn: action,
    onMutate: async (input) => {
      if (!instant) return [];
      await queryClient.cancelQueries({ queryKey: instant.key });
      const before = queryClient.getQueriesData({ queryKey: instant.key });
      for (const [queryKey, data] of before) queryClient.setQueryData(queryKey, instant.change(data, input));
      return before;
    },
    onError: (failure, _input, before) => {
      for (const [queryKey, data] of before ?? []) queryClient.setQueryData(queryKey, data);
      feel('wrong');
      if (alertError) Alert.alert(errorMessage(failure, locale));
    },
    onSuccess: async (result) => {
      // An instant action answered when it was pressed. One that changed nothing has no good news.
      if (refresh.length > 0 && !queue && !instant) feel('done');
      await Promise.all(refresh.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
      onDone?.(result);
    },
  });
  return { run: mutate, busy: isPending, error: error ? errorMessage(error, locale) : undefined, code: error instanceof ApiError ? error.code : undefined };
}

/** The toggles of a queue that the server has not answered yet, oldest first. */
export const usePending = (queue: MutationKey) =>
  useMutationState({ filters: { mutationKey: queue, status: 'pending' }, select: ({ state }) => state.variables as Toggle });
