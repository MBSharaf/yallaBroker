import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { ApiError, errorMessage } from '@yallabroker/core';
import { useLocale } from './locale';

/** A button or form action: reloads what changed, and words the error. */
export function useAction<Input = void, Result = unknown>(
  action: (input: Input) => Promise<Result>,
  { refresh = [], onDone }: { refresh?: QueryKey[]; onDone?: (result: Result) => void } = {},
) {
  const { locale } = useLocale();
  const queryClient = useQueryClient();
  const { mutate, isPending, error } = useMutation({
    mutationFn: action,
    onSuccess: async (result) => {
      await Promise.all(refresh.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
      onDone?.(result);
    },
  });
  return { run: mutate, busy: isPending, error: error ? errorMessage(error, locale) : undefined, code: error instanceof ApiError ? error.code : undefined };
}
