import { Menu as Dropdown } from '@base-ui/react/menu';
import { useQuery } from '@tanstack/react-query';
import { catalog, CompanyType, homeAreaOf, initialsOf } from '@yallabroker/core';
import { useLocale, useTheme, useToast } from '@yallabroker/ui';
import { Bell, Headset, LogOut, Moon, Search, ShieldCheck, Sun } from '@yallabroker/ui/icons';
import type { FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { unreadCountQuery } from '../notifications/queries';
import { useSignOut, useUser } from '../session/session';
import { portalCopy } from './copy';

function useSearch() {
  const { locale } = useLocale();
  const t = portalCopy[locale].search;
  const user = useUser();
  const navigate = useNavigate();
  const notify = useToast();
  const admin = homeAreaOf(user) === 'admin';
  const developer = !admin && user.companyType === CompanyType.Developer;

  const run = async (text: string) => {
    if (admin) return navigate(`/admin/companies?q=${encodeURIComponent(text)}`);
    if (!developer) return navigate(`/portal/marketplace?q=${encodeURIComponent(text)}`);
    const { items } = await catalog.units({ search: text, pageSize: 5 });
    const unit = items.find((item) => item.code.toLowerCase() === text.toLowerCase()) ?? items[0];
    if (!unit) return void notify(t.noUnit, 'danger');
    return navigate(`/portal/projects/${unit.projectId}?unit=${unit.id}`);
  };
  return { label: t.label, placeholder: admin ? t.admin : developer ? t.developer : t.brokerage, run };
}

function ProfileMenu() {
  const { locale } = useLocale();
  const t = portalCopy[locale];
  const user = useUser();
  const navigate = useNavigate();
  const signOut = useSignOut();
  const item = 'flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-sm outline-none data-highlighted:bg-surface-muted';
  const role = user.platformRole ?? (user.isCompanyOwner ? t.roles.owner : t.roles.employee);
  return (
    <Dropdown.Root>
      <Dropdown.Trigger className="flex min-w-0 cursor-pointer items-center gap-2.5 rounded-2xl text-start">
        <span aria-hidden className="s-av">{initialsOf(user.fullName)}</span>
        {/* On a phone only the letters show, and a screen reader still hears the name. */}
        <span className="sr-only min-w-0 text-sm leading-snug font-medium min-[901px]:not-sr-only">
          <span className="sr-only">{t.account}: </span>
          <span className="block max-w-36 truncate">{user.fullName}</span>
          <span className="block max-w-36 truncate text-xs font-normal text-ink-soft">
            {role}
          </span>
        </span>
      </Dropdown.Trigger>
      <Dropdown.Portal>
        <Dropdown.Positioner sideOffset={8} align="end" className="z-50">
          <Dropdown.Popup className="yb-glass-card min-w-52 p-2 text-ink outline-none">
            <div className="border-b border-hairline px-3 pt-1 pb-2 text-sm">
              <p className="font-medium">{user.fullName}</p>
              <p className="truncate text-xs text-ink-soft" dir="ltr">{user.email}</p>
            </div>
            <Dropdown.Item className={item} onClick={() => void navigate('/account/security')}>
              <ShieldCheck aria-hidden className="size-4.5 text-ink-soft" />
              {t.pages.security}
            </Dropdown.Item>
            <Dropdown.Item className={`${item} text-danger`} onClick={() => void signOut()}>
              <LogOut aria-hidden className="size-4.5 rtl:rotate-180" />
              {t.signOut}
            </Dropdown.Item>
          </Dropdown.Popup>
        </Dropdown.Positioner>
      </Dropdown.Portal>
    </Dropdown.Root>
  );
}

export function TopBar({ title, supportPath }: { title: string; supportPath: string }) {
  const { locale, setLocale } = useLocale();
  const t = portalCopy[locale];
  const { theme, toggleTheme } = useTheme();
  const search = useSearch();
  const unread = useQuery(unreadCountQuery).data?.unreadCount ?? 0;
  const next = locale === 'ar' ? 'en' : 'ar';

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = String(new FormData(event.currentTarget).get('q') ?? '').trim();
    if (text) void search.run(text);
  };

  return (
    <header className="s-top">
      <h1>{title}</h1>
      <form role="search" aria-label={t.search.label} onSubmit={submit} className="relative hidden w-56 min-[1100px]:block">
        <Search aria-hidden className="pointer-events-none absolute start-3.5 top-1/2 size-4.5 -translate-y-1/2 text-ink-soft" />
        <input
          type="search"
          name="q"
          aria-label={search.label}
          placeholder={search.placeholder}
          className="h-10.5 w-full rounded-full bg-surface ps-10 pe-4 text-sm shadow-[inset_0_0_0_1px_var(--s-rim)] placeholder:text-ink-soft"
        />
      </form>
      <Link
        to="/notifications"
        className="s-pill s-ico"
        aria-label={unread > 0 ? `${t.pages.notifications}: ${unread > 99 ? '99+' : unread}` : t.pages.notifications}
      >
        <Bell aria-hidden className="size-5" />
        {unread > 0 && <span aria-hidden className="s-dot-new">{unread > 99 ? '99+' : unread}</span>}
      </Link>
      <button type="button" className="s-pill s-ico max-[900px]:hidden" aria-label={theme === 'dark' ? t.light : t.dark} onClick={toggleTheme}>
        {theme === 'dark' ? <Sun aria-hidden className="size-5" /> : <Moon aria-hidden className="size-5" />}
      </button>
      <button type="button" lang={next} className="s-pill s-ico font-semibold max-[900px]:hidden" aria-label={next === 'ar' ? 'العربية' : 'EN, English'} onClick={() => setLocale(next)}>
        {next === 'ar' ? 'ع' : 'EN'}
      </button>
      <Link to={supportPath} className="s-pill s-ico max-[900px]:hidden" aria-label={t.groups.support}>
        <Headset aria-hidden className="size-5" />
      </Link>
      <ProfileMenu />
    </header>
  );
}
