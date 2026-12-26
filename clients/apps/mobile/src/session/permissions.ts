import { useQuery } from '@tanstack/react-query';
import { team, type PlanFeature } from '@yallabroker/core';

/** Decides only what to show. The API checks every request itself. */
export function usePermissions() {
  const { data, isPending } = useQuery({ queryKey: ['my-permissions'], queryFn: team.myPermissions });
  return {
    loading: data === undefined,
    /** Still waiting for the first answer. False when it failed. */
    checking: isPending,
    can: (key: string) => data?.effectivePermissions.includes(key) ?? false,
    /** True when the company's plan does not include the feature. */
    locked: (feature: PlanFeature) => data?.lockedFeatures?.includes(feature) ?? false,
    isOwner: data?.isCompanyOwner ?? false,
  };
}
