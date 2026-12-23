import { useQuery } from '@tanstack/react-query';
import { platformAdminApi } from '@yallabroker/core';
import { GlassButton, Notice, useLocale } from '@yallabroker/ui';
import { X } from '@yallabroker/ui/icons';
import { useState } from 'react';
import { ACTIVE_ANNOUNCEMENTS_KEY } from '../admin/platformAdminQueries';

const STORE = 'yb-closed-announcements';
const TONES: Record<number, 'success' | 'gold' | 'danger'> = { 1: 'success', 2: 'gold', 3: 'danger' };
const FIVE_MINUTES = 5 * 60_000;

function readClosed(): string[] {
  try {
    return JSON.parse(localStorage.getItem(STORE) ?? '[]') as string[];
  } catch {
    // Storage can be blocked. The announcement then shows again on the next visit.
    return [];
  }
}

/** What the platform team announces, on top of every company page until the reader closes it. */
export function AnnouncementBar() {
  const { locale } = useLocale();
  const [closed, setClosed] = useState(readClosed);
  const announcements = useQuery({ queryKey: ACTIVE_ANNOUNCEMENTS_KEY, queryFn: platformAdminApi.activeAnnouncements, staleTime: FIVE_MINUTES }).data ?? [];
  const shown = announcements.filter(({ id }) => !closed.includes(id));
  if (shown.length === 0) return null;

  const close = (id: string) => {
    const next = [...closed, id].slice(-50);
    setClosed(next);
    try {
      localStorage.setItem(STORE, JSON.stringify(next));
    } catch {
      // See readClosed.
    }
  };
  return (
    <div className="s-stack">
      {shown.map((item) => {
        const title = locale === 'ar' ? item.titleAr : item.titleEn;
        return (
          <Notice
            key={item.id}
            tone={TONES[item.severity] ?? 'success'}
            action={
              <GlassButton size="sm" variant="ghost" aria-label={`${locale === 'ar' ? 'إخفاء' : 'Hide'}: ${title}`} onClick={() => close(item.id)}>
                <X aria-hidden className="size-4" />
              </GlassButton>
            }
          >
            <strong className="block font-semibold">{title}</strong>
            <span className="font-normal wrap-anywhere">{locale === 'ar' ? item.bodyAr : item.bodyEn}</span>
          </Notice>
        );
      })}
    </div>
  );
}
