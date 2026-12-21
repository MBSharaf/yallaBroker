import { formatCurrency, marketplace, type SponsoredSlotDto } from '@yallabroker/core';
import { marketplaceCopy } from '@yallabroker/core/copy';
import { BentoGrid, buttonClass, cn, EmeraldHeroCard, useLocale } from '@yallabroker/ui';
import { MapPin } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
import { FeaturedSlotBadge } from './MarketplaceBadges';

export function SponsoredSlotsStrip({ slots }: { slots: readonly SponsoredSlotDto[] }) {
  const { locale } = useLocale();
  const t = marketplaceCopy[locale];
  const recorded = useRef<Set<string>>(new Set());

  useEffect(() => {
    for (const slot of slots) {
      if (!recorded.current.has(slot.campaignId)) {
        recorded.current.add(slot.campaignId);
        void marketplace.recordImpression(slot.campaignId).catch(() => undefined);
      }
    }
  }, [slots]);

  if (slots.length === 0) return null;

  return (
    <section aria-label={t.sections.featured} className="flex flex-col gap-3">
      <h2 className="text-lg font-extrabold text-emerald-deep">{t.sections.featured}</h2>
      <BentoGrid className="grid-cols-1 md:grid-cols-2">
        {slots.map((slot) => (
          <EmeraldHeroCard key={slot.campaignId} className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <FeaturedSlotBadge label={locale === 'ar' ? slot.badgeLabelAr : slot.badgeLabelEn} />
              <span className="text-xs font-semibold text-mint-tint">{slot.project.developerName}</span>
            </div>
            <div>
              <h3 className="text-xl font-extrabold wrap-anywhere">{slot.project.name}</h3>
              <p className="mt-1 flex items-center gap-1 text-sm text-mint-tint">
                <MapPin aria-hidden className="size-3.5 shrink-0" />
                {slot.project.district} · {slot.project.city}
              </p>
            </div>
            {slot.project.fromPrice !== null && (
              <p className="text-sm text-mint-tint">
                {t.fromPrice}{' '}
                <strong className="text-lg font-extrabold text-white tabular-nums">
                  <bdi>{formatCurrency(slot.project.fromPrice, slot.project.currencyCode, locale)}</bdi>
                </strong>
              </p>
            )}
            <Link
              to={`/portal/marketplace/projects/${slot.project.id}`}
              onClick={() => void marketplace.recordClick(slot.campaignId).catch(() => undefined)}
              className={cn(buttonClass({ variant: 'glass', size: 'sm' }), 'mt-auto self-start bg-white')}
            >
              {t.actions.viewProject}
            </Link>
          </EmeraldHeroCard>
        ))}
      </BentoGrid>
    </section>
  );
}
