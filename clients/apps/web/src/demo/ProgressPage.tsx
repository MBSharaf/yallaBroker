import {
  BrandLockup,
  buttonClass,
  EmeraldHeroCard,
  GlassCard,
  LocaleToggle,
  StatusPill,
  ThemeToggle,
  useLocale,
} from '@yallabroker/ui';
import { CheckCircle2, Clock, Sparkles } from 'lucide-react';
import { Link } from 'react-router';
import { brand } from '../brand';
import { PROJECT_PROGRESS } from './demoData';

export function ProgressPage() {
  const { locale } = useLocale();
  const ar = locale === 'ar';
  const completed = PROJECT_PROGRESS.filter((p) => p.status === 'done').length;
  const total = PROJECT_PROGRESS.length;
  const percent = Math.round((completed / total) * 100);

  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl flex-col gap-8 p-5 sm:p-8">
      <title>{`${ar ? 'تقدم المشروع' : 'Project Progress'} · ${brand[locale].name}`}</title>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <Link to="/"><BrandLockup name={brand[locale].name} /></Link>
        <div className="flex items-center gap-2.5">
          <Link to="/portal/overview" className={buttonClass({ size: 'sm' })}>{ar ? 'افتح لوحة المطور الحية' : 'Open Live Developer Portal'}</Link>
          <ThemeToggle />
          <LocaleToggle />
        </div>
      </header>

      <EmeraldHeroCard className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <StatusPill tone="gold">{ar ? 'تقرير الإنجاز الحي للشركاء' : 'Live Partner Progress Tracker'}</StatusPill>
            <h1 className="mt-3 text-3xl font-extrabold">{ar ? `اكتمل ${completed} من ${total} مرحلة (${percent}%)` : `${completed} of ${total} Phases Completed (${percent}%)`}</h1>
            <p className="mt-2 max-w-2xl text-sm text-[#BEF9E3]/85">
              {ar
                ? 'المراحل 0 حتى 16 + نظام التسعير الإقليمي (4 مناطق) وبوابة Paymob مكتملة بالكامل على الباكاند (.NET 10 + SQL Server 2022 RLS + Redis + Docker) والويب والموبايل، ومختبرة بالكامل. جميع الشاشات في الشريط العلوي تفاعلية بالكامل ببيانات تجريبية مؤقتة.'
                : 'Phases 0 through 16 plus 4-Region Geo-Pricing & Paymob Unified Checkout are 100% complete across Backend (.NET 10 + SQL Server 2022 RLS + Redis + Docker), Web, and Mobile. Use the top bar to test every completed module live.'}
            </p>
          </div>
          <div className="rounded-panel border border-white/15 bg-white/10 px-6 py-4 text-center">
            <div className="text-4xl font-extrabold tabular-nums">{percent}%</div>
            <div className="text-xs text-[#BEF9E3]">{ar ? 'إجمالي التقدم الفعلي' : 'Verified Completion'}</div>
          </div>
        </div>
        <div className="h-3 w-full overflow-hidden rounded-full bg-white/15">
          <div className="h-full rounded-full bg-[#65FAC3] transition-all" style={{ width: `${percent}%` }} />
        </div>
      </EmeraldHeroCard>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {PROJECT_PROGRESS.map((item) => (
          <GlassCard key={item.phase} className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-ink-soft">Phase {item.phase}</span>
              {item.status === 'done' ? (
                <StatusPill tone="success">
                  <CheckCircle2 className="inline size-3.5" /> {ar ? 'مكتمل 100%' : 'Done 100%'}
                </StatusPill>
              ) : item.status === 'next' ? (
                <StatusPill tone="gold">
                  <Sparkles className="inline size-3.5" /> {ar ? 'المرحلة القادمة' : 'Up Next'}
                </StatusPill>
              ) : (
                <StatusPill>
                  <Clock className="inline size-3.5" /> {ar ? 'مخطط لها' : 'Planned'}
                </StatusPill>
              )}
            </div>
            <h2 className="text-base font-bold">{ar ? item.titleAr : item.titleEn}</h2>
            <p className="text-xs leading-relaxed text-ink-soft">{ar ? item.highlightsAr : item.highlightsEn}</p>
          </GlassCard>
        ))}
      </div>
    </div>
  );
}
