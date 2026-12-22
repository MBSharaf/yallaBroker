import { BrandLockup, GlassCard, LocaleToggle, useLocale } from '@yallabroker/ui';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { brand } from '../brand';
import { SiteFooter } from '../company/SiteFooter';

interface AuthCardProps {
  title: string;
  text?: string;
  footer?: ReactNode;
  children: ReactNode;
}

/** Frame of the signed-out account pages, in the style of the onboarding card. */
export function AuthCard({ title, text, footer, children }: AuthCardProps) {
  const { locale } = useLocale();
  return (
    <div className="mx-auto flex min-h-dvh max-w-[1280px] flex-col gap-8 p-4 lg:p-8">
      <title>{`${title} · ${brand[locale].name}`}</title>
      <header className="yb-glass-card flex items-center justify-between gap-4 px-5 py-4">
        <Link to="/">
          <BrandLockup {...brand[locale]} />
        </Link>
        <LocaleToggle />
      </header>
      <main className="grid flex-1 place-items-center">
        <GlassCard className="w-full max-w-md sm:p-8">
          <h1 className="text-2xl font-extrabold">{title}</h1>
          {text && <p className="mt-2 text-ink-soft">{text}</p>}
          <div className="mt-6">{children}</div>
          {footer && (
            <div className="mt-6 border-t border-ink/10 pt-5 text-sm text-ink-soft">{footer}</div>
          )}
        </GlassCard>
      </main>
      <SiteFooter />
    </div>
  );
}

export const linkClass = 'font-semibold text-emerald-deep hover:underline';
