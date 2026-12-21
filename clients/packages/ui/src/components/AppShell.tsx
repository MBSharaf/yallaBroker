import { Dialog } from '@base-ui/react/dialog';
import { Menu, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { BrandLockup, type BrandLockupProps } from './BrandMark';
import { GlassButton } from './GlassButton';
import { SidebarNav, type SidebarNavProps } from './SidebarNav';
import { Topbar, type TopbarProps } from './Topbar';

export interface AppShellProps {
  brand: BrandLockupProps;
  nav: SidebarNavProps;
  /** Pinned to the bottom of the sidebar, e.g. the signed-in account. */
  sidebarFooter?: ReactNode;
  topbar: TopbarProps;
  labels: { openMenu: string; closeMenu: string; skipToContent: string };
  children: ReactNode;
}

function MobileMenu({
  brand,
  nav,
  sidebarFooter,
  labels,
}: Pick<AppShellProps, 'brand' | 'nav' | 'sidebarFooter' | 'labels'>) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <div className="yb-glass-card flex items-center justify-between p-3 lg:hidden">
        <BrandLockup {...brand} />
        <Dialog.Trigger
          render={<GlassButton variant="glass" size="icon" aria-label={labels.openMenu} />}
        >
          <Menu aria-hidden className="size-5" />
        </Dialog.Trigger>
      </div>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 bg-ink/30 backdrop-blur-[2px] transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none" />
        <Dialog.Popup
          aria-label={nav.label}
          className="yb-glass-card fixed inset-y-3 start-3 flex w-72 max-w-[calc(100vw-1.5rem)] flex-col gap-8 overflow-y-auto bg-surface/95 p-4 transition-transform duration-200 motion-reduce:transition-none ltr:data-ending-style:-translate-x-[110%] ltr:data-starting-style:-translate-x-[110%] rtl:data-ending-style:translate-x-[110%] rtl:data-starting-style:translate-x-[110%]"
        >
          <div className="flex items-center justify-between">
            <BrandLockup {...brand} />
            <Dialog.Close
              render={<GlassButton variant="ghost" size="icon" aria-label={labels.closeMenu} />}
            >
              <X aria-hidden className="size-5" />
            </Dialog.Close>
          </div>
          <SidebarNav
            {...nav}
            onNavigate={(item) => {
              setOpen(false);
              nav.onNavigate(item);
            }}
          />
          {sidebarFooter && <div className="mt-auto">{sidebarFooter}</div>}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Portal frame: frosted sidebar (a drawer below `lg`), topbar and page content. */
export function AppShell({ brand, nav, sidebarFooter, topbar, labels, children }: AppShellProps) {
  return (
    <div className="mx-auto flex max-w-[1920px] gap-6 p-4 lg:p-6">
      <a
        href="#yb-content"
        className="yb-glass-emerald sr-only z-50 rounded-btn focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:px-4 focus:py-2"
      >
        {labels.skipToContent}
      </a>

      <aside className="yb-glass-card sticky top-6 hidden h-[calc(100dvh-3rem)] w-68 shrink-0 flex-col gap-8 overflow-y-auto p-4 lg:flex">
        <BrandLockup {...brand} />
        <SidebarNav {...nav} />
        {sidebarFooter && <div className="mt-auto">{sidebarFooter}</div>}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col gap-6">
        <header className="flex flex-col gap-6">
          <MobileMenu brand={brand} nav={nav} sidebarFooter={sidebarFooter} labels={labels} />
          <Topbar {...topbar} />
        </header>
        <main id="yb-content" tabIndex={-1} className="outline-none">
          {children}
        </main>
      </div>
    </div>
  );
}
