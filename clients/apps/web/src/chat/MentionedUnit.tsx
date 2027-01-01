import { formatMoney, UnitStatus, type ReferencedUnitPreview } from '@yallabroker/core';
import { catalogCopy, marketplaceCopy } from '@yallabroker/core/copy';
import { StatusPill, useLocale } from '@yallabroker/ui';
import { Link } from 'react-router';
import { PropertyPhoto } from '../spatial/PropertyPhoto';

interface MentionedUnitProps {
  unit: ReferencedUnitPreview;
  isDeveloper: boolean;
}

/** A unit that a message talks about. A broker opens its own page. A developer has no such page, so the project opens. */
export function MentionedUnit({ unit, isDeveloper }: MentionedUnitProps) {
  const { locale } = useLocale();
  const t = marketplaceCopy[locale];
  const facts = [t.areaSqm(unit.areaSqm), unit.bedrooms === null ? null : t.rooms(unit.bedrooms)].filter(Boolean);
  return (
    <Link
      to={isDeveloper ? `/portal/projects/${unit.projectId}` : `/portal/marketplace/units/${unit.unitId}`}
      className="flex items-center gap-3 rounded-panel bg-surface p-2 text-sm text-ink transition hover:shadow-md"
    >
      <PropertyPhoto src={unit.photoUrl} alt="" className="size-18 shrink-0 rounded-xl" />
      <span className="grid min-w-0 flex-1 justify-items-start gap-1">
        <span className="max-w-full truncate font-semibold">
          <bdi>{unit.projectName}</bdi>
          {unit.unitCode && <> · <bdi dir="ltr">{unit.unitCode}</bdi></>}
        </span>
        <span className="text-xs text-ink-soft">{facts.join(locale === 'ar' ? '، ' : ', ')}</span>
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-emerald-deep">{formatMoney(unit.price, locale)}</span>
          <StatusPill tone={unit.status === UnitStatus.Available ? 'success' : 'neutral'}>{catalogCopy[locale].unitStatus[unit.status]}</StatusPill>
        </span>
      </span>
    </Link>
  );
}
