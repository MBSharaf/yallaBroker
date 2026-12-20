import { buttonClass, Reveal } from '@yallabroker/ui';
import { ArrowRight, BadgeCheck } from 'lucide-react';
import { Link } from 'react-router';
import type { LandingCopy } from './copy';
import { DashboardPreview } from './DashboardPreview';

export function Hero({ copy }: { copy: LandingCopy }) {
  return (
    <section
      id="platform"
      className="grid scroll-mt-28 items-center gap-14 py-14 lg:grid-cols-2 lg:gap-10 lg:py-24"
    >
      <Reveal>
        <p className="inline-flex items-center gap-2 rounded-full border border-emerald-deep/15 bg-mint-tint/60 px-4 py-2 text-sm font-semibold text-emerald-deep">
          <BadgeCheck aria-hidden className="size-4" />
          {copy.badge}
        </p>
        <h1 className="mt-6 text-4xl leading-tight font-extrabold text-balance sm:text-5xl sm:leading-tight">
          {copy.headline.start}
          <span className="text-emerald-deep">{copy.headline.accent}</span>
        </h1>
        <p className="mt-5 max-w-[52ch] text-lg leading-relaxed text-ink-soft">{copy.lead}</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link to="/apply?role=developer" className={buttonClass()}>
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
