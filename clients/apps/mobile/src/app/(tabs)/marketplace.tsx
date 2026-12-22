import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  followsApi,
  formatCurrency,
  marketplace,
  SavedTargetKind,
  type SavedTargetKindValue,
} from '@yallabroker/core';
import { catalogCopy, formatTimeRemaining, marketplaceCopy, notificationsCopy } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Share, View } from 'react-native';
import { useLocale } from '../../session/locale';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Choices } from '../../ui/Choices';
import { Field } from '../../ui/Field';
import { Pill } from '../../ui/Pill';
import { LocaleButton, QueryView, Screen } from '../../ui/Screen';
import { colors } from '../../ui/theme';
import { Txt } from '../../ui/Txt';

type Section = 'projects' | 'units' | 'developers' | 'feed';

export default function MarketplaceTabScreen() {
  const { locale } = useLocale();
  const t = marketplaceCopy[locale];
  const nt = notificationsCopy[locale];
  const cat = catalogCopy[locale];
  const queryClient = useQueryClient();
  const [section, setSection] = useState<Section>('projects');
  const [search, setSearch] = useState('');

  const overview = useQuery({ queryKey: ['marketplace', 'overview'], queryFn: () => marketplace.overview() });
  const projects = useQuery({
    queryKey: ['marketplace', 'projects', search],
    queryFn: () => marketplace.projects({ search: search.trim() || undefined, pageSize: 20 }),
    enabled: section === 'projects',
  });
  const units = useQuery({
    queryKey: ['marketplace', 'units', search],
    queryFn: () => marketplace.units({ search: search.trim() || undefined, pageSize: 20 }),
    enabled: section === 'units',
  });
  const developers = useQuery({
    queryKey: ['marketplace', 'developers', search],
    queryFn: () => marketplace.developers({ search: search.trim() || undefined, pageSize: 20 }),
    enabled: section === 'developers',
  });
  const feed = useQuery({
    queryKey: ['marketplace', 'feed'],
    queryFn: () => marketplace.feed({ pageSize: 20 }),
    enabled: section === 'feed',
  });
  const saved = useQuery({ queryKey: ['marketplace', 'saved'], queryFn: () => marketplace.saved() });
  const followStatus = useQuery({ queryKey: ['marketplace', 'follows', 'status'], queryFn: () => followsApi.status() });

  // Each sponsored project counts one view while this screen is open, as on the web.
  const viewed = useRef<Set<string>>(new Set());
  const featuredSlots = overview.data?.featuredSlots;
  useEffect(() => {
    for (const { campaignId } of featuredSlots ?? []) {
      if (viewed.current.has(campaignId)) continue;
      viewed.current.add(campaignId);
      void marketplace.recordImpression(campaignId).catch(() => undefined);
    }
  }, [featuredSlots]);

  const savedProjects = new Set((saved.data?.projects ?? []).map((p) => p.id));
  const savedUnits = new Set((saved.data?.units ?? []).map((u) => u.id));
  const followedDevs = new Set(followStatus.data?.followedDeveloperIds ?? []);

  const toggleFollow = async (developerId: string, isFollowing: boolean) => {
    if (isFollowing) await followsApi.unfollow(developerId);
    else await followsApi.follow(developerId);
    await queryClient.invalidateQueries({ queryKey: ['marketplace', 'follows'] });
  };

  const toggleSave = async (kind: SavedTargetKindValue, id: string, isSaved: boolean) => {
    if (isSaved) await marketplace.unsave(kind, id);
    else await marketplace.save(kind, id);
    await queryClient.invalidateQueries({ queryKey: ['marketplace'] });
  };

  const shareUnit = async (unitId: string) => {
    const card = await marketplace.shareCard(unitId);
    await Share.share({ message: locale === 'ar' ? card.shareTextAr : card.shareTextEn });
  };

  return (
    <Screen
      title={locale === 'ar' ? 'السوق العقاري' : 'Marketplace'}
      subtitle={locale === 'ar' ? 'المشروعات والوحدات والمطورون' : 'Live projects, units & developers'}
      action={<LocaleButton />}
      onRefresh={() => queryClient.invalidateQueries({ queryKey: ['marketplace'] })}
      refreshing={overview.isRefetching}
    >
      {overview.data?.isPlatformVip && <Pill tone="gold" label={t.verifiedVipBadge} />}

      {overview.data && overview.data.featuredSlots.length > 0 && (
        <View style={{ gap: 10 }}>
          <Txt look="heading">{t.sections.featured}</Txt>
          {overview.data.featuredSlots.map((slot) => (
            <Card key={slot.campaignId} hero>
              <Pill tone="gold" label={locale === 'ar' ? slot.badgeLabelAr : slot.badgeLabelEn} />
              <Txt look="heading" color={colors.white}>{slot.project.name}</Txt>
              <Txt look="small" color={colors.mintTint}>
                {slot.project.developerName} · {slot.project.district}
              </Txt>
              <Button
                variant="glass"
                label={t.actions.viewProject}
                onPress={() => {
                  void marketplace.recordClick(slot.campaignId).catch(() => undefined);
                  router.push(`/marketplace/project/${slot.project.id}`);
                }}
              />
            </Card>
          ))}
        </View>
      )}

      <Choices
        label={locale === 'ar' ? 'القسم' : 'Browse'}
        value={section}
        onChange={setSection}
        options={[
          { value: 'projects', label: t.tabs.projects },
          { value: 'units', label: t.tabs.units },
          { value: 'developers', label: t.tabs.developers },
          { value: 'feed', label: locale === 'ar' ? 'الأخبار' : 'Feed' },
        ]}
      />

      {section !== 'feed' && (
        <Field
          label={locale === 'ar' ? 'بحث' : 'Search'}
          value={search}
          onChangeText={setSearch}
          placeholder={t.filters.searchProjects}
        />
      )}

      {section === 'projects' && (
        <QueryView query={projects}>
          {(page) =>
            page.items.length === 0 ? (
              <Card><Txt color={colors.slate600}>{t.empty.projects}</Txt></Card>
            ) : (
              page.items.map((project) => {
                const isSaved = savedProjects.has(project.id);
                const remaining = project.isEarlyAccessActive && project.earlyAccessEndsAtUtc
                  ? formatTimeRemaining(project.earlyAccessEndsAtUtc, locale)
                  : null;
                return (
                  <Card key={project.id}>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                      <Pill label={cat.projectTypes[project.type] ?? ''} />
                      {project.isPrivateVipAccess && <Pill tone="gold" label={t.privatePartnerBadge} />}
                      {project.isEarlyAccessActive && (
                        <Pill tone="gold" label={remaining ? `${t.earlyAccessBadge} · ${remaining}` : t.earlyAccessBadge} />
                      )}
                      {project.isSummaryOnly && <Pill label={t.summaryOnlyBadge} />}
                    </View>
                    <Txt look="heading">{project.name}</Txt>
                    <Txt look="small" color={colors.slate600}>
                      {project.developerName} · {project.district} · {project.city}
                    </Txt>
                    {project.fromPrice !== null && (
                      <Txt bold color={colors.emeraldDeep}>
                        {t.fromPrice} {formatCurrency(project.fromPrice, project.currencyCode, locale)}
                      </Txt>
                    )}
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <Button
                        small
                        label={t.actions.viewProject}
                        onPress={() => router.push(`/marketplace/project/${project.id}`)}
                      />
                      <Button
                        small
                        variant={isSaved ? 'primary' : 'glass'}
                        label={isSaved ? t.actions.saved : t.actions.save}
                        onPress={() => void toggleSave(SavedTargetKind.Project, project.id, isSaved)}
                      />
                    </View>
                  </Card>
                );
              })
            )
          }
        </QueryView>
      )}

      {section === 'units' && (
        <QueryView query={units}>
          {(page) =>
            page.items.length === 0 ? (
              <Card><Txt color={colors.slate600}>{t.empty.units}</Txt></Card>
            ) : (
              page.items.map((unit) => {
                const isSaved = savedUnits.has(unit.id);
                return (
                  <Card key={unit.id}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Txt look="heading" code>{unit.code}</Txt>
                      <Txt bold color={colors.emeraldDeep}>
                        {formatCurrency(unit.price, unit.currencyCode, locale)}
                      </Txt>
                    </View>
                    <Txt look="small" color={colors.slate600}>
                      {unit.projectName} · {t.areaSqm(unit.areaSqm)}
                      {unit.bedrooms !== null ? ` · ${t.rooms(unit.bedrooms)}` : ''}
                    </Txt>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                      <Button small variant="glass" label={t.actions.shareClientCard} onPress={() => void shareUnit(unit.id)} />
                      <Button
                        small
                        variant={isSaved ? 'primary' : 'glass'}
                        label={isSaved ? t.actions.saved : t.actions.save}
                        onPress={() => void toggleSave(SavedTargetKind.Unit, unit.id, isSaved)}
                      />
                    </View>
                  </Card>
                );
              })
            )
          }
        </QueryView>
      )}

      {section === 'developers' && (
        <QueryView query={developers}>
          {(page) =>
            page.items.length === 0 ? (
              <Card><Txt color={colors.slate600}>{t.empty.developers}</Txt></Card>
            ) : (
              page.items.map((dev) => {
                const isFollowing = followedDevs.has(dev.id);
                return (
                  <Card key={dev.id}>
                    <Txt look="heading">{dev.name}</Txt>
                    <Txt look="small" color={colors.slate600}>{t.projectsCount(dev.visibleProjectsCount)}</Txt>
                    {dev.about && <Txt look="small" color={colors.slate600}>{dev.about}</Txt>}
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <Button
                        small
                        variant="glass"
                        label={t.actions.viewDeveloper}
                        onPress={() => router.push(`/marketplace/developer/${dev.id}`)}
                      />
                      <Button
                        small
                        variant={isFollowing ? 'primary' : 'glass'}
                        label={isFollowing ? nt.actions.following : nt.actions.follow}
                        onPress={() => void toggleFollow(dev.id, isFollowing)}
                      />
                    </View>
                  </Card>
                );
              })
            )
          }
        </QueryView>
      )}

      {section === 'feed' && (
        <QueryView query={feed}>
          {(page) =>
            page.items.length === 0 ? (
              <Card><Txt color={colors.slate600}>{t.empty.feed}</Txt></Card>
            ) : (
              page.items.map(({ post, isPinned }) => (
                <Card key={post.id}>
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    {isPinned && <Pill tone="gold" label={t.pinnedBadge} />}
                    <Pill label={cat.posts.types[post.postType] ?? ''} />
                  </View>
                  <Txt look="small" bold color={colors.emeraldDeep}>{post.developerName}</Txt>
                  <Txt look="heading">{post.title}</Txt>
                  <Txt color={colors.slate600}>{post.body}</Txt>
                </Card>
              ))
            )
          }
        </QueryView>
      )}
    </Screen>
  );
}
