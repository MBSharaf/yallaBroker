import { BrandLockup, buttonClass, LocaleToggle, useLocale } from '@yallabroker/ui';
import { clsx } from 'clsx';
import { Link } from 'react-router';
import type { CompanyRole } from '@yallabroker/core';
import { brand } from '../brand';
import type { LandingCopy } from './copy';

interface LandingNavProps {
  copy: LandingCopy;
  onAudience: (audience: CompanyRole) => void;
}

export function LandingNav({ copy, onAudience }: LandingNavProps) {
  const { locale } = useLocale();
  const linkClass = 'rounded-input px-3 py-2 text-ink-soft transition-colors hover:text-emerald-deep';

  return (
    <header className="yb-glass-card top-4 z-20 mt-4 md:sticky flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-3">
      <Link to="/">
        <BrandLockup {...brand[locale]} />
      </Link>
      <nav aria-label={copy.navLabel} className="flex text-[15px] font-semibold max-lg:hidden">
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
        <LocaleToggle />
        <Link to="/sign-in" className={buttonClass({ variant: 'ghost' })}>
          {copy.signIn}
        </Link>
        <Link to="/apply" className={clsx(buttonClass(), 'max-md:hidden')}>
          {copy.apply}
        </Link>
      </div>
    </header>
  );
}
