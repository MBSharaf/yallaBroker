import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { ApiError, errorMessage } from '@yallabroker/core';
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
      await Promise.all(refresh.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
      if (done) notify(done);
      onDone?.(result);
    },
  });
  return { run: mutate, busy: isPending, error: error ? errorMessage(error, locale) : undefined, code: error instanceof ApiError ? error.code : undefined, reset };
}
