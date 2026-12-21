import type { ReactNode } from 'react';
import { cn } from '../lib/cn';

const tones = {
  success: 'bg-mint-tint text-mint-ink',
  gold: 'bg-vip-gold-bg text-vip-gold-ink',
  lime: 'bg-lime-glow text-lime-ink',
  danger: 'bg-danger-bg text-danger',
  neutral: 'bg-ink/6 text-ink-soft',
} as const;

export interface StatusPillProps {
  tone?: keyof typeof tones;
  /** Leading dot, for live states. */
  dot?: boolean;
  className?: string;
  children: ReactNode;
}

export function StatusPill({ tone = 'neutral', dot = false, className, children }: StatusPillProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold whitespace-nowrap',
        tones[tone],
        className,
      )}
    >
      {dot && <span aria-hidden className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}
