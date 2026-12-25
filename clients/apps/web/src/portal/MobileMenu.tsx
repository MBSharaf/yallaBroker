import { Dialog } from '@base-ui/react/dialog';
import { cn, GlassButton, LocaleToggle, ThemeToggle, useLocale } from '@yallabroker/ui';
import { LogOut, Menu, X } from '@yallabroker/ui/icons';
import { useState } from 'react';
import { Link } from 'react-router';
import { useSignOut } from '../session/session';
import { portalCopy, type GroupId, type PageId } from './copy';
import type { NavGroup } from './navigation';
import { AppLink, MenuBrand, PlanCard, type NavBadges } from './SideMenu';

const BAR_ITEMS = 4;

interface MobileMenuProps {
  groups: NavGroup[];
  activeGroup?: GroupId;
  activePage?: PageId;
  badges: NavBadges;
  showPlan: boolean;
  showApp: boolean;
}

/** The bar at the bottom of a phone: the four main sections, and a button that slides the whole menu in from the side. */
export function MobileMenu({ groups, activeGroup, activePage, badges, showPlan, showApp }: MobileMenuProps) {
  const { locale } = useLocale();
  const t = portalCopy[locale];
  const signOut = useSignOut();
  const [open, setOpen] = useState(false);
  const main = groups.filter((group) => !group.hidden).slice(0, BAR_ITEMS);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <nav className="s-bot" aria-label={t.navLabel}>
        {main.map(({ id, icon: Icon, pages }) => (
          <Link key={id} to={pages[0]?.path ?? '/portal'} aria-current={id === activeGroup ? 'page' : undefined}>
            <span className="relative">
              <Icon aria-hidden className="size-5" />
              {badges[id] ? <span aria-hidden className="absolute -end-1 -top-0.5 size-2 rounded-full bg-[#6F5DE6]" /> : null}
            </span>
            <span className="max-w-full truncate px-0.5">{t.groups[id].split(/ و(?=ال)| & /)[0]}</span>
          </Link>
        ))}
        <Dialog.Trigger aria-current={activeGroup && !main.some((group) => group.id === activeGroup) ? 'true' : undefined}>
          <Menu aria-hidden className="size-5" />
          {t.menu}
        </Dialog.Trigger>
      </nav>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-black/35 backdrop-blur-[3px] transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none" />
        <Dialog.Popup
          aria-label={t.navLabel}
          className="fixed inset-y-2 start-2 z-50 flex w-[17.5rem] max-w-[calc(100vw-3rem)] flex-col gap-0.5 overflow-y-auto rounded-[1.75rem] bg-canvas p-3 pt-4 text-ink shadow-2xl outline-none transition-transform duration-250 ease-out motion-reduce:transition-none ltr:data-ending-style:-translate-x-[110%] ltr:data-starting-style:-translate-x-[110%] rtl:data-ending-style:translate-x-[110%] rtl:data-starting-style:translate-x-[110%]"
        >
          <div className="flex items-start justify-between">
            <MenuBrand />
            <Dialog.Close render={<GlassButton variant="ghost" size="icon" aria-label={t.closeMenu} />}>
              <X aria-hidden className="size-5" />
            </Dialog.Close>
          </div>
          {groups.map(({ id, icon: Icon, pages }) => {
            const only = pages.length === 1 ? pages[0] : undefined;
            return (
              <div key={id}>
                {only ? (
                  <Link to={only.path} className="s-nav" aria-current={only.id === activePage ? 'page' : undefined} onClick={() => setOpen(false)}>
                    <Icon aria-hidden className="size-5 shrink-0" />
                    {t.groups[id]}
                    {badges[id] ? <b className="tabular-nums">{badges[id]}</b> : null}
                  </Link>
                ) : (
                  <>
                    <p className={cn('flex items-center gap-2.5 px-3 pt-2.5 pb-1 text-sm', id === activeGroup ? 'font-semibold text-ink' : 'text-ink-soft')}>
                      <Icon aria-hidden className="size-5 shrink-0" />
                      {t.groups[id]}
                      {badges[id] ? <span className="s-tag r ms-auto tabular-nums">{badges[id]}</span> : null}
                    </p>
                    <div className="ms-5 border-s border-hairline ps-2">
                      {pages.map((page) => (
                        <Link
                          key={page.id}
                          to={page.path}
                          className="s-nav min-h-9! text-sm!"
                          aria-current={page.id === activePage ? 'page' : undefined}
                          onClick={() => setOpen(false)}
                        >
                          {t.pages[page.id]}
                        </Link>
                      ))}
                    </div>
                  </>
                )}
              </div>
            );
          })}
          {showApp && <AppLink onClick={() => setOpen(false)} />}
          <div className="mt-3 flex items-center justify-between gap-2 border-t border-hairline px-1 pt-3">
            <ThemeToggle />
            <LocaleToggle />
          </div>
          {showPlan && <PlanCard />}
          <button type="button" className="s-nav text-danger!" onClick={() => void signOut()}>
            <LogOut aria-hidden className="size-5 shrink-0 rtl:rotate-180" />
            {t.signOut}
          </button>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
