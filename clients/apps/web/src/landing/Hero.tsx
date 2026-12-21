import { buttonClass, Reveal } from '@yallabroker/ui';
import { ArrowRight, BadgeCheck } from 'lucide-react';
import { Link } from 'react-router';
import type { LandingCopy } from './copy';
import { DashboardPreview } from './DashboardPreview';

export function Hero({ copy }: { copy: LandingCopy }) {
  return (
    <section
      id="platform"
      className="grid scroll-mt-28 items-center gap-10 py-10 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:gap-12 lg:py-18"
    >
      <Reveal>
        <p className="spatial-pill-mint inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-bold shadow-xs">
          <BadgeCheck aria-hidden className="size-4" />
          {copy.badge}
        </p>
        <h1 className="mt-6 text-4xl leading-[1.12] font-extrabold tracking-tight text-ink text-balance sm:text-5xl">
          {copy.headline.start}
          <span className="mt-1 inline-block rounded-2xl bg-[#BEF9E3]/70 px-2.5 py-0.5 text-[#002C14] dark:bg-[#BEF9E3]/18 dark:text-[#BEF9E3]">
            {copy.headline.accent}
          </span>
        </h1>
        <p className="mt-5 max-w-[52ch] text-base leading-relaxed text-ink-soft sm:text-lg">
          {copy.lead}
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Link to="/apply?role=developer" className={buttonClass({ variant: 'primary' })}>
            {copy.joinDeveloper}
            <ArrowRight aria-hidden className="size-4 rtl:rotate-180" />
          </Link>
          <Link to="/apply?role=brokerage" className={buttonClass({ variant: 'glass' })}>
            {copy.joinBrokerage}
          </Link>
        </div>
      </Reveal>
      <Reveal>
        <DashboardPreview copy={copy.preview} />
      </Reveal>
    </section>
  );
}
