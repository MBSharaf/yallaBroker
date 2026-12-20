import {
  AppShell,
  BentoGrid,
  EmeraldHeroCard,
  GlassButton,
  GlassCard,
  LocaleToggle,
  StatusPill,
  useLocale,
  usePulse,
  type NavItem,
} from '@yallabroker/ui';
import {
  Building2,
  FileCheck,
  House,
  MessageSquare,
  Plus,
  Settings,
  Sparkles,
  Star,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { copy } from './copy';

export function KitPreview() {
  const { locale } = useLocale();
  const t = copy[locale];
  const [activeId, setActiveId] = useState('overview');
  const lockCardRef = useRef<HTMLDivElement>(null);
  const pulse = usePulse(lockCardRef);

  const items = useMemo<NavItem[]>(
    () => [
      { id: 'overview', label: t.nav.overview, href: '#overview', icon: House },
      { id: 'projects', label: t.nav.projects, href: '#projects', icon: Building2 },
      { id: 'import', label: t.nav.import, href: '#import', icon: Sparkles },
      { id: 'inbox', label: t.nav.inbox, href: '#inbox', icon: MessageSquare, badge: 12 },
      { id: 'vip', label: t.nav.vip, href: '#vip', icon: Star },
      { id: 'cils', label: t.nav.cils, href: '#cils', icon: FileCheck },
      { id: 'settings', label: t.nav.settings, href: '#settings', icon: Settings },
    ],
    [t],
  );
  const title = items.find((item) => item.id === activeId)?.label ?? t.nav.overview;

  return (
    <AppShell
      brand={{ name: t.brand, tagline: t.portal }}
      nav={{ label: t.navLabel, items, activeId, onNavigate: (item) => setActiveId(item.id) }}
      sidebarFooter={
        <div className="rounded-panel border border-hairline bg-canvas p-4">
          <p className="text-sm font-bold">{t.account}</p>
          <p className="text-xs text-emerald-deep">{t.accountStatus}</p>
        </div>
      }
      topbar={{
        title,
        subtitle: t.subtitle,
        search: { label: t.search, placeholder: t.search, onSearch: () => undefined },
        actions: (
          <>
            <LocaleToggle />
            <GlassButton>
              <Plus aria-hidden className="size-4" />
              {t.importSheet}
            </GlassButton>
          </>
        ),
      }}
      labels={{ openMenu: t.openMenu, closeMenu: t.closeMenu, skipToContent: t.skip }}
    >
      <BentoGrid key={activeId} className="md:grid-cols-3">
        <EmeraldHeroCard interactive>
          <p className="text-sm text-mint-tint">{t.units}</p>
          <p className="mt-3 text-4xl font-extrabold tabular-nums">1,284</p>
          <p className="mt-3 text-sm text-mint-tint">{t.unitsNote}</p>
        </EmeraldHeroCard>
        <GlassCard interactive>
          <p className="text-sm text-ink-soft">{t.brokerages}</p>
          <p className="mt-3 text-4xl font-extrabold tabular-nums">118</p>
          <p className="mt-3 text-sm text-emerald-deep">{t.brokeragesNote}</p>
        </GlassCard>
        <GlassCard interactive>
          <p className="text-sm text-ink-soft">{t.cilsPending}</p>
          <p className="mt-3 text-4xl font-extrabold tabular-nums">37</p>
          <p className="mt-3 text-sm text-emerald-deep">{t.cilsNote}</p>
        </GlassCard>

        <GlassCard className="md:col-span-2">
          <h2 className="text-lg font-bold">{t.buttons}</h2>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <GlassButton>{t.primary}</GlassButton>
            <GlassButton variant="glass">{t.glass}</GlassButton>
            <GlassButton variant="ghost">{t.ghost}</GlassButton>
            <GlassButton size="sm">{t.lock}</GlassButton>
            <GlassButton disabled>{t.disabled}</GlassButton>
          </div>
          <h2 className="mt-8 text-lg font-bold">{t.pills}</h2>
          <div className="mt-5 flex flex-wrap gap-3">
            <StatusPill tone="success" dot>
              {t.live}
            </StatusPill>
            <StatusPill tone="gold">{t.early}</StatusPill>
            <StatusPill tone="danger">{t.sold}</StatusPill>
            <StatusPill>{t.expired}</StatusPill>
          </div>
        </GlassCard>

        <GlassCard>
          <h2 className="text-lg font-bold">{t.pulse}</h2>
          <p className="mt-2 text-sm text-ink-soft">{t.pulseNote}</p>
          <div
            ref={lockCardRef}
            data-testid="lock-card"
            className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-panel border border-hairline bg-canvas p-4"
          >
            {/* Codes stay left-to-right inside Arabic text */}
            <bdi dir="ltr" className="font-bold whitespace-nowrap tabular-nums">
              #CIL-4821
            </bdi>
            <GlassButton size="sm" onClick={pulse}>
              {t.lock}
            </GlassButton>
          </div>
        </GlassCard>
      </BentoGrid>
    </AppShell>
  );
}
