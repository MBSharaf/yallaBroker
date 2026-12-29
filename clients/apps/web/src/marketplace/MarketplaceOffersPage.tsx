import { useQuery } from '@tanstack/react-query';
import { formatDay, formatMoney } from '@yallabroker/core';
import { marketplaceCopy } from '@yallabroker/core/copy';
import { buttonClass, EmptyState, StatusPill, useLocale } from '@yallabroker/ui';
import { Link } from 'react-router';
import { QueryView } from '../session/QueryView';
import { marketCopy } from './copy';
import { AskButton } from './MarketCards';
import { offersListQuery } from './queries';

export function MarketplaceOffersPage() {
  const { locale } = useLocale();
  const own = marketCopy[locale];
  const offers = useQuery(offersListQuery);
  return (
    <QueryView query={offers} shape="cards">
      {(page) =>
        page.items.length === 0 ? (
          <EmptyState title={marketplaceCopy[locale].empty.offers} />
        ) : (
          <div className="s-row s-g3">
            {page.items.map((offer) => (
              <article key={offer.id} className="s-card s-lift flex flex-col gap-3">
                <div className="s-chips">
                  {offer.discountPercent !== null && <StatusPill tone="lime"><bdi dir="ltr">{`-${offer.discountPercent}%`}</bdi></StatusPill>}
                  {offer.offerPrice !== null && <StatusPill tone="success">{formatMoney(offer.offerPrice, locale)}</StatusPill>}
                  {offer.endsAtUtc && <StatusPill>{own.ends(formatDay(offer.endsAtUtc, locale))}</StatusPill>}
                </div>
                <div>
                  <h2 className="s-h2">{offer.title}</h2>
                  <p className="s-sub"><bdi>{offer.unitCode ?? offer.projectName}</bdi> · <bdi>{offer.developerName}</bdi></p>
                </div>
                {offer.description && <p className="text-sm">{offer.description}</p>}
                <div className="s-chips mt-auto">
                  <Link
                    to={offer.unitId ? `/portal/marketplace/units/${offer.unitId}` : `/portal/marketplace/projects/${offer.projectId}`}
                    aria-label={`${own.seeUnits}: ${offer.title}`}
                    className={buttonClass()}
                  >
                    {offer.unitId ? own.details : own.seeUnits}
                  </Link>
                  <AskButton about={{ developerTenantId: offer.developerId, projectId: offer.projectId, unitId: offer.unitId }} />
                </div>
              </article>
            ))}
          </div>
        )
      }
    </QueryView>
  );
}
