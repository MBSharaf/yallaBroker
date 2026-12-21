import { useQuery } from '@tanstack/react-query';
import { formatDate, formatMoney, type Unit } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { useLocale } from '@yallabroker/ui';
import { QueryView } from '../session/QueryView';
import { UnitStatusPill } from './pills';
import { unitHistoryQuery } from './queries';

interface UnitHistoryListProps {
  unit: Unit;
}

export function UnitHistoryList({ unit }: UnitHistoryListProps) {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const history = useQuery(unitHistoryQuery(unit.id));

  return (
    <QueryView query={history}>
      {({ prices, statuses }) => {
        const entries = [
          ...prices.map((entry) => ({
            id: `price-${entry.changedAtUtc}-${entry.oldPrice}-${entry.newPrice}-${entry.source}`,
            changedAtUtc: entry.changedAtUtc,
            source: entry.source,
            change: (
              <>
                <del className="text-ink-soft">{formatMoney(entry.oldPrice, locale)}</del>{' '}
                <ins className="font-semibold no-underline">{formatMoney(entry.newPrice, locale)}</ins>
              </>
            ),
          })),
          ...statuses.map((entry) => ({
            id: `status-${entry.changedAtUtc}-${entry.oldStatus}-${entry.newStatus}-${entry.source}`,
            changedAtUtc: entry.changedAtUtc,
            source: entry.source,
            change: <UnitStatusPill status={entry.newStatus} />,
          })),
        ].toSorted((a, b) => b.changedAtUtc.localeCompare(a.changedAtUtc));

        return entries.length === 0 ? (
          <p className="py-6 text-center text-ink-soft">{t.noHistory}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-ink/10">
            {entries.map((entry) => (
              <li key={entry.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5 text-sm">
                <span className="tabular-nums">{entry.change}</span>
                <span className="text-ink-soft">
                  {formatDate(entry.changedAtUtc, locale)} · {entry.source === 2 ? t.byImport : t.byHand}
                </span>
              </li>
            ))}
          </ul>
        );
      }}
    </QueryView>
  );
}
