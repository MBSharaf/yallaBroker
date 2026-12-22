import { publicPagesCopy } from '@yallabroker/core/copy';
import { BrandLockup, buttonClass, LocaleToggle, ThemeToggle, useLocale } from '@yallabroker/ui';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { brand } from '../brand';
import { SiteFooter } from './SiteFooter';

interface PublicPageProps {
  title: string;
  lead: string;
  children: ReactNode;
}

/** Frame of the pages that anyone can read: about, contact and the policies. */
export function PublicPage({ title, lead, children }: PublicPageProps) {
  const { locale } = useLocale();
  return (
    <div className="mx-auto flex min-h-dvh max-w-[1280px] flex-col px-4 pt-4 pb-8 lg:px-8">
      <title>{`${title} · ${brand[locale].name}`}</title>
      <header className="yb-glass-card flex flex-wrap items-center justify-between gap-x-5 gap-y-3 rounded-full px-4 py-2.5 sm:px-5">
        <Link to="/" className="shrink-0">
          <BrandLockup {...brand[locale]} />
        </Link>
        <div className="flex items-center gap-2">
          <ThemeToggle className="max-sm:hidden" />
          <LocaleToggle />
          <Link to="/sign-in" className={buttonClass({ variant: 'ghost', size: 'sm' })}>
            {publicPagesCopy[locale].links.signIn}
          </Link>
        </div>
      </header>
      <main className="flex-1 pt-10 lg:pt-14">
        <h1 className="text-3xl font-extrabold tracking-tight text-balance sm:text-4xl">{title}</h1>
        <p className="mt-4 max-w-[62ch] text-base leading-relaxed text-ink-soft sm:text-lg">{lead}</p>
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
