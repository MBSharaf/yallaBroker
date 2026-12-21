import { formatDate, ProjectStatus, UnitStatus, VisibilityMode } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { StatusPill, useLocale, type StatusPillProps } from '@yallabroker/ui';

const UNIT_TONE: Record<number, StatusPillProps['tone']> = {
  [UnitStatus.Available]: 'success',
  [UnitStatus.Reserved]: 'gold',
  [UnitStatus.Sold]: 'danger',
};

export function UnitStatusPill({ status }: { status: number }) {
  const { locale } = useLocale();
  return <StatusPill tone={UNIT_TONE[status]}>{catalogCopy[locale].unitStatus[status]}</StatusPill>;
}

export function ProjectStatusPill({ status }: { status: number }) {
  const { locale } = useLocale();
  return (
    <StatusPill tone={status === ProjectStatus.Published ? 'success' : 'neutral'}>
      {catalogCopy[locale].projectStatus[status]}
    </StatusPill>
  );
}

interface VisibilityPillProps {
  item: { visibilityMode: number; earlyAccessEndsAtUtc: string | null };
}

/** Says nothing for public items, so that the restricted ones stand out. */
export function VisibilityPill({ item }: VisibilityPillProps) {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  if (item.visibilityMode === VisibilityMode.Public) return null;
  return (
    <span title={item.earlyAccessEndsAtUtc ? `${t.opensToAll}: ${formatDate(item.earlyAccessEndsAtUtc, locale)}` : undefined}>
      <StatusPill tone={item.visibilityMode === VisibilityMode.SummaryOnly ? 'neutral' : 'gold'}>
        {t.visibilityModes[item.visibilityMode]?.title}
      </StatusPill>
    </span>
  );
}
