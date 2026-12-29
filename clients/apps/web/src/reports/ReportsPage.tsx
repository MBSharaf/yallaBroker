import { useQuery } from '@tanstack/react-query';
import {
  CompanyType,
  formatMoney,
  reportsApi,
  type BrokerageEnterpriseReport,
  type DeveloperEnterpriseReport,
  type EmployeePerformanceReportRow,
  type PartnerPerformanceReportRow,
} from '@yallabroker/core';
import { knowledgeCopy } from '@yallabroker/core/copy';
import {
  buttonClass,
  DataTable,
  Funnel,
  Gauge,
  GlassButton,
  Kpis,
  Lines,
  SelectField,
  useLocale,
  Who,
} from '@yallabroker/ui';
import { Download, Printer } from '@yallabroker/ui/icons';
import { useMemo, useState, type ReactNode } from 'react';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { useUser } from '../session/session';
import { brokerageReportQuery, developerReportQuery } from '../knowledge/queries';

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
    <div className="s-row">
      <div className="s-hd mb-0">
        <p className="s-sub">{isDeveloper ? t.subtitleDev : t.subtitleBrok}</p>
        <div className="s-chips">
          <SelectField
            name="range"
            hideLabel
            label={t.dateRange}
            value={rangeDays}
            onChange={(e) => setRangeDays(e.target.value as RangeDays)}
            options={Object.entries(t.ranges).map(([value, label]) => ({ value, label }))}
          />
          <GlassButton variant="glass" onClick={() => window.print()}>
            <Printer aria-hidden className="size-4" />
            {t.printReport}
          </GlassButton>
          {canExport && (
            <a href={exportUrl} download={`yallabroker-report-${rangeDays}d.csv`} className={buttonClass()}>
              <Download aria-hidden className="size-4" />
              {t.exportCsv}
            </a>
          )}
        </div>
      </div>

      {isDeveloper ? (
        <QueryView query={devQuery} shape="page">
          {(report) => <DeveloperReportContent report={report} />}
        </QueryView>
      ) : (
        <QueryView query={brokQuery} shape="page">
          {(report) => <BrokerageReportContent report={report} />}
        </QueryView>
      )}

      {canExport ? (
        <p className="text-xs text-ink-soft">{t.auditNote}</p>
      ) : null}
    </div>
  );
}

function Section({ title, empty, children }: { title: string; empty: boolean; children: ReactNode }) {
  const { locale } = useLocale();
  return (
    <section className="s-card">
      <h2 className="s-h2 mb-3">{title}</h2>
      {empty ? <p className="s-sub py-6 text-center">{knowledgeCopy[locale].reports.emptySection}</p> : children}
    </section>
  );
}

function PeopleSection({ title, rows }: { title: string; rows: EmployeePerformanceReportRow[] }) {
  const { locale } = useLocale();
  const t = knowledgeCopy[locale].reports.columns;
  return (
    <Section title={title} empty={rows.length === 0}>
      <DataTable
        label={title}
        rows={rows}
        rowKey={(row) => row.userId}
        columns={[
          { key: 'name', header: t.name, cell: (row) => <Who name={row.displayName} /> },
          { key: 'leads', header: t.leads, cell: (row) => row.assignedLeads },
          { key: 'sold', header: t.sold, cell: (row) => row.soldDeals },
          { key: 'value', header: t.value, cell: (row) => formatMoney(row.closedDealValue, locale, true) },
          { key: 'rate', header: t.conversion, cell: (row) => `${row.conversionRatePercent}%` },
        ]}
      />
    </Section>
  );
}

function PartnersSection({ title, rows }: { title: string; rows: PartnerPerformanceReportRow[] }) {
  const { locale } = useLocale();
  const t = knowledgeCopy[locale].reports.columns;
  return (
    <Section title={title} empty={rows.length === 0}>
      <DataTable
        label={title}
        rows={rows}
        rowKey={(row) => row.companyId}
        columns={[
          { key: 'name', header: t.name, cell: (row) => <Who name={row.companyName} /> },
          { key: 'leads', header: t.leads, cell: (row) => row.leadsCount },
          { key: 'deals', header: t.deals, cell: (row) => row.dealsCount },
          { key: 'value', header: t.value, cell: (row) => formatMoney(row.closedDealValue, locale, true) },
        ]}
      />
    </Section>
  );
}

