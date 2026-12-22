import { useRef, type ComponentProps } from 'react';
import { cn } from '../lib/cn';
import { useHoverLift } from '../motion/useHoverLift';

export interface CardProps extends Omit<ComponentProps<'div'>, 'ref'> {
  /** Lifts and glows on mouse hover. Use only on cards that lead somewhere. */
  interactive?: boolean;
}

function CardSurface({ interactive = false, className, ...props }: CardProps) {
  const ref = useRef<HTMLDivElement>(null);
  useHoverLift(ref, interactive);
  return (
    <div ref={ref} className={cn('yb-card-pad min-w-0', interactive && 'yb-interactive', className)} {...props} />
  );
}

export function GlassCard({ className, ...props }: CardProps) {
  return <CardSurface className={cn('yb-glass-card', className)} {...props} />;
}

/** Light grey panel with tinted corners, for the main figure of a screen. */
export function PanelCard({ className, ...props }: CardProps) {
  return <CardSurface className={cn('s-deep rounded-card', className)} {...props} />;
}

/** Dark panel. The public pages use it; the portal uses `PanelCard`. */
export function EmeraldHeroCard({ className, ...props }: CardProps) {
  return <CardSurface className={cn('yb-glass-emerald', className)} {...props} />;
}
