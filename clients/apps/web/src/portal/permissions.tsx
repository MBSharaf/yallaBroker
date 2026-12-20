import { queryOptions, useQuery } from '@tanstack/react-query';
import { team } from '@yallabroker/core';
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
  const { data } = useQuery(myPermissionsQuery);
  return {
    loading: data === undefined,
    can: (key: string) => data?.effectivePermissions.includes(key) ?? false,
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
