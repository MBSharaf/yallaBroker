import { CircleCheck, Info, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '../lib/cn';

const tones = {
  success: { look: 'bg-mint-tint text-mint-ink border border-mint-ink/10', icon: CircleCheck },
  gold: { look: 'bg-vip-gold-bg text-vip-gold-ink border border-vip-gold-ink/10', icon: Info },
  danger: { look: 'bg-danger-bg text-danger border border-danger/15', icon: TriangleAlert },
} as const;

export interface NoticeProps {
  tone: keyof typeof tones;
  children: ReactNode;
  action?: ReactNode;
}

/** Inline message. A danger notice interrupts screen readers, the others wait their turn. */
export function Notice({ tone, children, action }: NoticeProps) {
  const { look, icon: Icon } = tones[tone];
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cn('flex flex-wrap items-center gap-3 rounded-panel p-4 text-sm', look)}
    >
      <Icon aria-hidden className="size-5 shrink-0" />
      <div className="min-w-0 flex-1 font-semibold">{children}</div>
      {action}
    </div>
  );
}
