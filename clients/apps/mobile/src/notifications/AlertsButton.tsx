import { useQuery } from '@tanstack/react-query';
import { notificationsCopy } from '@yallabroker/core/copy';
import Bell from 'lucide-react-native/icons/bell';
import { useState } from 'react';
import { useLocale } from '../session/locale';
import { useHasMenu } from '../session/session';
import { IconButton } from '../ui/Button';
import { AlertsSheet } from './AlertsSheet';
import { unreadCountQuery } from './queries';

/** The bell of a main screen, and the window that it opens. */
export function AlertsButton() {
  const { locale } = useLocale();
  const hasMenu = useHasMenu();
  const [open, setOpen] = useState(false);
  const unread = useQuery({ ...unreadCountQuery, enabled: hasMenu }).data?.unreadCount ?? 0;
  // The others have the notifications as a tab, or none yet.
  if (!hasMenu) return null;
  return (
    <>
      <IconButton icon={Bell} badge={unread} label={notificationsCopy[locale].bellLabel} onPress={() => setOpen(true)} />
      {open && <AlertsSheet onClose={() => setOpen(false)} />}
    </>
  );
}
