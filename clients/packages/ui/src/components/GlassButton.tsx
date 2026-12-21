import { Button } from '@base-ui/react/button';
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn';

const variants = {
  primary:
    'bg-[#111318] text-white shadow-[0_8px_22px_-8px_rgba(17,19,24,0.38)] hover:bg-[#232732] dark:bg-[#BEF9E3] dark:text-[#002C14] dark:hover:bg-[#8FF9D1]',
  mint:
    'spatial-pill-mint shadow-[0_6px_18px_-8px_rgba(0,44,20,0.18)] hover:brightness-95',
  glass:
    'bg-surface text-ink border border-hairline shadow-[0_6px_20px_-8px_rgba(17,19,24,0.08)] hover:bg-surface/95',
  danger: 'bg-danger text-white hover:brightness-110',
  ghost:
    'border border-transparent text-ink-soft hover:bg-ink/6 hover:text-ink',
} as const;

const sizes = {
  md: 'h-11 px-5 text-sm',
  sm: 'h-9 px-4 text-xs sm:text-sm',
  icon: 'size-10 text-sm',
} as const;

interface ButtonLook {
  variant?: keyof typeof variants;
  /** `icon` buttons show no text, so give them an `aria-label`. */
  size?: keyof typeof sizes;
}

/** Pill-shaped Spatial button styling reusable on native links (`<a>`). */
export function buttonClass({ variant = 'primary', size = 'md' }: ButtonLook = {}) {
  return cn(
    'inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-btn font-semibold whitespace-nowrap transition-all duration-200 active:scale-[0.97] data-disabled:cursor-not-allowed data-disabled:opacity-50 motion-reduce:transition-none',
    variants[variant],
    sizes[size],
  );
}

export interface GlassButtonProps
  extends ButtonLook, Omit<ComponentProps<typeof Button>, 'className'> {
  className?: string;
}

export function GlassButton({ variant, size, className, ...props }: GlassButtonProps) {
  return <Button className={cn(buttonClass({ variant, size }), className)} {...props} />;
}
