import { useQuery, useQueryClient } from '@tanstack/react-query';
import { marketplace, type SponsoredSlotDto } from '@yallabroker/core';
import { marketplaceCopy } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import { useDeferredValue, useEffect, useRef, useState } from 'react';
import { DevelopersSection, FeedSection, OffersSection, ProjectsSection } from '../../market/sections';
import { UnitsSection } from '../../market/UnitsSection';
import { MARKET_KEY } from '../../market/useMarket';
import { useLocale, useTr } from '../../session/locale';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Choices } from '../../ui/Choices';
import { Field } from '../../ui/Field';
import { Photo } from '../../ui/Photo';
import { Pill } from '../../ui/Pill';
import { Screen } from '../../ui/Screen';
import { colors } from '../../ui/theme';
import { Txt } from '../../ui/Txt';

type Section = 'projects' | 'units' | 'offers' | 'developers' | 'feed';

export default function MarketplaceTabScreen() {
  const { locale } = useLocale();
  const tr = useTr();
  const t = marketplaceCopy[locale];
  const queryClient = useQueryClient();
  const [section, setSection] = useState<Section>('projects');
  const [typed, setTyped] = useState('');
  // The list follows the typing, but does not hold it up.
  const search = useDeferredValue(typed.trim());
  const overview = useQuery({ queryKey: [...MARKET_KEY, 'overview'], queryFn: () => marketplace.overview() });
  const featured = overview.data?.featuredSlots;

  // Each sponsored project counts one view while this screen is open, as on the web.
  const viewed = useRef<Set<string>>(new Set());
  useEffect(() => {
    for (const { campaignId } of featured ?? []) {
      if (viewed.current.has(campaignId)) continue;
      viewed.current.add(campaignId);
      void marketplace.recordImpression(campaignId).catch(() => undefined);
    }
  }, [featured]);

  return (
    <Screen
      wide
      tab="main"
      title={tr('Marketplace', 'السوق')}
      onRefresh={() => queryClient.invalidateQueries({ queryKey: MARKET_KEY })}
      refreshing={overview.isRefetching}
    >
      {overview.data?.isPlatformVip && <Pill tone="gold" label={t.verifiedVipBadge} />}
      <Choices
        line
        label={tr('Browse', 'القسم')}
        value={section}
        onChange={setSection}
        options={[
          { value: 'projects', label: t.tabs.projects },
          { value: 'units', label: t.tabs.units },
          { value: 'offers', label: t.tabs.offers },
          { value: 'developers', label: t.tabs.developers },
          { value: 'feed', label: tr('Feed', 'الأخبار') },
        ]}
      />
      {section !== 'feed' && section !== 'offers' && (
        <Field
          label={tr('Search', 'بحث')}
          value={typed}
          onChangeText={setTyped}
          returnKeyType="search"
          placeholder={section === 'units' ? t.filters.searchUnits : section === 'developers' ? t.filters.searchDevelopers : t.filters.searchProjects}
        />
      )}
      {section === 'projects' && search === '' && featured?.map((slot) => <FeaturedCard key={slot.campaignId} slot={slot} />)}
      {section === 'projects' && <ProjectsSection search={search} />}
      {section === 'units' && <UnitsSection search={search} />}
      {section === 'offers' && <OffersSection />}
      {section === 'developers' && <DevelopersSection search={search} />}
      {section === 'feed' && <FeedSection />}
    </Screen>
  );
}

function FeaturedCard({ slot }: { slot: SponsoredSlotDto }) {
  const { locale } = useLocale();
  const { project } = slot;
  const open = () => {
    void marketplace.recordClick(slot.campaignId).catch(() => undefined);
    router.push(`/marketplace/project/${project.id}`);
  };
  return (
    <Card hero style={{ padding: 12 }}>
      <Photo url={project.coverImageUrl} label={project.name} />
      <Pill tone="gold" label={locale === 'ar' ? slot.badgeLabelAr : slot.badgeLabelEn} />
      <Txt look="heading">{project.name}</Txt>
      <Txt look="small" color={colors.slate600}>{project.developerName} · {project.district}</Txt>
      <Button variant="mint" label={marketplaceCopy[locale].actions.viewProject} onPress={open} />
    </Card>
  );
}
