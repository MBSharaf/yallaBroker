import { BrandMark, GlassCard } from '@yallabroker/ui';
import type { LandingCopy } from './copy';

/** Bar heights in percent, Sunday to Saturday. Decorative. */
const WEEK = [34, 58, 41, 66, 92, 46, 72];

const SHARDS = [
  'size-24 -top-10 -start-6 rotate-12',
  'size-32 -end-8 top-1/3 -rotate-12',
  'size-20 -bottom-8 end-16 rotate-45',
];

/** Floating glass picture of the developer dashboard. Read out as one image, not as live data. */
export function DashboardPreview({ copy }: { copy: LandingCopy['preview'] }) {
  return (
    <div role="img" aria-label={copy.label} className="relative mx-auto max-w-[560px] select-none">
      {SHARDS.map((shard) => (
        <span
          key={shard}
          className={`absolute rounded-card border border-white bg-linear-to-br from-emerald-accent/25 to-white/10 shadow-sm max-sm:hidden ${shard}`}
        />
      ))}
      <div className="lg:ltr:transform-[perspective(1400px)_rotateY(-7deg)_rotateX(3deg)] lg:rtl:transform-[perspective(1400px)_rotateY(7deg)_rotateX(3deg)]">
        <GlassCard className="relative pb-24">
          <div className="flex items-center gap-3">
            <BrandMark />
            <p className="font-bold">{copy.title}</p>
          </div>
          <div className="mt-5 grid grid-cols-3 gap-3">
            <div className="yb-glass-emerald rounded-panel p-3.5">
              <Figure value="14" label={copy.projects} />
            </div>
            <div className="rounded-panel border border-hairline bg-white p-3.5">
              <Figure value="348" label={copy.units} />
            </div>
            <div className="rounded-panel border border-hairline bg-white p-3.5">
              <Figure value="186" label={copy.cils} />
            </div>
          </div>
          <div className="mt-4 rounded-panel border border-hairline bg-white p-4">
            <p className="text-sm font-bold">{copy.chart}</p>
            <div className="mt-4 flex h-28 items-end gap-3">
              {WEEK.map((height, day) => (
                <span
                  key={day}
                  style={{ height: `${height}%` }}
                  className="flex-1 rounded-t-md bg-linear-to-t from-emerald-deep to-emerald-accent"
                />
              ))}
            </div>
          </div>
          <div className="yb-glass-card absolute start-4 bottom-5 w-64 rounded-panel bg-white/90 p-3.5 text-xs sm:-start-6">
            <p className="flex items-center gap-2 font-bold">
              <span className="size-2 rounded-full bg-emerald-accent" />
              {copy.agent}
            </p>
            <p className="mt-2.5 rounded-input bg-ink/5 px-3 py-2">{copy.question}</p>
            <p className="mt-1.5 rounded-input bg-mint-tint px-3 py-2 text-emerald-deep">
              {copy.answer}
            </p>
          </div>
        </GlassCard>
      </div>
    </div>
  );
}

function Figure({ value, label }: { value: string; label: string }) {
  return (
    <>
      <p className="text-2xl font-extrabold tabular-nums">{value}</p>
      <p className="mt-1 text-xs leading-snug">{label}</p>
    </>
  );
}
