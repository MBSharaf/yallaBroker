import { useQuery } from '@tanstack/react-query';
import { formatCurrency, marketplace } from '@yallabroker/core';
import { marketplaceCopy, notificationsCopy } from '@yallabroker/core/copy';
import { router, useLocalSearchParams } from 'expo-router';
import { useFollowedIds, useToggleFollow } from '../../../market/useMarket';
import { useLocale } from '../../../session/locale';
import { Button } from '../../../ui/Button';
import { Card } from '../../../ui/Card';
import { QueryView, Screen } from '../../../ui/Screen';
import { colors } from '../../../ui/theme';
import { Txt } from '../../../ui/Txt';

export default function MarketplaceDeveloperProfileScreen() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const { locale } = useLocale();
  const t = marketplaceCopy[locale];
  const nt = notificationsCopy[locale];
  const profile = useQuery({ queryKey: ['marketplace', 'developer', id], queryFn: () => marketplace.developer(id) });
  const isFollowing = useFollowedIds().has(id);
  const follow = useToggleFollow();

  return (
    <Screen
      title={profile.data?.name ?? t.tabs.developers}
      onRefresh={() => profile.refetch()}
      refreshing={profile.isRefetching}
    >
      <QueryView query={profile} shape="page">
        {(dev) => (
          <>
            <Card>
              {dev.about && <Txt color={colors.slate600}>{dev.about}</Txt>}
              {dev.website && <Txt look="small" code color={colors.emeraldDeep}>{dev.website}</Txt>}
              {dev.phone && <Txt look="small" code color={colors.slate600}>{dev.phone}</Txt>}
              <Button
                small
                variant={isFollowing ? 'primary' : 'glass'}
                label={isFollowing ? nt.actions.following : nt.actions.follow}
                onPress={() => follow({ id, on: !isFollowing })}
              />
            </Card>
            <Txt look="heading">{t.tabs.projects}</Txt>
            {dev.projects.length === 0 ? (
              <Card><Txt color={colors.slate600}>{t.empty.projects}</Txt></Card>
            ) : (
              dev.projects.map((project) => (
                <Card key={project.id}>
                  <Txt look="heading">{project.name}</Txt>
                  <Txt look="small" color={colors.slate600}>{project.district} · {project.city}</Txt>
                  {project.fromPrice !== null && (
                    <Txt bold color={colors.emeraldDeep}>
                      {t.fromPrice} {formatCurrency(project.fromPrice, project.currencyCode, locale)}
                    </Txt>
                  )}
                  <Button small label={t.actions.viewProject} onPress={() => router.push(`/marketplace/project/${project.id}`)} />
                </Card>
              ))
            )}
          </>
        )}
      </QueryView>
    </Screen>
  );
}
