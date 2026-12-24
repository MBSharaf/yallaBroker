import { formatAgo, formatDate } from '@yallabroker/core';
import { marketplaceCopy } from '@yallabroker/core/copy';
import { useLocale } from '@yallabroker/ui';
import { RefreshCw } from '@yallabroker/ui/icons';

/** When the developer last changed it, so a broker knows how fresh the price is. */
export function UpdatedNote({ at }: { at: string }) {
  const { locale } = useLocale();
  return (
    <p className="s-sub mt-1.5 flex items-center gap-1.5">
      <RefreshCw aria-hidden className="size-3.5 shrink-0" />
      <time dateTime={at} title={formatDate(at, locale)}>{`${marketplaceCopy[locale].updated}: ${formatAgo(at, locale)}`}</time>
    </p>
  );
}
