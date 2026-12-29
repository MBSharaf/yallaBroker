import { useMutation, useQuery } from '@tanstack/react-query';
import {
  chatApi,
  errorMessage,
  formatMoney,
  marketplace,
  SavedTargetKind,
  UnitStatus,
  withPending,
  type MarketplaceProjectCard,
  type MarketplaceUnitCard,
  type SavedTargetKindValue,
  type StartConversationPayload,
  type Toggle,
} from '@yallabroker/core';
import { catalogCopy, marketplaceCopy } from '@yallabroker/core/copy';
import { burst, buttonClass, GlassButton, Lines, StatusPill, useLocale, useToast } from '@yallabroker/ui';
import { Heart } from '@yallabroker/ui/icons';
import { useMemo, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { usePermissions } from '../portal/permissions';
import { useAction, usePending } from '../session/useAction';
import { PropertyPhoto } from '../spatial/PropertyPhoto';
import { CommissionNote } from './CommissionNote';
import { VisibilityBadges } from './MarketplaceBadges';
import { marketCopy } from './copy';
import { savedQuery } from './queries';
import { UpdatedNote } from './UpdatedNote';

const SAVES = ['save'];

/** What the signed-in broker saved, with the hearts pressed a moment ago. Empty for someone who may not save. */
export function useSavedIds() {
  const { can } = usePermissions();
  const { data } = useQuery({ ...savedQuery, enabled: can('marketplace.saved.manage') });
  const pending = usePending(SAVES);
  return useMemo(() => withPending([...(data?.projects ?? []), ...(data?.units ?? [])].map((item) => item.id), pending), [data, pending]);
}

/** Fills at once. If the server refuses, the heart goes back and a message says why. */
export function HeartButton({ targetKind, targetId, name, isSaved }: { targetKind: SavedTargetKindValue; targetId: string; name: string; isSaved: boolean }) {
  const { locale } = useLocale();
  const own = marketCopy[locale];
  const { can } = usePermissions();
  const toggle = useAction(({ id, on }: Toggle) => (on ? marketplace.save(targetKind, id) : marketplace.unsave(targetKind, id)), {
    queue: SAVES,
    toastError: true,
    refresh: [savedQuery.queryKey],
  });
  if (!can('marketplace.saved.manage')) return null;
  return (
    <button
      type="button"
      className="s-heart"
      aria-pressed={isSaved}
      aria-label={`${isSaved ? own.unsave : own.save}: ${name}`}
      onClick={(event) => {
        if (!isSaved) burst(event.currentTarget);
        toggle.run({ id: targetId, on: !isSaved });
      }}
    >
      <Heart aria-hidden />
    </button>
  );
}

/** Opens a chat with the developer's assistant about this project or unit. */
export function AskButton({ about, className }: { about: StartConversationPayload; className?: string }) {
  const { locale } = useLocale();
  const { can } = usePermissions();
  const navigate = useNavigate();
  const toast = useToast();
  const start = useMutation({
    mutationFn: () => chatApi.startConversation(about),
    onSuccess: ({ summary }) => void navigate(`/portal/chat/${summary.id}`),
    onError: (error) => toast(errorMessage(error, locale), 'danger'),
  });
  if (!can('broker_chat.send')) return null;
  return (
    <GlassButton variant="glass" className={className} busy={start.isPending} onClick={() => start.mutate()}>
      {marketCopy[locale].ask}
    </GlassButton>
  );
}

interface UnitCardProps {
  unit: MarketplaceUnitCard;
  isSaved: boolean;
  compared?: boolean;
  onCompare?: () => void;
}

export function UnitCard({ unit, isSaved, compared = false, onCompare }: UnitCardProps) {
  const { locale } = useLocale();
  const t = marketCopy[locale];
  const cat = catalogCopy[locale];
  const mkt = marketplaceCopy[locale];
  const facts = [
    cat.unitTypes[unit.unitType],
    unit.bedrooms === null ? null : mkt.rooms(unit.bedrooms),
    mkt.areaSqm(unit.areaSqm),
    unit.floor === null ? null : t.floor(unit.floor),
  ].filter(Boolean);
  return (
    <article className="s-card s-lift flex flex-col">
      <div className="s-photo sh">
        <PropertyPhoto src={unit.coverImageUrl} alt={`${unit.projectName}, ${unit.code}`} className="size-full" />
        <CardTags item={unit}>
          <StatusPill tone={unit.status === UnitStatus.Available ? 'success' : 'neutral'}>{cat.unitStatus[unit.status]}</StatusPill>
        </CardTags>
        <HeartButton targetKind={SavedTargetKind.Unit} targetId={unit.id} name={unit.code} isSaved={isSaved} />
      </div>
      <div className="s-hd mb-1">
        <strong className="text-lg font-semibold tabular-nums">{formatMoney(unit.price, locale)}</strong>
        <bdi dir="ltr" className="s-sub">{unit.code}</bdi>
      </div>
      <h2 className="text-sm font-medium">{facts.join(locale === 'ar' ? '، ' : ', ')}</h2>
      <p className="s-sub"><bdi>{unit.projectName}</bdi>{locale === 'ar' ? '، ' : ', '}{unit.district}{locale === 'ar' ? '، ' : ', '}{unit.city}</p>
      <CommissionNote commission={unit.commission} />
      <UpdatedNote at={unit.updatedAtUtc} />
      <div className="s-chips mt-auto pt-3.5">
        <Link to={`/portal/marketplace/units/${unit.id}`} aria-label={`${t.details}: ${unit.code}`} className={buttonClass()}>{t.details}</Link>
        {onCompare && (
          <GlassButton variant="glass" aria-pressed={compared} aria-label={`${t.compare}: ${unit.code}`} onClick={onCompare}>
            {compared ? t.compared : t.compare}
          </GlassButton>
        )}
      </div>
    </article>
  );
}

type Tagged = Pick<MarketplaceUnitCard, 'isPrivateVipAccess' | 'isEarlyAccessActive' | 'earlyAccessEndsAtUtc'> & { isSummaryOnly?: boolean };

/** Over the photo: the VIP label when the item is not open to everyone, otherwise the normal one. */
function CardTags({ item, children }: { item: Tagged; children?: ReactNode }) {
  const special = item.isPrivateVipAccess || item.isEarlyAccessActive || item.isSummaryOnly;
  return (
    <div className="s-chips absolute start-3 top-3 max-w-[70%]">
      {special ? <VisibilityBadges {...item} /> : children}
    </div>
  );
}

export function ProjectCard({ project, isSaved, isAd = false, onOpen }: { project: MarketplaceProjectCard; isSaved: boolean; isAd?: boolean; onOpen?: () => void }) {
  const { locale } = useLocale();
  const t = marketCopy[locale];
  const cat = catalogCopy[locale];
  return (
    <article className="s-card s-lift flex flex-col">
      <div className="s-photo sh">
        <PropertyPhoto src={project.coverImageUrl} alt={project.name} className="size-full" />
        <CardTags item={project}>
          {isAd ? <StatusPill tone="vip">{t.ad}</StatusPill> : project.activeOfferCount > 0 && <StatusPill tone="lime">{marketplaceCopy[locale].offersCount(project.activeOfferCount)}</StatusPill>}
        </CardTags>
        <HeartButton targetKind={SavedTargetKind.Project} targetId={project.id} name={project.name} isSaved={isSaved} />
      </div>
      <div className="s-hd mb-1">
        <h2 className="s-h2"><bdi>{project.name}</bdi></h2>
        <StatusPill>{cat.projectTypes[project.type]}</StatusPill>
      </div>
      <p className="s-sub mb-3">
        {project.district}{locale === 'ar' ? '، ' : ', '}{project.city}{'. '}
        <Link to={`/portal/marketplace/developers/${project.developerId}`} className="s-link"><bdi>{project.developerName}</bdi></Link>
      </p>
      <Lines
        items={[
          { label: t.available, value: project.availableUnitsCount === null ? t.noNumber : t.found(project.availableUnitsCount) },
          { label: t.from, value: project.fromPrice === null ? cat.noPrice : formatMoney(project.fromPrice, locale, true) },
          { label: t.payment, value: t.terms(project.downPaymentPercent, project.installmentYears) },
        ]}
      />
      <UpdatedNote at={project.updatedAtUtc} />
      <div className="s-chips mt-auto pt-4">
        <Link to={`/portal/marketplace/projects/${project.id}`} onClick={onOpen} aria-label={`${t.building}: ${project.name}`} className={buttonClass()}>
          {project.isSummaryOnly ? t.details : t.building}
        </Link>
        <AskButton about={{ developerTenantId: project.developerId, projectId: project.id }} />
      </div>
    </article>
  );
}
