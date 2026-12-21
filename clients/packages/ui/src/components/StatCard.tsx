import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '../lib/cn';
import { EmeraldHeroCard, GlassCard } from './GlassCard';

export interface StatCardProps {
  label: string;
  value: ReactNode;
  note?: ReactNode;
  icon?: LucideIcon;
  /** The single emerald card of a row. */
  hero?: boolean;
}

export function StatCard({ label, value, note, icon: Icon, hero = false }: StatCardProps) {
  const Card = hero ? EmeraldHeroCard : GlassCard;
  const soft = hero ? 'text-mint-tint' : 'text-ink-soft';
  return (
    <Card>
      <div className="flex items-center justify-between gap-3">
        <p className={cn('text-[15px]', soft)}>{label}</p>
        {Icon && (
          <span
            className={cn(
              'grid size-10 place-items-center rounded-input',
              hero ? 'bg-white/15' : 'bg-mint-tint/70 text-emerald-deep',
            )}
          >
            <Icon aria-hidden className="size-5" strokeWidth={1.75} />
          </span>
        )}
      </div>
      <p className="mt-3 text-4xl font-extrabold tabular-nums">{value}</p>
      {note && <p className={cn('mt-3 text-sm', soft)}>{note}</p>}
    </Card>
  );
}
