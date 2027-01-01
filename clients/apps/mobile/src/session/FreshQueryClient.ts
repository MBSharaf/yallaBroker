import { QueryClient, type InvalidateOptions, type InvalidateQueryFilters, type QueryClientConfig, type QueryKey } from '@tanstack/react-query';
import { isUnreachable } from '@yallabroker/core';

const STALE_MS = 30_000;

/** Without a connection the message comes at once, and `useReconnect` loads again. Another failure gets one more try. */
const retry = (failures: number, error: Error) => failures < 1 && !isUnreachable(error);

/**
 * Reloads data after a change. The library alone reuses a first load that is still on its way, even when it began
 * before the change, and the screen then keeps the old data. Here such a load is dropped, and a new one begins.
 */
export class FreshQueryClient extends QueryClient {
  constructor({ defaultOptions, ...config }: QueryClientConfig = {}) {
    super({ ...config, defaultOptions: { ...defaultOptions, queries: { retry, staleTime: STALE_MS, ...defaultOptions?.queries } } });
  }

  override async invalidateQueries<Key extends QueryKey = QueryKey>(filters?: InvalidateQueryFilters<Key>, options?: InvalidateOptions) {
    const firstLoads = this.getQueryCache().findAll(filters).filter((query) => query.state.data === undefined);
    await Promise.all(firstLoads.map((query) => query.cancel({ revert: true })));
    await super.invalidateQueries(filters, options);
  }
}
