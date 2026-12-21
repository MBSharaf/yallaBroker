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
  const soft = hero ? 'text-[#BEF9E3]/90' : 'text-ink-soft';
  return (
    <Card>
      <div className="flex items-center justify-between gap-3">
        <p className={cn('text-sm font-medium', soft)}>{label}</p>
        {Icon && (
          <span
            className={cn(
              'grid size-10 place-items-center rounded-2xl',
              hero ? 'bg-white/12 text-[#BEF9E3]' : 'bg-surface-muted text-ink',
            )}
          >
            <Icon aria-hidden className="size-4.5" strokeWidth={1.8} />
          </span>
        )}
      </div>
      <p className="mt-3 text-3xl font-extrabold tracking-tight tabular-nums sm:text-4xl">{value}</p>
      {note && <p className={cn('mt-2.5 text-xs font-medium', soft)}>{note}</p>}
    </Card>
  );
}
