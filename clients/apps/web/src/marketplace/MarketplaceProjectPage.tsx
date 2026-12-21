import { useQuery } from '@tanstack/react-query';
import { formatCurrency, SavedTargetKind } from '@yallabroker/core';
import { catalogCopy, marketplaceCopy } from '@yallabroker/core/copy';
import { BentoGrid, buttonClass, GlassButton, GlassCard, Notice, StatusPill, useLocale } from '@yallabroker/ui';
import { ArrowLeft, Building2, FileText, MapPin, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { SaveItemButton, VisibilityBadges } from './MarketplaceBadges';
import { MarketplaceUnitCardView } from './MarketplaceUnitsTab';
import { projectDetailQuery, savedQuery } from './queries';
import { UnitShareCardModal } from './UnitShareCardModal';
import { RegisterCilModal } from '../crm/RegisterCilModal';

export function MarketplaceProjectPage() {
  const { projectId = '' } = useParams();
  const { locale } = useLocale();
  const t = marketplaceCopy[locale];
  const cat = catalogCopy[locale];
  const { can } = usePermissions();
  const detail = useQuery(projectDetailQuery(projectId));
  const saved = useQuery({ ...savedQuery, enabled: can('marketplace.saved.manage') });
  const [shareUnitId, setShareUnitId] = useState<string | null>(null);
  const [cilOpen, setCilOpen] = useState(false);

  const savedProjectIds = new Set((saved.data?.projects ?? []).map((p) => p.id));
  const savedUnitIds = new Set((saved.data?.units ?? []).map((u) => u.id));

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link to="/portal/marketplace" className={buttonClass({ variant: 'ghost', size: 'sm' })}>
          <ArrowLeft aria-hidden className="size-4 rtl:rotate-180" />
          {t.actions.backToMarketplace}
        </Link>
      </div>

      <QueryView query={detail}>
        {(data) => {
          const { summary } = data;
          return (
            <>
              <GlassCard className="flex flex-col gap-5">
                {summary.coverImageUrl && (
                  <div className="relative h-56 overflow-hidden rounded-panel bg-surface-muted sm:h-72">
                    <img
                      src={summary.coverImageUrl}
                      alt={summary.name}
                      referrerPolicy="no-referrer"
                      className="size-full object-cover"
                    />
                    <div
                      aria-hidden
                      className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/30 via-transparent to-transparent"
                    />
                  </div>
                )}
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex flex-col gap-2">
                    <div className="flex flex-wrap gap-2">
                      <StatusPill>{cat.projectTypes[summary.type]}</StatusPill>
                      <VisibilityBadges
                        isPrivateVipAccess={summary.isPrivateVipAccess}
                        isEarlyAccessActive={summary.isEarlyAccessActive}
                        isSummaryOnly={summary.isSummaryOnly}
                        earlyAccessEndsAtUtc={summary.earlyAccessEndsAtUtc}
                      />
                    </div>
                    <h2 className="text-2xl font-extrabold wrap-anywhere">{summary.name}</h2>
                    <div className="flex flex-wrap items-center gap-3 text-sm text-ink-soft">
                      <Link
                        to={`/portal/marketplace/developers/${summary.developerId}`}
                        className="inline-flex items-center gap-1 font-semibold text-emerald-deep hover:underline"
                      >
                        <Building2 aria-hidden className="size-4" />
                        {summary.developerName}
                      </Link>
                      <span className="inline-flex items-center gap-1">
                        <MapPin aria-hidden className="size-4" />
                        {summary.district} · {summary.city}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {can('pipeline.leads.create') && (
                      <GlassButton type="button" variant="primary" size="sm" onClick={() => setCilOpen(true)}>
                        <UserPlus aria-hidden className="size-4" />
                        {locale === 'ar' ? 'تسجيل عميل (CIL)' : 'Register Lead (CIL)'}
                      </GlassButton>
                    )}
                    <SaveItemButton
                      targetKind={SavedTargetKind.Project}
                      targetId={summary.id}
                      isSaved={savedProjectIds.has(summary.id)}
                      size="md"
                    />
                  </div>
                </div>

                {data.description && <p className="text-sm leading-relaxed text-ink-soft">{data.description}</p>}
                {data.facilities && (
                  <p className="text-sm text-ink">
                    <strong>{cat.facilities}:</strong> {data.facilities}
                  </p>
                )}

                {data.assets.length > 0 && (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {data.assets.map((asset) =>
                      asset.contentType.startsWith('image/') ? (
                        <div key={asset.id} className="aspect-video overflow-hidden rounded-panel bg-surface-muted">
                          <img src={asset.url} alt={asset.fileName} referrerPolicy="no-referrer" loading="lazy" className="size-full object-cover" />
                        </div>
                      ) : (
                        <a
                          key={asset.id}
                          href={asset.url}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center gap-2 rounded-panel border border-hairline bg-canvas p-3 text-sm font-semibold text-emerald-deep hover:bg-mint-tint/30"
                        >
                          <FileText aria-hidden className="size-4 shrink-0" />
                          <span className="truncate">{asset.fileName}</span>
                        </a>
                      ),
                    )}
                  </div>
                )}
              </GlassCard>

              {data.summaryOnlyModels.length > 0 && (
                <section className="flex flex-col gap-4">
                  <h3 className="text-lg font-extrabold">{t.sections.summaryModels}</h3>
                  <Notice tone="gold">{t.sections.summaryNote}</Notice>
                  <BentoGrid className="grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
                    {data.summaryOnlyModels.map((model) => (
                      <GlassCard
                        key={`${model.unitType}-${model.bedrooms ?? 'na'}-${model.currencyCode}`}
                        className="flex flex-col gap-2"
                      >
                        <StatusPill>{cat.unitTypes[model.unitType]}</StatusPill>
                        <p className="text-lg font-extrabold text-emerald-deep tabular-nums">
                          {t.fromPrice}{' '}
                          <bdi>{formatCurrency(model.fromPrice, model.currencyCode, locale)}</bdi>
                        </p>
                        <p className="text-sm text-ink-soft">
                          {t.areaSqm(model.minAreaSqm)}
                          {model.maxAreaSqm > model.minAreaSqm ? ` – ${t.areaSqm(model.maxAreaSqm)}` : ''}
                          {model.bedrooms !== null ? ` · ${t.rooms(model.bedrooms)}` : ''}
                        </p>
                      </GlassCard>
                    ))}
                  </BentoGrid>
                </section>
              )}

              {!summary.isSummaryOnly && (
                <section className="flex flex-col gap-4">
                  <h3 className="text-lg font-extrabold">{t.sections.units}</h3>
                  {data.units.length === 0 ? (
                    <GlassCard>
                      <p className="py-8 text-center text-ink-soft">{t.empty.units}</p>
                    </GlassCard>
                  ) : (
                    <BentoGrid className="grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
                      {data.units.map((unit) => (
                        <MarketplaceUnitCardView
                          key={unit.id}
                          unit={unit}
                          isSaved={savedUnitIds.has(unit.id)}
                          onShare={() => setShareUnitId(unit.id)}
                        />
                      ))}
                    </BentoGrid>
                  )}
                </section>
              )}
            </>
          );
        }}
      </QueryView>

      {shareUnitId && <UnitShareCardModal unitId={shareUnitId} onClose={() => setShareUnitId(null)} />}
      {detail.data && (
        <RegisterCilModal
          open={cilOpen}
          onClose={() => setCilOpen(false)}
          defaultDeveloperId={detail.data.summary.developerId}
          defaultProjectId={detail.data.summary.id}
        />
      )}
    </div>
  );
}
