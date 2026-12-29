import { useQuery } from '@tanstack/react-query';
import type { MarketplaceUnitCard, UnitSearchParams } from '@yallabroker/core';
import { catalogCopy, marketplaceCopy } from '@yallabroker/core/copy';
import { EmptyState, GlassButton, SelectField, TextField, useLocale } from '@yallabroker/ui';
import { useDeferredValue, useState } from 'react';
import { useSearchParams } from 'react-router';
import { QueryView } from '../session/QueryView';
import { CompareUnits, MAX_COMPARED } from './CompareUnits';
import { marketCopy } from './copy';
import { UnitCard, useSavedIds } from './MarketCards';
import { unitsSearchQuery } from './queries';

const PAGE = 24;
const PRICE_STEPS = [3_000_000, 5_000_000, 8_000_000, 12_000_000, 20_000_000];

export function MarketplaceUnitsPage() {
  const { locale } = useLocale();
  const t = marketplaceCopy[locale];
  const own = marketCopy[locale];
  const cat = catalogCopy[locale];
  const [params, setParams] = useSearchParams();
  const search = params.get('q') ?? '';
  const [unitType, setUnitType] = useState('');
  const [bedrooms, setBedrooms] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [sortBy, setSortBy] = useState<UnitSearchParams['sortBy']>('newest');
  const [shown, setShown] = useState(PAGE);
  const [compared, setCompared] = useState<MarketplaceUnitCard[]>([]);
  const savedIds = useSavedIds();

  const units = useQuery(
    unitsSearchQuery({
      search: useDeferredValue(search.trim()) || undefined,
      unitType: unitType ? Number(unitType) : undefined,
      bedrooms: bedrooms ? Number(bedrooms) : undefined,
      maxPrice: maxPrice ? Number(maxPrice) : undefined,
      sortBy,
      pageSize: Math.min(shown, 100),
    }),
  );
  const filtered = Boolean(search || unitType || bedrooms || maxPrice);
  const toggle = (unit: MarketplaceUnitCard) =>
    setCompared((list) =>
      list.some((item) => item.id === unit.id) ? list.filter((item) => item.id !== unit.id) : [...list, unit].slice(-MAX_COMPARED),
    );
  const setSearch = (value: string) => setParams(value ? { q: value } : {}, { replace: true });

  return (
    <div className="s-row">
      <div role="search" aria-label={t.filters.searchUnits} className="s-card grid grid-cols-2 gap-3 max-sm:[&>:first-child]:col-span-2 lg:grid-cols-[1.6fr_repeat(4,1fr)]">
        <TextField label={t.tabs.units} type="search" placeholder={t.filters.searchUnits} value={search} onChange={(e) => setSearch(e.target.value)} />
        <SelectField
          label={cat.type}
          value={unitType}
          onChange={(e) => setUnitType(e.target.value)}
          options={[{ value: '', label: t.filters.allUnitTypes }, ...Object.entries(cat.unitTypes).map(([value, label]) => ({ value, label }))]}
        />
        <SelectField
          label={t.filters.bedrooms}
          value={bedrooms}
          onChange={(e) => setBedrooms(e.target.value)}
          options={[{ value: '', label: t.filters.anyBedrooms }, ...['1', '2', '3', '4', '5'].map((value) => ({ value, label: value }))]}
        />
        <SelectField
          label={t.filters.maxPrice}
          value={maxPrice}
          onChange={(e) => setMaxPrice(e.target.value)}
          options={[
            { value: '', label: locale === 'ar' ? 'أي سعر' : 'Any price' },
            ...PRICE_STEPS.map((value) => ({ value: String(value), label: locale === 'ar' ? `لحد ${value / 1_000_000} مليون` : `Up to ${value / 1_000_000}M` })),
          ]}
        />
        <SelectField
          label={own.sort}
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as UnitSearchParams['sortBy'])}
          options={[
            { value: 'newest', label: t.filters.sortNewest },
            { value: 'price_asc', label: t.filters.sortPriceAsc },
            { value: 'price_desc', label: t.filters.sortPriceDesc },
            { value: 'area_desc', label: t.filters.sortAreaDesc },
          ]}
        />
      </div>

      <QueryView query={units} shape="cards">
        {(page) => (
          <>
            <div className="s-hd mb-0">
              <p role="status" className="s-sub">{own.found(page.totalCount)}</p>
              {filtered && (
                <GlassButton
                  size="sm"
                  variant="glass"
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
            {page.items.length === 0 ? (
              <EmptyState title={t.empty.units} />
            ) : (
              <div className="s-row s-g3">
                {page.items.map((unit) => (
                  <UnitCard
                    key={unit.id}
                    unit={unit}
                    isSaved={savedIds.has(unit.id)}
                    compared={compared.some((item) => item.id === unit.id)}
                    onCompare={() => toggle(unit)}
                  />
                ))}
              </div>
            )}
            {page.items.length < page.totalCount && shown < 100 && (
              <GlassButton variant="glass" className="justify-self-center" onClick={() => setShown(shown + PAGE)}>{own.more}</GlassButton>
            )}
          </>
        )}
      </QueryView>
      <CompareUnits units={compared} onClear={() => setCompared([])} />
    </div>
  );
}
