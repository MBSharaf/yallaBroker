import { resolveUrl } from '@yallabroker/core';
import { cn } from '@yallabroker/ui';
import { Building2 } from '@yallabroker/ui/icons';

interface PropertyPhotoProps {
  /** The picture the company uploaded. Without one, a neutral placeholder shows instead of somebody else's building. */
  src: string | null | undefined;
  alt: string;
  loading?: 'eager' | 'lazy';
  className?: string;
}

export function PropertyPhoto({ src, alt, loading = 'lazy', className }: PropertyPhotoProps) {
  if (src) {
    return (
      <img
        src={resolveUrl(src)}
        alt={alt}
        referrerPolicy="no-referrer"
        loading={loading}
        fetchPriority={loading === 'eager' ? 'high' : 'auto'}
        className={cn('object-cover', className)}
      />
    );
  }

  return (
    <span
      {...(alt ? { role: 'img', 'aria-label': alt } : { 'aria-hidden': true })}
      className={cn('grid place-items-center bg-linear-to-br from-mint-tint via-surface-muted to-surface text-ink-muted', className)}
    >
      <Building2 aria-hidden className="size-2/5 max-h-12 max-w-12" />
    </span>
  );
}
