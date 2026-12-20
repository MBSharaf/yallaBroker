import { useQuery } from '@tanstack/react-query';
import { team } from '@yallabroker/core';

/** Decides only what to show. The API checks every request itself. */
export function usePermissions() {
  const { data } = useQuery({ queryKey: ['my-permissions'], queryFn: team.myPermissions });
  return {
    loading: data === undefined,
    can: (key: string) => data?.effectivePermissions.includes(key) ?? false,
    isOwner: data?.isCompanyOwner ?? false,
  };
}
