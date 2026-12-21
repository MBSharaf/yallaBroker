import { useQuery } from '@tanstack/react-query';
import { formatCurrency, formatDate } from '@yallabroker/core';
import { catalogCopy, marketplaceCopy } from '@yallabroker/core/copy';
import { BentoGrid, buttonClass, cn, GlassCard, StatusPill, useLocale } from '@yallabroker/ui';
import { Link } from 'react-router';
import { QueryView } from '../session/QueryView';
import { offersListQuery } from './queries';

export function MarketplaceOffersTab() {
  const { locale } = useLocale();
  const t = marketplaceCopy[locale];
  const cat = catalogCopy[locale];
  const offers = useQuery(offersListQuery);

  return (
    <QueryView query={offers}>
      {(page) =>
        page.items.length === 0 ? (
          <GlassCard>
            <p className="py-10 text-center text-ink-soft">{t.empty.offers}</p>
          </GlassCard>
        ) : (
          <BentoGrid className="grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
            {page.items.map((offer) => (
              <GlassCard key={offer.id} interactive className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusPill tone="success">{cat.offers.active}</StatusPill>
                  {offer.discountPercent !== null && (
                    <StatusPill tone="gold">{`-${offer.discountPercent}%`}</StatusPill>
                  )}
                  {offer.offerPrice !== null && (
                    <StatusPill tone="gold">
                      <bdi>{formatCurrency(offer.offerPrice, 'EGP', locale)}</bdi>
                    </StatusPill>
                  )}
                </div>
                <div>
                  <h3 className="text-lg font-extrabold wrap-anywhere">{offer.title}</h3>
                  <p className="mt-0.5 text-xs font-semibold text-emerald-deep">
                    {offer.projectName} · {offer.developerName}
                  </p>
                  {offer.description && (
                    <p className="mt-2 text-sm text-ink-soft wrap-anywhere">{offer.description}</p>
                  )}
                  {offer.endsAtUtc && (
                    <p className="mt-2 text-xs text-ink-soft">
                      {cat.offers.endsAt}: {formatDate(offer.endsAtUtc, locale)}
                    </p>
                  )}
                </div>
                <Link
                  to={`/portal/marketplace/projects/${offer.projectId}`}
                  className={cn(buttonClass({ variant: 'glass', size: 'sm' }), 'mt-auto')}
                >
                  {t.actions.viewProject}
                </Link>
              </GlassCard>
            ))}
          </BentoGrid>
        )
      }
    </QueryView>
  );
}
