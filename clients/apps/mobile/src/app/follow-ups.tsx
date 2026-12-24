import { useQuery } from '@tanstack/react-query';
import { clientControlCopy } from '@yallabroker/core/copy';
import BellRing from 'lucide-react-native/icons/bell-ring';
import { FollowUpList } from '../control/FollowUps';
import { followUpsQuery } from '../control/queries';
import { useLocale, useTr } from '../session/locale';
import { Card } from '../ui/Card';
import { Empty } from '../ui/Empty';
import { QueryView, Screen } from '../ui/Screen';

/** What the signed-in employee planned, over all clients. */
export default function FollowUpsScreen() {
  const { locale } = useLocale();
  const tr = useTr();
  const t = clientControlCopy[locale];
  const items = useQuery(followUpsQuery());
  return (
    <Screen title={t.myFollowUps} onRefresh={items.refetch} refreshing={items.isRefetching}>
      <QueryView query={items}>
        {(found) =>
          found.length === 0 ? (
            <Empty icon={BellRing} title={t.followUpsEmpty} text={tr('Open a client and add a reminder there.', 'افتح أي عميل وضيف التذكير من عنده.')} />
          ) : (
            <Card><FollowUpList items={found} withClient /></Card>
          )
        }
      </QueryView>
    </Screen>
  );
}
