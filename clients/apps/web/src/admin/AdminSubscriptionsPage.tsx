import { useQuery } from '@tanstack/react-query';
import { formatCurrency, formatDay, SubscriptionStatus, type SubscriptionStatusValue } from '@yallabroker/core';
import { DataTable, GlassCard, Kpis, StatusPill, useLocale, Who } from '@yallabroker/ui';
import { useState } from 'react';
import { QueryView } from '../session/QueryView';
import { adminBillingSummaryQuery, adminSubscriptionsQuery } from './billingQueries';
import { adminHomeCopy } from './copy';

const TONE = { 1: 'success', 2: 'gold', 3: 'neutral', 4: 'neutral' } as const;

export function AdminSubscriptionsPage() {
  const { locale } = useLocale();
  const t = adminHomeCopy[locale];
  const [status, setStatus] = useState<SubscriptionStatusValue>();
  const summary = useQuery(adminBillingSummaryQuery);
  const subscriptions = useQuery(adminSubscriptionsQuery(status));
  return (
    <div className="s-row">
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
        <QueryView query={subscriptions}>
          {({ items }) =>
            items.length === 0 ? (
              <p className="s-sub py-8 text-center">{t.noSubs}</p>
            ) : (
              <DataTable
                label={t.subscriptions}
                rows={items}
                rowKey={(row) => row.id}
                columns={[
                  { key: 'company', header: t.company, cell: (row) => <Who name={row.companyName ?? '—'} /> },
                  { key: 'plan', header: t.plan, cell: (row) => (locale === 'ar' ? row.planNameAr : row.planNameEn) ?? row.planCode },
                  { key: 'pays', header: t.pays, cell: (row) => formatCurrency(row.monthlyAmount, row.currencyCode, locale) },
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
