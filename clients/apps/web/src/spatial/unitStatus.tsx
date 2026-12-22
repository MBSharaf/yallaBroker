import { UnitStatus } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { useLocale } from '@yallabroker/ui';

export const STATUS_COLOR: Record<number, string> = {
  [UnitStatus.Available]: 'var(--s-available)',
  [UnitStatus.Reserved]: 'var(--s-reserved)',
  [UnitStatus.Sold]: 'var(--s-sold)',
  [UnitStatus.Suspended]: 'var(--s-paused)',
};

const BAR_ORDER = [UnitStatus.Sold, UnitStatus.Reserved, UnitStatus.Available, UnitStatus.Suspended];
export const STATUS_ORDER = [UnitStatus.Available, UnitStatus.Reserved, UnitStatus.Sold, UnitStatus.Suspended];

export type StatusCounts = Record<number, number>;

export function countByStatus(units: { status: number }[]): StatusCounts {
  const counts: StatusCounts = {};
  for (const { status } of units) counts[status] = (counts[status] ?? 0) + 1;
  return counts;
}

/** One bar split by unit status. */
export function StatusBar({ counts, thin = false }: { counts: StatusCounts; thin?: boolean }) {
  const { locale } = useLocale();
  const names = catalogCopy[locale].unitStatus;
  const shown = BAR_ORDER.filter((status) => counts[status]);
  return (
    <div role="img" aria-label={shown.map((status) => `${names[status]}: ${counts[status]}`).join(', ')} className={thin ? 's-seg thin' : 's-seg'}>
      {shown.length === 0 && <i style={{ flexGrow: 1, background: 'var(--s-dim)' }} />}
      {shown.map((status) => (
        <i key={status} style={{ flexGrow: counts[status], background: STATUS_COLOR[status] }} />
      ))}
    </div>
  );
}

interface StatusBoxesProps {
  counts: StatusCounts;
  /** With `onPick`, a box filters by its status. A second press clears it. */
  picked?: number;
  onPick?: (status: number | undefined) => void;
}

export function StatusBoxes({ counts, picked, onPick }: StatusBoxesProps) {
  const { locale } = useLocale();
  const names = catalogCopy[locale].unitStatus;
  return (
    <div className="s-kinds">
      {STATUS_ORDER.map((status) => {
        const content = (
          <>
            <b>{counts[status] ?? 0}</b>
            <span className="s-dot" style={{ background: STATUS_COLOR[status] }} />
            {names[status]}
          </>
        );
        return onPick ? (
          <button key={status} type="button" aria-pressed={picked === status} onClick={() => onPick(picked === status ? undefined : status)}>
            {content}
          </button>
        ) : (
          <div key={status}>{content}</div>
        );
      })}
    </div>
  );
}
