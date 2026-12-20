import { useLocale } from '@yallabroker/ui';
import { useState } from 'react';
import type { CompanyRole } from '@yallabroker/core';
import { landingCopy } from './copy';
import { Hero } from './Hero';
import { LandingNav } from './LandingNav';
import { Pricing } from './Pricing';

export function LandingPage() {
  const { locale } = useLocale();
  const t = landingCopy[locale];
  const [audience, setAudience] = useState<CompanyRole>('developer');

  return (
    <div className="mx-auto max-w-[1280px] px-4 pb-20 lg:px-8">
      <title>{t.pageTitle}</title>
      <LandingNav copy={t} onAudience={setAudience} />
      <main>
        <Hero copy={t} />
        <Pricing copy={t.pricing} audience={audience} onAudience={setAudience} />
      </main>
    </div>
  );
}
