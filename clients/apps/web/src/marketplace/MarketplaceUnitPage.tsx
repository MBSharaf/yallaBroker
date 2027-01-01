import { useQuery } from '@tanstack/react-query';
import { formatDay, formatMoney, SavedTargetKind, UnitStatus } from '@yallabroker/core';
import { catalogCopy, clientControlCopy, marketplaceCopy, unitExtraFacts } from '@yallabroker/core/copy';
import { BigFigure, buttonClass, GlassButton, Notice, Pairs, StatusPill, useLocale } from '@yallabroker/ui';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { documentCopy } from '../documents/copy';
import { DealOfferDialog } from '../control/DealOfferDialog';
import { HoldRequestDialog } from '../control/HoldRequestDialog';
import { RegisterCilModal } from '../crm/RegisterCilModal';
import { MasterPlanCard, UnitDrawingCard } from '../floorplan/UnitDrawingCard';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { PropertyPhoto } from '../spatial/PropertyPhoto';
import { CommissionNote } from './CommissionNote';
import { marketCopy } from './copy';
import { InstallmentCard } from './InstallmentCard';
import { VisibilityBadges } from './MarketplaceBadges';
import { AskButton, HeartButton, useSavedIds } from './MarketCards';
import { unitDetailQuery } from './queries';
import { UpdatedNote } from './UpdatedNote';
import { UnitShareCardModal } from './UnitShareCardModal';

