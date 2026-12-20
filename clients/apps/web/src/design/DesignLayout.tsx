import { AppShell, LocaleToggle, StatusPill, useLocale, type NavItem } from '@yallabroker/ui';
import {
  Building2,
  FileCheck,
  House,
  LayoutGrid,
  Megaphone,
  MessageSquare,
  Sparkles,
  Star,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { brand } from '../brand';
import { useTr } from './useTr';

interface Entry {
  path: string;
  icon: LucideIcon;
  en: string;
  ar: string;
}

const NAV = {
  developer: [
    { path: '/design/developer', icon: House, en: 'Overview', ar: 'نظرة عامة' },
    { path: '/design/developer/import', icon: Sparkles, en: 'AI Excel Import', ar: 'استيراد Excel الذكي' },
    { path: '/design/developer/inbox', icon: MessageSquare, en: 'AI Agent Inbox', ar: 'محادثات المساعد' },
    { path: '/design/developer/vip', icon: Star, en: 'VIP & Broadcasts', ar: 'شركاء VIP والبث' },
  ],
  brokerage: [
    { path: '/design/brokerage', icon: LayoutGrid, en: 'Live Inventory', ar: 'المخزون المباشر' },
    { path: '/design/brokerage/project', icon: Building2, en: 'Project & AI Chat', ar: 'المشروع والمحادثة' },
    { path: '/design/brokerage/cils', icon: FileCheck, en: 'CILs & Deals', ar: 'العملاء والصفقات' },
  ],
  admin: [{ path: '/design/admin', icon: Megaphone, en: 'Revenue & Launch Ads', ar: 'الإيرادات والإعلانات' }],
} satisfies Record<string, Entry[]>;

export function DesignLayout({ children }: { children: ReactNode }) {
  const { locale } = useLocale();
  const tr = useTr();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const portal = pathname.split('/')[2] as keyof typeof NAV;
  const entries: Entry[] = NAV[portal];
  const active = entries.find((entry) => entry.path === pathname);
  const area = {
    developer: tr('Developer Portal', 'بوابة المطور'),
    brokerage: tr('Brokerage Portal', 'بوابة شركة التسويق'),
    admin: tr('Super Admin', 'إدارة المنصة'),
  }[portal];

  return (
    <AppShell
      brand={{ name: brand[locale].name, tagline: area }}
      nav={{
        label: tr('Main navigation', 'القائمة الرئيسية'),
        activeId: pathname,
        items: entries.map<NavItem>((entry) => ({
          id: entry.path,
          href: entry.path,
          icon: entry.icon,
          label: entry[locale],
        })),
        onNavigate: (item) => void navigate(item.href),
      }}
      sidebarFooter={<StatusPill tone="gold">{tr('Design preview', 'معاينة التصميم')}</StatusPill>}
      topbar={{
        title: active?.[locale] ?? area,
        subtitle: tr('Sample data. Not connected to the API yet.', 'بيانات تجريبية. غير متصلة بالـAPI بعد.'),
        actions: <LocaleToggle />,
      }}
      labels={{
        openMenu: tr('Open menu', 'فتح القائمة'),
        closeMenu: tr('Close menu', 'إغلاق القائمة'),
        skipToContent: tr('Skip to content', 'انتقل إلى المحتوى'),
      }}
    >
      <title>{`${active?.[locale] ?? area} · ${brand[locale].name}`}</title>
      {children}
    </AppShell>
  );
}
