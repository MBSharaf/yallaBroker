import { queryOptions, useQuery } from '@tanstack/react-query';
import { team, type PlanFeature } from '@yallabroker/core';
import { GlassCard, useLocale } from '@yallabroker/ui';
import type { ReactNode } from 'react';
import { portalCopy } from './copy';

export const myPermissionsQuery = queryOptions({
  queryKey: ['my-permissions'],
  queryFn: team.myPermissions,
  staleTime: 60_000,
});

/**
 * Returns `can(key)`. It only decides what to show. The API checks every request itself.
 * While loading, nothing is allowed yet.
 */
export function usePermissions() {
  const { data, isPending } = useQuery(myPermissionsQuery);
  return {
    loading: data === undefined,
    /** Still waiting for the first answer. False when it failed. */
    checking: isPending,
    can: (key: string) => data?.effectivePermissions.includes(key) ?? false,
    /** True when the company's plan does not include the feature. */
    locked: (feature: PlanFeature) => data?.lockedFeatures?.includes(feature) ?? false,
    dataScope: data?.dataScope ?? 0,
    isOwner: data?.isCompanyOwner ?? false,
  };
}

export function RequirePermission({ permission, children }: { permission: string; children: ReactNode }) {
  const { locale } = useLocale();
  const t = portalCopy[locale];
  const { can, loading } = usePermissions();
  if (loading) return null;
  if (can(permission)) return children;
  return (
    <GlassCard className="p-10 text-center">
      <h2 className="text-xl font-bold">{t.noAccessTitle}</h2>
      <p className="mt-2 text-ink-soft">{t.noAccess}</p>
    </GlassCard>
  );
}
