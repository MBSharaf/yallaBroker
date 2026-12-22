import { useQuery } from '@tanstack/react-query';
import {
  CompanyType,
  formatCurrency,
  reportsApi,
  type BrokerageEnterpriseReport,
  type DeveloperEnterpriseReport,
} from '@yallabroker/core';
import { knowledgeCopy } from '@yallabroker/core/copy';
import {
  BentoGrid,
  buttonClass,
  EmeraldHeroCard,
  GlassButton,
  GlassCard,
  StatusPill,
  useLocale,
} from '@yallabroker/ui';
import {
  BarChart3,
  BookOpen,
  Bot,
  Building2,
  Coins,
  Download,
  Printer,
  Share2,
  TrendingUp,
  Users,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { useUser } from '../session/session';
import { brokerageReportQuery, developerReportQuery } from '../knowledge/queries';
import { ReportBarChart } from './ReportBarChart';

type RangeDays = '7' | '30' | '90' | '365';

function computeDateRange(days: RangeDays) {
  const to = new Date();
  const from = new Date(to.getTime() - Number(days) * 24 * 60 * 60 * 1000);
  return { fromUtc: from.toISOString(), toUtc: to.toISOString() };
}

export function ReportsPage() {
  const { locale } = useLocale();
  const t = knowledgeCopy[locale].reports;
  const user = useUser();
  const { can } = usePermissions();

  const isDeveloper = user.companyType === CompanyType.Developer;
  const canExport = can('reports.export');
  const [rangeDays, setRangeDays] = useState<RangeDays>('30');
  const range = useMemo(() => computeDateRange(rangeDays), [rangeDays]);

  const devQuery = useQuery({
    ...developerReportQuery(range),
    enabled: isDeveloper,
  });
  const brokQuery = useQuery({
    ...brokerageReportQuery(range),
    enabled: !isDeveloper,
  });

  const exportUrl = reportsApi.exportCsvUrl(range);

  return (
    <div className="space-y-6">
      <EmeraldHeroCard className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#BEF9E3]">
              <BarChart3 aria-hidden className="size-4" />
              {t.title}
            </span>
            <StatusPill tone="success">{t.liveBadge}</StatusPill>
          </div>
          <p className="max-w-2xl text-sm text-white/80">
            {isDeveloper ? t.subtitleDev : t.subtitleBrok}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label={t.dateRange}
            value={rangeDays}
            onChange={(e) => setRangeDays(e.target.value as RangeDays)}
            className="rounded-control border border-white/25 bg-black/25 px-3 py-2 text-sm font-semibold text-white backdrop-blur"
          >
            {Object.entries(t.ranges).map(([val, label]) => (
              <option key={val} value={val} className="text-slate-900">
                {label}
              </option>
            ))}
          </select>

          <GlassButton
            size="sm"
            variant="ghost"
            className="border border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white"
            onClick={() => window.print()}
          >
            <Printer aria-hidden className="me-1.5 size-4" />
            {t.printReport}
          </GlassButton>

          {canExport ? (
            <a
              href={exportUrl}
              download={`yallabroker-report-${rangeDays}d.csv`}
              className={buttonClass({ variant: 'mint', size: 'sm' })}
            >
              <Download aria-hidden className="me-1.5 size-4" />
              {t.exportCsv}
            </a>
          ) : null}
        </div>
      </EmeraldHeroCard>

      {isDeveloper ? (
        <QueryView query={devQuery}>
          {(report) => <DeveloperReportContent report={report} />}
        </QueryView>
      ) : (
        <QueryView query={brokQuery}>
          {(report) => <BrokerageReportContent report={report} />}
        </QueryView>
      )}

      {canExport ? (
        <p className="text-xs text-ink-soft">{t.auditNote}</p>
      ) : null}
    </div>
  );
}

function DeveloperReportContent({ report }: { report: DeveloperEnterpriseReport }) {
  const { locale } = useLocale();
  const t = knowledgeCopy[locale].reports;
  const currency = report.crm.currencyCode || 'EGP';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <StatusPill tone="neutral">{t.dataScopeLabels[report.appliedDataScope]}</StatusPill>
      </div>

      <BentoGrid className="sm:grid-cols-2 lg:grid-cols-3">
        <GlassCard className="space-y-1">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-ink-soft">
            <TrendingUp aria-hidden className="size-4 text-ink" />
            {t.kpis.closedSales}
          </p>
          <p className="text-2xl font-extrabold text-ink">
            {formatCurrency(report.crm.closedSoldValue, currency, locale)}
          </p>
          <p className="text-xs text-ink-soft">
            {t.kpis.pipelineValue}: {formatCurrency(report.crm.totalPipelineValue, currency, locale)}
          </p>
        </GlassCard>

        <GlassCard className="space-y-1">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-ink-soft">
            <Users aria-hidden className="size-4 text-ink" />
            {t.kpis.leads}
          </p>
          <p className="text-2xl font-extrabold text-ink">{report.crm.totalLeadsInPeriod}</p>
          <p className="text-xs text-ink-soft">
            {t.kpis.deals}: {report.crm.totalDealsInPeriod} · {report.crm.dealWinRatePercent}%
          </p>
        </GlassCard>

        <GlassCard className="space-y-1">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-ink-soft">
            <Building2 aria-hidden className="size-4 text-ink" />
            {t.kpis.inventoryUnits}
          </p>
          <p className="text-2xl font-extrabold text-ink">{report.inventory.totalUnits}</p>
          <p className="text-xs text-ink-soft">
            {t.kpis.available}: {report.inventory.availableUnits} · {t.kpis.reserved}:{' '}
            {report.inventory.reservedUnits} · {t.kpis.sold}: {report.inventory.soldUnits}
          </p>
        </GlassCard>

        <GlassCard className="space-y-1">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-ink-soft">
            <Coins aria-hidden className="size-4 text-amber-500" />
            {t.kpis.commissionsAccrued}
          </p>
          <p className="text-2xl font-extrabold text-ink">
            {formatCurrency(report.commissions.totalAccruedAmount, report.commissions.currencyCode, locale)}
          </p>
          <p className="text-xs text-ink-soft">
            {t.kpis.paidOut}: {formatCurrency(report.commissions.totalPaidAmount, report.commissions.currencyCode, locale)}
          </p>
        </GlassCard>

        <GlassCard className="space-y-1">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-ink-soft">
            <Share2 aria-hidden className="size-4 text-ink" />
            {t.kpis.whatsappClicks}
          </p>
          <p className="text-2xl font-extrabold text-ink">
            {report.whatsAppEffectiveness.totalTeaserClicks}
          </p>
          <p className="text-xs text-ink-soft">
            {t.kpis.whatsappBroadcasts}: {report.whatsAppEffectiveness.totalBroadcastsGenerated} ·{' '}
            {t.kpis.clickToLead}: {report.whatsAppEffectiveness.overallClickToLeadRatePercent}%
          </p>
        </GlassCard>

        <GlassCard className="space-y-1">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-ink-soft">
            <Bot aria-hidden className="size-4 text-ink" />
            {t.kpis.aiChat}
          </p>
          <p className="text-2xl font-extrabold text-ink">{report.chat.conversationsInPeriod}</p>
          <p className="text-xs text-ink-soft">
            {t.kpis.takeoverRate}: {report.chat.humanTakeoverRatePercent}% ·{' '}
            {t.kpis.knowledgeDocs}: {report.knowledge.aiEnabledDocuments}/{report.knowledge.activeDocuments}
          </p>
        </GlassCard>
      </BentoGrid>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <GlassCard className="space-y-3">
          <h2 className="text-base font-bold text-ink">{t.sections.funnel}</h2>
          <ReportBarChart
            ariaLabel={t.sections.funnel}
            emptyMessage={t.emptySection}
            items={[
              { id: 'leads', label: t.columns.leads, value: report.crm.totalLeadsInPeriod, tone: 'slate' },
              { id: 'accepted', label: 'Accepted / Converted', value: report.crm.acceptedLeads + report.crm.convertedLeads, tone: 'emerald' },
              { id: 'deals', label: t.columns.deals, value: report.crm.totalDealsInPeriod, sublabel: `${report.crm.leadToDealConversionPercent}%`, tone: 'gold' },
              { id: 'sold', label: t.columns.sold, value: report.crm.soldDeals, sublabel: `${report.crm.dealWinRatePercent}%`, tone: 'emerald' },
            ]}
          />
        </GlassCard>

        <GlassCard className="space-y-3">
          <h2 className="text-base font-bold text-ink">{t.sections.whatsappEffectiveness}</h2>
          {report.whatsAppEffectiveness.byProject.length === 0 ? (
            <p className="py-6 text-center text-sm text-ink-soft">{t.emptySection}</p>
          ) : (
            <div role="region" aria-label={t.sections.whatsappEffectiveness} tabIndex={0} className="overflow-x-auto">
              <table className="w-full text-start text-sm">
                <thead className="border-b border-hairline text-xs text-ink-soft">
                  <tr>
                    <th className="py-2 text-start font-semibold">{t.columns.project}</th>
                    <th className="py-2 text-end font-semibold">{t.columns.broadcasts}</th>
                    <th className="py-2 text-end font-semibold">{t.columns.clicks}</th>
                    <th className="py-2 text-end font-semibold">{t.columns.leads}</th>
                    <th className="py-2 text-end font-semibold">{t.columns.rate}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline/60">
                  {report.whatsAppEffectiveness.byProject.map((row) => (
                    <tr key={row.projectId}>
                      <td className="py-2 font-medium text-ink">{row.projectName}</td>
                      <td className="py-2 text-end font-mono">{row.broadcastsGenerated}</td>
                      <td className="py-2 text-end font-mono font-bold text-ink">
                        {row.teaserClicks}
                      </td>
                      <td className="py-2 text-end font-mono">{row.leadsGenerated}</td>
                      <td className="py-2 text-end font-mono">{row.clickToLeadRatePercent}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </GlassCard>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <GlassCard className="space-y-3">
          <h2 className="text-base font-bold text-ink">{t.sections.employeePerformance}</h2>
          {report.crm.employeePerformance.length === 0 ? (
            <p className="py-6 text-center text-sm text-ink-soft">{t.emptySection}</p>
          ) : (
            <div role="region" aria-label={t.sections.employeePerformance} tabIndex={0} className="overflow-x-auto">
              <table className="w-full text-start text-sm">
                <thead className="border-b border-hairline text-xs text-ink-soft">
                  <tr>
                    <th className="py-2 text-start font-semibold">{t.columns.name}</th>
                    <th className="py-2 text-end font-semibold">{t.columns.leads}</th>
                    <th className="py-2 text-end font-semibold">{t.columns.sold}</th>
                    <th className="py-2 text-end font-semibold">{t.columns.value}</th>
                    <th className="py-2 text-end font-semibold">{t.columns.conversion}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline/60">
                  {report.crm.employeePerformance.map((emp) => (
                    <tr key={emp.userId}>
                      <td className="py-2 font-medium text-ink">{emp.displayName}</td>
                      <td className="py-2 text-end font-mono">{emp.assignedLeads}</td>
                      <td className="py-2 text-end font-mono">{emp.soldDeals}</td>
                      <td className="py-2 text-end font-mono font-semibold">
                        {formatCurrency(emp.closedDealValue, currency, locale)}
                      </td>
                      <td className="py-2 text-end font-mono">{emp.conversionRatePercent}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </GlassCard>

        <GlassCard className="space-y-3">
          <h2 className="text-base font-bold text-ink">{t.sections.inventoryByProject}</h2>
          {report.inventory.projects.length === 0 ? (
            <p className="py-6 text-center text-sm text-ink-soft">{t.emptySection}</p>
          ) : (
            <div role="region" aria-label={t.sections.inventoryByProject} tabIndex={0} className="overflow-x-auto">
              <table className="w-full text-start text-sm">
                <thead className="border-b border-hairline text-xs text-ink-soft">
                  <tr>
                    <th className="py-2 text-start font-semibold">{t.columns.project}</th>
                    <th className="py-2 text-end font-semibold">{t.columns.units}</th>
                    <th className="py-2 text-end font-semibold">{t.columns.offers}</th>
                    <th className="py-2 text-end font-semibold">{t.columns.value}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline/60">
                  {report.inventory.projects.map((p) => (
                    <tr key={p.projectId}>
                      <td className="py-2 font-medium text-ink">
                        {p.projectName}
                        <span className="ms-1.5 text-xs text-ink-soft">{p.city}</span>
                      </td>
                      <td className="py-2 text-end font-mono">
                        {p.availableUnits}/{p.reservedUnits}/{p.soldUnits}
                      </td>
                      <td className="py-2 text-end font-mono">{p.activeOffersCount}</td>
                      <td className="py-2 text-end font-mono font-semibold">
                        {formatCurrency(p.totalSoldInventoryValue, p.currencyCode, locale)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </GlassCard>
      </div>
    </div>
  );
}

function BrokerageReportContent({ report }: { report: BrokerageEnterpriseReport }) {
  const { locale } = useLocale();
  const t = knowledgeCopy[locale].reports;
  const currency = report.crm.currencyCode || 'EGP';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <StatusPill tone="neutral">{t.dataScopeLabels[report.appliedDataScope]}</StatusPill>
        {report.isPlatformVip ? <StatusPill tone="gold">Platform VIP</StatusPill> : null}
      </div>

      <BentoGrid className="sm:grid-cols-2 xl:grid-cols-4">
        <GlassCard className="space-y-1">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-ink-soft">
            <TrendingUp aria-hidden className="size-4 text-ink" />
            {t.kpis.closedSales}
          </p>
          <p className="text-2xl font-extrabold text-ink">
            {formatCurrency(report.crm.closedSoldValue, currency, locale)}
          </p>
          <p className="text-xs text-ink-soft">
            {t.kpis.pipelineValue}: {formatCurrency(report.crm.totalPipelineValue, currency, locale)}
          </p>
        </GlassCard>

        <GlassCard className="space-y-1">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-ink-soft">
            <Users aria-hidden className="size-4 text-ink" />
            {t.kpis.leads}
          </p>
          <p className="text-2xl font-extrabold text-ink">{report.crm.totalLeadsInPeriod}</p>
          <p className="text-xs text-ink-soft">
            {t.kpis.deals}: {report.crm.totalDealsInPeriod} · {report.crm.dealWinRatePercent}%
          </p>
        </GlassCard>

        <GlassCard className="space-y-1">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-ink-soft">
            <Coins aria-hidden className="size-4 text-amber-500" />
            {t.kpis.disclosedCommissions}
          </p>
          <p className="text-2xl font-extrabold text-ink">
            {formatCurrency(
              report.disclosedCommissions.totalAccruedAmount,
              report.disclosedCommissions.currencyCode,
              locale,
            )}
          </p>
          <p className="text-xs text-ink-soft">
            {t.kpis.paidOut}:{' '}
            {formatCurrency(
              report.disclosedCommissions.totalPaidAmount,
              report.disclosedCommissions.currencyCode,
              locale,
            )}
          </p>
        </GlassCard>

        <GlassCard className="space-y-1">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-ink-soft">
            <BookOpen aria-hidden className="size-4 text-ink" />
            {t.kpis.accessibleDocs}
          </p>
          <p className="text-2xl font-extrabold text-ink">{report.accessibleKnowledgeDocsCount}</p>
          <p className="text-xs text-ink-soft">
            {t.kpis.aiChat}: {report.chat.conversationsInPeriod}
          </p>
        </GlassCard>
      </BentoGrid>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <GlassCard className="space-y-3">
          <h2 className="text-base font-bold text-ink">{t.sections.brokerPerformance}</h2>
          {report.crm.brokerPerformance.length === 0 ? (
            <p className="py-6 text-center text-sm text-ink-soft">{t.emptySection}</p>
          ) : (
            <div role="region" aria-label={t.sections.brokerPerformance} tabIndex={0} className="overflow-x-auto">
              <table className="w-full text-start text-sm">
                <thead className="border-b border-hairline text-xs text-ink-soft">
                  <tr>
                    <th className="py-2 text-start font-semibold">{t.columns.name}</th>
                    <th className="py-2 text-end font-semibold">{t.columns.leads}</th>
                    <th className="py-2 text-end font-semibold">{t.columns.sold}</th>
                    <th className="py-2 text-end font-semibold">{t.columns.value}</th>
                    <th className="py-2 text-end font-semibold">{t.columns.conversion}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline/60">
                  {report.crm.brokerPerformance.map((broker) => (
                    <tr key={broker.userId}>
                      <td className="py-2 font-medium text-ink">{broker.displayName}</td>
                      <td className="py-2 text-end font-mono">{broker.assignedLeads}</td>
                      <td className="py-2 text-end font-mono">{broker.soldDeals}</td>
                      <td className="py-2 text-end font-mono font-semibold">
                        {formatCurrency(broker.closedDealValue, currency, locale)}
                      </td>
                      <td className="py-2 text-end font-mono">{broker.conversionRatePercent}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </GlassCard>

        <GlassCard className="space-y-3">
          <h2 className="text-base font-bold text-ink">{t.sections.topDevelopers}</h2>
          <ReportBarChart
            ariaLabel={t.sections.topDevelopers}
            emptyMessage={t.emptySection}
            items={report.crm.topDevelopers.map((dev) => ({
              id: dev.companyId,
              label: dev.companyName,
              value: dev.dealsCount || dev.leadsCount,
              sublabel: formatCurrency(dev.closedDealValue, currency, locale),
              tone: 'emerald',
            }))}
          />
        </GlassCard>
      </div>
    </div>
  );
}
