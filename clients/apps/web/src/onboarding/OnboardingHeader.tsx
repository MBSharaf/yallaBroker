import { BrandLockup, LocaleToggle, Stepper, useLocale } from '@yallabroker/ui';
import { Link } from 'react-router';
import { brand } from '../brand';
import type { OnboardingCopy } from '@yallabroker/core/copy';

export function OnboardingHeader({ copy, step }: { copy: OnboardingCopy; step: number }) {
  const { locale } = useLocale();
  return (
    <header className="yb-glass-card flex flex-wrap items-center justify-between gap-x-6 gap-y-4 px-5 py-4">
      <Link to="/">
        <BrandLockup {...brand[locale]} />
      </Link>
      <div className="max-xl:order-last max-xl:flex max-xl:w-full max-xl:justify-center">
        <Stepper label={copy.stepsLabel} steps={copy.steps} current={step} />
      </div>
      <div className="flex items-center gap-4">
        <p className="text-sm text-ink-soft max-md:hidden">
          {copy.haveAccount}{' '}
          <Link to="/sign-in" className="font-semibold text-emerald-deep hover:underline">
            {copy.signIn}
          </Link>
        </p>
        <LocaleToggle />
      </div>
    </header>
  );
}
