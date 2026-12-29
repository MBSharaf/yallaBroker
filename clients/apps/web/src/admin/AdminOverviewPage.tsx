import { useQuery } from '@tanstack/react-query';
import { CompanyStatus, formatMoney, type AdminBillingSummary, type PlatformAnalyticsOverview } from '@yallabroker/core';
import { adminCopy } from '@yallabroker/core/copy';
import { Bars, Funnel, GlassCard, Kpis, Lines, Notice, useLocale } from '@yallabroker/ui';
import { Link } from 'react-router';
import { Need } from '../developer/OverviewPage';
import { lastMonths } from '../developer/home/months';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { adminBillingSummaryQuery } from './billingQueries';
import { CompanyTable } from './CompanyTable';
import { adminHomeCopy } from './copy';
import { adminAnalyticsQuery } from './platformAdminQueries';

const QUEUE = { status: CompanyStatus.Pending, pageSize: 5 };

export function AdminOverviewPage() {
  const { locale } = useLocale();
  const t = adminHomeCopy[locale];
  const { can } = usePermissions();
  const analytics = useQuery({ ...adminAnalyticsQuery, enabled: can('platform.analytics.view') });
  const billing = useQuery({ ...adminBillingSummaryQuery, enabled: can('platform.billing.view') }).data;

  return (
    <div className="s-row">
      {can('platform.analytics.view') && (
        <QueryView query={analytics} shape="page">{(data) => <Numbers data={data} billing={billing} />}</QueryView>
      )}
      <GlassCard>
        <div className="s-hd">
          <h2 className="s-h2">{t.queue}</h2>
          <Link to="/admin/verification" className="s-link">{adminCopy[locale].viewAll}</Link>
        </div>
        <CompanyTable label={adminCopy[locale].queue} filter={QUEUE} />
      </GlassCard>
      <p className="s-note">{t.neutral}</p>
    </div>
  );
}

function Numbers({ data, billing }: { data: PlatformAnalyticsOverview; billing?: AdminBillingSummary }) {
  const { locale } = useLocale();
  const t = adminHomeCopy[locale];
  const { can } = usePermissions();
  const undelivered = data.failedWebhooksDlqCount + data.failedOutboxCount;
  return (
    <>
      <Kpis
        items={[
          { label: t.developers, value: data.activeDevelopers },
          { label: t.brokerages, value: data.activeBrokerages },
          { label: t.brokers, value: data.activeBrokers.toLocaleString('en-US') },
          billing ? { label: t.subscriptions, value: billing.activeSubscriptions } : { label: t.employees, value: data.totalCompanyEmployees.toLocaleString('en-US') },
        ]}
      />
      <section className="s-row s-g3" aria-label={t.needLabel}>
        {can('platform.companies.verify') && (
          <Need count={data.pendingCompanies + data.underReviewCompanies} title={t.review} text={t.reviewText} action={t.reviewAction} to="/admin/verification" warm />
        )}
        {can('platform.support.manage') && <Need count={data.openSupportTickets} title={t.tickets} text={t.ticketsText} action={t.ticketsAction} to="/admin/support" />}
        {can('platform.campaigns.view') && <Need count={data.activeCampaigns} title={t.ads} text={t.adsText(data.scheduledCampaigns)} action={t.adsAction} to="/admin/campaigns" />}
      </section>
      {undelivered > 0 && <Notice tone="gold">{t.undelivered(undelivered)}</Notice>}
      <section className="s-row s-g3">
        {billing && <Income billing={billing} />}
        <GlassCard>
          <h2 className="s-h2 mb-4">{t.results}</h2>
          <Funnel
            items={[
              { label: t.steps.chats, value: data.activeConversations },
              { label: t.steps.clients, value: data.totalLeads },
              { label: t.steps.deals, value: data.totalDeals },
              { label: t.steps.sold, value: data.closedSoldDeals },
            ]}
          />
        </GlassCard>
        {billing && (
          <GlassCard>
            <h2 className="s-h2 mb-4">{t.where}</h2>
            {billing.regions.length === 0 ? (
              <p className="s-sub">{t.noSubscribers}</p>
            ) : (
              <Lines
                items={billing.regions.map(({ regionCode, activeSubscriptions }) => ({
                  label: t.regions[regionCode] ?? regionCode,
                  value: activeSubscriptions,
                  percent: (activeSubscriptions / Math.max(1, billing.activeSubscriptions)) * 100,
                }))}
              />
            )}
          </GlassCard>
        )}
      </section>
      <section className="s-row s-g2">
        <GlassCard>
          <h2 className="s-h2 mb-4">{t.market}</h2>
          <Lines
            ruled
            items={[
              { label: t.projects, value: data.publishedProjects.toLocaleString('en-US') },
              { label: t.units, value: data.publishedUnits.toLocaleString('en-US') },
              { label: t.available, value: data.availableUnits.toLocaleString('en-US') },
              { label: t.posts, value: data.publishedPosts.toLocaleString('en-US') },
            ]}
          />
        </GlassCard>
        <Week data={data} />
      </section>
    </>
  );
}

function Income({ billing }: { billing: AdminBillingSummary }) {
  const { locale } = useLocale();
  const t = adminHomeCopy[locale];
  const months = lastMonths(6, locale).map(({ key, label }) => ({
    key,
    label,
    value: billing.revenue.filter((item) => item.currencyCode === 'EGP' && item.month.startsWith(key)).reduce((sum, item) => sum + item.amount, 0),
  }));
  return (
    <div className="s-card s-deep">
      <h2 className="s-h2">{t.income}</h2>
      <p className="s-big mt-1">{formatMoney(months.reduce((sum, month) => sum + month.value, 0), locale, true)}</p>
      <p className="s-sub mb-4">{t.incomeText}</p>
      <Bars label={t.income} items={months.map((month) => ({ ...month, text: month.value >= 1000 ? `${Math.round(month.value / 1000)}K` : String(month.value) }))} />
    </div>
  );
}

function Week({ data }: { data: PlatformAnalyticsOverview }) {
  const { locale } = useLocale();
  const t = adminHomeCopy[locale];
  const dayName = new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-GB', { weekday: 'short', timeZone: 'UTC' });
  return (
    <GlassCard>
      <h2 className="s-h2 mb-4">{t.week}</h2>
      <Bars
        label={t.week}
        items={data.last7DaysActivity.map((day) => ({
          key: day.dateUtc,
          label: dayName.format(new Date(day.dateUtc)),
          value: day.auditEventsCount,
          text: day.auditEventsCount.toLocaleString('en-US'),
        }))}
      />
    </GlassCard>
  );
}
