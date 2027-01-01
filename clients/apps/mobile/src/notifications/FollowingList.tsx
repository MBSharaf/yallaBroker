import { useQuery } from '@tanstack/react-query';
import { followsApi, formatDate, withPending } from '@yallabroker/core';
import { notificationsCopy } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import { View } from 'react-native';
import { MARKET_KEY, usePendingFollows, useToggleFollow } from '../market/useMarket';
import { useLocale } from '../session/locale';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { QueryView } from '../ui/Screen';
import { colors } from '../ui/theme';
import { Txt } from '../ui/Txt';

/** The developers whose news reaches this broker. */
export function FollowingList() {
  const { locale } = useLocale();
  const t = notificationsCopy[locale];
  const following = useQuery({ queryKey: [...MARKET_KEY, 'follows'], queryFn: () => followsApi.list() });
  const follow = useToggleFollow();
  const presses = usePendingFollows();
  return (
    <QueryView query={following}>
      {(all) => {
        const ids = withPending(all.map((dev) => dev.developerId), presses);
        const developers = all.filter((dev) => ids.has(dev.developerId));
        if (developers.length === 0) return <Card><Txt color={colors.slate600}>{t.empty.following}</Txt></Card>;
        return developers.map((dev) => (
          <Card key={dev.developerId}>
            <Txt look="heading">{dev.developerName}</Txt>
            <Txt look="small" color={colors.slate600}>{formatDate(dev.followedAtUtc, locale)}</Txt>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button small variant="glass" label={t.actions.openLink} onPress={() => router.push(`/marketplace/developer/${dev.developerId}`)} />
              <Button small variant="danger" label={t.actions.unfollow} onPress={() => follow({ id: dev.developerId, on: false })} />
            </View>
          </Card>
        ));
      }}
    </QueryView>
  );
}
