import { useQuery } from '@tanstack/react-query';
import { marketplaceCopy } from '@yallabroker/core/copy';
import { BentoGrid, GlassCard, useLocale } from '@yallabroker/ui';
import { useState } from 'react';
import { QueryView } from '../session/QueryView';
import { MarketplaceProjectCardView } from './MarketplaceProjectsTab';
import { MarketplaceUnitCardView } from './MarketplaceUnitsTab';
import { savedQuery } from './queries';
import { UnitShareCardModal } from './UnitShareCardModal';

export function SavedPage() {
  const { locale } = useLocale();
  const t = marketplaceCopy[locale];
  const saved = useQuery(savedQuery);
  const [shareUnitId, setShareUnitId] = useState<string | null>(null);

  return (
    <div className="flex flex-col gap-8">
      <QueryView query={saved}>
        {(data) => (
          <>
            <section className="flex flex-col gap-4">
              <h2 className="text-lg font-extrabold">{t.sections.savedProjects}</h2>
              {data.projects.length === 0 ? (
                <GlassCard>
                  <p className="py-8 text-center text-ink-soft">{t.empty.savedProjects}</p>
                </GlassCard>
              ) : (
                <BentoGrid className="grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
                  {data.projects.map((project) => (
                    <MarketplaceProjectCardView key={project.id} project={project} isSaved />
                  ))}
                </BentoGrid>
              )}
            </section>

            <section className="flex flex-col gap-4">
              <h2 className="text-lg font-extrabold">{t.sections.savedUnits}</h2>
              {data.units.length === 0 ? (
                <GlassCard>
                  <p className="py-8 text-center text-ink-soft">{t.empty.savedUnits}</p>
                </GlassCard>
              ) : (
                <BentoGrid className="grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
                  {data.units.map((unit) => (
                    <MarketplaceUnitCardView
                      key={unit.id}
                      unit={unit}
                      isSaved
                      onShare={() => setShareUnitId(unit.id)}
                    />
                  ))}
                </BentoGrid>
              )}
            </section>
          </>
        )}
      </QueryView>

      {shareUnitId && <UnitShareCardModal unitId={shareUnitId} onClose={() => setShareUnitId(null)} />}
    </div>
  );
}
