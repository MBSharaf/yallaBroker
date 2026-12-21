import { useQueryClient } from '@tanstack/react-query';
import { GlassButton, StatusPill, useLocale } from '@yallabroker/ui';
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

  return (
    <div
      role="region"
      aria-label={ar ? 'شريط العرض التفاعلي للشركاء' : 'Interactive Partner Demo Bar'}
      className="sticky top-0 z-50 border-b border-white/15 bg-emerald-deep px-3 py-2 text-white shadow-md"
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-2 text-xs">
        <StatusPill tone="gold">{ar ? 'وضع العرض المباشر · GitHub Demo' : 'Live Preview · GitHub Demo'}</StatusPill>
        <span className="hidden text-mint-tint md:inline">
          {ar ? 'بيانات تجريبية مؤقتة للشركاء — تُزال عند النشر على السيرفر' : 'Temporary demo data for partners — excluded from server builds'}
        </span>
        <div className="ms-auto flex flex-wrap items-center gap-1.5">
          <GlassButton size="sm" variant="glass" onClick={() => onNavigate('/progress')}>
            <LayoutDashboard className="size-3.5" />
            {ar ? `التقدم (${percent}%)` : `Progress (${percent}%)`}
          </GlassButton>
          <GlassButton
            size="sm"
            variant={persona === 'developer' ? 'primary' : 'glass'}
            onClick={() => switchTo('developer', '/portal/overview')}
          >
            <Building2 className="size-3.5" />
            {ar ? 'بوابة المطور' : 'Developer'}
          </GlassButton>
          <GlassButton
            size="sm"
            variant={persona === 'brokerage' ? 'primary' : 'glass'}
            onClick={() => switchTo('brokerage', '/portal/marketplace')}
          >
            <Crown className="size-3.5" />
            {ar ? 'شركة التسويق VIP' : 'VIP Brokerage'}
          </GlassButton>
          <GlassButton
            size="sm"
            variant={persona === 'admin' ? 'primary' : 'glass'}
            onClick={() => switchTo('admin', '/admin')}
          >
            <Shield className="size-3.5" />
            {ar ? 'إدارة المنصة' : 'Platform Admin'}
          </GlassButton>
          <GlassButton size="sm" variant="glass" onClick={() => onNavigate('/design')}>
            <Sparkles className="size-3.5" />
            {ar ? 'معاينة المراحل القادمة' : 'Upcoming UI'}
          </GlassButton>
          <GlassButton size="sm" variant="glass" onClick={() => onNavigate('/')}>
            <Globe className="size-3.5" />
            {ar ? 'الرئيسية' : 'Landing'}
          </GlassButton>
          <GlassButton
            size="icon"
            variant="ghost"
            className="text-white"
            aria-label={ar ? 'إعادة ضبط البيانات التجريبية' : 'Reset demo data'}
            onClick={() => {
              resetDemoState();
              queryClient.clear();
            }}
          >
            <RotateCcw className="size-3.5" />
          </GlassButton>
        </div>
      </div>
    </div>
  );
}
