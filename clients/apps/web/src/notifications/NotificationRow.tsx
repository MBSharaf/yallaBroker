import { formatAgo, type NotificationItem } from '@yallabroker/core';
import { notificationsCopy } from '@yallabroker/core/copy';
import { cn, useLocale } from '@yallabroker/ui';

interface NotificationRowProps {
  item: NotificationItem;
  onOpen: () => void;
  onRead: () => void;
}

export function NotificationRow({ item, onOpen, onRead }: NotificationRowProps) {
  const { locale } = useLocale();
  const t = notificationsCopy[locale];
  return (
    <li className={cn('flex items-start gap-2 rounded-xl px-2 py-2 hover:bg-surface-muted', !item.isRead && 'bg-emerald-deep/[0.06]')}>
      <span aria-hidden className={cn('mt-1.5 size-2 shrink-0 rounded-full', item.isRead ? 'bg-transparent' : 'bg-emerald-accent')} />
      <button type="button" onClick={onOpen} className="min-w-0 flex-1 cursor-pointer text-start">
        <span className="block text-sm font-semibold wrap-anywhere">{locale === 'ar' ? item.titleAr : item.titleEn}</span>
        <span className="line-clamp-2 text-xs text-ink-soft wrap-anywhere">{locale === 'ar' ? item.bodyAr : item.bodyEn}</span>
        <span className="mt-0.5 block text-xs text-ink-soft">{formatAgo(item.createdAtUtc, locale)}</span>
      </button>
      {!item.isRead && (
        <button type="button" onClick={onRead} className="shrink-0 cursor-pointer rounded-full px-2 py-1 text-xs font-semibold text-emerald-deep hover:bg-surface">
          {t.actions.markRead}
        </button>
      )}
    </li>
  );
}
