import { useQuery } from '@tanstack/react-query';
import { errorMessage } from '@yallabroker/core';
import { notificationsCopy } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import { useLocale, useTr } from '../session/locale';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Notice } from '../ui/Pill';
import { Sheet } from '../ui/Sheet';
import { Skeleton } from '../ui/Skeleton';
import { colors } from '../ui/theme';
import { Txt } from '../ui/Txt';
import { NotificationCard } from './NotificationCard';
import { inboxQuery } from './queries';
import { useAudienceCopy } from './useAudienceCopy';
import { useNotificationActions } from './useNotificationActions';

const SHOWN = 6;

/** The latest notifications, in a window over the screen. It closes before a page opens, because it covers every page. */
export function AlertsSheet({ onClose }: { onClose: () => void }) {
  const { locale } = useLocale();
  const tr = useTr();
  const t = notificationsCopy[locale];
  const { empty } = useAudienceCopy();
  const inbox = useQuery(inboxQuery(false));
  const { open, markAllRead } = useNotificationActions();
  const page = inbox.data;
  return (
    <Sheet title={t.title} onClose={onClose}>
      {page && page.unreadCount > 0 && <Button small variant="glass" label={t.actions.markAllRead} onPress={markAllRead} />}
      {!page && inbox.isPending && <Skeleton shape="list" />}
      {!page && inbox.isError && (
        <>
          <Notice tone="danger">{errorMessage(inbox.error, locale)}</Notice>
          <Button variant="glass" label={tr('Try again', 'حاول تاني')} onPress={() => void inbox.refetch()} />
        </>
      )}
      {page?.items.length === 0 && <Card><Txt color={colors.slate600}>{empty}</Txt></Card>}
      {page?.items.slice(0, SHOWN).map((item) => (
        <NotificationCard
          key={item.id}
          item={item}
          onPress={() => {
            onClose();
            open(item);
          }}
        />
      ))}
      <Button
        label={t.actions.viewAll}
        onPress={() => {
          onClose();
          router.push('/notifications');
        }}
      />
    </Sheet>
  );
}
