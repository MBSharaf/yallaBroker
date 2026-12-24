import { useQuery, useQueryClient } from '@tanstack/react-query';
import { followsApi, formatDay, formatMoney, marketplace } from '@yallabroker/core';
import { catalogCopy, marketCopy, marketplaceCopy, notificationsCopy } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import Building2 from 'lucide-react-native/icons/building-2';
import Megaphone from 'lucide-react-native/icons/megaphone';
import Percent from 'lucide-react-native/icons/percent';
import { useState } from 'react';
import { View } from 'react-native';
import { useLocale } from '../session/locale';
import { Avatar } from '../ui/Avatar';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Empty } from '../ui/Empty';
import { Grid } from '../ui/Grid';
import { Pill } from '../ui/Pill';
import { QueryView } from '../ui/Screen';
import { colors } from '../ui/theme';
import { Txt } from '../ui/Txt';
import { ProjectCard } from './ProjectCard';
import { MARKET_KEY, useSavedIds } from './useMarket';

const STEP = 20;
const MOST = 100;

export function ProjectsSection({ search }: { search: string }) {
  const { locale } = useLocale();
  const savedIds = useSavedIds();
  const [shown, setShown] = useState(STEP);
  const projects = useQuery({
    queryKey: [...MARKET_KEY, 'projects', search, shown],
    queryFn: () => marketplace.projects({ search: search || undefined, pageSize: shown }),
    placeholderData: (old) => old,
  });
  return (
    <QueryView query={projects}>
      {({ items, totalCount }) =>
        items.length === 0 ? (
          <Empty icon={Building2} title={marketplaceCopy[locale].empty.projects} />
        ) : (
          <>
            <Grid>{items.map((project) => <ProjectCard key={project.id} project={project} isSaved={savedIds.has(project.id)} />)}</Grid>
            {items.length < totalCount && shown < MOST && <Button variant="glass" label={marketCopy[locale].more} busy={projects.isPlaceholderData} onPress={() => setShown(shown + STEP)} />}
          </>
        )
      }
    </QueryView>
  );
}

export function OffersSection() {
  const { locale } = useLocale();
  const t = marketCopy[locale];
  const offers = useQuery({ queryKey: [...MARKET_KEY, 'offers'], queryFn: () => marketplace.offers({ pageSize: 50 }) });
  return (
    <QueryView query={offers}>
      {({ items }) =>
        items.length === 0 ? (
          <Empty icon={Percent} title={marketplaceCopy[locale].empty.offers} />
        ) : (
          <Grid>
            {items.map((offer) => (
              <Card key={offer.id}>
                <Txt look="heading">{offer.title}</Txt>
                <Txt look="small" color={colors.slate600}>{[offer.projectName, offer.developerName].filter(Boolean).join(' · ')}</Txt>
                {offer.offerPrice !== null && <Txt bold>{formatMoney(offer.offerPrice, locale)}</Txt>}
                {offer.endsAtUtc && <Pill tone="lime" label={t.ends(formatDay(offer.endsAtUtc, locale))} />}
                <Button small variant="glass" label={marketplaceCopy[locale].actions.viewProject} accessibilityLabel={`${marketplaceCopy[locale].actions.viewProject}: ${offer.title}`} onPress={() => router.push(`/marketplace/project/${offer.projectId}`)} />
              </Card>
            ))}
          </Grid>
        )
      }
    </QueryView>
  );
}

export function DevelopersSection({ search }: { search: string }) {
  const { locale } = useLocale();
  const t = marketplaceCopy[locale];
  const nt = notificationsCopy[locale];
  const queryClient = useQueryClient();
  const developers = useQuery({ queryKey: [...MARKET_KEY, 'developers', search], queryFn: () => marketplace.developers({ search: search || undefined, pageSize: 50 }) });
  const followed = new Set(useQuery({ queryKey: [...MARKET_KEY, 'follows', 'status'], queryFn: () => followsApi.status() }).data?.followedDeveloperIds ?? []);
  const toggle = async (id: string) => {
    await (followed.has(id) ? followsApi.unfollow(id) : followsApi.follow(id));
    await queryClient.invalidateQueries({ queryKey: [...MARKET_KEY, 'follows'] });
  };
  return (
    <QueryView query={developers}>
      {({ items }) =>
        items.length === 0 ? (
          <Empty icon={Building2} title={t.empty.developers} />
        ) : (
          <Grid>
            {items.map((developer) => (
              <Card key={developer.id}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <Avatar name={developer.name} size={46} />
                  <View style={{ flex: 1 }}>
                    <Txt look="heading">{developer.name}</Txt>
                    <Txt look="small" color={colors.slate600}>{t.projectsCount(developer.visibleProjectsCount)}</Txt>
                  </View>
                </View>
                {developer.about && <Txt look="small" color={colors.slate600} numberOfLines={3}>{developer.about}</Txt>}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  <Button small label={t.actions.viewDeveloper} accessibilityLabel={`${t.actions.viewDeveloper}: ${developer.name}`} onPress={() => router.push(`/marketplace/developer/${developer.id}`)} />
                  <Button small variant="glass" label={followed.has(developer.id) ? nt.actions.following : nt.actions.follow} onPress={() => void toggle(developer.id)} />
                </View>
              </Card>
            ))}
          </Grid>
        )
      }
    </QueryView>
  );
}

export function FeedSection() {
  const { locale } = useLocale();
  const t = marketplaceCopy[locale];
  const feed = useQuery({ queryKey: [...MARKET_KEY, 'feed'], queryFn: () => marketplace.feed({ pageSize: 30 }) });
  return (
    <QueryView query={feed}>
      {({ items }) =>
        items.length === 0 ? (
          <Empty icon={Megaphone} title={t.empty.feed} />
        ) : (
          <Grid>
            {items.map(({ post, isPinned }) => (
              <Card key={post.id}>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {isPinned && <Pill tone="gold" label={t.pinnedBadge} />}
                  <Pill label={catalogCopy[locale].posts.types[post.postType] ?? ''} />
                </View>
                <Txt look="small" bold color={colors.slate600}>{post.developerName}</Txt>
                <Txt look="heading">{post.title}</Txt>
                <Txt look="small">{post.body}</Txt>
              </Card>
            ))}
          </Grid>
        )
      }
    </QueryView>
  );
}