export function MarketplaceUnitPage() {
  const { unitId = '' } = useParams();
  const { locale } = useLocale();
  const t = marketCopy[locale];
  const cat = catalogCopy[locale];
  const mkt = marketplaceCopy[locale];
  const { can } = usePermissions();
  const savedIds = useSavedIds();
  const detail = useQuery(unitDetailQuery(unitId));
  const [photoId, setPhotoId] = useState<string>();
  const [sharing, setSharing] = useState(false);
  const [registering, setRegistering] = useState(false);
  const [holding, setHolding] = useState(false);
  const [offering, setOffering] = useState(false);

  return (
    <QueryView query={detail} shape="page">
      {({ summary: unit, ...more }) => {
        const extras = unitExtraFacts(more.extras, locale);
        const drawing = more.drawing?.url || more.drawing?.plan ? more.drawing : null;
        const photos = more.assets.filter((asset) => asset.contentType.startsWith('image/'));
        const photo = photos.find((asset) => asset.id === photoId) ?? photos[0];
        const comma = locale === 'ar' ? '، ' : ', ';
        const facts = [
          { label: t.facts.area, value: mkt.areaSqm(unit.areaSqm) },
          { label: t.facts.rooms, value: unit.bedrooms ?? '—' },
          { label: t.facts.floor, value: unit.floor ?? '—' },
          { label: t.facts.delivery, value: more.projectDeliveryDate ? formatDay(more.projectDeliveryDate, locale) : t.noDate },
        ];
        return (
          <div className="s-row">
            <Link to="/portal/marketplace" className="s-pill s-sm justify-self-start">{t.back}</Link>
            <div className="s-row s-g53">
              <section className="s-card s-unit-page self-start">
                <div className="s-photo big">
                  <PropertyPhoto src={photo?.url ?? unit.coverImageUrl} alt={`${unit.projectName}, ${unit.code}`} loading="eager" className="size-full" />
                  <div className="s-chips absolute start-3 top-3 max-w-[75%]">
                    <StatusPill tone={unit.status === UnitStatus.Available ? 'success' : 'neutral'}>{cat.unitStatus[unit.status]}</StatusPill>
                    <VisibilityBadges {...unit} />
                  </div>
                  <HeartButton targetKind={SavedTargetKind.Unit} targetId={unit.id} name={unit.code} isSaved={savedIds.has(unit.id)} />
                </div>
                {photos.length > 1 && (
                  <div className="s-gal">
                    {photos.slice(0, 5).map((asset, index) => (
                      <button key={asset.id} type="button" aria-pressed={asset.id === photo?.id} aria-label={t.photo(index + 1)} onClick={() => setPhotoId(asset.id)}>
                        <PropertyPhoto src={asset.url} alt="" className="size-full" />
                      </button>
                    ))}
                  </div>
                )}
                <div className="s-hero-glass">
                  <h2 className="s-h2">
                    {cat.unitTypes[unit.unitType]}{comma}<bdi>{unit.projectName}</bdi>
                  </h2>
                  <BigFigure label={t.price} value={formatMoney(unit.price, locale)} />
                  <p className="s-sub mb-4">
                    {unit.district}{comma}{unit.city}{'. '}{cat.unit} <bdi dir="ltr">{unit.code}</bdi>{'. '}
                    <Link to={`/portal/marketplace/developers/${unit.developerId}`} className="s-link"><bdi>{unit.developerName}</bdi></Link>
                  </p>
                  <Pairs columns={4} items={facts} />
                  {extras.length > 0 && <Pairs columns={4} className="mt-4" items={extras.map(({ label, value }) => ({ label, value: <bdi>{value}</bdi> }))} />}
                  <CommissionNote commission={unit.commission} />
                  <UpdatedNote at={unit.updatedAtUtc} />
                  {(unit.finishing || unit.view || more.description) && (
                    <p className="mt-4 text-sm">{[unit.finishing, unit.view, more.description].filter(Boolean).join(comma)}</p>
                  )}
                  {more.offers.map((offer) => (
                    <div key={offer.id} className="mt-4">
                      <Notice tone="gold">
                        {offer.title}
                        {offer.offerPrice !== null && `: ${formatMoney(offer.offerPrice, locale)}`}
                        {offer.endsAtUtc && `${comma}${t.ends(formatDay(offer.endsAtUtc, locale))}`}
                      </Notice>
                    </div>
                  ))}
                </div>
              </section>
              <div className="s-stack">
                <InstallmentCard key={unit.id} price={unit.price} downPayment={unit.downPayment} downPercent={more.projectDownPaymentPercent} years={more.projectInstallmentYears} />
                <section className="s-card s-chips">
                  {can('pipeline.leads.create') && <GlassButton onClick={() => setRegistering(true)}>{t.register}</GlassButton>}
                  {can('pipeline.leads.create') && unit.status === UnitStatus.Available && (
                    <>
                      <GlassButton variant="glass" onClick={() => setOffering(true)}>{clientControlCopy[locale].offer}</GlassButton>
                      <GlassButton variant="glass" onClick={() => setHolding(true)}>{clientControlCopy[locale].holdAsk}</GlassButton>
                    </>
                  )}
                  <AskButton about={{ developerTenantId: unit.developerId, projectId: unit.projectId, unitId: unit.id }} />
                  {can('marketplace.share_card') && <GlassButton variant="glass" onClick={() => setSharing(true)}>{t.send}</GlassButton>}
                  {can('marketplace.share_card') && <Link to={`/portal/marketplace/units/${unit.id}/offer`} className={buttonClass({ variant: 'glass' })}>{documentCopy[locale].offerOpen}</Link>}
                  <Link to={`/portal/marketplace/projects/${unit.projectId}`} className={buttonClass({ variant: 'glass' })}>{t.building}</Link>
                </section>
              </div>
            </div>
            {(drawing || more.masterPlan) && (
              <div className={drawing && more.masterPlan ? 's-row s-g53' : 's-row'}>
                {drawing && <UnitDrawingCard drawing={drawing} />}
                {more.masterPlan && <div className="self-start"><MasterPlanCard masterPlan={more.masterPlan} building={more.extras?.building} /></div>}
              </div>
            )}
            {sharing && <UnitShareCardModal unitId={unit.id} onClose={() => setSharing(false)} />}
            {holding && <HoldRequestDialog unit={unit} onClose={() => setHolding(false)} />}
            {offering && (
              <DealOfferDialog
                unit={unit}
                onClose={() => setOffering(false)}
                onRegister={() => {
                  setOffering(false);
                  setRegistering(true);
                }}
              />
            )}
            {registering && (
              <RegisterCilModal
                open
                onClose={() => setRegistering(false)}
                defaultDeveloperId={unit.developerId}
                defaultProjectId={unit.projectId}
                defaultUnitId={unit.id}
              />
            )}
          </div>
        );
      }}
    </QueryView>
  );
}
