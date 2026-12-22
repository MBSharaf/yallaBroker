import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { errorMessage } from '@yallabroker/core';
import { useLocale, useToast } from '@yallabroker/ui';

interface ActionOptions<Result> {
  /** Shown as a toast when it succeeds. */
  done?: string;
  /** Data to reload afterwards. */
  refresh?: QueryKey[];
  onDone?: (result: Result) => void;
}

/** A button or form action: reloads what changed, reports success, and words the error. */
export function useAction<Input = void, Result = unknown>(
  action: (input: Input) => Promise<Result>,
  { done, refresh = [], onDone }: ActionOptions<Result> = {},
) {
  const { locale } = useLocale();
  const notify = useToast();
  const queryClient = useQueryClient();

  const { mutate, isPending, error, reset } = useMutation({
    mutationFn: action,
    onSuccess: async (result) => {
      // A first load that began before the change would be reused, and would show the old data.
      await Promise.all(refresh.map((queryKey) => queryClient.cancelQueries({ queryKey })));
      await Promise.all(refresh.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
      if (done) notify(done);
      onDone?.(result);
    },
  });
  return { run: mutate, busy: isPending, error: error ? errorMessage(error, locale) : undefined, reset };
}
