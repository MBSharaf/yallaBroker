import { clsx } from 'clsx';
import { useRef, type ComponentProps } from 'react';
import { useHoverLift } from '../motion/useHoverLift';

export interface CardProps extends Omit<ComponentProps<'div'>, 'ref'> {
  /** Lifts and glows on mouse hover. Use only on cards that lead somewhere. */
  interactive?: boolean;
}

function CardSurface({ interactive = false, className, ...props }: CardProps) {
  const ref = useRef<HTMLDivElement>(null);
  useHoverLift(ref, interactive);
  return (
    <div ref={ref} className={clsx('yb-card-pad min-w-0', interactive && 'yb-interactive', className)} {...props} />
  );
}

export function GlassCard({ className, ...props }: CardProps) {
  return <CardSurface className={clsx('yb-glass-card', className)} {...props} />;
}

/** Glossy Deep Emerald surface. At most one per card row, for the headline figure. */
export function EmeraldHeroCard({ className, ...props }: CardProps) {
  return <CardSurface className={clsx('yb-glass-emerald', className)} {...props} />;
}
