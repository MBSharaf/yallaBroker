import { Button } from '@base-ui/react/button';
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn';

const variants = {
  primary: 's-main-pill',
  mint: 'bg-none bg-[#BEF9E3] text-[#002C14]',
  /** The one button of a card that waits for an answer. */
  warm: 's-warm',
  glass: '',
  danger: 's-danger',
  ghost: 's-quiet',
} as const;

const sizes = {
  md: '',
  sm: 's-sm',
  icon: 's-ico',
} as const;

interface ButtonLook {
  variant?: keyof typeof variants;
  /** `icon` buttons show no text, so give them an `aria-label`. */
  size?: keyof typeof sizes;
}

/** The pill look, also for links (`<a>`). */
export function buttonClass({ variant = 'primary', size = 'md' }: ButtonLook = {}) {
  return cn('s-pill shrink-0', variants[variant], sizes[size]);
}

export interface GlassButtonProps
  extends ButtonLook, Omit<ComponentProps<typeof Button>, 'className'> {
  className?: string;
}

export function GlassButton({ variant, size, className, ...props }: GlassButtonProps) {
  return <Button className={cn(buttonClass({ variant, size }), className)} {...props} />;
}
