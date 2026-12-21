import type { CompanyRole } from '@yallabroker/core';
import {
  BrandLockup,
  buttonClass,
  cn,
  LocaleToggle,
  ThemeToggle,
  useLocale,
} from '@yallabroker/ui';
import { Link } from 'react-router';
import { brand } from '../brand';
import type { LandingCopy } from './copy';

interface LandingNavProps {
  copy: LandingCopy;
  onAudience: (audience: CompanyRole) => void;
}

export function LandingNav({ copy, onAudience }: LandingNavProps) {
  const { locale } = useLocale();
  const linkClass =
    'rounded-full px-3.5 py-2 text-sm font-semibold text-ink-soft transition-colors hover:bg-surface-muted hover:text-ink';

  return (
    <header className="yb-glass-card top-4 z-20 mt-4 flex flex-wrap items-center justify-between gap-x-5 gap-y-3 rounded-full px-4 py-2.5 sm:px-5 md:sticky">
      <Link to="/" className="shrink-0">
        <BrandLockup {...brand[locale]} />
      </Link>
      <nav aria-label={copy.navLabel} className="flex items-center gap-1 max-lg:hidden">
        <a href="#platform" className={linkClass}>
          {copy.nav.platform}
        </a>
        <a href="#pricing" className={linkClass} onClick={() => onAudience('developer')}>
          {copy.nav.developers}
        </a>
        <a href="#pricing" className={linkClass} onClick={() => onAudience('brokerage')}>
          {copy.nav.brokerages}
        </a>
        <a href="#pricing" className={linkClass}>
          {copy.nav.pricing}
        </a>
      </nav>
      <div className="flex items-center gap-2">
        <ThemeToggle className="max-sm:hidden" />
        <LocaleToggle />
        <Link to="/sign-in" className={buttonClass({ variant: 'ghost', size: 'sm' })}>
          {copy.signIn}
        </Link>
        <Link to="/apply" className={cn(buttonClass({ variant: 'primary', size: 'sm' }), 'max-md:hidden')}>
          {copy.apply}
        </Link>
      </div>
    </header>
  );
}
