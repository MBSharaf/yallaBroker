import { Tabs } from '@base-ui/react/tabs';
import { useQuery } from '@tanstack/react-query';
import { marketplaceCopy } from '@yallabroker/core/copy';
import { BentoGrid, SegmentedTabs, StatCard, useLocale } from '@yallabroker/ui';
import { Bookmark, Building2, FolderKanban, Percent } from 'lucide-react';
import { useState } from 'react';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { VerifiedVipBadge } from './MarketplaceBadges';
import { MarketplaceDevelopersTab } from './MarketplaceDevelopersTab';
import { MarketplaceOffersTab } from './MarketplaceOffersTab';
import { MarketplaceProjectsTab } from './MarketplaceProjectsTab';
import { MarketplaceUnitsTab } from './MarketplaceUnitsTab';
import { overviewQuery, savedQuery } from './queries';
import { SponsoredSlotsStrip } from './SponsoredSlotsStrip';

type MarketplaceTab = 'projects' | 'units' | 'developers' | 'offers';

export function MarketplacePage() {
  const { locale } = useLocale();
  const t = marketplaceCopy[locale];
  const { can } = usePermissions();
  const [tab, setTab] = useState<MarketplaceTab>('projects');
  const overview = useQuery(overviewQuery);
  const saved = useQuery({ ...savedQuery, enabled: can('marketplace.saved.manage') });

  const savedProjectIds = new Set((saved.data?.projects ?? []).map((p) => p.id));
  const savedUnitIds = new Set((saved.data?.units ?? []).map((u) => u.id));

  return (
    <div className="flex flex-col gap-6">
      <QueryView query={overview}>
        {(data) => (
          <>
            {data.isPlatformVip && (
              <div className="flex items-center gap-2">
                <VerifiedVipBadge />
              </div>
            )}
            <BentoGrid className="grid-cols-2 lg:grid-cols-4">
              <StatCard hero icon={FolderKanban} label={t.stats.projects} value={String(data.visibleProjectsCount)} />
              <StatCard icon={Building2} label={t.stats.developers} value={String(data.totalApprovedDevelopers)} />
              <StatCard icon={Percent} label={t.stats.offers} value={String(data.activeOffersCount)} />
              <StatCard icon={Bookmark} label={t.stats.saved} value={String(data.savedItemsCount)} />
            </BentoGrid>
            <SponsoredSlotsStrip slots={data.featuredSlots} />
          </>
        )}
      </QueryView>

      <Tabs.Root value={tab} onValueChange={(next) => setTab(next as MarketplaceTab)}>
        <SegmentedTabs
          label={t.tabs.projects}
          options={[
            { value: 'projects', label: t.tabs.projects },
            { value: 'units', label: t.tabs.units },
            { value: 'developers', label: t.tabs.developers },
            { value: 'offers', label: t.tabs.offers },
          ]}
        />
        <Tabs.Panel value="projects" className="mt-5">
          <MarketplaceProjectsTab savedProjectIds={savedProjectIds} />
        </Tabs.Panel>
        <Tabs.Panel value="units" className="mt-5">
          <MarketplaceUnitsTab savedUnitIds={savedUnitIds} />
        </Tabs.Panel>
        <Tabs.Panel value="developers" className="mt-5">
          <MarketplaceDevelopersTab />
        </Tabs.Panel>
        <Tabs.Panel value="offers" className="mt-5">
          <MarketplaceOffersTab />
        </Tabs.Panel>
      </Tabs.Root>
    </div>
  );
}
