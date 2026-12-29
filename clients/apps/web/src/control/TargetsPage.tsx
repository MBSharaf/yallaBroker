import { useQuery } from '@tanstack/react-query';
import { companyControl, CompanyType, formatMoney, TargetSubject, type SalesTarget } from '@yallabroker/core';
import { companyControlCopy } from '@yallabroker/core/copy';
import { EmptyState, GlassButton, GlassCard, Meter, StatusPill, TextField, useLocale } from '@yallabroker/ui';
import { Plus, Trash2, TrendingUp } from '@yallabroker/ui/icons';
import { useState } from 'react';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { useUser } from '../session/session';
import { useAction } from '../session/useAction';
import { TARGETS_KEY, targetsQuery } from './queries';
import { TargetDialog } from './TargetDialog';

const thisMonth = () => new Date().toISOString().slice(0, 7);

/** Monthly sales targets of employees, and for a developer also of brokerages. */
export function TargetsPage() {
  const { locale } = useLocale();
  const t = companyControlCopy[locale];
  const isDeveloper = useUser().companyType === CompanyType.Developer;
  const { can } = usePermissions();
  const [month, setMonth] = useState(thisMonth);
  const [adding, setAdding] = useState(false);
  const day = `${month}-01`;
  const targets = useQuery(targetsQuery(day));
  const mayEdit = can('team.edit');
  return (
    <div className="s-row">
      <GlassCard className="flex flex-wrap items-end justify-between gap-3">
        <TextField type="month" required label={t.month} value={month} onChange={(event) => event.target.value && setMonth(event.target.value)} />
        <p className="s-sub grow">{t.targetText}</p>
        {mayEdit && (
          <GlassButton type="button" onClick={() => setAdding(true)}>
            <Plus aria-hidden className="size-4" />
            {t.targetAdd}
          </GlassButton>
        )}
      </GlassCard>
      <QueryView query={targets} shape="table">
        {(items) =>
          items.length === 0 ? (
            <EmptyState title={t.targetsEmpty} text={t.targetsEmptyText} icon={<TrendingUp className="size-7" />} />
          ) : (
            <>
              {Object.values(TargetSubject).map((subject) => {
                const shown = items.filter((item) => item.subject === subject);
                return shown.length === 0 ? null : (
                  <section key={subject}>
                    <h2 className="s-h2 mb-3 px-1.5">{t.targetSubjects[subject]}</h2>
                    <div className="s-row s-g3">{shown.map((item) => <TargetCard key={item.id} target={item} mayEdit={mayEdit} />)}</div>
                  </section>
                );
              })}
            </>
          )
        }
      </QueryView>
      {adding && <TargetDialog month={day} isDeveloper={isDeveloper} onClose={() => setAdding(false)} />}
    </div>
  );
}

function TargetCard({ target, mayEdit }: { target: SalesTarget; mayEdit: boolean }) {
  const { locale } = useLocale();
  const t = companyControlCopy[locale];
  const remove = useAction(() => companyControl.removeTarget(target.id), { refresh: [TARGETS_KEY] });
  const parts = [
    ...(target.deals > 0 ? [{ key: 'deals', text: t.targetProgress(target.dealsDone, target.deals), percent: (target.dealsDone / target.deals) * 100 }] : []),
    ...(target.salesValue > 0
      ? [{ key: 'sales', text: `${formatMoney(target.salesDone, locale)} / ${formatMoney(target.salesValue, locale)}`, percent: (target.salesDone / target.salesValue) * 100 }]
      : []),
  ];
  return (
    <GlassCard className="flex flex-col gap-3">
      <div className="s-hd mb-0">
        <h3 className="s-h2 wrap-anywhere"><bdi>{target.subjectName}</bdi></h3>
        {parts.every(({ percent }) => percent >= 100) && <StatusPill tone="success">{t.targetReached}</StatusPill>}
      </div>
      <div className="s-lines">
        {parts.map(({ key, text, percent }) => (
          <div key={key}>
            <span>{text}</span>
            <b>{Math.floor(percent)}%</b>
            <Meter percent={percent} />
          </div>
        ))}
      </div>
      {mayEdit && (
        <div>
          <GlassButton type="button" size="sm" variant="glass" disabled={remove.busy} aria-label={`${t.targetRemove}: ${target.subjectName}`} onClick={() => remove.run()}>
            <Trash2 aria-hidden className="size-4" />
            {t.targetRemove}
          </GlassButton>
        </div>
      )}
    </GlassCard>
  );
}
