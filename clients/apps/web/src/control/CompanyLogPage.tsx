import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { companyControl, formatDate, LOG_AREAS, type CompanyLogItem, type LogArea } from '@yallabroker/core';
import { companyControlCopy, companyLogValues } from '@yallabroker/core/copy';
import { EmptyState, GlassButton, GlassCard, StatusPill, useLocale } from '@yallabroker/ui';
import { ScrollText } from '@yallabroker/ui/icons';
import { useState } from 'react';
import { QueryView } from '../session/QueryView';

export function CompanyLogPage() {
  const { locale } = useLocale();
  const t = companyControlCopy[locale];
  const [area, setArea] = useState<LogArea>();
  const [page, setPage] = useState(1);
  const log = useQuery({ queryKey: ['team', 'company-log', area, page], queryFn: () => companyControl.log(page, area), placeholderData: keepPreviousData });
  const choose = (next?: LogArea) => {
    setArea(next);
    setPage(1);
  };
  return (
    <div className="s-row">
      <div className="s-chips">
        {[undefined, ...LOG_AREAS].map((value) => (
          <GlassButton key={value ?? 'all'} type="button" size="sm" variant={value === area ? 'primary' : 'glass'} aria-pressed={value === area} onClick={() => choose(value)}>
            {value ? t.logAreas[value] : t.logAll}
          </GlassButton>
        ))}
      </div>
      <QueryView query={log} shape="table">
        {({ items, pageSize, totalCount }) =>
          items.length === 0 ? (
            <EmptyState title={t.logEmpty} text={t.logEmptyText} icon={<ScrollText className="size-7" />} />
          ) : (
            <GlassCard className="flex flex-col gap-5">
              <p className="s-sub">{t.logText}</p>
              <ul className="s-log">{items.map((item) => <LogRow key={item.id} item={item} />)}</ul>
              <div className="s-chips">
                {page > 1 && <GlassButton type="button" size="sm" variant="glass" onClick={() => setPage(page - 1)}>{t.logNewer}</GlassButton>}
                {page * pageSize < totalCount && <GlassButton type="button" size="sm" variant="glass" onClick={() => setPage(page + 1)}>{t.logOlder}</GlassButton>}
              </div>
            </GlassCard>
          )
        }
      </QueryView>
    </div>
  );
}

function LogRow({ item }: { item: CompanyLogItem }) {
  const { locale } = useLocale();
  const t = companyControlCopy[locale];
  const before = companyLogValues(item.before, item, locale);
  const after = companyLogValues(item.after, item, locale);
  return (
    <li>
      <span className="min-w-0">
        <b className="font-semibold">{item.actorName ? <bdi>{item.actorName}</bdi> : t.logSystem}</b>{' '}
        {t.logActions[item.action] ?? <bdi dir="ltr">{item.action.toLowerCase().replaceAll('_', ' ')}</bdi>}{' '}
        {item.refused && <StatusPill tone="danger">{t.logRefused}</StatusPill>}
        {before && <span className="s-sub block wrap-anywhere">{t.logBefore}: <bdi>{before}</bdi></span>}
        {after && <span className="s-sub block wrap-anywhere">{t.logAfter}: <bdi>{after}</bdi></span>}
      </span>
      <time dateTime={item.timestampUtc} className="s-sub shrink-0">{formatDate(item.timestampUtc, locale)}</time>
    </li>
  );
}
