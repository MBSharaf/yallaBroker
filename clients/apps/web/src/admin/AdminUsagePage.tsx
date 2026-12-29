import { useQuery } from '@tanstack/react-query';
import { adminBillingApi, CompanyPlanState, CompanyType, formatCurrency, formatDay, type CompanyPlanStateValue, type CompanyUsageRow } from '@yallabroker/core';
import { DataTable, GlassButton, GlassCard, Notice, SelectField, StatusPill, TextField, useLocale, Who } from '@yallabroker/ui';
import { Download } from '@yallabroker/ui/icons';
import { useDeferredValue, useState } from 'react';
import { Link } from 'react-router';
import { QueryView } from '../session/QueryView';
import { useDownload } from '../session/useDownload';
import { companyUsageQuery } from './billingQueries';
import { usageCopy } from './usageCopy';

const TONE = { 1: 'success', 2: 'gold', 3: 'danger', 4: 'neutral', 5: 'success' } as const;
const STATES = Object.values(CompanyPlanState);
const thisMonth = () => new Date().toISOString().slice(0, 7);

export function AdminUsagePage() {
  const { locale } = useLocale();
  const t = usageCopy[locale];
  const [month, setMonth] = useState(thisMonth);
  const [type, setType] = useState('');
  const [state, setState] = useState<CompanyPlanStateValue>();
  const [typed, setTyped] = useState('');
  const [page, setPage] = useState(1);
  const search = useDeferredValue(typed.trim());
  const filter = { month: `${month}-01`, type: type ? Number(type) : undefined, state, search: search || undefined };
  const usage = useQuery(companyUsageQuery({ ...filter, page }));
  const save = useDownload(() => adminBillingApi.exportCompanyUsage(filter, locale), `yallabroker-usage-${month}`);
  /** Another choice starts at its first page. */
  const choose = <Value,>(set: (value: Value) => void) => (value: Value) => {
    set(value);
    setPage(1);
  };

  return (
    <div className="s-row">
      <p className="s-sub px-1.5">{t.text}</p>
      {save.error && <Notice tone="danger">{save.error}</Notice>}
      <GlassCard>
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <TextField type="month" required label={t.month} value={month} max={thisMonth()} onChange={(event) => event.target.value && choose(setMonth)(event.target.value)} />
          <TextField type="search" label={t.search} value={typed} onChange={(event) => choose(setTyped)(event.target.value)} />
          <SelectField
            label={t.kind}
            value={type}
            onChange={(event) => choose(setType)(event.target.value)}
            options={[
              { value: '', label: t.all },
              { value: String(CompanyType.Developer), label: t.developers },
              { value: String(CompanyType.Brokerage), label: t.brokerages },
            ]}
          />
          <GlassButton variant="glass" disabled={save.busy} onClick={() => save.run()}><Download aria-hidden className="size-4" />{t.export}</GlassButton>
        </div>
        <div className="s-chips mb-3">
          {[undefined, ...STATES].map((value) => (
            <button key={value ?? 'all'} type="button" className="s-pill s-sm" aria-pressed={state === value} onClick={() => choose(setState)(value)}>
              {value ? t.states[value] : t.all}
            </button>
          ))}
        </div>
        <QueryView query={usage} shape="table">
          {({ items, pageSize, totalCount }) =>
            items.length === 0 ? (
              <p className="s-sub py-8 text-center">{t.empty}</p>
            ) : (
              <>
                <UsageTable rows={items} isThisMonth={month === thisMonth()} />
                {totalCount > pageSize && (
                  <div className="s-chips mt-4 items-center justify-center">
                    <GlassButton size="sm" variant="glass" disabled={page === 1} onClick={() => setPage(page - 1)}>{t.previous}</GlassButton>
                    <span>{t.page(page, Math.ceil(totalCount / pageSize))}</span>
                    <GlassButton size="sm" variant="glass" disabled={page * pageSize >= totalCount} onClick={() => setPage(page + 1)}>{t.next}</GlassButton>
                  </div>
                )}
              </>
            )
          }
        </QueryView>
      </GlassCard>
    </div>
  );
}

function UsageTable({ rows, isThisMonth }: { rows: CompanyUsageRow[]; isThisMonth: boolean }) {
  const { locale } = useLocale();
  const t = usageCopy[locale];
  return (
    <DataTable
      label={t.messages}
      rows={rows}
      rowKey={(row) => row.companyId}
      columns={[
        { key: 'company', header: t.company, cell: (row) => <Link to={`/admin/companies/${row.companyId}`}><Who name={row.companyName} /></Link> },
        {
          key: 'plan',
          header: t.plan,
          cell: (row) => (
            <>
              {(locale === 'ar' ? row.planNameAr : row.planNameEn) ?? row.planCode}
              {row.monthlyAmount !== null && row.currencyCode && <small className="s-sub block">{formatCurrency(row.monthlyAmount, row.currencyCode, locale)}</small>}
            </>
          ),
        },
        { key: 'state', header: t.state, cell: (row) => <StatusPill tone={TONE[row.state]}>{t.states[row.state]}</StatusPill> },
        { key: 'paid', header: t.paid, cell: (row) => (row.lastPaidAtUtc ? t.paidOn(formatDay(row.lastPaidAtUtc, locale)) : t.notPaid) },
        { key: 'starts', header: t.starts, cell: (row) => (row.startsAtUtc ? formatDay(row.startsAtUtc, locale) : '—') },
        { key: 'until', header: t.until, cell: (row) => (row.endsAtUtc ? formatDay(row.endsAtUtc, locale) : '—') },
        { key: 'employees', header: t.employees, cell: (row) => <Used used={row.usedSeats} max={row.maxSeats} added={row.addedSeats} /> },
        { key: 'projects', header: t.projects, cell: (row) => (row.companyType === CompanyType.Developer ? <Used used={row.usedProjects} max={row.maxProjects} added={row.addedProjects} /> : '—') },
        {
          key: 'messages',
          header: t.messages,
          // The plan of an older month is not known, so only the month that is running is compared with it.
          cell: (row) => (row.companyType === CompanyType.Developer ? <Used used={row.aiMessages} max={isThisMonth ? row.monthlyAiMessages : undefined} extra={row.purchasedAiMessages} /> : '—'),
        },
      ]}
    />
  );
}

/** A null limit is unlimited. An undefined one is not shown. */
function Used({ used, max, added = 0, extra = 0 }: { used: number; max: number | null | undefined; added?: number; extra?: number }) {
  const { locale } = useLocale();
  const t = usageCopy[locale];
  const show = (value: number) => value.toLocaleString('en-US');
  return (
    <span className="tabular-nums">
      {max === undefined ? show(used) : t.of(show(used), max === null ? t.unlimited : show(max))}
      {added > 0 && <small className="s-sub block">{t.added(added)}</small>}
      {max !== null && max !== undefined && used >= max && extra === 0 && <small className="block text-danger">{t.full}</small>}
      {extra > 0 && <small className="s-sub block">{t.extra(show(extra))}</small>}
    </span>
  );
}
