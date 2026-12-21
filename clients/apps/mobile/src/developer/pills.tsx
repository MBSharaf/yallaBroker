import { formatDate, ProjectStatus, UnitStatus, VisibilityMode } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { useLocale } from '../session/locale';
import { Pill } from '../ui/Pill';

const UNIT_TONE: Record<number, 'success' | 'gold' | 'danger'> = {
  [UnitStatus.Available]: 'success',
  [UnitStatus.Reserved]: 'gold',
  [UnitStatus.Sold]: 'danger',
};

export function UnitStatusPill({ status }: { status: number }) {
  const { locale } = useLocale();
  return <Pill tone={UNIT_TONE[status]} label={catalogCopy[locale].unitStatus[status] ?? ''} />;
}

export function ProjectStatusPill({ status }: { status: number }) {
  const { locale } = useLocale();
  return <Pill tone={status === ProjectStatus.Published ? 'success' : 'neutral'} label={catalogCopy[locale].projectStatus[status] ?? ''} />;
}

export function VisibilityPill({ item }: { item: { visibilityMode: number; earlyAccessEndsAtUtc: string | null } }) {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  if (item.visibilityMode === VisibilityMode.Public) return null;
  const until = item.earlyAccessEndsAtUtc ? ` · ${formatDate(item.earlyAccessEndsAtUtc, locale)}` : '';
  return <Pill tone="gold" label={`${t.visibilityModes[item.visibilityMode]?.title}${until}`} />;
}
