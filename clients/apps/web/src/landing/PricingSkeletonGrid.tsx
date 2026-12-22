import { cn, GlassCard } from '@yallabroker/ui';
import type { PricingTab } from './useRegionalPricing';

export const AUDIENCE_GRID_CLASS: Record<PricingTab, string> = {
  developer: 'grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3',
  brokerage: 'grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4',
  addons: 'grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3',
};

const SKELETON_IDS: Record<PricingTab, readonly string[]> = {
  developer: ['dev-plan-1', 'dev-plan-2', 'dev-plan-3'],
  brokerage: ['brok-plan-1', 'brok-plan-2', 'brok-plan-3', 'brok-plan-4'],
  addons: ['addon-1', 'addon-2', 'addon-3'],
};

interface PricingSkeletonGridProps {
  audience: PricingTab;
  label: string;
}

export function PricingSkeletonGrid({ audience, label }: PricingSkeletonGridProps) {
  return (
    <div role="status" className={cn('mt-10', AUDIENCE_GRID_CLASS[audience])}>
      <span className="sr-only">{label}</span>
      {SKELETON_IDS[audience].map((id) => (
        <GlassCard key={id} className="flex min-h-[340px] flex-col gap-4">
          <div className="h-6 w-28 animate-pulse rounded-input bg-ink/10 motion-reduce:animate-none" />
          <div className="mt-2 h-10 w-40 animate-pulse rounded-input bg-ink/10 motion-reduce:animate-none" />
          <div className="h-4 w-24 animate-pulse rounded-input bg-ink/5 motion-reduce:animate-none" />
          <div className="mt-4 flex flex-col gap-3">
            <div className="h-4 w-full animate-pulse rounded-input bg-ink/5 motion-reduce:animate-none" />
            <div className="h-4 w-5/6 animate-pulse rounded-input bg-ink/5 motion-reduce:animate-none" />
            <div className="h-4 w-4/6 animate-pulse rounded-input bg-ink/5 motion-reduce:animate-none" />
          </div>
          <div className="mt-auto h-11 w-full animate-pulse rounded-btn bg-ink/10 motion-reduce:animate-none" />
        </GlassCard>
      ))}
    </div>
  );
}
