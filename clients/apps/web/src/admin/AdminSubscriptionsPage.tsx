import { useQuery } from '@tanstack/react-query';
import { adminBillingApi, formatCurrency, formatDay, SubscriptionStatus, type SubscriptionStatusValue } from '@yallabroker/core';
import { DataTable, GlassButton, GlassCard, Kpis, Notice, StatusPill, useLocale, Who } from '@yallabroker/ui';
import { Download } from '@yallabroker/ui/icons';
import { useState } from 'react';
import { Link } from 'react-router';
import { QueryView } from '../session/QueryView';
import { useDownload } from '../session/useDownload';
import { adminBillingSummaryQuery, adminSubscriptionsQuery } from './billingQueries';
import { controlCopy } from './controlCopy';
import { adminHomeCopy } from './copy';
import { usageCopy } from './usageCopy';

const TONE = { 1: 'success', 2: 'gold', 3: 'neutral', 4: 'neutral' } as const;

export function AdminSubscriptionsPage() {
  const { locale } = useLocale();
  const t = adminHomeCopy[locale];
  const [status, setStatus] = useState<SubscriptionStatusValue>();
  const summary = useQuery(adminBillingSummaryQuery);
  const subscriptions = useQuery(adminSubscriptionsQuery(status));
  const save = useDownload(() => adminBillingApi.exportRevenue(locale), 'yallabroker-revenue');
  return (
    <div className="s-row">
      <div className="s-chips">
        <GlassButton variant="glass" disabled={save.busy} onClick={() => save.run()}><Download aria-hidden className="size-4" />{controlCopy[locale].export}</GlassButton>
      </div>
      {save.error && <Notice tone="danger">{save.error}</Notice>}
      <QueryView query={summary}>
        {(data) => (
          <Kpis
            items={[
              { label: t.subscriptions, value: data.activeSubscriptions },
              { label: t.endingSoon, value: data.endingThisWeek },
              { label: t.expired, value: data.expiredSubscriptions },
              { label: t.failed, value: data.failedPaymentsLast30Days },
            ]}
          />
        )}
      </QueryView>
      <GlassCard>
        <div className="s-chips mb-3">
          {[undefined, SubscriptionStatus.Active, SubscriptionStatus.Expired].map((value) => (
            <button key={value ?? 'all'} type="button" className="s-pill s-sm" aria-pressed={status === value} onClick={() => setStatus(value)}>
              {value ? t.subStatuses[value] : t.all}
            </button>
          ))}
        </div>
        <QueryView query={subscriptions} shape="table">
          {({ items }) =>
            items.length === 0 ? (
              <p className="s-sub py-8 text-center">{t.noSubs}</p>
            ) : (
              <DataTable
                label={t.subscriptions}
                rows={items}
                rowKey={(row) => row.id}
                columns={[
                  { key: 'company', header: t.company, cell: (row) => <Link to={`/admin/companies/${row.companyId}`}><Who name={row.companyName ?? '—'} /></Link> },
                  { key: 'plan', header: t.plan, cell: (row) => (locale === 'ar' ? row.planNameAr : row.planNameEn) ?? row.planCode },
                  { key: 'pays', header: t.pays, cell: (row) => formatCurrency(row.monthlyAmount, row.currencyCode, locale) },
                  { key: 'starts', header: usageCopy[locale].starts, cell: (row) => (row.currentPeriodStartUtc ? formatDay(row.currentPeriodStartUtc, locale) : '—') },
                  { key: 'until', header: t.until, cell: (row) => formatDay(row.currentPeriodEndUtc, locale) },
                  { key: 'status', header: t.status, cell: (row) => <StatusPill tone={TONE[row.status]}>{t.subStatuses[row.status]}</StatusPill> },
                ]}
              />
            )
          }
        </QueryView>
        <p className="s-note mt-3">{t.subNote}</p>
      </GlassCard>
    </div>
  );
}
