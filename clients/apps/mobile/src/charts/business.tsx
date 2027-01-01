import { useQuery } from '@tanstack/react-query';
import { crmApi, UnitStatus } from '@yallabroker/core';
import { catalogCopy, knowledgeCopy } from '@yallabroker/core/copy';
import { CRM_KEY } from '../control/queries';
import { useLocale, useTr } from '../session/locale';
import { usePermissions } from '../session/permissions';
import { Card } from '../ui/Card';
import { QueryView } from '../ui/Screen';
import { colors } from '../ui/theme';
import { Txt } from '../ui/Txt';
import { BarRows } from './BarRows';
import { ChartCard } from './ChartCard';
import { known, sumOf } from './parts';
import { SplitBar } from './SplitBar';

interface UnitCounts {
  available: number;
  reserved: number;
  sold: number;
  suspended: number;
}

/** The units of the company by status, in the colours of the status tags. */
export function UnitsChart({ units }: { units: UnitCounts }) {
  const { locale } = useLocale();
  const tr = useTr();
  const names = catalogCopy[locale].unitStatus;
  const title = tr('Your units', 'وحداتك');
  const items = known([
    { label: names[UnitStatus.Available] ?? '', value: units.available, color: colors.green },
    { label: names[UnitStatus.Reserved] ?? '', value: units.reserved, color: colors.vipGold },
    { label: names[UnitStatus.Sold] ?? '', value: units.sold, color: colors.danger },
    ...(units.suspended > 0 ? [{ label: names[UnitStatus.Suspended] ?? '', value: units.suspended, color: colors.slate500 }] : []),
  ]);
  if (items.length === 0) return null;
  return (
    <ChartCard title={title} isEmpty={sumOf(items) === 0} empty={tr('Add units to a project, and they show here.', 'ضيف وحدات لمشروع، وهتظهر هنا.')}>
      <SplitBar title={title} items={items} />
    </ChartCard>
  );
}

/** How many clients became deals, and how many deals became sales. */
export function SalesPathChart({ clients, deals, sold }: { clients: number; deals: number; sold: number }) {
  const { locale } = useLocale();
  const { sections, columns, emptySection } = knowledgeCopy[locale].reports;
  const items = known([
    { label: columns.leads, value: clients, color: colors.green },
    { label: columns.deals, value: deals, color: colors.green },
    { label: columns.sold, value: sold, color: colors.green },
  ]);
  if (items.length === 0) return null;
  return (
    <ChartCard title={sections.funnel} isEmpty={sumOf(items) === 0} empty={emptySection}>
      <BarRows title={sections.funnel} items={items} />
    </ChartCard>
  );
}

/** How far the clients of a brokerage got, from the first registration to the sale. */
export function ClientsChart() {
  const tr = useTr();
  const { can } = usePermissions();
  const enabled = can('pipeline.leads.view');
  const pipeline = useQuery({ queryKey: [...CRM_KEY, 'journey'], queryFn: () => crmApi.pipeline({ pageSize: 1 }), enabled });
  if (!enabled) return null;
  const title = tr('Your clients by stage', 'عملاؤك وصلوا لفين');
  if (!pipeline.data) return <Card><Txt look="heading">{title}</Txt><QueryView query={pipeline}>{() => null}</QueryView></Card>;
  const { totalLeads, acceptedLeads, totalDeals, soldDeals } = pipeline.data;
  const items = known([
    { label: tr('Registered', 'اتسجلوا'), value: totalLeads, color: colors.green },
    { label: tr('Accepted by the developer', 'المطور قبلهم'), value: acceptedLeads, color: colors.green },
    { label: tr('Deals', 'صفقات'), value: totalDeals, color: colors.green },
    { label: tr('Sold', 'اتباعت'), value: soldDeals, color: colors.green },
  ]);
  if (items.length === 0) return null;
  return (
    <ChartCard title={title} isEmpty={sumOf(items) === 0} empty={tr('Register your first client, and their stage shows here.', 'سجل أول عميل، ومرحلته هتظهر هنا.')}>
      <BarRows title={title} items={items} />
    </ChartCard>
  );
}
