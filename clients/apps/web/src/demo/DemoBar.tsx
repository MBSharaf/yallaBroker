import { useQueryClient } from '@tanstack/react-query';
import { cn, useLocale } from '@yallabroker/ui';
import { Building2, Crown, Globe, LayoutDashboard, RotateCcw, Shield, Sparkles } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import { PROJECT_PROGRESS, type DemoPersona } from './demoData';
import { getDemoPersona, resetDemoState, setDemoPersona, subscribeDemo } from './installDemoBackend';

export function DemoBar({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { locale } = useLocale();
  const ar = locale === 'ar';
  const queryClient = useQueryClient();
  const persona = useSyncExternalStore(subscribeDemo, getDemoPersona, getDemoPersona);
  const percent = Math.round(
    (PROJECT_PROGRESS.filter((p) => p.status === 'done').length / PROJECT_PROGRESS.length) * 100,
  );

  const switchTo = (next: DemoPersona, path: string) => {
    setDemoPersona(next);
    queryClient.clear();
    onNavigate(path);
  };

  const pillClass = (active = false) =>
    cn(
      'inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[11px] font-bold transition-all',
      active
        ? 'bg-[#BEF9E3] text-[#002C14] shadow-xs'
        : 'bg-white/10 text-white/85 hover:bg-white/18 hover:text-white',
    );

  return (
    <div
      role="region"
      aria-label={ar ? 'شريط العرض التفاعلي للشركاء' : 'Interactive Partner Demo Bar'}
      className="sticky top-0 z-50 border-b border-white/10 bg-[#14171F]/95 px-3 py-2 text-white backdrop-blur-md"
    >
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-2 text-xs">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E5E1FA]/20 px-2.5 py-1 text-[11px] font-bold text-[#DDD8FE]">
          <span aria-hidden className="size-1.5 rounded-full bg-[#65FAC3]" />
          {ar ? 'العرض التفاعلي · Spatial Studio' : 'Live Preview · Spatial Studio'}
        </span>
        <span className="hidden text-[11px] text-white/60 lg:inline">
          {ar
            ? 'بيانات تجريبية مؤقتة للشركاء — تُزال عند النشر على السيرفر'
            : 'Temporary partner preview data — excluded from server builds'}
        </span>
        <div className="ms-auto flex flex-wrap items-center gap-1.5">
          <button type="button" className={pillClass()} onClick={() => onNavigate('/progress')}>
            <LayoutDashboard className="size-3" />
            {ar ? `التقدم (${percent}%)` : `Progress (${percent}%)`}
          </button>
          <button
            type="button"
            className={pillClass(persona === 'developer')}
            onClick={() => switchTo('developer', '/portal/overview')}
          >
            <Building2 className="size-3" />
            {ar ? 'بوابة المطور' : 'Developer'}
          </button>
          <button
            type="button"
            className={pillClass(persona === 'brokerage')}
            onClick={() => switchTo('brokerage', '/portal/brokerage')}
          >
            <Crown className="size-3" />
            {ar ? 'شركة التسويق VIP' : 'VIP Brokerage'}
          </button>
          <button
            type="button"
            className={pillClass(persona === 'admin')}
            onClick={() => switchTo('admin', '/admin')}
          >
            <Shield className="size-3" />
            {ar ? 'إدارة المنصة' : 'Platform Admin'}
          </button>
          <button type="button" className={pillClass()} onClick={() => onNavigate('/design')}>
            <Sparkles className="size-3" />
            {ar ? 'معاينة المراحل القادمة' : 'Upcoming UI'}
          </button>
          <button type="button" className={pillClass()} onClick={() => onNavigate('/')}>
            <Globe className="size-3" />
            {ar ? 'الرئيسية' : 'Landing'}
          </button>
          <button
            type="button"
            aria-label={ar ? 'إعادة ضبط البيانات التجريبية' : 'Reset demo data'}
            title={ar ? 'إعادة ضبط البيانات التجريبية' : 'Reset demo data'}
            className="grid size-7 cursor-pointer place-items-center rounded-full bg-white/10 text-white/80 transition-colors hover:bg-white/20 hover:text-white"
            onClick={() => {
              resetDemoState();
              queryClient.clear();
            }}
          >
            <RotateCcw className="size-3" />
          </button>
        </div>
      </div>
    </div>
  );
}
