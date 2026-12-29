import { Popover } from '@base-ui/react/popover';
import { useQuery } from '@tanstack/react-query';
import { notificationsApi, readInstantly } from '@yallabroker/core';
import { notificationsCopy } from '@yallabroker/core/copy';
import { useLocale } from '@yallabroker/ui';
import { Bell, CheckCheck } from '@yallabroker/ui/icons';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { QueryView } from '../session/QueryView';
import { useAction } from '../session/useAction';
import { NotificationRow } from './NotificationRow';
import { NOTIFICATIONS_KEY, notificationsListQuery, unreadCountQuery } from './queries';

const SHOWN = 6;

/** The bell of the top bar: the latest notices in a window that drops from it. */
export function NotificationBell({ label }: { label: string }) {
  const { locale } = useLocale();
  const t = notificationsCopy[locale];
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const unread = useQuery(unreadCountQuery).data?.unreadCount ?? 0;
  const inbox = useQuery({ ...notificationsListQuery({}), enabled: open });
  const count = unread > 99 ? '99+' : unread;
  const after = { key: NOTIFICATIONS_KEY, change: readInstantly };
  const markRead = useAction((id: string) => notificationsApi.markRead(id), {
    instant: after,
    toastError: true,
    refresh: [NOTIFICATIONS_KEY],
  });
  const markAllRead = useAction(() => notificationsApi.markAllRead(), {
    instant: { key: NOTIFICATIONS_KEY, change: (data) => readInstantly(data) },
    toastError: true,
    refresh: [NOTIFICATIONS_KEY],
  });

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        className={`s-pill s-ico ${unread > 0 ? 'yb-ic-ringing' : ''}`}
        aria-label={unread > 0 ? `${label}: ${count}` : label}
      >
        <Bell aria-hidden className="size-5" />
        {unread > 0 && <span key={unread} aria-hidden className="s-dot-new">{count}</span>}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner sideOffset={8} align="end" collisionPadding={8} className="z-50">
          <Popover.Popup className="yb-glass-card flex w-[min(24rem,calc(100vw-1rem))] origin-(--transform-origin) flex-col bg-surface/95 p-2 text-ink outline-none transition-[opacity,scale,translate] duration-300 ease-(--yb-out) data-ending-style:-translate-y-2 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:-translate-y-3 data-starting-style:scale-90 data-starting-style:opacity-0 motion-reduce:transition-none">
            <div className="flex items-center justify-between gap-3 border-b border-hairline px-2 pb-2">
              <Popover.Title className="text-base font-semibold">{t.title}</Popover.Title>
              {unread > 0 && (
                <button type="button" className="flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-emerald-deep" onClick={() => markAllRead.run(undefined)}>
                  <CheckCheck aria-hidden className="size-4" />
                  {t.actions.markAllRead}
                </button>
              )}
            </div>
            <div className="max-h-[min(26rem,60dvh)] overflow-y-auto overscroll-contain py-1">
              <QueryView query={inbox}>
                {(page) =>
                  page.items.length === 0 ? (
                    <p className="px-3 py-8 text-center text-sm text-ink-soft">{t.empty.all}</p>
                  ) : (
                    <ul>
                      {page.items.slice(0, SHOWN).map((item) => (
                        <NotificationRow
                          key={item.id}
                          item={item}
                          onRead={() => markRead.run(item.id)}
                          onOpen={() => {
                            if (!item.isRead) markRead.run(item.id);
                            setOpen(false);
                            void navigate(item.deepLink || '/notifications');
                          }}
                        />
                      ))}
                    </ul>
                  )
                }
              </QueryView>
            </div>
            <Link to="/notifications" onClick={() => setOpen(false)} className="rounded-xl border-t border-hairline px-3 py-2.5 text-center text-sm font-semibold hover:bg-surface-muted">
              {t.actions.viewAll}
            </Link>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
