import { useQuery } from '@tanstack/react-query';
import type { MarketplaceUnitCard } from '@yallabroker/core';
import { marketplaceCopy } from '@yallabroker/core/copy';
import { buttonClass, EmptyState, useLocale } from '@yallabroker/ui';
import { useState } from 'react';
import { Link } from 'react-router';
import { portalCopy } from '../portal/copy';
import { QueryView } from '../session/QueryView';
import { CompareUnits, MAX_COMPARED } from './CompareUnits';
import { ProjectCard, UnitCard, useSavedIds } from './MarketCards';
import { savedQuery } from './queries';

export function SavedPage() {
  const { locale } = useLocale();
  const t = marketplaceCopy[locale];
  const saved = useQuery(savedQuery);
  const savedIds = useSavedIds();
  const [compared, setCompared] = useState<MarketplaceUnitCard[]>([]);
  const toggle = (unit: MarketplaceUnitCard) =>
    setCompared((list) => (list.includes(unit) ? list.filter((item) => item !== unit) : [...list, unit].slice(-MAX_COMPARED)));
  const toMarket = <Link to="/portal/marketplace" className={buttonClass()}>{portalCopy[locale].groups.market}</Link>;

  return (
    <QueryView query={saved} shape="cards">
      {(all) => {
        const units = all.units.filter(({ id }) => savedIds.has(id));
        const projects = all.projects.filter(({ id }) => savedIds.has(id));
        return projects.length + units.length === 0 ? (
          <EmptyState title={t.empty.savedUnits}>{toMarket}</EmptyState>
        ) : (
          <div className="s-row">
            {units.length > 0 && (
              <>
                <h2 className="s-h2">{t.sections.savedUnits}</h2>
                <div className="s-row s-g3">
                  {units.map((unit) => <UnitCard key={unit.id} unit={unit} isSaved compared={compared.includes(unit)} onCompare={() => toggle(unit)} />)}
                </div>
              </>
            )}
            {projects.length > 0 && (
              <>
                <h2 className="s-h2">{t.sections.savedProjects}</h2>
                <div className="s-row s-g3">{projects.map((project) => <ProjectCard key={project.id} project={project} isSaved />)}</div>
              </>
            )}
            <CompareUnits units={compared} onClear={() => setCompared([])} />
          </div>
        );
      }}
    </QueryView>
  );
}