function DeveloperReportContent({ report }: { report: DeveloperEnterpriseReport }) {
  const { locale } = useLocale();
  const t = knowledgeCopy[locale].reports;
  const { crm, inventory, commissions, chat, whatsAppEffectiveness, knowledge } = report;
  const money = (amount: number) => formatMoney(amount, locale, true);
  return (
    <>
      <Kpis
        items={[
          { label: t.kpis.closedSales, value: money(crm.closedSoldValue), note: `${t.kpis.pipelineValue}: ${money(crm.totalPipelineValue)}` },
          { label: t.kpis.leads, value: crm.totalLeadsInPeriod, note: `${t.kpis.deals}: ${crm.totalDealsInPeriod}` },
          { label: t.kpis.inventoryUnits, value: inventory.totalUnits, note: `${t.kpis.available}: ${inventory.availableUnits}` },
          { label: t.kpis.commissionsAccrued, value: money(commissions.totalAccruedAmount), note: `${t.kpis.paidOut}: ${money(commissions.totalPaidAmount)}` },
        ]}
      />
      <div className="s-row s-g3">
        <Section title={t.sections.funnel} empty={crm.totalLeadsInPeriod + crm.totalDealsInPeriod === 0}>
          <Funnel
            items={[
              { label: t.columns.leads, value: crm.totalLeadsInPeriod },
              { label: t.columns.deals, value: crm.totalDealsInPeriod },
              { label: t.columns.sold, value: crm.soldDeals },
            ]}
          />
        </Section>
        <Section title={t.sections.chatMetrics} empty={chat.conversationsInPeriod === 0}>
          <Gauge percent={chat.humanTakeoverRatePercent} label={t.kpis.takeoverRate} />
          <p className="s-sub text-center">{t.kpis.takeoverRate}</p>
          <Lines
            className="mt-3"
            items={[
              { label: t.kpis.aiChat, value: chat.conversationsInPeriod },
              { label: t.kpis.knowledgeDocs, value: knowledge.aiEnabledDocuments },
            ]}
          />
        </Section>
        <Section title={t.sections.whatsappEffectiveness} empty={whatsAppEffectiveness.byProject.length === 0}>
          <Lines
            className="mb-4"
            items={[
              { label: t.kpis.whatsappBroadcasts, value: whatsAppEffectiveness.totalBroadcastsGenerated },
              { label: t.kpis.whatsappClicks, value: whatsAppEffectiveness.totalTeaserClicks },
              { label: t.kpis.clickToLead, value: `${whatsAppEffectiveness.overallClickToLeadRatePercent}%` },
            ]}
          />
          <Lines
            items={whatsAppEffectiveness.byProject.map((row) => ({
              label: row.projectName,
              value: row.teaserClicks,
              percent: whatsAppEffectiveness.totalTeaserClicks > 0 ? (row.teaserClicks / whatsAppEffectiveness.totalTeaserClicks) * 100 : 0,
            }))}
          />
        </Section>
      </div>
      <Section title={t.sections.inventoryByProject} empty={inventory.projects.length === 0}>
        <DataTable
          label={t.sections.inventoryByProject}
          rows={inventory.projects}
          rowKey={(row) => row.projectId}
          columns={[
            { key: 'project', header: t.columns.project, cell: (row) => <span className="font-medium"><bdi>{row.projectName}</bdi><small className="s-sub block">{row.city}</small></span> },
            { key: 'units', header: t.columns.units, cell: (row) => <bdi dir="ltr">{`${row.availableUnits} / ${row.reservedUnits} / ${row.soldUnits}`}</bdi> },
            { key: 'offers', header: t.columns.offers, cell: (row) => row.activeOffersCount },
            { key: 'value', header: t.columns.value, cell: (row) => money(row.totalSoldInventoryValue) },
          ]}
        />
      </Section>
      <div className="s-row s-g2">
        <PeopleSection title={t.sections.employeePerformance} rows={crm.employeePerformance} />
        <PartnersSection title={t.sections.topBrokerages} rows={crm.topBrokerages} />
      </div>
    </>
  );
}

function BrokerageReportContent({ report }: { report: BrokerageEnterpriseReport }) {
  const { locale } = useLocale();
  const t = knowledgeCopy[locale].reports;
  const { crm, disclosedCommissions, chat, accessibleKnowledgeDocsCount } = report;
  const money = (amount: number) => formatMoney(amount, locale, true);
  return (
    <>
      <Kpis
        items={[
          { label: t.kpis.closedSales, value: money(crm.closedSoldValue), note: `${t.kpis.pipelineValue}: ${money(crm.totalPipelineValue)}` },
          { label: t.kpis.leads, value: crm.totalLeadsInPeriod, note: `${t.kpis.deals}: ${crm.totalDealsInPeriod}` },
          { label: t.kpis.disclosedCommissions, value: money(disclosedCommissions.totalAccruedAmount), note: `${t.kpis.paidOut}: ${money(disclosedCommissions.totalPaidAmount)}` },
          { label: t.kpis.aiChat, value: chat.conversationsInPeriod, note: `${t.kpis.accessibleDocs}: ${accessibleKnowledgeDocsCount}` },
        ]}
      />
      <div className="s-row s-g2">
        <Section title={t.sections.funnel} empty={crm.totalLeadsInPeriod + crm.totalDealsInPeriod === 0}>
          <Funnel
            items={[
              { label: t.columns.leads, value: crm.totalLeadsInPeriod },
              { label: t.columns.deals, value: crm.totalDealsInPeriod },
              { label: t.columns.sold, value: crm.soldDeals },
            ]}
          />
        </Section>
        <PartnersSection title={t.sections.topDevelopers} rows={crm.topDevelopers} />
      </div>
      <PeopleSection title={t.sections.brokerPerformance} rows={crm.brokerPerformance} />
    </>
  );
}
