import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { errorMessage } from '@yallabroker/core';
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
      // A first load that began before the change would be reused, and would show the old data.
      await Promise.all(refresh.map((queryKey) => queryClient.cancelQueries({ queryKey })));
      await Promise.all(refresh.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
      onDone?.(result);
    },
  });
  return { run: mutate, busy: isPending, error: error ? errorMessage(error, locale) : undefined };
}
