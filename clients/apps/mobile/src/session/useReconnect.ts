import { useQueryClient } from '@tanstack/react-query';
import { isServerUp, isUnreachable } from '@yallabroker/core';
import { useEffect } from 'react';

const FIRST_MS = 1_000;
const NEXT_MS = 3_000;
/** For a page that still fails while the server answers. */
const LONGEST_MS = 60_000;

/**
 * While something on the screen could not be loaded, asks the server every few seconds whether it answers, and then
 * loads it again. The question is not one of the screen's own requests, so the message stays and nothing blinks.
 */
export function useReconnect() {
  const queryClient = useQueryClient();

  useEffect(() => {
    const cache = queryClient.getQueryCache();
    const lost = { type: 'active', predicate: ({ state }: { state: { error: unknown } }) => isUnreachable(state.error) } as const;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let asking = false;
    let stopped = false;
    let pause = NEXT_MS;

    const plan = (wait: number) => {
      if (stopped || asking || timer !== undefined || cache.findAll(lost).length === 0) return;
      timer = setTimeout(() => void ask(), wait);
    };
    const ask = async () => {
      timer = undefined;
      asking = true;
      if (await isServerUp()) {
        if (!stopped) await queryClient.refetchQueries(lost);
        pause = cache.findAll(lost).length > 0 ? Math.min(pause * 2, LONGEST_MS) : NEXT_MS;
      }
      asking = false;
      plan(pause);
    };

    const unsubscribe = cache.subscribe(() => plan(FIRST_MS));
    plan(FIRST_MS);
    return () => {
      stopped = true;
      unsubscribe();
      clearTimeout(timer);
    };
  }, [queryClient]);
}
