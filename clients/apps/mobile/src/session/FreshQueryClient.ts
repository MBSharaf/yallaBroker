import { QueryClient, type InvalidateOptions, type InvalidateQueryFilters, type QueryKey } from '@tanstack/react-query';

/**
 * Reloads data after a change. The library alone reuses a first load that is still on its way, even when it began
 * before the change, and the screen then keeps the old data. Here such a load is dropped, and a new one begins.
 */
export class FreshQueryClient extends QueryClient {
  override async invalidateQueries<Key extends QueryKey = QueryKey>(filters?: InvalidateQueryFilters<Key>, options?: InvalidateOptions) {
    const firstLoads = this.getQueryCache().findAll(filters).filter((query) => query.state.data === undefined);
    await Promise.all(firstLoads.map((query) => query.cancel({ revert: true })));
    await super.invalidateQueries(filters, options);
  }
}
