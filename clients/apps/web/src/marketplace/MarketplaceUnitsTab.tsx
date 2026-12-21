import { useQuery } from '@tanstack/react-query';
import {
  formatCurrency,
  SavedTargetKind,
  type MarketplaceUnitCard,
  type UnitSearchParams,
} from '@yallabroker/core';
import { catalogCopy, marketplaceCopy } from '@yallabroker/core/copy';
import {
  BentoGrid,
  GlassButton,
  GlassCard,
  SelectField,
  StatusPill,
  TextField,
  useLocale,
} from '@yallabroker/ui';
import { Share2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { resolveUnitPhoto } from '../spatial/demoMedia';
import { SaveItemButton, VisibilityBadges } from './MarketplaceBadges';
import { unitsSearchQuery } from './queries';
import { UnitShareCardModal } from './UnitShareCardModal';

interface MarketplaceUnitsTabProps {
  savedUnitIds: ReadonlySet<string>;
}

export function MarketplaceUnitsTab({ savedUnitIds }: MarketplaceUnitsTabProps) {
  const { locale } = useLocale();
  const t = marketplaceCopy[locale];
  const cat = catalogCopy[locale];
  const [search, setSearch] = useState('');
  const [unitType, setUnitType] = useState('');
  const [bedrooms, setBedrooms] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [sortBy, setSortBy] = useState<UnitSearchParams['sortBy']>('newest');
  const [shareUnitId, setShareUnitId] = useState<string | null>(null);

  const params: UnitSearchParams = {
    search: search.trim() || undefined,
    unitType: unitType ? Number(unitType) : undefined,
    bedrooms: bedrooms ? Number(bedrooms) : undefined,
    maxPrice: maxPrice ? Number(maxPrice) : undefined,
    sortBy,
    pageSize: 24,
  };
  const units = useQuery(unitsSearchQuery(params));

  return (
    <div className="flex flex-col gap-5">
      <GlassCard className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <TextField
          label={t.tabs.units}
          placeholder={t.filters.searchUnits}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="sm:col-span-2"
        />
        <SelectField
          label={cat.type}
          value={unitType}
          onChange={(e) => setUnitType(e.target.value)}
          options={[
            { value: '', label: t.filters.allUnitTypes },
            ...Object.entries(cat.unitTypes).map(([value, label]) => ({ value, label })),
          ]}
        />
        <SelectField
          label={t.filters.bedrooms}
          value={bedrooms}
          onChange={(e) => setBedrooms(e.target.value)}
          options={[
            { value: '', label: t.filters.anyBedrooms },
            { value: '1', label: '1' },
            { value: '2', label: '2' },
            { value: '3', label: '3' },
            { value: '4', label: '4+' },
          ]}
        />
        <TextField
          label={t.filters.maxPrice}
          type="number"
          min={0}
          dir="ltr"
          value={maxPrice}
          onChange={(e) => setMaxPrice(e.target.value)}
        />
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2 lg:col-span-5">
          <SelectField
            label={t.filters.sortNewest}
            value={sortBy ?? 'newest'}
            onChange={(e) => setSortBy(e.target.value as UnitSearchParams['sortBy'])}
            options={[
              { value: 'newest', label: t.filters.sortNewest },
              { value: 'price_asc', label: t.filters.sortPriceAsc },
              { value: 'price_desc', label: t.filters.sortPriceDesc },
              { value: 'area_desc', label: t.filters.sortAreaDesc },
            ]}
          />
          {(search || unitType || bedrooms || maxPrice) && (
            <GlassButton
              size="sm"
              variant="ghost"
              className="self-end"
              onClick={() => {
                setSearch('');
                setUnitType('');
                setBedrooms('');
                setMaxPrice('');
              }}
            >
              {t.filters.reset}
            </GlassButton>
          )}
        </div>
      </GlassCard>

      <QueryView query={units}>
        {(page) =>
          page.items.length === 0 ? (
            <GlassCard>
              <p className="py-10 text-center text-ink-soft">{t.empty.units}</p>
            </GlassCard>
          ) : (
            <BentoGrid className="grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
              {page.items.map((unit) => (
                <MarketplaceUnitCardView
                  key={unit.id}
                  unit={unit}
                  isSaved={savedUnitIds.has(unit.id)}
                  onShare={() => setShareUnitId(unit.id)}
                />
              ))}
            </BentoGrid>
          )
        }
      </QueryView>

      {shareUnitId && <UnitShareCardModal unitId={shareUnitId} onClose={() => setShareUnitId(null)} />}
    </div>
  );
}

export function MarketplaceUnitCardView({
  unit,
  isSaved,
  onShare,
}: {
  unit: MarketplaceUnitCard;
  isSaved: boolean;
  onShare: () => void;
}) {
  const { locale } = useLocale();
  const t = marketplaceCopy[locale];
  const cat = catalogCopy[locale];
  const { can } = usePermissions();

  return (
    <GlassCard interactive className="flex flex-col gap-3">
      <div className="aspect-[16/10] overflow-hidden rounded-panel bg-surface-muted">
        <img
          src={resolveUnitPhoto(unit.id, unit.projectId)}
          alt={`${unit.code} · ${unit.projectName}`}
          referrerPolicy="no-referrer"
          loading="lazy"
          className="size-full object-cover transition-transform duration-500 hover:scale-105"
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <StatusPill tone={unit.status === 1 ? 'success' : 'neutral'}>{cat.unitStatus[unit.status]}</StatusPill>
        <StatusPill>{cat.unitTypes[unit.unitType]}</StatusPill>
        <VisibilityBadges
          isPrivateVipAccess={unit.isPrivateVipAccess}
          isEarlyAccessActive={unit.isEarlyAccessActive}
          earlyAccessEndsAtUtc={unit.earlyAccessEndsAtUtc}
        />
      </div>
      <div>
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-lg font-extrabold">
            <bdi dir="ltr">{unit.code}</bdi>
          </h3>
          <span className="text-lg font-extrabold text-emerald-deep tabular-nums">
            <bdi>{formatCurrency(unit.price, unit.currencyCode, locale)}</bdi>
          </span>
        </div>
        <Link
          to={`/portal/marketplace/projects/${unit.projectId}`}
          className="text-xs font-semibold text-emerald-deep hover:underline"
        >
          {unit.projectName} · {unit.developerName}
        </Link>
        <p className="mt-1 text-xs text-ink-soft">
          {t.areaSqm(unit.areaSqm)}
          {unit.bedrooms !== null ? ` · ${t.rooms(unit.bedrooms)}` : ''}
          {unit.finishing ? ` · ${unit.finishing}` : ''}
        </p>
      </div>
      <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-hairline pt-3">
        {can('marketplace.share_card') && (
          <GlassButton size="sm" variant="glass" onClick={onShare}>
            <Share2 aria-hidden className="size-4" />
            {t.actions.shareClientCard}
          </GlassButton>
        )}
        <div className="ms-auto">
          <SaveItemButton targetKind={SavedTargetKind.Unit} targetId={unit.id} isSaved={isSaved} />
        </div>
      </div>
    </GlassCard>
  );
}
