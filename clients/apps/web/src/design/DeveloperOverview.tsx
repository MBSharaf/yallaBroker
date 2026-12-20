import { BentoGrid, buttonClass, DataTable, GlassCard, StatCard, StatusPill, useLocale } from '@yallabroker/ui';
import { Building2, FileClock, Users } from 'lucide-react';
import { Link } from 'react-router';
import { AREAS, PROJECTS } from './sample';
import { useMoney, useTr } from './useTr';
import { VelocityChart } from './VelocityChart';

export function DeveloperOverview() {
  const { locale } = useLocale();
  const tr = useTr();
  const money = useMoney();

  return (
    <BentoGrid className="md:grid-cols-3">
      <StatCard hero icon={Building2} label={tr('Available Units', 'الوحدات المتاحة')} value="1,284" note={tr('+42 synced today', 'تمت مزامنة 42 وحدة اليوم')} />
      <StatCard icon={Users} label={tr('Active Brokerages', 'شركات التسويق النشطة')} value="118" note={tr('24 VIP partner agencies', '24 شركة من شركاء VIP')} />
      <StatCard icon={FileClock} label={tr('Pending CILs', 'طلبات CIL المعلقة')} value="37" note={tr('100% timestamp locked', 'كلها موثقة بالوقت')} />

      <GlassCard className="md:col-span-2">
        <h2 className="text-lg font-bold">{tr('Inquiries and AI Resolution', 'الاستفسارات وردود المساعد الذكي')}</h2>
        <VelocityChart />
      </GlassCard>

      <GlassCard className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold">{tr('AI Agent Status', 'حالة المساعد الذكي')}</h2>
          <StatusPill tone="success" dot>{tr('Live', 'مباشر')}</StatusPill>
        </div>
        <div className="rounded-panel border border-hairline bg-white p-4">
          <p className="font-bold">{tr('94.2% answered at once', '94.2% من الردود فورية')}</p>
          <div
            role="meter"
            aria-label={tr('Monthly message quota', 'رصيد الرسائل الشهري')}
            aria-valuemin={0}
            aria-valuemax={15_000}
            aria-valuenow={12_410}
            className="mt-3 h-2 overflow-hidden rounded-full bg-ink/8"
          >
            <span className="block h-full w-[83%] rounded-full bg-emerald-deep" />
          </div>
          <p className="mt-2 text-sm text-ink-soft tabular-nums">{tr('12,410 of 15,000 messages', '12,410 من 15,000 رسالة')}</p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-panel border border-hairline bg-white p-4">
          <p className="text-sm font-semibold">{tr('3 brokers need a person', '3 وسطاء ينتظرون موظفًا')}</p>
          <Link to="/design/developer/inbox" className={buttonClass({ variant: 'glass', size: 'sm' })}>
            {tr('Open Inbox', 'افتح المحادثات')}
          </Link>
        </div>
        <div className="rounded-panel border border-vip-gold/40 bg-vip-gold-bg p-4 text-vip-gold-ink">
          <p className="text-sm font-bold">{tr('Launch Boost is live', 'حملة Launch Boost تعمل الآن')}</p>
          <p className="mt-1 text-sm">{tr('Zayed Heights III · 48h VIP', 'زايد هايتس 3 · VIP لمدة 48 ساعة')}</p>
        </div>
      </GlassCard>

      <GlassCard className="md:col-span-3">
        <h2 className="mb-5 text-lg font-bold">{tr('Active Projects', 'المشروعات النشطة')}</h2>
        <DataTable
          label={tr('Active Projects', 'المشروعات النشطة')}
          rows={PROJECTS.slice(0, 4)}
          rowKey={(row) => row.id}
          columns={[
            { key: 'name', header: tr('Project', 'المشروع'), cell: (row) => <span className="font-semibold">{row.name[locale]}</span> },
            { key: 'area', header: tr('Location', 'المنطقة'), cell: (row) => AREAS[row.area][locale] },
            { key: 'units', header: tr('Available', 'المتاح'), cell: (row) => <span className="tabular-nums">{row.units}</span> },
            { key: 'price', header: tr('From', 'يبدأ من'), cell: (row) => money(row.price) },
            { key: 'sync', header: tr('Last sync', 'آخر مزامنة'), cell: (row) => tr(`${row.syncedMinutes} min ago`, `منذ ${row.syncedMinutes} دقيقة`) },
          ]}
        />
      </GlassCard>
    </BentoGrid>
  );
}
