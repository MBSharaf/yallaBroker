import { useQuery } from '@tanstack/react-query';
import { DealStatus, formatMoney, type DeveloperEnterpriseReport } from '@yallabroker/core';
import { Bars, buttonClass, DataTable, Funnel, Gauge, Lines, Pairs, useLocale, Who } from '@yallabroker/ui';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { commissionsSummaryQuery } from '../../commissions/queries';
import { crmDealsQuery } from '../../crm/queries';
import { homeCopy } from './copy';
import { lastMonths, monthKey } from './months';

const TOP_ROWS = 4;

function CardHead({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="s-hd">
      <h2 className="s-h2">{title}</h2>
      {children}
    </div>
  );
}

/** Value of the units sold in each of the last six months. */
export function SalesCard() {
  const { locale } = useLocale();
  const t = homeCopy[locale];
  const deals = useQuery(crmDealsQuery({ status: DealStatus.Sold, pageSize: 100 })).data?.items ?? [];
  const months = lastMonths(6, locale);
  const recent = deals.filter((deal) => deal.closedAtUtc && months.some((month) => month.key === monthKey(deal.closedAtUtc)));
  const total = recent.reduce((sum, deal) => sum + deal.dealValue, 0);
  return (
    <div className="s-card s-deep">
      <h2 className="s-h2">{t.sales}</h2>
      <p className="s-big mt-1">{formatMoney(total, locale, true)}</p>
      <p className="s-sub mb-4">{t.salesText(recent.length)}</p>
      <Bars
        label={t.sales}
        items={months.map(({ key, label }) => {
          const value = recent.filter((deal) => monthKey(deal.closedAtUtc) === key).reduce((sum, deal) => sum + deal.dealValue, 0);
          return { key, label, value, text: value > 0 ? (value / 1_000_000).toFixed(1) : '0' };
        })}
      />
    </div>
  );
}

export function JourneyCard({ report }: { report: DeveloperEnterpriseReport }) {
  const { locale } = useLocale();
  const t = homeCopy[locale];
  return (
    <div className="s-card">
      <CardHead title={t.journey}><span className="s-sub">{t.last30}</span></CardHead>
      <p className="s-big">{t.aiReplies(report.chat.aiMessagesInPeriod.toLocaleString('en-US'))}</p>
      <p className="s-sub mb-4">{t.aiRepliesText}</p>
      <Funnel
        items={[
          { label: t.steps.chats, value: report.chat.conversationsInPeriod },
          { label: t.steps.clients, value: report.crm.totalLeadsInPeriod },
          { label: t.steps.deals, value: report.crm.totalDealsInPeriod },
          { label: t.steps.sold, value: report.crm.soldDeals },
        ]}
      />
    </div>
  );
}

export function AssistantCard({ report }: { report: DeveloperEnterpriseReport }) {
  const { locale } = useLocale();
  const t = homeCopy[locale];
  const { conversationsInPeriod, humanTakeoverRatePercent, humanDeveloperMessagesInPeriod, totalTakeoverEventsInPeriod } = report.chat;
  return (
    <div className="s-card">
      <CardHead title={t.assistant}><Link to="/portal/chat/dashboard" className="s-link">{t.details}</Link></CardHead>
      {conversationsInPeriod > 0 ? (
        <>
          <Gauge percent={100 - humanTakeoverRatePercent} label={t.noHuman} />
          <p className="s-sub text-center">{t.noHuman}</p>
        </>
      ) : (
        <p className="s-sub py-10 text-center">{t.noChats}</p>
      )}
      <Pairs
        className="mt-4"
        items={[
          { label: t.humanReplies, value: humanDeveloperMessagesInPeriod.toLocaleString('en-US') },
          { label: t.takeovers, value: totalTakeoverEventsInPeriod.toLocaleString('en-US') },
        ]}
      />
    </div>
  );
}

export function CompaniesCard({ report }: { report: DeveloperEnterpriseReport }) {
  const { locale } = useLocale();
  const t = homeCopy[locale];
  const rows = report.crm.topBrokerages.slice(0, TOP_ROWS);
  return (
    <div className="s-card">
      <CardHead title={t.topCompanies}><Link to="/portal/partners" className="s-link">{t.allCompanies}</Link></CardHead>
      {rows.length === 0 ? (
        <p className="s-sub">{t.noCompanies}</p>
      ) : (
        <DataTable
          label={t.topCompanies}
          rows={rows}
          rowKey={(row) => row.companyId}
          columns={[
            { key: 'company', header: t.company, cell: (row) => <Who name={row.companyName} /> },
            { key: 'clients', header: t.clients, cell: (row) => row.leadsCount },
            { key: 'deals', header: t.deals, cell: (row) => row.dealsCount },
            { key: 'sales', header: t.salesValue, cell: (row) => formatMoney(row.closedDealValue, locale, true) },
          ]}
        />
      )}
    </div>
  );
}

export function CommissionsCard() {
  const { locale } = useLocale();
  const t = homeCopy[locale];
  const { data } = useQuery(commissionsSummaryQuery);
  if (!data) return null;
  const share = (amount: number) => (data.totalCommissionAmount > 0 ? (amount / data.totalCommissionAmount) * 100 : 0);
  return (
    <div className="s-card">
      <CardHead title={t.commissions}><Link to="/portal/commissions" className="s-link">{t.allCommissions}</Link></CardHead>
      <p className="s-big">{formatMoney(data.totalCommissionAmount, locale, true)}</p>
      <p className="s-sub mb-4">{t.commissionsText}</p>
      <Lines
        items={[
          { label: t.paid, value: formatMoney(data.totalPaidAmount, locale, true), percent: share(data.totalPaidAmount) },
          { label: t.due, value: formatMoney(data.totalRemainingAmount, locale, true), percent: share(data.totalRemainingAmount), color: 'var(--s-reserved)' },
        ]}
      />
      {data.totalRemainingAmount > 0 && (
        <Link to="/portal/commissions" className={`${buttonClass({ variant: 'warm', size: 'sm' })} mt-4 w-full`}>{t.reviewDue}</Link>
      )}
    </div>
  );
}

export function TeamCard({ report }: { report: DeveloperEnterpriseReport }) {
  const { locale } = useLocale();
  const t = homeCopy[locale];
  const rows = report.crm.employeePerformance.slice(0, TOP_ROWS);
  return (
    <div className="s-card">
      <CardHead title={t.team}><Link to="/portal/team" className="s-link">{t.wholeTeam}</Link></CardHead>
      {rows.length === 0 ? (
        <p className="s-sub">{t.noTeam}</p>
      ) : (
        <DataTable
          label={t.team}
          rows={rows}
          rowKey={(row) => row.userId}
          columns={[
            { key: 'name', header: t.employee, cell: (row) => <Who name={row.displayName} /> },
            { key: 'clients', header: t.clients, cell: (row) => row.assignedLeads },
            { key: 'deals', header: t.deals, cell: (row) => row.activeDeals + row.soldDeals },
            { key: 'sold', header: t.steps.sold, cell: (row) => row.soldDeals },
          ]}
        />
      )}
    </div>
  );
}
