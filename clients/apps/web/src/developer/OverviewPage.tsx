import { useQuery } from '@tanstack/react-query';
import { formatAgo, formatMoney, type RecentChange } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { BentoGrid, buttonClass, DataTable, GlassCard, StatCard, useLocale } from '@yallabroker/ui';
import { Building2, FolderKanban, Handshake, Lock, UserPlus } from 'lucide-react';
import { Link } from 'react-router';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { UnitStatusPill } from './pills';
import { overviewQuery } from './queries';

export function OverviewPage() {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const { can } = usePermissions();
  const overview = useQuery(overviewQuery);

  return (
    <QueryView query={overview}>
      {(data) => (
        <BentoGrid className="md:grid-cols-3">
          <StatCard
            hero
            icon={Building2}
            label={t.overview.available}
            value={data.units.available.toLocaleString('en-US')}
            note={t.overview.availableNote(formatMoney(data.availableValue, locale, true))}
          />
          <StatCard
            icon={Lock}
            label={t.overview.reserved}
            value={data.units.reserved.toLocaleString('en-US')}
            note={t.overview.sold(data.units.sold)}
          />
          <StatCard
            icon={FolderKanban}
            label={t.overview.projects}
            value={data.projects.toLocaleString('en-US')}
            note={t.overview.publishedNote(data.publishedProjects)}
          />
          {can('leads.view') && (
            <StatCard
              icon={UserPlus}
              label={locale === 'ar' ? 'العملاء المسجلون (CIL)' : 'Registered Leads (CIL)'}
              value={(data.totalLeads ?? 0).toLocaleString('en-US')}
              note={
                locale === 'ar'
                  ? `${data.pendingLeads ?? 0} قيد الانتظار · ${data.activeLeads ?? 0} نشط`
                  : `${data.pendingLeads ?? 0} pending · ${data.activeLeads ?? 0} active`
              }
            />
          )}
          {can('deals.view') && (
            <StatCard
              icon={Handshake}
              label={locale === 'ar' ? 'الصفقات' : 'Deals'}
              value={(data.totalDeals ?? 0).toLocaleString('en-US')}
              note={
                locale === 'ar'
                  ? `${data.completedDeals ?? 0} صفقة مباعة`
                  : `${data.completedDeals ?? 0} sold deals`
              }
            />
          )}
          <GlassCard className="md:col-span-2">
            <h2 className="mb-5 text-lg font-bold">{t.overview.recent}</h2>
            {data.recentChanges.length === 0 ? (
              <p className="py-8 text-center text-ink-soft">{t.overview.noRecent}</p>
            ) : (
              <DataTable
                label={t.overview.recent}
                rows={data.recentChanges}
                rowKey={(row) => `${row.projectName}-${row.unitCode}-${row.changedAtUtc}-${row.newStatus}`}
                columns={[
                  { key: 'unit', header: t.unit, cell: (row) => <bdi dir="ltr" className="font-semibold">{row.unitCode}</bdi> },
                  { key: 'project', header: t.project, cell: (row) => row.projectName },
                  { key: 'change', header: t.import.changes, cell: (row) => <Change row={row} /> },
                  { key: 'when', header: t.when, cell: (row) => <span className="text-ink-soft">{formatAgo(row.changedAtUtc, locale)}</span> },
                ]}
              />
            )}
          </GlassCard>
          <GlassCard className="flex flex-col gap-4">
            <h2 className="text-lg font-bold">{t.overview.access}</h2>
            <p className="rounded-panel border border-vip-gold/40 bg-vip-gold-bg p-4 text-sm font-bold text-vip-gold-ink">
              {t.overview.early(data.earlyAccessItems)}
            </p>
            <p className="rounded-panel border border-hairline bg-white p-4 text-sm font-semibold">
              {t.overview.partners(data.vipPartners)}
            </p>
            {can('visibility.vip_partners.manage') && (
              <Link to="/portal/partners" className={buttonClass({ variant: 'glass' })}>
                {t.overview.managePartners}
              </Link>
            )}
          </GlassCard>
        </BentoGrid>
      )}
    </QueryView>
  );
}

function Change({ row }: { row: RecentChange }) {
  const { locale } = useLocale();
  if (row.newStatus !== null) return <UnitStatusPill status={row.newStatus} />;
  return (
    <span className="tabular-nums">
      <del className="text-ink-soft">{formatMoney(row.oldPrice ?? 0, locale)}</del>{' '}
      <ins className="font-semibold no-underline">{formatMoney(row.newPrice ?? 0, locale)}</ins>
    </span>
  );
}
