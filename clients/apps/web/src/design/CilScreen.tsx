import { EmeraldHeroCard, GlassCard, StatCard, StatusPill, useLocale } from '@yallabroker/ui';
import { formatDate } from '@yallabroker/core';
import { clsx } from 'clsx';
import { Banknote, Handshake, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { CILS, type Cil } from './sample';
import { useMoney, useTr } from './useTr';

const TONE = { locked: 'success', closed: 'neutral', expired: 'danger' } as const;

export function CilScreen() {
  const { locale } = useLocale();
  const tr = useTr();
  const money = useMoney();
  const [selectedId, setSelectedId] = useState(CILS[0]?.id);
  const selected = CILS.find((cil) => cil.id === selectedId);

  const statusLabel = (cil: Cil) =>
    ({
      locked: tr(`Locked · ${cil.daysLeft} days left`, `موثق · متبقٍ ${cil.daysLeft} يومًا`),
      closed: tr('Deal closed', 'تمت الصفقة'),
      expired: tr('Expired', 'منتهٍ'),
    })[cil.status];

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-6 md:grid-cols-3">
        <StatCard hero icon={ShieldCheck} label={tr('Protected CILs', 'عملاء محميون')} value="28" note={tr('Timestamp protected', 'محميون بالتوثيق الزمني')} />
        <StatCard icon={Handshake} label={tr('Active Deals', 'صفقات نشطة')} value="9" note={tr('EGP 92.4M in total', 'بإجمالي 92.4 مليون ج.م')} />
        <StatCard icon={Banknote} label={tr('Earned Commissions', 'العمولات المستحقة')} value="1.84M" note={tr('EGP, all of it yours', 'ج.م، كلها لك')} />
      </div>
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <GlassCard>
          <h2 className="mb-4 text-lg font-bold">{tr('Registered Clients (CIL)', 'العملاء المسجلون (CIL)')}</h2>
          <ul className="flex flex-col gap-2">
            {CILS.map((cil) => (
              <li key={cil.id}>
                <button
                  type="button"
                  aria-pressed={cil.id === selectedId}
                  onClick={() => setSelectedId(cil.id)}
                  className={clsx(
                    'flex w-full cursor-pointer flex-wrap items-center justify-between gap-3 rounded-btn border p-4 text-start text-sm transition-colors',
                    cil.id === selectedId ? 'border-emerald-deep/40 bg-mint-tint/50' : 'border-ink/10 bg-white hover:bg-mint-tint/30',
                  )}
                >
                  <span>
                    <span className="block font-semibold">{cil.client[locale]}</span>
                    <span className="block text-ink-soft">
                      <bdi dir="ltr">{cil.id}</bdi> · {cil.project[locale]}
                    </span>
                  </span>
                  <StatusPill tone={TONE[cil.status]}>{statusLabel(cil)}</StatusPill>
                </button>
              </li>
            ))}
          </ul>
        </GlassCard>

        {selected && (
          <GlassCard className="flex flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-bold">
                {tr('Timestamp Certificate', 'شهادة التوثيق الزمني')} <bdi dir="ltr">{selected.id}</bdi>
              </h2>
              <StatusPill tone={TONE[selected.status]}>{statusLabel(selected)}</StatusPill>
            </div>
            <dl className="flex flex-col divide-y divide-ink/10 text-sm">
              {[
                [tr('Client', 'العميل'), selected.client[locale]],
                [tr('Project', 'المشروع'), selected.project[locale]],
                [tr('Unit', 'الوحدة'), selected.unit],
                [tr('Price', 'السعر'), money(selected.price)],
                [tr('Registered at', 'وقت التسجيل'), formatDate(selected.registeredAtUtc, locale)],
              ].map(([label, value]) => (
                <div key={label} className="flex justify-between gap-4 py-3">
                  <dt className="text-ink-soft">{label}</dt>
                  <dd className="font-semibold"><bdi>{value}</bdi></dd>
                </div>
              ))}
              <div className="py-3">
                <dt className="text-ink-soft">SHA-256</dt>
                <dd dir="ltr" className="mt-1 font-mono text-xs break-all">{selected.hash}</dd>
              </div>
            </dl>
            <EmeraldHeroCard className="rounded-panel">
              <p className="text-sm text-mint-tint">
                {tr(`Estimated commission (${selected.commissionRate}%)`, `العمولة المتوقعة (${selected.commissionRate}%)`)}
              </p>
              <p className="mt-2 text-3xl font-extrabold tabular-nums">
                {money((selected.price * selected.commissionRate) / 100)}
              </p>
              <p className="mt-2 text-sm text-mint-tint">{tr('Platform fee: 0%', 'رسوم المنصة: 0%')}</p>
            </EmeraldHeroCard>
          </GlassCard>
        )}
      </div>
    </div>
  );
}
